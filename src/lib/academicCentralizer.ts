import type { CardContent, CardSubject, ReportCard } from "./school";

export interface AcademicCentralizerData {
  year: number;
  passMark: number;
  termId: string | null;
  terms: { id: string; name: string }[];
  courses: { id: string; name: string; subjects: { id: string; name: string }[] }[];
  roster: { studentId: string; classroomId: string; name: string }[];
  cards: ReportCard[];
  previews?: { studentId: string; classroomId: string; content: CardContent }[];
}

function publishedValue(subject: CardSubject): number | string {
  if (subject.missing) return "Pendiente";
  if (subject.score !== null) return subject.score;
  if (subject.qualitative?.some((item) => item.value))
    return subject.qualitative.flatMap((item) => item.value ? [`${item.title}: ${item.value}`] : []).join("\n");
  if (subject.assessments > 0 && subject.exemptions === subject.assessments) return "Exento";
  return "Pendiente";
}

const subjectKey = (subject: CardSubject) => subject.classSubjectId || `name:${subject.subject}`;

function publishedPercent(subject: CardSubject, scale: number): number | null {
  const maximum = subject.maxScore ?? scale;
  return subject.missing || subject.score === null || maximum <= 0 ? null : subject.score * 100 / maximum;
}

function groupByCourse<T extends { classroomId: string }>(values: T[]) {
  const groups = new Map<string, T[]>();
  for (const value of values) {
    const group = groups.get(value.classroomId);
    if (group) group.push(value);
    else groups.set(value.classroomId, [value]);
  }
  return groups;
}

export function centralizerCourses(data: AcademicCentralizerData, preview = false) {
  const rosterByRoom = groupByCourse(data.roster);
  const cardsByRoom = groupByCourse(data.cards);
  const previewsByRoom = groupByCourse(data.previews || []);
  return data.courses.map((course) => {
    const students = new Map((rosterByRoom.get(course.id) || []).map((row) => [row.studentId, row.name]));
    const cards = new Map((cardsByRoom.get(course.id) || []).map((card) => [card.studentId, card]));
    const contentByStudent = new Map((preview ? previewsByRoom.get(course.id) || [] : [...cards.values()])
      .map(row => [row.studentId, row.content]));
    const columns = new Map<string, string>();
    for (const [id, content] of contentByStudent) {
      students.set(id, content.studentName);
      for (const subject of content.subjects) columns.set(subjectKey(subject), subject.subject);
    }
    for (const subject of course.subjects) {
      if (!columns.has(subject.id)) columns.set(subject.id, subject.name);
    }
    const subjects = [...columns].sort((a, b) => a[1].localeCompare(b[1], "es"));
    const rows = [...students]
      .sort((a, b) => a[1].localeCompare(b[1], "es") || a[0].localeCompare(b[0]))
      .map(([studentId, name]) => {
        const card = cards.get(studentId);
        const content = contentByStudent.get(studentId);
        const results = new Map(content?.subjects.map((subject) => [subjectKey(subject), publishedValue(subject)]));
        const values = subjects.map(([id]) => results.get(id) ?? (content ? "—" : preview ? "Pendiente" : "Por publicar"));
        const percentages = new Map(content?.subjects.map((subject) => [subjectKey(subject), publishedPercent(subject, content.scale)]));
        return { studentId, name, card, complete: content?.complete === true, values, percentages };
      });
    return { id: course.id, name: course.name, subjects, rows };
  });
}

export type CentralizerCourse = ReturnType<typeof centralizerCourses>[number];

export interface GradeStatistics {
  graded: number;
  passed: number;
  failed: number;
  pending: number;
  sum: number;
}

const emptyStatistics = (): GradeStatistics => ({ graded: 0, passed: 0, failed: 0, pending: 0, sum: 0 });

function tally(target: GradeStatistics, other: GradeStatistics) {
  target.graded += other.graded;
  target.passed += other.passed;
  target.failed += other.failed;
  target.pending += other.pending;
  target.sum += other.sum;
}

export const gradeAverage = (stats: GradeStatistics) => stats.graded ? stats.sum / stats.graded : null;

export function courseGradeReport(course: CentralizerCourse, passMark: number, teachersBySubject: ReadonlyMap<string, { id: string; name: string }[]>) {
  const total = emptyStatistics();
  const teachers = new Map<string, { id: string; name: string; stats: GradeStatistics }>();
  const students = new Map(course.rows.map(row => [row.studentId, {
    name: row.name, complete: row.complete, stats: emptyStatistics(),
  }]));
  const subjects = course.subjects.map(([id, name], index) => {
    const stats = emptyStatistics();
    for (const row of course.rows) {
      const grade = row.percentages.get(id);
      const value = row.values[index];
      const result = emptyStatistics();
      if (typeof grade === "number") {
        result.graded = 1;
        result.sum = grade;
        result.passed = Number(grade >= passMark);
        result.failed = Number(grade < passMark);
      } else if (value === "Por publicar" || value === "Pendiente") {
        result.pending = 1;
      }
      tally(stats, result);
      tally(students.get(row.studentId)!.stats, result);
    }
    tally(total, stats);
    for (const teacher of teachersBySubject.get(id) || []) {
      const record = teachers.get(teacher.id) || { ...teacher, stats: emptyStatistics() };
      tally(record.stats, stats);
      teachers.set(teacher.id, record);
    }
    return { id, name, stats };
  });
  const results = [...students].map(([id, student]) => ({ id, ...student }));
  const risk = results.filter(row => row.stats.failed > 0)
    .sort((a, b) => b.stats.failed - a.stats.failed || a.name.localeCompare(b.name, "es"));
  const honor = results.filter(row => row.complete && !row.stats.failed && !row.stats.pending && row.stats.graded > 0)
    .sort((a, b) => gradeAverage(b.stats)! - gradeAverage(a.stats)! || a.name.localeCompare(b.name, "es"));
  const cutoff = honor[9] ? gradeAverage(honor[9].stats)! : 0;
  return { total, subjects, teachers: [...teachers.values()], risk, honor: honor.filter(row => gradeAverage(row.stats)! >= cutoff) };
}

export function saveCentralizerFile(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
