import { beforeAll, afterAll, beforeEach, afterEach, it, expect } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { readFileSync, readdirSync } from "node:fs";
const db = new PGlite();
const id = (n: number) =>
  `ef000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const [
  owner,
  director,
  teacher,
  mother,
  kid,
  stranger,
  school,
  other,
  room,
  child,
  teacherId,
] = [1, 2, 3, 4, 5, 6, 20, 21, 30, 40, 50].map(id);
const q = (sql: string, args: unknown[] = []) => db.query<any>(sql, args);
async function as(user: string, sql: string, args: unknown[] = []) {
  await db.exec("savepoint actor;set local role authenticated");
  await q("select set_config('request.jwt.claim.sub',$1,true)", [user]);
  try {
    await q("select workspace_identity()");
    return await q(sql, args);
  } finally {
    await db.exec("rollback to savepoint actor;release savepoint actor");
  }
}
let yearKey = id(60);
beforeAll(async () => {
  await db.exec(
    `create role authenticated;create role anon;create role service_role;create schema auth;create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz,raw_user_meta_data jsonb default '{}');create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;grant usage on schema auth to authenticated,anon;grant execute on function auth.uid() to authenticated,anon;alter default privileges in schema public grant select,insert,update,delete on tables to authenticated,anon;`,
  );
  const migrations = new URL("../supabase/migrations/", import.meta.url);
  for (const file of readdirSync(migrations)
    .filter((f) => f.endsWith(".sql"))
    .sort())
    await db.exec(
      readFileSync(new URL(file, migrations), "utf8").replace(
        "create extension if not exists pgcrypto;",
        "",
      ),
    );

  for (const [user, email] of [
    [owner, "ariasvincent292@gmail.com"],
    [director, "direccion@pruebas.micole.test"],
    [teacher, "docente@pruebas.micole.test"],
    [mother, "familia@pruebas.micole.test"],
    [kid, "estudiante@pruebas.micole.test"],
    [stranger, "outside@example.invalid"],
  ])
    await q(
      "insert into auth.users(id,email,email_confirmed_at) values($1,$2,now())",
      [user, email],
    );
  await q(
    "insert into aulanexo_private.platform_admin_allowlist(email) values('ariasvincent292@gmail.com') on conflict do nothing",
  );
  await q(
    "insert into platform_admins(user_id) values($1) on conflict do nothing",
    [owner],
  );
  await q(
    "insert into schools(id,name,slug,status) values($1,'MiCole pruebas','test-persisted','active'),($2,'Colegio real','real-persisted','active')",
    [school, other],
  );
  await q(
    "insert into aulanexo_private.test_institutions(school_id,updated_by) values($1,$2)",
    [school, owner],
  );
  await q(
    "insert into aulanexo_private.persisted_test_workspaces(school_id,created_by) values($1,$2)",
    [school, owner],
  );
  for (const [user, email, role] of [
    [director, "direccion@pruebas.micole.test", "director"],
    [teacher, "docente@pruebas.micole.test", "teacher"],
    [mother, "familia@pruebas.micole.test", "guardian"],
    [kid, "estudiante@pruebas.micole.test", "student"],
  ])
    await q(
      "insert into aulanexo_private.persisted_test_accounts(user_id,school_id,email,role) values($1,$2,$3,$4)",
      [user, school, email, role],
    );
  await q(
    "insert into school_memberships(school_id,user_id,role) values($1,$2,'director'),($1,$3,'teacher')",
    [school, director, teacher],
  );
  await q(
    "insert into classrooms(id,school_id,name) values($1,$2,'Primero A')",
    [room, school],
  );
  await q(
    "insert into teachers(id,school_id,user_id,name,email,status) values($1,$2,$3,'Docente de pruebas','docente@pruebas.micole.test','active')",
    [teacherId, school, teacher],
  );
  await q(
    "insert into teacher_classrooms(school_id,teacher_id,classroom_id) values($1,$2,$3)",
    [school, teacherId, room],
  );
  await q(
    "insert into students(id,school_id,classroom_id,first_name,last_name,status,profile_complete,mother_name,mother_email) values($1,$2,$3,'Lucía','Ficticia','active',true,'Madre de prueba','familia@pruebas.micole.test')",
    [child, school, room],
  );
  await q(
    "insert into aulanexo_private.student_logins(student_id,school_id,email,enabled,updated_by) values($1,$2,'estudiante@pruebas.micole.test',true,$3)",
    [child, school, owner],
  );
  await q(
    "insert into academic_years(id,school_id,year,name,starts_on,ends_on) values($1,$2,2026,'Gestión 2026','2026-01-01','2026-12-31') on conflict(school_id,year) do nothing",
    [id(60), school],
  );
  yearKey = (
    await q("select id from academic_years where school_id=$1 and year=2026", [
      school,
    ])
  ).rows[0].id;
  await q(
    "insert into enrollment_history(school_id,student_id,classroom_id,year_id,student_name,classroom_name,started_on,status) select $1,$2,$3,$4,'Lucía Ficticia','Primero A','2026-01-01','enrolled' where not exists(select 1 from enrollment_history where student_id=$2)",
    [school, child, room, yearKey],
  );
  await q(
    "insert into academic_terms(id,school_id,year_id,name,starts_on,ends_on) values($1,$2,$3,'Periodo 2026','2026-01-01','2026-12-31')",
    [id(61), school, yearKey],
  );
}, 30000);
afterAll(() => db.close());
beforeEach(() => db.exec("begin"));
afterEach(() => db.exec("rollback"));
async function mutate(user: string, sql: string, args: unknown[] = []) {
  await db.exec("savepoint mutation;set local role authenticated");
  await q("select set_config('request.jwt.claim.sub',$1,true)", [user]);
  try {
    const result = await q(sql, args);
    await db.exec("reset role");
    await q("select set_config('request.jwt.claim.sub','',true)");
    await db.exec("release savepoint mutation");
    return result;
  } catch (e) {
    await db.exec("rollback to savepoint mutation;release savepoint mutation");
    throw e;
  }
}

async function subjectFixture() {
  await q("update classrooms set subjects_enabled=true where id=$1", [room]);
  return (
    await mutate(
      director,
      "select configure_class_subject($1,'Matemáticas',$2::uuid[],true) id",
      [room, [teacherId]],
    )
  ).rows[0].id as string;
}
async function policy(code = "primary6", scheme = "bolivia2026") {
  await mutate(director, "select save_academic_policy($1,$2,$3,'best')", [
    room,
    code,
    scheme,
  ]);
}
async function fillTerm(term: string, subject: string, value = 80) {
  for (const [j, dimension] of ["ser", "saber", "hacer", "self"].entries()) {
    const payload = {
      term_id: term,
      classroom_id: room,
      class_subject_id: subject,
      title: `Evidencia ${dimension}`,
      assessment_date:
        term === id(61)
          ? "2026-03-01"
          : term === id(62)
            ? "2026-06-01"
            : "2026-10-01",
      max_score: 100,
      weight: 1,
      dimension,
    };
    const column = (
      await mutate(teacher, "select save_assessment($1::jsonb) id", [
        JSON.stringify(payload),
      ])
    ).rows[0].id;
    await mutate(teacher, "select save_assessment_scores($1,$2::jsonb)", [
      column,
      JSON.stringify([{ student_id: child, score: value, revision: 0 }]),
    ]);
  }
}
const config = (subject: string) => ({
  days: [1, 2, 3, 4, 5],
  start: 450,
  end: 800,
  periodMinutes: 40,
  breaks: [{ start: 610, end: 640 }],
  loads: [
    {
      classSubjectId: subject,
      classroomId: room,
      teacherId,
      periods: 2,
      blockSize: 1,
    },
  ],
  unavailable: [],
});
const lessons = (subject: string) =>
  [0, 1].map((i) => ({
    classSubjectId: subject,
    classroomId: room,
    teacherId,
    day: 1,
    start: 450 + i * 40,
    end: 490 + i * 40,
  }));
it("valida cruces, jornada, carga y publicación independientemente del generador", async () => {
  const subject = await subjectFixture(),
    c = config(subject),
    ls = lessons(subject);
  const save = (entries: any[], cvalue: any = c) =>
    mutate(director, "select save_timetable($1::jsonb) id", [
      JSON.stringify({
        year_id: yearKey,
        name: "Semana 2026",
        config: cvalue,
        lessons: entries,
      }),
    ]);
  await expect(save([ls[0], ls[0]])).rejects.toThrow(/cruce/);
  await expect(
    save([{ ...ls[0], start: 600, end: 640 }, ls[1]]),
  ).rejects.toThrow(/recreo|jornada/);
  await expect(save([ls[0]])).rejects.toThrow(/carga/i);
  await expect(
    save(ls, { ...c, loads: [{ ...c.loads[0], teacherId: stranger }] }),
  ).rejects.toThrow(/docente/);
  const v = (await save(ls)).rows[0].id;
  await expect(
    as(teacher, "select publish_timetable($1,1)", [v]),
  ).rejects.toThrow(/Dirección|Secretaría/);
  await mutate(director, "select publish_timetable($1,1)", [v]);
  const saved = (await q("select * from timetable_versions where id=$1", [v]))
    .rows[0];
  expect(saved.status).toBe("published");
  expect(saved.revision).toBe(2);
  await expect(
    mutate(director, "select save_timetable($1::jsonb)", [
      JSON.stringify({ ...saved, year_id: yearKey, revision: 2 }),
    ]),
  ).rejects.toThrow(/publicado/);
  await expect(
    as(stranger, "select timetable_workspace($1,null)", [school]),
  ).rejects.toThrow(/acceso/);
});
it("Secretaría solo prepara horarios; Dirección delega la publicación y revoca el acceso", async () => {
  const sub = await subjectFixture();
  await mutate(
    director,
    "select save_timetable_delegate($1,'outside@example.invalid',true,false)",
    [school],
  );
  let identity = (await as(stranger, "select workspace_identity() data"))
    .rows[0].data;
  expect(identity.roles).toContain("scheduler");
  const ws = (
    await as(stranger, "select timetable_workspace($1,null) data", [school])
  ).rows[0].data;
  expect(ws.canManage).toBe(true);
  expect(ws.canApprove).toBe(false);
  expect((await as(stranger, "select id from students")).rows).toHaveLength(0);
  await expect(
    as(
      stranger,
      "select save_academic_policy($1,'primary6','flexible','best')",
      [room],
    ),
  ).rejects.toThrow(/Dirección/);
  const v = (
    await mutate(stranger, "select save_timetable($1::jsonb) id", [
      JSON.stringify({
        year_id: yearKey,
        name: "Secretaría",
        config: config(sub),
        lessons: lessons(sub),
      }),
    ])
  ).rows[0].id;
  await expect(
    as(stranger, "select publish_timetable($1,1)", [v]),
  ).rejects.toThrow(/autorizada/);
  await mutate(
    director,
    "select save_timetable_delegate($1,'outside@example.invalid',true,true)",
    [school],
  );
  await mutate(stranger, "select publish_timetable($1,1)", [v]);
  await mutate(
    director,
    "select save_timetable_delegate($1,'outside@example.invalid',false,false)",
    [school],
  );
  await expect(
    as(stranger, "select timetable_workspace($1,null)", [school]),
  ).rejects.toThrow(/acceso/);
  identity = (await as(stranger, "select workspace_identity() data")).rows[0]
    .data;
  expect(identity.roles).not.toContain("scheduler");
});
it("el algoritmo del cliente no puede ocultar un cruce en otra sede o institución", async () => {
  const sub = await subjectFixture(),
    c = config(sub),
    ls = lessons(sub);
  await q(
    "delete from aulanexo_private.persisted_test_accounts where user_id=$1",
    [teacher],
  );
  const otherTeacher = id(501),
    otherRoom = id(502),
    otherSubject = id(503),
    otherYear = id(504);
  await q(
    "insert into classrooms(id,school_id,name,academic_year) values($1,$2,'Otro paralelo',2026)",
    [otherRoom, other],
  );
  const oy = (
    await q("select id from academic_years where school_id=$1 and year=2026", [
      other,
    ])
  ).rows[0].id;
  await q(
    "insert into teachers(id,school_id,user_id,name,email,status) values($1,$2,$3,'El mismo docente','docente@pruebas.micole.test','active')",
    [otherTeacher, other, teacher],
  );
  await q(
    "insert into timetable_versions(school_id,year_id,name,status,config,lessons,created_by) values($1,$2,'Otro horario','published',$3,$4,$5)",
    [
      other,
      oy,
      JSON.stringify(c),
      JSON.stringify(
        ls.map((l) => ({
          ...l,
          teacherId: otherTeacher,
          classroomId: otherRoom,
        })),
      ),
      director,
    ],
  );
  const v = (
    await mutate(director, "select save_timetable($1::jsonb) id", [
      JSON.stringify({
        year_id: yearKey,
        name: "Semana",
        config: c,
        lessons: ls,
      }),
    ])
  ).rows[0].id;
  await expect(
    as(director, "select publish_timetable($1,1)", [v]),
  ).rejects.toThrow(/otra sede/);
});
it("pondera dimensiones, conserva la nota original y exige aprobación del reforzamiento", async () => {
  const subject = await subjectFixture();
  await policy();
  await fillTerm(id(61), subject, 40);
  let total = (
    await q("select aulanexo_private.grade_total($1,$2,$3,$4) data", [
      id(61),
      child,
      room,
      subject,
    ])
  ).rows[0].data;
  expect(total.score).toBe(40);
  expect(total.classification).toBe("ED");
  const r = (
    await mutate(
      director,
      "select authorize_reinforcement($1,$2,$3,$4,'Apoyo pedagógico documentado') id",
      [id(61), room, subject, child],
    )
  ).rows[0].id;
  await expect(
    as(teacher, "select save_reinforcement($1,1,60,true)", [r]),
  ).rejects.toThrow(/Dirección/);
  await mutate(teacher, "select save_reinforcement($1,1,60,false)", [r]);
  await expect(
    as(director, "select close_academic_term($1)", [id(61)]),
  ).rejects.toThrow(/Faltan notas/);
  await mutate(director, "select save_reinforcement($1,2,60,true)", [r]);
  total = (
    await q("select aulanexo_private.grade_total($1,$2,$3,$4) data", [
      id(61),
      child,
      room,
      subject,
    ])
  ).rows[0].data;
  expect(total.originalScore).toBe(40);
  expect(total.score).toBe(60);
  expect(total.classification).toBe("DA");
  expect(
    (
      await q(
        "select count(*)::int n from academic_reinforcement_changes where reinforcement_id=$1",
        [r],
      )
    ).rows[0].n,
  ).toBe(2);
  await expect(
    as(teacher, "select save_reinforcement($1,3,70,false)", [r]),
  ).rejects.toThrow(/aprobado/);
});
it("una dimensión faltante no se interpreta como cero ni habilita la promoción", async () => {
  const subject = await subjectFixture();
  await policy();
  const c = (
    await mutate(teacher, "select save_assessment($1::jsonb) id", [
      JSON.stringify({
        term_id: id(61),
        classroom_id: room,
        class_subject_id: subject,
        title: "Conocimientos",
        assessment_date: "2026-03-01",
        max_score: 100,
        weight: 1,
        dimension: "saber",
      }),
    ])
  ).rows[0].id;
  await mutate(teacher, "select save_assessment_scores($1,$2::jsonb)", [
    c,
    JSON.stringify([{ student_id: child, score: 100 }]),
  ]);
  const total = (
    await q("select aulanexo_private.grade_total($1,$2,$3,$4) data", [
      id(61),
      child,
      room,
      subject,
    ])
  ).rows[0].data;
  expect(total.score).toBe(null);
  expect(total.missing).toBe(3);
  const result = (
    await as(director, "select promotion_workspace($1,$2,null) data", [
      school,
      yearKey,
    ])
  ).rows[0].data;
  expect(result.students[0].outcome).toBe("pending");
  await expect(
    as(teacher, "select save_assessment($1::jsonb)", [
      JSON.stringify({
        term_id: id(61),
        classroom_id: room,
        class_subject_id: subject,
        title: "Sin dimensión",
        assessment_date: "2026-03-01",
        max_score: 100,
        weight: 1,
      }),
    ]),
  ).rejects.toThrow(/Elige Ser/);
});
async function annualFixture(value = 80, grade = "primary6") {
  const subject = await subjectFixture();
  await policy(grade);
  await q(
    "insert into school_operation_settings(school_id,require_annual_materials) values($1,false) on conflict(school_id) do update set require_annual_materials=false",
    [school],
  );
  await q(
    "update enrollment_history set started_on='2026-01-01' where student_id=$1",
    [child],
  );
  await q("update academic_terms set ends_on='2026-04-30' where id=$1", [
    id(61),
  ]);
  await q(
    "insert into academic_terms(id,school_id,year_id,name,starts_on,ends_on) values($1,$3,$4,'Segundo','2026-05-01','2026-08-31'),($2,$3,$4,'Tercero','2026-09-01','2026-12-31')",
    [id(62), id(63), school, yearKey],
  );
  for (const term of [id(61), id(62), id(63)]) {
    await fillTerm(term, subject, value);
    await mutate(director, "select close_academic_term($1)", [term]);
  }
  await mutate(
    director,
    "select set_academic_year_status($1,true,'Cierre aprobado por Dirección')",
    [yearKey],
  );
  const dest = (
    await mutate(director, "select save_academic_year($1::jsonb) id", [
      JSON.stringify({
        school_id: school,
        year: 2027,
        name: "Gestión 2027",
        starts_on: "2027-01-01",
        ends_on: "2027-12-31",
      }),
    ])
  ).rows[0].id;
  const targetRoom = id(710);
  await q(
    "insert into classrooms(id,school_id,name,academic_year) values($1,$2,'Destino A',2027)",
    [targetRoom, school],
  );
  const targetGrade =
    value < 51 ? grade : grade === "primary6" ? "secondary1" : "secondary6";
  await mutate(
    director,
    "select save_academic_policy($1,$2,'flexible','best')",
    [targetRoom, targetGrade],
  );
  return { subject, dest, targetRoom };
}
it("promueve en lote de sexto de primaria a primero de secundaria, sin repetir cobros y con reintento idempotente", async () => {
  const { dest, targetRoom } = await annualFixture();
  const result = (
    await as(director, "select promotion_workspace($1,$2,$3) data", [
      school,
      yearKey,
      dest,
    ])
  ).rows[0].data.students[0];
  expect(result.outcome).toBe("passed");
  expect(result.targetGrade).toBe("secondary1");
  const before = (await q("select count(*)::int n from school_charges")).rows[0]
    .n;
  const items = JSON.stringify([
    {
      studentId: child,
      fingerprint: result.fingerprint,
      targetClassroomId: targetRoom,
    },
  ]);
  await mutate(director, "select apply_annual_promotion($1,$2,$3,$4::jsonb)", [
    id(801),
    yearKey,
    dest,
    items,
  ]);
  await mutate(director, "select apply_annual_promotion($1,$2,$3,$4::jsonb)", [
    id(801),
    yearKey,
    dest,
    items,
  ]);
  expect(
    (await q("select classroom_id from students where id=$1", [child])).rows[0]
      .classroom_id,
  ).toBe(targetRoom);
  expect(
    (await q("select count(*)::int n from school_charges")).rows[0].n,
  ).toBe(before);
  expect(
    (
      await q(
        "select status from enrollment_history where student_id=$1 and year_id=$2",
        [child, yearKey],
      )
    ).rows[0].status,
  ).toBe("completed");
  expect(
    (await q("select count(*)::int n from promotion_batches")).rows[0].n,
  ).toBe(1);
  await expect(
    as(
      director,
      "select set_academic_year_status($1,false,'Reabrir resultados')",
      [yearKey],
    ),
  ).rejects.toThrow(/reinscripciones/);
});
it("retiene el grado si hay un área anual menor a 51 y rechaza saltos de grado o resultados obsoletos", async () => {
  const { dest, targetRoom } = await annualFixture(50);
  const result = (
    await as(director, "select promotion_workspace($1,$2,$3) data", [
      school,
      yearKey,
      dest,
    ])
  ).rows[0].data.students[0];
  expect(result.outcome).toBe("retained");
  expect(result.targetGrade).toBe("primary6");
  await expect(
    as(director, "select apply_annual_promotion($1,$2,$3,$4::jsonb)", [
      id(802),
      yearKey,
      dest,
      JSON.stringify([
        {
          studentId: child,
          fingerprint: "stale",
          targetClassroomId: targetRoom,
        },
      ]),
    ]),
  ).rejects.toThrow(/cambió/);
  await mutate(
    director,
    "select save_academic_policy($1,'secondary1','flexible','best')",
    [targetRoom],
  );
  await expect(
    as(director, "select apply_annual_promotion($1,$2,$3,$4::jsonb)", [
      id(803),
      yearKey,
      dest,
      JSON.stringify([
        {
          studentId: child,
          fingerprint: result.fingerprint,
          targetClassroomId: targetRoom,
        },
      ]),
    ]),
  ).rejects.toThrow(/grado/);
});
it("sexto de secundaria egresa y conserva las notas y el expediente", async () => {
  const { dest } = await annualFixture(80, "secondary6");
  const result = (
    await as(director, "select promotion_workspace($1,$2,$3) data", [
      school,
      yearKey,
      dest,
    ])
  ).rows[0].data.students[0];
  expect(result.outcome).toBe("graduated");
  await mutate(director, "select apply_annual_promotion($1,$2,$3,$4::jsonb)", [
    id(804),
    yearKey,
    dest,
    JSON.stringify([
      {
        studentId: child,
        fingerprint: result.fingerprint,
        targetClassroomId: null,
      },
    ]),
  ]);
  expect(
    (await q("select status from students where id=$1", [child])).rows[0]
      .status,
  ).toBe("inactive");
  expect(
    (
      await q("select count(*)::int n from report_cards where student_id=$1", [
        child,
      ])
    ).rows[0].n,
  ).toBe(3);
});

it("editar la evidencia original invalida el reforzamiento aprobado y conserva su historial", async () => {
  const subject = await subjectFixture();
  await policy();
  await fillTerm(id(61), subject, 40);
  const r = (
    await mutate(
      director,
      "select authorize_reinforcement($1,$2,$3,$4,'Reforzamiento de saberes') id",
      [id(61), room, subject, child],
    )
  ).rows[0].id;
  await mutate(director, "select save_reinforcement($1,1,70,true)", [r]);
  const a = (
    await q(
      "select a.id,s.revision from assessments a join assessment_scores s on s.assessment_id=a.id where a.classroom_id=$1 limit 1",
      [room],
    )
  ).rows[0];
  await mutate(teacher, "select save_assessment_scores($1,$2::jsonb)", [
    a.id,
    JSON.stringify([{ student_id: child, score: 45, revision: a.revision }]),
  ]);
  const row = (
    await q("select * from academic_reinforcements where id=$1", [r])
  ).rows[0];
  expect(row.status).toBe("pending");
  expect(row.score).toBe("70");
  expect(
    (
      await q(
        "select count(*)::int n from academic_reinforcement_changes where reinforcement_id=$1",
        [r],
      )
    ).rows[0].n,
  ).toBe(2);
});
it("la vista familiar solo expone horarios publicados y la de Secretaría no muestra datos del alumno", async () => {
  const sub = await subjectFixture();
  await q(
    "insert into student_guardians(student_id,user_id,relationship,verified_at,can_view) values($1,$2,'mother',now(),true)",
    [child, mother],
  );
  const c = config(sub),
    ls = lessons(sub);
  const v = (
    await mutate(director, "select save_timetable($1::jsonb) id", [
      JSON.stringify({
        year_id: yearKey,
        name: "Borrador privado",
        config: c,
        lessons: ls,
      }),
    ])
  ).rows[0].id;
  await mutate(director,'select save_academic_year($1::jsonb)',[JSON.stringify({school_id:school,year:2027,name:'Gestión futura',starts_on:'2027-01-01',ends_on:'2027-12-31'})]);
  const defaultYear = (await as(mother,'select timetable_workspace($1,null) data',[school])).rows[0].data;
  expect(defaultYear.years).toHaveLength(1);
  expect(defaultYear.years[0].year).toBe(2026);
  let ws = (
    await as(mother, "select timetable_workspace($1,$2) data", [
      school,
      yearKey,
    ])
  ).rows[0].data;
  expect(ws.canManage).toBe(false);
  expect(ws.versions).toHaveLength(0);
  await mutate(director, "select publish_timetable($1,1)", [v]);
  ws = (
    await as(mother, "select timetable_workspace($1,$2) data", [
      school,
      yearKey,
    ])
  ).rows[0].data;
  expect(ws.versions).toHaveLength(1);
  expect(ws.versions[0].config.unavailable).toBeUndefined();
  expect(ws.versions[0].lessons).toHaveLength(2);
  const family=(await as(mother,"select family_timetable($1) data",[child])).rows[0].data;
  expect(family.versions.map((item:{id:string})=>item.id)).toEqual([v]);
  await expect(as(stranger,"select family_timetable($1)",[child])).rejects.toThrow(/estudiante autorizado/);
});

it("publica el total trimestral inmutable conservando la autoevaluación del alumno y el parcial de sus actividades", async () => {
  const subject = await subjectFixture();
  const term = id(61);
  await policy();
  const capture = "select configure_trimester_capture($1,$2,now()-interval '1 hour',now()+interval '7 days',array[15,40,40,5]::numeric[])";
  await mutate(director, capture, [term, 3]);
  await mutate(director, "select set_trimester_capture_subject($1,$2,true)", [term, subject]);
  const assessment = (await mutate(teacher, "select save_assessment($1::jsonb) id", [JSON.stringify({
    term_id: term, classroom_id: room, class_subject_id: subject, title: "Examen del parcial 3",
    assessment_date: "2026-03-01", max_score: 100, weight: 1, dimension: "saber", partial_no: 3,
  })])).rows[0].id;
  await mutate(teacher, "select save_assessment_scores($1,$2::jsonb)", [assessment,
    JSON.stringify([{ student_id: child, score: 80, revision: 0 }]),
  ]);
  await expect(mutate(director, capture, [term, 2])).rejects.toThrow(/reasigna las evaluaciones/i);
  const studentView = () => as(kid, "select student_trimester_activities($1,$2) data", [child, term]);
  const teacherView = () => as(teacher, "select trimester_teacher_marks($1,$2) data", [term, subject]);
  expect((await studentView()).rows[0].data.subjects[0].activities[0]).toMatchObject({ partial: 3, score: 80 });
  expect((await teacherView()).rows[0].data).toMatchObject({
    weights: [10, 45, 40, 5], rows: [{ self: null, saberSuggestion: { score: 36, graded: 1, total: 1 } }],
  });
  await mutate(kid, "select save_student_self_evaluation($1,$2,4)", [term, subject]);
  const submit = "select submit_trimester_marks($1,$2,$3,$4,36,35,$5)";
  await expect(mutate(teacher, submit, [term, subject, child, 9, 5])).rejects.toThrow(/autoevaluación del estudiante cambió/i);
  await mutate(teacher, submit, [term, subject, child, 9, null]);
  await expect(mutate(teacher, submit, [term, subject, child, 8, null])).rejects.toThrow(/notas enviadas ya están cerradas/i);
  await expect(mutate(kid, "select save_student_self_evaluation($1,$2,3)", [term, subject])).rejects.toThrow(/ya fue enviada/i);
  const centralizer = (actor = director) => as(actor, "select academic_centralizer($1,$2,$3) data", [school, yearKey, term]);
  expect((await centralizer()).rows[0].data.cards).toHaveLength(0);
  await expect(centralizer(teacher)).rejects.toThrow(/solo dirección/i);
  await mutate(director, "select close_academic_term($1)", [term]);
  const data = (await centralizer()).rows[0].data;
  expect(data.roster).toContainEqual(expect.objectContaining({ studentId: child, classroomId: room }));
  expect(data.cards[0].content.subjects[0]).toMatchObject({ score: 84, missing: 0, maxScore: 100 });
});

it("la agenda distingue lectura y respuesta escrita y conserva su contexto académico", async () => {
  const subject = (await mutate(director, "select configure_class_subject_details($1,'Historia',$2,true,$3::jsonb) id", [
    room, [teacherId], JSON.stringify({ area: "Ciencias sociales", modality: "Presencial", specialty: "" }),
  ])).rows[0].id;
  const metadata = await q("select s.academic_area,cs.modality,cs.specialty from school_subjects s join class_subjects cs on cs.subject_id=s.id where cs.id=$1", [subject]);
  expect(metadata.rows[0]).toEqual({ academic_area: "Ciencias sociales", modality: "Presencial", specialty: null });
  await q("insert into student_guardians(student_id,user_id,relationship,verified_at,can_view) values($1,$2,'mother',now(),true)", [child, mother]);
  await q("insert into school_memberships(school_id,user_id,role) values($1,$2,'guardian') on conflict do nothing", [school, mother]);
  const item = id(215);
  await mutate(teacher, "select save_course_observation($1,$2,$3,'positive','Excelente participación',null,$4,2)", [item, child, subject, id(61)]);
  const read = (actor: string, partial = 2) => as(actor, "select course_agenda($1,$2,$3,$4,$5) data", [room, child, id(61), partial, subject]);
  expect((await read(director)).rows[0].data.items[0]).toMatchObject({ title: "Reconocimiento", subject: "Historia", partial: 2, seen: false, replied: false });
  expect((await read(director, 1)).rows[0].data.items).toHaveLength(0);
  expect((await read(mother)).rows[0].data.items[0].canRespond).toBe(true);
  await mutate(mother, "select respond_course_agenda('observation',$1,$2,null)", [item, child]);
  expect((await read(director)).rows[0].data.items[0]).toMatchObject({ seen: true, replied: false });
  await mutate(mother, "select respond_course_agenda('observation',$1,$2,'Gracias por compartir.')", [item, child]);
  expect((await read(director)).rows[0].data.items[0]).toMatchObject({ seen: true, replied: true, replies: [{ body: "Gracias por compartir." }] });
  const announcement = id(217);
  await mutate(director, "select save_announcement($1::jsonb)", [JSON.stringify({
    id: announcement, school_id: school, classroom_id: room, title: "Aviso del parcial", content: "Aviso de prueba",
    audience: "families", requires_acknowledgment: true, term_id: id(61), partial_no: 2,
  })]);
  await mutate(mother, "select respond_course_agenda('announcement',$1,$2,null)", [announcement, child]);
  const confirmation = await q("select acknowledged_at from announcement_receipts where announcement_id=$1 and user_id=$2", [announcement, mother]);
  expect(confirmation.rows[0].acknowledged_at).toBeTruthy();
  const agenda = await as(director, "select course_agenda($1,$2,$3,2,null) data", [room, child, id(61)]);
  expect(agenda.rows[0].data.items).toContainEqual(expect.objectContaining({ id: announcement, partial: 2, seen: true, replied: false }));
});

it("el docente puede completar la autoevaluación pendiente al enviar y el plazo bloquea nuevos envíos", async () => {
  const subject = await subjectFixture();
  const semester = id(61);
  await mutate(director, "select configure_trimester_capture($1,3,now()-interval '7 days',now()-interval '1 minute',array[10,45,40,5]::numeric[])", [semester]);
  await mutate(director, "select set_trimester_capture_subject($1,$2,true)", [semester, subject]);
  const submit = "select submit_trimester_marks($1,$2,$3,10,45,40,5)";
  await expect(mutate(teacher, submit, [semester, subject, child])).rejects.toThrow(/ventana de carga está cerrada/i);
  await mutate(director, "select configure_trimester_capture($1,3,now()-interval '1 hour',now()+interval '7 days',array[10,45,40,5]::numeric[])", [semester]);
  await mutate(teacher, submit, [semester, subject, child]);
  const data = await as(teacher, "select trimester_teacher_marks($1,$2) data", [semester, subject]);
  expect(data.rows[0].data.rows[0]).toMatchObject({ self: 5, source: "teacher" });
});

it("guarda el parcial de asistencia con el trimestre resuelto por fecha", async () => {
  const subject = await subjectFixture();
  await q("update enrollment_history set started_on='2026-01-01' where student_id=$1 and classroom_id=$2", [child, room]);
  const day = "2026-03-02";
  const records = JSON.stringify([{ studentId: child, status: "present", note: "" }]);
  const writeSubject = "select save_subject_attendance($1,$2,'08:00',$3::jsonb,0,true,'',$4)";
  await expect(mutate(teacher, writeSubject, [subject, day, records, 4])).rejects.toThrow(/selecciona un parcial/i);
  await mutate(teacher, writeSubject, [subject, day, records, 2]);
  const getSubject = await as(teacher, "select subject_attendance_workspace($1,$2,'08:00',null) data", [subject, day]);
  expect(getSubject.rows[0].data.period).toEqual({ term: "Periodo 2026", count: 3, partial: 2 });
  const params = [room, day, records, id(216), 2];
  const writeDay = "select save_student_attendance($1,$2,$3::jsonb,0,false,'',$4,null,$5) data";
  const result = (await mutate(teacher, writeDay, params)).rows[0].data;
  expect(result.partial).toBe(2);
  expect((await mutate(teacher, writeDay, params)).rows[0].data).toEqual(result);
  await expect(mutate(teacher, writeDay, [room, day, records, id(216), 1])).rejects.toThrow(/otro parcial/i);
  const getDay = await as(teacher, "select student_attendance_workspace($1,$2,'2026-03-01',null) data", [room, day]);
  expect(getDay.rows[0].data).toMatchObject({ period: { term: "Periodo 2026", count: 3 }, records: [{ partial: 2 }] });
  const week = await as(teacher, "select student_attendance_week($1,$2,null) data", [room, day]);
  expect(week.rows[0].data.days[0]).toMatchObject({ date: day, term: "Periodo 2026", partial: 2 });
  await expect(mutate(director, "select configure_trimester_capture($1,1,null,null,array[10,45,40,5]::numeric[])", [id(61)]))
    .rejects.toThrow(/conserva los parciales/i);
});

it("separa la activación, el borrador y el cierre conservando la planilla previa y una corrección auditada", async () => {
  const term = id(61);
  const subject = await subjectFixture();
  await policy();
  await fillTerm(term, subject, 80);
  const mobile = () => as(teacher, "select gradebook_workspace($1,$2,$3,null) data", [room, subject, term]);
  const window = "select configure_trimester_capture($1,3,$2::timestamptz,$3::timestamptz,array[10,45,40,5]::numeric[])";
  const open = "select configure_trimester_capture($1,3,now()-interval '1 hour',now()+interval '7 days',array[10,45,40,5]::numeric[])";
  const enable = "select set_trimester_capture_subject($1,$2,$3)";
  const preview = (actor = director) => as(actor, "select academic_centralizer_preview($1,$2,$3) data", [school, yearKey, term]);
  await q("insert into school_memberships(school_id,user_id,role) values($1,$2,'director')", [other, stranger]);
  await expect(mutate(stranger, enable, [term, subject, true])).rejects.toThrow(/dirección habilita/i);
  await expect(preview(stranger)).rejects.toThrow(/solo dirección/i);
  await expect(preview(teacher)).rejects.toThrow(/solo dirección/i);
  expect((await mobile()).rows[0].data.roster[0].total.score).toBe(80);
  await mutate(director, "select configure_trimester_capture($1,3,now()+interval '1 day',now()+interval '8 days',array[10,45,40,5]::numeric[])", [term]);
  const raw = (await as(teacher, "select trimester_teacher_marks($1,$2) data", [term, subject])).rows[0].data;
  expect(raw).toMatchObject({ enabled: false, open: false, rows: [] });
  expect((await mobile()).rows[0].data.roster[0].total.score).toBe(80);
  await mutate(director, enable, [term, subject, true]);
  expect((await mobile()).rows[0].data.roster[0].total.score).toBe(80);
  await expect(mutate(director, "select close_academic_term($1)", [term])).rejects.toThrow(/faltan notas finales/i);
  expect((await preview()).rows[0].data.previews[0].content.subjects[0]).toMatchObject({ missing: 1, score: null });
  await mutate(director, open, [term]);
  const pendingAssessment = { term_id: term, classroom_id: room, class_subject_id: subject, title: "Actividad pendiente",
    assessment_date: "2026-03-05", max_score: 100, weight: 1, dimension: "saber" };
  await mutate(teacher, "select save_assessment($1::jsonb)", [JSON.stringify(pendingAssessment)]);
  const suggestion = (await as(teacher, "select trimester_teacher_marks($1,$2) data", [term, subject])).rows[0].data.rows[0].saberSuggestion;
  expect(suggestion).toEqual({ score: 36, graded: 1, total: 2 });
  const row = { student_id: child, ser: 8, saber: 36, hacer: 32, self_mark: 3, expected_self: null, draft_revision: 0 };
  const batch = (submit: boolean, changes = {}) => mutate(teacher, "select save_trimester_capture_batch($1,$2,$3::jsonb,$4)",
    [term, subject, JSON.stringify([{ ...row, ...changes }]), submit]);
  await batch(false);
  expect((await preview()).rows[0].data.previews[0].content.subjects[0]).toMatchObject({ missing: 0, score: 79 });
  await expect(batch(false)).rejects.toThrow(/cambió un borrador/i);
  await mutate(kid, "select save_student_self_evaluation($1,$2,5)", [term, subject]);
  await expect(batch(true, { draft_revision: 1 })).rejects.toThrow(/cambió una autoevaluación/i);
  await batch(true, { draft_revision: 1, expected_self: 5, self_mark: null });
  expect((await mobile()).rows[0].data.roster[0].total.score).toBe(81);
  await mutate(director, window, [term, null, null]);
  const correction = "select correct_trimester_marks($1,$2,$3,$4,9,37,33,$5,'Transcripción verificada en acta')";
  await expect(mutate(teacher, correction, [term, subject, child, 1, 5])).rejects.toThrow(/solo dirección/i);
  await expect(mutate(director, correction, [term, subject, child, 1, 4])).rejects.toThrow(/conserva la autoevaluación/i);
  await mutate(director, correction, [term, subject, child, 1, 5]);
  await expect(mutate(director, correction, [term, subject, child, 1, 5])).rejects.toThrow(/la nota cambió/i);
  const audit = await q("select summary from audit_events where entity='trimester_marks' and entity_id=$1 and school_id=$2", [child, school]);
  expect(audit.rows[0].summary).toMatchObject({ revision: 2, before: { ser: 8, self: 5 }, after: { ser: 9, self: 5 } });
  await mutate(director, "select close_academic_term($1)", [term]);
  const published = (await as(director, "select academic_centralizer($1,$2,$3) data", [school, yearKey, term])).rows[0].data;
  expect(published.cards[0].content.subjects[0].score).toBe(84);
  expect((await preview()).rows[0].data.previews).toHaveLength(0);
  await expect(mutate(director, correction, [term, subject, child, 2, 5])).rejects.toThrow(/trimestre abierto/i);
});

it("agrupa un comunicado dirigido, conserva el detalle familiar y audita su reclasificación", async () => {
  const second = id(291);
  const announcement = id(292);
  const term = id(61);
  await q("insert into students(id,school_id,classroom_id,first_name,last_name,status,profile_complete) values($1,$2,$3,'Segundo','Alumno','active',true)", [second, school, room]);
  await q("insert into student_guardians(student_id,user_id,relationship,verified_at,can_view) values($1,$2,'mother',now(),true)", [child, mother]);
  await q("insert into school_memberships(school_id,user_id,role) values($1,$2,'guardian') on conflict do nothing", [school, mother]);
  await mutate(director, "select save_announcement($1::jsonb)", [JSON.stringify({
    id: announcement, school_id: school, classroom_id: room, target_student_ids: [child, second], title: "Aviso único",
    content: "Reunión durante el trimestre", audience: "families", requires_acknowledgment: true, term_id: term, partial_no: 2,
  })]);
  await mutate(mother, "select respond_course_agenda('announcement',$1,$2,'Confirmo asistencia')", [announcement, child]);
  const agenda = async (partial: number, student: string | null = null) => (await as(director,
    "select course_agenda($1,$2,$3,$4,null) data", [room, student, term, partial])).rows[0].data.items;
  expect(await agenda(2)).toEqual([expect.objectContaining({ id: announcement, recipientCount: 2, readCount: 1, replyCount: 1 })]);
  expect(await agenda(2, child)).toEqual([expect.objectContaining({ id: announcement, recipientCount: 1, readCount: 1, replyCount: 1 })]);
  expect(await agenda(2, second)).toEqual([expect.objectContaining({ id: announcement, recipientCount: 1, readCount: 0, replyCount: 0 })]);
  const correct = "select correct_course_agenda_context('announcement',$1,0,$2,3,'El aviso corresponde al parcial tres')";
  await expect(mutate(teacher, correct, [announcement, term])).rejects.toThrow(/no está disponible/i);
  await mutate(director, correct, [announcement, term]);
  expect(await agenda(2)).toHaveLength(0);
  expect(await agenda(3)).toEqual([expect.objectContaining({ id: announcement, partial: 3, contextRevision: 1, replyCount: 1 })]);
  const stored = await q("select partial_no from announcements where id=$1", [announcement]);
  expect(stored.rows[0].partial_no).toBe(2);
  const audit = await q("select summary from audit_events where entity='course_agenda' and entity_id=$1", [announcement]);
  expect(audit.rows[0].summary).toMatchObject({ before: { partial: 2 }, after: { partial: 3 } });
});

it("mantiene modalidad y especialidad por curso al reutilizar una materia del catálogo", async () => {
  const secondRoom = id(302);
  await q("insert into classrooms(id,school_id,name,academic_year) values($1,$2,'Otro paralelo',2026)", [secondRoom, school]);
  const command = "select configure_class_subject_details($1,'Técnica Tecnológica',$2,true,$3::jsonb) id";
  const first = (await mutate(director, command, [room, [teacherId], JSON.stringify({ area: "Tecnología", modality: "Presencial", specialty: "Robótica" })])).rows[0].id;
  const second = (await mutate(director, command, [secondRoom, [teacherId], JSON.stringify({ modality: "Mixta", specialty: "Electricidad" })])).rows[0].id;
  const entries = await q("select cs.id,cs.subject_id,cs.modality,cs.specialty,s.academic_area from class_subjects cs join school_subjects s on s.id=cs.subject_id where cs.id=any($1)", [[first, second]]);
  const byId = new Map(entries.rows.map(row => [row.id, row]));
  expect(byId.get(first)).toMatchObject({ modality: "Presencial", specialty: "Robótica", academic_area: "Tecnología" });
  expect(byId.get(second)).toMatchObject({ modality: "Mixta", specialty: "Electricidad", academic_area: "Tecnología", subject_id: byId.get(first).subject_id });
});

it("una corrección de la nota original deja el reforzamiento aprobado pendiente de revisión", async () => {
  const term = id(61);
  const subject = await subjectFixture();
  await policy();
  await mutate(director, "select configure_trimester_capture($1,3,now()-interval '1 hour',now()+interval '7 days',array[10,45,40,5]::numeric[])", [term]);
  await mutate(director, "select set_trimester_capture_subject($1,$2,true)", [term, subject]);
  await mutate(teacher, "select submit_trimester_marks($1,$2,$3,5,20,18,2)", [term, subject, child]);
  const reinforcement = (await mutate(director, "select authorize_reinforcement($1,$2,$3,$4,'Refuerzo pedagógico documentado') id", [term, room, subject, child])).rows[0].id;
  await mutate(director, "select save_reinforcement($1,1,60,true)", [reinforcement]);
  await mutate(director, "select correct_trimester_marks($1,$2,$3,1,6,20,18,2,'Corrige transcripción original')", [term, subject, child]);
  const status = await q("select status,revision,approved_by from academic_reinforcements where id=$1", [reinforcement]);
  expect(status.rows[0]).toEqual({ status: "pending", revision: 3, approved_by: null });
  const history = await q("select current_value->>'status' status from academic_reinforcement_changes where reinforcement_id=$1", [reinforcement]);
  expect(history.rows.map(row => row.status)).toEqual(expect.arrayContaining(["approved", "pending"]));
});
