import { expect, test } from "@playwright/test";
import { PDFDocument } from "pdf-lib";
import { readFile } from "node:fs/promises";
import readWorkbook, { readSheet } from "read-excel-file/node";
import { makeDemoSeed, makeDemoWorkspace } from "../src/lib/demo-seed";

const data = makeDemoSeed();
const workspace = makeDemoWorkspace(data);
const course = data.classrooms.find(room => room.id === "c4")!;
const term = workspace.terms.find(item => item.id === "term-demo-closed")!;
const pendingTerm = workspace.terms.find(item => item.id === "term-demo-open")!;
const year = workspace.years[0];
const subject = data.classSubjects.find(item => item.classroomId === course.id)!;
const student = data.students.find(item => item.classroomId === course.id)!;
const name = `${student.firstName} ${student.lastName}`;
const subjectName = data.subjects.find(item => item.id === subject.subjectId)!.name;
workspace.cards = [{
  id: "browser-card", termId: term.id, studentId: student.id, classroomId: course.id, revision: 1, publishedAt: new Date().toISOString(),
  content: {
    studentId: student.id, studentName: name, schoolName: data.schools[0].name, classroomId: course.id,
    classroomName: course.name, year: year.year, yearId: year.id, termId: term.id, termName: term.name,
    termWeight: term.weight, scale: 100, startsOn: term.startsOn, endsOn: term.endsOn, complete: true,
    subjects: [{ classSubjectId: subject.id, subject: subjectName, score: 42, maxScore: 100, missing: 0, assessments: 4, exemptions: 0 }],
  },
}];
const secondId = "browser-student-2";
data.students.push({ ...student, id: secondId, firstName: "Alumna", lastName: "de prueba" });
const firstCard = workspace.cards[0];
workspace.cards.push({
  ...firstCard, id: "browser-card-2", studentId: secondId,
  content: {
    ...firstCard.content, studentId: secondId, studentName: "Alumna de prueba",
    subjects: firstCard.content.subjects.map(grade => ({ ...grade, score: 88 })),
  },
});

test.beforeEach(async ({ page }) => {
  await page.addInitScript(({ data, workspace }) => {
    localStorage.setItem("aulanexo_demo_v2", JSON.stringify(data));
    localStorage.setItem("micole_public_demo_v1", JSON.stringify(data));
    localStorage.setItem("micole_public_demo_school_v1", JSON.stringify({ workspace, files: {}, batches: {}, links: {}, payments: [] }));
    sessionStorage.setItem("micole_public_demo_session", "director");
  }, { data, workspace });
});

test("Dirección consulta el trimestre y descarga Excel y boletines desde una pantalla angosta", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/app/centralizers");
  await expect(page.getByRole("heading", { name: "Centralizadores de notas", exact: true, level: 2 })).toBeVisible({ timeout: 20000 });
  await page.getByLabel("Trimestre", { exact: true }).selectOption(term.id);
  await page.getByLabel("Curso", { exact: true }).selectOption(course.id);
  const row = page.getByRole("row", { name: new RegExp(name) });
  await expect(row.getByText("42.00")).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(391);
  await page.getByText("Estudiantes en riesgo", { exact: false }).first().click();
  await expect(page.getByRole("table", { name: "Estudiantes en riesgo" }).getByText(name)).toBeVisible();
  const xlsxPromise = page.waitForEvent("download");
  await row.getByRole("button", { name: /Descargar notas/ }).click();
  const xlsx = await xlsxPromise;
  expect(xlsx.suggestedFilename()).toMatch(/\.xlsx$/);
  const sheet = await readSheet((await xlsx.path())!);
  expect(sheet[3]).toContain(name);
  expect(sheet[3]).toContain(42);
  const allPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: "Excel de todos los cursos" }).click();
  const workbook = await readWorkbook((await (await allPromise).path())!);
  expect(workbook.map(sheet => sheet.sheet)).toEqual(expect.arrayContaining([course.name, "Nidito A"]));
  const pdfPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: "Boletines del curso · PDF" }).click();
  const pdf = await pdfPromise;
  expect(pdf.suggestedFilename()).toMatch(/\.pdf$/);
  expect((await PDFDocument.load(await readFile((await pdf.path())!))).getPageCount()).toBe(2);
  await page.getByLabel("Trimestre", { exact: true }).selectOption(pendingTerm.id);
  await expect(page.getByRole("button", { name: "Boletines del curso · PDF" })).toBeDisabled();
});

test("la ficha del estudiante muestra los datos académicos del aula seleccionada", async ({ page }) => {
  await page.goto("/app/students");
  await page.getByRole("row", { name: new RegExp(name) }).getByRole("button", { name: "Editar estudiante" }).click();
  const form = page.getByRole("dialog");
  await expect(form.getByRole("heading", { name: "Datos académicos" })).toBeVisible();
  await expect(form.getByLabel("Aula")).toHaveValue(course.id);
  await expect(form.getByLabel("RUDE (opcional)")).toBeVisible();
  const other = data.classrooms.find(room => room.id === "c1")!;
  await form.getByLabel("Aula").selectOption(other.id);
  await expect(form.getByText(other.schedule, { exact: true })).toBeVisible();
});

test("Dirección exporta el centralizador preliminar marcado como interno", async ({ page }) => {
  await page.goto("/app/centralizers");
  await expect(page.getByRole("heading", { name: "Centralizadores de notas", exact: true, level: 2 })).toBeVisible({ timeout: 20000 });
  await page.getByLabel("Trimestre", { exact: true }).selectOption(pendingTerm.id);
  await page.getByLabel("Vista de notas", { exact: true }).selectOption("preview");
  await page.getByLabel("Curso", { exact: true }).selectOption(course.id);
  await expect(page.getByText(/Vista preliminar de uso interno/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Boletines del curso · PDF" })).toHaveCount(0);
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Excel del curso", exact: true }).click();
  const file = await download;
  expect(file.suggestedFilename()).toContain("preliminar");
  const sheet = await readSheet((await file.path())!);
  expect(sheet[1][0]).toBe("Centralizador preliminar · Uso interno de Dirección");
});
