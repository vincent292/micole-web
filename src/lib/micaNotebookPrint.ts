import type { NotebookDraft, NotebookKind } from "../../supabase/functions/_shared/mica-notebook";

export function printNotebook(
  draft: NotebookDraft,
  kind: NotebookKind,
  image: string,
  sources: Record<string, string>,
  withAnswers: boolean,
) {
  const popup = window.open("", "_blank");
  if (!popup) throw Error("Permite abrir la vista de impresión para guardar el PDF.");
  popup.opener = null;
  const doc = popup.document;
  doc.documentElement.lang = "es";
  doc.title = draft.title;
  const style = doc.createElement("style");
  style.textContent = `
    body { font: 15px/1.5 system-ui, sans-serif; color: #20344d; padding: 24px; margin: 0; }
    h1, h2 { line-height: 1.18; overflow-wrap: anywhere; }
    p { white-space: pre-wrap; overflow-wrap: anywhere; }
    article { padding: 0 0 16px; break-inside: avoid; }
    small { color: #4c5e73; }
    img { display: block; max-width: 85%; max-height: 36vh; object-fit: contain; margin: 16px auto; }
    button { padding: 10px 18px; font: inherit; }
    body.slides article { min-height: 60vh; padding-top: 40px; font-size: 24px; break-after: page; }
    body.slides article:last-child { break-after: auto; }
    @media print { button { display: none; } body { padding: 0; } }
    ${kind === "slides" ? "@page { size: landscape; margin: 16mm; }" : "@page { margin: 16mm; }"}
  `;
  doc.head.append(style);
  const append = (parent: HTMLElement, tag: string, value: string) => {
    const element = doc.createElement(tag);
    element.textContent = value;
    parent.append(element);
    return element;
  };
  const button = append(doc.body, "button", "Imprimir o guardar como PDF");
  button.onclick = () => popup.print();
  doc.body.className = kind;
  if (kind !== "slides") {
    append(doc.body, "h1", draft.title);
    if (kind === "exam") append(doc.body, "p", withAnswers ? "Clave docente · 20 puntos" : "Nombre: _________________________   Fecha: _____________   Puntaje total: 20");
  }
  draft.sections.forEach((item, index) => {
    const article = doc.createElement("article");
    doc.body.append(article);
    append(article, "h2", kind === "exam" ? `${index + 1}. ${item.title} (4 pts)` : item.title);
    append(article, "p", item.body);
    if (withAnswers && item.answer) append(article, "p", item.answer);
    if (image && kind === "slides" && index === 0) {
      const figure = doc.createElement("img");
      figure.src = image;
      figure.alt = "Ilustración seleccionada por el docente";
      article.append(figure);
    }
    const references = item.sourceIds.map(id => sources[id]).filter(Boolean);
    if (references.length) append(article, "small", references.join(" · "));
  });
}
