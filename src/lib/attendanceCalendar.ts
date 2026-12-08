import type { AttendanceStatus } from "./studentAttendance";

export interface AttendanceCalendarEntry {
  id: string;
  date: string;
  studentName: string;
  status: AttendanceStatus | null;
  note?: string;
  term?: string | null;
  partial?: number | null;
  correctionId?: string | null;
}

export interface AttendanceCalendarCell {
  date: string;
  day: number;
  inMonth: boolean;
  entry: AttendanceCalendarEntry | null;
}

export interface AttendanceCalendarSummary {
  present: number;
  absent: number;
  late: number;
  excused: number;
  total: number;
  attendancePercent: number | null;
}

export const attendanceStatusMeta: Record<
  AttendanceStatus,
  {
    label: string;
    short: string;
    bg: string;
    border: string;
    text: string;
    dot: string;
  }
> = {
  present: {
    label: "Presente",
    short: "P",
    bg: "#E4F8EF",
    border: "#6FD1A8",
    text: "#126347",
    dot: "#177B58",
  },
  absent: {
    label: "Falta",
    short: "F",
    bg: "#FFF0F1",
    border: "#F39EA9",
    text: "#A92036",
    dot: "#C92A3E",
  },
  late: {
    label: "Tardanza",
    short: "T",
    bg: "#FFF6DD",
    border: "#EFC860",
    text: "#84580A",
    dot: "#C98912",
  },
  excused: {
    label: "Permiso",
    short: "J",
    bg: "#E8F0FF",
    border: "#89AFFA",
    text: "#1D44B8",
    dot: "#2F62F4",
  },
};

export const attendanceWeekdays = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"] as const;

export function buildAttendanceMonthGrid(
  monthStart: string,
  records: AttendanceCalendarEntry[],
): {
  monthPrefix: string;
  cells: AttendanceCalendarCell[];
  summary: AttendanceCalendarSummary;
} {
  const monthPrefix = monthStart.slice(0, 7);
  const [yearNum, monthNum] = monthPrefix.split("-").map(Number);
  const first = new Date(Date.UTC(yearNum, monthNum - 1, 1, 12));
  const daysInMonth = new Date(Date.UTC(yearNum, monthNum, 0, 12)).getUTCDate();
  const leading = (first.getUTCDay() + 6) % 7; // Monday = 0
  const byDate = new Map<string, AttendanceCalendarEntry>();
  for (const record of records) {
    if (record.date.startsWith(monthPrefix) && record.status) {
      byDate.set(record.date, record);
    }
  }

  const cells: AttendanceCalendarCell[] = [];
  for (let i = 0; i < leading; i++) {
    cells.push({ date: `pad-start-${i}`, day: 0, inMonth: false, entry: null });
  }
  const summary: AttendanceCalendarSummary = {
    present: 0,
    absent: 0,
    late: 0,
    excused: 0,
    total: 0,
    attendancePercent: null,
  };
  for (let day = 1; day <= daysInMonth; day++) {
    const iso = `${monthPrefix}-${String(day).padStart(2, "0")}`;
    const entry = byDate.get(iso) || null;
    if (entry?.status) {
      summary[entry.status] += 1;
      summary.total += 1;
    }
    cells.push({ date: iso, day, inMonth: true, entry });
  }
  const trailing = (7 - (cells.length % 7)) % 7;
  for (let i = 0; i < trailing; i++) {
    cells.push({ date: `pad-end-${i}`, day: 0, inMonth: false, entry: null });
  }
  if (summary.total > 0) {
    summary.attendancePercent = Math.round(
      ((summary.present + summary.late) / summary.total) * 100,
    );
  }
  return { monthPrefix, cells, summary };
}
