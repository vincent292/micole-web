alter table public.student_attendance_sessions add column partial_no smallint check (partial_no between 1 and 12);
alter table aulanexo_private.subject_attendance add column partial_no smallint check (partial_no between 1 and 12);

create function aulanexo_private.attendance_period(p_room uuid,p_day date)
returns table(term_id uuid,term_name text,partial_count integer)
language sql stable security definer set search_path='' as $$
  select t.id,t.name,coalesce(c.partial_count,3)::integer from public.classrooms r
  join public.academic_years y on y.school_id=r.school_id and y.year=coalesce(r.academic_year,extract(year from p_day)::integer)
  join public.academic_terms t on t.year_id=y.id and t.school_id=r.school_id
  left join aulanexo_private.trimester_capture c on c.term_id=t.id
  where r.id=p_room and p_day between t.starts_on and t.ends_on
  order by t.starts_on desc,t.id limit 1;
$$;
revoke all on function aulanexo_private.attendance_period(uuid,date) from public,anon,authenticated,service_role;

create function aulanexo_private.check_attendance_partial(p_room uuid,p_day date,p_partial integer) returns void
language plpgsql security definer set search_path='' as $$
declare term uuid; maximum integer;
begin
  if p_partial is null then return; end if;
  select p.term_id into term from aulanexo_private.attendance_period(p_room,p_day) p;
  perform 1 from public.academic_terms where id=term for share;
  select p.partial_count into maximum from aulanexo_private.attendance_period(p_room,p_day) p where p.term_id=term;
  if maximum is null or p_partial not between 1 and maximum then
    raise exception 'Selecciona un parcial del trimestre de la fecha de asistencia.';
  end if;
end $$;
revoke all on function aulanexo_private.check_attendance_partial(uuid,date,integer) from public,anon,authenticated,service_role;

alter function public.student_attendance_workspace(uuid,date,date,uuid) set schema aulanexo_private;
revoke all on function aulanexo_private.student_attendance_workspace(uuid,date,date,uuid) from public,anon,authenticated,service_role;
create function public.student_attendance_workspace(p_classroom_id uuid,p_day date,p_month date,p_student_id uuid default null)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare result jsonb; context jsonb; history jsonb;
begin
  result:=aulanexo_private.student_attendance_workspace(p_classroom_id,p_day,p_month,p_student_id);
  select jsonb_build_object('term',p.term_name,'count',p.partial_count) into context
  from aulanexo_private.attendance_period(p_classroom_id,p_day) p;
  select coalesce(jsonb_agg(r.value||jsonb_build_object('term',p.term_name,'partial',s.partial_no) order by r.position),'[]') into history
  from jsonb_array_elements(result->'records') with ordinality r(value,position)
  left join public.student_attendance_sessions s on s.id=(r.value->>'sessionId')::uuid
  left join lateral aulanexo_private.attendance_period(s.classroom_id,(r.value->>'date')::date) p on true;
  return result||jsonb_build_object('period',context,'records',history);
end $$;

create function public.save_student_attendance(p_classroom_id uuid,p_day date,p_records jsonb,p_revision integer,
  p_confirm boolean,p_reason text,p_request_id uuid,p_permission_revision text,p_partial integer)
returns jsonb language plpgsql security definer set search_path='' as $$
declare saved jsonb; previous jsonb; school uuid;
begin
  select school_id into school from public.classrooms where id=p_classroom_id;
  if p_request_id is null or not public.may_mark_student_attendance(school,p_classroom_id) then
    raise exception 'Solo el docente asignado puede registrar la asistencia.';
  end if;
  perform pg_advisory_xact_lock(hashtext('student-attendance-'||p_classroom_id::text||p_day::text));
  select s.result into previous from aulanexo_private.attendance_submissions s where s.id=p_request_id and s.actor_id=auth.uid();
  if previous is null then
    perform aulanexo_private.check_attendance_partial(p_classroom_id,p_day,p_partial);
  end if;
  saved:=aulanexo_private.attendance_save_checked(p_classroom_id,p_day,p_records,p_revision,p_confirm,p_reason,p_request_id,p_permission_revision);
  if previous is not null then
    if previous->'partial' is distinct from coalesce(to_jsonb(p_partial),'null'::jsonb) then
      raise exception 'La solicitud ya existe con otro parcial.';
    end if;
    return saved;
  end if;
  update public.student_attendance_sessions set partial_no=p_partial
    where id=(saved->>'id')::uuid and classroom_id=p_classroom_id;
  saved:=saved||jsonb_build_object('partial',p_partial);
  update aulanexo_private.attendance_submissions set result=saved
    where id=p_request_id and actor_id=auth.uid();
  return saved;
end $$;

alter function public.subject_attendance_workspace(uuid,date,text,uuid) set schema aulanexo_private;
revoke all on function aulanexo_private.subject_attendance_workspace(uuid,date,text,uuid) from public,anon,authenticated,service_role;
create function public.subject_attendance_workspace(p_subject uuid,p_day date,p_lesson text,p_student uuid default null)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare result jsonb; context jsonb;
begin
  result:=aulanexo_private.subject_attendance_workspace(p_subject,p_day,p_lesson,p_student);
  select jsonb_build_object('term',p.term_name,'count',p.partial_count,
    'partial',case when (result->>'canWrite')::boolean or jsonb_array_length(result->'records')>0 or jsonb_array_length(result->'roster')>0 then s.partial_no end)
  into context from public.class_subjects cs cross join lateral aulanexo_private.attendance_period(cs.classroom_id,p_day) p
  left join aulanexo_private.subject_attendance s on s.class_subject_id=cs.id and s.attendance_date=p_day and s.lesson=p_lesson
  where cs.id=p_subject;
  return result||jsonb_build_object('period',context);
end $$;

create function public.save_subject_attendance(p_subject uuid,p_day date,p_lesson text,p_records jsonb,p_revision integer,
  p_confirm boolean,p_reason text,p_partial integer)
returns void language plpgsql security definer set search_path='' as $$
declare cs public.class_subjects;
begin
  select * into cs from public.class_subjects where id=p_subject and active;
  if cs.id is null or not public.learning_can_manage(cs.classroom_id,cs.id) then
    raise exception 'Solo el docente de esta materia puede registrar su asistencia.';
  end if;
  perform aulanexo_private.check_attendance_partial(cs.classroom_id,p_day,p_partial);
  perform public.save_subject_attendance(p_subject,p_day,p_lesson,p_records,p_revision,p_confirm,p_reason);
  update aulanexo_private.subject_attendance set partial_no=p_partial
    where class_subject_id=p_subject and attendance_date=p_day and lesson=p_lesson;
end $$;

revoke all on function public.student_attendance_workspace(uuid,date,date,uuid),public.subject_attendance_workspace(uuid,date,text,uuid),
  public.save_student_attendance(uuid,date,jsonb,integer,boolean,text,uuid,text,integer),
  public.save_subject_attendance(uuid,date,text,jsonb,integer,boolean,text,integer) from public,anon;
grant execute on function public.student_attendance_workspace(uuid,date,date,uuid),public.subject_attendance_workspace(uuid,date,text,uuid),
  public.save_student_attendance(uuid,date,jsonb,integer,boolean,text,uuid,text,integer),
  public.save_subject_attendance(uuid,date,text,jsonb,integer,boolean,text,integer) to authenticated;

create or replace function public.student_attendance_week(p_classroom_id uuid,p_day date,p_student_id uuid default null) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare start_day date:=p_day-(extract(isodow from p_day)::integer-1);d date;base jsonb;pupil jsonb;entry jsonb;ids uuid[]:='{}';roster jsonb:='[]';days jsonb:='[]';records jsonb:='[]';first_name text;last_name text;
begin
 if p_day is null then raise exception 'Selecciona una semana válida.';end if;
 for i in 0..6 loop
  d:=start_day+i;
  base:=public.student_attendance_workspace(p_classroom_id,d,date_trunc('month',d)::date,p_student_id);
  if not coalesce((base->>'canManage')::boolean,false) then raise exception 'La hoja del curso está reservada al docente asignado y Dirección. La familia consulta únicamente su historial personal.';end if;
  for pupil in select value from jsonb_array_elements(base->'roster') loop
   if not ((pupil->>'student_id')::uuid=any(ids)) then
    roster:=roster||jsonb_build_array(pupil);
    ids:=array_append(ids,(pupil->>'student_id')::uuid);
   end if;
  end loop;
  for entry in select value from jsonb_array_elements(base->'records') where value->>'date'=d::text loop records:=records||jsonb_build_array(entry);end loop;
  days:=days||jsonb_build_array(base->'schoolDay'||jsonb_build_object('sessionStatus',base->'session'->>'status',
    'term',base->'period'->>'term','partial',base->'session'->'partial_no','studentIds',coalesce((select jsonb_agg(value->>'student_id') from jsonb_array_elements(base->'roster')),'[]')));
 end loop;
 return jsonb_build_object('start',start_day,'roster',roster,'days',days,'records',records);
end $$;

create function aulanexo_private.keep_used_partials() returns trigger
language plpgsql security definer set search_path='' as $$
declare term public.academic_terms; school_year integer;
begin
  if (tg_op='INSERT' and new.partial_count>=3) or (tg_op='UPDATE' and new.partial_count>=old.partial_count) then
    return new;
  end if;
  select * into term from public.academic_terms where id=new.term_id;
  select year into school_year from public.academic_years where id=term.year_id;
  if exists(select 1 from public.student_observations where term_id=term.id and partial_no>new.partial_count)
     or exists(select 1 from public.announcements where term_id=term.id and partial_no>new.partial_count)
     or exists(select 1 from aulanexo_private.course_agenda_context where term_id=term.id and partial_no>new.partial_count)
     or exists(select 1 from aulanexo_private.subject_posts where term_id=term.id and partial_no>new.partial_count)
     or exists(select 1 from public.student_attendance_sessions s join public.classrooms r on r.id=s.classroom_id
       where s.school_id=new.school_id and r.academic_year=school_year and s.attendance_date between term.starts_on and term.ends_on
       and s.partial_no>new.partial_count)
     or exists(select 1 from aulanexo_private.subject_attendance s join public.classrooms r on r.id=s.classroom_id
       where s.school_id=new.school_id and r.academic_year=school_year and s.attendance_date between term.starts_on and term.ends_on
       and s.partial_no>new.partial_count) then
    raise exception 'Conserva los parciales que ya se usaron en la agenda o asistencia.';
  end if;
  return new;
end $$;
revoke all on function aulanexo_private.keep_used_partials() from public,anon,authenticated,service_role;
create trigger preserve_used_partials before insert or update of partial_count on aulanexo_private.trimester_capture
for each row execute function aulanexo_private.keep_used_partials();
