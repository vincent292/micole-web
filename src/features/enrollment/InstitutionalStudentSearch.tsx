import { useEffect, useId, useRef, useState } from "react";
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  FileText,
  QrCode,
  RefreshCw,
  Search,
  UserPlus,
  Users,
  Wallet,
  X,
} from "lucide-react";
import { Button } from "../../components/UI";
import {
  domainErrorMessage,
  type Candidate,
  type Loadable,
  type RegistrationGateway,
  type SearchRequest,
  type SearchResponse,
} from "../../lib/registrationGateway";

export type SearchBy = SearchRequest["by"];

export interface InstitutionalStudentSearchProps {
  schoolId: string;
  campaignId: string;
  campaignOpen: boolean;
  gateway: Pick<RegistrationGateway, "search">;
  demo?: boolean;
  busy?: boolean;
  onCreateNew: (prefill: { by: SearchBy; query: string }) => void;
  onReenrollInPerson: (candidate: Candidate) => void;
  onGenerateQr: (candidate: Candidate) => void;
  onOpenApplication: (
    applicationId: string,
    mode: "continue" | "payment" | "confirmation",
    candidate: Candidate,
  ) => void;
}

const searchModes: { key: SearchBy; label: string; placeholder: string }[] = [
  {
    key: "name",
    label: "Nombre",
    placeholder: "Ej. Gabriel López Demo, Lucía Flores Demo o Sofía Morales Demo",
  },
  {
    key: "rude",
    label: "RUDE",
    placeholder: "Ej. 00080730101 o 8073012456",
  },
  {
    key: "ci",
    label: "CI",
    placeholder: "Ej. 009841010 o 9845120",
  },
];

const quickExamples: { label: string; query: string; by: SearchBy }[] = [
  { label: "Homónimos", query: "Gabriel López Demo", by: "name" },
  { label: "Existente", query: "Lucía Flores Demo", by: "name" },
  { label: "Por pagar", query: "Mateo Vargas Demo", by: "name" },
  { label: "Pendiente", query: "Camila Soto Demo", by: "name" },
  { label: "Confirmada", query: "Sofía Morales Demo", by: "name" },
  { label: "Sin resultados", query: "Valeria Nuevo Demo", by: "name" },
];

export function InstitutionalStudentSearch({
  schoolId,
  campaignId,
  campaignOpen,
  gateway,
  demo = false,
  busy = false,
  onCreateNew,
  onReenrollInPerson,
  onGenerateQr,
  onOpenApplication,
}: InstitutionalStudentSearchProps) {
  const [by, setBy] = useState<SearchBy>("name");
  const [query, setQuery] = useState("");
  const [submittedQuery, setSubmittedQuery] = useState("");
  const [state, setState] = useState<Loadable<SearchResponse>>({
    state: "idle",
  });
  const [confirmedHomonymId, setConfirmedHomonymId] = useState<string>("");
  const [loadingMore, setLoadingMore] = useState(false);
  const [pageError, setPageError] = useState("");
  const requestSeq = useRef(0);
  const inputId = useId();
  const activeMode = searchModes.find((m) => m.key === by) || searchModes[0];

  // Invalidate any in-flight search when school or campaign changes.
  useEffect(() => {
    requestSeq.current += 1;
    setState({ state: "idle" });
    setConfirmedHomonymId("");
    setSubmittedQuery("");
  }, [schoolId, campaignId]);

  async function loadMore(results: SearchResponse) {
    if (!results.nextCursor || loadingMore) return;
    const seq = ++requestSeq.current;
    setLoadingMore(true);
    setPageError("");
    try {
      const result = await gateway.search({
        schoolId,
        campaignId,
        query: submittedQuery,
        by,
        cursor: results.nextCursor,
      });
      if (seq !== requestSeq.current) return;
      if (!result.ok) {
        setPageError(domainErrorMessage(result.error));
        return;
      }
      const next = result.data;
      setConfirmedHomonymId("");
      setState({
        state: "ready",
        data: {
          ...next,
          kind: results.kind === "needs_review" || next.kind === "needs_review"
            ? "needs_review"
            : "results",
          candidates: [...results.candidates, ...next.candidates],
        },
      });
    } catch {
      if (seq === requestSeq.current)
        setPageError(domainErrorMessage({ code: "NETWORK_ERROR" }));
    } finally {
      if (seq === requestSeq.current) setLoadingMore(false);
    }
  }

  async function executeSearch(nextQuery: string, nextBy: SearchBy) {
    const trimmed = nextQuery.trim();
    requestSeq.current += 1;
    const seq = requestSeq.current;
    setConfirmedHomonymId("");
    setLoadingMore(false);
    setPageError("");

    if (!trimmed) {
      setSubmittedQuery("");
      setState({ state: "idle" });
      return;
    }

    setSubmittedQuery(trimmed);
    setState({ state: "loading" });

    try {
      const result = await gateway.search({
        schoolId,
        campaignId,
        query: trimmed,
        by: nextBy,
      });
      if (seq !== requestSeq.current) return;
      if (result.ok) {
        setState({ state: "ready", data: result.data });
      } else {
        setState({ state: "error", error: result.error });
      }
    } catch {
      if (seq !== requestSeq.current) return;
      setState({ state: "error", error: { code: "NETWORK_ERROR" } });
    }
  }

  function resetResults() {
    requestSeq.current += 1;
    setSubmittedQuery("");
    setConfirmedHomonymId("");
    setLoadingMore(false);
    setPageError("");
    setState({ state: "idle" });
  }

  function clearSearch() {
    setQuery("");
    resetResults();
  }

  function renderCandidateActions(candidate: Candidate, lockedByReview: boolean) {
    const app = candidate.application;
    if (app?.status === "cancelled") {
      return (
        <Button
          variant="secondary"
          disabled={busy || lockedByReview}
          onClick={() => onOpenApplication(app.id, "continue", candidate)}
        >
          Ver solicitud
        </Button>
      );
    }
    if (app?.status === "confirmed") {
      return (
        <Button
          variant="secondary"
          icon={FileText}
          disabled={busy || lockedByReview}
          onClick={() => onOpenApplication(app.id, "confirmation", candidate)}
        >
          Ver constancia
        </Button>
      );
    }
    if (app?.status === "payment_pending") {
      return (
        <>
          <Button
            icon={Wallet}
            disabled={busy || lockedByReview}
            onClick={() => onOpenApplication(app.id, "payment", candidate)}
          >
            Ver pago
          </Button>
          <Button
            variant="secondary"
            disabled={busy || lockedByReview}
            onClick={() => onOpenApplication(app.id, "continue", candidate)}
          >
            Ver ficha
          </Button>
        </>
      );
    }
    if (app?.status === "draft") {
      return (
        <>
          <Button
            disabled={busy || lockedByReview}
            onClick={() => onOpenApplication(app.id, "continue", candidate)}
          >
            Continuar ficha
          </Button>
          <Button
            variant="secondary"
            icon={QrCode}
            disabled={busy || !campaignOpen || lockedByReview}
            onClick={() => onGenerateQr(candidate)}
          >
            Generar QR familiar
          </Button>
        </>
      );
    }
    return (
      <>
        <Button
          disabled={busy || !campaignOpen || lockedByReview}
          onClick={() => onReenrollInPerson(candidate)}
        >
          Reinscribir presencialmente
        </Button>
        <Button
          variant="secondary"
          icon={QrCode}
          disabled={busy || !campaignOpen || lockedByReview}
          onClick={() => onGenerateQr(candidate)}
        >
          Generar QR familiar
        </Button>
      </>
    );
  }

  function renderStatusBadge(candidate: Candidate) {
    const status = candidate.application?.status;
    if (status === "cancelled") {
      return (
        <span className="registration-status state-cancelled">
          Solicitud cancelada
        </span>
      );
    }
    if (status === "confirmed") {
      return (
        <span className="registration-status state-confirmed">
          Inscripción confirmada
        </span>
      );
    }
    if (status === "payment_pending") {
      return (
        <span className="registration-status state-payment_pending">
          Pendiente de pago
        </span>
      );
    }
    if (status === "draft") {
      return (
        <span className="registration-status state-draft">
          Solicitud pendiente
        </span>
      );
    }
    return (
      <span className="registration-status state-existing">
        Alumno en expediente
      </span>
    );
  }

  return (
    <section
      className="enrollment-search-panel"
      aria-label="Búsqueda en el expediente institucional"
    >
      <div className="enrollment-search-head">
        <div>
          <span className="registration-kicker">EXPEDIENTE INSTITUCIONAL</span>
          <h2>Buscar estudiante para inscribir o reinscribir</h2>
        </div>
        {demo && <span className="enrollment-demo-pill">Búsqueda simulada · Sede B</span>}
      </div>

      <form
        className="enrollment-search-form"
        onSubmit={(e) => {
          e.preventDefault();
          void executeSearch(query, by);
        }}
      >
        <div
          className="enrollment-search-modes"
          role="radiogroup"
          aria-label="Buscar por"
        >
          {searchModes.map((mode) => (
            <button
              key={mode.key}
              type="button"
              role="radio"
              aria-checked={by === mode.key}
              className={`enrollment-mode-chip${by === mode.key ? " is-active" : ""}`}
              onClick={() => {
                setBy(mode.key);
                if (query.trim()) void executeSearch(query, mode.key);
              }}
            >
              {mode.label}
            </button>
          ))}
        </div>

        <div className="enrollment-search-input-row">
          <div className="enrollment-search-box">
            <Search size={18} aria-hidden="true" />
            <label className="sr-only" htmlFor={inputId}>
              Buscar estudiante por {activeMode.label}
            </label>
            <input
              id={inputId}
              type="search"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                resetResults();
              }}
              placeholder={demo ? activeMode.placeholder : `Ingresa ${by === "name" ? "nombres o apellidos" : activeMode.label}`}
              autoComplete="off"
              maxLength={160}
            />
            {query && (
              <button
                type="button"
                className="enrollment-clear-btn"
                aria-label="Limpiar búsqueda"
                onClick={clearSearch}
              >
                <X size={16} aria-hidden="true" />
              </button>
            )}
          </div>
          <Button
            type="submit"
            icon={Search}
            disabled={busy || state.state === "loading"}
          >
            Buscar
          </Button>
        </div>

        {demo && <div className="enrollment-quick-examples" aria-label="Consultas de prueba Sede B">
          <span>Pruebas rápidas:</span>
          {quickExamples.map((ex) => (
            <button
              key={ex.label}
              type="button"
              className="enrollment-example-chip"
              onClick={() => {
                setBy(ex.by);
                setQuery(ex.query);
                void executeSearch(ex.query, ex.by);
              }}
            >
              {ex.label}
            </button>
          ))}
        </div>}
      </form>

      {state.state === "loading" && (
        <div
          className="enrollment-search-loading"
          role="status"
          aria-live="polite"
        >
          <div className="enrollment-search-skeleton-row">
            <span className="ui-skeleton ui-skeleton-title" />
            <span className="ui-skeleton ui-skeleton-line" />
          </div>
          <div className="enrollment-search-skeleton-row">
            <span className="ui-skeleton ui-skeleton-title" />
            <span className="ui-skeleton ui-skeleton-line" />
          </div>
          <p className="muted">
            Buscando «{submittedQuery}» en el expediente institucional…
          </p>
        </div>
      )}

      {state.state === "error" && (
        <div className="enrollment-search-alert is-error" role="alert">
          <AlertCircle size={20} aria-hidden="true" />
          <div className="enrollment-search-alert-body">
            <strong>No pudimos completar la búsqueda</strong>
            <p>{domainErrorMessage(state.error)}</p>
          </div>
          <Button
            variant="secondary"
            icon={RefreshCw}
            onClick={() => void executeSearch(query, by)}
          >
            Reintentar
          </Button>
        </div>
      )}

      {state.state === "ready" && state.data.kind === "none" && (
        <div className="enrollment-search-empty" role="status">
          <Users size={26} aria-hidden="true" />
          <div className="enrollment-search-empty-body">
            <strong>Sin coincidencias para «{submittedQuery}»</strong>
            <p>
              No encontramos este estudiante en el expediente institucional.
              Puedes iniciar una inscripción nueva con este dato.
            </p>
          </div>
          <Button
            icon={UserPlus}
            disabled={busy || !campaignOpen}
            onClick={() => onCreateNew({ by, query: submittedQuery })}
          >
            Inscribir estudiante
          </Button>
        </div>
      )}

      {state.state === "ready" &&
        (state.data.kind === "results" ||
          state.data.kind === "needs_review") && (
          <div className="enrollment-search-results" aria-live="polite">
            {state.data.kind === "needs_review" && (
              <div
                className="enrollment-search-alert is-warning"
                role="status"
              >
                <AlertTriangle size={20} aria-hidden="true" />
                <div className="enrollment-search-alert-body">
                  <strong>
                    {demo
                      ? `Homónimos detectados (${state.data.candidates.length} coincidencias)`
                      : "Coincidencias que requieren revisión"}
                  </strong>
                  <p>
                    Compara curso, año de nacimiento y documento enmascarado.
                    Confirma el estudiante correcto antes de continuar.
                  </p>
                </div>
              </div>
            )}

            <ul className="enrollment-candidate-list">
              {state.data.candidates.map((candidate) => {
                const needsSelection = state.data.kind === "needs_review";
                const isSelected = confirmedHomonymId === candidate.studentId;
                const locked = needsSelection && !isSelected;

                return (
                  <li
                    key={candidate.studentId}
                    className={`enrollment-candidate-card${isSelected ? " is-selected" : ""}`}
                  >
                    <div className="enrollment-candidate-main">
                      <div className="enrollment-candidate-title-row">
                        <strong>{candidate.displayName}</strong>
                        {renderStatusBadge(candidate)}
                      </div>
                      <div className="enrollment-candidate-meta">
                        <span>{candidate.classroomName}</span>
                        {candidate.rudeMasked && (
                          <span>RUDE {candidate.rudeMasked}</span>
                        )}
                        {candidate.ciMasked && (
                          <span>CI {candidate.ciMasked}</span>
                        )}
                        {candidate.birthYear && (
                          <span>Nac. {candidate.birthYear}</span>
                        )}
                      </div>

                      {needsSelection && (
                        <label className="enrollment-homonym-confirm">
                          <input
                            type="radio"
                            name="homonymCandidate"
                            checked={isSelected}
                            onChange={() =>
                              setConfirmedHomonymId(candidate.studentId)
                            }
                          />
                          <span>
                            Confirmar selección de este estudiante (revisión de
                            homónimo)
                          </span>
                        </label>
                      )}

                      {candidate.application?.status === "confirmed" && (
                        <p className="enrollment-candidate-note">
                          <CheckCircle2 size={14} aria-hidden="true" />
                          Ya cuenta con inscripción confirmada en esta campaña.
                        </p>
                      )}
                    </div>

                    <div className="enrollment-candidate-actions">
                      {renderCandidateActions(candidate, locked)}
                    </div>
                  </li>
                );
              })}
            </ul>
            {pageError && <p role="alert">{pageError}</p>}
            {state.data.nextCursor && (
              <Button
                variant="secondary"
                disabled={busy || loadingMore}
                onClick={() => state.state === "ready" && void loadMore(state.data)}
              >
                {loadingMore ? "Cargando…" : "Ver más resultados"}
              </Button>
            )}
          </div>
        )}
    </section>
  );
}
