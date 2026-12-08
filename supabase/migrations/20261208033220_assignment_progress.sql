alter table public.assignments add column requires_submission boolean not null default true;

create table aulanexo_private.assignment_progress_marks (
  assignment_id uuid not null references public.assignments(id) on delete cascade,
  student_id uuid not null references public.students(id) on delete cascade,
  school_id uuid not null references public.schools(id),
  actor_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('completed','reviewed')),
  marked_at timestamptz not null default now(),
  primary key (assignment_id,student_id,kind,actor_id)
);
alter table aulanexo_private.assignment_progress_marks enable row level security;
revoke all on aulanexo_private.assignment_progress_marks from public,anon,authenticated,service_role;
create trigger assignment_progress_changed after insert or update or delete on aulanexo_private.assignment_progress_marks
for each row execute function aulanexo_private.touch_workspace();

create function aulanexo_private.assignment_progress_role(p_student uuid) returns text
language sql stable security definer set search_path='' as $$
  select case when s.id=aulanexo_private.student_id_for_user(auth.uid(),s.school_id)
      and aulanexo_private.student_learning_access(s.id) then 'completed'
    when public.family_access(s.id) then 'reviewed' end
  from public.students s where s.id=p_student and auth.uid() is not null
    and aulanexo_private.support_id() is null and aulanexo_private.in_support_school(s.school_id)
$$;
revoke all on function aulanexo_private.assignment_progress_role(uuid) from public,anon,authenticated,service_role;

create function public.assignment_progress_workspace(p_student uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare actor_kind text:=aulanexo_private.assignment_progress_role(p_student);
begin
  if actor_kind is null then raise exception 'Consulta el progreso de tus propias tareas o de tu estudiante autorizado.'; end if;
  return jsonb_build_object('items',coalesce((
    select jsonb_agg(jsonb_build_object('assignmentId',p.assignment_id,'completedAt',p.completed,'reviewedAt',p.reviewed))
    from (select m.assignment_id,max(m.marked_at) filter(where m.kind='completed') completed,
      max(m.marked_at) filter(where m.kind='reviewed' and m.actor_id=auth.uid()) reviewed
      from aulanexo_private.assignment_progress_marks m join public.assignments a on a.id=m.assignment_id and a.school_id=m.school_id
      join public.students s on s.id=m.student_id and s.school_id=a.school_id and s.classroom_id=a.classroom_id
      where s.id=p_student and a.status<>'draft' and (m.kind='completed' or m.actor_id=auth.uid())
      group by m.assignment_id) p),'[]'::jsonb));
end $$;

create function public.set_assignment_progress(p_assignment uuid,p_student uuid,p_done boolean) returns jsonb
language plpgsql security definer set search_path='' as $$
declare actor_kind text:=aulanexo_private.assignment_progress_role(p_student); a public.assignments;
begin
  if actor_kind is null or p_done is null then raise exception 'No tienes permiso para cambiar este estado.'; end if;
  select task.* into a from public.assignments task join public.students s on s.id=p_student
    and s.classroom_id=task.classroom_id and s.school_id=task.school_id where task.id=p_assignment and task.status<>'draft' for share of task;
  if a.id is null or actor_kind='completed' and a.requires_submission then
    raise exception 'Esta tarea no está disponible para marcarla así.';
  end if;
  perform pg_advisory_xact_lock(hashtext('assignment-progress:'||p_assignment::text||p_student::text));
  if p_done then
    insert into aulanexo_private.assignment_progress_marks(assignment_id,student_id,school_id,actor_id,kind)
    values(a.id,p_student,a.school_id,auth.uid(),actor_kind) on conflict do nothing;
    update public.notifications n set read_at=coalesce(n.read_at,now())
      where n.user_id=auth.uid() and n.school_id=a.school_id and n.source_id=a.id
        and n.kind in ('assignment_published','assignment_due_1','assignment_due_3')
        and (actor_kind='completed' or not exists(select 1 from public.students sibling
          where sibling.school_id=a.school_id and sibling.classroom_id=a.classroom_id and sibling.id<>p_student
          and public.family_access(sibling.id) and not exists(select 1 from aulanexo_private.assignment_progress_marks m
            where m.assignment_id=a.id and m.student_id=sibling.id and m.kind='reviewed' and m.actor_id=auth.uid())));
  else
    delete from aulanexo_private.assignment_progress_marks m where m.assignment_id=a.id and m.student_id=p_student
      and m.kind=actor_kind and (actor_kind='completed' or m.actor_id=auth.uid());
  end if;
  return public.assignment_progress_workspace(p_student);
end $$;
revoke all on function public.assignment_progress_workspace(uuid),public.set_assignment_progress(uuid,uuid,boolean) from public,anon;
grant execute on function public.assignment_progress_workspace(uuid),public.set_assignment_progress(uuid,uuid,boolean) to authenticated;

alter function public.save_assignment(jsonb) set schema aulanexo_private;
alter function aulanexo_private.save_assignment(jsonb) rename to save_assignment_before_progress;
revoke all on function aulanexo_private.save_assignment_before_progress(jsonb) from public,anon,authenticated,service_role;
create function public.save_assignment(p_assignment jsonb) returns uuid
language plpgsql security definer set search_path='' as $$
declare target uuid; required boolean;
begin
  target:=aulanexo_private.save_assignment_before_progress(p_assignment);
  if p_assignment ? 'requires_submission' then
    required:=(p_assignment->>'requires_submission')::boolean;
    if required is null then raise exception 'Define si la tarea requiere entrega.'; end if;
    if not required and (exists(select 1 from public.assessments where assignment_id=target)
      or exists(select 1 from public.assignment_submissions where assignment_id=target and status<>'draft')) then
      raise exception 'Conserva la entrega para las tareas con calificaciones o trabajos enviados.';
    end if;
    update public.assignments set requires_submission=required where id=target and requires_submission is distinct from required;
  end if;
  return target;
end $$;
revoke all on function public.save_assignment(jsonb) from public,anon;
grant execute on function public.save_assignment(jsonb) to authenticated;

alter function aulanexo_private.assert_assignment_writer(uuid) rename to assert_assignment_writer_before_progress;
create function aulanexo_private.assert_assignment_writer(p_assignment uuid) returns uuid
language plpgsql security definer set search_path='' as $$
declare child uuid;
begin
  child:=aulanexo_private.assert_assignment_writer_before_progress(p_assignment);
  if not exists(select 1 from public.assignments where id=p_assignment and requires_submission) then
    raise exception 'Esta tarea se marca como hecha desde la lista y no requiere una entrega.';
  end if;
  return child;
end
$$;
revoke all on function aulanexo_private.assert_assignment_writer(uuid),
  aulanexo_private.assert_assignment_writer_before_progress(uuid) from public,anon,authenticated,service_role;
