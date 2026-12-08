create function public.academic_centralizer(p_school_id uuid,p_year_id uuid,p_term_id uuid default null)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare
  school_year public.academic_years;
  term public.academic_terms;
begin
  if auth.uid() is null or public.is_platform_admin() or not public.school_director(p_school_id)
     or not aulanexo_private.in_support_school(p_school_id) then
    raise exception 'Solo Dirección consulta el centralizador de su institución.';
  end if;
  select * into school_year from public.academic_years where id=p_year_id and school_id=p_school_id;
  if school_year.id is null then raise exception 'Selecciona una gestión de esta institución.'; end if;

  select * into term from public.academic_terms
  where year_id=school_year.id and school_id=p_school_id and (p_term_id is null or id=p_term_id)
  order by (starts_on <= (now() at time zone 'America/La_Paz')::date) desc,
    case when starts_on <= (now() at time zone 'America/La_Paz')::date then starts_on end desc,
    starts_on asc,id
  limit 1;
  if p_term_id is not null and term.id is null then
    raise exception 'Selecciona un trimestre de esta gestión.';
  end if;

  return (
    with published as (
      select distinct on (student_id,classroom_id)
        id,student_id,classroom_id,term_id,revision,published_at,content
      from public.report_cards
      where school_id=p_school_id and term_id=term.id and published_at is not null and revoked_at is null
      order by student_id,classroom_id,revision desc,id
    ), roster as (
      select distinct on (student_id,classroom_id) student_id,classroom_id,student_name
      from public.enrollment_history
      where school_id=p_school_id and year_id=school_year.id
        and started_on<=term.ends_on and coalesce(ended_on,term.ends_on)>=term.starts_on
      order by student_id,classroom_id,started_on desc,id
    ), courses as (
      select r.id,r.name from public.classrooms r
      where r.school_id=p_school_id and (
        r.academic_year=school_year.year and r.active
        or exists(select 1 from roster e where e.classroom_id=r.id)
        or exists(select 1 from published c where c.classroom_id=r.id)
      )
    )
    select jsonb_build_object(
      'year',school_year.year,'termId',term.id,
      'passMark',coalesce((select pass_mark from public.institution_academic_settings where school_id=p_school_id),51),
      'terms',coalesce((select jsonb_agg(jsonb_build_object('id',t.id,'name',t.name) order by t.starts_on,t.id)
        from public.academic_terms t where t.year_id=school_year.id and t.school_id=p_school_id),'[]'),
      'courses',coalesce((select jsonb_agg(jsonb_build_object('id',r.id,'name',r.name,'subjects',
        coalesce((select jsonb_agg(jsonb_build_object('id',cs.id,'name',s.name) order by s.name,cs.id)
          from public.class_subjects cs join public.school_subjects s on s.id=cs.subject_id and s.school_id=p_school_id
          where cs.classroom_id=r.id and cs.school_id=p_school_id and cs.active),'[]')) order by r.name,r.id) from courses r),'[]'),
      'roster',coalesce((select jsonb_agg(jsonb_build_object('studentId',e.student_id,'classroomId',e.classroom_id,'name',e.student_name)
        order by e.student_name,e.student_id,e.classroom_id) from roster e),'[]'),
      'cards',coalesce((select jsonb_agg(jsonb_build_object('id',c.id,'studentId',c.student_id,'classroomId',c.classroom_id,
        'termId',c.term_id,'revision',c.revision,'publishedAt',c.published_at,'content',c.content)
        order by c.classroom_id,c.content->>'studentName',c.student_id) from published c),'[]')
    )
  );
end
$$;

revoke all on function public.academic_centralizer(uuid,uuid,uuid) from public,anon;
grant execute on function public.academic_centralizer(uuid,uuid,uuid) to authenticated;
