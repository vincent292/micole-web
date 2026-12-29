import { useEffect, useMemo, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import QRCode from "qrcode";
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  FileUp,
  QrCode,
  RefreshCw,
  UserPlus,
  Users,
  Wallet,
} from "lucide-react";
import {
  Button,
  ConfirmDialog,
  Field,
  Modal,
} from "../components/UI";
import { PageSkeleton } from "../components/PageSkeleton";
import { RegistrationForm } from "../components/RegistrationForm";
import type { PageProps } from "./Pages";
import { rpc } from "../lib/repository";
import { liveMode } from "../lib/supabase";
import { useAcademicPlanning } from "../lib/useAcademicPlanning";
import { money } from "../lib/format";
import {
  analyzeRegistrationRoster,
  blankRegistrationSeed,
  downloadRegistrationBlob,
  readRegistrationRoster,
  registrationLabels,
  registrationUrl,
  seedFields,
  type RegistrationApplication,
  type RegistrationCampaign,
  type RegistrationRoom,
  type RegistrationSeed,
  type RegistrationWorkspace,
  type RosterReview,
  type RosterRow,
} from "../lib/registration";
import {
  createDemoRegistrationWorkspace,
  sedeBFixtureGateway,
  type Candidate,
  type RegistrationGateway,
} from "../lib/registrationGateway";
import { registrationSearchGateway } from "../lib/registrationSearch";
import type { RegistrationInvitation } from "../lib/institutionPdf";
import {
  InstitutionalStudentSearch,
  type SearchBy,
} from "./enrollment/InstitutionalStudentSearch";
import { SecondaryActionsMenu } from "./enrollment/SecondaryActionsMenu";
import "../styles/registration.css";

export interface VirtualEnrollmentProps extends PageProps {
  gateway?: Pick<RegistrationGateway, "search">;
}

export function VirtualEnrollment(p: VirtualEnrollmentProps) {
  const school = p.school!;
  const gateway = p.gateway ?? (liveMode ? registrationSearchGateway : sedeBFixtureGateway);
  const params = new URLSearchParams(useLocation().search);
  const initialRoom = params.get("classroom") || "";
  const ws = useAcademicPlanning<RegistrationWorkspace>(
    "registration_workspace",
    { p_school_id: school.id },
    liveMode ? school.id : undefined,
  );
  const [demoWorkspace, setDemoWorkspace] = useState<
    RegistrationWorkspace | undefined
  >(() => (!liveMode ? createDemoRegistrationWorkspace(school.id) : undefined));
  const data = liveMode ? ws.data : demoWorkspace;

  const [campaignId, setCampaignId] = useState("");
  const [roomId, setRoomId] = useState(initialRoom);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("all");
  const [setup, setSetup] = useState(false);
  const [creating, setCreating] = useState(false);
  const [createPrefill, setCreatePrefill] = useState<Partial<RegistrationSeed>>();
  const [importing, setImporting] = useState(false);
  const [invite, setInvite] = useState<RegistrationApplication>();
  const [editor, setEditor] = useState<RegistrationApplication>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [bulkVerified, setBulkVerified] = useState(false);
  const [cancelling, setCancelling] = useState<RegistrationApplication>();
  const prepared = useRef(false);
  const bulkRef = useRef<HTMLDivElement>(null);

  const campaign =
    data?.campaigns.find((c) => c.id === campaignId) || data?.campaigns[0];
  const pools = useMemo(
    () => data?.pools.filter((pool) => pool.campaignId === campaign?.id) || [],
    [data?.pools, campaign?.id],
  );
  const rooms = useMemo(
    () =>
      data?.rooms.filter((r) => pools.some((pool) => pool.classroomId === r.id)) ||
      [],
    [data?.rooms, pools],
  );
  const campaignApplications = useMemo(
    () =>
      (data?.applications || []).filter((a) => a.campaignId === campaign?.id),
    [data?.applications, campaign?.id],
  );
  const applications = useMemo(
    () =>
      campaignApplications.filter(
        (a) =>
          (!roomId || a.classroomId === roomId) &&
          (filter === "all" || a.status === filter) &&
          `${a.seed.firstName} ${a.seed.lastName} ${a.seed.rude || ""} ${a.seed.identityNumber || ""}`
            .toLowerCase()
            .includes(search.trim().toLowerCase()),
      ),
    [campaignApplications, roomId, filter, search],
  );

  const counts = useMemo(
    () => ({
      confirmed: campaignApplications.filter((a) => a.status === "confirmed")
        .length,
      draft: campaignApplications.filter((a) => a.status === "draft").length,
      paymentPending: campaignApplications.filter(
        (a) => a.status === "payment_pending",
      ).length,
    }),
    [campaignApplications],
  );

  const refreshWorkspace = () => {
    if (liveMode) {
      ws.refresh();
    } else {
      setDemoWorkspace(createDemoRegistrationWorkspace(school.id));
    }
  };

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await fn();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  async function loadApplication(id: string) {
    if (!liveMode) {
      const local = campaignApplications.find((a) => a.id === id);
      if (local) {
        return local;
      }
      throw Error(
        "Esta solicitud proviene del catálogo simulado de Sede B. Se abrirá en vivo cuando Codex conecte la RPC.",
      );
    }
    const ctx = await rpc<{ application: RegistrationApplication }>(
      "registration_context",
      { p_id: id, p_staff: true, p_token: null },
    );
    return ctx.application;
  }

  async function readEditor(id: string) {
    setEditor(await loadApplication(id));
  }

  const prepareStudent = async (studentId: string, classroomId?: string) => {
    const room = classroomId ?? p.students.find((st) => st.id === studentId)?.classroomId;
    if (!campaign) throw Error("Selecciona una campaña.");
    if (!room) throw Error("Confirma primero el curso del estudiante en su expediente.");
    return rpc<RegistrationApplication>("create_registration_application", {
      p_id: crypto.randomUUID(),
      p_campaign: campaign.id,
      p_room: room,
      p_seed: {},
      p_random: false,
      p_student: studentId,
    });
  };

  useEffect(() => {
    const studentId = params.get("student");
    if (prepared.current || !studentId || !campaign || !data || !liveMode)
      return;
    prepared.current = true;
    void run(async () => {
      const app = await prepareStudent(studentId);
      setInvite(app);
      ws.refresh();
    });
  }, [campaign?.id, data]);

  async function prepareClass() {
    await run(async () => {
      if (!liveMode) {
        setNotice(
          "Modo demostración Sede B: las reinscripciones del aula ya están preparadas en la lista inferior.",
        );
        return;
      }
      const students = p.students.filter(
        (s) =>
          s.schoolId === school.id &&
          s.status !== "inactive" &&
          (!roomId || s.classroomId === roomId) &&
          rooms.some((r) => r.id === s.classroomId),
      );
      if (!students.length)
        throw Error(
          "No hay alumnos registrados en las aulas seleccionadas. Puedes importar una lista.",
        );
      for (const s of students) await prepareStudent(s.id);
      ws.refresh();
      setNotice(
        `${students.length} fichas preparadas desde los alumnos actuales del aula. Se conservan sus aulas y expedientes.`,
      );
    });
  }

  async function bulk() {
    await run(async () => {
      if (!bulkVerified)
        throw Error(
          "Confirma primero los contactos autorizados de estas familias.",
        );
      const candidates = applications.filter((a) => a.status === "draft");
      if (!liveMode) {
        setNotice(
          `Modo demostración Sede B: se prepararían ${candidates.filter((a) => a.seed.motherEmail || a.seed.fatherEmail).length} fichas QR para entrega individual.`,
        );
        return;
      }
      const invitations: RegistrationInvitation[] = [];
      let skipped = 0;
      for (const a of candidates) {
        const rel = a.seed.motherEmail ? "mother" : "father";
        const email = a.seed[rel + "Email"];
        if (!email) {
          skipped++;
          continue;
        }
        const result = await rpc<{
          token: string;
          application: RegistrationApplication;
        }>("registration_invite", {
          p_id: a.id,
          p_email: email,
          p_recipient: rel,
          p_verified: true,
        });
        invitations.push({
          studentName: a.seed.firstName + " " + a.seed.lastName,
          classroomName: a.classroomName,
          year: a.year,
          url: registrationUrl(result.token),
          expiresAt: result.application.expiresAt!,
        });
      }
      if (!invitations.length)
        throw Error(
          "Estas fichas aún no tienen un correo autorizado. Prepara el contacto desde «Generar QR» o atiende presencialmente.",
        );
      const { registrationInvitationsPdf } = await import(
        "../lib/institutionPdf"
      );
      downloadRegistrationBlob(
        (await registrationInvitationsPdf(school, invitations)) as BlobPart,
        "fichas-qr-inscripcion.pdf",
        "application/pdf",
      );
      ws.refresh();
      setNotice(
        `${invitations.length} fichas descargadas${skipped ? `; ${skipped} pendientes de verificar contacto` : ""}. Entrega cada ficha a su familia. Los enlaces anteriores se reemplazaron.`,
      );
    });
  }

  function openNewStudent(prefill?: { by: SearchBy; query: string }) {
    if (prefill) {
      if (prefill.by === "rude") {
        setCreatePrefill({ rude: prefill.query });
      } else if (prefill.by === "ci") {
        setCreatePrefill({ identityNumber: prefill.query });
      } else {
        const parts = prefill.query.trim().split(/\s+/);
        setCreatePrefill({
          firstName: parts[0] || prefill.query,
          lastName: parts.slice(1).join(" "),
        });
      }
    } else {
      setCreatePrefill(undefined);
    }
    setCreating(true);
  }

  function matchingApplicationId(candidate: Candidate) {
    return candidate.application?.id ??
      campaignApplications.find((a) => a.studentId === candidate.studentId)?.id;
  }

  function handleSearchReenroll(candidate: Candidate) {
    const existingId = matchingApplicationId(candidate);
    if (existingId) {
      void run(() => readEditor(existingId));
      return;
    }
    if (liveMode) {
      void run(async () => {
        const app = await prepareStudent(candidate.studentId, candidate.classroomId);
        setEditor(app);
        ws.refresh();
      });
      return;
    }
    const parts = candidate.displayName.trim().split(/\s+/);
    setCreatePrefill({
      firstName: parts[0] || candidate.displayName,
      lastName: parts.slice(1).join(" "),
    });
    setNotice(
      `Reinscripción preparada para ${candidate.displayName} (${candidate.classroomName}). Confirma los datos para abrir la ficha.`,
    );
    setCreating(true);
  }

  function handleSearchGenerateQr(candidate: Candidate) {
    const existingId = matchingApplicationId(candidate);
    if (liveMode || existingId) {
      void run(async () => {
        const app = existingId
          ? await loadApplication(existingId)
          : await prepareStudent(candidate.studentId, candidate.classroomId);
        if (app.status === "draft") setInvite(app);
        else setEditor(app);
        if (liveMode) ws.refresh();
      });
      return;
    }
    const parts = candidate.displayName.trim().split(/\s+/);
    const defaultRoom = rooms[0];
    setInvite({
      id: candidate.application?.id || crypto.randomUUID(),
      campaignId: campaign?.id || "",
      classroomId: defaultRoom?.id || "",
      classroomName: candidate.classroomName,
      year: campaign?.year || 2027,
      status: "draft",
      seed: {
        ...blankRegistrationSeed(),
        firstName: parts[0] || candidate.displayName,
        lastName: parts.slice(1).join(" "),
      },
      expectedEmail: "",
      recipient: "mother",
      familyPolicy: "both",
      childCiRequired: false,
      revision: 1,
      reservationUntil: "2027-01-03T22:00:00Z",
      expiresAt: "2027-01-05T23:59:00Z",
      newStudent: false,
      studentId: candidate.studentId,
      paymentRequired: !!campaign?.payment_required,
      amount: Number(campaign?.amount || 0),
      concept: campaign?.concept || "",
      simulation: !!campaign?.simulation,
      testing: !!data?.testing,
    });
  }

  function handleSearchOpenApplication(applicationId: string) {
    void run(() => readEditor(applicationId));
  }

  const roomScheduleById = useMemo(
    () => Object.fromEntries(rooms.map((r) => [r.id, r.schedule])),
    [rooms],
  );

  if (editor) {
    return (
      <section className="registration-workspace">
        <Button
          variant="ghost"
          icon={ArrowLeft}
          onClick={() => {
            setEditor(undefined);
            refreshWorkspace();
            void p.store.refresh();
          }}
        >
          Volver a inscripciones
        </Button>
        <RegistrationForm
          key={editor.id}
          application={editor}
          school={school}
          staff
          canCollect={!!data?.canCollect.includes(editor.campaignId)}
          onChanged={(next) => {
            setEditor(next);
            refreshWorkspace();
          }}
        />
      </section>
    );
  }

  return (
    <section className="registration-workspace">
      <header className="enrollment-header">
        <div className="enrollment-header-copy">
          <h2>{campaign ? campaign.title : "Campaña de inscripciones"}</h2>
          <p className="enrollment-header-sub">
            {campaign ? (
              <>
                Gestión {campaign.year} · {school.name}
                <span
                  className={`enrollment-campaign-pill is-${campaign.status}`}
                >
                  {campaign.status === "open" ? "Abierta" : "Cerrada"}
                </span>
              </>
            ) : (
              `Gestiona inscripciones y reinscripciones de ${school.name}.`
            )}
          </p>
        </div>

        <div className="enrollment-header-actions">
          {campaign && (
            <SecondaryActionsMenu
              canManage={!!data?.canManage}
              campaignOpen={campaign.status === "open"}
              hasDrafts={applications.some((a) => a.status === "draft")}
              busy={busy}
              onImport={() => setImporting(true)}
              onPrepareClass={() => void prepareClass()}
              onScrollToBulkQr={() =>
                bulkRef.current?.scrollIntoView({
                  behavior: "smooth",
                  block: "center",
                })
              }
              onToggleSetup={() => setSetup((v) => !v)}
            />
          )}
          <Button
            icon={UserPlus}
            disabled={busy || !campaign || campaign.status !== "open"}
            onClick={() => openNewStudent()}
          >
            Inscribir estudiante
          </Button>
        </div>
      </header>

      {data?.testing && (
        <div className="registration-pilot">
          <CheckCircle2 size={15} aria-hidden="true" />
          <span>Institución de pruebas · Datos y pagos ficticios</span>
        </div>
      )}

      {(error || ws.error) && (
        <p className="message error" role="alert">
          {error || ws.error}
        </p>
      )}
      {notice && (
        <p className="message success" role="status">
          {notice}
        </p>
      )}

      {liveMode && ws.loading && !data ? (
        <PageSkeleton variant="table" label="Cargando inscripciones…" />
      ) : (
        data && (
          <>
            {(setup || !campaign) && data.canManage && (
              <CampaignSetup
                key={campaign?.id || "new"}
                data={data}
                schoolId={school.id}
                initial={campaign}
                onSaved={(id) => {
                  setCampaignId(id);
                  setSetup(false);
                  refreshWorkspace();
                }}
              />
            )}

            {campaign ? (
              <>
                <div
                  className="enrollment-kpi-bar"
                  aria-label="Resumen de la campaña"
                >
                  <div className="enrollment-kpi-item">
                    <span className="enrollment-kpi-icon is-confirmed">
                      <CheckCircle2 size={18} aria-hidden="true" />
                    </span>
                    <div>
                      <b>{counts.confirmed}</b>
                      <span>Confirmadas</span>
                    </div>
                  </div>
                  <div className="enrollment-kpi-item">
                    <span className="enrollment-kpi-icon is-pending">
                      <Clock size={18} aria-hidden="true" />
                    </span>
                    <div>
                      <b>{counts.draft}</b>
                      <span>Pendientes</span>
                    </div>
                  </div>
                  <div className="enrollment-kpi-item">
                    <span className="enrollment-kpi-icon is-payment">
                      <Wallet size={18} aria-hidden="true" />
                    </span>
                    <div>
                      <b>{counts.paymentPending}</b>
                      <span>Por pagar</span>
                    </div>
                  </div>
                  <div className="enrollment-kpi-meta">
                    <span>
                      {campaign.payment_required
                        ? `${campaign.concept} · ${money(Number(campaign.amount))}${campaign.simulation ? " · Simulación" : ""}`
                        : "Sin cobro adicional para confirmar"}
                    </span>
                  </div>
                </div>

                <InstitutionalStudentSearch
                  key={`${school.id}:${campaign.id}`}
                  schoolId={school.id}
                  campaignId={campaign.id}
                  campaignOpen={campaign.status === "open"}
                  gateway={gateway}
                  demo={!liveMode}
                  busy={busy}
                  onCreateNew={(prefill) => openNewStudent(prefill)}
                  onReenrollInPerson={handleSearchReenroll}
                  onGenerateQr={handleSearchGenerateQr}
                  onOpenApplication={handleSearchOpenApplication}
                />

                <section
                  className="enrollment-requests-section"
                  aria-label="Solicitudes de la campaña"
                >
                  <div className="enrollment-section-head">
                    <div>
                      <span className="registration-kicker">
                        CAMPAÑA ACTUAL
                      </span>
                      <h2>Solicitudes de esta campaña</h2>
                    </div>
                    <Button
                      variant="ghost"
                      icon={RefreshCw}
                      disabled={busy}
                      onClick={refreshWorkspace}
                    >
                      Actualizar lista
                    </Button>
                  </div>

                  <div className="registration-toolbar">
                    {data.campaigns.length > 1 && (
                      <Field label="Campaña" name="registrationCampaign">
                        <select
                          value={campaign.id}
                          onChange={(e) => {
                            setCampaignId(e.target.value);
                            setRoomId("");
                          }}
                        >
                          {data.campaigns.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.title}
                            </option>
                          ))}
                        </select>
                      </Field>
                    )}

                    <Field label="Aula o paralelo" name="registrationRoom">
                      <select
                        value={roomId}
                        onChange={(e) => setRoomId(e.target.value)}
                      >
                        <option value="">Todas las aulas</option>
                        {rooms.map((r) => (
                          <option key={r.id} value={r.id}>
                            {r.name} · {r.occupied}/{r.capacity}
                          </option>
                        ))}
                      </select>
                    </Field>

                    <Field
                      label="Filtrar solicitudes"
                      name="registrationSearch"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder="Nombre, RUDE o CI en esta lista"
                    />

                    <Field label="Estado" name="registrationStatus">
                      <select
                        value={filter}
                        onChange={(e) => setFilter(e.target.value)}
                      >
                        <option value="all">Todos</option>
                        {Object.entries(registrationLabels).map(([k, v]) => (
                          <option key={k} value={k}>
                            {v}
                          </option>
                        ))}
                      </select>
                    </Field>
                  </div>

                  {applications.length > 0 ? (
                    <>
                      <div className="registration-list-wrap enrollment-desktop-table">
                        <table className="registration-list">
                          <thead>
                            <tr>
                              <th>Estudiante</th>
                              <th>Curso y turno</th>
                              <th>Estado</th>
                              <th>Acciones</th>
                            </tr>
                          </thead>
                          <tbody>
                            {applications.map((a) => {
                              const contactEmail =
                                a.expectedEmail ||
                                a.seed.motherEmail ||
                                a.seed.fatherEmail ||
                                a.seed.contactEmail;
                              const schedule = roomScheduleById[a.classroomId];
                              return (
                                <tr key={a.id}>
                                  <td>
                                    <strong>
                                      {a.seed.firstName} {a.seed.lastName}
                                    </strong>
                                    <small>
                                      {a.seed.rude
                                        ? `RUDE ${a.seed.rude}`
                                        : "RUDE pendiente"}
                                      {contactEmail ? ` · ${contactEmail}` : ""}
                                    </small>
                                  </td>
                                  <td>
                                    <span>{a.classroomName}</span>
                                    <small>
                                      {schedule ? `${schedule} · ` : ""}Gestión{" "}
                                      {a.year}
                                    </small>
                                  </td>
                                  <td>
                                    <div className="enrollment-status-stack">
                                      <span
                                        className={`registration-status state-${a.status}`}
                                      >
                                        {registrationLabels[a.status]}
                                      </span>
                                      <small>
                                        {a.newStudent
                                          ? "Nueva inscripción"
                                          : "Reinscripción"}
                                      </small>
                                    </div>
                                  </td>
                                  <td>
                                    <div className="registration-row-actions">
                                      <Button
                                        variant={
                                          a.status === "confirmed"
                                            ? "secondary"
                                            : "primary"
                                        }
                                        disabled={
                                          busy || a.status === "cancelled"
                                        }
                                        onClick={() =>
                                          void run(() => readEditor(a.id))
                                        }
                                      >
                                        {a.status === "draft"
                                          ? "Continuar ficha"
                                          : a.status === "payment_pending"
                                            ? "Ver pago"
                                            : "Ver constancia"}
                                      </Button>
                                      {a.status === "draft" && (
                                        <Button
                                          variant="secondary"
                                          icon={QrCode}
                                          disabled={busy}
                                          onClick={() => setInvite(a)}
                                        >
                                          Generar QR
                                        </Button>
                                      )}
                                      {["draft", "payment_pending"].includes(
                                        a.status,
                                      ) && (
                                        <button
                                          type="button"
                                          className="text-button registration-cancel"
                                          disabled={busy}
                                          onClick={() => setCancelling(a)}
                                        >
                                          Cancelar
                                        </button>
                                      )}
                                    </div>
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>

                      <div
                        className="enrollment-mobile-cards"
                        aria-label="Lista de solicitudes en tarjetas"
                      >
                        {applications.map((a) => {
                          const contactEmail =
                            a.expectedEmail ||
                            a.seed.motherEmail ||
                            a.seed.fatherEmail ||
                            a.seed.contactEmail;
                          const schedule = roomScheduleById[a.classroomId];
                          return (
                            <article
                              key={a.id}
                              className="enrollment-student-card"
                            >
                              <div className="enrollment-card-top">
                                <div className="enrollment-card-identity">
                                  <h3>
                                    {a.seed.firstName} {a.seed.lastName}
                                  </h3>
                                  <p>
                                    {a.classroomName}
                                    {schedule ? ` · ${schedule}` : ""}
                                  </p>
                                </div>
                                <span
                                  className={`registration-status state-${a.status}`}
                                >
                                  {registrationLabels[a.status]}
                                </span>
                              </div>

                              <div className="enrollment-card-meta">
                                <span>
                                  {a.seed.rude
                                    ? `RUDE ${a.seed.rude}`
                                    : "RUDE pendiente"}
                                </span>
                                <span>
                                  {a.newStudent
                                    ? "Nueva inscripción"
                                    : "Reinscripción"}
                                </span>
                                {contactEmail && (
                                  <span className="enrollment-card-email">
                                    {contactEmail}
                                  </span>
                                )}
                              </div>

                              <div className="enrollment-card-actions">
                                <Button
                                  variant={
                                    a.status === "confirmed"
                                      ? "secondary"
                                      : "primary"
                                  }
                                  disabled={busy || a.status === "cancelled"}
                                  onClick={() =>
                                    void run(() => readEditor(a.id))
                                  }
                                >
                                  {a.status === "draft"
                                    ? "Continuar ficha"
                                    : a.status === "payment_pending"
                                      ? "Ver pago"
                                      : "Ver constancia"}
                                </Button>
                                {a.status === "draft" && (
                                  <Button
                                    variant="secondary"
                                    icon={QrCode}
                                    disabled={busy}
                                    onClick={() => setInvite(a)}
                                  >
                                    Generar QR
                                  </Button>
                                )}
                                {["draft", "payment_pending"].includes(
                                  a.status,
                                ) && (
                                  <Button
                                    variant="ghost"
                                    className="enrollment-card-cancel"
                                    disabled={busy}
                                    onClick={() => setCancelling(a)}
                                  >
                                    Cancelar
                                  </Button>
                                )}
                              </div>
                            </article>
                          );
                        })}
                      </div>
                    </>
                  ) : (
                    <div className="registration-empty">
                      <Users size={30} aria-hidden="true" />
                      <h3>
                        {campaignApplications.length
                          ? "Sin solicitudes con estos filtros"
                          : "Prepara las primeras fichas"}
                      </h3>
                      <p>
                        {campaignApplications.length
                          ? "Ajusta el aula, el estado o el texto del filtro para ver otras solicitudes de esta campaña."
                          : "Busca un estudiante arriba, importa una lista oficial desde «Más operaciones» o inscribe un estudiante nuevo."}
                      </p>
                    </div>
                  )}

                  {applications.some((a) => a.status === "draft") && (
                    <div className="registration-bulk" ref={bulkRef}>
                      <label className="check-field">
                        <input
                          type="checkbox"
                          checked={bulkVerified}
                          onChange={(e) => setBulkVerified(e.target.checked)}
                        />
                        Verifiqué los contactos de las familias de esta lista.
                        Cada ficha se entregará individualmente.
                      </label>
                      <Button
                        variant="secondary"
                        icon={Download}
                        disabled={busy || !bulkVerified}
                        onClick={() => void bulk()}
                      >
                        Descargar fichas QR de esta lista
                      </Button>
                    </div>
                  )}

                  {data.canManage && data.teachers.length > 0 && (
                    <details className="registration-delegates">
                      <summary>
                        Personal habilitado para inscribir y cobrar
                      </summary>
                      <p>
                        Estos permisos corresponden únicamente a esta campaña.
                      </p>
                      {data.teachers.map((t) => {
                        const grant = data.delegates.find(
                          (d) =>
                            d.campaign_id === campaign.id && d.user_id === t.id,
                        );
                        return (
                          <div key={t.id}>
                            <strong>{t.name}</strong>
                            <label>
                              <input
                                type="checkbox"
                                checked={!!grant?.can_register}
                                disabled={busy || !liveMode}
                                onChange={(e) =>
                                  void run(async () => {
                                    await rpc("set_registration_delegate", {
                                      p_campaign: campaign.id,
                                      p_user: t.id,
                                      p_register: e.target.checked,
                                      p_collect: !!grant?.can_collect,
                                    });
                                    ws.refresh();
                                  })
                                }
                              />{" "}
                              Inscribir
                            </label>
                            <label>
                              <input
                                type="checkbox"
                                checked={!!grant?.can_collect}
                                disabled={
                                  busy || !grant?.can_register || !liveMode
                                }
                                onChange={(e) =>
                                  void run(async () => {
                                    await rpc("set_registration_delegate", {
                                      p_campaign: campaign.id,
                                      p_user: t.id,
                                      p_register: true,
                                      p_collect: e.target.checked,
                                    });
                                    ws.refresh();
                                  })
                                }
                              />{" "}
                              Recibir efectivo
                            </label>
                          </div>
                        );
                      })}
                    </details>
                  )}
                </section>
              </>
            ) : (
              !data.canManage && (
                <p>
                  Dirección debe preparar una campaña y habilitar tu acceso.
                </p>
              )
            )}

            {creating && campaign && (
              <NewRegistration
                campaign={campaign}
                rooms={rooms}
                initialRoom={roomId}
                prefill={createPrefill}
                onClose={() => {
                  setCreating(false);
                  setCreatePrefill(undefined);
                }}
                onCreated={(app) => {
                  setCreating(false);
                  setCreatePrefill(undefined);
                  setEditor(app);
                  refreshWorkspace();
                }}
              />
            )}

            {importing && campaign && (
              <RosterImport
                schoolId={school.id}
                campaign={campaign}
                rooms={rooms}
                initialRoom={roomId}
                onClose={() => setImporting(false)}
                onImported={(count) => {
                  setImporting(false);
                  refreshWorkspace();
                  setNotice(
                    `${count} fichas importadas. Ahora puedes generar sus QR o completarlas presencialmente.`,
                  );
                }}
              />
            )}
          </>
        )
      )}

      {cancelling && (
        <ConfirmDialog
          title="Cancelar solicitud de inscripción"
          description={`Se liberará el cupo de ${cancelling.seed.firstName} ${cancelling.seed.lastName} y se conservará el historial.`}
          confirmLabel="Cancelar solicitud"
          busy={busy}
          onClose={() => setCancelling(undefined)}
          onConfirm={() => {
            const target = cancelling;
            setCancelling(undefined);
            void run(async () => {
              if (!liveMode) {
                setDemoWorkspace((prev) =>
                  prev
                    ? {
                        ...prev,
                        applications: prev.applications.map((item) =>
                          item.id === target.id
                            ? { ...item, status: "cancelled" }
                            : item,
                        ),
                      }
                    : prev,
                );
                setNotice(
                  `Solicitud de ${target.seed.firstName} ${target.seed.lastName} cancelada en el entorno de pruebas.`,
                );
                return;
              }
              await rpc("cancel_registration", { p_id: target.id });
              ws.refresh();
            });
          }}
        />
      )}

      {invite && (
        <RegistrationInvite
          application={invite}
          school={school}
          onClose={() => {
            setInvite(undefined);
            refreshWorkspace();
          }}
        />
      )}
    </section>
  );
}

function CampaignSetup({
  data,
  schoolId,
  initial,
  onSaved,
}: {
  data: RegistrationWorkspace;
  schoolId: string;
  initial?: RegistrationCampaign;
  onSaved: (id: string) => void;
}) {
  const [year, setYear] = useState(initial?.year || new Date().getFullYear());
  const [required, setRequired] = useState(!!initial?.payment_required);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const existing = data.campaigns.find((c) => c.year === year);
  const rooms = data.rooms.filter((r) => r.year === year);

  return (
    <form
      className="panel registration-setup"
      onSubmit={(e) => {
        e.preventDefault();
        if (!liveMode) {
          onSaved(existing?.id || initial?.id || "");
          return;
        }
        const form = new FormData(e.currentTarget);
        setBusy(true);
        setError("");
        const selected = rooms
          .filter((r) => form.get("room:" + r.id) === "on")
          .map((r) => ({
            classroomId: r.id,
            groupKey: String(form.get("group:" + r.id) || "").trim(),
          }));
        void rpc<string>("save_registration_campaign", {
          p_school_id: schoolId,
          p_config: {
            year,
            title: String(form.get("title")),
            paymentRequired: required,
            amount: required ? Number(form.get("amount")) : 0,
            concept: String(form.get("concept") || ""),
            simulation: form.get("simulation") === "on",
            status: form.get("campaignStatus") || "open",
          },
          p_rooms: selected,
          p_revision: existing?.revision || 0,
        })
          .then(onSaved)
          .catch((e) => setError(e.message))
          .finally(() => setBusy(false));
      }}
    >
      <h2>Configurar campaña de inscripciones</h2>
      <p>
        Define aulas y grupos compatibles. Los alumnos nuevos se reparten entre
        paralelos del mismo grupo y turno según disponibilidad.
      </p>
      {error && (
        <p className="message error" role="alert">
          {error}
        </p>
      )}
      <div className="form-grid">
        <Field label="Gestión" name="year">
          <select
            value={year}
            onChange={(e) => {
              setYear(Number(e.target.value));
              setRequired(
                !!data.campaigns.find(
                  (c) => c.year === Number(e.target.value),
                )?.payment_required,
              );
            }}
          >
            {[
              new Date().getFullYear(),
              new Date().getFullYear() + 1,
            ].map((y) => (
              <option key={y}>{y}</option>
            ))}
          </select>
        </Field>
        <Field
          key={"title" + year}
          label="Nombre de la campaña"
          name="title"
          required
          defaultValue={existing?.title || `Inscripciones ${year}`}
        />
        <Field label="Estado de campaña" name="campaignStatus">
          <select
            key={"status" + year}
            name="campaignStatus"
            defaultValue={existing?.status || "open"}
          >
            <option value="open">Abierta</option>
            <option value="closed">Cerrada</option>
          </select>
        </Field>
      </div>
      <div className="registration-room-setup" key={year}>
        {rooms.map((r) => {
          const pool = data.pools.find(
            (p) => p.campaignId === existing?.id && p.classroomId === r.id,
          );
          return (
            <div key={r.id}>
              <label>
                <input
                  name={"room:" + r.id}
                  type="checkbox"
                  defaultChecked={existing ? !!pool : true}
                />
                <span>
                  <b>{r.name}</b>
                  <small>
                    {r.schedule} · {r.occupied}/{r.capacity} cupos
                  </small>
                </span>
              </label>
              <Field
                label="Grupo de reparto"
                name={"group:" + r.id}
                required
                defaultValue={
                  pool?.groupKey ||
                  (r.grade && r.grade !== "initial" && r.grade) ||
                  r.name
                }
                readOnly={!!r.grade && r.grade !== "initial"}
              />
            </div>
          );
        })}
      </div>
      {!rooms.length && (
        <p className="message warn">
          Prepara primero las aulas de esta gestión desde Aulas o Promoción
          anual.
        </p>
      )}
      <label className="check-field">
        <input
          type="checkbox"
          checked={required}
          onChange={(e) => setRequired(e.target.checked)}
        />
        Requerir un pago permitido para confirmar esta modalidad de inscripción
      </label>
      {required && (
        <>
          <div className="form-grid" key={"payment-" + year}>
            <Field
              label="Concepto del pago"
              name="concept"
              required
              defaultValue={existing?.concept || ""}
              placeholder="Servicio o cuota correspondiente"
            />
            <Field
              label="Importe en Bs"
              name="amount"
              type="number"
              required
              min="0.01"
              max="50000"
              step="0.01"
              defaultValue={existing?.amount || ""}
            />
          </div>
          <p className="registration-help">
            La educación regular mantiene sus reglas de inscripción y pensiones.
            No se habilitan cobros adicionales obligatorios para esos grados.
          </p>
        </>
      )}
      {!required && (
        <input type="hidden" name="concept" value={existing?.concept || ""} />
      )}
      {data.testing && (
        <label className="check-field">
          <input
            key={"simulation-" + year}
            type="checkbox"
            name="simulation"
            defaultChecked={existing?.simulation ?? true}
          />
          Usar simulación de pagos QR, sin contactar al banco
        </label>
      )}
      <p className="registration-help">
        Cuando existan solicitudes se conservarán sus condiciones de pago. Para
        agrupar inicial, utiliza la misma etiqueta solo en paralelos del mismo
        grupo pedagógico.
      </p>
      <Button type="submit" disabled={busy || !rooms.length}>
        {busy ? "Guardando…" : "Guardar campaña"}
      </Button>
    </form>
  );
}

function NewRegistration({
  campaign,
  rooms,
  initialRoom,
  prefill,
  onClose,
  onCreated,
}: {
  campaign: RegistrationCampaign;
  rooms: RegistrationRoom[];
  initialRoom: string;
  prefill?: Partial<RegistrationSeed>;
  onClose: () => void;
  onCreated: (app: RegistrationApplication) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [requestId] = useState(() => crypto.randomUUID());

  return (
    <Modal
      title="Inscribir estudiante"
      subtitle="MiCole asignará un paralelo compatible con cupo. Puedes completar la ficha ahora o generar su QR después."
      onClose={onClose}
      busy={busy}
      error={error}
      submitLabel="Crear ficha y continuar"
      onSubmit={(e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        const seed = blankRegistrationSeed();
        for (const [key] of seedFields)
          seed[key] = String(data.get(key) || "").trim();
        const selectedRoomId = String(data.get("room"));
        if (!liveMode) {
          const room =
            rooms.find((r) => r.id === selectedRoomId) || rooms[0];
          onCreated({
            id: requestId,
            campaignId: campaign.id,
            classroomId: room?.id || selectedRoomId,
            classroomName: room?.name || "Aula asignada",
            year: campaign.year,
            status: "draft",
            seed,
            expectedEmail:
              seed.motherEmail || seed.fatherEmail || seed.contactEmail || "",
            recipient: seed.motherEmail ? "mother" : "father",
            familyPolicy: "both",
            childCiRequired: false,
            revision: 1,
            reservationUntil: "2027-01-03T22:00:00Z",
            newStudent: true,
            paymentRequired: campaign.payment_required,
            amount: Number(campaign.amount || 0),
            concept: campaign.concept,
            simulation: campaign.simulation,
            testing: true,
          });
          return;
        }
        setBusy(true);
        setError("");
        void rpc<RegistrationApplication>("create_registration_application", {
          p_id: requestId,
          p_campaign: campaign.id,
          p_room: selectedRoomId,
          p_seed: seed,
          p_random: true,
          p_student: null,
        })
          .then(onCreated)
          .catch((e) => setError(e.message))
          .finally(() => setBusy(false));
      }}
    >
      <Field label="Curso de referencia" name="room" required>
        <select
          name="room"
          required
          defaultValue={initialRoom || rooms[0]?.id || ""}
        >
          {rooms.map((r) => (
            <option key={r.id} value={r.id}>
              {r.name} · {r.schedule} · {r.occupied}/{r.capacity}
            </option>
          ))}
        </select>
      </Field>
      <div className="form-grid">
        {seedFields.map(([key, label]) => (
          <Field
            key={key}
            label={label}
            name={key}
            required={key === "firstName"}
            defaultValue={prefill?.[key] || ""}
            type={
              key === "birthDate"
                ? "date"
                : key.endsWith("Email") || key === "contactEmail"
                  ? "email"
                  : key.endsWith("Phone")
                    ? "tel"
                    : "text"
            }
          />
        ))}
      </div>
    </Modal>
  );
}

function RosterImport({
  schoolId,
  campaign,
  rooms,
  initialRoom,
  onClose,
  onImported,
}: {
  schoolId: string;
  campaign: RegistrationCampaign;
  rooms: RegistrationRoom[];
  initialRoom: string;
  onClose: () => void;
  onImported: (count: number) => void;
}) {
  const [room, setRoom] = useState(initialRoom || rooms[0]?.id || "");
  const [file, setFile] = useState<File>();
  const [rows, setRows] = useState<RosterRow[]>([]);
  const [review, setReview] = useState<RosterReview[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [consent, setConsent] = useState(false);
  const [checked, setChecked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [warnings, setWarnings] = useState<string[]>([]);

  const patch = (i: number, key: string, value: string) => {
    setRows((old) =>
      old.map((r, n) => (n === i ? { ...r, [key]: value } : r)),
    );
    setReview([]);
    setChecked(false);
  };

  async function read(ai: boolean) {
    if (!file) return;
    setBusy(true);
    setError("");
    setReview([]);
    setChecked(false);
    try {
      const result = ai
        ? await analyzeRegistrationRoster(schoolId, campaign.year, file, consent)
        : { rows: await readRegistrationRoster(file), warnings: [] };
      setRows(result.rows);
      setSelected(result.rows.map((r) => r.id));
      setWarnings(result.warnings);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function inspect() {
    setBusy(true);
    setError("");
    try {
      const result = await rpc<RosterReview[]>("preview_registration_roster", {
        p_campaign: campaign.id,
        p_rows: rows.filter((r) => selected.includes(r.id)),
      });
      setReview(result);
      setChecked(false);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      title="Importar Excel o PDF"
      subtitle="Selecciona el paralelo de la lista. Basta con el nombre; los demás datos pueden completarse después."
      onClose={onClose}
      busy={busy}
      error={error}
      submitLabel="Importar fichas revisadas"
      onSubmit={(e) => {
        e.preventDefault();
        if (!checked || !review.length || review.some((r) => r.blocked)) {
          setError(
            "Revisa duplicados, excluye las filas observadas y confirma la revisión.",
          );
          return;
        }
        setBusy(true);
        void rpc<RegistrationApplication[]>("import_registration_roster", {
          p_campaign: campaign.id,
          p_room: room,
          p_rows: review.map((r) => r.row),
        })
          .then((result) => onImported(result.length))
          .catch((e) => setError(e.message))
          .finally(() => setBusy(false));
      }}
    >
      <Field label="Paralelo de esta lista" name="importRoom">
        <select
          value={room}
          onChange={(e) => {
            setRoom(e.target.value);
            setChecked(false);
          }}
        >
          {rooms.map((r) => (
            <option key={r.id} value={r.id}>
              {r.name} · {r.schedule}
            </option>
          ))}
        </select>
      </Field>
      <p className="registration-help">
        Puedes importar solo nombres, nombres con RUDE, o una lista más
        completa. Apellidos, RUDE, carnet y correo son opcionales en esta carga.
        Las fichas quedan por completar. Para compartir el QR se verificará el
        contacto del responsable.
      </p>
      <Field label="Archivo de alumnos" name="rosterFile">
        <input
          name="rosterFile"
          type="file"
          accept=".xlsx,.csv,.pdf,.jpg,.jpeg,.png,.webp"
          onChange={(e) => {
            setFile(e.target.files?.[0]);
            setRows([]);
            setReview([]);
          }}
        />
      </Field>
      <label className="check-field">
        <input
          type="checkbox"
          checked={consent}
          onChange={(e) => setConsent(e.target.checked)}
        />
        Estoy autorizado a procesar estos datos de alumnos y responsables para
        su inscripción. La lectura con IA enviará el contenido al servicio de
        análisis configurado.
      </label>
      <div className="registration-actions">
        <Button
          icon={FileUp}
          disabled={busy || !file || !consent}
          onClick={() => void read(true)}
        >
          Leer lista con IA
        </Button>
        <Button
          variant="secondary"
          disabled={
            busy || !file || !consent || !/\.(xlsx|csv)$/i.test(file.name)
          }
          onClick={() => void read(false)}
        >
          Leer Excel o CSV directamente
        </Button>
        <Button
          variant="ghost"
          onClick={() =>
            downloadRegistrationBlob(
              "\uFEFF" +
                seedFields.map(([, label]) => label).join(",") +
                "\n",
              "plantilla-alumnos.csv",
              "text/csv;charset=utf-8",
            )
          }
        >
          Descargar plantilla CSV
        </Button>
      </div>
      {warnings.map((w, i) => (
        <p key={i} className="message warn">
          {w}
        </p>
      ))}
      {rows.length > 0 && (
        <>
          <p>
            {rows.length} filas leídas. Corrige los campos y excluye filas antes
            de revisar duplicados.
          </p>
          <div className="registration-import-grid">
            <table>
              <thead>
                <tr>
                  <th>Importar</th>
                  {seedFields.map(([key, label]) => (
                    <th key={key}>{label}</th>
                  ))}
                  <th>Origen</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row, i) => (
                  <tr key={row.id}>
                    <td>
                      <input
                        aria-label={`Importar fila ${i + 1}`}
                        type="checkbox"
                        checked={selected.includes(row.id)}
                        onChange={(e) => {
                          setSelected((s) =>
                            e.target.checked
                              ? [...s, row.id]
                              : s.filter((id) => id !== row.id),
                          );
                          setReview([]);
                          setChecked(false);
                        }}
                      />
                    </td>
                    {seedFields.map(([key, label]) => (
                      <td key={key}>
                        <input
                          aria-label={`${label}, fila ${i + 1}`}
                          value={row[key] || ""}
                          onChange={(e) => patch(i, key, e.target.value)}
                        />
                      </td>
                    ))}
                    <td>{row.source || `Fila ${i + 1}`}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Button
            variant="secondary"
            disabled={busy || !selected.length}
            onClick={() => void inspect()}
          >
            Revisar duplicados y coincidencias
          </Button>
        </>
      )}
      {review.length > 0 && (
        <div className="registration-import-review">
          {review.map((r) => (
            <p
              key={r.row.id}
              className={r.blocked ? "message error" : "message info"}
            >
              <b>
                {r.row.firstName} {r.row.lastName}:
              </b>{" "}
              {r.warning || "Nueva ficha, lista para importar."}
            </p>
          ))}
          <label className="check-field">
            <input
              type="checkbox"
              checked={checked}
              disabled={review.some((r) => r.blocked)}
              onChange={(e) => setChecked(e.target.checked)}
            />
            Revisé la lista, el paralelo y las coincidencias. Confirmo la
            importación de {review.length} fichas.
          </label>
        </div>
      )}
    </Modal>
  );
}

function RegistrationInvite({
  application,
  school,
  onClose,
}: {
  application: RegistrationApplication;
  school: NonNullable<PageProps["school"]>;
  onClose: () => void;
}) {
  const [rel, setRel] = useState<"mother" | "father" | "">(
    application.seed.motherEmail
      ? "mother"
      : application.seed.fatherEmail
        ? "father"
        : "",
  );
  const [email, setEmail] = useState(
    application.expectedEmail ||
      application.seed.motherEmail ||
      application.seed.fatherEmail ||
      application.seed.contactEmail ||
      "",
  );
  const [verified, setVerified] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<{
    token: string;
    application: RegistrationApplication;
  }>();
  const [qr, setQr] = useState("");
  const url = result ? registrationUrl(result.token) : "";

  const download = async () => {
    if (!result) return;
    setBusy(true);
    try {
      const { registrationInvitationsPdf } = await import(
        "../lib/institutionPdf"
      );
      downloadRegistrationBlob(
        (await registrationInvitationsPdf(school, [
          {
            studentName:
              application.seed.firstName + " " + application.seed.lastName,
            classroomName: application.classroomName,
            year: application.year,
            url,
            expiresAt: result.application.expiresAt!,
          },
        ])) as BlobPart,
        `qr-inscripcion-${application.id.slice(0, 8)}.pdf`,
        "application/pdf",
      );
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      title="QR individual de inscripción"
      subtitle={`${application.seed.firstName} ${application.seed.lastName} · ${application.classroomName}`}
      submitLabel={result ? "Cerrar" : "Generar QR personal"}
      onClose={onClose}
      busy={busy}
      error={error}
      onSubmit={(e) => {
        e.preventDefault();
        if (result) {
          onClose();
          return;
        }
        if (!verified) {
          setError("Verifica primero el contacto de este responsable.");
          return;
        }
        setBusy(true);
        setError("");
        if (!liveMode) {
          const demoToken = "a".repeat(64);
          const demoResult = {
            token: demoToken,
            application: {
              ...application,
              expiresAt: application.expiresAt || "2027-01-05T23:59:00Z",
              reservationUntil:
                application.reservationUntil || "2027-01-03T22:00:00Z",
            },
          };
          void QRCode.toDataURL(registrationUrl(demoToken), {
            width: 500,
            margin: 4,
            errorCorrectionLevel: "M",
          })
            .then((img) => {
              setResult(demoResult);
              setQr(img);
            })
            .catch((err) => setError((err as Error).message))
            .finally(() => setBusy(false));
          return;
        }
        void rpc<{ token: string; application: RegistrationApplication }>(
          "registration_invite",
          { p_id: application.id, p_email: email, p_recipient: rel, p_verified: true },
        )
          .then(async (r) => {
            setResult(r);
            setQr(
              await QRCode.toDataURL(registrationUrl(r.token), {
                width: 500,
                margin: 4,
                errorCorrectionLevel: "M",
              }),
            );
          })
          .catch((e) => setError(e.message))
          .finally(() => setBusy(false));
      }}
    >
      {result ? (
        <>
          <div
            className="registration-qr-card"
            style={{ borderTopColor: school.appearance?.primary || school.color }}
          >
            {school.logoUrl && (
              <img
                className="registration-qr-logo"
                src={school.logoUrl}
                alt={school.name}
              />
            )}
            <h3>{school.name}</h3>
            <p>Inscripción {application.year}</p>
            <h2>
              {application.seed.firstName} {application.seed.lastName}
            </h2>
            <p>
              {application.classroomName} · {school.siteName || "Sede principal"}
            </p>
            <img
              className="registration-qr-code"
              src={qr}
              alt="QR individual para completar la inscripción"
            />
            <div className="enrollment-qr-dates">
              <span>
                <strong>Vencimiento del enlace:</strong>{" "}
                {new Date(result.application.expiresAt!).toLocaleDateString(
                  "es-BO",
                )}
              </span>
              {result.application.reservationUntil && (
                <span>
                  <strong>Vigencia de reserva de cupo:</strong>{" "}
                  {new Date(
                    result.application.reservationUntil,
                  ).toLocaleDateString("es-BO")}
                </span>
              )}
            </div>
          </div>
          <input
            className="copy-link"
            value={url}
            readOnly
            aria-label="Enlace individual de inscripción"
          />
          <div className="registration-actions">
            <Button
              variant="secondary"
              icon={Copy}
              onClick={() => {
                void navigator.clipboard
                  .writeText(url)
                  .catch(() => setError("Selecciona y copia el enlace."));
              }}
            >
              Copiar enlace
            </Button>
            <Button
              variant="secondary"
              icon={Download}
              disabled={busy}
              onClick={() => void download()}
            >
              Descargar ficha QR PDF
            </Button>
          </div>
        </>
      ) : (
        <>
          <Field label="Responsable autorizado" name="recipient">
            <select
              required
              value={rel}
              onChange={(e) => {
                const next = e.target.value as typeof rel;
                setRel(next);
                setEmail(
                  application.seed[next + "Email"] ||
                    application.seed.contactEmail ||
                    "",
                );
                setVerified(false);
              }}
            >
              <option value="" disabled>
                Selecciona el responsable
              </option>
              <option value="mother">Madre</option>
              <option value="father">Padre</option>
            </select>
          </Field>
          <Field
            label="Correo autorizado"
            name="inviteEmail"
            type="email"
            required
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
              setVerified(false);
            }}
          />
          <label className="check-field">
            <input
              type="checkbox"
              checked={verified}
              onChange={(e) => setVerified(e.target.checked)}
            />
            Comprobé que este contacto corresponde al responsable del alumno.
          </label>
          <p className="registration-help">
            La familia verificará ese correo para abrir su ficha. El nuevo
            enlace vence en siete días y reemplaza el anterior. Si falta
            verificar al responsable, atiéndelo presencialmente antes de
            compartir.
          </p>
        </>
      )}
    </Modal>
  );
}
