import {readDemoPlanning} from './demo-academic-planning';
import { canManageAssignment } from "./learning";
import {publishWorkspaceChange} from "./workspaceEvents";
import {defaultGradeLabels,type GradeTotal} from "./gradeSheet";
import { makeDemoSeed, makeDemoWorkspace, demoCards } from "./demo-seed";
import { demoRole, publicDemo } from "./demo-config";
import { today, buildSchedule, LICENSE_FEE } from "./billing";
import { chargeBalance } from "./operations";
import type { AppData } from "./types";
import type { SchoolWorkspace } from "./school";
import type { BankPayment } from "./bank";
export const demoDataKey = "micole_public_demo_v1";
const extraKey = "micole_public_demo_school_v1";
const change = "micole:demo-data";
const id = () => crypto.randomUUID(),
  stamp = () => new Date().toISOString();
export function readDemoData(): AppData {
  try {
    const parsed = JSON.parse(localStorage.getItem(demoDataKey) || "null");
    if (
      parsed &&
      Array.isArray(parsed.students) &&
      Array.isArray(parsed.assignments)
    )
      return {...makeDemoSeed(),...parsed,demoRequests:parsed.demoRequests||[],schools:parsed.schools.map((s: AppData["schools"][number])=>({...s,platformEnabled:true,activationEnabled:false}))};
  } catch {
    /* reset corrupted local data */
  }
  return makeDemoSeed();
}
interface Extras {
 careBatchRequests?: Record<string, { actor: string; payload: string; saved: number }>;
 assignmentProgress?: Record<string, { assignmentId: string; completedAt: string | null; reviewedAt: string | null }[]>;
 gradeSettings?:Record<string,{maxCorrections:number;labels:string[]}>;
 gradeRules?:Record<string,string>;
  workspace: SchoolWorkspace;
  payments: (BankPayment & {
    items: { chargeId: string; amount: number }[];
    invoice?: Record<string, string>;
  })[];
  links: Record<
    string,
    {
      studentId: string;
      items: { chargeId: string; amount: number }[];
      expiresAt: string;
      paymentId?: string;
    }
  >;
  files: Record<string, string>;
  batches: Record<string, unknown>;
}
function readExtras(data = readDemoData()): Extras {
  let extra: Extras | undefined;
  try {
    const parsed = JSON.parse(localStorage.getItem(extraKey) || "null");
    if (parsed?.workspace?.years) extra = parsed;
  } catch {
    /* reset corrupted data */
  }
  extra ||= {
    workspace: makeDemoWorkspace(data),
    payments: [],
    links: {},
    files: {},
    batches: {},
  };
  for (const s of data.students) {
    const room = data.classrooms.find((r) => r.id === s.classroomId);
    if (!room) continue;
    const year = extra.workspace.years.find(
      (y) =>
        y.year === (room.academicYear || Number(today().slice(0, 4))) &&
        y.schoolId === s.schoolId,
    );
    if (!year) continue;
    const enrolled = extra.workspace.enrollments.find(
      (e) =>
        e.studentId === s.id && e.yearId === year.id && e.status === "enrolled",
    );
    if (s.status === "inactive") {
      if (enrolled) {
        enrolled.status = "withdrawn";
        enrolled.endedOn = s.withdrawnAt || today();
        enrolled.reason = s.withdrawalReason || "Baja de inscripción";
      }
      continue;
    }
    if (!enrolled)
      extra.workspace.enrollments.push({
        id: `enrollment-${s.id}-${year.id}`,
        studentId: s.id,
        schoolId: s.schoolId,
        classroomId: room.id,
        yearId: year.id,
        studentName: `${s.firstName} ${s.lastName}`,
        classroomName: room.name,
        level: room.level,
        startedOn: s.enrolledAt,
        status: "enrolled",
        reason: "Inscripción de demostración",
        monthlyFee: s.monthlyFee,
      });
  }
  return extra;
}
export function readDemoWorkspace() { return readExtras().workspace; }
export function writeDemoData(data: AppData, notify = false) {
  try {
    localStorage.setItem(demoDataKey, JSON.stringify(data));
  } catch {
    throw new Error(
      "No queda espacio en el navegador. Restablece la demo para continuar.",
    );
  }
  if (notify) window.dispatchEvent(new Event(change));
}
export function subscribeDemo(listener: () => void) {
  const storage = (event: StorageEvent) => {
    if (
      event.key === demoDataKey ||
      event.key === extraKey ||
      event.key === null
    )
      listener();
  };
  window.addEventListener(change, listener);
  window.addEventListener("storage", storage);
  return () => {
    window.removeEventListener(change, listener);
    window.removeEventListener("storage", storage);
  };
}
export function resetDemo() {
  const data = makeDemoSeed();
  localStorage.removeItem(extraKey);
  localStorage.removeItem("micole_public_demo_academic_planning_v1");
  localStorage.removeItem("micole_demo_bolivia_v1");
  localStorage.removeItem("micole_public_demo_tutoring_v1");
  localStorage.removeItem("micole_public_demo_features_v1");
  localStorage.removeItem("micole_public_demo_sites_v1");
  localStorage.removeItem("micole_public_demo_staff_v1");
  localStorage.removeItem("micole_public_demo_student_attendance_v1");
  localStorage.removeItem("micole_demo_school_calendar_v1");
  writeDemoData(data, true);
  return data;
}
const camel = (value: Record<string, any>) =>
  Object.fromEntries(
    Object.entries(value).map(([k, v]) => [
      k.replace(/_([a-z])/g, (_, c: string) => c.toUpperCase()),
      v === null ? undefined : v,
    ]),
  );
const upsert = (rows: any[], row: any) => {
  const index = rows.findIndex((r) => r.id === row.id);
  if (index < 0) rows.push(row);
  else rows[index] = { ...rows[index], ...row };
};
function number(value: unknown, min = 0, max = 1e8) {
  const n = Number(value);
  if (!Number.isFinite(n) || n < min || n > max)
    throw new Error("Revisa los importes y las puntuaciones.");
  return n;
}
function required(value: unknown) {
  const s = String(value || "").trim();
  if (!s) throw new Error("Completa los campos obligatorios.");
  return s;
}
function requireStaff(director = false) {
  if (
    !demoRole() ||
    !(director ? ["director"] : ["director", "teacher"]).includes(demoRole()!)
  )
    throw new Error(
      "Cambia al rol de " +
        (director ? "Dirección" : "Dirección o Docente") +
        " para realizar esta acción.",
    );
}
function careDemoData() {
  if (!publicDemo) {
    try {
      const value = JSON.parse(localStorage.getItem("aulanexo_demo_v2") || "null");
      if (Array.isArray(value?.schools) && Array.isArray(value?.students) && Array.isArray(value?.classrooms) && Array.isArray(value?.teachers)) return { value: value as AppData, local: true };
    } catch { /* Fall back to the isolated demo state when no local workspace exists. */ }
  }
  return { value: readDemoData(), local: false };
}
function canonicalCarePayload(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonicalCarePayload);
  if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).sort(([a], [b]) => a.localeCompare(b)).map(([key, entry]) => [key, canonicalCarePayload(entry)]));
  return value;
}
export async function demoRpc<T>(name: string, parameters: object): Promise<T> {
  const bolivia=await import("./demo-bolivia");
  if(bolivia.boliviaOperations.includes(name))return bolivia.demoBoliviaRpc(name,parameters as Record<string,unknown>) as Promise<T>;
  const academic=await import("./demo-academic-planning");
  if(academic.academicOperations.includes(name))return academic.demoAcademicRpc(name,parameters) as Promise<T>;
  const tutoring=await import("./demo-tutoring");
  if(tutoring.tutoringOperations.includes(name)) return tutoring.demoTutoringRpc(name,parameters) as Promise<T>;
  const calendar=await import("./demo-school-calendar");
  if(calendar.calendarOperations.includes(name)) return calendar.demoSchoolCalendarRpc(name,parameters) as Promise<T>;
  const attendance=await import("./demo-student-attendance");
  if(attendance.studentAttendanceOperations.includes(name)) return attendance.demoStudentAttendanceRpc(name,parameters) as Promise<T>;
  const staff=await import("./demo-staff");
  if(staff.staffOperations.includes(name)) return staff.demoStaffRpc(name,parameters) as Promise<T>;
  const sites = await import("./demo-sites");
  if(sites.siteOperations.includes(name)) return sites.demoSiteRpc(name,parameters) as Promise<T>;
  const feature = await import("./demo-features");
  if(feature.demoFeatureOperations.includes(name)) return feature.demoFeatureRpc(name,parameters) as Promise<T>;
  const careContext = ["save_care_batch", "save_care_record", "school_workspace"].includes(name) ? careDemoData() : undefined;
  const p = parameters as Record<string, any>,
    data = careContext?.value || readDemoData(),
    extra = readExtras(data),
    w = extra.workspace;
  let result: unknown = null,
    mutation = true;
  const schoolId = p.p_school_id || "s1";
  const findStudent = (studentId: string) => {
    const s = data.students.find((s) => s.id === studentId);
    if (!s) throw new Error("Estudiante no encontrado en esta demo.");
    return s;
  };
  const findTerm = (termId: string) => {
    const t = w.terms.find((t) => t.id === termId);
    if (!t) throw new Error("Selecciona un periodo.");
    return t;
  };
  const mutableTerm = (termId: string) => {
    const t = findTerm(termId);
    if (t.status === "closed")
      throw new Error(
        "El periodo está cerrado. Dirección debe reabrirlo con un motivo.",
      );
    return t;
  };
  const snake=(object:object)=>Object.fromEntries(Object.entries(object).map(([key,value])=>[key.replace(/[A-Z]/g,c=>'_'+c.toLowerCase()),value??null]));
  const gradeRuleKey=(term:string,room:string,subject:string)=>`${term}:${room}:${subject||''}`;
  const demoGradeTotal=(term:string,room:string,subject:string,student:string):GradeTotal=>{
   const columns=w.assessments.filter(a=>a.termId===term&&a.classroomId===room&&(a.classSubjectId||'')===(subject||'')),method=extra.gradeRules?.[gradeRuleKey(term,room,subject)]||'weighted';
   let points=0,denominator=0,maximum=0,missing=0;const qualitative:GradeTotal['qualitative']=[];
   for(const a of columns){const mark=w.scores.find(s=>s.assessmentId===a.id&&s.studentId===student);if(mark?.exempt)continue;
    if(a.gradingType==='qualitative'){qualitative.push({title:a.title,value:mark?.qualitativeScore||null});if(!mark?.qualitativeScore)missing++;continue;}
    maximum+=Number(a.maxScore);if(mark?.score===undefined){missing++;continue;}const weight=method==='weighted'?a.weight:1;
    points+=method==='sum'?mark.score:mark.score/a.maxScore*100*weight;denominator+=weight;
   }
   const plan=readDemoPlanning(),policy=plan.policies[room];
   if(policy?.scheme==='bolivia2026'){
    const dimensions=Object.entries({ser:10,saber:45,hacer:40,self:5}).map(([code,max])=>{const group=columns.filter(a=>a.gradingType!=='qualitative'&&a.dimension===code);let sum=0,weight=0,missing=0;for(const a of group){const s=w.scores.find(s=>s.assessmentId===a.id&&s.studentId===student);if(s?.exempt)continue;if(s?.score===undefined){missing++;continue;}sum+=s.score/a.maxScore*max*a.weight;weight+=a.weight;}return{code,max,score:weight?sum/weight:null,missing:group.length?missing:1};});
    let score=dimensions.every(d=>d.score!==null)?Math.round(dimensions.reduce((n,d)=>n+d.score!,0)*100)/100:null;
    let missing=dimensions.reduce((n,d)=>n+d.missing,0)+qualitative.filter(q=>!q.value).length;
    const r=plan.reinforcements.find(r=>r.classroom_id===room&&r.term_id===term&&r.class_subject_id===subject&&r.student_id===student);
    if(r?.status==='approved'&&r.score!==null)score=r.method==='best'?Math.max(score??0,r.score):r.score;else if(r)missing++;
    return{score,max_score:100,missing,qualitative,dimensions,classification:score===null?undefined:score<51?'ED':score<69?'DA':score<85?'DO':'DP'};
   }
   return {score:denominator?Math.round((method==='sum'?points:points/denominator)*100)/100:null,max_score:method==='sum'?maximum:100,missing,qualitative};
  };
  switch (name) {
    case 'gradebook_workspace': {
     mutation=false;const room=data.classrooms.find(r=>r.id===p.p_classroom_id);if(!room)throw new Error('Selecciona un aula.');
     const year=w.years.find(y=>y.year===room.academicYear&&y.schoolId===room.schoolId),terms=w.terms.filter(t=>t.yearId===year?.id),term=terms.find(t=>t.id===p.p_term_id)||terms.find(t=>t.status==='open')||terms[0],viewer=['director','teacher'].includes(demoRole()||''),manager=demoRole()==='director'||canManageAssignment(data,{teacherIds:data.teachers.filter(t=>t.email==='docente@micole.test').map(t=>t.id)} as any,demoRole()!,{classroomId:room.id,classSubjectId:p.p_subject_id||undefined});
     const columns=w.assessments.filter(a=>a.termId===term?.id&&a.classroomId===room.id&&(a.classSubjectId||'')===(p.p_subject_id||''));
     const pupils=[...new Set(w.enrollments.filter(e=>e.classroomId===room.id&&e.yearId===year?.id&&(viewer||e.studentId===p.p_student_id)).map(e=>e.studentId))];
     result={policy:readDemoPlanning().policies[room.id],reinforcements:readDemoPlanning().reinforcements.filter(r=>r.classroom_id===room.id&&r.term_id===term?.id&&r.class_subject_id===p.p_subject_id&&pupils.includes(r.student_id)),canManage:manager,canConfigure:demoRole()==='director',schoolId:room.schoolId,termId:term?.id||null,terms:terms.map(snake),settings:extra.gradeSettings?.[room.schoolId]||{maxCorrections:3,labels:defaultGradeLabels},method:extra.gradeRules?.[gradeRuleKey(term?.id||'',room.id,p.p_subject_id)]||'weighted',assessments:columns.map(a=>({...snake(a),grading_type:a.gradingType||'numeric',qualitative_options:a.qualitativeOptions||[]})),scores:w.scores.filter(s=>columns.some(a=>a.id===s.assessmentId)&&pupils.includes(s.studentId)).map(s=>({...snake(s),revision:s.revision||1,corrections:s.corrections||0})),roster:pupils.map(studentId=>({studentId,studentName:(()=>{const pupil=findStudent(studentId);return `${pupil.firstName} ${pupil.lastName}`;})(),total:demoGradeTotal(term?.id||'',room.id,p.p_subject_id,studentId)}))};break;
    }
    case 'save_gradebook_settings': {
     requireStaff(true);if(!Number.isInteger(p.p_limit)||p.p_limit<0||p.p_limit>100||!Array.isArray(p.p_labels)||p.p_labels.length<2||p.p_labels.length>12||new Set(p.p_labels).size!==p.p_labels.length)throw new Error('Revisa el límite y las etiquetas.');
     (extra.gradeSettings||={})[schoolId]={maxCorrections:p.p_limit,labels:p.p_labels};break;
    }
    case 'save_gradebook_rule': {
     requireStaff();mutableTerm(p.p_term_id);if(!['weighted','average','sum'].includes(p.p_method))throw new Error('Elige un cálculo válido.');(extra.gradeRules||={})[gradeRuleKey(p.p_term_id,p.p_classroom_id,p.p_subject_id)]=p.p_method;break;
    }
    case "school_workspace": {
      mutation = false;
      const clone = structuredClone(w),
        role = demoRole(),
        students =
          role === "guardian"
            ? ["a1", "a7"]
            : role === "student"
              ? ["a1"]
              : role === "teacher"
                ? data.students
                    .filter((s) => data.classrooms.some(room => room.id === s.classroomId && room.teacherIds.some(teacherId => data.teachers.some(teacher => teacher.id === teacherId && (teacher.email === "docente@micole.test" || (!publicDemo && teacher.id === "t1"))))))
                    .map((s) => s.id)
                : data.students.map((s) => s.id);
      clone.years = clone.years.filter((y) => y.schoolId === schoolId);
      clone.enrollments = clone.enrollments.filter(
        (e) => e.schoolId === schoolId && students.includes(e.studentId),
      );
      clone.care = clone.care.filter(
        (c) =>
          students.includes(c.studentId) &&
          c.entryDate >= p.p_from &&
          c.entryDate <= p.p_to,
      );
      clone.terms = clone.terms.filter((t) => t.schoolId === schoolId);
      clone.assessments = clone.assessments.filter(
        (a) =>
          a.schoolId === schoolId &&
          (!["guardian", "student"].includes(role || "") ||
            findTerm(a.termId).status === "closed"),
      );
      clone.scores = clone.scores.filter(
        (s) =>
          students.includes(s.studentId) &&
          clone.assessments.some((a) => a.id === s.assessmentId),
      );
      clone.cards = clone.cards.filter(
        (c) => students.includes(c.studentId) && !c.revokedAt,
      );
      result = clone;
      break;
    }
    case "configure_class_subject":
    case "configure_class_subject_details": {
      requireStaff(true);
      const room = data.classrooms.find((r) => r.id === p.p_classroom_id);
      if (!room) throw new Error("Selecciona un aula.");
      const subjectName = required(p.p_name);
      let subject = data.subjects.find(
        (s) => s.schoolId === room.schoolId && s.name.toLocaleLowerCase() === subjectName.toLocaleLowerCase(),
      );
      if (!subject) {
        subject = { id: id(), schoolId: room.schoolId, name: subjectName };
        data.subjects.push(subject);
      }
      const cs = data.classSubjects.find(
        (c) => c.classroomId === room.id && c.subjectId === subject!.id,
      ) || {
        id: id(),
        schoolId: room.schoolId,
        classroomId: room.id,
        subjectId: subject.id,
        active: true,
      };
      cs.active = !!p.p_active;
      if (name === "configure_class_subject_details") {
        if ("area" in p.p_details) subject.academicArea = p.p_details.area || undefined;
        if ("modality" in p.p_details) cs.modality = p.p_details.modality || undefined;
        if ("specialty" in p.p_details) cs.specialty = p.p_details.specialty || undefined;
      }
      upsert(data.classSubjects, cs);
      room.subjectsEnabled = true;
      data.subjectTeachers = data.subjectTeachers.filter(
        (t) => t.classSubjectId !== cs.id,
      );
      for (const teacherId of p.p_teacher_ids || []) {
        data.subjectTeachers.push({
          id: id(),
          schoolId: room.schoolId,
          classSubjectId: cs.id,
          teacherId,
        });
        if (!room.teacherIds.includes(teacherId))
          room.teacherIds.push(teacherId);
      }
      result = cs.id;
      break;
    }
    case "set_class_subjects_enabled":
      requireStaff(true);
      data.classrooms.find((r) => r.id === p.p_classroom_id)!.subjectsEnabled =
        p.p_enabled;
      break;
    case "save_assignment": {
      requireStaff();
      const a = camel(p.p_assignment),
        room = data.classrooms.find((r) => r.id === a.classroomId);
      if (!room) throw new Error("Selecciona un aula.");
      number(a.maxScore, 0.01, 10000);
      const targetId=a.id||id();
      upsert(data.assignments, {
        ...a,
        id: targetId,
        schoolId: room.schoolId,
        classSubjectId: a.classSubjectId || undefined,
        title: required(a.title),
        instructions: required(a.instructions),
        createdBy: "demo-teacher",
        createdAt: stamp(),
        updatedAt: stamp(),
      });
      if(a.gradeable){
       const term=mutableTerm(a.termId);if(a.status==='draft')throw new Error('Publica la tarea para crear su columna.');if(a.assessmentDate<term.startsOn||a.assessmentDate>term.endsOn)throw new Error('La evaluación debe estar dentro del periodo.');
       const old=w.assessments.find(c=>c.assignmentId===targetId&&c.termId===term.id);
       const columnId=old?.id||id();upsert(w.assessments,{id:columnId,schoolId:room.schoolId,termId:term.id,classroomId:room.id,classSubjectId:a.classSubjectId||undefined,assignmentId:targetId,title:a.title,assessmentDate:a.assessmentDate,maxScore:Number(a.maxScore),weight:Number(a.gradeWeight||1),gradingType:'numeric',qualitativeOptions:[]});
       if(!old)for(const sub of data.submissions.filter(sub=>sub.assignmentId===targetId&&sub.status==='reviewed'&&sub.score!==undefined))upsert(w.scores,{id:id(),assessmentId:columnId,studentId:sub.studentId,score:sub.score,comment:sub.feedback,exempt:false,revision:1,corrections:0});
      }
      break;
    }
    case "assignment_progress_workspace":
    case "set_assignment_progress": {
      const role=demoRole();
      const child=findStudent(p.p_student);
      if (role==="student" ? child.id!=="a1" : role!=="guardian" || !["a1","a7"].includes(child.id)) {
        throw new Error("Selecciona un estudiante de tu cuenta de demostración.");
      }
      const tasks=data.assignments.filter(task=>task.schoolId===child.schoolId&&task.classroomId===child.classroomId&&task.status!=="draft");
      const items=(extra.assignmentProgress?.[child.id]||[]).filter(item=>tasks.some(task=>task.id===item.assignmentId));
      mutation=name==="set_assignment_progress";
      if (mutation) {
        const task=tasks.find(task=>task.id===p.p_assignment);
        if (!task || (role==="student"&&task.requiresSubmission!==false)) throw new Error("La tarea no admite esta marca.");
        const mark=items.find(item=>item.assignmentId===task.id)||{assignmentId:task.id,completedAt:null,reviewedAt:null};
        const field=role==="student"?"completedAt":"reviewedAt";
        mark[field]=p.p_done ? mark[field]||stamp() : null;
        extra.assignmentProgress ||= {};
        extra.assignmentProgress[child.id]=[...items.filter(item=>item.assignmentId!==task.id),mark];
      }
      result={items:(extra.assignmentProgress?.[child.id]||[]).filter(item=>tasks.some(task=>task.id===item.assignmentId))
        .map(item=>role==="student"?{...item,reviewedAt:null}:item)};
      break;
    }
    case "save_assignment_submission": {
      if (demoRole() !== "student")
        throw new Error(
          "Solo el rol Estudiante puede entregar tareas propias.",
        );
      const task = data.assignments.find((a) => a.id === p.p_assignment_id);
      if (
        !task ||
        task.requiresSubmission === false ||
        task.classroomId !== findStudent("a1").classroomId ||
        task.status !== "published"
      )
        throw new Error("Esta tarea no recibe entregas.");
      if (!task.allowLate && task.dueAt && new Date(task.dueAt) < new Date())
        throw new Error("El plazo de entrega terminó.");
      const prior = data.submissions.find(
        (s) => s.assignmentId === task.id && s.studentId === "a1",
      );
      if (prior?.status === "reviewed")
        throw new Error("La entrega ya fue revisada.");
      const submission = {
        ...prior,
        id: prior?.id || id(),
        schoolId: task.schoolId,
        assignmentId: task.id,
        studentId: "a1",
        body: String(p.p_body || ""),
        status: p.p_submit ? "submitted" : "draft",
        score: undefined,
        feedback: "",
        submittedBy: "demo-student",
        submittedAt: p.p_submit ? stamp() : undefined,
        updatedAt: stamp(),
        revision: (prior?.revision || 0) + 1,
      };
      if (
        p.p_submit &&
        !submission.body.trim() &&
        !data.assignmentFiles.some((f) => f.submissionId === submission.id)
      )
        throw new Error("Escribe tu respuesta o adjunta un archivo.");
      upsert(data.submissions, submission);
      result = submission.id;
      break;
    }
    case "review_assignment_submission": {
      requireStaff();
      const s = data.submissions.find((s) => s.id === p.p_id);
      if (!s) throw new Error("Entrega no encontrada.");
      const task = data.assignments.find((a) => a.id === s.assignmentId)!;
      s.status = p.p_decision === "returned" ? "returned" : "reviewed";
      s.score =
        p.p_score === null ? undefined : number(p.p_score, 0, task.maxScore);
      s.feedback = String(p.p_feedback || "");
      s.reviewedAt = stamp();
      if(s.status==='reviewed'&&s.score!==undefined)for(const column of w.assessments.filter(a=>a.assignmentId===task.id)){
       mutableTerm(column.termId);const old=w.scores.find(v=>v.assessmentId===column.id&&v.studentId===s.studentId);if(old&&old.score===s.score&&old.comment===s.feedback)continue;
       if(old&&(old.corrections||0)>=(extra.gradeSettings?.[column.schoolId]?.maxCorrections??3))throw new Error('Se alcanzó el límite de correcciones.');
       upsert(w.scores,{id:old?.id||id(),assessmentId:column.id,studentId:s.studentId,score:s.score,comment:s.feedback,exempt:false,revision:(old?.revision||(old?1:0))+1,corrections:old?(old.corrections||0)+1:0});
      }
      break;
    }
    case "save_care_record": {
      requireStaff();
      const r = camel(p.p_record),
        s = findStudent(r.studentId);
      if (r.kind === "rest" && r.endedAt <= r.occurredAt)
        throw new Error("La hora de fin debe ser posterior al inicio.");
      upsert(w.care, { ...r, id: r.id || id(), classroomId: s.classroomId });
      break;
    }
    case "save_care_batch": {
      requireStaff();
      const room = data.classrooms.find(r => r.id === p.p_classroom_id && r.schoolId === schoolId && r.active !== false);
      const school = data.schools.find(s => s.id === schoolId && s.status === "active");
      const actor = demoRole()!;
      const teacherIds = data.teachers.filter(t => t.status === "active" && (t.email === "docente@micole.test" || (!publicDemo && t.id === "t1"))).map(t => t.id);
      if (!room || !school || (actor === "teacher" && !room.teacherIds.some(t => teacherIds.includes(t)))) throw new Error("Solo Dirección o el docente del aula puede registrar cuidados.");
      const day = String(p.p_day || "");
      if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || Number.isNaN(Date.parse(day)) || new Date(`${day}T12:00:00Z`).toISOString().slice(0, 10) !== day || day > today()) throw new Error("Selecciona un día actual o anterior.");
      if (typeof p.p_request_id !== "string" || !p.p_request_id) throw new Error("No se pudo identificar este registro. Abre el formulario nuevamente.");
      if (!Array.isArray(p.p_records) || p.p_records.length < 1 || p.p_records.length > 200) throw new Error("Selecciona entre 1 y 200 niños del aula.");
      const payload = JSON.stringify(canonicalCarePayload([schoolId, room.id, day, p.p_records]));
      const previous = extra.careBatchRequests?.[p.p_request_id];
      if (previous) {
        if (previous.actor !== actor || previous.payload !== payload) throw new Error("Este registro ya fue procesado con otros datos. Revisa el resumen antes de crear otro.");
        mutation = false; result = { saved: previous.saved }; break;
      }
      const seen = new Set<string>();
      const kinds = ["meal", "rest", "hygiene", "mood"];
      const clock = /^(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/;
      const rows = p.p_records.map((raw: unknown) => {
        if (!raw || typeof raw !== "object" || Array.isArray(raw)) throw new Error("Revisa los datos del cuidado.");
        const record = raw as Record<string, unknown>;
        if (Object.keys(record).some(key => !["student_id", "kind", "occurred_at", "ended_at", "food", "amount", "hygiene", "mood", "note"].includes(key))) throw new Error("Revisa los datos del cuidado.");
        const s = data.students.find(s => s.id === record.student_id && s.schoolId === schoolId && s.classroomId === room.id && s.status === "active");
        if (!s) throw new Error("Selecciona únicamente niños activos que pertenezcan a esta aula.");
        if (seen.has(s.id)) throw new Error("Selecciona cada niño una sola vez en este registro.");
        seen.add(s.id);
        const kind = String(record.kind || ""), start = String(record.occurred_at || ""), end = String(record.ended_at || "");
        const food = String(record.food || "").trim(), amount = String(record.amount || ""), hygiene = String(record.hygiene || ""), mood = String(record.mood || ""), note = String(record.note || "").trim();
        if (!kinds.includes(kind)) throw new Error("Los incidentes se registran individualmente.");
        if (!clock.test(start) || (end && (!clock.test(end) || end <= start))) throw new Error("La hora de fin debe ser posterior al inicio.");
        if (food.length > 300 || note.length > 4000 || !["", "none", "little", "half", "most", "all"].includes(amount) || !["", "diaper", "toilet", "clothes"].includes(hygiene) || !["", "happy", "calm", "tired", "upset"].includes(mood)) throw new Error("Revisa los datos del cuidado.");
        if ((kind === "meal" && (food.length < 2 || !amount)) || (kind === "rest" && !end) || (kind === "hygiene" && !hygiene) || (kind === "mood" && !mood)) throw new Error("Completa los campos obligatorios del cuidado.");
        return { id: id(), studentId: s.id, classroomId: room.id, entryDate: day, kind: kind as SchoolWorkspace["care"][number]["kind"], occurredAt: start, endedAt: end || undefined, food, amount, hygiene, mood, note };
      });
      w.care.push(...rows);
      (extra.careBatchRequests ||= {})[p.p_request_id] = { actor, payload, saved: rows.length };
      result = { saved: rows.length };
      break;
    }
    case "save_academic_year": {
      requireStaff(true);
      const y = camel(p.p_year);
      number(y.year, 2020, 2100);
      if (y.startsOn > y.endsOn)
        throw new Error("Revisa las fechas de la gestión.");
      if (w.years.some((old) => old.year === Number(y.year) && old.id !== y.id))
        throw new Error("Esta gestión ya existe.");
      upsert(w.years, {
        ...y,
        id: y.id || id(),
        year: Number(y.year),
        status: "open",
      });
      break;
    }
    case "set_academic_year_status": {
      requireStaff(true);
      required(p.p_reason);
      const y = w.years.find((y) => y.id === p.p_year_id)!;
      if (!y) throw new Error("Gestión no encontrada.");
      y.status = p.p_closed ? "closed" : "open";
      break;
    }
    case "copy_year_classrooms": {
      requireStaff(true);
      const source = w.years.find((y) => y.id === p.p_source_year),
        target = w.years.find((y) => y.id === p.p_target_year);
      if (!source || !target || target.status === "closed")
        throw new Error("Selecciona una gestión de destino abierta.");
      for (const room of data.classrooms.filter(
        (r) => r.academicYear === source.year,
      )) {
        if (
          data.classrooms.some(
            (r) => r.academicYear === target.year && r.name === room.name,
          )
        )
          continue;
        const roomId = id();
        data.classrooms.push({
          ...room,
          id: roomId,
          academicYear: target.year,
        });
        for (const cs of data.classSubjects.filter(
          (c) => c.classroomId === room.id,
        )) {
          const csId = id();
          data.classSubjects.push({ ...cs, id: csId, classroomId: roomId });
          for (const t of data.subjectTeachers.filter(
            (t) => t.classSubjectId === cs.id,
          ))
            data.subjectTeachers.push({ ...t, id: id(), classSubjectId: csId });
        }
      }
      break;
    }
    case "move_student_year": {
      requireStaff(true);
      required(p.p_reason);
      const s = findStudent(p.p_student_id),
        room = data.classrooms.find((r) => r.id === p.p_classroom_id),
        year = w.years.find(
          (y) => y.year === room?.academicYear && y.status === "open",
        );
      if (!room || !year)
        throw new Error("Selecciona un aula de una gestión abierta.");
      for (const e of w.enrollments.filter(
        (e) => e.studentId === s.id && e.status === "enrolled",
      )) {
        e.endedOn = today();
        e.status = e.yearId === year.id ? "transferred" : "completed";
        e.reason = p.p_reason;
      }
      s.classroomId = room.id;
      s.status = "active";
      w.enrollments.push({
        id: id(),
        studentId: s.id,
        schoolId: s.schoolId,
        classroomId: room.id,
        yearId: year.id,
        studentName: `${s.firstName} ${s.lastName}`,
        classroomName: room.name,
        level: room.level,
        startedOn: today(),
        status: "enrolled",
        reason: p.p_reason,
        monthlyFee: s.monthlyFee,
      });
      break;
    }
    case "save_academic_term": {
      requireStaff(true);
      const t = camel(p.p_term),
        year = w.years.find((y) => y.id === t.yearId);
      if (!year || year.status === "closed")
        throw new Error("La gestión debe estar abierta.");
      if (
        t.startsOn > t.endsOn ||
        t.startsOn < year.startsOn ||
        t.endsOn > year.endsOn
      )
        throw new Error("El periodo debe estar dentro de su gestión.");
      const prior = w.terms.find((old) => old.id === t.id);
      if (prior?.status === "closed")
        throw new Error("Reabre el periodo antes de editarlo.");
      upsert(w.terms, {
        ...t,
        id: t.id || id(),
        schoolId: year.schoolId,
        weight: number(t.weight, 0.01, 1000),
        status: "open",
        revision: prior?.revision || 1,
      });
      break;
    }
    case "save_assessment": {
      requireStaff();
      const a = camel(p.p_assessment),
        term = mutableTerm(a.termId);
      if (a.assessmentDate < term.startsOn || a.assessmentDate > term.endsOn)
        throw new Error("La evaluación debe estar dentro del periodo.");
      number(a.maxScore, 0.01, 10000);
      number(a.weight, 0.01, 1000);
      const existingColumn=w.assessments.find(c=>c.id===a.id);
      if(existingColumn&&w.scores.some(s=>s.assessmentId===a.id)&&((a.gradingType||existingColumn.gradingType||'numeric')!==(existingColumn.gradingType||'numeric')||JSON.stringify(a.qualitativeOptions||[])!==JSON.stringify(existingColumn.qualitativeOptions||[])))throw new Error('La columna con notas conserva su tipo y etiquetas.');
      upsert(w.assessments, {
        ...a,
        gradingType:a.gradingType||'numeric',qualitativeOptions:a.gradingType==='qualitative'?(a.qualitativeOptions||extra.gradeSettings?.[term.schoolId]?.labels||defaultGradeLabels):[],
        id: a.id || id(),
        schoolId: term.schoolId,
        classSubjectId: a.classSubjectId || undefined,
        assignmentId: a.assignmentId || undefined,
        maxScore: Number(a.maxScore),
        weight: Number(a.weight),
      });
      break;
    }
    case "save_assessment_scores": {
      requireStaff();const a=w.assessments.find(a=>a.id===p.p_assessment_id)!;mutableTerm(a.termId);let changed=0;
      for(const raw of p.p_scores){const value=camel(raw),old=w.scores.find(s=>s.assessmentId===a.id&&s.studentId===value.studentId),limit=extra.gradeSettings?.[a.schoolId]?.maxCorrections??3;
       if(raw.revision!==undefined&&raw.revision!==(old?.revision||(old?1:0)))throw new Error('La nota cambió en otro dispositivo.');
       const score=value.exempt||value.score==null?undefined:number(value.score,0,a.maxScore),qual=value.exempt?undefined:value.qualitativeScore||undefined;
       if(a.gradingType==='qualitative'&&(score!==undefined||qual&&!(a.qualitativeOptions||defaultGradeLabels).includes(qual)))throw new Error('Elige una etiqueta válida.');
       if(old&&old.score===score&&old.qualitativeScore===qual&&old.exempt===!!value.exempt&&old.comment===(value.comment||''))continue;
       if(old&&(old.corrections||0)>=limit)throw new Error('Se alcanzó el límite de correcciones de Dirección.');
       if(value.exempt&&String(value.comment||'').trim().length<5)throw new Error('Indica el motivo de la exención.');
       upsert(w.scores,{id:old?.id||id(),assessmentId:a.id,studentId:value.studentId,score,qualitativeScore:qual,exempt:!!value.exempt,comment:value.comment||'',revision:(old?.revision||(old?1:0))+1,corrections:old?(old.corrections||0)+1:0});changed++;
      }result=changed;break;
    }
    case "import_assignment_scores": {
      requireStaff();
      const a = w.assessments.find((a) => a.id === p.p_assessment_id)!;
      mutableTerm(a.termId);
      const task = data.assignments.find((t) => t.id === a.assignmentId)!;
      if (!task)
        throw new Error("Esta evaluación no tiene una tarea vinculada.");
      for (const s of data.submissions.filter(
        (s) =>
          s.assignmentId === task.id &&
          s.status === "reviewed" &&
          s.score !== undefined,
      ))
        upsert(w.scores, {
          id:
            w.scores.find(
              (old) =>
                old.assessmentId === a.id && old.studentId === s.studentId,
            )?.id || id(),
          assessmentId: a.id,
          studentId: s.studentId,
          score:
            Math.round((s.score! / task.maxScore) * a.maxScore * 100) / 100,
          exempt: false,
          comment: s.feedback,
        });
      break;
    }
    case "close_academic_term": {
      requireStaff(true);
      const term = mutableTerm(p.p_term_id),
        cards = demoCards(data, w, term.id);
      for(const c of cards){if(readDemoPlanning().policies[c.classroomId]?.scheme!=='bolivia2026')continue;c.content.subjects=c.content.subjects.map(line=>{const total=demoGradeTotal(term.id,c.classroomId,line.classSubjectId||'',c.studentId);return{...line,method:"bolivia2026",score:total.score,maxScore:total.max_score||100,missing:total.missing};});c.content.complete=c.content.subjects.length>0&&c.content.subjects.every(l=>!l.missing&&l.assessments>0);}
      if (cards.some((c) => !c.content.complete))
        throw new Error(
          "Completa las notas o registra las exenciones antes de publicar.",
        );
      term.status = "closed";
      w.cards.push(...cards);
      break;
    }
    case "reopen_academic_term": {
      requireStaff(true);
      required(p.p_reason);
      const term = findTerm(p.p_term_id);
      term.status = "open";
      term.revision++;
      for (const c of w.cards.filter(
        (c) => c.termId === term.id && !c.revokedAt,
      ))
        c.revokedAt = stamp();
      break;
    }
    case "save_admission_settings":
      requireStaff(true);
      upsert(data.operationSettings, {
        id: schoolId,
        schoolId,
        finalFullInstallments: 2,
        requireAnnualMaterials: !!p.p_require_materials,
        familyPolicy: p.p_family_policy,
        childCiRequired: !!p.p_child_ci_required,
      });
      break;
    case "import_school_directory": {
      requireStaff(true);
      const kind = p.p_kind,
        rows = p.p_rows as Record<string, string>[];
      if (!rows?.length || rows.length > 200)
        throw new Error("Importa de 1 a 200 filas.");
      if (p.p_commit && extra.batches[p.p_batch_id]) {
        result = extra.batches[p.p_batch_id];
        mutation = false;
        break;
      }
      const settings = data.operationSettings[0],
        seen = new Set<string>();
      const report = rows.map((r, i) => {
        let error = "";
        const room = data.classrooms.find(
          (c) =>
            c.name.toLowerCase() === r.classroom?.toLowerCase() &&
            c.academicYear === Number(r.year),
        );
        if (!room) error = "El aula o gestión no existe.";
        else if (kind === "teachers") {
          if (!r.name || !/^\S+@\S+\.\S+$/.test(r.email || ""))
            error = "Revisa nombre y correo.";
          else if (
            seen.has(r.email.toLowerCase()) ||
            data.teachers.some((t) => t.email === r.email.toLowerCase())
          )
            error = "Correo docente repetido.";
          seen.add(r.email?.toLowerCase());
        } else {
          if (
            !r.first_name ||
            !r.last_name ||
            !/^\d{4}-\d{2}-\d{2}$/.test(r.birth_date || "")
          )
            error = "Completa nombres, apellidos y nacimiento.";
          else if (
            (settings.familyPolicy !== "father" &&
              (!r.mother_name ||
                !/^\S+@\S+\.\S+$/.test(r.mother_email || ""))) ||
            (settings.familyPolicy !== "mother" &&
              (!r.father_name || !/^\S+@\S+\.\S+$/.test(r.father_email || "")))
          )
            error = "Completa los responsables requeridos.";
          else if (settings.childCiRequired && !r.identity_number)
            error = "CI requerido.";
          else if (r.mother_email && r.mother_email === r.father_email)
            error = "Madre y padre deben tener correos diferentes.";
          else if (
            Number(r.monthly_fee || room.monthlyFee) < 0 ||
            Number(r.months || 1) < 1 ||
            Number(r.months || 1) > 36
          )
            error = "Revisa el plan de cuotas.";
          const key = r.identity_number || r.rude;
          if (
            key &&
            (seen.has(key) ||
              data.students.some(
                (s) => s.identityNumber === key || s.rude === key,
              ))
          )
            error = "CI o RUDE duplicado.";
          if (key) seen.add(key);
        }
        return { row: i + 2, ok: !error, error: error || undefined };
      });
      result = {
        rows: report,
        committed: false,
        count: report.filter((r) => r.ok).length,
        activationFee: 0,
        licenseFee: LICENSE_FEE,
      };
      if (p.p_commit) {
        if (report.some((r) => !r.ok))
          throw new Error("Corrige todas las filas antes de importar.");
        rows.forEach((r) => {
          const room = data.classrooms.find(
            (c) =>
              c.name.toLowerCase() === r.classroom.toLowerCase() &&
              c.academicYear === Number(r.year),
          )!;
          if (kind === "teachers") {
            const teacherId = id();
            data.teachers.push({
              id: teacherId,
              schoolId,
              name: r.name,
              email: r.email.toLowerCase(),
              specialty: r.specialty || "",
              status: "active",
            });
            room.teacherIds.push(teacherId);
          } else {
            const studentId = id(),
              fee = Number(r.monthly_fee || room.monthlyFee || 0);
            data.students.push({
              id: studentId,
              schoolId,
              classroomId: room.id,
              firstName: r.first_name,
              lastName: r.last_name,
              birthDate: r.birth_date,
              identityNumber: r.identity_number,
              rude: r.rude,
              motherName: r.mother_name,
              motherEmail: r.mother_email,
              motherPhone: r.mother_phone,
              fatherName: r.father_name,
              fatherEmail: r.father_email,
              fatherPhone: r.father_phone,
              guardianName: r.mother_name || r.father_name,
              guardianEmail: r.mother_email || r.father_email,
              allergies: "",
              monthlyFee: fee,
              status: "active",
              enrolledAt: today(),
            });
            const plan = {
              id: id(),
              schoolId,
              studentId,
              startDate: r.start_date || today(),
              months: Number(r.months || 1),
              monthlyFee: fee,
              snackFee: Number(r.snack_fee || 0),
              enrollmentFee: Number(r.enrollment_fee || 0),
              dueDay: Number(r.due_day || 10),
              discount: 0,
              discountFrom: "",
              discountTo: "",
              prorate: false,
              createdAt: today(),
            };
            data.paymentPlans.push(plan);
            data.charges.push(
              ...buildSchedule(plan, id).map((c, i, all) => ({
                ...c,
                minimumAccessRatio: i >= all.length - 2 ? 1 : 0.5,
              })),
            );

          }
        });
        result = { ...(result as object), committed: true, count: rows.length };
        extra.batches[p.p_batch_id] = result;
      } else mutation = false;
      break;
    }
    case "increase_issued_charge": {
      requireStaff(true);
      required(p.p_reason);
      const rows =
          p.p_kind === "platform" ? data.platformCharges : data.charges,
        c = rows.find((c) => c.id === p.p_charge_id);
      if (!c) throw new Error("Cuota no encontrada.");
      const amount = number(p.p_amount, 0.01);
      if (amount < c.amount)
        throw new Error("Una cuota emitida no puede disminuir.");
      if (["paid", "cancelled"].includes(c.status))
        throw new Error("Esta cuota ya está cerrada.");
      c.amount = amount;
      break;
    }
    case "set_student_fees": {
      requireStaff(true);
      required(p.p_reason);
      const s = findStudent(p.p_student_id);
      s.monthlyFee = number(p.p_monthly_fee);
      s.snackFee = number(p.p_snack_fee);
      s.enrollmentFee = number(p.p_enrollment_fee);
      break;
    }
    case "platform_tariffs":
      result = { activationFee: 0, configuredActivationFee:50,activationEnabled:false,initialCredit:500, monthlyLicenseFee: LICENSE_FEE, inherited: true };
      mutation = false;
      break;
    case "baneco_payment_register":
      result = extra.payments;
      mutation = false;
      break;
    case "baneco_payment_context":
      result = extra.payments.find((b) => b.id === p.p_id);
      mutation = false;
      break;
    case "create_payment_link": {
      findStudent(p.p_student_id);
      const token = id().replaceAll("-", "") + id().replaceAll("-", "");
      extra.links[token] = {
        studentId: p.p_student_id,
        items: p.p_items,
        expiresAt: new Date(Date.now() + 48 * 3600000).toISOString(),
      };
      result = token;
      break;
    }
    case "payment_link_context": {
      const link = extra.links[p.p_token];
      if (!link || new Date(link.expiresAt) < new Date())
        throw new Error(
          "Este enlace de demo venció o pertenece a otro navegador.",
        );
      const s = findStudent(link.studentId),
        items = link.items.map((i) => ({
          ...i,
          concept:
            data.charges.find((c) => c.id === i.chargeId)?.concept || "Cuota",
        }));
      const paid = link.items.every(
          (i) =>
            chargeBalance(data.charges.find((c) => c.id === i.chargeId)!) === 0,
        ),
        changed = link.items.some(
          (i) =>
            i.amount >
            chargeBalance(data.charges.find((c) => c.id === i.chargeId)!),
        );
      result = {
        schoolName: data.schools[0].name,
        studentName: `${s.firstName} ${s.lastName}`,
        items,
        total: items.reduce((n, i) => n + Math.round(i.amount * 100), 0) / 100,
        status: paid ? "paid" : changed ? "changed" : "pending",
        expiresAt: link.expiresAt,
        qrAvailable: true,
        bankPayment: extra.payments.find((b) => b.id === link.paymentId),
      };
      mutation = false;
      break;
    }
    case "demo_bank_action": {
      const action = p.action as string,
        link = p.token ? extra.links[p.token] : undefined;
      if (action.includes("generate")) {
        const items = (link?.items || p.items) as {
            chargeId: string;
            amount: number;
          }[],
          studentId = link?.studentId || p.studentId;
        if (!items?.length) throw new Error("Selecciona al menos una cuota.");
        const rows =
          p.kind === "platform" ? data.platformCharges : data.charges;
        for (const i of items) {
          const c = rows.find((c) => c.id === i.chargeId);
          if (
            !c ||
            i.amount <= 0 ||
            i.amount >
              (p.kind === "platform"
                ? c.amount
                : chargeBalance(c as AppData["charges"][number]))
          )
            throw new Error(
              "Los saldos cambiaron. Selecciona las cuotas nuevamente.",
            );
        }
        const payment: Extras["payments"][number] = {
          id: id(),
          kind: p.kind || "school",
          schoolId: "s1",
          studentId,
          amount:
            items.reduce((n, i) => n + Math.round(i.amount * 100), 0) / 100,
          currency: "BOB",
          environment: "test",
          status: "pending",
          applicationStatus: "waiting",
          dueDate: today(),
          reference: "DEMO-" + id().slice(0, 8),
          qrId: "SIMULADO",
          invoiceRequested: !!p.invoice?.invoiceName,
          invoice: p.invoice,
          createdAt: stamp(),
          items,
        };
        extra.payments.push(payment);
        if (link) link.paymentId = payment.id;
        result = { payment };
      } else {
        const payment = extra.payments.find(
          (b) => b.id === (p.id || link?.paymentId),
        );
        if (!payment) throw new Error("Solicitud de demo no encontrada.");
        if (action.includes("cancel") && payment.status !== "paid")
          payment.status = "cancelled";
        if (action === "demo_confirm" && payment.status === "pending") {
          if (payment.kind === "platform") {
            for (const item of payment.items)
              data.platformCharges.find((c) => c.id === item.chargeId)!.status =
                "paid";
          } else {
            for (const item of payment.items) {
              const c = data.charges.find((c) => c.id === item.chargeId)!;
              if (item.amount > chargeBalance(c))
                throw new Error(
                  "Los saldos cambiaron. Genera otra simulación.",
                );
              c.paidAmount =
                Math.round(
                  ((c.paidAmount || (c.status === "paid" ? c.amount : 0)) +
                    item.amount) *
                    100,
                ) / 100;
              c.status = c.paidAmount >= c.amount ? "paid" : "pending";
              if (c.status === "paid") c.paidAt = today();
            }
            data.schoolReceipts.push({
              id: payment.id,
              schoolId: payment.schoolId,
              studentId: payment.studentId!,
              total: payment.amount,
              paymentMethod: "qr",
              reference: payment.reference!,
              items: payment.items.map((i) => ({
                ...i,
                concept: data.charges.find((c) => c.id === i.chargeId)!.concept,
              })),
              verificationSource: "manual",
              recordedBy: "demo",
              createdAt: stamp(),
            });
            if (payment.invoiceRequested)
              data.invoiceRequests.push({
                id: id(),
                schoolId: payment.schoolId,
                studentId: payment.studentId!,
                receiptId: payment.id,
                legalName: payment.invoice!.invoiceName,
                nitCi: payment.invoice!.invoiceNit,
                phone: payment.invoice!.invoicePhone,
                amount: payment.amount,
                status: "pending",
                invoiceNumber: "",
                createdAt: stamp(),
              });
          }
          payment.status = "paid";
          payment.applicationStatus = "applied";
        }
        result = { payment };
      }
      break;
    }
    default:
      throw new Error(
        "Esta operación externa no se ejecuta en la demo. Puedes explorarla sin conectar servicios reales.",
      );
  }
  if (mutation) {
    localStorage.setItem(extraKey, JSON.stringify(extra));
    if (!careContext?.local) writeDemoData(data, true);
    publishWorkspaceChange({table:'*'});
  }
  return structuredClone(result) as T;
}
export async function saveDemoFile(submissionId: string, file: File) {
  if (file.size > 1024 * 1024)
    throw new Error("En la demo utiliza archivos ficticios de hasta 1 MB.");
  const url = await new Promise<string>((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = reject;
    r.readAsDataURL(file);
  });
  const data = readDemoData(),
    extra = readExtras(data),
    fileId = id();
  extra.files[fileId] = url;
  data.assignmentFiles.push({
    id: fileId,
    schoolId: "s1",
    submissionId,
    fileName: file.name,
    mimeType: file.type,
    sizeBytes: file.size,
    status: "ready",
    uploadedBy: "demo-student",
    createdAt: stamp(),
  });
  localStorage.setItem(extraKey, JSON.stringify(extra));
  writeDemoData(data, true);
}
export function demoFile(id: string) {
  return readExtras().files[id];
}
