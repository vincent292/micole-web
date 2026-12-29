# Contratos propuestos para frontend y backend

Los nombres con V2 son de diseño y se pueden implementar como RPC de Supabase. La interfaz React consume un adaptador TypeScript. Durante el trabajo visual, el adaptador usa los ejemplos ficticios de este documento. Los campos de cada operación son una lista permitida que el servidor valida.

## Tipos del adaptador

```ts
import type { AdmissionTemplate } from "../../src/lib/admission";
import type { CareProfile } from "../../src/lib/types";

type Id = string; // UUID en la API
type Instant = string; // ISO 8601 UTC
type DateOnly = string; // YYYY-MM-DD
type Channel = "presencial" | "qr";
type Recipient = "mother" | "father";
type Status = "draft" | "payment_pending" | "confirmed" | "cancelled";

type ErrorCode =
  | "FORBIDDEN" | "VALIDATION" | "CAMPAIGN_CLOSED" | "IDENTITY_REVIEW"
  | "PROMOTION_REQUIRED" | "NO_CAPACITY" | "RESERVATION_EXPIRED"
  | "STALE_REVISION" | "PROFILE_CHANGED" | "IDEMPOTENCY_CONFLICT"
  | "EMAIL_REQUIRED" | "IN_PERSON_APPROVAL_REQUIRED"
  | "LINK_UNAVAILABLE" | "INVALID_STATE" | "PAYMENT_PENDING"
  | "INVITATION_CHANGED" | "NETWORK_ERROR";

type DomainError = {
  code: ErrorCode;
  fieldErrors?: Record<string, string>;
};
type Result<T> = { ok: true; data: T } | { ok: false; error: DomainError };
type Loadable<T> =
  | { state: "idle" | "loading" }
  | { state: "ready"; data: T }
  | { state: "error"; error: DomainError };

type Identity = {
  firstName: string;
  lastName: string;
  birthDate?: DateOnly;
  rude?: string;
  identityNumber?: string;
};
type Contact = { name?: string; email?: string; phone?: string };
type AdmissionAnswers = {
  fields?: Record<string, string | null>;
  customAnswers?: Record<string, string | null>;
};
type Care = Omit<CareProfile, "admissionDetails">;
type DraftProfile = {
  identity: Identity;
  contacts: Partial<Record<Recipient, Contact>>;
  care: Partial<Care>;
  admission: AdmissionAnswers;
};
type ProfilePatch = {
  identity?: Partial<Record<keyof Identity, string | null>>;
  contacts?: Partial<Record<Recipient, Partial<Record<keyof Contact, string | null>>>>;
  care?: { [K in keyof Care]?: Care[K] | null };
  admission?: AdmissionAnswers;
};
type CampaignScope = { schoolId: Id; campaignId: Id };
type ApplicationSummary = {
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
  invite: { state: "none" | "valid" | "expired" | "unavailable"; until: Instant | null };
};
type Candidate = {
  studentId: Id;
  displayName: string;
  classroomName: string;
  classroomId?: Id;
  birthYear?: number;
  rudeMasked?: string;
  ciMasked?: string;
  application?: ApplicationSummary;
};
type SearchRequest = CampaignScope & {
  query: string;
  by: "name" | "rude" | "ci";
  cursor?: string;
};
type SearchResponse = {
  kind: "none" | "results" | "needs_review";
  candidates: Candidate[];
  nextCursor?: string;
};
type PrepareRequest = CampaignScope & {
  requestId: Id;
  channel: Channel;
  recipient?: Recipient;
} & (
  | { kind: "new"; identity: Identity; anchorRoomId: Id }
  | { kind: "existing"; studentId: Id }
);
type PrepareResponse = {
  kind: "created" | "existing_application";
  application: ApplicationSummary;
};
type FormDataV2 = {
  profile: DraftProfile;
  requiredFields: string[]; // rutas del perfil y declaraciones
  editableFields: string[];
  recipient: Recipient | null;
  familyPolicy: "both" | Recipient;
  template?: AdmissionTemplate;
  declaration: { version: string; accepted: boolean };
  // Opaco. Identifica la versión de los campos de expediente vistos.
  profileVersion: string;
};
type StaffContext = {
  application: ApplicationSummary;
  form: FormDataV2 | null; // null cuando el formulario dejó de ser editable
  permissions: {
    canEdit: boolean;
    canIssueQr: boolean;
    canCorrectOfficial: boolean;
    canApproveNoEmail: boolean;
    canCollect: boolean;
  };
  payment: PaymentSummary;
};
type PaymentSummary = {
  required: boolean;
  amount: number;
  concept: string;
  checkout?: { kind: "bank_qr"; paymentToken: string } | { kind: "test_qr" };
};
type FamilyContext =
  | { kind: "verify"; school: { name: string; logoUrl?: string; color?: string } }
  | { kind: "authorized"; registration: {
      application: Pick<ApplicationSummary, "id" | "status" | "revision" | "classroom" | "reservation" | "invite">;
      form: FormDataV2 | null;
      payment: PaymentSummary;
    } };
type RevisionedCommand = { applicationId: Id; revision: number; requestId: Id };
type FormCommand = RevisionedCommand & {
  profileVersion: string;
  patch: ProfilePatch;
  declaration?: { version: string; accepted: boolean };
  intent: "save" | "review_seat" | "submit";
  acceptedRoomId?: Id;
};
type FormResponse = {
  kind: "saved" | "review_destination" | "payment_pending" | "confirmed";
  application: ApplicationSummary;
  profileVersion: string;
};
type StaffFormCommand = FormCommand & { recipient?: Recipient };
type FamilyFormCommand = FormCommand & { token: string };
type InviteRequest = RevisionedCommand & {
  recipient: Recipient;
  email: string;
  contactChecked: true;
  intent: "issue" | "replace";
};
type InviteResponse = {
  kind: "issued" | "already_issued";
  application: ApplicationSummary;
  link?: string; // exclusivo a la primera respuesta exitosa del comando
};
type OfficialCorrection = RevisionedCommand & {
  profileVersion: string;
  reason: string;
  changes: Partial<Identity> & { authorizedEmail?: string };
};
type ApproveInPersonNoEmail = RevisionedCommand & {
  recipient: Recipient;
  checkedInPerson: true;
  verification: "identity_document_seen" | "institutional_record_verified";
  reasonCode: "family_has_no_email";
};

interface RegistrationGateway {
  search(request: SearchRequest): Promise<Result<SearchResponse>>;
  prepare(request: PrepareRequest): Promise<Result<PrepareResponse>>;
  staffContext(request: { applicationId: Id }): Promise<Result<StaffContext>>;
  familyContext(request: { token: string }): Promise<Result<FamilyContext>>;
  saveStaff(request: StaffFormCommand): Promise<Result<FormResponse>>;
  saveFamily(request: FamilyFormCommand): Promise<Result<FormResponse>>;
  invite(request: InviteRequest): Promise<Result<InviteResponse>>;
  approveNoEmail(request: ApproveInPersonNoEmail): Promise<Result<StaffContext>>;
  correctOfficial(request: OfficialCorrection): Promise<Result<StaffContext>>;
}
```

Las respuestas de error de dominio tienen códigos estables. El adaptador convierte errores de transporte a `NETWORK_ERROR` y conserva la clave de operación para reintentos. Errores inesperados reciben un mensaje genérico y un identificador de diagnóstico fuera del contenido de la ficha. El texto del motor SQL queda fuera de la interfaz. Un ID inexistente y uno de otra institución reciben el mismo resultado para quien carece de acceso.

## Operaciones propuestas

Cada solicitud mapea sus campos a argumentos nombrados de la RPC. Las operaciones de familia usan `token` y la sesión de Auth. Las de personal reciben IDs y resuelven colegio, actor y permisos en servidor. Ninguna escritura toma el rol, el estado, el precio o el actor del cliente.

| Operación | Entrada → resultado | Motivo y reutilización |
| --- | --- | --- |
| `registration_search_v2` | `SearchRequest → Result<SearchResponse>` | Nueva. La lista existente filtra solicitudes. Buscar expediente institucional por nombre o coincidencia exacta de RUDE/CI normalizados, conservando ceros y componentes válidos. Limitar resultados y paginar según orden estable. Una colisión de identidad o identificación insuficiente devuelve candidatos para revisión. |
| `registration_prepare_v2` | `PrepareRequest → Result<PrepareResponse>` | Adaptar `create_registration_application`, `preview_registration_roster` y el asignador vigente. Revalidar duplicados en la transacción. Para existentes, derivar aula del expediente y validar campaña y promoción. Obtener la solicitud previa de cualquier estado y no generar una nueva para el mismo alumno y campaña. |
| `registration_staff_context_v2` | `{applicationId} → Result<StaffContext>` | Proyección de `registration_context` y comprobación de permisos de personal. Construir la precarga solo al abrir el expediente autorizado. Sin campos de salud en lista o búsqueda. |
| `registration_family_context_v2` | `{token} → Result<FamilyContext>` | Reutilizar las comprobaciones de `registration_access`. Para enlace válido y sin autorización, devolver únicamente marca institucional pública. Si el enlace venció, se revocó o es inválido devolver `LINK_UNAVAILABLE`. |
| `registration_staff_save_v2` | `StaffFormCommand → Result<FormResponse>` | Reutilizar las validaciones de identidad, cuidados, admisión y el cierre existentes mediante un núcleo compartido. `review_seat` guarda el parche y revalida la plaza. `submit` aplica validaciones finales y conserva el circuito de confirmación. |
| `registration_family_save_v2` | `FamilyFormCommand → Result<FormResponse>` | Mismo núcleo con autorización familiar y lista de campos familiar. Vincular el token a la solicitud indicada y volver a validar sesión, estado y revisión en cada operación. |
| `registration_invite_v2` | `InviteRequest → Result<InviteResponse>` | Adaptar `registration_invite` para chequear revisión, deduplicar reintentos y separar emisión inicial de reemplazo explícito. Comprobar estado pendiente, correo, rol y capacidad de autorizar ese contacto. |
| `registration_approve_no_email_v2` | `ApproveInPersonNoEmail → Result<StaffContext>` | Nueva. Registra autorización de Dirección respecto de la solicitud, responsable y revisión, si la institución permite la excepción. La autorización se invalida ante un cambio de responsable u otros datos usados para verificarlo. Sigue siendo necesario enviar la ficha. |
| `registration_correct_official_v2` | `OfficialCorrection → Result<StaffContext>` | Nueva. Solo Dirección o Secretaría con permiso específico. Requiere motivo, revisión y revalidación de identidad. Una corrección del correo autorizado revoca el enlace y exige una emisión posterior. |

Conservar `registration_workspace` para campañas, salas y solicitudes, `save_registration_campaign`, `set_registration_delegate`, importación y cancelación con sus permisos. Cobros y constancias se integran con `pay_registration`, Baneco y los PDF existentes. El adaptador convierte sus respuestas actuales a modelos de pantalla y vuelve a consultar un contexto autorizado. El cliente de pagos obtiene los datos del cobro existente únicamente en ese contexto. El registro del efectivo exige confirmación explícita de recepción y permiso propio de servidor.

Si se necesita cambiar el responsable en ventanilla antes de emitir un enlace, el adaptador envía `recipient` opcional en `registration_staff_save_v2`. El servidor lo valida con la política familiar y la revisión. Con un enlace vigente, el cambio requiere su revocación atómica y una nueva autorización de contacto si se quiere volver a compartir. La familia carece de esa operación y de la corrección del correo autorizado.

## Búsqueda implementada en la Etapa 2

El panel conectado usa [registrationSearchGateway](../../src/lib/registrationSearch.ts) con la RPC `registration_search_v2(p_school_id, p_campaign_id, p_query, p_by, p_cursor)`. La demostración local conserva su catálogo ficticio. El resultado real muestra el ID y nombre del aula actual si está asignada, un año de nacimiento opcional y documentos enmascarados. La navegación y preparación usan el ID del expediente, incluso si dos nombres coinciden.

Dirección y Secretaría habilitada consultan los expedientes de su colegio. Los docentes con delegación pueden consultar los paralelos de esa campaña. Las búsquedas por CI y RUDE comparan el documento completo, preservan ceros iniciales y conservan el complemento alfanumérico. Por nombre se admiten varios términos con o sin tildes. Cada página contiene hasta 20 resultados. El adaptador devuelve `nextCursor` para cargar más usando la misma consulta y el mismo alcance.

La descripción de las otras RPC V2 sigue siendo una propuesta. Las acciones que se abren desde la búsqueda conservan las operaciones de inscripción y revisión existentes.

## Semántica de cambios y reintentos

- Un campo omitido conserva su valor. `null` expresa eliminación y requiere evidencia de una acción del usuario. Se rechaza si el campo es obligatorio, está protegido o forma parte de un vínculo vigente. Las cadenas se normalizan por campo. Un string vacío no se usa como sustituto de `null`. Conservar ceros iniciales de RUDE y CI.
- En reinscripción, el servidor construye la vista sobre el expediente y después aplica cambios del borrador. Al guardar, compara la revisión de solicitud y la versión de expediente. Si hubo cambios relevantes desde la lectura, devolver `PROFILE_CHANGED` y pedir revisión sin aplicar el parche automáticamente. Preservar la información histórica de admisión al cambiar de plantilla y validar las respuestas nuevas por la definición de la campaña. Omitir un campo retirado de la plantilla no equivale a borrarlo.
- Identidad oficial y correo autorizado llevan restricciones tanto en servidor como en la interfaz. Los nombres incompletos, RUDE o CI pendientes y los datos corregibles se rigen por `editableFields`, que se calcula por canal, política y estado. El backend revisa esos permisos nuevamente al escribir.
- Cada acción mutable conserva `requestId` hasta obtener una respuesta definitiva. El servidor registra el resultado y asocia clave, operación, actor, alcance y contenido. Un reintento idéntico no vuelve a crear, enviar, cobrar ni girar el enlace. La misma clave con otro contenido devuelve `IDEMPOTENCY_CONFLICT`. Revalidar acceso antes de devolver cualquier resultado de reintento.
- Un reintento de emisión puede devolver `already_issued` sin URL si se perdió la primera respuesta. La UI ofrece «Generar enlace nuevo» con una nueva clave y confirmación. El enlace anterior se revoca al reemplazarlo. Si la solicitud cambió desde la emisión, devolver `INVITATION_CHANGED` y volver a cargar. Conservar el enlace durante la presentación actual para copiar y descargar PDF.
- Para confirmar, `acceptedRoomId` debe coincidir con el destino vigente revisado. Si venció la reserva, repetir la validación bajo el bloqueo de cupo. Un destino diferente devuelve `review_destination` con reserva actualizada y sin confirmar. Si no hay cupo, devolver `NO_CAPACITY` y conservar la versión previa del borrador. Una reserva sigue siendo necesaria solo cuando ese alumno consume una plaza adicional.

## Ejemplos ficticios

Búsqueda de Secretaría en la Sede B y resultado de homónimos.

```json
{"schoolId":"00000000-0000-4000-8000-0000000000b1","campaignId":"00000000-0000-4000-8000-0000000000c1","by":"name","query":"Gabriel López Demo"}
```

```json
{"ok":true,"data":{"kind":"needs_review","candidates":[{"studentId":"00000000-0000-4000-8000-000000000001","displayName":"Gabriel López Demo","classroomName":"5.º Primaria Blanco","rudeMasked":"••••0101"},{"studentId":"00000000-0000-4000-8000-000000000002","displayName":"Gabriel López Demo","classroomName":"6.º Primaria Blanco","rudeMasked":"••••0102"}]}}
```

Inicio del portal sin sesión verificada.

```json
{"ok":true,"data":{"kind":"verify","school":{"name":"MiCole · Sede B de pruebas","color":"#3d6ef7"}}}
```

Edición presencial de un teléfono en una reinscripción. Los cuidados y los demás contactos se omiten y conservan sus valores.

```json
{
  "applicationId": "00000000-0000-4000-8000-0000000000d1",
  "requestId": "00000000-0000-4000-8000-0000000000e1",
  "revision": 3,
  "profileVersion": "version-demo-7",
  "intent": "save",
  "patch": {"contacts": {"father": {"phone": "+591 70000000"}}}
}
```

Error de validación en una invitación.

```json
{"ok":false,"error":{"code":"EMAIL_REQUIRED","fieldErrors":{"email":"Ingresa el correo autorizado del responsable."}}}
```

## Estados y responsabilidad del cliente

| Estado | Interfaz |
| --- | --- |
| Cargando o guardando | Mostrar progreso. Distinguir búsqueda nueva de lista vacía. Evitar doble envío y mantener datos de edición mientras la sesión sigue autorizada. |
| Sin resultados u homónimos | Ofrecer alta si no hay coincidencias. Exigir comparación de curso e identificadores y elección expresa si hay varias. Detectar respuestas tardías al cambiar consulta o colegio. |
| Conflicto o sin cupo | Mostrar acción de recuperación y preservar el borrador. Refrescar y revisar cambios antes de enviar otra vez. |
| QR preparado | Mostrar cuándo vence el enlace y cuándo vence la reserva. Copiar el enlace y descargar el PDF desde la respuesta autorizada. |
| Verificación familiar | Montar el formulario solo para el enlace y sesión autorizados por la respuesta vigente. Cubrir corte de red, cambio de cuenta y expiración. |
| Confirmada o pendiente de pago | Mostrar constancia solo al confirmar. Para cobro pendiente mostrar el medio habilitado y refrescar el estado del servidor. |
