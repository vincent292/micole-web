import type { AdmissionTemplate } from "./admission";
import type { RegistrationWorkspace } from "./registration";
import type { CareProfile } from "./types";

export type Id = string;
export type Instant = string;
export type DateOnly = string;
export type Channel = "presencial" | "qr";
export type Recipient = "mother" | "father";
export type Status = "draft" | "payment_pending" | "confirmed" | "cancelled";

export type ErrorCode =
  | "FORBIDDEN"
  | "VALIDATION"
  | "CAMPAIGN_CLOSED"
  | "IDENTITY_REVIEW"
  | "PROMOTION_REQUIRED"
  | "NO_CAPACITY"
  | "RESERVATION_EXPIRED"
  | "STALE_REVISION"
  | "PROFILE_CHANGED"
  | "IDEMPOTENCY_CONFLICT"
  | "EMAIL_REQUIRED"
  | "IN_PERSON_APPROVAL_REQUIRED"
  | "LINK_UNAVAILABLE"
  | "INVALID_STATE"
  | "PAYMENT_PENDING"
  | "INVITATION_CHANGED"
  | "NETWORK_ERROR";

export type DomainError = {
  code: ErrorCode;
  fieldErrors?: Record<string, string>;
};

export type Result<T> =
  | { ok: true; data: T }
  | { ok: false; error: DomainError };

export type Loadable<T> =
  | { state: "idle" | "loading" }
  | { state: "ready"; data: T }
  | { state: "error"; error: DomainError };

export type Identity = {
  firstName: string;
  lastName: string;
  birthDate?: DateOnly;
  rude?: string;
  identityNumber?: string;
};

export type Contact = { name?: string; email?: string; phone?: string };

export type AdmissionAnswers = {
  fields?: Record<string, string | null>;
  customAnswers?: Record<string, string | null>;
};

export type Care = Omit<CareProfile, "admissionDetails">;

export type DraftProfile = {
  identity: Identity;
  contacts: Partial<Record<Recipient, Contact>>;
  care: Partial<Care>;
  admission: AdmissionAnswers;
};

export type ProfilePatch = {
  identity?: Partial<Record<keyof Identity, string | null>>;
  contacts?: Partial<
    Record<Recipient, Partial<Record<keyof Contact, string | null>>>
  >;
  care?: { [K in keyof Care]?: Care[K] | null };
  admission?: AdmissionAnswers;
};

export type CampaignScope = { schoolId: Id; campaignId: Id };

export type ApplicationSummary = {
  id: Id;
  campaignId: Id;
  studentId: Id | null;
  status: Status;
  revision: number;
  classroom: { id: Id; name: string };
  reservation: {
    state: "held" | "expired" | "existing_seat" | "not_required";
    until: Instant | null;
  };
  invite: {
    state: "none" | "valid" | "expired" | "unavailable";
    until: Instant | null;
  };
};

export type Candidate = {
  studentId: Id;
  displayName: string;
  classroomName: string;
  classroomId?: Id;
  birthYear?: number;
  rudeMasked?: string;
  ciMasked?: string;
  application?: ApplicationSummary;
};

export type SearchRequest = CampaignScope & {
  query: string;
  by: "name" | "rude" | "ci";
  cursor?: string;
};

export type SearchResponse = {
  kind: "none" | "results" | "needs_review";
  candidates: Candidate[];
  nextCursor?: string;
};

export type PrepareRequest = CampaignScope & {
  requestId: Id;
  channel: Channel;
  recipient?: Recipient;
} & (
  | { kind: "new"; identity: Identity; anchorRoomId: Id }
  | { kind: "existing"; studentId: Id }
);

export type PrepareResponse = {
  kind: "created" | "existing_application";
  application: ApplicationSummary;
};

export type FormDataV2 = {
  profile: DraftProfile;
  requiredFields: string[];
  editableFields: string[];
  recipient: Recipient | null;
  familyPolicy: "both" | Recipient;
  template?: AdmissionTemplate;
  declaration: { version: string; accepted: boolean };
  profileVersion: string;
};

export type StaffContext = {
  application: ApplicationSummary;
  form: FormDataV2 | null;
  permissions: {
    canEdit: boolean;
    canIssueQr: boolean;
    canCorrectOfficial: boolean;
    canApproveNoEmail: boolean;
    canCollect: boolean;
  };
  payment: PaymentSummary;
};

export type PaymentSummary = {
  required: boolean;
  amount: number;
  concept: string;
  checkout?: { kind: "bank_qr"; paymentToken: string } | { kind: "test_qr" };
};

export type FamilyContext =
  | {
      kind: "verify";
      school: { name: string; logoUrl?: string; color?: string };
    }
  | {
      kind: "authorized";
      registration: {
        application: Pick<
          ApplicationSummary,
          "id" | "status" | "revision" | "classroom" | "reservation" | "invite"
        >;
        form: FormDataV2 | null;
        payment: PaymentSummary;
      };
    };

export type RevisionedCommand = {
  applicationId: Id;
  revision: number;
  requestId: Id;
};

export type FormCommand = RevisionedCommand & {
  profileVersion: string;
  patch: ProfilePatch;
  declaration?: { version: string; accepted: boolean };
  intent: "save" | "review_seat" | "submit";
  acceptedRoomId?: Id;
};

export type FormResponse = {
  kind: "saved" | "review_destination" | "payment_pending" | "confirmed";
  application: ApplicationSummary;
  profileVersion: string;
};

export type StaffFormCommand = FormCommand & { recipient?: Recipient };
export type FamilyFormCommand = FormCommand & { token: string };

export type InviteRequest = RevisionedCommand & {
  recipient: Recipient;
  email: string;
  contactChecked: true;
  intent: "issue" | "replace";
};

export type InviteResponse = {
  kind: "issued" | "already_issued";
  application: ApplicationSummary;
  link?: string;
};

export type OfficialCorrection = RevisionedCommand & {
  profileVersion: string;
  reason: string;
  changes: Partial<Identity> & { authorizedEmail?: string };
};

export type ApproveInPersonNoEmail = RevisionedCommand & {
  recipient: Recipient;
  checkedInPerson: true;
  verification: "identity_document_seen" | "institutional_record_verified";
  reasonCode: "family_has_no_email";
};

export interface RegistrationGateway {
  search(request: SearchRequest): Promise<Result<SearchResponse>>;
  prepare(request: PrepareRequest): Promise<Result<PrepareResponse>>;
  staffContext(request: { applicationId: Id }): Promise<Result<StaffContext>>;
  familyContext(request: { token: string }): Promise<Result<FamilyContext>>;
  saveStaff(request: StaffFormCommand): Promise<Result<FormResponse>>;
  saveFamily(request: FamilyFormCommand): Promise<Result<FormResponse>>;
  invite(request: InviteRequest): Promise<Result<InviteResponse>>;
  approveNoEmail(
    request: ApproveInPersonNoEmail,
  ): Promise<Result<StaffContext>>;
  correctOfficial(request: OfficialCorrection): Promise<Result<StaffContext>>;
}

interface SedeBRecord {
  candidate: Candidate;
  fullRude: string;
  fullCi: string;
}

export const SEDE_B_CAMPAIGN_ID = "00000000-0000-4000-8000-0000000000c1";
export const SEDE_B_SCHOOL_ID = "00000000-0000-4000-8000-0000000000b1";

const SEDE_B_RECORDS: SedeBRecord[] = [
  {
    fullRude: "00080730101",
    fullCi: "009841010",
    candidate: {
      studentId: "00000000-0000-4000-8000-000000000001",
      displayName: "Gabriel López Demo",
      classroomName: "5.º Primaria Blanco",
      birthYear: 2016,
      rudeMasked: "••••0101",
      ciMasked: "••••1010",
    },
  },
  {
    fullRude: "00080730102",
    fullCi: "009841020",
    candidate: {
      studentId: "00000000-0000-4000-8000-000000000002",
      displayName: "Gabriel López Demo",
      classroomName: "6.º Primaria Blanco",
      birthYear: 2015,
      rudeMasked: "••••0102",
      ciMasked: "••••1020",
    },
  },
  {
    fullRude: "8073012456",
    fullCi: "9845120",
    candidate: {
      studentId: "00000000-0000-4000-8000-000000000003",
      displayName: "Lucía Flores Demo",
      classroomName: "5.º Primaria A · Mañana",
      birthYear: 2016,
      rudeMasked: "••••2456",
      ciMasked: "••••5120",
    },
  },
  {
    fullRude: "8073088821",
    fullCi: "9866120",
    candidate: {
      studentId: "00000000-0000-4000-8000-000000000004",
      displayName: "Mateo Vargas Demo",
      classroomName: "1.º Primaria B · Mañana",
      birthYear: 2020,
      rudeMasked: "••••8821",
      ciMasked: "••••6120",
      application: {
        id: "00000000-0000-4000-8000-0000000000d2",
        campaignId: SEDE_B_CAMPAIGN_ID,
        studentId: "00000000-0000-4000-8000-000000000004",
        status: "payment_pending",
        revision: 2,
        classroom: {
          id: "00000000-0000-4000-8000-0000000000a2",
          name: "1.º Primaria B · Mañana",
        },
        reservation: {
          state: "held",
          until: "2027-01-03T22:00:00Z",
        },
        invite: {
          state: "valid",
          until: "2027-01-05T23:59:00Z",
        },
      },
    },
  },
  {
    fullRude: "807303310",
    fullCi: "9877401",
    candidate: {
      studentId: "00000000-0000-4000-8000-000000000005",
      displayName: "Camila Soto Demo",
      classroomName: "4.º Primaria A · Mañana",
      birthYear: 2017,
      rudeMasked: "••••3310",
      ciMasked: "••••7401",
      application: {
        id: "00000000-0000-4000-8000-0000000000d4",
        campaignId: SEDE_B_CAMPAIGN_ID,
        studentId: "00000000-0000-4000-8000-000000000005",
        status: "draft",
        revision: 1,
        classroom: {
          id: "00000000-0000-4000-8000-0000000000a4",
          name: "4.º Primaria A · Mañana",
        },
        reservation: {
          state: "existing_seat",
          until: null,
        },
        invite: {
          state: "none",
          until: null,
        },
      },
    },
  },
  {
    fullRude: "8073099821",
    fullCi: "9844091",
    candidate: {
      studentId: "00000000-0000-4000-8000-000000000006",
      displayName: "Sofía Morales Demo",
      classroomName: "3.º Primaria A · Tarde",
      birthYear: 2018,
      rudeMasked: "••••9821",
      ciMasked: "••••4091",
      application: {
        id: "00000000-0000-4000-8000-0000000000d3",
        campaignId: SEDE_B_CAMPAIGN_ID,
        studentId: "00000000-0000-4000-8000-000000000006",
        status: "confirmed",
        revision: 4,
        classroom: {
          id: "00000000-0000-4000-8000-0000000000a3",
          name: "3.º Primaria A · Tarde",
        },
        reservation: {
          state: "existing_seat",
          until: null,
        },
        invite: {
          state: "none",
          until: null,
        },
      },
    },
  },
];

function normalizeText(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

export function normalizeDocumentId(value: string) {
  return value.replace(/[^0-9a-zA-Z-]/g, "").toUpperCase();
}

export function domainErrorMessage(error: DomainError): string {
  switch (error.code) {
    case "NETWORK_ERROR":
      return "No pudimos conectar para consultar el expediente. Intenta nuevamente.";
    case "VALIDATION":
      return (
        Object.values(error.fieldErrors || {})[0] ||
        "Revisa el dato ingresado antes de buscar."
      );
    case "FORBIDDEN":
      return "Tu cuenta no tiene permisos para consultar el expediente de esta sede.";
    case "CAMPAIGN_CLOSED":
      return "La campaña seleccionada está cerrada.";
    case "PROMOTION_REQUIRED":
      return "Este estudiante aún tiene promoción anual pendiente para la gestión.";
    case "NO_CAPACITY":
      return "No quedan cupos disponibles en el paralelo seleccionado.";
    case "EMAIL_REQUIRED":
      return "Ingresa el correo autorizado del responsable para emitir el QR.";
    default:
      return "No pudimos completar la operación. Intenta nuevamente.";
  }
}

export function createSedeBFixtureGateway(options?: {
  delayMs?: number;
  simulateNetworkErrorOn?: string;
}): RegistrationGateway {
  const delayMs = options?.delayMs ?? 180;
  const errorTrigger = options?.simulateNetworkErrorOn ?? "__error_red__";

  const notConnected = async <T,>(): Promise<Result<T>> => ({
    ok: false,
    error: { code: "INVALID_STATE" },
  });

  return {
    async search(request: SearchRequest): Promise<Result<SearchResponse>> {
      const rawQuery = request.query.trim();
      if (!rawQuery) {
        return {
          ok: false,
          error: {
            code: "VALIDATION",
            fieldErrors: {
              query: "Escribe un nombre, RUDE o CI para buscar en el expediente.",
            },
          },
        };
      }

      if (delayMs > 0) {
        await new Promise((resolve) => setTimeout(resolve, delayMs));
      }

      if (rawQuery.toLowerCase() === errorTrigger.toLowerCase()) {
        return { ok: false, error: { code: "NETWORK_ERROR" } };
      }

      const matches: Candidate[] = [];
      if (request.by === "name") {
        const needle = normalizeText(rawQuery);
        for (const item of SEDE_B_RECORDS) {
          if (normalizeText(item.candidate.displayName).includes(needle)) {
            matches.push({
              ...item.candidate,
              application: item.candidate.application
                ? {
                    ...item.candidate.application,
                    campaignId: request.campaignId,
                  }
                : undefined,
            });
          }
        }
      } else if (request.by === "rude") {
        const needle = normalizeDocumentId(rawQuery);
        for (const item of SEDE_B_RECORDS) {
          if (normalizeDocumentId(item.fullRude) === needle) {
            matches.push({
              ...item.candidate,
              application: item.candidate.application
                ? {
                    ...item.candidate.application,
                    campaignId: request.campaignId,
                  }
                : undefined,
            });
          }
        }
      } else {
        const needle = normalizeDocumentId(rawQuery);
        for (const item of SEDE_B_RECORDS) {
          if (normalizeDocumentId(item.fullCi) === needle) {
            matches.push({
              ...item.candidate,
              application: item.candidate.application
                ? {
                    ...item.candidate.application,
                    campaignId: request.campaignId,
                  }
                : undefined,
            });
          }
        }
      }

      if (!matches.length) {
        return { ok: true, data: { kind: "none", candidates: [] } };
      }

      const hasDuplicateNames =
        matches.length > 1 &&
        new Set(matches.map((c) => normalizeText(c.displayName))).size <
          matches.length;

      return {
        ok: true,
        data: {
          kind: hasDuplicateNames ? "needs_review" : "results",
          candidates: matches,
        },
      };
    },
    prepare: notConnected,
    staffContext: notConnected,
    familyContext: notConnected,
    saveStaff: notConnected,
    saveFamily: notConnected,
    invite: notConnected,
    approveNoEmail: notConnected,
    correctOfficial: notConnected,
  };
}

export const sedeBFixtureGateway = createSedeBFixtureGateway();

export function createDemoRegistrationWorkspace(
  schoolId: string,
): RegistrationWorkspace {
  const rooms = [
    {
      id: "00000000-0000-4000-8000-0000000000a1",
      name: "Quinto Primaria A",
      year: 2027,
      level: "Primaria",
      schedule: "Turno Mañana",
      capacity: 30,
      occupied: 24,
      grade: "5P",
      regular: true,
    },
    {
      id: "00000000-0000-4000-8000-0000000000a2",
      name: "Primero Primaria B",
      year: 2027,
      level: "Primaria",
      schedule: "Turno Mañana",
      capacity: 30,
      occupied: 21,
      grade: "1P",
      regular: true,
    },
    {
      id: "00000000-0000-4000-8000-0000000000a3",
      name: "Tercero Primaria A",
      year: 2027,
      level: "Primaria",
      schedule: "Turno Tarde",
      capacity: 28,
      occupied: 25,
      grade: "3P",
      regular: true,
    },
    {
      id: "00000000-0000-4000-8000-0000000000a4",
      name: "Cuarto Primaria A",
      year: 2027,
      level: "Primaria",
      schedule: "Turno Mañana",
      capacity: 30,
      occupied: 22,
      grade: "4P",
      regular: true,
    },
  ];

  return {
    canManage: true,
    testing: true,
    campaigns: [
      {
        id: SEDE_B_CAMPAIGN_ID,
        school_id: schoolId,
        year: 2027,
        title: "Inscripciones 2027",
        status: "open",
        payment_required: true,
        amount: 350,
        concept: "Matrícula Gestión 2027",
        simulation: true,
        revision: 1,
      },
    ],
    rooms,
    pools: rooms.map((r) => ({
      campaignId: SEDE_B_CAMPAIGN_ID,
      classroomId: r.id,
      groupKey: r.grade || r.name,
    })),
    applications: [
      {
        id: "00000000-0000-4000-8000-0000000000d1",
        campaignId: SEDE_B_CAMPAIGN_ID,
        classroomId: rooms[0].id,
        classroomName: "Quinto Primaria A",
        year: 2027,
        status: "draft",
        seed: {
          firstName: "Lucía",
          lastName: "Flores Demo",
          rude: "8073012456",
          identityNumber: "9845120",
          birthDate: "2016-05-14",
          contactEmail: "carla.flores.demo.responsable@correo.test",
          motherName: "Carla Demo Flores",
          motherEmail: "carla.flores.demo.responsable@correo.test",
          motherPhone: "+591 70001234",
          fatherName: "Roberto Flores Demo",
          fatherEmail: "roberto.flores.demo@correo.test",
          fatherPhone: "+591 70001235",
        },
        expectedEmail: "carla.flores.demo.responsable@correo.test",
        recipient: "mother",
        familyPolicy: "both",
        childCiRequired: false,
        revision: 1,
        reservationUntil: "2027-01-03T22:00:00Z",
        expiresAt: "2027-01-05T23:59:00Z",
        newStudent: false,
        studentId: "00000000-0000-4000-8000-000000000003",
        paymentRequired: true,
        amount: 350,
        concept: "Matrícula Gestión 2027",
        simulation: true,
        testing: true,
      },
      {
        id: "00000000-0000-4000-8000-0000000000d2",
        campaignId: SEDE_B_CAMPAIGN_ID,
        classroomId: rooms[1].id,
        classroomName: "Primero Primaria B",
        year: 2027,
        status: "payment_pending",
        seed: {
          firstName: "Mateo",
          lastName: "Vargas Demo",
          rude: "",
          identityNumber: "9866120",
          birthDate: "2020-03-10",
          contactEmail: "jorge.vargas.demo@correo.test",
          motherName: "Elena Demo Vargas",
          motherEmail: "elena.vargas.demo@correo.test",
          motherPhone: "+591 70002211",
          fatherName: "Jorge Vargas Demo",
          fatherEmail: "jorge.vargas.demo@correo.test",
          fatherPhone: "+591 70002212",
        },
        expectedEmail: "jorge.vargas.demo@correo.test",
        recipient: "father",
        familyPolicy: "both",
        childCiRequired: false,
        revision: 2,
        reservationUntil: "2027-01-03T22:00:00Z",
        expiresAt: "2027-01-05T23:59:00Z",
        newStudent: true,
        studentId: "00000000-0000-4000-8000-000000000004",
        paymentRequired: true,
        amount: 350,
        concept: "Matrícula Gestión 2027",
        simulation: true,
        testing: true,
      },
      {
        id: "00000000-0000-4000-8000-0000000000d3",
        campaignId: SEDE_B_CAMPAIGN_ID,
        classroomId: rooms[2].id,
        classroomName: "Tercero Primaria A",
        year: 2027,
        status: "confirmed",
        seed: {
          firstName: "Sofía",
          lastName: "Morales Demo",
          rude: "8073099821",
          identityNumber: "9844091",
          birthDate: "2018-09-22",
          contactEmail: "ana.morales.demo@correo.test",
          motherName: "Ana Morales Demo",
          motherEmail: "ana.morales.demo@correo.test",
          motherPhone: "+591 70003344",
          fatherName: "",
          fatherEmail: "",
          fatherPhone: "",
        },
        expectedEmail: "ana.morales.demo@correo.test",
        recipient: "mother",
        familyPolicy: "mother",
        childCiRequired: false,
        revision: 4,
        reservationUntil: "2027-01-03T22:00:00Z",
        newStudent: false,
        studentId: "00000000-0000-4000-8000-000000000006",
        confirmedAt: "2026-12-28T15:30:00Z",
        paymentRequired: true,
        amount: 350,
        concept: "Matrícula Gestión 2027",
        simulation: true,
        testing: true,
      },
      {
        id: "00000000-0000-4000-8000-0000000000d4",
        campaignId: SEDE_B_CAMPAIGN_ID,
        classroomId: rooms[3].id,
        classroomName: "Cuarto Primaria A",
        year: 2027,
        status: "draft",
        seed: {
          firstName: "Camila",
          lastName: "Soto Demo",
          rude: "807303310",
          identityNumber: "9877401",
          birthDate: "2017-11-04",
          contactEmail: "",
          motherName: "Rosa Soto Demo",
          motherEmail: "",
          motherPhone: "+591 70004455",
          fatherName: "",
          fatherEmail: "",
          fatherPhone: "",
        },
        expectedEmail: "",
        recipient: "mother",
        familyPolicy: "mother",
        childCiRequired: false,
        revision: 1,
        reservationUntil: "2027-01-03T22:00:00Z",
        newStudent: false,
        studentId: "00000000-0000-4000-8000-000000000005",
        paymentRequired: false,
        amount: 0,
        concept: "",
        simulation: true,
        testing: true,
      },
    ],
    teachers: [
      { id: "t-demo-1", name: "Prof. Daniel Paredes Demo" },
      { id: "t-demo-2", name: "Sec. Mariana Quispe Demo" },
    ],
    delegates: [],
    canCollect: [SEDE_B_CAMPAIGN_ID],
  };
}
