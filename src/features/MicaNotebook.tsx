import { useEffect, useId, useState, type FormEvent } from "react";
import { BookOpen, FileText, Presentation, Printer, Sparkles, Trash2 } from "lucide-react";
import { Button, Field, SectionTitle } from "../components/UI";
import { generateNotebook, loadNotebookPlans, type NotebookScope } from "../lib/micaNotebook";
import { notebookDemo, notebookDemoSource, notebookDemoTitle } from "../lib/micaNotebookDemo";
import { printNotebook } from "../lib/micaNotebookPrint";
import { liveMode } from "../lib/supabase";
import {
  notebookByteLimit, notebookFileLimit, notebookFileType, notebookMimeTypes,
  type NotebookDraft, type NotebookKind, type NotebookPlan,
} from "../../supabase/functions/_shared/mica-notebook";
import "../styles/mica-notebook.css";

const formats = [
  { key: "lesson", name: "Clase", icon: BookOpen },
  { key: "exam", name: "Prueba", icon: FileText },
  { key: "slides", name: "Diapositivas", icon: Presentation },
] as const;

interface Output {
  kind: NotebookKind;
  draft: NotebookDraft;
  sources: Record<string, string>;
  sample: boolean;
}

export default function MicaNotebook({ schoolId, roomId, subjectId, role, allowDemo }: NotebookScope & { allowDemo: boolean }) {
  const id = useId();
  const [plans, setPlans] = useState<NotebookPlan[]>([]);
  const [planState, setPlanState] = useState<"loading" | "ready" | "error">(liveMode ? "loading" : "ready");
  const [planId, setPlanId] = useState("");
  const [topic, setTopic] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [kind, setKind] = useState<NotebookKind>("lesson");
  const [usingDemo, setUsingDemo] = useState(false);
  const [output, setOutput] = useState<Output>();
  const [slide, setSlide] = useState(0);
  const [imageFile, setImageFile] = useState<File>();
  const [imageUrl, setImageUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!liveMode) return;
    let active = true;
    void loadNotebookPlans({ schoolId, roomId, subjectId, role }).then(result => {
      if (!active) return;
      setPlans(result);
      setPlanState("ready");
    }).catch(() => {
      if (active) setPlanState("error");
    });
    return () => { active = false; };
  }, [schoolId, roomId, subjectId, role]);

  useEffect(() => {
    if (!imageFile) return;
    const url = URL.createObjectURL(imageFile);
    setImageUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [imageFile]);

  const currentPlan = plans.find(plan => plan.id === planId);
  const sourceBytes = files.reduce((total, file) => total + file.size, 0);
  const image = imageFile ? imageUrl : "";

  async function addFiles(added: File[]) {
    if (!added.length) return;
    setError("");
    if (files.length + added.length > notebookFileLimit ||
        sourceBytes + added.reduce((total, file) => total + file.size, 0) > notebookByteLimit) {
      setError("Puedes usar hasta tres archivos, con 6 MB en total.");
      return;
    }
    setBusy(true);
    try {
      for (const file of added) {
        const bytes = new Uint8Array(await file.slice(0, 12).arrayBuffer());
        if (!notebookFileType(bytes, file.type)) throw Error("Elige un archivo PDF, JPG, PNG o WebP válido.");
      }
      if (usingDemo) setTopic("");
      setUsingDemo(false);
      setFiles([...files, ...added]);
    } catch (cause) {
      setError((cause as Error).message);
    } finally {
      setBusy(false);
    }
  }

  function loadDemo() {
    setFiles([]);
    setImageFile(undefined);
    setPlanId("");
    setTopic(notebookDemoTitle);
    setUsingDemo(true);
    setOutput(undefined);
    setError("");
  }

  async function generate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setError("");
    setBusy(true);
    try {
      const sources = usingDemo ? { demo: notebookDemoSource.title } : Object.fromEntries([
        ...(currentPlan ? [["plan", currentPlan.title]] : []),
        ...files.map((file, index) => [`file-${index + 1}`, file.name]),
      ]);
      const draft = usingDemo
        ? notebookDemo(kind)
        : await generateNotebook({ schoolId, roomId, subjectId, role }, kind, currentPlan?.id || null, topic, files);
      setSlide(0);
      setOutput({ kind, draft, sources, sample: usingDemo });
    } catch (cause) {
      setError((cause as Error).message);
    } finally {
      setBusy(false);
    }
  }

  function editSection(index: number, field: "title" | "body" | "answer", value: string) {
    setOutput(current => current && ({
      ...current,
      draft: { ...current.draft, sections: current.draft.sections.map((section, i) => i === index ? { ...section, [field]: value } : section) },
    }));
  }

  function print(withAnswers = false) {
    if (!output) return;
    try {
      printNotebook(output.draft, output.kind, image, output.sources, withAnswers);
    } catch (cause) {
      setError((cause as Error).message);
    }
  }

  return <section className="mica-notebook" aria-labelledby={`${id}-title`}>
    <div className="mica-notebook-intro">
      <Sparkles size={23} aria-hidden="true"/>
      <div>
        <h2 id={`${id}-title`}>Cuaderno de Mica</h2>
        <p>Prepara material para esta materia usando su planificación, tus PDF o fotos.</p>
      </div>
      {allowDemo && <Button variant="secondary" onClick={loadDemo} disabled={busy}>Cargar ejemplo de fracciones</Button>}
    </div>

    <div className="mica-notebook-layout">
      <form className="panel mica-notebook-panel" onSubmit={event => void generate(event)}>
        <h3>Fuentes y generación</h3>
        <Field label="Planificación" name={`${id}-plan`}>
          <select id={`${id}-plan`} disabled={busy || !plans.length} value={planId} onChange={event => {
            setPlanId(event.target.value);
            if (usingDemo) { setUsingDemo(false); setTopic(""); }
          }}>
            <option value="">{planState === "loading" ? "Cargando planificación…" : plans.length ? "Elegir un plan de la materia" : "Sin planes disponibles"}</option>
            {plans.map(plan => <option key={plan.id} value={plan.id}>{plan.title}</option>)}
          </select>
        </Field>
        {planState === "error" && <p className="muted">Puedes continuar con tus archivos o indicar un tema.</p>}
        {currentPlan && <p className="mica-notebook-source">{currentPlan.objective}</p>}
        <Field label="Agregar PDF o imágenes" name={`${id}-files`}>
          <input id={`${id}-files`} type="file" accept={notebookMimeTypes.join(",")} multiple disabled={busy}
            onChange={event => {
              const added = Array.from(event.target.files || []);
              event.target.value = "";
              void addFiles(added);
            }}/>
        </Field>
        <p className="muted">Hasta 3 archivos y 6 MB en total. Usa material didáctico sin datos de estudiantes. Los adjuntos duran mientras estés en este cuaderno.</p>
        {files.length > 0 && <ul className="mica-notebook-files">
          {files.map((file, index) => <li key={`${file.name}-${index}`}>
            <span>{file.name}</span>
            <Button className="mica-notebook-remove" variant="ghost" icon={Trash2} aria-label={`Quitar ${file.name}`} disabled={busy} onClick={() => {
              if (file === imageFile) setImageFile(undefined);
              setFiles(files.filter((_, position) => position !== index));
            }}>Quitar</Button>
          </li>)}
        </ul>}
        {usingDemo && <details className="mica-notebook-source">
          <summary>{notebookDemoSource.title}</summary>
          <p>{notebookDemoSource.text}</p>
        </details>}
        <Field label="Tema u objetivo" name={`${id}-topic`}>
          <textarea id={`${id}-topic`} rows={3} maxLength={1000} value={topic} disabled={busy}
            placeholder="Ej. Comparar fracciones equivalentes con una receta"
            onChange={event => { setUsingDemo(false); setTopic(event.target.value); }}/>
        </Field>
        <fieldset className="mica-notebook-formats" disabled={busy}>
          <legend>¿Qué quieres preparar?</legend>
          {formats.map(format => <label key={format.key}>
            <input type="radio" name={`${id}-kind`} value={format.key} checked={kind === format.key} onChange={() => setKind(format.key)}/>
            <format.icon size={17} aria-hidden="true"/>
            {format.name}
          </label>)}
        </fieldset>
        <Button type="submit" icon={Sparkles} disabled={busy || (!usingDemo && (!liveMode || (!topic.trim() && !currentPlan && !files.length)))}>
          {busy ? "Preparando…" : usingDemo ? "Ver borrador de ejemplo" : "Generar con Mica"}
        </Button>
        {error && <p className="message error" role="alert">{error}</p>}
      </form>

      <section className="panel mica-notebook-panel" aria-label="Borrador de Mica" aria-busy={busy}>
        <SectionTitle title="Borrador editable"/>
        {!output && <p className="muted">Elige el tipo de material y genera un borrador. Desde aquí podrás revisarlo y guardarlo como PDF.</p>}
        {output && <>
          <p className="mica-notebook-status" role="status">{output.sample ? "Ejemplo preparado · datos ficticios" : "Borrador generado para revisión docente"}</p>
          <Field label="Título del material" name={`${id}-draft`}>
            <input id={`${id}-draft`} value={output.draft.title} maxLength={150} onChange={event => {
              const title = event.target.value;
              setOutput(current => current && ({ ...current, draft: { ...current.draft, title } }));
            }}/>
          </Field>
          {output.kind === "slides" && <>
            <div className="mica-slide-preview">
              <p>Diapositiva {slide + 1} de {output.draft.sections.length}</p>
              <h3>{output.draft.sections[slide].title}</h3>
              <div>{output.draft.sections[slide].body}</div>
              {image && slide === 0 && <img src={image} alt="Ilustración de portada seleccionada por el docente"/>}
            </div>
            <div className="mica-notebook-actions">
              <Button variant="secondary" disabled={slide === 0} onClick={() => setSlide(slide - 1)}>Anterior</Button>
              <Button variant="secondary" disabled={slide === output.draft.sections.length - 1} onClick={() => setSlide(slide + 1)}>Siguiente</Button>
            </div>
            {files.some(file => file.type.startsWith("image/")) && <Field label="Ilustración para la primera diapositiva" name={`${id}-image`}>
              <select id={`${id}-image`} value={imageFile ? String(files.indexOf(imageFile)) : ""} onChange={event => {
                setImageFile(event.target.value === "" ? undefined : files[Number(event.target.value)]);
              }}>
                <option value="">Sin ilustración</option>
                {files.map((file, index) => file.type.startsWith("image/") && <option key={index} value={index}>{file.name}</option>)}
              </select>
            </Field>}
          </>}
          {output.kind === "exam" && <p className="muted">20 puntos · 4 puntos por pregunta. La clave se exporta por separado.</p>}
          <div className="mica-notebook-sections">
            {output.draft.sections.map((section, index) => <details key={index} open={output.kind === "exam" && index === 0 ? true : undefined}>
              <summary>{index + 1}. {section.title}</summary>
              <Field label="Encabezado" name={`${id}-heading-${index}`}>
                <input id={`${id}-heading-${index}`} value={section.title} maxLength={130} onChange={event => editSection(index, "title", event.target.value)}/>
              </Field>
              <Field label={output.kind === "exam" ? "Pregunta" : "Contenido"} name={`${id}-body-${index}`}>
                <textarea id={`${id}-body-${index}`} rows={4} value={section.body} maxLength={1600} onChange={event => editSection(index, "body", event.target.value)}/>
              </Field>
              {output.kind === "exam" && <Field label="Respuesta y criterio docente" name={`${id}-answer-${index}`}>
                <textarea id={`${id}-answer-${index}`} rows={3} value={section.answer || ""} maxLength={1000} onChange={event => editSection(index, "answer", event.target.value)}/>
              </Field>}
              {section.sourceIds.length > 0 && <p className="muted">Fuentes: {section.sourceIds.map(source => output.sources[source]).filter(Boolean).join(" · ")}</p>}
            </details>)}
          </div>
          <div className="mica-notebook-actions">
            <Button icon={Printer} onClick={() => print()}>{output.kind === "exam" ? "PDF de la prueba" : "Guardar como PDF"}</Button>
            {output.kind === "exam" && <Button variant="secondary" icon={Printer} onClick={() => print(true)}>PDF de la clave</Button>}
          </div>
        </>}
      </section>
    </div>
  </section>;
}
