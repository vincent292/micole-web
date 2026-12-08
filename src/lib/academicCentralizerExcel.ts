import writeExcelFile, { type Row } from "write-excel-file/universal-single-thread";
import type { CentralizerCourse } from "./academicCentralizer";

export function centralizerExcel(courses: CentralizerCourse[], year: number, term: string, passMark: number | null, preview = false) {
  const sheetNames = new Set<string>();
  return writeExcelFile(courses.map((course) => {
    const baseName = course.name.replace(/[\\/?*\[\]:]/g, " ").trim().replace(/^'+|'+$/g, "") || "Curso";
    let name = baseName.slice(0, 31);
    for (let copy = 2; sheetNames.has(name.toLowerCase()); copy++) {
      const suffix = ` (${copy})`;
      name = baseName.slice(0, 31 - suffix.length) + suffix;
    }
    sheetNames.add(name.toLowerCase());
    const headings = ["Estudiante", preview ? "Estado" : "Libreta", ...course.subjects.map(([, subject]) => subject)];
    const data: Row[] = [
      [{ value: `${course.name} · ${term} · Gestión ${year}`, type: String, columnSpan: headings.length, fontWeight: "bold", fontSize: 14, height: 25 }],
      [{ value: preview ? "Centralizador preliminar · Uso interno de Dirección" : "Centralizador interno MiCole", type: String, columnSpan: headings.length }],
      headings.map((value) => ({ value, type: String, fontWeight: "bold", color: "#243752", backgroundColor: "#E8EEF9", wrap: true, height: 29 })),
      ...course.rows.map((row) => [
        { value: row.name, type: String },
        { value: preview ? (row.complete ? "Preliminar completo" : "Pendiente") : row.card ? "Publicada" : "Por publicar", type: String },
        ...row.values.map((value, index) => {
          const percent = row.percentages.get(course.subjects[index][0]);
          return typeof value === "number"
            ? { value, type: Number, format: "0.00", ...(passMark !== null && typeof percent === "number" && percent < passMark ? { color: "#A92036", backgroundColor: "#FFF1F2" } : {}) }
            : { value, type: String, wrap: true };
        }),
      ]),
    ];
    return { sheet: name, data, stickyRowsCount: 3, stickyColumnsCount: 1, orientation: "landscape", columns: headings.map((_, index) => ({ width: index === 0 ? 38 : index === 1 ? 18 : 22 })) };
  }), { fontFamily: "Calibri", fontSize: 11 }).toBlob();
}
