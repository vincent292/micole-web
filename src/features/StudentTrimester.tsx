import { useState } from "react";
import { Button, Empty, Field, SectionTitle } from "../components/UI";
import { PageSkeleton } from "../components/PageSkeleton";
import { useAcademicPlanning } from "../lib/useAcademicPlanning";
import { rpc } from "../lib/repository";
import { dateLabel } from "../lib/format";
import type { CardContent } from "../lib/school";

interface StudentActivity {
  id:string; title:string; date:string; partial:number|null; score:number|null; max:number;
  qualitative:string|null; exempt:boolean|null; submission:"draft"|"submitted"|"returned"|"reviewed"|null;
}

interface StudentSubject {
  id:string; name:string; enabled:boolean; self:number|null; source:"teacher"|"student"|null; submitted:boolean; activities:StudentActivity[];
}

interface StudentTrimesterData {
  termId:string|null; selfMax:number; canSelf:boolean; terms:{id:string;name:string}[];
  subjects:StudentSubject[]; published:CardContent|null;
}

const submissions = { draft:"Borrador", submitted:"Entregada", returned:"Devuelta", reviewed:"Revisada" };

export function StudentTrimester({schoolId, studentId, subjectId}: {schoolId:string; studentId:string; subjectId?:string}) {
  const [term,setTerm] = useState("");
  const [partial,setPartial] = useState("");
  const [saving,setSaving] = useState("");
  const [error,setError] = useState("");
  const [notice,setNotice] = useState("");
  const feed = useAcademicPlanning<StudentTrimesterData>("student_trimester_activities", {
    p_student:studentId,p_term:term||null,
  },schoolId,["academic_terms","assessments","assessment_scores","assignment_submissions","report_cards","trimester_capture","trimester_marks"]);
  const data=feed.data;
  const subjects=data?.subjects.filter(subject=>!subjectId||subject.id===subjectId)||[];
  const partials=[...new Set(subjects.flatMap(subject=>subject.activities.flatMap(activity=>activity.partial === null ? [] : [activity.partial])))].sort((a,b)=>a-b);
  return <section className="panel student-trimester">
    <SectionTitle title="Notas de actividades y autoevaluación"/>
    {(feed.error||error)&&<div role="alert" className="message error"><span>{feed.error||error}</span>{feed.error && <Button variant="ghost" onClick={feed.refresh}>Reintentar</Button>}</div>}
    {notice&&<p role="status" className="message info">{notice}</p>}
    {feed.loading && !data ? (
      <PageSkeleton variant="cards" compact label="Cargando actividades…" />
    ) : feed.refreshing ? (
      <p className="muted" role="status">Actualizando actividades…</p>
    ) : null}
    {data && !data.termId && <Empty title="Todavía no hay trimestres disponibles" />}
    {!!data?.termId && <>
      <div className="planning-filters">
        <Field name="studentTrimesterTerm" label="Trimestre"><select id="studentTrimesterTerm" value={data.termId} onChange={e=>{setTerm(e.target.value);setPartial("");setNotice("");}}>
          {data.terms.map(value=><option key={value.id} value={value.id}>{value.name}</option>)}
        </select></Field>
        <Field name="studentTrimesterPartial" label="Parcial"><select id="studentTrimesterPartial" value={partial} onChange={e=>setPartial(e.target.value)}>
          <option value="">Todos los parciales</option>{partials.map(value=><option key={value} value={value}>Parcial {value}</option>)}<option value="general">Sin parcial</option>
        </select></Field>
      </div>
      {!subjects.length && <Empty title="Sin materias para este trimestre" />}
      {subjects.map(subject=>{
        const activities=subject.activities.filter(a=>!partial||(partial==="general"?a.partial===null:a.partial===Number(partial)));
        const final=data.published?.subjects.find(item=>item.classSubjectId===subject.id);
        return <details key={subject.id} className="trimester-grade-row" open={subjectId ? true : undefined}>
          <summary><strong>{subject.name}</strong>{final?.score!=null && final.missing===0 ? ` · Nota final ${final.score} / ${final.maxScore||100}` : ""}</summary>
          {data.canSelf && subject.enabled && !subject.submitted ? <form className="planning-actions" key={`${data.termId}:${subject.self}`} onSubmit={e=>{
            e.preventDefault();
            if(saving)return;
            const value=new FormData(e.currentTarget).get("self");
            if(value===null||value==="")return;
            setSaving(subject.id);setError("");setNotice("");
            void rpc("save_student_self_evaluation",{p_term:data.termId,p_subject:subject.id,p_score:Number(value)})
              .then(()=>{feed.refresh();setNotice(`Guardaste tu autoevaluación de ${subject.name}.`);})
              .catch(e=>setError(e.message)).finally(()=>setSaving(""));
          }}>
            <Field label={`Mi autoevaluación / ${data.selfMax}`} name={`self-${subject.id}`}><input id={`self-${subject.id}`} name="self" type="number" min={0} max={data.selfMax} step=".01" defaultValue={subject.self??""} required/></Field>
            <Button type="submit" disabled={!!saving}>Guardar autoevaluación</Button>
          </form> : subject.self!==null && <p>Autoevaluación {subject.self} / {data.selfMax}{subject.source==="teacher" ? " · Registrada por el docente" : ""}</p>}
          {activities.length ? <div className="responsive-table"><table>
            <thead><tr><th scope="col">Actividad</th><th scope="col">Fecha</th><th scope="col">Parcial</th><th scope="col">Entrega</th><th scope="col">Nota</th></tr></thead>
            <tbody>{activities.map(activity=><tr key={activity.id}><th scope="row">{activity.title}</th>
              <td>{dateLabel(activity.date)}</td><td>{activity.partial ? `Parcial ${activity.partial}` : "—"}</td>
              <td>{activity.submission ? submissions[activity.submission] : "—"}</td>
              <td>{activity.exempt?"Exenta":activity.qualitative|| (activity.score===null?"Pendiente":`${activity.score} / ${activity.max}`)}</td></tr>)}</tbody>
          </table></div>:<p>Sin actividades en esta selección.</p>}
        </details>;
      })}
    </>}
  </section>;
}
