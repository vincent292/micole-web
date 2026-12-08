import { useEffect, useRef, useState } from "react";
import { Button, Empty, Field, Modal } from "../components/UI";
import { PageSkeleton } from "../components/PageSkeleton";
import { saveCentralizerFile } from "../lib/academicCentralizer";
import type { Student } from "../lib/types";
import { rpc } from "../lib/repository";
import { useAcademicPlanning } from "../lib/useAcademicPlanning";

type AgendaItem = {
  source:"observation"|"subject"|"announcement"; id:string; studentId:string|null; studentName:string; subject:string;
  kind:string; title:string; body:string; photo:string|null; author:string; createdAt:string; term:string|null; partial:number|null;
  seen:boolean; replied:boolean; replies:{body:string;at:string;name:string}[]; canRespond:boolean;
  recipientCount:number|null; readCount:number; replyCount:number; contextRevision:number; termId:string|null; canCorrect:boolean;
};
interface CourseAgendaTerm {id:string;name:string;partials:number}
interface Agenda {terms:CourseAgendaTerm[];items:AgendaItem[]}

const agendaDate = (value:string) => new Date(value).toLocaleString("es-BO",{timeZone:"America/La_Paz",dateStyle:"short",timeStyle:"short"});

export function CourseAgendaFeed({schoolId, roomId, studentId, subjectId, students, staff, revision}: {
  schoolId:string; roomId:string; studentId?:string; subjectId?:string; students:Student[]; staff:boolean; revision:number;
}) {
  const [selected,select] = useState("");
  const [term,setTerm] = useState("");
  const [partial,setPartial] = useState("");
  const [category,setCategory] = useState("");
  const [matter,setMatter] = useState("");
  const [author,setAuthor] = useState("");
  const [response,setResponse] = useState("");
  const [opened,setOpened] = useState<AgendaItem>();
  const [correcting,setCorrecting] = useState<AgendaItem>();
  const [correctionTerm,setCorrectionTerm] = useState("");
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState("");
  const [page,setPage] = useState(0);
  const child=studentId||selected;
  const ws=useAcademicPlanning<Agenda>("course_agenda",{
    p_room:roomId,p_student:child||null,p_term:term||null,p_partial:partial?Number(partial):null,p_subject:subjectId||null,
  },schoolId,["student_observations","announcements","announcement_receipts","subject_posts","course_agenda_receipts","course_agenda_context","academic_terms"]);
  const refresh = ws.refresh;
  const lastRevision = useRef(revision);
  useEffect(() => {
    if (lastRevision.current !== revision) {
      lastRevision.current = revision;
      refresh();
    }
  }, [refresh, revision]);
  const data = ws.data;
  const records = data?.items || [];
  const authors = [...new Set(records.map(item=>item.author))].sort((a,b)=>a.localeCompare(b,"es"));
  const subjects = [...new Set(records.map(item=>item.subject).filter(Boolean))].sort((a,b)=>a.localeCompare(b,"es"));
  const summary = records.filter(item=>(!category||(category==="notice" ? !["positive","incident"].includes(item.kind) : item.kind===category))
    && (!matter || item.subject===matter) && (!author || item.author===author));
  const items=summary.filter(item=>!response||
    (response==="written"?item.replied:response==="seen"?item.seen&&!item.replied:!item.seen&&!item.replied));
  const pages=Math.max(1,Math.ceil(items.length/20));
  const current=Math.min(page,pages-1);
  const shown=items.slice(current*20,(current+1)*20);
  const partialCount=data?.terms.find(t=>t.id===term)?.partials||Math.max(3,...(data?.terms.map(t=>t.partials)||[]));
  const correctionPeriod = data?.terms.find(item => item.id === correctionTerm);

  async function respond(item:AgendaItem,value?:string) {
    setBusy(true);setError("");
    try{
      await rpc("respond_course_agenda",{p_kind:item.source,p_item:item.id,p_student:child,p_reply:value||null});
      setOpened(undefined);
      ws.refresh();
    }catch(e){setError(e instanceof Error?e.message:"No se pudo guardar la respuesta.");}
    finally{setBusy(false);}
  }

  async function correct(form: FormData, item: AgendaItem) {
    setBusy(true);
    setError("");
    try {
      await rpc("correct_course_agenda_context", {
        p_kind: item.source, p_item: item.id, p_revision: item.contextRevision, p_term: correctionTerm || null,
        p_partial: form.get("partial") ? Number(form.get("partial")) : null, p_reason: String(form.get("reason") || ""),
      });
      setCorrecting(undefined);
      ws.refresh();
    } catch (error) {
      setError(error instanceof Error ? error.message : "No se pudo corregir el aviso.");
    } finally {
      setBusy(false);
    }
  }

  function download() {
    setBusy(true);setError("");
    void import("write-excel-file/universal-single-thread").then(async ({default:write})=>{
      const headings=["Fecha","Trimestre","Parcial","Estudiante","Materia","Docente o emisor","Tipo","Aviso","Detalle","Destinatarios","Lecturas confirmadas","Respuestas escritas","Respuestas"];
      const values=items.map(item=>[agendaDate(item.createdAt),item.term||"",item.partial?String(item.partial):"",item.studentName||"Todo el curso",item.subject,item.author,
        item.kind==="positive"?"Reconocimiento":item.kind==="incident"?"Incidencia":"Comunicado",
        item.title,item.body,item.recipientCount?.toString() || "Todo el curso",
        item.recipientCount ? String(item.readCount) : item.seen ? "Sí" : "Pendiente",
        item.recipientCount ? String(item.replyCount) : item.replied ? "Sí" : "Pendiente",
        item.replies.map(reply=>`${reply.name}: ${reply.body}`).join("\n")]);
      const blob=await write([headings.map(value=>({value,type:String,fontWeight:"bold" as const})),
        ...values.map(row=>row.map(value=>({value,type:String})))],
        {sheet:"Agenda del curso",stickyRowsCount:1,columns:headings.map((_,index)=>({width:index===8||index===12?42:23}))}).toBlob();
      saveCentralizerFile(blob,"agenda-del-curso.xlsx");
    }).catch(e=>setError(e.message)).finally(()=>setBusy(false));
  }

  return <div>
    <div className="planning-filters">
      {staff&&!studentId&&<Field label="Estudiante" name="agendaStudent"><select id="agendaStudent" value={selected} onChange={e=>{select(e.target.value);setPage(0);}}>
        <option value="">Todo el curso</option>{students.map(s=><option key={s.id} value={s.id}>{s.firstName} {s.lastName}</option>)}
      </select></Field>}
      <Field label="Trimestre" name="agendaTerm"><select id="agendaTerm" value={term} onChange={e=>{setTerm(e.target.value);setPartial("");setPage(0);}}>
        <option value="">Todos los trimestres</option>{data?.terms.map(t=><option value={t.id} key={t.id}>{t.name}</option>)}
      </select></Field>
      <Field label="Parcial" name="agendaPartial"><select id="agendaPartial" value={partial} onChange={e=>{setPartial(e.target.value);setPage(0);}}>
        <option value="">Todos los parciales</option>{Array.from({length:partialCount},(_,i)=><option value={i+1} key={i}>Parcial {i+1}</option>)}
      </select></Field>
      <Field label="Tipo" name="agendaCategory"><select id="agendaCategory" value={category} onChange={e=>{setCategory(e.target.value);setPage(0);}}>
        <option value="">Todos los avisos</option><option value="positive">Reconocimientos</option><option value="incident">Incidencias</option><option value="notice">Comunicados</option>
      </select></Field>
      {staff && !subjectId && (subjects.length > 0 || matter) && <Field label="Materia" name="agendaMatter">
        <select id="agendaMatter" value={matter} onChange={e=>{setMatter(e.target.value);setPage(0);}}>
          <option value="">Todas las materias</option>{[...new Set([...subjects, ...(matter ? [matter] : [])])].map(value=><option key={value}>{value}</option>)}
        </select>
      </Field>}
      {staff && (authors.length > 0 || author) && <Field label="Docente o emisor" name="agendaAuthor">
        <select id="agendaAuthor" value={author} onChange={e=>{setAuthor(e.target.value);setPage(0);}}>
          <option value="">Todos los emisores</option>{[...new Set([...authors, ...(author ? [author] : [])])].map(value=><option key={value}>{value}</option>)}
        </select>
      </Field>}
      <Field label="Respuesta familiar" name="agendaReply"><select id="agendaReply" value={response} onChange={e=>{setResponse(e.target.value);setPage(0);}}>
        <option value="">Todos los estados</option><option value="seen">Solo lectura confirmada</option><option value="written">Con respuesta escrita</option><option value="pending">Sin respuesta</option>
      </select></Field>
    </div>
    {(ws.error||error&&!correcting&&!opened)&&<div className="message error" role="alert"><span>{ws.error||error}</span>{ws.error && <Button variant="ghost" onClick={ws.refresh}>Reintentar</Button>}</div>}
    {ws.loading && !data ? (
      <PageSkeleton variant="feed" label="Cargando agenda…" />
    ) : ws.refreshing ? (
      <p className="muted" role="status">Actualizando agenda…</p>
    ) : null}
    {data && <>
      <div className="planning-actions">
        <span>{summary.length} avisos enviados</span>
        <span>{summary.filter(item=>item.seen).length} avisos con lectura confirmada</span>
        <span>{summary.filter(item=>item.replied).length} avisos con respuesta escrita</span>
        <span>{summary.filter(item=>!item.seen&&!item.replied).length} sin respuesta</span>
        {summary[0] && <span>Último envío · {agendaDate(summary[0].createdAt)}</span>}
        {staff&&<Button variant="secondary" disabled={busy||!items.length} onClick={download}>Descargar reporte Excel</Button>}
      </div>
      {!items.length && <Empty title="Sin avisos en esta selección" />}
      <div className="observation-list">{shown.map(item=><article className={`panel observation ${item.kind === "positive" || item.kind === "incident" ? `observation-${item.kind}` : ""}`} key={`${item.source}:${item.id}:${item.studentId||""}`}>
        <header><span className="observation-kind">{item.title}</span><time>{agendaDate(item.createdAt)}</time></header>
        <h3>{item.studentName || (item.recipientCount && item.recipientCount > 1 ? `${item.recipientCount} destinatarios` : "Todo el curso")}</h3>
        <p className="muted">{[item.subject,item.author,item.term,item.partial?`Parcial ${item.partial}`:""].filter(Boolean).join(" · ")}</p>
        <p className="observation-body">{item.body}</p>
        {item.photo&&<img src={item.photo} alt="Adjunto de la observación" loading="lazy"/>}
        <div className="planning-actions">
          <span>{item.recipientCount && item.recipientCount > 1
            ? `${item.readCount} de ${item.recipientCount} con lectura · ${item.replyCount} de ${item.recipientCount} con respuesta`
            : item.replied ? "Con respuesta escrita" : item.seen ? "Lectura confirmada" : "Sin respuesta"}</span>
          {item.canCorrect && <Button variant="ghost" disabled={busy} onClick={() => {
            setCorrecting(item); setCorrectionTerm(item.termId || ""); setError("");
          }}>Corregir trimestre o parcial</Button>}
          {item.canRespond&&!item.seen && <Button variant="secondary" disabled={busy} onClick={()=>void respond(item)}>Confirmar lectura</Button>}
          {item.canRespond&&!item.replied && <Button variant="secondary" disabled={busy} onClick={()=>setOpened(item)}>Responder</Button>}
        </div>
        {!!item.replies.length&&<details><summary>Respuestas de la familia</summary>
          {item.replies.map((reply,i)=><div key={i}><b>{reply.name} · {agendaDate(reply.at)}</b><p className="observation-body">{reply.body}</p></div>)}
        </details>}
      </article>)}</div>
      {pages>1 && <div className="planning-actions"><Button variant="secondary" disabled={current===0} onClick={()=>setPage(current-1)}>Anterior</Button>
        <span>Página {current+1} de {pages}</span><Button variant="secondary" disabled={current+1>=pages} onClick={()=>setPage(current+1)}>Siguiente</Button></div>}
    </>}
    {opened && <Modal title="Responder a la institución" subtitle={opened.title} onClose={()=>setOpened(undefined)} busy={busy} error={error}
      submitLabel="Enviar respuesta" onSubmit={event=>{event.preventDefault();const text=String(new FormData(event.currentTarget).get("reply")||"").trim();if(text)void respond(opened,text);}}>
      <Field label="Respuesta" name="agendaFamilyReply"><textarea id="agendaFamilyReply" name="reply" required maxLength={2000} rows={4}/></Field>
    </Modal>}
    {correcting && <Modal title="Corregir trimestre o parcial" subtitle={correcting.title} onClose={() => setCorrecting(undefined)}
      busy={busy} error={error} submitLabel="Registrar corrección" onSubmit={event => {
        event.preventDefault();
        void correct(new FormData(event.currentTarget), correcting);
      }}>
      <Field label="Trimestre" name="correctAgendaTerm"><select value={correctionTerm} onChange={event => setCorrectionTerm(event.target.value)}>
        <option value="">Según la fecha del aviso</option>{data?.terms.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
      </select></Field>
      {correctionPeriod && <Field label="Parcial" name="correctAgendaPartial"><select name="partial" key={correctionPeriod.id}
        defaultValue={correcting.termId === correctionPeriod.id ? correcting.partial ?? "" : ""}>
        <option value="">Sin parcial</option>{Array.from({ length: correctionPeriod.partials }, (_, index) => <option key={index} value={index + 1}>Parcial {index + 1}</option>)}
      </select></Field>}
      <Field label="Motivo" name="reason" minLength={5} maxLength={500} required/>
    </Modal>}
  </div>;
}
