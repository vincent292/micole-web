import { describe, expect, it } from "vitest";
import { notebookFileType, notebookKinds, readNotebookDraft } from "../supabase/functions/_shared/mica-notebook";
import { notebookDemo } from "../src/lib/micaNotebookDemo";

describe("borradores del cuaderno de Mica", () => {
  it.each(notebookKinds)("usa el formato requerido para %s", kind => {
    const draft = notebookDemo(kind);
    expect(readNotebookDraft(draft, kind, new Set(["demo"]))).toEqual(draft);
  });

  it("omite identificadores inventados y no devuelve claves en las diapositivas", () => {
    const draft = notebookDemo("slides");
    draft.sections[0].sourceIds = ["demo", "demo", "otra-materia"];
    draft.sections[0].answer = "Texto que no pertenece a la diapositiva";
    const first = readNotebookDraft(draft, "slides", new Set(["demo"])).sections[0];
    expect(first.sourceIds).toEqual(["demo"]);
    expect(first.answer).toBeUndefined();
  });

  it("rechaza una prueba incompleta o sin clave docente", () => {
    const draft = notebookDemo("exam");
    draft.sections[0].answer = "";
    expect(() => readNotebookDraft(draft, "exam", new Set(["demo"]))).toThrow("Borrador incompleto");
    expect(() => readNotebookDraft({ ...draft, sections: [] }, "exam", new Set())).toThrow("Borrador incompleto");
  });

  it("comprueba los bytes del archivo además de su tipo declarado", () => {
    const pdf = new TextEncoder().encode("%PDF-1.7");
    expect(notebookFileType(pdf, "application/pdf")).toBe(true);
    expect(notebookFileType(pdf, "image/png")).toBe(false);
    expect(notebookFileType(new TextEncoder().encode("<html>"), "application/pdf")).toBe(false);
    expect(notebookFileType(new Uint8Array([255, 216, 255, 224]), "image/jpeg")).toBe(true);
  });
});
