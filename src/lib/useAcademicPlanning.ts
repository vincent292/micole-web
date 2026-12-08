import { useCallback, useEffect, useState } from "react";
import { rpc } from "./repository";
import { useWorkspaceRevision } from "./useWorkspaceRevision";
export function useAcademicPlanning<T>(
  method: string,
  args: Record<string, unknown>,
  school?: string,
  watchTables?: readonly string[],
) {
  const key = JSON.stringify([method, args]),
    [version, setVersion] = useState(0),
    [result, setResult] = useState<{
      key: string;
      scope: string;
      data?: T;
      error?: string;
    }>();
  const scope = `${school || ""}:${method}`;
  const live = useWorkspaceRevision(
    watchTables ? ["school_memberships", "student_guardians", "teacher_classrooms", "subject_teachers", "timetable_delegates", "school_charges", "school_payments", "platform_credit_accounts", ...watchTables] : [
      "bolivia_school_profiles",
      "bolivia_pedagogical_documents",
      "timetable_versions",
      "timetable_delegates",
      "academic_years",
      "classrooms",
      "class_subjects",
      "subject_teachers",
      "teachers",
      "academic_class_policies",
      "assessment_scores",
      "assessments",
      "academic_terms",
      "report_cards",
      "promotion_batches",
      "students",
      "school_calendar_days", "school_calendar_announcements",
      "student_attendance_sessions", "student_attendance_records", "student_attendance_corrections", "enrollment_history",
      "registration_campaigns", "registration_applications", "school_memberships", "school_grades", "institution_academic_settings", "student_observations", "subject_posts", "subject_attendance",
      "school_charges",
      "school_payments",
      "platform_credit_accounts",
    ],
    school,
  );
  const refresh = useCallback(() => setVersion((v) => v + 1), []);
  useEffect(() => {
    let active = true;
    if (!school) return;
    const [, params] = JSON.parse(key);
    void rpc<T>(method, params)
      .then((data) => {
        if (active) setResult({ key, scope, data });
      })
      .catch((e) => {
        if (active) setResult({ key, scope, error: e.message });
      });
    return () => {
      active = false;
    };
  }, [key, method, school, scope, version, live]);
  const sameScope = !!school && result?.scope === scope;
  const exact = sameScope && result?.key === key;
  return {
    data: sameScope ? result?.data : undefined,
    error: exact ? result?.error || "" : "",
    loading: !!school && !exact && !sameScope,
    refreshing: !!school && !exact && sameScope,
    refresh,
  };
}
