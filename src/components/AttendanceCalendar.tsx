import { useMemo, useState } from "react";
import { dateLabel } from "../lib/format";
import {
  attendanceStatusMeta,
  attendanceWeekdays,
  buildAttendanceMonthGrid,
  type AttendanceCalendarEntry,
} from "../lib/attendanceCalendar";
import type { AttendanceStatus } from "../lib/studentAttendance";

export function AttendanceCalendar({
  month,
  records,
  studentName,
}: {
  month: string;
  records: AttendanceCalendarEntry[];
  studentName?: string;
}) {
  const { monthPrefix, cells, summary } = useMemo(
    () => buildAttendanceMonthGrid(month, records),
    [month, records],
  );
  const defaultSelected = useMemo(() => {
    const marked = cells.filter((c) => c.inMonth && c.entry);
    return marked.at(-1)?.date || "";
  }, [cells]);
  const [selectedDate, setSelectedDate] = useState("");
  const activeDate =
    selectedDate && selectedDate.startsWith(monthPrefix)
      ? selectedDate
      : defaultSelected;
  const selectedCell = cells.find((c) => c.inMonth && c.date === activeDate);
  const selectedEntry = selectedCell?.entry || null;

  return (
    <div className="attendance-calendar">
      <div className="attendance-cal-summary" aria-label="Resumen mensual de asistencia">
        {(Object.keys(attendanceStatusMeta) as AttendanceStatus[]).map((key) => {
          const meta = attendanceStatusMeta[key];
          return (
            <span
              key={key}
              className="attendance-cal-pill"
              style={{
                backgroundColor: meta.bg,
                borderColor: meta.border,
                color: meta.text,
              }}
            >
              <i style={{ backgroundColor: meta.dot }} aria-hidden="true" />
              <strong>{summary[key]}</strong> {meta.label}
            </span>
          );
        })}
        {summary.attendancePercent !== null && (
          <span className="attendance-cal-rate">
            {summary.attendancePercent}% asistencia
          </span>
        )}
      </div>

      <div className="attendance-cal-weekdays" aria-hidden="true">
        {attendanceWeekdays.map((day) => (
          <span key={day}>{day}</span>
        ))}
      </div>

      <div
        className="attendance-cal-grid"
        role="grid"
        aria-label={`Calendario de asistencia ${studentName || ""}`.trim()}
      >
        {cells.map((cell) => {
          if (!cell.inMonth) {
            return <div key={cell.date} className="attendance-cal-pad" aria-hidden="true" />;
          }
          const status = cell.entry?.status || null;
          const meta = status ? attendanceStatusMeta[status] : null;
          const active = cell.date === activeDate;
          return (
            <button
              key={cell.date}
              type="button"
              className={`attendance-cal-day${meta ? " is-marked" : ""}${active ? " is-selected" : ""}`}
              style={
                meta
                  ? {
                      backgroundColor: meta.bg,
                      borderColor: active ? meta.dot : meta.border,
                      color: meta.text,
                    }
                  : undefined
              }
              aria-pressed={active}
              aria-label={`${dateLabel(cell.date)}: ${meta ? meta.label : "Sin registro"}`}
              onClick={() => setSelectedDate(cell.date)}
            >
              <span className="attendance-cal-num">{cell.day}</span>
              {meta ? (
                <span className="attendance-cal-code" style={{ backgroundColor: meta.dot }}>
                  {meta.short}
                </span>
              ) : (
                <span className="attendance-cal-empty-dot" aria-hidden="true" />
              )}
            </button>
          );
        })}
      </div>

      {selectedCell && (
        <div className="attendance-cal-detail" role="region" aria-label="Detalle del día seleccionado">
          <div className="attendance-cal-detail-head">
            <strong>{dateLabel(selectedCell.date)}</strong>
            {selectedEntry?.status ? (
              <span
                className="attendance-cal-pill"
                style={{
                  backgroundColor: attendanceStatusMeta[selectedEntry.status].bg,
                  borderColor: attendanceStatusMeta[selectedEntry.status].border,
                  color: attendanceStatusMeta[selectedEntry.status].text,
                }}
              >
                <i
                  style={{
                    backgroundColor: attendanceStatusMeta[selectedEntry.status].dot,
                  }}
                  aria-hidden="true"
                />
                {attendanceStatusMeta[selectedEntry.status].label}
              </span>
            ) : (
              <span className="muted">Sin registro confirmado</span>
            )}
          </div>
          {selectedEntry ? (
            <>
              <p className="attendance-cal-detail-student">{selectedEntry.studentName}</p>
              {selectedEntry.term && (
                <small>
                  {selectedEntry.term}
                  {selectedEntry.partial ? ` · Parcial ${selectedEntry.partial}` : ""}
                </small>
              )}
              {selectedEntry.correctionId && (
                <small>Corrección del docente con justificativo.</small>
              )}
              {selectedEntry.note && <p>{selectedEntry.note}</p>}
            </>
          ) : (
            <p className="muted">
              No se pasó lista o fue un día sin clases. No se presume falta.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
