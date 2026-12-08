import { useState } from "react";
import { Button, Empty, Field, Modal, SectionTitle } from "../components/UI";
import { PageSkeleton } from "../components/PageSkeleton";
import { rpc } from "../lib/repository";
import { useAcademicPlanning } from "../lib/useAcademicPlanning";
import { dateLabel } from "../lib/format";
import { today } from "../lib/billing";
import { saveCentralizerFile } from "../lib/academicCentralizer";

const labels = ["Ser", "Saber", "Hacer", "Autoevaluación"] as const;
const tables = ["academic_terms", "assessment_scores", "assessments", "trimester_capture", "trimester_capture_subjects", "trimester_mark_drafts", "trimester_marks"];

type Scores = [number | null, number | null, number | null, number | null];
type GradeFields = { ser: number | null; saber: number | null; hacer: number | null; self: number | null };
interface Suggestion { score: number | null; graded: number; total: number }
interface FinalRow extends GradeFields {
  id: string;
  name: string;
  source: "student" | "teacher" | null;
  saberSuggestion: Suggestion | null;
  hacerSuggestion: Suggestion | null;
  submittedAt: string | null;
  revision: number | null;
  weights: number[];
  draft: (GradeFields & { revision: number }) | null;
}
interface Capture {
  canConfigure: boolean;
  enabled: boolean;
  count: number;
  opensAt: string | null;
  closesAt: string | null;
  open: boolean;
  weights: number[];
  institutionWeights: number[];
  rows: FinalRow[];
}
interface Edit { scores: Scores; revision: number }
interface BatchRow {
  student_id: string;
  ser: number | null;
  saber: number | null;
  hacer: number | null;
  self_mark: number | null;
  expected_self: number | null;
  draft_revision: number;
}
interface ReviewedRow { name: string; total: number; payload: BatchRow }

const boliviaDay = (value: string) => new Date(new Date(value).getTime() - 4 * 3600_000).toISOString().slice(0, 10);
const plusDays = (day: string, count: number) => new Date(new Date(`${day}T12:00:00Z`).getTime() + count * 86400_000).toISOString().slice(0, 10);
const lastDay = (until: string) => boliviaDay(new Date(Date.parse(until) - 1).toISOString());
const scoresFor = (fields: GradeFields): Scores => [fields.ser, fields.saber, fields.hacer, fields.self];
const empty: GradeFields = { ser: null, saber: null, hacer: null, self: null };
const draftRevision = (row: FinalRow) => row.draft?.revision ?? 0;
const valid = (scores: Scores, weights: number[]) => scores.every((score, index) => score !== null && score >= 0 && score <= weights[index]);
const total = (scores: Scores) => scores.reduce<number>((sum, score) => sum + (score ?? 0), 0);

export function TrimesterCapture({ schoolId, termId, subjectId, locked, official, onChange }: {
  schoolId: string; termId: string; subjectId: string; locked: boolean; official: boolean; onChange: () => void;
}) {
  const request = useAcademicPlanning<Capture>("trimester_teacher_marks", { p_term: termId, p_subject: subjectId }, schoolId, tables);
  const [filter, setFilter] = useState("all");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [edits, setEdits] = useState<Record<string, Edit>>({});
  const [selected, setSelected] = useState<string[]>([]);
  const [review, setReview] = useState<ReviewedRow[] | null>(null);
  const [correcting, setCorrecting] = useState<FinalRow>();
  const data = request.data;
  if (request.error) return <div className="message error" role="alert"><span>{request.error}</span><Button variant="ghost" onClick={request.refresh}>Reintentar</Button></div>;
  if (!data) return <PageSkeleton variant="matrix" label="Cargando notas finales…" />;
  const canEnter = data.open && !locked;
  const missing = data.rows.filter(row => row.self === null).length;
  const sent = data.rows.filter(row => row.submittedAt).length;
  const shown = data.rows.filter(row => filter === "all" || (filter === "self" ? row.self === null : !row.submittedAt));
  const selectedRows = data.rows.filter(row => selected.includes(row.id) && !row.submittedAt);
  const conflicted = selectedRows.some(row => edits[row.id] && edits[row.id].revision !== draftRevision(row));

  function rowScores(row: FinalRow): Scores {
    if (row.submittedAt) return scoresFor(row);
    const scores = edits[row.id]?.scores || scoresFor(row.draft || empty);
    return [scores[0], scores[1], scores[2], row.self ?? scores[3]];
  }

  function refreshed() {
    request.refresh();
    onChange();
  }
  async function run(action: () => Promise<void>, message?: string) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await action();
      if (message) setNotice(message);
    } catch (error) {
      setError(error instanceof Error ? error.message : "No se pudo completar la operación.");
    } finally {
      setBusy(false);
    }
  }

  function select(id: string, checked: boolean) {
    setSelected(current => checked ? [...new Set([...current, id])] : current.filter(value => value !== id));
  }
  function edit(row: FinalRow, index: number, value: number | null) {
    const scores = rowScores(row);
    scores[index] = value;
    setEdits(current => ({ ...current, [row.id]: { scores, revision: current[row.id]?.revision ?? draftRevision(row) } }));
    select(row.id, true);
  }
  function importSuggestions() {
    const changes: Record<string, Edit> = {};
    for (const row of shown) {
      if (row.submittedAt) continue;
      const scores = rowScores(row);
      let changed = false;
      for (const [index, suggestion] of [[1, row.saberSuggestion], [2, row.hacerSuggestion]] as const) {
        if (scores[index] === null && suggestion?.score != null && suggestion.graded === suggestion.total) {
          scores[index] = suggestion.score;
          changed = true;
        }
      }
      if (changed) changes[row.id] = { scores, revision: edits[row.id]?.revision ?? draftRevision(row) };
    }
    const ids = Object.keys(changes);
    setEdits(current => ({ ...current, ...changes }));
    setSelected(current => [...new Set([...current, ...ids])]);
    setNotice(ids.length ? `Sugerencias importadas para ${ids.length} estudiantes.` : "Las filas visibles ya tienen notas o sus actividades siguen pendientes.");
  }
  function batchRow(row: FinalRow): BatchRow {
    const [ser, saber, hacer, self] = rowScores(row);
    return { student_id: row.id, ser, saber, hacer, self_mark: row.source === "student" ? null : self,
      expected_self: row.self, draft_revision: edits[row.id]?.revision ?? draftRevision(row) };
  }
  function save(submit: boolean) {
    const rows = submit ? (review || []).map(row => row.payload) : selectedRows.map(batchRow);
    if (!rows.length) return;
    void run(async () => {
      await rpc("save_trimester_capture_batch", { p_term: termId, p_subject: subjectId, p_rows: rows, p_submit: submit });
      const saved = new Set(rows.map(row => row.student_id));
      setEdits(current => Object.fromEntries(Object.entries(current).filter(([id]) => !saved.has(id))));
      setSelected(current => current.filter(id => !saved.has(id)));
      setReview(null);
      refreshed();
    }, submit ? "Notas definitivas enviadas." : "Borradores guardados.");
  }
  function download() {
    void run(async () => {
      const { default: write } = await import("write-excel-file/universal-single-thread");
      const grid = [
        ["Estudiante", ...labels, "Total", "Estado"].map(value => ({ value, type: String, fontWeight: "bold" as const })),
        ...data!.rows.map(row => [
          { value: row.name, type: String },
          ...[row.ser, row.saber, row.hacer, row.self, row.submittedAt ? total(scoresFor(row)) : null]
            .map(value => value === null ? null : ({ value, type: Number })),
          { value: row.submittedAt ? "Enviada" : "Pendiente", type: String },
        ]),
      ];
      saveCentralizerFile(await write(grid, { columns: [{ width: 35 }, ...Array.from({ length: 6 }, () => ({ width: 18 }))], stickyRowsCount: 1 }).toBlob(),
        `notas-finales-${termId.slice(0, 8)}-${subjectId.slice(0, 8)}.xlsx`);
    });
  }

  return <section className="panel trimester-capture">
    <SectionTitle title="Carga final del trimestre" subtitle="Registra Ser e importa o revisa Saber y Hacer desde las actividades."
      action={data.rows.length > 0 && <Button variant="secondary" disabled={busy} onClick={download}>Excel de notas finales</Button>}/>
    {error && !correcting && !review && <p role="alert" className="message error">{error}</p>}
    {notice && <p role="status" className="message info">{notice}</p>}
    {data.canConfigure && !locked && <>
      <details>
        <summary>Parciales y ventana general de carga</summary>
        <form className="trimester-settings" key={`${data.opensAt}:${data.closesAt}:${data.count}`} onSubmit={event => {
          event.preventDefault();
          const values = new FormData(event.currentTarget);
          const start = String(values.get("start") || "");
          const end = String(values.get("end") || "");
          if (values.get("window") === "on" && (!start || !end)) { setError("Indica ambas fechas de la ventana."); return; }
          const scheduled = values.get("window") === "on";
          void run(async () => {
            await rpc("configure_trimester_capture", { p_term: termId, p_count: Number(values.get("count")),
              p_start: scheduled ? `${start}T00:00:00-04:00` : null,
              p_end: scheduled ? `${plusDays(end, 1)}T00:00:00-04:00` : null,
              p_weights: official ? data.institutionWeights : labels.map((_, index) => Number(values.get(`weight${index}`))),
            });
            refreshed();
          }, "Configuración guardada para el trimestre.");
        }}>
          <p>La ventana permite recibir notas en las materias habilitadas. Al pausarla se conservan los borradores guardados y las notas enviadas.</p>
          <label><input type="checkbox" name="window" defaultChecked={data.opensAt !== null}/> Programar ventana de carga</label>
          <div className="form-grid">
            <Field label="Parciales del trimestre" name="count" type="number" min={1} max={12} defaultValue={data.count} required/>
            <Field label="Desde (hora de Bolivia)" name="start" type="date" defaultValue={data.opensAt ? boliviaDay(data.opensAt) : today()}/>
            <Field label="Hasta inclusive" name="end" type="date" defaultValue={data.closesAt ? lastDay(data.closesAt) : plusDays(today(), 6)}/>
            {!official && labels.map((label, index) => <Field key={label} name={`weight${index}`} label={`Máximo de ${label}`}
              type="number" min=".01" max="99.99" step=".01" defaultValue={data.institutionWeights[index]} required/>)}
          </div>
          {official && <p>Modelo Bolivia 2026 · Ser 10, Saber 45, Hacer 40 y Autoevaluación 5.</p>}
          <Button type="submit" disabled={busy}>Guardar configuración del trimestre</Button>
        </form>
      </details>
      <div className="planning-actions">
        <Button variant="secondary" disabled={busy || data.enabled && sent > 0} onClick={() => void run(async () => {
          await rpc("set_trimester_capture_subject", { p_term: termId, p_subject: subjectId, p_enabled: !data.enabled });
          refreshed();
        }, data.enabled ? "Carga deshabilitada para esta materia." : "Esta materia quedó habilitada para la carga final.")}>
          {data.enabled ? "Deshabilitar esta materia" : "Habilitar esta materia"}
        </Button>
      </div>
    </>}
    <p>{!data.enabled ? "Esta materia trabaja con la planilla habitual. Dirección puede habilitar aquí la carga final." :
      data.opensAt && data.closesAt ? `${canEnter ? "Carga abierta" : "Carga cerrada"} · ${dateLabel(boliviaDay(data.opensAt))} al ${dateLabel(lastDay(data.closesAt))}` :
        "La materia está habilitada. La ventana general de carga está pausada."}</p>
    {data.rows.length > 0 && <>
      <p>{sent} de {data.rows.length} enviadas · {missing} autoevaluaciones pendientes</p>
      <Field label="Mostrar estudiantes" name="trimesterFilter"><select id="trimesterFilter" value={filter} onChange={event => setFilter(event.target.value)}>
        <option value="all">Todos</option><option value="self">Sin autoevaluación</option><option value="unsent">Notas por enviar</option>
      </select></Field>
      {canEnter && <div className="planning-actions">
        <Button variant="secondary" disabled={busy} onClick={importSuggestions}>Importar sugerencias completas</Button>
        <Button variant="secondary" disabled={busy} onClick={() => setSelected(shown.filter(row => !row.submittedAt && valid(rowScores(row), data.weights)).map(row => row.id))}>Seleccionar filas completas</Button>
        <Button variant="secondary" disabled={busy || !selectedRows.length || conflicted} onClick={() => save(false)}>Guardar borradores</Button>
        <Button disabled={busy || !selectedRows.length || conflicted || !selectedRows.every(row => valid(rowScores(row), data.weights))} onClick={() => {
          setError("");
          setReview(selectedRows.map(row => ({ name: row.name, total: total(rowScores(row)), payload: batchRow(row) })));
        }}>
          Revisar envío ({selectedRows.length})
        </Button>
      </div>}
      {conflicted && <p role="alert" className="message error">Otra sesión guardó un borrador de la selección. Usa «Ver borrador guardado» en las filas afectadas.</p>}
      {!shown.length && <Empty title="Sin estudiantes en esta selección"/>}
      {!!shown.length && <div className="responsive-table trimester-marks-table"><table>
        <caption>Notas por estudiante</caption>
        <thead><tr><th scope="col">Estudiante</th>{labels.map((label, index) => <th key={label} scope="col">{label} / {data.weights[index]}</th>)}<th scope="col">Total</th><th scope="col">Estado</th></tr></thead>
        <tbody>{shown.map(row => {
          const scores = rowScores(row);
          const changeable = canEnter && !row.submittedAt && !busy;
          const stale = edits[row.id] && edits[row.id].revision !== draftRevision(row);
          return <tr key={row.id}>
            <th scope="row">{canEnter && !row.submittedAt
              ? <label><input type="checkbox" checked={selected.includes(row.id)} onChange={event => select(row.id, event.target.checked)}/> {row.name}</label>
              : row.name}</th>
            {labels.map((label, index) => {
              const suggestion = index === 1 ? row.saberSuggestion : index === 2 ? row.hacerSuggestion : null;
              const editable = changeable && !(index === 3 && row.self !== null);
              return <td key={label}>
                {editable ? <input type="number" min="0" max={data.weights[index]} step=".01" aria-label={`${label} de ${row.name}`}
                  value={scores[index] ?? ""} onChange={event => edit(row, index, event.target.value === "" ? null : event.target.valueAsNumber)}/>
                  : scores[index] ?? "—"}
                {editable && suggestion?.score != null && <button type="button" className="mini-btn" onClick={() => edit(row, index, suggestion.score)}>
                  {suggestion.graded === suggestion.total ? `Importar ${suggestion.score}` : `Usar estimación ${suggestion.score} (${suggestion.graded}/${suggestion.total})`}
                </button>}
                {editable && suggestion?.score == null && !!suggestion?.total && <small>0 de {suggestion.total} actividades calificadas</small>}
              </td>;
            })}
            <td>{valid(scores, row.weights) ? total(scores).toFixed(2) : "Pendiente"}</td>
            <td><span>{row.submittedAt ? "Enviada" : row.draft ? "Borrador" : "Pendiente"}</span>
              {row.source === "student" && <small>Autoevaluación del alumno</small>}
              {row.submittedAt && data.canConfigure && !locked && <Button variant="ghost" disabled={busy} onClick={() => { setError(""); setCorrecting(row); }}>Corregir</Button>}
              {!row.submittedAt && stale && <Button variant="ghost" onClick={() => setEdits(current => Object.fromEntries(Object.entries(current).filter(([id]) => id !== row.id)))}>Ver borrador guardado</Button>}
            </td>
          </tr>;
        })}</tbody>
      </table></div>}
    </>}
    {review && <Modal title="Confirmar notas definitivas" onClose={() => setReview(null)} busy={busy} error={error}
      submitLabel="Enviar notas definitivas" submitDisabled={!canEnter || conflicted}
      onSubmit={event => { event.preventDefault(); save(true); }}>
      <p>Revisa el total. Dirección podrá corregir una nota enviada con un motivo registrado.</p>
      <ul>{review.map(row => <li key={row.payload.student_id}>{row.name} · {row.total.toFixed(2)} / 100</li>)}</ul>
    </Modal>}
    {correcting && <Modal title="Corregir nota enviada" subtitle={correcting.name} onClose={() => setCorrecting(undefined)} busy={busy} error={error}
      submitLabel="Registrar corrección" onSubmit={event => {
        event.preventDefault();
        const values = new FormData(event.currentTarget);
        void run(async () => {
          await rpc("correct_trimester_marks", { p_term: termId, p_subject: subjectId, p_student: correcting.id,
            p_revision: correcting.revision, p_ser: Number(values.get("score0")), p_saber: Number(values.get("score1")),
            p_hacer: Number(values.get("score2")), p_self: Number(values.get("score3")), p_reason: String(values.get("reason") || ""),
          });
          setCorrecting(undefined);
          refreshed();
        }, "Corrección registrada en el historial.");
      }}>
      <div className="form-grid">{scoresFor(correcting).map((score, index) => <Field key={labels[index]}
        label={`${labels[index]} / ${correcting.weights[index]}`} name={`score${index}`} type="number" min={0} max={correcting.weights[index]}
        step=".01" defaultValue={score ?? ""} required readOnly={index === 3 && correcting.source === "student"}/>)}</div>
      <Field label="Motivo de la corrección" name="reason" required minLength={5} maxLength={500}/>
    </Modal>}
  </section>;
}
