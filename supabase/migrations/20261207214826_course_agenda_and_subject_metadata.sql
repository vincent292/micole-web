alter table public.school_subjects
  add column academic_area text check (length(academic_area)<=100);
alter table public.class_subjects
  add column modality text check (length(modality)<=100),
  add column specialty text check (length(specialty)<=100);

create function public.configure_class_subject_details(p_classroom_id uuid,p_name text,p_teacher_ids uuid[],p_active boolean,p_details jsonb)
returns uuid language plpgsql security definer set search_path='' as $$
declare target uuid; room public.classrooms;
begin
  select * into room from public.classrooms where id=p_classroom_id;
  if room.id is null or not public.school_director(room.school_id) or not aulanexo_private.in_support_school(room.school_id) then
    raise exception 'Solo Dirección actualiza los datos académicos de la materia.';
  end if;
  if jsonb_typeof(p_details) is distinct from 'object' then raise exception 'Revisa los datos académicos.'; end if;
  target:=public.configure_class_subject(p_classroom_id,p_name,p_teacher_ids,p_active);
  if p_details ? 'area' then
    update public.school_subjects set academic_area=nullif(trim(p_details->>'area'),'')
    where school_id=room.school_id and id=(select subject_id from public.class_subjects where id=target);
  end if;
  update public.class_subjects
    set modality=case when p_details ? 'modality' then nullif(trim(p_details->>'modality'),'') else modality end,
      specialty=case when p_details ? 'specialty' then nullif(trim(p_details->>'specialty'),'') else specialty end
    where school_id=room.school_id and id=target;
  return target;
end $$;
revoke all on function public.configure_class_subject_details(uuid,text,uuid[],boolean,jsonb) from public,anon;
grant execute on function public.configure_class_subject_details(uuid,text,uuid[],boolean,jsonb) to authenticated;

create function public.course_academic_periods(p_room uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare room public.classrooms;
begin
  select * into room from public.classrooms where id=p_room;
  if room.id is null or not public.may_edit_classroom(room.school_id,room.id)
    or not aulanexo_private.in_support_school(room.school_id) then raise exception 'El curso no está disponible.'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id',t.id,'name',t.name,'partials',coalesce(c.partial_count,3)) order by t.starts_on)
    from public.academic_years y join public.academic_terms t on t.year_id=y.id
    left join aulanexo_private.trimester_capture c on c.term_id=t.id
    where y.school_id=room.school_id and y.year=room.academic_year),'[]');
end $$;

create function aulanexo_private.check_agenda_period(p_room uuid,p_term uuid,p_partial integer) returns void
language plpgsql security definer set search_path='' as $$
declare maximum integer;
begin
  if p_term is null and p_partial is null then return; end if;
  perform 1 from public.academic_terms where id=p_term for share;
  select coalesce(c.partial_count,3) into maximum from public.classrooms r
  join public.academic_years y on y.school_id=r.school_id and y.year=r.academic_year
  join public.academic_terms t on t.year_id=y.id and t.school_id=r.school_id and t.id=p_term
  left join aulanexo_private.trimester_capture c on c.term_id=t.id where r.id=p_room;
  if maximum is null then raise exception 'El trimestre no corresponde al curso.'; end if;
  if p_partial is not null and p_partial not between 1 and maximum then raise exception 'Selecciona un parcial del trimestre.'; end if;
end $$;

alter table aulanexo_private.subject_posts add column term_id uuid references public.academic_terms(id),
  add column partial_no smallint check (partial_no between 1 and 12);
alter table public.announcements add column term_id uuid references public.academic_terms(id),
  add column partial_no smallint check (partial_no between 1 and 12);

create function public.save_subject_post(p_id uuid,p_subject uuid,p_student uuid,p_kind text,p_title text,p_body text,p_date date,p_term uuid,p_partial integer)
returns uuid language plpgsql security definer set search_path='' as $$
declare target uuid; item aulanexo_private.subject_posts;
begin
  if (p_term is not null or p_partial is not null) and not exists(select 1 from public.class_subjects cs
    where cs.id=p_subject and public.learning_can_manage(cs.classroom_id,cs.id)) then
    raise exception 'Solo el docente asignado puede etiquetar la publicación.';
  end if;
  target:=public.save_subject_post(p_id,p_subject,p_student,p_kind,p_title,p_body,p_date);
  select * into item from aulanexo_private.subject_posts where id=target;
  perform aulanexo_private.check_agenda_period(item.classroom_id,p_term,p_partial);
  if item.term_id is not null and (item.term_id is distinct from p_term or item.partial_no is distinct from p_partial) then
    raise exception 'Una publicación conserva su trimestre y parcial.';
  end if;
  update aulanexo_private.subject_posts set term_id=p_term,partial_no=p_partial where id=target and term_id is null and p_term is not null;
  return target;
end $$;

-- Persist the academic context in the original publication, before its immutable receipt is issued.
create or replace function public.save_announcement(p_notice jsonb) returns uuid language plpgsql security definer set search_path='' as $$
declare sid uuid:=(p_notice->>'school_id')::uuid;cid uuid:=nullif(p_notice->>'classroom_id','')::uuid;aid uuid:=(p_notice->>'id')::uuid;ids uuid[];child_id uuid;existing public.announcements; term uuid:=nullif(p_notice->>'term_id','')::uuid; partial integer:=nullif(p_notice->>'partial_no','')::integer;
begin
 if not public.may_edit_classroom(sid,cid) then raise exception 'Solo Dirección y los docentes asignados pueden publicar en esta aula.';end if;
 if p_notice is null or octet_length(p_notice::text)>60000 or aid is null then raise exception 'Revisa el aviso.';end if;
 perform aulanexo_private.check_agenda_period(cid,term,partial);
 select * into existing from public.announcements where id=aid;
 if existing.id is not null then
  if existing.school_id=sid and existing.created_by=aulanexo_private.actor_uid() and existing.term_id is not distinct from term and existing.partial_no is not distinct from partial and existing.title=trim(p_notice->>'title') and existing.content=trim(p_notice->>'content') and existing.classroom_id is not distinct from cid and existing.audience=coalesce(p_notice->>'audience','families') and existing.category=coalesce(p_notice->>'category','general') and existing.requires_acknowledgment=coalesce((p_notice->>'requires_acknowledgment')::boolean,false) and existing.remind_hourly=coalesce((p_notice->>'remind_hourly')::boolean,false) and existing.urgent=coalesce((p_notice->>'urgent')::boolean,false) and (select coalesce(jsonb_agg(student_id::text order by student_id),'[]') from aulanexo_private.announcement_targets where announcement_id=aid)=(select coalesce(jsonb_agg(value order by value),'[]') from (select distinct value from jsonb_array_elements_text(coalesce(p_notice->'target_student_ids','[]'))) selected) then return aid;end if;
  raise exception 'Este aviso ya fue publicado. Crea una nueva versión.';
 end if;
 if jsonb_typeof(coalesce(p_notice->'target_student_ids','[]'))<>'array' or jsonb_array_length(coalesce(p_notice->'target_student_ids','[]'))>500 then raise exception 'Revisa los destinatarios seleccionados.';end if;
 select coalesce(array_agg(distinct value::uuid),'{}') into ids from jsonb_array_elements_text(coalesce(p_notice->'target_student_ids','[]'));
 if array_length(ids,1)>0 then
  if cid is null or not exists(select 1 from public.classrooms where id=cid and school_id=sid) then raise exception 'Selecciona el aula de los destinatarios.';end if;
  foreach child_id in array ids loop
   if not exists(select 1 from public.students where id=child_id and school_id=sid and classroom_id=cid and status='active') then raise exception 'Los niños seleccionados deben estar activos y pertenecer al aula.';end if;
   insert into aulanexo_private.announcement_targets(announcement_id,school_id,student_id) values(aid,sid,child_id);
  end loop;
 end if;
 insert into public.announcements(id,school_id,classroom_id,title,content,audience,requires_acknowledgment,remind_hourly,urgent,category,targeted,created_by,term_id,partial_no)
 values(aid,sid,cid,trim(p_notice->>'title'),trim(p_notice->>'content'),coalesce(p_notice->>'audience','families'),coalesce((p_notice->>'requires_acknowledgment')::boolean,false),coalesce((p_notice->>'remind_hourly')::boolean,false),coalesce((p_notice->>'urgent')::boolean,false),coalesce(p_notice->>'category','general'),coalesce(array_length(ids,1),0)>0,aulanexo_private.actor_uid(),term,partial);
 return aid;
end $$;

revoke all on function aulanexo_private.check_agenda_period(uuid,uuid,integer) from public,anon,authenticated,service_role;
revoke all on function public.course_academic_periods(uuid),public.save_subject_post(uuid,uuid,uuid,text,text,text,date,uuid,integer),
  public.save_announcement(jsonb) from public,anon;
grant execute on function public.course_academic_periods(uuid),public.save_subject_post(uuid,uuid,uuid,text,text,text,date,uuid,integer),
  public.save_announcement(jsonb) to authenticated;

alter table public.student_observations
  add column term_id uuid references public.academic_terms(id),
  add column partial_no smallint check (partial_no between 1 and 12);

create function public.save_course_observation(p_id uuid,p_student uuid,p_subject uuid,p_kind text,p_body text,p_photo text,p_term uuid,p_partial integer)
returns uuid language plpgsql security definer set search_path='' as $$
declare target uuid; child public.students; previous public.student_observations;
begin
  select * into child from public.students where id=p_student;
  perform aulanexo_private.check_agenda_period(child.classroom_id,p_term,p_partial);
  target:=public.save_student_observation(p_id,p_student,p_subject,p_kind,p_body,p_photo);
  select * into previous from public.student_observations where id=target for update;
  if previous.term_id is not null and (previous.term_id is distinct from p_term or previous.partial_no is distinct from p_partial) then
    raise exception 'Una observación registrada conserva su trimestre y parcial.';
  end if;
  update public.student_observations set term_id=p_term,partial_no=p_partial where id=target and term_id is null and p_term is not null;
  return target;
end $$;

create table aulanexo_private.course_agenda_receipts(
  kind text not null check(kind in ('observation','announcement','subject')),
  item_id uuid not null,
  student_id uuid not null references public.students(id),
  school_id uuid not null references public.schools(id),
  user_id uuid not null references auth.users(id),
  read_at timestamptz not null default now(),
  reply text check(reply is null or length(trim(reply)) between 1 and 2000),
  replied_at timestamptz,
  primary key(kind,item_id,student_id,user_id)
);
alter table aulanexo_private.course_agenda_receipts enable row level security;
revoke all on aulanexo_private.course_agenda_receipts from public,anon,authenticated,service_role;

-- Each family action uses the real authenticated parent and revalidates its exact recipient.
create function aulanexo_private.course_item_for_family(p_kind text,p_item uuid,p_student uuid) returns boolean
language plpgsql stable security definer set search_path='' as $$
declare child public.students;
begin
  select * into child from public.students where id=p_student;
  if child.id is null or not aulanexo_private.in_support_school(child.school_id) or not public.is_verified_guardian(child.id) then
    return false;
  end if;
  if p_kind='observation' then
    return exists(select 1 from public.student_observations o where o.id=p_item and o.school_id=child.school_id and o.student_id=child.id);
  elsif p_kind='announcement' then
    return exists(select 1 from public.announcements a where a.id=p_item and a.school_id=child.school_id and a.audience in ('all','families')
      and (a.classroom_id is null or a.classroom_id=child.classroom_id)
      and (not a.targeted or exists(select 1 from aulanexo_private.announcement_targets at where at.announcement_id=a.id and at.student_id=child.id))
      and public.may_view_announcement(a.id));
  elsif p_kind='subject' then
    return public.family_access(child.id) and exists(select 1 from aulanexo_private.subject_posts p where p.id=p_item
      and p.school_id=child.school_id and p.classroom_id=child.classroom_id and (p.student_id is null or p.student_id=child.id));
  end if;
  return false;
end $$;

create function public.respond_course_agenda(p_kind text,p_item uuid,p_student uuid,p_reply text default null)
returns void language plpgsql security definer set search_path='' as $$
declare value text:=nullif(trim(p_reply),''); previous text;
begin
  if auth.uid() is null or aulanexo_private.support_id() is not null or not aulanexo_private.course_item_for_family(p_kind,p_item,p_student) then
    raise exception 'Solo un responsable del alumno puede confirmar o responder este aviso.';
  end if;
  if p_kind='announcement' then perform public.read_announcement(p_item,true); end if;
  if length(value)>2000 then raise exception 'Escribe hasta 2000 caracteres.'; end if;
  insert into aulanexo_private.course_agenda_receipts(kind,item_id,student_id,school_id,user_id,reply,replied_at)
  select p_kind,p_item,s.id,s.school_id,auth.uid(),value,case when value is not null then now() end
  from public.students s where s.id=p_student
  on conflict(kind,item_id,student_id,user_id) do update set reply=excluded.reply,replied_at=excluded.replied_at
  where course_agenda_receipts.reply is null and excluded.reply is not null;
  if value is not null then
    select reply into previous from aulanexo_private.course_agenda_receipts
    where kind=p_kind and item_id=p_item and student_id=p_student and user_id=auth.uid();
    if previous is distinct from value then raise exception 'La respuesta ya se registró.'; end if;
  end if;
end $$;

create table aulanexo_private.course_agenda_context (
  kind text not null check (kind in ('observation','subject','announcement')),
  item_id uuid not null,
  school_id uuid not null references public.schools(id),
  term_id uuid references public.academic_terms(id),
  partial_no smallint check (partial_no between 1 and 12),
  revision integer not null default 1,
  primary key(kind,item_id)
);
alter table aulanexo_private.course_agenda_context enable row level security;
revoke all on aulanexo_private.course_agenda_context from public,anon,authenticated,service_role;

create function aulanexo_private.may_correct_agenda_context(p_school uuid,p_room uuid,p_subject uuid,p_author uuid)
returns boolean language sql stable security definer set search_path='' as $$
  select auth.uid() is not null and p_room is not null and aulanexo_private.support_id() is null and aulanexo_private.in_support_school(p_school)
    and coalesce((public.school_director(p_school) or (p_author=aulanexo_private.actor_uid()
      and case when p_subject is null then public.may_edit_classroom(p_school,p_room)
        else public.learning_can_manage(p_room,p_subject) end)),false);
$$;

create function public.correct_course_agenda_context(p_kind text,p_item uuid,p_revision integer,p_term uuid,p_partial integer,p_reason text)
returns void language plpgsql security definer set search_path='' as $$
declare item record; previous aulanexo_private.course_agenda_context; reason text:=trim(coalesce(p_reason,''));
begin
  select * into item from (
    select o.school_id,o.classroom_id,o.class_subject_id,o.author_id,o.term_id,o.partial_no
    from public.student_observations o where p_kind='observation' and o.id=p_item
    union all
    select s.school_id,s.classroom_id,s.class_subject_id,s.author_id,s.term_id,s.partial_no
    from aulanexo_private.subject_posts s where p_kind='subject' and s.id=p_item
    union all
    select a.school_id,a.classroom_id,null,a.created_by,a.term_id,a.partial_no
    from public.announcements a where p_kind='announcement' and a.id=p_item and a.revoked_at is null
  ) scoped;
  if not found or not aulanexo_private.may_correct_agenda_context(item.school_id,item.classroom_id,item.class_subject_id,item.author_id) then
    raise exception 'El aviso no está disponible para esta corrección.';
  end if;
  if length(reason) not between 5 and 500 then raise exception 'Escribe un motivo de 5 a 500 caracteres.'; end if;
  perform aulanexo_private.check_agenda_period(item.classroom_id,p_term,p_partial);
  perform pg_advisory_xact_lock(hashtext('agenda-context:'||p_kind||':'||p_item::text));
  select * into previous from aulanexo_private.course_agenda_context where kind=p_kind and item_id=p_item;
  if coalesce(previous.revision,0) is distinct from p_revision then raise exception 'El aviso cambió. Actualiza la agenda.'; end if;
  insert into aulanexo_private.course_agenda_context(kind,item_id,school_id,term_id,partial_no)
  values(p_kind,p_item,item.school_id,p_term,p_partial)
  on conflict(kind,item_id) do update set term_id=excluded.term_id,partial_no=excluded.partial_no,
    revision=course_agenda_context.revision+1;
  insert into public.audit_events(school_id,actor_id,actor_name,entity,entity_id,action,summary)
  values(item.school_id,aulanexo_private.actor_uid(),'Equipo educativo','course_agenda',p_item,'CORRECT_CONTEXT',
    jsonb_build_object('kind',p_kind,'reason',reason,'before',case when previous.revision is null then
      jsonb_build_object('term',item.term_id,'partial',item.partial_no)
      else jsonb_build_object('term',previous.term_id,'partial',previous.partial_no) end,
      'after',jsonb_build_object('term',p_term,'partial',p_partial)));
end $$;

create function public.course_agenda(p_room uuid,p_student uuid default null,p_term uuid default null,p_partial integer default null,p_subject uuid default null)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare room public.classrooms; staff boolean; manager boolean; term public.academic_terms; school_year uuid;
begin
  select * into room from public.classrooms where id=p_room;
  manager:=public.school_director(room.school_id) or public.is_classroom_tutor(p_room);
  staff:=manager or public.may_edit_classroom(room.school_id,p_room);
  if auth.uid() is null or room.id is null or not aulanexo_private.in_support_school(room.school_id)
    or not (staff or (p_student is not null and public.is_verified_guardian(p_student))) then
    raise exception 'No tienes acceso a la agenda de este curso.';
  end if;
  if p_student is not null and not exists(select 1 from public.students where id=p_student and school_id=room.school_id
    and (classroom_id=room.id or exists(select 1 from public.enrollment_history where student_id=p_student and classroom_id=room.id))) then
    raise exception 'Selecciona un alumno de este curso.';
  end if;
  select id into school_year from public.academic_years where school_id=room.school_id and year=room.academic_year;
  if p_term is not null then
    select * into term from public.academic_terms where id=p_term and year_id=school_year and school_id=room.school_id;
    if term.id is null then raise exception 'El trimestre no corresponde al curso.'; end if;
  end if;
  return (
    with items as (
      select 'observation'::text as source,o.id,o.student_id,o.class_subject_id subject_id,o.kind,
        case when o.kind='positive' then 'Reconocimiento' else 'Incidencia' end title,o.body,o.photo,o.author_id,
        o.created_at,o.term_id,o.partial_no,o.classroom_id
      from public.student_observations o
      where o.classroom_id=room.id and o.school_id=room.school_id and (p_student is null or o.student_id=p_student)
        and public.observation_visible(o.id)
      union all
      select 'subject',p.id,p.student_id,p.class_subject_id,p.kind,p.title,p.body,null,p.author_id,p.created_at,p.term_id,p.partial_no,p.classroom_id
      from aulanexo_private.subject_posts p
      where p.classroom_id=room.id and (p.student_id is null or p_student is null or p.student_id=p_student)
        and (p.kind<>'message' or exists(select 1 from public.school_memberships m where m.user_id=p.author_id and m.school_id=room.school_id and m.role in ('director','teacher')))
        and ((staff and public.subject_observer(p.class_subject_id)) or (not staff and aulanexo_private.course_item_for_family('subject',p.id,p_student)))
      union all
      select 'announcement',a.id,at.student_id,null,a.category,a.title,a.content,null,a.created_by,a.created_at,a.term_id,a.partial_no,a.classroom_id
      from public.announcements a
      left join aulanexo_private.announcement_targets at on at.announcement_id=a.id
      where a.school_id=room.school_id and (a.classroom_id is null or a.classroom_id=room.id) and a.audience in ('all','families')
        and (p_student is null or at.student_id is null or at.student_id=p_student)
        and (not a.targeted or exists(select 1 from public.students s where s.id=at.student_id
          and s.school_id=room.school_id and (s.classroom_id=room.id or exists(select 1 from public.enrollment_history h
            where h.student_id=s.id and h.classroom_id=room.id and h.started_on<=(a.created_at at time zone 'America/La_Paz')::date
              and (h.ended_on is null or h.ended_on>=(a.created_at at time zone 'America/La_Paz')::date)))))
        and public.may_view_announcement(a.id)
        and (staff or aulanexo_private.course_item_for_family('announcement',a.id,p_student))
    ), contextual as (
      select i.*,case when x.revision is not null then x.term_id else i.term_id end academic_term,
        case when x.revision is not null then x.partial_no else i.partial_no end academic_partial,
        coalesce(x.revision,0) context_revision
      from items i left join aulanexo_private.course_agenda_context x on x.kind=i.source and x.item_id=i.id and x.school_id=room.school_id
    ), scoped as (
      select i.*,coalesce(i.academic_term,t.id) final_term,t.name term_name
      from contextual i
      left join lateral (
        select a.id,a.name from public.academic_terms a where a.year_id=school_year and a.school_id=room.school_id and
          (a.id=i.academic_term or i.academic_term is null and (i.created_at at time zone 'America/La_Paz')::date between a.starts_on and a.ends_on)
        order by a.starts_on desc,a.id limit 1
      ) t on true
      where (p_partial is null or i.academic_partial=p_partial)
        and (p_subject is null or i.subject_id=p_subject)
        and (p_term is null or coalesce(i.academic_term,t.id)=p_term)
    ), annotated as (
      select i.*,
        coalesce(concat_ws(' ',child.first_name,child.last_name),'') student_name,
        coalesce(s.name,'') subject_name,
        coalesce(u.raw_user_meta_data->>'full_name',u.raw_user_meta_data->>'name','Equipo educativo') author_name,
        stats.seen,stats.replied,stats.replies
      from scoped i left join public.students child on child.id=i.student_id
      left join auth.users u on u.id=i.author_id
      left join public.class_subjects cs on cs.id=i.subject_id left join public.school_subjects s on s.id=cs.subject_id
      cross join lateral (
        select coalesce(bool_or(true),false) or (i.source='announcement' and exists(
          select 1 from public.announcement_receipts ar
          where ar.announcement_id=i.id and ar.acknowledged_at is not null
            and (staff or ar.user_id=auth.uid())
            and exists(select 1 from public.student_guardians g join public.students gs on gs.id=g.student_id
              where g.user_id=ar.user_id and g.can_view and g.verified_at is not null and gs.school_id=room.school_id
                and (coalesce(i.student_id,p_student)=gs.id or coalesce(i.student_id,p_student) is null and gs.classroom_id=room.id))
        )) seen,coalesce(bool_or(rr.reply is not null),false) replied,
        coalesce(jsonb_agg(jsonb_build_object('body',rr.reply,'at',rr.replied_at,
          'name',coalesce(ru.raw_user_meta_data->>'full_name',ru.raw_user_meta_data->>'name','Responsable'))
          order by rr.replied_at) filter(where rr.reply is not null),'[]') replies
        from aulanexo_private.course_agenda_receipts rr join public.students rs on rs.id=rr.student_id
        join auth.users ru on ru.id=rr.user_id
        where rr.kind=i.source and rr.item_id=i.id and rr.school_id=room.school_id
          and (coalesce(i.student_id,p_student)=rr.student_id or coalesce(i.student_id,p_student) is null and rs.classroom_id=room.id)
          and (staff or rr.user_id=auth.uid())
      ) stats
    ), counts as (
      select source,id,count(coalesce(student_id,p_student)) recipients,
        count(*) filter(where seen) reads,count(*) filter(where replied) replies
      from annotated group by source,id
    ), unique_items as (
      select distinct on (source,id) * from annotated order by source,id,student_id
    )
    select jsonb_build_object('terms',coalesce((select jsonb_agg(jsonb_build_object('id',t.id,'name',t.name,
      'partials',coalesce(c.partial_count,3)) order by t.starts_on) from public.academic_terms t
      left join aulanexo_private.trimester_capture c on c.term_id=t.id where t.year_id=school_year),'[]'),
      'items',coalesce((select jsonb_agg(jsonb_build_object('source',i.source,'id',i.id,
        'studentId',case when n.recipients<=1 then i.student_id end,'studentName',case when n.recipients<=1 then i.student_name end,
        'subject',i.subject_name,'kind',i.kind,'title',i.title,'body',i.body,'photo',i.photo,'author',i.author_name,
        'createdAt',i.created_at,'term',i.term_name,'termId',i.academic_term,'partial',i.academic_partial,
        'seen',n.reads>0,'replied',n.replies>0,'recipientCount',nullif(n.recipients,0),'readCount',n.reads,'replyCount',n.replies,
        'replies',coalesce((select jsonb_agg(reply.value order by reply.value->>'at') from annotated j
          cross join lateral jsonb_array_elements(j.replies) reply(value) where j.source=i.source and j.id=i.id),'[]'),
        'contextRevision',i.context_revision,'canCorrect',staff and aulanexo_private.may_correct_agenda_context(room.school_id,i.classroom_id,i.subject_id,i.author_id),
        'canRespond',not staff and aulanexo_private.support_id() is null and aulanexo_private.course_item_for_family(i.source,i.id,p_student))
        order by i.created_at desc,i.id) from unique_items i join counts n using(source,id)),'[]'))
  );
end $$;

revoke all on function aulanexo_private.course_item_for_family(text,uuid,uuid) from public,anon,authenticated,service_role;
revoke all on function aulanexo_private.may_correct_agenda_context(uuid,uuid,uuid,uuid) from public,anon,authenticated,service_role;
revoke all on function public.save_course_observation(uuid,uuid,uuid,text,text,text,uuid,integer),
  public.correct_course_agenda_context(text,uuid,integer,uuid,integer,text),
  public.respond_course_agenda(text,uuid,uuid,text),public.course_agenda(uuid,uuid,uuid,integer,uuid) from public,anon;
grant execute on function public.save_course_observation(uuid,uuid,uuid,text,text,text,uuid,integer),
  public.correct_course_agenda_context(text,uuid,integer,uuid,integer,text),
  public.respond_course_agenda(text,uuid,uuid,text),public.course_agenda(uuid,uuid,uuid,integer,uuid) to authenticated;
create trigger course_agenda_receipts_changed after insert or update on aulanexo_private.course_agenda_receipts
for each row execute function aulanexo_private.touch_workspace();
create trigger course_agenda_context_changed after insert or update on aulanexo_private.course_agenda_context
for each row execute function aulanexo_private.touch_workspace();
