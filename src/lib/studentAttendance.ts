export const attendanceLabels = {
  present: "Presente",
  absent: "Falta",
  late: "Tardanza",
  excused: "Con permiso",
} as const;
export type AttendanceStatus = keyof typeof attendanceLabels;
export interface AttendanceMark {
  studentId: string;
  status: AttendanceStatus | "";
  note: string;
}
export interface AttendanceRecord extends Omit<AttendanceMark, "status"> {
  id: string;
  studentName: string;
  status: AttendanceStatus | null;
  date: string;
  sessionId: string;
  confirmed: boolean;
  revision: number;
  correctionId?: string | null;
  term?: string | null;
  partial?: number | null;
}
export interface AttendancePeriod { term: string; count: number; partial?: number | null }
export interface AttendanceSession {
  id: string;
  revision: number;
  status: "draft" | "confirmed";
  confirmed_at?: string;
  partial_no?: number | null;
}
export interface AttendanceWorkspace {
  period?: AttendancePeriod | null;
  schoolDay?: import("./attendanceWeek").SchoolDay;
  canManage: boolean;
  canMark?: boolean;
  canCorrect?: boolean;
  permissions?: AttendancePermission[];
  permissionRevision?: string;
  canReview?: boolean;
  corrections?: AttendanceCorrection[];
  session: AttendanceSession | null;
  roster: {
    student_id: string;
    student_name: string;
    first_name?: string;
    last_name?: string;
  }[];
  records: AttendanceRecord[];
}
export interface AttendancePermission {
  id: string;
  studentId: string;
  studentName: string;
  date: string;
  reason: string;
  status: "pending" | "approved" | "rejected";
  response: string;
}
export function attendanceCounts(
  marks: { status: AttendanceStatus | "" | null }[],
) {
  const counts = { present: 0, absent: 0, late: 0, excused: 0, pending: 0 };
  for (const m of marks)
    if (m.status) counts[m.status]++;
    else counts.pending++;
  return counts;
}
export function attendanceMarks(
  data: AttendanceWorkspace,
  day: string,
  draft?: AttendanceMark[],
): AttendanceMark[] {
  return data.roster.map((s) => {
    const local = draft?.find((mark) => mark.studentId === s.student_id);
    const mark = data.records.find(
      (r) => r.studentId === s.student_id && r.date === day,
    );
    return {
      studentId: s.student_id,
      status: local ? local.status : mark?.status || "",
      note: local ? local.note : mark?.note || "",
    };
  });
}
export function attendanceCsv(records: AttendanceRecord[], includePeriod = false) {
  const cell = (v: string) =>
    '"' + (/^[=+@\-\t\r]/.test(v) ? "'" + v : v).replace(/"/g, '""') + '"';
  const rows = [
    ["Fecha", "Estudiante", "Estado", "Observación", ...(includePeriod ? ["Trimestre", "Parcial"] : [])],
    ...records
      .filter((r) => r.confirmed)
      .map((r) => [
        r.date,
        r.studentName,
        r.status ? attendanceLabels[r.status] : "Sin marcar",
        r.note,
        ...(includePeriod ? [r.term || "", r.partial?.toString() || ""] : []),
      ]),
  ];
  return "\uFEFF" + rows.map((row) => row.map(cell).join(",")).join("\r\n");
}
export function attendanceMonth(day: string) {
  return day.slice(0, 7) + "-01";
}

export interface AttendanceCorrection {
  id: string;
  record_id: string;
  studentName: string;
  date: string;
  previous_status: AttendanceStatus;
  proposed_status: AttendanceStatus;
  previous_note: string;
  proposed_note: string;
  reason: string;
  review_note: string;
  status: "pending" | "approved" | "rejected";
  requested_by: string;
  requested_at: string;
  reviewed_by?: string;
  reviewed_at?: string;
}
