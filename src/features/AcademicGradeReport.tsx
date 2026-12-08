import { useMemo, useState } from "react";
import { Button, Empty } from "../components/UI";
import { courseGradeReport, gradeAverage, saveCentralizerFile, type CentralizerCourse, type GradeStatistics } from "../lib/academicCentralizer";
import type { SubjectTeacher, Teacher } from "../lib/types";

const averageLabel = (stats: GradeStatistics) => gradeAverage(stats)?.toFixed(2) ?? "—";
const reportHeadings = ["Nombre", "Aprobadas", "Reprobadas", "Pendientes", "Promedio / 100"];
type ReportRow = { id: string; name: string; stats: GradeStatistics };

export function AcademicGradeReport({ courses, courseId, passMark, assignments, teachers, preview }: {
  courses: CentralizerCourse[];
  courseId: string;
  passMark: number;
  assignments: SubjectTeacher[];
  teachers: Teacher[];
  preview: boolean;
}) {
  const [downloading, setDownloading] = useState(false);
  const [error, setError] = useState("");
  const reports = useMemo(() => {
    const byId = new Map(teachers.map(teacher => [teacher.id, teacher]));
    const assigned = new Map<string, { id: string; name: string }[]>();
    for (const assignment of assignments) {
      const teacher = byId.get(assignment.teacherId);
      if (!teacher) continue;
      const group = assigned.get(assignment.classSubjectId) || [];
      group.push({ id: teacher.id, name: teacher.name });
      assigned.set(assignment.classSubjectId, group);
    }
    return courses.map(course => ({ id: course.id, name: course.name, ...courseGradeReport(course, passMark, assigned) }));
  }, [assignments, teachers, courses, passMark]);
  const report = reports.find(item => item.id === courseId);
  if (!report) return null;
  const groups = [
    { title: "Resumen por curso", rows: reports.map(item => ({ id: item.id, name: item.name, stats: item.total })) },
    { title: "Por materia", rows: report.subjects },
    { title: "Por docente asignado", rows: report.teachers },
    { title: "Estudiantes en riesgo", rows: report.risk },
    ...(!preview ? [{ title: "Cuadro de honor", rows: report.honor }] : []),
  ];
  async function download() {
    setDownloading(true);
    setError("");
    try {
      const { default: write } = await import("write-excel-file/universal-single-thread");
      const workbook = await write(groups.map(({ title, rows }) => ({
        sheet: title,
        stickyRowsCount: preview ? 2 : 1,
        columns: reportHeadings.map((_, index) => ({ width: index === 0 ? 42 : 18 })),
        data: [
          ...(preview ? [[{ value: "Reporte preliminar · Uso interno de Dirección", type: String, columnSpan: reportHeadings.length }]] : []),
          reportHeadings.map(value => ({ value, type: String, fontWeight: "bold" as const })),
          ...rows.map(({ name, stats }) => [
            { value: name, type: String },
            ...[stats.passed, stats.failed, stats.pending, gradeAverage(stats)].map(value => value === null ? null : ({ value, type: Number })),
          ]),
        ],
      }))).toBlob();
      saveCentralizerFile(workbook, preview ? "reporte-academico-preliminar.xlsx" : "reporte-academico.xlsx");
    } catch (error) {
      setError(error instanceof Error ? error.message : "No se pudo generar el informe.");
    } finally {
      setDownloading(false);
    }
  }
  return <section className="trimester-grade-reports">
    <h4>Reportes académicos · {report.name}</h4>
    <p>{preview ? "Resultados preliminares del trimestre para revisión de Dirección." : "Resultados publicados del trimestre."} Aprobación desde {passMark}/100.</p>
    <div className="planning-actions"><Button variant="secondary" disabled={downloading} onClick={() => void download()}>Descargar reportes · Excel</Button></div>
    {error && <p role="alert" className="message error">{error}</p>}
    {groups.map((group) => <details key={group.title}>
      <summary>{group.title} · {group.rows.length}</summary>
      {group.title === "Por docente asignado" && <p>Se usan las asignaciones actuales del curso. En una materia compartida, sus resultados aparecen para cada docente asignado.</p>}
      {group.title === "Estudiantes en riesgo" && <p>Estudiantes con al menos una materia reprobada en el trimestre.</p>}
      {group.title === "Cuadro de honor" && <p>Los diez mejores promedios, incluidos los empates, entre estudiantes que aprobaron todas sus notas numéricas y completaron el boletín.</p>}
      <ReportTable title={group.title} rows={group.rows}/>
    </details>)}
  </section>;
}

function ReportTable({ title, rows }: { title: string; rows: ReportRow[] }) {
  if (!rows.length) return <Empty title="Sin resultados en este trimestre"/>;
  return <div className="responsive-table"><table>
    <caption>{title}</caption>
    <thead><tr>{reportHeadings.map(heading => <th key={heading} scope="col">{heading}</th>)}</tr></thead>
    <tbody>{rows.map(({ id, name, stats }) => <tr key={id}>
      <th scope="row">{name}</th><td>{stats.passed}</td><td>{stats.failed}</td><td>{stats.pending}</td><td>{averageLabel(stats)}</td>
    </tr>)}</tbody>
  </table></div>;
}
