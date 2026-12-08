-- Keep historical records intact while limiting daily care to nursery classrooms.
create function aulanexo_private.daily_care_classroom(p_room uuid,p_school uuid) returns boolean
language sql stable security definer set search_path='' as $$
  select exists(
    select 1 from public.classrooms r join public.schools s on s.id=r.school_id
    where r.id=p_room and s.id=p_school and s.workspace_mode<>'school'
      and lower(translate(trim(r.level),'ÁÉÍÓÚÜáéíóúü','AEIOUUaeiouu')) ~ '^(guarderia|nidito|maternal)([^[:alnum:]]|$)'
  )
$$;

create function aulanexo_private.require_daily_care_classroom() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if not aulanexo_private.daily_care_classroom(new.classroom_id,new.school_id) then
    raise exception 'Los cuidados diarios están disponibles para aulas de guardería.';
  end if;
  return new;
end
$$;
create trigger nursery_daily_care before insert or update on public.care_records
for each row execute function aulanexo_private.require_daily_care_classroom();
revoke all on function aulanexo_private.daily_care_classroom(uuid,uuid),
  aulanexo_private.require_daily_care_classroom() from public,anon,authenticated,service_role;

grant execute on function aulanexo_private.daily_care_classroom(uuid,uuid) to authenticated;
create policy nursery_daily_care_read on public.care_records as restrictive for select to authenticated
using (aulanexo_private.daily_care_classroom(classroom_id,school_id));

alter function public.classroom_tutor_overview(uuid,uuid) set schema aulanexo_private;
alter function aulanexo_private.classroom_tutor_overview(uuid,uuid) rename to tutor_overview_before_nursery;
revoke all on function aulanexo_private.tutor_overview_before_nursery(uuid,uuid) from public,anon,authenticated,service_role;
create function public.classroom_tutor_overview(p_classroom_id uuid,p_student_id uuid default null) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare overview jsonb; school_id uuid;
begin
  overview:=aulanexo_private.tutor_overview_before_nursery(p_classroom_id,p_student_id);
  select r.school_id into school_id from public.classrooms r where r.id=p_classroom_id;
  if not aulanexo_private.daily_care_classroom(p_classroom_id,school_id) then
    return jsonb_set(overview,'{care}','[]');
  end if;
  return overview;
end
$$;
revoke all on function public.classroom_tutor_overview(uuid,uuid) from public,anon;
grant execute on function public.classroom_tutor_overview(uuid,uuid) to authenticated;

-- Include the subject identifier only for events already visible in the student's portal.
alter function public.student_portal() set schema aulanexo_private;
alter function aulanexo_private.student_portal() rename to student_portal_before_subject_materials;
revoke all on function aulanexo_private.student_portal_before_subject_materials() from public,anon,authenticated,service_role;
create function public.student_portal() returns jsonb
language plpgsql security definer set search_path='' as $$
declare portal jsonb; events jsonb;
begin
  portal:=aulanexo_private.student_portal_before_subject_materials();
  select coalesce(jsonb_agg(item||jsonb_build_object('classSubjectId',event.class_subject_id) order by position),'[]')
    into events from jsonb_array_elements(portal->'events') with ordinality as visible(item,position)
    join public.calendar_events event on event.id=(item->>'id')::uuid;
  return jsonb_set(portal,'{events}',events);
end
$$;
revoke all on function public.student_portal() from public,anon;
grant execute on function public.student_portal() to authenticated;

create function public.family_timetable(p_student uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare child public.students; year_id uuid;
begin
  select * into child from public.students where id=p_student;
  if auth.uid() is null or child.id is null or not aulanexo_private.in_support_school(child.school_id)
    or not (public.family_access(child.id) or
      (child.id is not distinct from aulanexo_private.student_id_for_user(aulanexo_private.actor_uid(),child.school_id)
        and aulanexo_private.student_learning_access(child.id))) then
    raise exception 'Consulta el horario de tu curso o el de tu estudiante autorizado.';
  end if;
  select y.id into year_id from public.classrooms r join public.academic_years y
    on y.school_id=r.school_id and y.year=r.academic_year
    where r.id=child.classroom_id and r.school_id=child.school_id;
  if year_id is null then
    return jsonb_build_object('canManage',false,'canApprove',false,'canDelegate',false,
      'years','[]'::jsonb,'rooms','[]'::jsonb,'subjects','[]'::jsonb,'teachers','[]'::jsonb,
      'versions','[]'::jsonb,'delegates','[]'::jsonb,'externalBusy','[]'::jsonb);
  end if;
  return public.timetable_workspace(child.school_id,year_id);
end
$$;
revoke all on function public.family_timetable(uuid) from public,anon;
grant execute on function public.family_timetable(uuid) to authenticated;

-- Staff explicitly share a report with the student by choosing that audience.
alter table public.student_observations add column visible_to_student boolean not null default false;

create function public.save_student_agenda_report(
  p_id uuid,p_student uuid,p_subject uuid,p_kind text,p_body text,p_photo text,
  p_term uuid,p_partial integer,p_share_with_student boolean
) returns uuid language plpgsql security definer set search_path='' as $$
declare target uuid;
begin
  target:=public.save_course_observation(p_id,p_student,p_subject,p_kind,p_body,p_photo,p_term,p_partial);
  if p_share_with_student then
    update public.student_observations set visible_to_student=true where id=target;
  end if;
  return target;
end
$$;

create function public.student_agenda_reports(p_student uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare child public.students;
begin
  select * into child from public.students where id=p_student;
  if auth.uid() is null or child.id is null or aulanexo_private.support_id() is not null
    or child.id is distinct from aulanexo_private.student_id_for_user(auth.uid(),child.school_id)
    or not aulanexo_private.student_learning_access(child.id) then
    raise exception 'Solo puedes consultar reportes compartidos contigo.';
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object('id',o.id,'kind',o.kind,'body',o.body,'createdAt',o.created_at,
      'subject',s.name,'term',t.name,'partial',case when x.revision is null then o.partial_no else x.partial_no end)
      order by o.created_at desc, o.id)
    from public.student_observations o
    left join public.class_subjects cs on cs.id=o.class_subject_id and cs.school_id=child.school_id
    left join public.school_subjects s on s.id=cs.subject_id and s.school_id=child.school_id
    left join aulanexo_private.course_agenda_context x on x.kind='observation' and x.item_id=o.id and x.school_id=o.school_id
    left join public.academic_terms t on t.id=(case when x.revision is null then o.term_id else x.term_id end)
      and t.school_id=child.school_id
    where o.school_id=child.school_id and o.student_id=child.id and o.visible_to_student
  ),'[]'::jsonb);
end
$$;
revoke all on function public.save_student_agenda_report(uuid,uuid,uuid,text,text,text,uuid,integer,boolean),
  public.student_agenda_reports(uuid) from public,anon;
grant execute on function public.save_student_agenda_report(uuid,uuid,uuid,text,text,text,uuid,integer,boolean),
  public.student_agenda_reports(uuid) to authenticated;
