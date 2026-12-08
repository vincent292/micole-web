create index assignments_published_due_at on public.assignments(due_at)
where status='published' and due_at is not null;

create function aulanexo_private.assignment_reminder_child(p_assignment uuid,p_recipient uuid) returns uuid
language sql stable security definer set search_path='' as $$
  select s.id
  from public.assignments a join public.students s on s.school_id=a.school_id and s.classroom_id=a.classroom_id
  where a.id=p_assignment and a.status='published' and a.due_at>now()
    and aulanexo_private.financial_learning_access(s.id)
    and exists(select 1 from auth.users u where u.id=p_recipient and u.email_confirmed_at is not null)
    and (
      (aulanexo_private.student_id_for_user(p_recipient,a.school_id)=s.id
      and not exists(select 1 from aulanexo_private.assignment_progress_marks m
        where m.assignment_id=a.id and m.student_id=s.id and m.kind='completed')
      and not exists(select 1 from public.assignment_submissions sub where sub.assignment_id=a.id
        and sub.student_id=s.id and sub.status in ('submitted','reviewed')))
      or
      (public.has_school_role_for_user(p_recipient,a.school_id,'guardian')
      and exists(select 1 from public.student_guardians g where g.student_id=s.id and g.user_id=p_recipient
        and g.can_view and g.verified_at is not null)
      and not exists(select 1 from aulanexo_private.assignment_progress_marks m
        where m.assignment_id=a.id and m.student_id=s.id and m.kind='reviewed' and m.actor_id=p_recipient))
    )
  order by s.id limit 1
$$;

create function aulanexo_private.send_assignment_due_reminders() returns void
language sql security definer set search_path='' as $$
  with reminders as (
    select a.id,a.school_id,a.classroom_id,
      (a.due_at at time zone 'America/La_Paz')::date-(now() at time zone 'America/La_Paz')::date as days
    from public.assignments a
    where a.status='published' and a.due_at is not null
      and a.due_at>=(((now() at time zone 'America/La_Paz')::date+1)::timestamp at time zone 'America/La_Paz')
      and a.due_at<(((now() at time zone 'America/La_Paz')::date+4)::timestamp at time zone 'America/La_Paz')
  ), eligible as (
    select r.*,candidate.user_id,aulanexo_private.assignment_reminder_child(r.id,candidate.user_id) as student_id
    from reminders r
    cross join lateral (
      select g.user_id from public.students s join public.student_guardians g on g.student_id=s.id
      where s.school_id=r.school_id and s.classroom_id=r.classroom_id and g.can_view and g.verified_at is not null
      union
      select u.id from public.students s join aulanexo_private.student_logins l on l.student_id=s.id
      join auth.users u on lower(u.email)=l.email
      where s.school_id=r.school_id and s.classroom_id=r.classroom_id and l.enabled and u.email_confirmed_at is not null
    ) candidate
    where r.days in (1,3)
  )
  insert into public.notifications(user_id,school_id,classroom_id,student_id,kind,source_id,title,body,target)
  select user_id,school_id,classroom_id,student_id,'assignment_due_'||days,id,
    'Tarea próxima a vencer',case days when 1 then 'Tienes una tarea que vence mañana.' else 'Tienes una tarea que vence en tres días.' end,
    'assignments'
  from eligible where student_id is not null
  on conflict(user_id,kind,source_id) do nothing
$$;

create policy assignment_due_reminders_read on public.notifications for select to authenticated using(
  user_id=auth.uid() and kind in ('assignment_due_1','assignment_due_3')
  and exists(select 1 from public.assignments a where a.id=source_id and a.status='published'
    and public.learning_room_visible(a.school_id,a.classroom_id))
);

alter function aulanexo_private.push_notice_visible(uuid) rename to push_notice_visible_before_assignment_reminders;
create function aulanexo_private.push_notice_visible(p_id uuid) returns boolean
language plpgsql security definer set search_path='' as $$
declare notice public.notifications; deadline timestamptz;
begin
  select * into notice from public.notifications where id=p_id;
  if notice.kind in ('assignment_due_1','assignment_due_3') then
    select due_at into deadline from public.assignments where id=notice.source_id;
    return notice.read_at is null and notice.created_at>=now()-interval '48 hours'
      and (deadline at time zone 'America/La_Paz')::date-(now() at time zone 'America/La_Paz')::date
        between 0 and right(notice.kind,1)::integer
      and aulanexo_private.assignment_reminder_child(notice.source_id,notice.user_id) is not null;
  end if;
  return aulanexo_private.push_notice_visible_before_assignment_reminders(p_id);
end
$$;
revoke all on function aulanexo_private.assignment_reminder_child(uuid,uuid),
  aulanexo_private.send_assignment_due_reminders(),aulanexo_private.push_notice_visible(uuid),
  aulanexo_private.push_notice_visible_before_assignment_reminders(uuid) from public,anon,authenticated,service_role;

do $$
begin
  if exists(select 1 from pg_extension where extname='pg_cron') then
    execute 'select cron.schedule($1,$2,$3)' using 'micole-assignment-reminders','0 12 * * *',
      'select aulanexo_private.send_assignment_due_reminders();';
  end if;
end
$$;
