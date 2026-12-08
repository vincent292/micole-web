import { describe, expect, it } from "vitest";
import { buildAttendanceMonthGrid } from "../src/lib/attendanceCalendar";

describe("attendance monthly calendar grid", () => {
  it("maps statuses by date and computes monthly counts and rate", () => {
    const { cells, summary } = buildAttendanceMonthGrid("2026-12-01", [
      { id: "1", date: "2026-12-01", studentName: "Ana", status: "present" },
      { id: "2", date: "2026-12-02", studentName: "Ana", status: "absent" },
      { id: "3", date: "2026-12-03", studentName: "Ana", status: "late" },
      { id: "4", date: "2026-12-04", studentName: "Ana", status: "excused", note: "Permiso médico" },
      { id: "5", date: "2026-11-30", studentName: "Ana", status: "present" },
    ]);

    expect(cells.length % 7).toBe(0);
    expect(cells.filter((c) => c.inMonth)).toHaveLength(31);
    expect(summary).toEqual({
      present: 1,
      absent: 1,
      late: 1,
      excused: 1,
      total: 4,
      attendancePercent: 50,
    });
    expect(cells.find((c) => c.date === "2026-12-04")?.entry?.status).toBe("excused");
  });
});
