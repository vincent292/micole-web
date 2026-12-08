import { useState } from "react";
import { Field } from "../components/UI";
import { useAcademicPlanning } from "../lib/useAcademicPlanning";

interface AgendaTerm { id: string; name: string; partials: number }

export function AgendaPeriodFields({ schoolId, roomId }: { schoolId?: string; roomId: string }) {
  const [termId, setTermId] = useState("");
  const feed = useAcademicPlanning<AgendaTerm[]>("course_academic_periods", { p_room: roomId }, roomId ? schoolId : undefined,
    ["academic_terms", "trimester_capture"]);
  const term = feed.data?.find(item => item.id === termId);
  if (feed.error) return <p className="message error" role="alert">{feed.error}</p>;
  if (!feed.data?.length) return null;
  return <div className="form-grid">
    <Field label="Trimestre" name="periodTerm">
      <select name="periodTerm" value={termId} onChange={event => setTermId(event.target.value)}>
        <option value="">Según la fecha del aviso</option>
        {feed.data.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
      </select>
    </Field>
    {term && <Field label="Parcial" name="periodPartial">
      <select key={term.id} name="periodPartial">
        <option value="">Sin parcial</option>
        {Array.from({ length: term.partials }, (_, index) => <option key={index + 1} value={index + 1}>Parcial {index + 1}</option>)}
      </select>
    </Field>}
  </div>;
}
