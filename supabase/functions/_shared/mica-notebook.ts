export const notebookKinds = ["lesson", "exam", "slides"] as const;
export type NotebookKind = typeof notebookKinds[number];
export const notebookMimeTypes = ["application/pdf", "image/jpeg", "image/png", "image/webp"] as const;
export const notebookFileLimit = 3;
export const notebookByteLimit = 6 * 1024 * 1024;

export interface NotebookSection {
  title: string;
  body: string;
  answer?: string;
  sourceIds: string[];
}
export interface NotebookDraft {
  title: string;
  sections: NotebookSection[];
}
export interface NotebookPlan {
  id: string;
  title: string;
  objective: string;
  activities: string;
  starts_on: string;
  ends_on: string;
}
export interface NotebookFile {
  name: string;
  type: string;
  data: string;
}

const clean = (value: unknown, limit: number) =>
  typeof value === "string" ? value.trim().slice(0, limit) : "";

export function readNotebookDraft(value: unknown, kind: NotebookKind, sources: ReadonlySet<string>): NotebookDraft {
  if (!value || typeof value !== "object") throw Error("Borrador incompleto.");
  const input = value as Record<string, unknown>;
  const title = clean(input.title, 150);
  const count = kind === "exam" ? 5 : kind === "slides" ? 6 : 4;
  if (!title || !Array.isArray(input.sections) || input.sections.length !== count) {
    throw Error("Borrador incompleto.");
  }
  const sections = input.sections.map((item): NotebookSection => {
    const heading = clean(item?.title, 130);
    const body = clean(item?.body, kind === "slides" ? 500 : 1600);
    const answer = kind === "exam" ? clean(item?.answer, 1000) : undefined;
    if (!heading || !body || (kind === "exam" && !answer)) throw Error("Borrador incompleto.");
    return {
      title: heading,
      body,
      answer,
      sourceIds: Array.isArray(item?.sourceIds)
        ? [...new Set<string>(item.sourceIds.filter((id: unknown): id is string =>
          typeof id === "string" && sources.has(id),
        ))]
        : [],
    };
  });
  return { title, sections };
}

export function notebookFileType(bytes: Uint8Array, type: string) {
  const signature = (...values: number[]) => values.every((value, i) => bytes[i] === value);
  if (type === "application/pdf") return signature(37, 80, 68, 70, 45);
  if (type === "image/jpeg") return signature(255, 216, 255);
  if (type === "image/png") return signature(137, 80, 78, 71, 13, 10, 26, 10);
  if (type === "image/webp") {
    return signature(82, 73, 70, 70) && [87, 69, 66, 80].every((value, i) => bytes[i + 8] === value);
  }
  return false;
}
