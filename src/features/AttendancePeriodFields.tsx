import { Field } from "../components/UI";
import type { AttendancePeriod } from "../lib/studentAttendance";

export function AttendancePeriodFields({ period, partial, onChange, name, disabled }: {
  period: AttendancePeriod; partial: number | null; onChange?: (partial: number | null) => void; name: string; disabled?: boolean;
}) {
  const count = Math.max(period.count, partial ?? 0);
  return <div className="planning-filters">
    <Field label="Trimestre" name={name + "Term"} value={period.term} readOnly/>
    {onChange ? <Field label="Parcial" name={name + "Partial"}><select id={name + "Partial"} value={partial ?? ""} disabled={disabled}
      onChange={event => onChange(event.target.value ? Number(event.target.value) : null)}>
      <option value="">Sin parcial</option>
      {Array.from({ length: count }, (_, index) => <option key={index + 1} value={index + 1}>Parcial {index + 1}</option>)}
    </select></Field> : partial && <Field label="Parcial" name={name + "Partial"} value={`Parcial ${partial}`} readOnly/>}
  </div>;
}
