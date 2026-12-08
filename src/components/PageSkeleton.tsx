import { Brand } from "./Brand";

export type PageSkeletonVariant =
  | "dashboard"
  | "table"
  | "cards"
  | "timetable"
  | "matrix"
  | "form"
  | "feed"
  | "detail";

export function routeSkeletonVariant(pathOrPage: string): PageSkeletonVariant {
  const key = pathOrPage
    .replace(/^\/app\/?/, "")
    .replace(/^\/+/, "")
    .split(/[/?#]/)[0];

  if (!key || ["overview", "schoolMetrics", "reports"].includes(key))
    return "dashboard";
  if (
    [
      "settings",
      "onboarding",
      "bolivia",
      "credit",
      "admissionForms",
      "calendarImport",
      "whatsapp",
    ].includes(key)
  )
    return "form";
  if (["timetables", "schoolCalendar"].includes(key)) return "timetable";
  if (
    [
      "gradebook",
      "studentAttendance",
      "staffAttendance",
      "centralizers",
    ].includes(key)
  )
    return "matrix";
  if (
    [
      "subjects",
      "assignments",
      "classrooms",
      "materials",
      "activities",
      "gallery",
      "sites",
      "notificationTests",
      "schools",
    ].includes(key)
  )
    return "cards";
  if (
    [
      "journal",
      "calendar",
      "announcements",
      "interviews",
      "messages",
      "notifications",
      "requests",
      "care",
    ].includes(key)
  )
    return "feed";
  if (["family", "studentRecord"].includes(key)) return "detail";
  return "table";
}

function Sk({
  className = "",
  width,
  height,
}: {
  className?: string;
  width?: string;
  height?: string;
}) {
  return (
    <span
      className={`ui-skeleton ${className}`.trim()}
      style={{ width, height }}
      aria-hidden="true"
    />
  );
}

/**
 * Page-level skeleton matching each real MiCole view geometry.
 * Always emits an accessible status message while animating smoothly.
 */
export function PageSkeleton({
  variant = "cards",
  label = "Cargando…",
  compact = false,
  showHeader = false,
}: {
  variant?: PageSkeletonVariant;
  label?: string;
  compact?: boolean;
  showHeader?: boolean;
}) {
  return (
    <section
      className={`sk-section ${compact ? "sk-compact" : ""}`.trim()}
      role="status"
      aria-live="polite"
      aria-busy="true"
    >
      <span className="visually-hidden">{label}</span>

      {showHeader && (
        <div className="sk-view-top" aria-hidden="true">
          <div className="sk-stack-sm sk-grow">
            <Sk width="min(130px, 45%)" height="10px" />
            <Sk className="ui-skeleton-title" width="min(240px, 78%)" height="28px" />
            <Sk width="min(320px, 94%)" height="13px" />
          </div>
          <Sk className="ui-skeleton-pill sk-hide-mobile" width="142px" height="36px" />
        </div>
      )}

      {variant === "dashboard" && (
        <div className="sk-dashboard" aria-hidden="true">
          <div className="sk-kpi-grid">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="sk-card sk-kpi">
                <div className="sk-row-between">
                  <Sk width="56%" height="12px" />
                  <Sk className="ui-skeleton-avatar-sm" />
                </div>
                <Sk width="42%" height="28px" />
                <Sk width="74%" height="11px" />
              </div>
            ))}
          </div>
          <div className="sk-split">
            <div className="sk-card sk-panel-tall">
              <div className="sk-row-between">
                <Sk width="45%" height="18px" />
                <Sk className="ui-skeleton-pill" width="90px" height="26px" />
              </div>
              {[0, 1, 2, 3].map((i) => (
                <div key={i} className="sk-list-row">
                  <Sk className="ui-skeleton-avatar" />
                  <div className="sk-stack-xs sk-grow">
                    <Sk width={i % 2 === 0 ? "62%" : "50%"} height="13px" />
                    <Sk width="84%" height="11px" />
                  </div>
                  <Sk className="ui-skeleton-pill" width="68px" height="24px" />
                </div>
              ))}
            </div>
            <div className="sk-card sk-panel-tall">
              <Sk width="52%" height="18px" />
              <div className="sk-bars">
                {[58, 82, 46, 90, 68, 74].map((h, i) => (
                  <div key={i} className="sk-bar-col">
                    <Sk width="100%" height={`${h}%`} />
                  </div>
                ))}
              </div>
              <Sk width="68%" height="12px" />
            </div>
          </div>
        </div>
      )}

      {variant === "form" && (
        <div className="sk-form-stack" aria-hidden="true">
          <div className="sk-card sk-form-panel">
            <div className="sk-row-between">
              <div className="sk-stack-xs sk-grow">
                <Sk width="min(210px, 72%)" height="19px" />
                <Sk width="min(320px, 94%)" height="12px" />
              </div>
              <Sk className="ui-skeleton-pill sk-hide-mobile" width="112px" height="34px" />
            </div>
            <div className="sk-form-grid">
              {[0, 1, 2, 3, 4, 5].slice(0, compact ? 4 : 6).map((i) => (
                <div key={i} className="sk-field">
                  <Sk width={i % 2 === 0 ? "40%" : "52%"} height="11px" />
                  <Sk className="ui-skeleton-input" />
                </div>
              ))}
            </div>
            <div className="sk-form-footer">
              <Sk className="ui-skeleton-button" width="140px" />
              <Sk className="ui-skeleton-button" width="104px" />
            </div>
          </div>
          {!compact && (
            <div className="sk-card sk-form-panel">
              <Sk width="190px" height="18px" />
              <div className="sk-form-grid">
                {[0, 1].map((i) => (
                  <div key={i} className="sk-field">
                    <Sk width="46%" height="11px" />
                    <Sk className="ui-skeleton-input" />
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {variant === "table" && (
        <div className="sk-table-wrap" aria-hidden="true">
          <div className="sk-toolbar">
            <Sk className="ui-skeleton-input" width="260px" />
            <Sk className="ui-skeleton-input" width="170px" />
            <Sk className="ui-skeleton-button" width="136px" />
          </div>
          <div className="sk-card sk-table-card">
            <div className="sk-table-head">
              <Sk width="24%" height="11px" />
              <Sk width="18%" height="11px" />
              <Sk width="16%" height="11px" />
              <Sk width="12%" height="11px" />
            </div>
            {[0, 1, 2, 3, 4, 5].slice(0, compact ? 4 : 6).map((i) => (
              <div key={i} className="sk-list-row">
                <Sk className="ui-skeleton-avatar" />
                <div className="sk-stack-xs sk-grow">
                  <Sk width={i % 2 === 0 ? "44%" : "36%"} height="13px" />
                  <Sk width="60%" height="11px" />
                </div>
                <Sk className="ui-skeleton-pill" width="84px" height="24px" />
                <Sk width="58px" height="13px" />
              </div>
            ))}
          </div>
        </div>
      )}

      {variant === "cards" && (
        <div className="sk-cards-wrap" aria-hidden="true">
          <div className="sk-toolbar">
            <Sk className="ui-skeleton-input" width="250px" />
            <Sk className="ui-skeleton-pill" width="96px" height="34px" />
            <Sk className="ui-skeleton-pill" width="96px" height="34px" />
          </div>
          <div className="sk-card-grid">
            {[0, 1, 2, 3, 4, 5].slice(0, compact ? 3 : 6).map((i) => (
              <div key={i} className="sk-card sk-item-card">
                <div className="sk-row-between">
                  <Sk className="ui-skeleton-pill" width="84px" height="22px" />
                  <Sk width="56px" height="11px" />
                </div>
                <Sk width={i % 2 === 0 ? "72%" : "58%"} height="17px" />
                <Sk width="92%" height="12px" />
                <Sk width="66%" height="12px" />
                <div className="sk-card-foot">
                  <Sk className="ui-skeleton-button" width="118px" height="34px" />
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {variant === "timetable" && (
        <div className="sk-timetable-wrap" aria-hidden="true">
          <div className="sk-toolbar">
            <Sk className="ui-skeleton-input" width="160px" />
            <Sk className="ui-skeleton-input" width="190px" />
            <Sk className="ui-skeleton-input" width="180px" />
          </div>
          <div className="sk-week-grid">
            {[0, 1, 2, 3, 4].map((day) => (
              <div key={day} className="sk-card sk-day-col">
                <Sk width="60%" height="15px" />
                {[0, 1, 2, 3].map((slot) => (
                  <div key={slot} className="sk-lesson-slot">
                    <Sk width="58%" height="10px" />
                    <Sk width="86%" height="13px" />
                    <Sk width="48%" height="10px" />
                  </div>
                ))}
              </div>
            ))}
          </div>
        </div>
      )}

      {variant === "matrix" && (
        <div className="sk-table-wrap" aria-hidden="true">
          <div className="sk-toolbar">
            <Sk className="ui-skeleton-input" width="180px" />
            <Sk className="ui-skeleton-input" width="180px" />
            <Sk className="ui-skeleton-button" width="140px" />
          </div>
          <div className="sk-card sk-table-card">
            {[0, 1, 2, 3, 4, 5].map((row) => (
              <div key={row} className="sk-matrix-row">
                <Sk width="28%" height="14px" />
                {[0, 1, 2, 3, 4].map((col) => (
                  <Sk
                    key={col}
                    className="ui-skeleton-pill"
                    width="11%"
                    height="28px"
                  />
                ))}
              </div>
            ))}
          </div>
        </div>
      )}

      {variant === "feed" && (
        <div className="sk-feed-wrap" aria-hidden="true">
          <div className="sk-chips">
            {[74, 96, 108, 88].map((w, i) => (
              <Sk key={i} className="ui-skeleton-pill" width={`${w}px`} height="32px" />
            ))}
          </div>
          {[0, 1, 2, 3].slice(0, compact ? 2 : 4).map((i) => (
            <div key={i} className="sk-card sk-feed-card">
              <div className="sk-row-between">
                <Sk className="ui-skeleton-pill" width="92px" height="22px" />
                <Sk width="84px" height="11px" />
              </div>
              <Sk width={i % 2 === 0 ? "46%" : "58%"} height="17px" />
              <Sk width="94%" height="12px" />
              <Sk width="78%" height="12px" />
            </div>
          ))}
        </div>
      )}

      {variant === "detail" && (
        <div className="sk-detail-wrap" aria-hidden="true">
          <div className="sk-card sk-profile-card">
            <Sk className="ui-skeleton-avatar-lg" />
            <div className="sk-stack-xs sk-grow">
              <Sk width="220px" height="20px" />
              <Sk width="160px" height="12px" />
              <div className="sk-chips">
                {[82, 94, 78, 88].map((w, i) => (
                  <Sk key={i} className="ui-skeleton-pill" width={`${w}px`} height="28px" />
                ))}
              </div>
            </div>
          </div>
          <div className="sk-split">
            {[0, 1].map((col) => (
              <div key={col} className="sk-card sk-form-panel">
                <Sk width="48%" height="16px" />
                <Sk width="88%" height="12px" />
                <Sk width="74%" height="12px" />
                <Sk width="60%" height="12px" />
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}

/**
 * Full-app workspace shell skeleton that mirrors `.app-layout`
 * (250px left sidebar + 76px sticky topbar + main-content area)
 * so transitions have zero layout jump and feel instantly alive.
 */
export function WorkspaceShellSkeleton({
  label = "Preparando tu espacio…",
  variant = "dashboard",
}: {
  label?: string;
  variant?: PageSkeletonVariant;
}) {
  return (
    <div
      className="app-layout loading-screen workspace-shell-loading"
      role="status"
      aria-live="polite"
      aria-busy="true"
    >
      <div className="ui-loading-bar" aria-hidden="true" />
      <aside className="sidebar" aria-hidden="true">
        <div className="brand">
          <Brand />
        </div>
        <div className="school-switcher sk-switcher">
          <Sk className="ui-skeleton-avatar" />
          <div className="sk-stack-xs sk-grow">
            <Sk width="55%" height="9px" />
            <Sk width="82%" height="12px" />
          </div>
        </div>
        <div className="sk-nav-list">
          <Sk width="72px" height="9px" className="sk-nav-heading" />
          {[78, 66, 84, 72, 60].map((w, i) => (
            <div
              key={`g1-${i}`}
              className={`sk-nav-item ${i === 0 ? "is-active" : ""}`.trim()}
            >
              <Sk className="ui-skeleton-icon" />
              <Sk width={`${w}%`} height="12px" />
            </div>
          ))}
          <Sk width="86px" height="9px" className="sk-nav-heading" />
          {[70, 80, 64, 74].map((w, i) => (
            <div key={`g2-${i}`} className="sk-nav-item">
              <Sk className="ui-skeleton-icon" />
              <Sk width={`${w}%`} height="12px" />
            </div>
          ))}
        </div>
        <div className="sidebar-bottom">
          <Sk width="68%" height="11px" />
          <Sk width="48%" height="9px" />
        </div>
      </aside>
      <div className="workspace">
        <header className="topbar" aria-hidden="true">
          <div className="top-left sk-topbar-left">
            <Sk className="ui-skeleton-avatar-sm sk-show-mobile" />
            <Sk width="min(92px, 32vw)" height="12px" className="sk-hide-mobile" />
            <Sk width="min(136px, 40vw)" height="14px" />
          </div>
          <div className="top-actions">
            <Sk className="ui-skeleton-pill sk-hide-mobile" width="110px" height="28px" />
            <Sk className="ui-skeleton-avatar-sm" />
            <Sk className="ui-skeleton-avatar" />
          </div>
        </header>
        <main className="main-content">
          <PageSkeleton variant={variant} label={label} showHeader />
        </main>
      </div>
    </div>
  );
}

/**
 * Clean branded skeleton for public pages (Landing, Legal, Payment Link,
 * Registration, Family Intake, Institution showcase, Demo).
 */
export function PublicPageSkeleton({
  label = "Cargando MiCole…",
  variant = "card",
}: {
  label?: string;
  variant?: "landing" | "document" | "card";
}) {
  return (
    <main
      className={`loading-screen public-loading public-loading-${variant}`}
      role="status"
      aria-live="polite"
      aria-busy="true"
    >
      <div className="ui-loading-bar" aria-hidden="true" />
      <div className="public-loading-inner">
        <div className="public-loading-head">
          <Brand />
          <span className="public-loading-caption">{label}</span>
        </div>

        {variant === "landing" ? (
          <div className="sk-landing" aria-hidden="true">
            <div className="sk-landing-hero">
              <div className="sk-stack-md">
                <Sk className="ui-skeleton-pill" width="180px" height="28px" />
                <Sk width="86%" height="38px" />
                <Sk width="68%" height="38px" />
                <Sk width="78%" height="15px" />
                <div className="sk-chips">
                  <Sk className="ui-skeleton-button" width="176px" height="44px" />
                  <Sk className="ui-skeleton-button" width="144px" height="44px" />
                </div>
              </div>
              <div className="sk-card sk-hero-visual">
                <Sk width="54%" height="18px" />
                <Sk width="90%" height="12px" />
                <div className="sk-kpi-grid sk-kpi-2">
                  {[0, 1, 2, 3].map((i) => (
                    <div key={i} className="sk-lesson-slot">
                      <Sk width="55%" height="10px" />
                      <Sk width="40%" height="22px" />
                    </div>
                  ))}
                </div>
              </div>
            </div>
            <div className="sk-card-grid">
              {[0, 1, 2].map((i) => (
                <div key={i} className="sk-card sk-item-card">
                  <Sk className="ui-skeleton-avatar" />
                  <Sk width="64%" height="16px" />
                  <Sk width="92%" height="12px" />
                  <Sk width="74%" height="12px" />
                </div>
              ))}
            </div>
          </div>
        ) : variant === "document" ? (
          <div className="sk-card sk-doc-card" aria-hidden="true">
            <Sk width="52%" height="26px" />
            <Sk width="32%" height="12px" />
            <div className="sk-stack-sm">
              {[96, 92, 84, 98, 76, 90, 62].map((w, i) => (
                <Sk key={i} width={`${w}%`} height="13px" />
              ))}
            </div>
          </div>
        ) : (
          <div className="sk-card sk-public-card" aria-hidden="true">
            <Sk width="58%" height="22px" />
            <Sk width="82%" height="13px" />
            <div className="sk-form-grid">
              {[0, 1, 2, 3].map((i) => (
                <div key={i} className="sk-field">
                  <Sk width="44%" height="11px" />
                  <Sk className="ui-skeleton-input" />
                </div>
              ))}
            </div>
            <Sk className="ui-skeleton-button" width="180px" height="44px" />
          </div>
        )}
      </div>
    </main>
  );
}
