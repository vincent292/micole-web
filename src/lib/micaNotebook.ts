import { supabase } from "./supabase";
import type { NotebookDraft, NotebookKind, NotebookPlan } from "../../supabase/functions/_shared/mica-notebook";

export interface NotebookScope {
  schoolId: string;
  roomId: string;
  subjectId: string;
  role: "teacher" | "director";
}

export async function loadNotebookPlans(scope: NotebookScope): Promise<NotebookPlan[]> {
  if (!supabase) return [];
  const { data, error } = await supabase.from("bolivia_pedagogical_documents")
    .select("id,title,objective,activities,starts_on,ends_on")
    .eq("school_id", scope.schoolId).eq("classroom_id", scope.roomId).eq("kind", "pdc")
    .is("student_id", null).or(`class_subject_id.eq.${scope.subjectId},class_subject_id.is.null`)
    .order("starts_on", { ascending: false }).limit(30);
  if (error) throw Error("No pudimos cargar la planificación de esta materia.");
  return data || [];
}

export function notebookFileUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(Error("No se pudo leer el archivo."));
    reader.readAsDataURL(file);
  });
}

export async function generateNotebook(
  scope: NotebookScope,
  kind: NotebookKind,
  planId: string | null,
  topic: string,
  files: File[],
): Promise<NotebookDraft> {
  if (!supabase) throw Error("La generación requiere una sesión conectada.");
  const attachments = await Promise.all(files.map(async file => ({
    name: file.name.slice(0, 160), type: file.type, data: (await notebookFileUrl(file)).split(",", 2)[1],
  })));
  const { data, error } = await supabase.functions.invoke("mica-notebook", {
    body: { ...scope, kind, planId, topic, files: attachments },
  });
  if (error || !data?.draft) {
    const response = await error?.context?.json?.().catch(() => undefined);
    throw Error(response?.error || "Mica no pudo generar el material. Inténtalo otra vez.");
  }
  return data.draft;
}
