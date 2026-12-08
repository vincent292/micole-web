alter table public.assessments add column partial_no smallint check (partial_no between 1 and 12);

create table aulanexo_private.trimester_capture (
  term_id uuid primary key references public.academic_terms(id),
  school_id uuid not null references public.schools(id),
  partial_count smallint not null check (partial_count between 1 and 12),
  opens_at timestamptz,
  closes_at timestamptz,
  weights numeric[] not null default array[10,45,40,5]::numeric[],
  updated_by uuid not null references auth.users(id),
  updated_at timestamptz not null default now(),
  check ((opens_at is null and closes_at is null) or opens_at < closes_at)
);
create table aulanexo_private.trimester_marks (
  term_id uuid not null references public.academic_terms(id),
  subject_id uuid not null references public.class_subjects(id),
  student_id uuid not null references public.students(id),
  school_id uuid not null references public.schools(id),
  self_mark numeric not null,
  self_source text not null check (self_source in ('student','teacher')),
  self_actor uuid not null references auth.users(id),
  self_at timestamptz not null default now(),
  weights numeric[] not null,
  ser numeric,
  saber numeric,
  hacer numeric,
  submitted_by uuid references auth.users(id),
  submitted_at timestamptz,
  revision integer not null default 1,
  primary key (term_id,subject_id,student_id)
);
create table aulanexo_private.trimester_capture_subjects (
  term_id uuid not null references public.academic_terms(id),
  subject_id uuid not null references public.class_subjects(id),
  school_id uuid not null references public.schools(id),
  updated_by uuid not null references auth.users(id),
  active boolean not null,
  primary key (term_id,subject_id)
);
create table aulanexo_private.trimester_mark_drafts (
  term_id uuid not null references public.academic_terms(id),
  subject_id uuid not null references public.class_subjects(id),
  student_id uuid not null references public.students(id),
  school_id uuid not null references public.schools(id),
  ser numeric,
  saber numeric,
  hacer numeric,
  self_mark numeric,
  revision integer not null default 1,
  updated_by uuid not null references auth.users(id),
  primary key (term_id,subject_id,student_id)
);
revoke all on aulanexo_private.trimester_capture,aulanexo_private.trimester_marks,
  aulanexo_private.trimester_capture_subjects,aulanexo_private.trimester_mark_drafts from public,anon,authenticated,service_role;
alter table aulanexo_private.trimester_capture enable row level security;
alter table aulanexo_private.trimester_marks enable row level security;
alter table aulanexo_private.trimester_capture_subjects enable row level security;
alter table aulanexo_private.trimester_mark_drafts enable row level security;

create function aulanexo_private.capture_subject_enabled(p_term uuid,p_subject uuid) returns boolean
language sql stable security definer set search_path='' as $$
  select exists(select 1 from aulanexo_private.trimester_capture_subjects
    where term_id=p_term and subject_id=p_subject and active);
$$;

create function aulanexo_private.capture_weights(p_room uuid,p_weights numeric[]) returns numeric[]
language sql stable security definer set search_path='' as $$
  select case when exists(select 1 from public.academic_class_policies where classroom_id=p_room and scheme='bolivia2026')
    then array[10,45,40,5]::numeric[] else coalesce(p_weights,array[10,45,40,5]::numeric[]) end;
$$;
create function aulanexo_private.capture_open(p_term public.academic_terms,p_capture aulanexo_private.trimester_capture) returns boolean
language sql stable set search_path='' as $$
  select coalesce(p_term.status='open' and now()>=p_capture.opens_at and now()<p_capture.closes_at
    and exists(select 1 from public.academic_years where id=p_term.year_id and status='open'),false);
$$;
create function aulanexo_private.capture_enrolled(p_term public.academic_terms,p_room uuid,p_student uuid) returns boolean
language sql stable security definer set search_path='' as $$
  select exists(select 1 from public.enrollment_history where school_id=p_term.school_id and year_id=p_term.year_id
    and classroom_id=p_room and student_id=p_student
    and started_on<=p_term.ends_on and coalesce(ended_on,p_term.ends_on)>=p_term.starts_on);
$$;

create function public.configure_trimester_capture(p_term uuid,p_count integer,p_start timestamptz,p_end timestamptz,p_weights numeric[])
returns void language plpgsql security definer set search_path='' as $$
declare t public.academic_terms; old_capture aulanexo_private.trimester_capture;
begin
  select * into t from public.academic_terms where id=p_term for update;
  if t.id is null or not public.school_director(t.school_id) or not aulanexo_private.in_support_school(t.school_id)
     or aulanexo_private.support_id() is not null
     or t.status<>'open' or not exists(select 1 from public.academic_years where id=t.year_id and status='open') then
    raise exception 'Solo Dirección configura la captura de un trimestre abierto.';
  end if;
  if p_count is null or p_count not between 1 and 12 then raise exception 'Configura de 1 a 12 parciales.'; end if;
  if (p_start is null)<>(p_end is null) or p_start>=p_end then raise exception 'Revisa las fechas de apertura y cierre.'; end if;
  if coalesce(cardinality(p_weights),0)<>4 or array_ndims(p_weights)<>1 or
     exists(select 1 from unnest(p_weights) w where w is null or w<=0 or w>=100) or
     (select sum(w) from unnest(p_weights) w)<>100 then raise exception 'Los cuatro máximos deben sumar 100 puntos.'; end if;
  if exists(select 1 from public.assessments where term_id=t.id and partial_no>p_count) then
    raise exception 'Reasigna las evaluaciones antes de eliminar su parcial.';
  end if;
  select * into old_capture from aulanexo_private.trimester_capture where term_id=t.id;
  if old_capture.weights is distinct from p_weights and (exists(select 1 from aulanexo_private.trimester_marks where term_id=t.id)
    or exists(select 1 from aulanexo_private.trimester_mark_drafts where term_id=t.id)) then
    raise exception 'Conserva la ponderación cuando ya se registraron autoevaluaciones o notas.';
  end if;
  insert into aulanexo_private.trimester_capture(term_id,school_id,partial_count,opens_at,closes_at,weights,updated_by)
  values(t.id,t.school_id,p_count,p_start,p_end,p_weights,aulanexo_private.actor_uid())
  on conflict(term_id) do update set partial_count=excluded.partial_count,opens_at=excluded.opens_at,
    closes_at=excluded.closes_at,weights=excluded.weights,updated_by=excluded.updated_by,updated_at=now();
end $$;

create function public.set_trimester_capture_subject(p_term uuid,p_subject uuid,p_enabled boolean)
returns void language plpgsql security definer set search_path='' as $$
declare t public.academic_terms; cs public.class_subjects;
begin
  select * into t from public.academic_terms where id=p_term for update;
  select * into cs from public.class_subjects where id=p_subject and active;
  if t.id is null or t.status<>'open' or t.school_id is distinct from cs.school_id or p_enabled is null
    or aulanexo_private.support_id() is not null
    or not public.school_director(t.school_id) or not aulanexo_private.in_support_school(t.school_id)
    or not exists(select 1 from public.classrooms r join public.academic_years y on y.id=t.year_id
      where r.id=cs.classroom_id and r.school_id=t.school_id and r.academic_year=y.year and y.status='open')
    or exists(select 1 from public.academic_class_policies ap where ap.classroom_id=cs.classroom_id and ap.scheme='qualitative') then
    raise exception 'Dirección habilita la carga de una materia numérica del trimestre abierto.';
  end if;
  if not p_enabled and exists(select 1 from aulanexo_private.trimester_marks m
    where m.term_id=t.id and m.subject_id=cs.id and m.submitted_at is not null) then
    raise exception 'Esta materia ya tiene notas enviadas. Puedes pausar su carga desde la ventana del trimestre.';
  end if;
  insert into aulanexo_private.trimester_capture_subjects(term_id,subject_id,school_id,updated_by,active)
  values(t.id,cs.id,t.school_id,aulanexo_private.actor_uid(),p_enabled)
  on conflict(term_id,subject_id) do update set active=excluded.active,updated_by=excluded.updated_by;
end $$;

-- Keep the assessment write path and its existing locks and validation.
alter function public.save_assessment(jsonb) set schema aulanexo_private;
alter function aulanexo_private.save_assessment(jsonb) rename to save_assessment_before_partials;
create or replace function public.save_assessment(p_assessment jsonb) returns uuid
language plpgsql security definer set search_path='' as $$
declare target uuid; partial integer;
begin
  target:=aulanexo_private.save_assessment_before_partials(p_assessment);
  if p_assessment ? 'partial_no' then
    partial:=nullif(p_assessment->>'partial_no','')::integer;
    if partial is not null and not exists(select 1 from public.assessments a
      left join aulanexo_private.trimester_capture c on c.term_id=a.term_id
      where a.id=target and partial between 1 and coalesce(c.partial_count,3)) then
      raise exception 'El parcial no está configurado para este trimestre.';
    end if;
    update public.assessments set partial_no=partial where id=target;
  end if;
  return target;
end $$;

-- The task and its generated assessment share the same transaction.
create or replace function public.save_assignment(p_assignment jsonb) returns uuid language plpgsql security definer set search_path='' as $$
declare target uuid;linked public.assessments;task public.assignments;column_id uuid;begin
 target:=aulanexo_private.save_assignment_without_gradebook(p_assignment);select * into task from public.assignments where id=target;
 if coalesce((p_assignment->>'gradeable')::boolean,false) then
  if task.status='draft' then raise exception 'Publica la tarea para crear su columna de notas.';end if;
  if nullif(p_assignment->>'term_id','') is null then raise exception 'Elige el periodo de la tarea puntuable.';end if;
  select * into linked from public.assessments where assignment_id=target and term_id=(p_assignment->>'term_id')::uuid;
  column_id:=public.save_assessment((case when p_assignment ? 'partial_no' then jsonb_build_object('partial_no',p_assignment->'partial_no') else '{}'::jsonb end) || jsonb_build_object('id',linked.id,'term_id',p_assignment->>'term_id','classroom_id',task.classroom_id,'class_subject_id',task.class_subject_id,'assignment_id',target,'title',task.title,'assessment_date',p_assignment->>'assessment_date','max_score',task.max_score,'weight',coalesce(nullif(p_assignment->>'grade_weight','')::numeric,1)));
  if linked.id is null then perform public.import_assignment_scores(column_id);end if;
 elsif exists(select 1 from public.assessments where assignment_id=target and max_score<>task.max_score) then raise exception 'La tarea vinculada conserva su máximo; edita su evaluación junto con la tarea.';end if;
 return target;
end $$;

create function aulanexo_private.capture_suggestion(p_term uuid,p_subject uuid,p_student uuid,p_dimension text,p_max numeric)
returns jsonb language sql stable security definer set search_path='' as $$
  select jsonb_build_object('graded',count(s.score),'total',count(*),'score',
    round(sum(s.score/a.max_score*a.weight*p_max)/nullif(sum(a.weight) filter(where s.score is not null),0),2))
  from public.assessments a
  left join public.assessment_scores s on s.assessment_id=a.id and s.student_id=p_student
  where a.term_id=p_term and a.class_subject_id=p_subject and a.dimension=p_dimension and a.grading_type='numeric'
    and not coalesce(s.exempt,false)
$$;

create function public.trimester_teacher_marks(p_term uuid,p_subject uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare t public.academic_terms; cs public.class_subjects; c aulanexo_private.trimester_capture; caps numeric[]; enabled boolean;
begin
  select * into t from public.academic_terms where id=p_term;
  select * into cs from public.class_subjects where id=p_subject and active;
  if t.id is null or cs.school_id is distinct from t.school_id or not aulanexo_private.in_support_school(t.school_id)
    or not public.learning_can_manage(cs.classroom_id,cs.id)
    or not exists(select 1 from public.classrooms r join public.academic_years y on y.id=t.year_id
      where r.id=cs.classroom_id and r.academic_year=y.year) then
    raise exception 'La materia o el trimestre no corresponde a tu asignación.';
  end if;
  select * into c from aulanexo_private.trimester_capture where term_id=t.id;
  caps:=aulanexo_private.capture_weights(cs.classroom_id,c.weights);
  enabled:=aulanexo_private.capture_subject_enabled(t.id,cs.id);
  return jsonb_build_object('canConfigure',public.school_director(t.school_id) and aulanexo_private.support_id() is null,
    'enabled',enabled,'count',coalesce(c.partial_count,3),
    'opensAt',c.opens_at,'closesAt',c.closes_at,'open',enabled and aulanexo_private.capture_open(t,c),'weights',caps,
    'institutionWeights',coalesce(c.weights,array[10,45,40,5]::numeric[]),
    'rows',case when not enabled then '[]'::jsonb else coalesce((
      select jsonb_agg(jsonb_build_object('id',s.id,'name',concat_ws(' ',s.first_name,s.last_name),
        'self',m.self_mark,'source',m.self_source,'ser',m.ser,'saber',m.saber,'hacer',m.hacer,'submittedAt',m.submitted_at,
        'revision',m.revision,'weights',case when m.submitted_at is not null then m.weights else caps end,
        'draft',case when d.student_id is not null and m.submitted_at is null then
          jsonb_build_object('ser',d.ser,'saber',d.saber,'hacer',d.hacer,'self',d.self_mark,'revision',d.revision) end,
        'saberSuggestion',case when m.submitted_at is null then aulanexo_private.capture_suggestion(t.id,cs.id,s.id,'saber',caps[2]) end,
        'hacerSuggestion',case when m.submitted_at is null then aulanexo_private.capture_suggestion(t.id,cs.id,s.id,'hacer',caps[3]) end)
        order by s.last_name,s.first_name,s.id)
      from public.students s left join aulanexo_private.trimester_marks m on m.term_id=t.id and m.subject_id=cs.id and m.student_id=s.id
      left join aulanexo_private.trimester_mark_drafts d on d.term_id=t.id and d.subject_id=cs.id and d.student_id=s.id
      where s.school_id=t.school_id and aulanexo_private.capture_enrolled(t,cs.classroom_id,s.id)
    ),'[]') end);
end $$;

create function public.save_trimester_capture_batch(p_term uuid,p_subject uuid,p_rows jsonb,p_submit boolean)
returns void language plpgsql security definer set search_path='' as $$
declare t public.academic_terms; cs public.class_subjects; c aulanexo_private.trimester_capture;
  caps numeric[]; item record; m aulanexo_private.trimester_marks; d aulanexo_private.trimester_mark_drafts;
begin
  select * into t from public.academic_terms where id=p_term for update;
  select * into cs from public.class_subjects where id=p_subject and active;
  if t.id is null or cs.school_id is distinct from t.school_id or not aulanexo_private.in_support_school(t.school_id)
    or not public.learning_can_manage(cs.classroom_id,cs.id)
    or not aulanexo_private.capture_subject_enabled(t.id,cs.id)
    or exists(select 1 from public.academic_class_policies ap where ap.classroom_id=cs.classroom_id and ap.scheme='qualitative') then
    raise exception 'La materia no está habilitada para tu asignación.';
  end if;
  select * into c from aulanexo_private.trimester_capture where term_id=t.id;
  if not aulanexo_private.capture_open(t,c) then raise exception 'La ventana de carga está cerrada.'; end if;
  if p_submit is null or jsonb_typeof(p_rows) is distinct from 'array' or jsonb_array_length(p_rows) not between 1 and 1000 then
    raise exception 'Selecciona de 1 a 1000 alumnos.';
  end if;
  if (select count(distinct value->>'student_id') from jsonb_array_elements(p_rows))<>jsonb_array_length(p_rows) then
    raise exception 'Cada alumno debe aparecer una sola vez.';
  end if;
  caps:=aulanexo_private.capture_weights(cs.classroom_id,c.weights);
  for item in select * from jsonb_to_recordset(p_rows) as r(
    student_id uuid,ser numeric,saber numeric,hacer numeric,self_mark numeric,expected_self numeric,draft_revision integer)
    order by student_id
  loop
    if not aulanexo_private.capture_enrolled(t,cs.classroom_id,item.student_id) then
      raise exception 'Hay un alumno fuera del curso o del trimestre.';
    end if;
    select * into m from aulanexo_private.trimester_marks where term_id=t.id and subject_id=cs.id and student_id=item.student_id;
    if m.submitted_at is not null and p_submit then
      if m.self_source='student' and m.self_mark is distinct from item.expected_self then
        raise exception 'La nota se envió con otra autoevaluación. Actualiza la lista.';
      end if;
      perform public.submit_trimester_marks(t.id,cs.id,item.student_id,item.ser,item.saber,item.hacer,
        case when m.self_source='student' then item.expected_self else item.self_mark end);
      continue;
    end if;
    if m.submitted_at is not null then raise exception 'Hay notas definitivas en la selección. Actualiza la lista.'; end if;
    select * into d from aulanexo_private.trimester_mark_drafts where term_id=t.id and subject_id=cs.id and student_id=item.student_id;
    if coalesce(d.revision,0) is distinct from item.draft_revision then
      raise exception 'Cambió un borrador en la selección. Actualiza la lista antes de continuar.';
    end if;
    if p_submit then
      if m.self_mark is distinct from item.expected_self then
        raise exception 'Cambió una autoevaluación en la selección. Revísala antes de enviar.';
      end if;
      perform public.submit_trimester_marks(t.id,cs.id,item.student_id,item.ser,item.saber,item.hacer,item.self_mark);
    else
      if item.ser not between 0 and caps[1] or item.saber not between 0 and caps[2]
        or item.hacer not between 0 and caps[3] or item.self_mark not between 0 and caps[4] then
        raise exception 'Hay una nota de borrador fuera de su máximo.';
      end if;
      insert into aulanexo_private.trimester_mark_drafts(term_id,subject_id,student_id,school_id,ser,saber,hacer,self_mark,updated_by)
      values(t.id,cs.id,item.student_id,t.school_id,item.ser,item.saber,item.hacer,
        case when m.self_source='student' then null else item.self_mark end,aulanexo_private.actor_uid())
      on conflict(term_id,subject_id,student_id) do update set ser=excluded.ser,saber=excluded.saber,hacer=excluded.hacer,
        self_mark=excluded.self_mark,revision=trimester_mark_drafts.revision+1,updated_by=excluded.updated_by;
    end if;
  end loop;
end $$;

create function public.correct_trimester_marks(p_term uuid,p_subject uuid,p_student uuid,p_revision integer,
  p_ser numeric,p_saber numeric,p_hacer numeric,p_self numeric,p_reason text)
returns void language plpgsql security definer set search_path='' as $$
declare t public.academic_terms; cs public.class_subjects; m aulanexo_private.trimester_marks; reason text;
begin
  select * into t from public.academic_terms where id=p_term for update;
  select * into cs from public.class_subjects where id=p_subject and school_id=t.school_id;
  if t.id is null or cs.id is null or t.status<>'open' or not public.school_director(t.school_id)
    or aulanexo_private.support_id() is not null or not aulanexo_private.in_support_school(t.school_id)
    or not exists(select 1 from public.academic_years y where y.id=t.year_id and y.status='open')
    or not aulanexo_private.capture_enrolled(t,cs.classroom_id,p_student) then
    raise exception 'Solo Dirección corrige notas enviadas de un trimestre abierto.';
  end if;
  select * into m from aulanexo_private.trimester_marks
  where term_id=t.id and subject_id=cs.id and student_id=p_student for update;
  if m.submitted_at is null then raise exception 'El alumno todavía no tiene una nota enviada.'; end if;
  if m.revision is distinct from p_revision then raise exception 'La nota cambió. Actualiza la lista.'; end if;
  reason:=trim(coalesce(p_reason,''));
  if length(reason) not between 5 and 500 then raise exception 'Escribe un motivo de 5 a 500 caracteres.'; end if;
  if p_ser is null or p_ser not between 0 and m.weights[1] or p_saber is null or p_saber not between 0 and m.weights[2]
    or p_hacer is null or p_hacer not between 0 and m.weights[3] or p_self is null or p_self not between 0 and m.weights[4]
    or (m.self_source='student' and p_self is distinct from m.self_mark) then
    raise exception 'Revisa los máximos y conserva la autoevaluación registrada por el estudiante.';
  end if;
  if row(m.ser,m.saber,m.hacer,m.self_mark) is not distinct from row(p_ser,p_saber,p_hacer,p_self) then return; end if;
  update aulanexo_private.trimester_marks
    set ser=p_ser,saber=p_saber,hacer=p_hacer,self_mark=p_self,revision=revision+1
    where term_id=t.id and subject_id=cs.id and student_id=p_student;
  insert into public.audit_events(school_id,actor_id,actor_name,entity,entity_id,action,summary)
  values(t.school_id,aulanexo_private.actor_uid(),'Dirección','trimester_marks',p_student,'CORRECT',
    jsonb_build_object('termId',t.id,'subjectId',cs.id,'reason',reason,'revision',m.revision+1,
      'before',jsonb_build_object('ser',m.ser,'saber',m.saber,'hacer',m.hacer,'self',m.self_mark),
      'after',jsonb_build_object('ser',p_ser,'saber',p_saber,'hacer',p_hacer,'self',p_self)));
end $$;

create function public.submit_trimester_marks(p_term uuid,p_subject uuid,p_student uuid,p_ser numeric,p_saber numeric,p_hacer numeric,p_self numeric default null)
returns void language plpgsql security definer set search_path='' as $$
declare t public.academic_terms; cs public.class_subjects; c aulanexo_private.trimester_capture; m aulanexo_private.trimester_marks; caps numeric[]; own_self numeric;
begin
  select * into t from public.academic_terms where id=p_term for update;
  select * into cs from public.class_subjects where id=p_subject and active;
  if t.id is null or cs.school_id is distinct from t.school_id or not aulanexo_private.in_support_school(t.school_id)
    or not public.learning_can_manage(cs.classroom_id,cs.id)
    or not aulanexo_private.capture_enrolled(t,cs.classroom_id,p_student) then
    raise exception 'Solo el docente asignado puede enviar notas de este alumno.';
  end if;
  select * into c from aulanexo_private.trimester_capture where term_id=t.id;
  select * into m from aulanexo_private.trimester_marks where term_id=t.id and subject_id=cs.id and student_id=p_student for update;
  if m.submitted_at is not null then
    if m.ser=p_ser and m.saber=p_saber and m.hacer=p_hacer and (p_self is null or m.self_mark=p_self) then return; end if;
    raise exception 'Las notas enviadas ya están cerradas.';
  end if;
  if not aulanexo_private.capture_subject_enabled(t.id,cs.id) then raise exception 'Dirección debe habilitar la carga de esta materia.'; end if;
  if not aulanexo_private.capture_open(t,c) then raise exception 'La ventana de carga está cerrada.'; end if;
  if exists(select 1 from public.academic_class_policies where classroom_id=cs.classroom_id and scheme='qualitative') then
    raise exception 'Este curso conserva su evaluación cualitativa.';
  end if;
  caps:=aulanexo_private.capture_weights(cs.classroom_id,c.weights);
  if m.self_source='student' and p_self is not null and p_self is distinct from m.self_mark then
    raise exception 'La autoevaluación del estudiante cambió. Actualiza antes de enviar.';
  end if;
  own_self:=coalesce(m.self_mark,p_self);
  if p_ser is null or p_ser not between 0 and caps[1] or p_saber is null or p_saber not between 0 and caps[2]
    or p_hacer is null or p_hacer not between 0 and caps[3] or own_self is null or own_self not between 0 and caps[4] then
    raise exception 'Completa las cuatro dimensiones con valores dentro de sus máximos.';
  end if;
  insert into aulanexo_private.trimester_marks(term_id,subject_id,student_id,school_id,self_mark,self_source,self_actor,weights,ser,saber,hacer,submitted_by,submitted_at)
  values(t.id,cs.id,p_student,t.school_id,own_self,coalesce(m.self_source,'teacher'),coalesce(m.self_actor,aulanexo_private.actor_uid()),
    caps,p_ser,p_saber,p_hacer,aulanexo_private.actor_uid(),now())
  on conflict(term_id,subject_id,student_id) do update set ser=excluded.ser,saber=excluded.saber,hacer=excluded.hacer,
    submitted_by=excluded.submitted_by,submitted_at=excluded.submitted_at,weights=excluded.weights;
end $$;

create function public.save_student_self_evaluation(p_term uuid,p_subject uuid,p_score numeric)
returns void language plpgsql security definer set search_path='' as $$
declare t public.academic_terms; cs public.class_subjects; c aulanexo_private.trimester_capture; child_id uuid; caps numeric[];
begin
  select * into t from public.academic_terms where id=p_term for update;
  select * into cs from public.class_subjects where id=p_subject and active;
  child_id:=aulanexo_private.student_id_for_user(auth.uid(),t.school_id);
  if child_id is null or cs.school_id is distinct from t.school_id or aulanexo_private.support_id() is not null
    or not aulanexo_private.student_learning_access(child_id)
    or not exists(select 1 from public.students where id=child_id and classroom_id=cs.classroom_id)
    or not aulanexo_private.capture_enrolled(t,cs.classroom_id,child_id) then
    raise exception 'Este acceso solo permite registrar tu propia autoevaluación.';
  end if;
  select * into c from aulanexo_private.trimester_capture where term_id=t.id;
  if not aulanexo_private.capture_subject_enabled(t.id,cs.id) or not aulanexo_private.capture_open(t,c) then
    raise exception 'La ventana de autoevaluación está cerrada para esta materia.'; end if;
  if exists(select 1 from public.academic_class_policies where classroom_id=cs.classroom_id and scheme='qualitative') then
    raise exception 'Este curso conserva su evaluación cualitativa.';
  end if;
  caps:=aulanexo_private.capture_weights(cs.classroom_id,c.weights);
  if p_score is null or p_score not between 0 and caps[4] then raise exception 'La autoevaluación está fuera de su máximo.'; end if;
  insert into aulanexo_private.trimester_marks(term_id,subject_id,student_id,school_id,self_mark,self_source,self_actor,weights)
  values(t.id,cs.id,child_id,t.school_id,p_score,'student',auth.uid(),caps)
  on conflict(term_id,subject_id,student_id) do update set self_mark=excluded.self_mark,self_source='student',self_actor=excluded.self_actor,self_at=now(),weights=excluded.weights
  where trimester_marks.submitted_at is null;
  if not found then raise exception 'Tu nota trimestral ya fue enviada.'; end if;
end $$;

create function public.student_trimester_activities(p_student uuid,p_term uuid default null)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare child public.students; t public.academic_terms; c aulanexo_private.trimester_capture; own boolean; caps numeric[];
begin
  select * into child from public.students where id=p_student;
  own:=coalesce(aulanexo_private.student_id_for_user(auth.uid(),child.school_id)=child.id,false)
    and aulanexo_private.support_id() is null and aulanexo_private.student_learning_access(child.id);
  if auth.uid() is null or child.id is null or not aulanexo_private.in_support_school(child.school_id)
    or not (own or public.family_access(child.id)) then raise exception 'Solo esta familia o el alumno pueden consultar sus actividades.'; end if;
  select a.* into t from public.academic_terms a join public.academic_years y on y.id=a.year_id
    join public.classrooms r on r.id=child.classroom_id and r.academic_year=y.year
    where a.school_id=child.school_id and (p_term is null or a.id=p_term)
    order by ((now() at time zone 'America/La_Paz')::date between a.starts_on and a.ends_on) desc,a.starts_on desc limit 1;
  if p_term is not null and t.id is null then raise exception 'El trimestre es de otra gestión.'; end if;
  select * into c from aulanexo_private.trimester_capture where term_id=t.id;
  caps:=aulanexo_private.capture_weights(child.classroom_id,c.weights);
  return jsonb_build_object('termId',t.id,'selfMax',caps[4],'canSelf',own and aulanexo_private.capture_open(t,c)
    and not exists(select 1 from public.academic_class_policies where classroom_id=child.classroom_id and scheme='qualitative'),
    'published',(select card.content from public.report_cards card where card.school_id=child.school_id and card.student_id=child.id
      and card.classroom_id=child.classroom_id and card.term_id=t.id and card.published_at is not null and card.revoked_at is null
      order by card.revision desc limit 1),
    'terms',coalesce((select jsonb_agg(jsonb_build_object('id',a.id,'name',a.name) order by a.starts_on)
      from public.academic_terms a where a.year_id=t.year_id and a.school_id=child.school_id),'[]'),
    'subjects',coalesce((
      select jsonb_agg(jsonb_build_object('id',cs.id,'name',ss.name,'enabled',aulanexo_private.capture_subject_enabled(t.id,cs.id),'self',m.self_mark,'source',m.self_source,'submitted',m.submitted_at is not null,
        'activities',coalesce((select jsonb_agg(jsonb_build_object('id',a.id,'title',a.title,'date',a.assessment_date,'partial',a.partial_no,
          'score',s.score,'max',a.max_score,'qualitative',s.qualitative_score,'exempt',s.exempt,'submission',sub.status)
          order by a.assessment_date,a.id) from public.assessments a
          left join public.assessment_scores s on s.assessment_id=a.id and s.student_id=child.id
          left join public.assignment_submissions sub on sub.assignment_id=a.assignment_id and sub.student_id=child.id
          where a.term_id=t.id and a.class_subject_id=cs.id and a.dimension is distinct from 'self'
            and (a.assignment_id is null or exists(select 1 from public.assignments x where x.id=a.assignment_id and x.status<>'draft'))),'[]'))
        order by ss.name,cs.id)
      from public.class_subjects cs join public.school_subjects ss on ss.id=cs.subject_id
      left join aulanexo_private.trimester_marks m on m.term_id=t.id and m.subject_id=cs.id and m.student_id=child.id
      where cs.classroom_id=child.classroom_id and cs.school_id=child.school_id and cs.active
        and aulanexo_private.capture_enrolled(t,cs.classroom_id,child.id)
    ),'[]'));
end $$;

create function aulanexo_private.capture_total(p_term uuid,p_child uuid,p_room uuid,p_subject uuid)
returns jsonb language sql stable security definer set search_path='' as $$
  select jsonb_build_object('score',case when m.submitted_at is not null then round(m.ser+m.saber+m.hacer+m.self_mark,2) end,
    'max_score',100,'missing',case when m.submitted_at is null then 1 else 0 end,'assessments',4,'exemptions',0,
    'qualitative','[]'::jsonb,'method','dimensions',
    'dimensions',(select jsonb_agg(jsonb_build_object('code',d.code,'max',d.cap,'score',d.score,
      'missing',case when d.score is null then 1 else 0 end) order by d.ordinal)
      from (values (1,'ser',m.ser),(2,'saber',m.saber),(3,'hacer',m.hacer),(4,'self',m.self_mark)) v(ordinal,code,score)
      cross join lateral (select v.ordinal,v.code,v.score,(coalesce(m.weights,aulanexo_private.capture_weights(p_room,c.weights)))[v.ordinal] cap) d))
  from aulanexo_private.trimester_capture c
  left join aulanexo_private.trimester_marks m on m.term_id=c.term_id and m.subject_id=p_subject and m.student_id=p_child
  where c.term_id=p_term and m.submitted_at is not null
    and aulanexo_private.capture_subject_enabled(p_term,p_subject)
    and exists(select 1 from public.class_subjects cs where cs.id=p_subject and cs.classroom_id=p_room and cs.school_id=c.school_id);
$$;

alter function aulanexo_private.dimension_total(uuid,uuid,uuid,uuid) rename to dimension_total_before_capture;
create or replace function aulanexo_private.dimension_total(p_term uuid,p_student uuid,p_room uuid,p_subject uuid)
returns jsonb language sql stable security definer set search_path='' as $$
  select coalesce(aulanexo_private.capture_total(p_term,p_student,p_room,p_subject),
    aulanexo_private.dimension_total_before_capture(p_term,p_student,p_room,p_subject))
$$;

create or replace function aulanexo_private.grade_total(p_term uuid,p_student uuid,p_room uuid,p_subject uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare result jsonb;r public.academic_reinforcements;value numeric;begin
 if exists(select 1 from public.academic_class_policies where classroom_id=p_room and scheme='bolivia2026') then result:=aulanexo_private.dimension_total(p_term,p_student,p_room,p_subject);
 else result:=coalesce(aulanexo_private.capture_total(p_term,p_student,p_room,p_subject),aulanexo_private.grade_total_flexible(p_term,p_student,p_room,p_subject));end if;
 select * into r from public.academic_reinforcements where term_id=p_term and student_id=p_student and classroom_id=p_room and class_subject_id=p_subject;
 if r.id is not null then
  if r.status='approved' then value:=case when r.method='best' then greatest((result->>'score')::numeric,r.score) else r.score end;result:=result||jsonb_build_object('originalScore',result->'score','score',value,'reinforcementScore',r.score);
  else result:=result||jsonb_build_object('missing',coalesce((result->>'missing')::int,0)+1,'reinforcementPending',true);end if;
 end if;
 value:=(result->>'score')::numeric;
 return result||jsonb_build_object('classification',case when value is null then null when value<51 then 'ED' when value<69 then 'DA' when value<85 then 'DO' else 'DP' end);
end $$;

create or replace function public.close_academic_term(p_term_id uuid) returns integer language plpgsql security definer set search_path='' as $$
declare t public.academic_terms;y public.academic_years;h record;card jsonb;counted integer:=0;begin
 select * into t from public.academic_terms where id=p_term_id;
 select * into y from public.academic_years where id=t.year_id for update;
 select * into t from public.academic_terms where id=p_term_id for update;
 if t.id is null or not public.school_director(t.school_id) or y.status<>'open' then raise exception 'Solo Dirección cierra periodos de una gestión abierta.';end if;
 if t.status='closed' then return 0;end if;
 if exists(select 1 from aulanexo_private.trimester_capture_subjects x join public.class_subjects cs on cs.id=x.subject_id and cs.active
   join public.enrollment_history e on e.school_id=t.school_id and e.year_id=t.year_id and e.classroom_id=cs.classroom_id
     and e.started_on<=t.ends_on and coalesce(e.ended_on,t.ends_on)>=t.starts_on
   where x.term_id=t.id and x.active and not exists(select 1 from aulanexo_private.trimester_marks m
     where m.term_id=t.id and m.subject_id=cs.id and m.student_id=e.student_id and m.submitted_at is not null)) then
   raise exception 'Faltan notas finales en materias habilitadas. Revisa el centralizador preliminar antes de publicar.';
 end if;
 for h in select distinct student_id,classroom_id from public.enrollment_history where year_id=t.year_id and started_on<=t.ends_on and coalesce(ended_on,t.ends_on)>=t.starts_on and (exists(select 1 from public.assessments a where a.classroom_id=enrollment_history.classroom_id and a.term_id=t.id)
   or exists(select 1 from aulanexo_private.trimester_capture_subjects x join public.class_subjects cs on cs.id=x.subject_id and cs.active
     where x.term_id=t.id and x.active and cs.classroom_id=enrollment_history.classroom_id)) order by student_id,classroom_id loop
  card:=aulanexo_private.period_card(t.id,h.student_id,h.classroom_id);
  if not coalesce((card->>'complete')::boolean,false) then raise exception 'Faltan notas para %. Completa las evaluaciones o registra una exención con motivo.',card->>'studentName';end if;
  insert into public.report_cards(school_id,term_id,student_id,classroom_id,content,revision) values(t.school_id,t.id,h.student_id,h.classroom_id,card,t.revision+1);counted:=counted+1;
 end loop;
 if counted=0 then raise exception 'No hay estudiantes y evaluaciones para publicar en este periodo.';end if;
 update public.academic_terms set status='closed',closed_at=now(),closed_by=aulanexo_private.actor_uid(),revision=revision+1 where id=t.id;
 return counted;
end $$;

revoke all on function aulanexo_private.capture_weights(uuid,numeric[]),aulanexo_private.capture_open(public.academic_terms,aulanexo_private.trimester_capture),
  aulanexo_private.capture_enrolled(public.academic_terms,uuid,uuid),aulanexo_private.capture_suggestion(uuid,uuid,uuid,text,numeric),
  aulanexo_private.capture_subject_enabled(uuid,uuid),
  aulanexo_private.capture_total(uuid,uuid,uuid,uuid),aulanexo_private.dimension_total_before_capture(uuid,uuid,uuid,uuid),
  aulanexo_private.dimension_total(uuid,uuid,uuid,uuid),
  aulanexo_private.save_assessment_before_partials(jsonb) from public,anon,authenticated,service_role;
revoke all on function public.configure_trimester_capture(uuid,integer,timestamptz,timestamptz,numeric[]),
  public.save_assessment(jsonb),
  public.set_trimester_capture_subject(uuid,uuid,boolean),public.save_trimester_capture_batch(uuid,uuid,jsonb,boolean),
  public.correct_trimester_marks(uuid,uuid,uuid,integer,numeric,numeric,numeric,numeric,text),
  public.trimester_teacher_marks(uuid,uuid),public.submit_trimester_marks(uuid,uuid,uuid,numeric,numeric,numeric,numeric),
  public.save_student_self_evaluation(uuid,uuid,numeric),public.student_trimester_activities(uuid,uuid) from public,anon;
grant execute on function public.configure_trimester_capture(uuid,integer,timestamptz,timestamptz,numeric[]),
  public.save_assessment(jsonb),
  public.set_trimester_capture_subject(uuid,uuid,boolean),public.save_trimester_capture_batch(uuid,uuid,jsonb,boolean),
  public.correct_trimester_marks(uuid,uuid,uuid,integer,numeric,numeric,numeric,numeric,text),
  public.trimester_teacher_marks(uuid,uuid),public.submit_trimester_marks(uuid,uuid,uuid,numeric,numeric,numeric,numeric),
  public.save_student_self_evaluation(uuid,uuid,numeric),public.student_trimester_activities(uuid,uuid) to authenticated;

create or replace function public.gradebook_workspace(p_classroom_id uuid,p_subject_id uuid default null,p_term_id uuid default null,p_student_id uuid default null) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare result jsonb:=aulanexo_private.gradebook_without_dimensions(p_classroom_id,p_subject_id,p_term_id,p_student_id);begin
 return result||jsonb_build_object('partialCount',coalesce((select c.partial_count from aulanexo_private.trimester_capture c where c.term_id=(result->>'termId')::uuid),3),'policy',(select to_jsonb(p) from public.academic_class_policies p where classroom_id=p_classroom_id),'reinforcements',coalesce((select jsonb_agg(to_jsonb(r)) from public.academic_reinforcements r where r.term_id=(result->>'termId')::uuid and r.classroom_id=p_classroom_id and r.class_subject_id=p_subject_id and exists(select 1 from jsonb_array_elements(result->'roster') x where (x->>'studentId')::uuid=r.student_id)),'[]'));
end $$;

create trigger trimester_capture_changed after insert or update on aulanexo_private.trimester_capture
for each row execute function aulanexo_private.touch_workspace();
create trigger trimester_marks_changed after insert or update on aulanexo_private.trimester_marks
for each row execute function aulanexo_private.touch_workspace();
create trigger trimester_subjects_changed after insert or update on aulanexo_private.trimester_capture_subjects
for each row execute function aulanexo_private.touch_workspace();
create trigger trimester_drafts_changed after insert or update on aulanexo_private.trimester_mark_drafts
for each row execute function aulanexo_private.touch_workspace();

create function aulanexo_private.invalidate_trimester_reinforcement() returns trigger
language plpgsql security definer set search_path='' as $$
declare previous public.academic_reinforcements; changed public.academic_reinforcements;
begin
  if new.submitted_at is null or (tg_op='UPDATE' and old.submitted_at is not null
    and row(new.ser,new.saber,new.hacer,new.self_mark) is not distinct from row(old.ser,old.saber,old.hacer,old.self_mark)) then
    return new;
  end if;
  select * into previous from public.academic_reinforcements ar
  where ar.school_id=new.school_id and ar.term_id=new.term_id and ar.class_subject_id=new.subject_id
    and ar.student_id=new.student_id and ar.status='approved' for update;
  if found then
    update public.academic_reinforcements set status='pending',approved_by=null,revision=revision+1,
      updated_by=aulanexo_private.actor_uid(),updated_at=now()
    where id=previous.id returning * into changed;
    insert into public.academic_reinforcement_changes(school_id,reinforcement_id,actor_id,previous,current_value)
    values(previous.school_id,previous.id,aulanexo_private.actor_uid(),to_jsonb(previous),to_jsonb(changed));
  end if;
  return new;
end $$;
revoke all on function aulanexo_private.invalidate_trimester_reinforcement() from public,anon,authenticated,service_role;
create trigger trimester_marks_reinforcement_changed after insert or update of ser,saber,hacer,self_mark,submitted_at
on aulanexo_private.trimester_marks for each row execute function aulanexo_private.invalidate_trimester_reinforcement();

create function aulanexo_private.trimester_preview_card(p_term uuid,p_student uuid,p_room uuid)
returns jsonb language sql stable security definer set search_path='' as $$
  with source as (select aulanexo_private.period_card(p_term,p_student,p_room) content),
  preview as (
    select item.position,case when cfg.active and m.submitted_at is null then
      item.value||jsonb_build_object('score',round(d.ser+d.saber+d.hacer+coalesce(m.self_mark,d.self_mark),2),
        'missing',case when d.ser+d.saber+d.hacer+coalesce(m.self_mark,d.self_mark) is null then 1 else 0 end,
        'maxScore',100,'max_score',100,'assessments',4,'exemptions',0,'qualitative','[]'::jsonb)
      else item.value end as subject
    from source cross join lateral jsonb_array_elements(source.content->'subjects') with ordinality item(value,position)
    left join aulanexo_private.trimester_capture_subjects cfg on cfg.term_id=p_term and cfg.subject_id=(item.value->>'classSubjectId')::uuid
    left join aulanexo_private.trimester_marks m on m.term_id=p_term and m.subject_id=cfg.subject_id and m.student_id=p_student
    left join aulanexo_private.trimester_mark_drafts d on d.term_id=p_term and d.subject_id=cfg.subject_id and d.student_id=p_student
  )
  select content||jsonb_build_object('complete',coalesce((
    select bool_and((subject->>'missing')::integer=0 and (subject->>'assessments')::integer>0) from preview),false),
    'subjects',coalesce((select jsonb_agg(subject order by position) from preview),'[]'::jsonb))
  from source
$$;

create function public.academic_centralizer_preview(p_school_id uuid,p_year_id uuid,p_term_id uuid default null)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare base jsonb:=public.academic_centralizer(p_school_id,p_year_id,p_term_id); term uuid:=(base->>'termId')::uuid;
begin
  return base||jsonb_build_object('previews',coalesce((
    select jsonb_agg(jsonb_build_object('studentId',r->'studentId','classroomId',r->'classroomId',
      'content',aulanexo_private.trimester_preview_card(term,(r->>'studentId')::uuid,(r->>'classroomId')::uuid)))
    from jsonb_array_elements(base->'roster') r
    where exists(select 1 from public.academic_terms t where t.id=term and t.school_id=p_school_id and t.status='open')
  ),'[]'::jsonb));
end $$;
revoke all on function aulanexo_private.trimester_preview_card(uuid,uuid,uuid) from public,anon,authenticated,service_role;
revoke all on function public.academic_centralizer_preview(uuid,uuid,uuid) from public,anon;
grant execute on function public.academic_centralizer_preview(uuid,uuid,uuid) to authenticated;
