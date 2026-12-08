import { useState } from "react";
import { useLocation } from "react-router-dom";
import { Empty, Field, SectionTitle } from "../components/UI";
import { PageSkeleton } from "../components/PageSkeleton";
import { schoolRooms } from "../lib/workspaceFocus";
import { liveMode } from "../lib/supabase";
import { useAcademicPlanning } from "../lib/useAcademicPlanning";
import { Community, type PageProps } from "./Pages";
import { AcademicFollowup } from "./AcademicFollowup";
import { Interviews } from "./Tutoring";

export function SchoolAgenda(p: PageProps & { initialTab?: string }) {
  const location = useLocation();
  const [roomId, setRoomId] = useState("");
  const family = p.role === "guardian" || p.role === "student";
  const tabs = [
    ["calendar", "Calendario"],
    ["announcements", "Comunicados"],
    ...(p.role !== "student" ? [["messages", "Mensajes"]] : []),
    ...(p.role !== "student" && liveMode ? [["interviews", "Entrevistas"]] : []),
    ...(liveMode ? [["reports", "Reportes del estudiante"]] : []),
  ];
  const requested = new URLSearchParams(location.search).get("tab") || p.initialTab;
  const tab = tabs.find(([key]) => key === requested)?.[0] || "calendar";
  const rooms = schoolRooms(p.store.data, p.school?.id, p.role, p.identity);
  const room = family ? p.student?.classroomId : rooms.find(room => room.id === roomId)?.id || rooms[0]?.id;
  return <section>
    <nav className="subject-center-nav" aria-label="Cuaderno digital y agenda">
      {tabs.map(([key, label]) => <button key={key} aria-current={tab === key ? "page" : undefined}
        onClick={() => p.go(`calendar?tab=${key}`)}>{label}</button>)}
    </nav>
    {["calendar","announcements","messages"].includes(tab) && <Community key={`${tab}:${p.student?.id}`} {...p} page={tab}/>}
    {tab === "interviews" && <Interviews key={p.student?.id} {...p}/>}
    {tab === "reports" && (p.role === "student" ? <StudentAgendaReports {...p}/> : <>
      {!family && rooms.length > 1 && <Field label="Paralelo" name="agendaClassroom">
        <select value={room} onChange={event => setRoomId(event.target.value)}>
          {rooms.map(room => <option key={room.id} value={room.id}>{room.name}</option>)}
        </select>
      </Field>}
      {room ? <AcademicFollowup key={`${room}:${p.student?.id}`} {...p} roomId={room} childId={family ? p.student?.id : undefined}/>
        : <Empty title="Todavía no hay un curso asignado"/>}
    </>)}
  </section>;
}

interface StudentAgendaReport {
  id:string;
  kind:"positive"|"incident";
  body:string;
  createdAt:string;
  subject:string|null;
  term:string|null;
  partial:number|null;
}

function StudentAgendaReports({ school, student }: PageProps) {
  const reports=useAcademicPlanning<StudentAgendaReport[]>("student_agenda_reports",
    {p_student:student?.id},student ? school?.id : undefined,["student_observations","course_agenda_context"]);
  return <section>
    <SectionTitle title="Reportes que te enviaron"/>
    {reports.error ? <p className="message error" role="alert">{reports.error}</p>
      : reports.loading && !reports.data ? <PageSkeleton variant="feed" label="Cargando reportes…" />
      : reports.data?.length ? <div className="observation-list">{reports.data.map(item=>
        <article className="panel observation" key={item.id}>
          <header>
            <h3>{item.kind==="positive"?"Reconocimiento":"Incidencia"}</h3>
            <time dateTime={item.createdAt}>{new Date(item.createdAt).toLocaleDateString("es-BO",{timeZone:"America/La_Paz"})}</time>
          </header>
          <p className="muted">{[item.subject,item.term,item.partial&&`Parcial ${item.partial}`].filter(Boolean).join(" · ")}</p>
          <p className="observation-body">{item.body}</p>
        </article>)}</div>
      : <Empty title="Todavía no te enviaron reportes"/>}
  </section>;
}
