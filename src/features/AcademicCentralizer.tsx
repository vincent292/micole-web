import { useMemo, useState } from "react";
import { FileDown, FileSpreadsheet } from "lucide-react";
import { Button, Empty, Field } from "../components/UI";
import { PageSkeleton } from "../components/PageSkeleton";
import { AcademicGradeReport } from "./AcademicGradeReport";
import { centralizerCourses, saveCentralizerFile, type AcademicCentralizerData } from "../lib/academicCentralizer";
import { schoolCsv, type ReportCard } from "../lib/school";
import type { School, SubjectTeacher, Teacher } from "../lib/types";
import { useAcademicPlanning } from "../lib/useAcademicPlanning";

const rowsPerPage = 50;

export function AcademicCentralizer({ school, yearId, subjectTeachers, teachers }: {
  school: School; yearId: string; subjectTeachers: SubjectTeacher[]; teachers: Teacher[];
}) {
  const [termId, setTermId] = useState("");
  const [preview, setPreview] = useState(false);
  const [courseId, setCourseId] = useState("");
  const [page, setPage] = useState(0);
  const [busy, setBusy] = useState(false);
  const [exportError, setExportError] = useState("");
  const workspace = useAcademicPlanning<AcademicCentralizerData>(preview ? "academic_centralizer_preview" : "academic_centralizer", {
    p_school_id: school.id,
    p_year_id: yearId,
    p_term_id: termId || null,
  }, school.id, ["academic_terms", "report_cards", "students", "enrollment_history", "classrooms", "class_subjects", "institution_academic_settings",
    "assessment_scores", "assessments", "trimester_marks", "trimester_mark_drafts", "trimester_capture_subjects"]);
  const data = workspace.data;
  const courses = useMemo(() => data ? centralizerCourses(data, preview) : [], [data, preview]);
  const selectedCourse = courses.find((course) => course.id === courseId) || courses.find((course) => course.rows.length > 0) || courses[0];
  const term = data?.terms.find((candidate) => candidate.id === data.termId);
  const passMark = data?.passMark ?? null;
  const cards = selectedCourse?.rows.flatMap((row) => row.card ? [row.card] : []) || [];
  const pageCount = Math.max(1, Math.ceil((selectedCourse?.rows.length || 0) / rowsPerPage));
  const currentPage = Math.min(page, pageCount - 1);
  const shown = selectedCourse?.rows.slice(currentPage * rowsPerPage, (currentPage + 1) * rowsPerPage) || [];

  async function runExport(generate: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setExportError("");
    try {
      await generate();
    } catch (error) {
      setExportError(error instanceof Error ? error.message : "No se pudo preparar la descarga.");
    } finally {
      setBusy(false);
    }
  }

  function excel(allCourses: boolean, studentId?: string) {
    if (!data || !term || !selectedCourse) return;
    const selectedRows = studentId ? selectedCourse.rows.filter(row => row.studentId === studentId) : selectedCourse.rows;
    const base = allCourses ? "todos-los-cursos" : studentId ? selectedRows[0]?.name || selectedCourse.name : selectedCourse.name;
    void runExport(async () => {
      const { centralizerExcel } = await import("../lib/academicCentralizerExcel");
      const blob = await centralizerExcel(allCourses ? courses : [{ ...selectedCourse, rows: selectedRows }], data.year, term.name, passMark, preview);
      saveCentralizerFile(blob, `centralizador-${preview ? "preliminar-" : ""}${base}-${term.name}-${data.year}.xlsx`.replace(/[\\/]/g, "-"));
    });
  }

  function pdf(card?: ReportCard) {
    if (!term) return;
    void runExport(async () => {
      const api = await import("../lib/institutionPdf");
      const name = card ? card.content.studentName : selectedCourse?.name;
      const bytes = card ? await api.reportCardsPdf(school, [card]) : await api.reportClassCardsPdf(school, cards);
      api.downloadPdf(bytes, `boletin-${name}-${term.name}-${data?.year}.pdf`.normalize("NFD").replace(/[\u0300-\u036f]/g, ""));
    });
  }

  return (
    <article className="bolivia-panel">
      <h3>Centralizador de notas</h3>
      <Field label="Vista de notas" name="centralizerView">
        <select value={preview ? "preview" : "published"} disabled={busy} onChange={event => {
          setPreview(event.target.value === "preview");
          setPage(0);
          setExportError("");
        }}>
          <option value="published">Publicadas</option>
          <option value="preview">Preliminares para Dirección</option>
        </select>
      </Field>
      {workspace.error && <div className="message error" role="alert"><span>{workspace.error}</span><Button variant="ghost" onClick={workspace.refresh}>Reintentar</Button></div>}
      {workspace.loading && !data ? (
        <PageSkeleton variant="matrix" label="Cargando centralizador…" />
      ) : workspace.refreshing ? (
        <p className="muted" role="status">Actualizando centralizador…</p>
      ) : null}
      {data && !term && <Empty title="Sin trimestres configurados" subtitle="Configura los períodos desde Evaluación y libretas." />}
      {data && term && (
        <>
          <div className="planning-filters">
            <Field label="Trimestre" name="centralizerTerm">
              <select value={term.id} disabled={busy} onChange={(event) => {
                setTermId(event.target.value);
                setPage(0);
                setExportError("");
              }}>
                {data.terms.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
              </select>
            </Field>
            <Field label="Curso" name="centralizerCourse">
              <select value={selectedCourse?.id || ""} disabled={busy || !courses.length} onChange={(event) => {
                setCourseId(event.target.value);
                setPage(0);
                setExportError("");
              }}>
                {!courses.length && <option value="">Sin cursos</option>}
                {courses.map((course) => <option key={course.id} value={course.id}>{course.name}</option>)}
              </select>
            </Field>
          </div>
          {preview && !data.previews?.length && <Empty title="Sin notas preliminares para este trimestre"
            subtitle="Consulta la vista de publicadas para los trimestres cerrados." />}
          {selectedCourse && (!preview || !!data.previews?.length) && <>
            <div className="planning-actions">
              <Button icon={FileSpreadsheet} disabled={busy || !selectedCourse.rows.length} onClick={() => excel(false)}>Excel del curso</Button>
              <Button variant="secondary" disabled={busy || !courses.some((course) => course.rows.length)} onClick={() => excel(true)}>Excel de todos los cursos</Button>
              {!preview && <Button variant="secondary" icon={FileDown} disabled={busy || !cards.length} onClick={() => pdf()}>Boletines del curso · PDF</Button>}
            </div>
            <p>{selectedCourse.rows.length} estudiantes · {preview ? "Vista preliminar de uso interno" : `${cards.length} boletines publicados`}.</p>
            {shown.length ? <div className="responsive-table centralizer-table">
              <table>
                <caption>{selectedCourse.name} · {term.name} · Gestión {data.year}</caption>
                <thead><tr><th scope="col">Estudiante</th>{selectedCourse.subjects.map(([id, name]) =>
                  <th key={id} scope="col">{name}</th>,
                )}<th scope="col">Descargas</th></tr></thead>
                <tbody>{shown.map((row) => <tr key={row.studentId}>
                  <th scope="row">{row.name}</th>
                  {row.values.map((value, index) => {
                    const subjectId = selectedCourse.subjects[index][0];
                    const percent = row.percentages.get(subjectId);
                    return <td key={subjectId} className={typeof percent === "number" && passMark !== null && percent < passMark ? "grade-below-minimum" : undefined}>
                      {typeof value === "number" ? value.toFixed(2) : value}
                    </td>;
                  })}
                  <td><div className="centralizer-row-actions">
                    <Button variant="secondary" disabled={busy} aria-label={`Descargar notas de ${row.name} en Excel`} onClick={() => excel(false, row.studentId)}>Excel</Button>
                    {!preview && row.card && <Button variant="secondary" disabled={busy} aria-label={`Descargar boletín de ${row.name}`} onClick={() => pdf(row.card)}>PDF</Button>}
                  </div></td>
                </tr>)}</tbody>
              </table>
            </div> : <Empty title="Sin alumnos inscritos en este trimestre" />}
            {pageCount > 1 && <div className="planning-actions">
              <Button variant="secondary" disabled={currentPage === 0} onClick={() => setPage(currentPage - 1)}>Anterior</Button>
              <span>Página {currentPage + 1} de {pageCount}</span>
              <Button variant="secondary" disabled={currentPage + 1 >= pageCount} onClick={() => setPage(currentPage + 1)}>Siguiente</Button>
            </div>}
            <details><summary>Formato del informe</summary>
              <p>El Excel de todos los cursos trae una hoja por curso. Los boletines se descargan desde las publicaciones vigentes. El Excel y los PDF son informes internos de MiCole.</p>
              <Button variant="secondary" disabled={busy || !selectedCourse.rows.length} onClick={() => {
                const csv = schoolCsv([
                  [selectedCourse.name, term.name, data.year, preview ? "Preliminar" : "Publicadas"],
                  ["Estudiante", ...selectedCourse.subjects.map(([, name]) => name)],
                  ...selectedCourse.rows.map((row) => [row.name, ...row.values]),
                ]);
                saveCentralizerFile(new Blob([csv], { type: "text/csv;charset=utf-8" }), `centralizador-${preview ? "preliminar" : "publicado"}-${data.year}.csv`);
              }}>Descargar centralizador CSV</Button>
            </details>
            {passMark !== null && <AcademicGradeReport courses={courses} courseId={selectedCourse.id} passMark={passMark}
              assignments={subjectTeachers} teachers={teachers} preview={preview}/>}
          </>}
        </>
      )}
      {busy && <p role="status">Preparando la descarga…</p>}
      {exportError && <p role="alert" className="message error">{exportError}</p>}
    </article>
  );
}
