-- Search the school register from an authorized enrollment campaign.
-- The public RPC runs as the caller. Only the private projection needs
-- elevated read access to the campaign, students and application summaries.
create function aulanexo_private.registration_search_v2(
  p_school_id uuid,
  p_campaign_id uuid,
  p_query text,
  p_by text,
  p_cursor uuid
) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  needle text;
  whole_school boolean;
  results jsonb;
begin
  if auth.uid() is null
    or not exists (
      select 1 from aulanexo_private.registration_campaigns c
      where c.id = p_campaign_id and c.school_id = p_school_id
    )
    or not aulanexo_private.registration_staff(p_campaign_id) then
    raise exception using errcode = '42501', message = 'No tienes acceso a esta campaña.';
  end if;

  if p_by is null or p_by not in ('name', 'rude', 'ci')
    or p_query is null or char_length(p_query) > 160 then
    return jsonb_build_object('ok', false, 'error', jsonb_build_object('code', 'VALIDATION'));
  end if;

  if p_by = 'name' then
    needle := translate(aulanexo_private.registration_name(p_query, ''), 'áéíóúüñ', 'aeiouun');
    if char_length(needle) < 2 or needle !~ '[[:alpha:]]' then
      return jsonb_build_object('ok', false, 'error', jsonb_build_object(
        'code', 'VALIDATION', 'fieldErrors', jsonb_build_object('query', 'Escribe al menos dos caracteres del nombre o apellido.')
      ));
    end if;
  else
    needle := aulanexo_private.registration_key(p_query);
    if needle !~ '^[A-Z0-9]+$' then
      return jsonb_build_object('ok', false, 'error', jsonb_build_object(
        'code', 'VALIDATION', 'fieldErrors', jsonb_build_object('query', 'Escribe el documento completo con su complemento, si corresponde.')
      ));
    end if;
  end if;

  whole_school := public.has_school_role(p_school_id, array['director'])
    or public.school_secretary(p_school_id);

  with scoped_students as (
    select s.id, s.classroom_id, s.status, s.birth_date,
      trim(concat_ws(' ', s.first_name, s.last_name)) as display_name,
      translate(aulanexo_private.registration_name(s.first_name, s.last_name), 'áéíóúüñ', 'aeiouun') as folded_name,
      aulanexo_private.registration_key(s.rude) as rude_key,
      aulanexo_private.registration_key(s.identity_number) as ci_key
    from public.students s
    where s.school_id = p_school_id
      and (whole_school or exists (
        select 1 from aulanexo_private.registration_rooms rr
        where rr.campaign_id = p_campaign_id and rr.classroom_id = s.classroom_id
      ))
  ), matches as (
    select s.*,
      count(*) over (partition by case when p_by = 'name' then s.folded_name else '' end) > 1 as ambiguous
    from scoped_students s
    where (p_by = 'name' and not exists (
      select 1 from unnest(string_to_array(needle, ' ')) term
      where strpos(s.folded_name, term) = 0
    ))
    or (p_by = 'rude' and s.rude_key = needle)
    or (p_by = 'ci' and s.ci_key = needle)
  ), page as materialized (
    select * from matches s
    where p_cursor is null or s.id > p_cursor
    order by s.id
    limit 21
  ), candidates as (
    select s.id, s.ambiguous, jsonb_strip_nulls(jsonb_build_object(
      'studentId', s.id,
      'displayName', s.display_name,
      'classroomId', current_room.id,
      'classroomName', coalesce(current_room.name, 'Sin curso asignado'),
      'birthYear', extract(year from s.birth_date)::integer,
      'rudeMasked', case
        when length(s.rude_key) > 4 then '••••' || right(s.rude_key, 4)
        when s.rude_key <> '' then '••••'
      end,
      'ciMasked', case
        when length(s.ci_key) > 4 then '••••' || right(s.ci_key, 4)
        when s.ci_key <> '' then '••••'
      end
    )) || case when a.id is null then '{}'::jsonb else jsonb_build_object('application', jsonb_build_object(
      'id', a.id, 'campaignId', a.campaign_id, 'studentId', a.student_id,
      'status', a.status, 'revision', a.revision,
      'classroom', jsonb_build_object('id', app_room.id, 'name', app_room.name),
      'reservation', jsonb_build_object(
        'state', case
          when a.status <> 'cancelled' and s.status = 'active' and s.classroom_id = a.classroom_id then 'existing_seat'
          when a.status = 'payment_pending' then 'held'
          when a.status <> 'draft' then 'not_required'
          when a.reservation_until <= now() then 'expired'
          else 'held'
        end,
        -- A pending payment holds its place without a draft expiration.
        'until', case when a.status = 'draft' and not (
          s.status = 'active' and s.classroom_id is not distinct from a.classroom_id
        ) then a.reservation_until end
      ),
      'invite', jsonb_build_object(
        'state', case
          when a.status = 'cancelled' then 'unavailable'
          when a.token_hash is null and a.expires_at is null then 'none'
          when a.token_hash is null or a.expires_at is null then 'unavailable'
          when a.expires_at <= now() then 'expired'
          else 'valid'
        end,
        'until', case when a.status <> 'cancelled' and a.token_hash is not null then a.expires_at end
      )
    )) end as candidate
    from (select * from page order by id limit 20) s
    left join public.classrooms current_room
      on current_room.id = s.classroom_id and current_room.school_id = p_school_id
    left join (
      aulanexo_private.registration_applications a
      join public.classrooms app_room on app_room.id = a.classroom_id and app_room.school_id = a.school_id
    ) on a.campaign_id = p_campaign_id and a.school_id = p_school_id and a.student_id = s.id
  )
  select jsonb_build_object(
    'kind', case when count(*) = 0 then 'none' when bool_or(ambiguous) then 'needs_review' else 'results' end,
    'candidates', coalesce(jsonb_agg(candidate order by id), '[]'::jsonb)
  ) || case when (select count(*) from page) > 20
    then jsonb_build_object('nextCursor', max(id::text))
    else '{}'::jsonb
  end into results
  from candidates;

  return jsonb_build_object('ok', true, 'data', results);
end;
$$;

create function public.registration_search_v2(
  p_school_id uuid,
  p_campaign_id uuid,
  p_query text,
  p_by text,
  p_cursor uuid default null
) returns jsonb
language sql stable security invoker set search_path = ''
as $$
  select aulanexo_private.registration_search_v2(p_school_id, p_campaign_id, p_query, p_by, p_cursor);
$$;

revoke all on function
  aulanexo_private.registration_search_v2(uuid, uuid, text, text, uuid),
  public.registration_search_v2(uuid, uuid, text, text, uuid)
from public, anon, authenticated, service_role;

grant execute on function
  aulanexo_private.registration_search_v2(uuid, uuid, text, text, uuid),
  public.registration_search_v2(uuid, uuid, text, text, uuid)
to authenticated;
