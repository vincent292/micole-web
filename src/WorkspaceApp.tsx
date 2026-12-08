import { FeatureBoundary } from "./components/FeatureBoundary";
import {
  BoliviaSchool,
  DemoRequests,
  DocumentImports,
  InstitutionSites,
  InstitutionStudio,
  NotificationTests,
  PlatformOverview,
  PlatformSettings,
  PlatformSupport,
  Reports,
  SchoolWhatsApp,
  SchoolCalendar,
  SchoolCredentials,
  SchoolMetrics,
  StaffWorkspaceScreen,
  Timetables,
  VirtualEnrollment,
} from "./features/lazyWorkspaceFeatures";
import { organizeNavigation, navigationGroups } from "./lib/navigation";
import { useWhatsAppAccess } from "./lib/whatsapp";
import {TeacherHome, SecretaryHome} from './features/TeacherHome';
import {InstitutionDashboard} from './features/InstitutionDashboard';
import {AcademicAdministration} from './features/AcademicAdministration';
import {isAcademicAdministrator, canCollectPayments} from './lib/academicWorkspace';
import {schoolRoom} from './lib/bolivia';
import {AnnualPromotion} from './features/AcademicPlanning';
import { Interviews } from "./features/Tutoring";
import {clearDrafts} from "./lib/sessionDraft";
import { ownerPaymentAccess } from "./lib/support-access";
import { allowsDailyCare, isKinderWorkspace, kinderNavigation, kinderPageLabel } from "./lib/kinder";
import { SchoolAgenda } from "./features/SchoolAgenda";
import { FamilySubjects } from "./features/SubjectCenter";
import { DirectorAssistant } from "./features/DirectorAssistant";
import {SchoolSidebarIdentity} from './components/SchoolSidebarIdentity';
import {ClipboardList} from 'lucide-react';
import {SchoolDocumentContext} from './components/SchoolDocumentContext';
import {parseAppearance,schoolAppearanceStyle,type SchoolAppearance} from './lib/schoolAppearance';
import { guideActions, type GuideAction } from "./lib/assistant";
import {ViewHistory,ContentAreaTracker} from './features/ViewHistory';
import {AnnouncementGate,AlertIcon} from './features/Announcements';
import {isAnnouncementNotice} from './lib/announcements';
import {openAnnouncement} from './lib/announcementEvents';
import { StudentEmergency } from "./features/StudentEmergency";
import { PlatformCreditPanel } from "./features/PlatformCredit";
import { publicDemo, demoRole, setDemoRole, demoAccounts, logoutDemo } from "./lib/demo-config";
import { DemoAccess } from "./features/public/DemoAccess";
import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { Navigate, useLocation, useNavigate } from "react-router-dom";
import {
  Bell,
  ChartNoAxesCombined,
  BookOpen,
  Building2,
  CalendarDays,
  ChevronDown,
  ChevronRight,
  GraduationCap,
  Heart,
  Headset,
  Images,
  LayoutDashboard,
  ListChecks,
  LockKeyhole,
  LogOut,
  Megaphone,
  Menu,
  MessageSquare,
  NotebookPen,
  RefreshCw,
  Settings as SettingsIcon,
  ShieldCheck,
  Users,
  Wallet,
  X,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { Avatar, Button, Modal } from "./components/UI";
import {
  PageSkeleton,
  WorkspaceShellSkeleton,
  routeSkeletonVariant,
  type PageSkeletonVariant,
} from "./components/PageSkeleton";
import { useAppStore } from "./lib/store";
import {
  liveMode,
  supabase,
  setSupportSession,
  supportStorageKey,
} from "./lib/supabase";
import { useIdentity } from "./lib/auth";
import { studentAccess, today } from "./lib/billing";
import type {
  Identity,
  Role,
  SupportSession,
  SupportAccount,
} from "./lib/types";
import { Overview } from "./features/Overview";
import {
  Community,
  Directory,
  Family,
  Payments,
  Settings,
} from "./features/Pages";
import type { PageProps } from "./features/Pages";
import { Brand } from "./components/Brand";
import { AuthPage } from "./features/public/AuthPage";
import { PlatformOperations } from "./features/PlatformOperations";
import { rpc } from "./lib/repository";
import { FamilyIntakeModal } from "./features/FamilyEnrollment";
import { DocumentModal } from "./features/StudentDocuments";
import { Gallery } from "./features/Gallery";
import { StudentLoginModal, StudentOverview } from "./features/StudentAccess";
import { Collections, Invoices } from "./features/Collections";
import { LearningRequests } from "./features/LearningRequests";
import {ClassroomEntry,StudentRecord} from "./features/Workspaces";
import { StudentAttendance } from "./features/StudentAttendance";
import { Subjects, Assignments } from "./features/Academics";
import {Care,Years,Onboarding} from "./features/SchoolLife";
import {Gradebook} from "./features/GradeSheet";
import "./styles/kinder-navigation.css";
import "./styles/family-academics.css";
const roleNames: Record<Role, string> = {
  scheduler: "Secretaría",
  superadmin: "Superadministración",
  director: "Dirección",
  teacher: "Docente",
  guardian: "Familia",
  student: "Estudiante",
};
const ALL: Role[] = ["superadmin", "director", "teacher", "guardian", "student"];
const pageDescriptions: Record<string, string> = {
  whatsapp: "Conecta el número de tu sede, atiende consultas y configura sus respuestas.",
  centralizers:"Consulta las notas publicadas por estudiante, curso y período.",
  schoolCalendar:"Feriados, descansos y suspensiones de toda la institución.",
  bolivia:"POA, planificación curricular, apoyo pedagógico y documentos de la gestión.",
  identityStudio:'Logo, colores y documentos que representan a tu institución.',
  enrollment:'Listas oficiales, fichas QR y confirmación de inscripciones.',
  credentials:'Identificación escolar y verificación de vigencia por gestión.',
  schoolMetrics: "La operación de tus colegios por semana y mes.",
 viewHistory:"Registro de consultas y descargas por persona y estudiante.",
 credit:"Adelanto, saldo a favor y aplicación de las licencias mensuales.", demoRequests:"Solicitudes recibidas desde la landing y su seguimiento.",
  care:"Cuidados y resumen diario para las familias.",gradebook:"Evaluaciones, promedios y libretas publicadas.",years:"Reinscripciones e historial por gestión.",onboarding:"Configura e importa tu comunidad por pasos.",
  subjects:"Organiza materias opcionales y sus docentes por aula.",
  assignments:"Publica tareas, recibe entregas y revisa trabajos.",
  schools: "Gestiona instituciones e invita a sus directoras.",
  platform: "Activaciones y licencias de MiCole por institución.",
  reports: "Revisa ingresos, cuotas pendientes y movimientos por período.",
  support: "Prueba roles en tu institución o abre soporte para atender un caso.",
  institutionRequests: "Revisa y responde las solicitudes de nuevos colegios.",
  audit: "Consulta quién cambió un registro y cuándo lo hizo.",
  settings: "Revisa la configuración y las conexiones disponibles.",
  students: "Gestiona inscripciones, familias y el estado de cada estudiante.",
  teachers: "Organiza el equipo docente y sus accesos.",
  classrooms: "Asigna docentes, cursos y horarios.",
  payments: "Consulta mensualidades, vencimientos y pagos.",
  cash: "Abonos, anticipos, cobros agrupados y recibos.",
  invoices: "Solicitudes de factura y seguimiento de emisión manual.",
  activities: "Solicitudes, aprobaciones, participantes y cobros de actividades.",
  family: "Información y ficha de salud de tus hijos.",
  journal: "Actividades y seguimiento de cada día.",
  calendar: "Eventos y tareas de tu comunidad.",
  announcements: "Avisos de la institución y de cada curso.",
  messages: "Conversaciones con las familias y el equipo del colegio.",
  requests: "Solicitudes de ausencia y autorizaciones de recogida.",
  grades: "Notas y recomendaciones de los docentes.",
  gallery: "Imágenes compartidas con las familias.",
  materials: "Materiales para las actividades del curso.",
};
const COMMUNITY_ROLES: Role[] = ["director", "teacher", "guardian"];
const WorkspaceModal = lazy(() => import("./features/Forms").then(module => ({ default: module.WorkspaceModal })));

function WorkspaceLoading({
  label,
  variant = "dashboard",
}: {
  label: string;
  variant?: PageSkeletonVariant;
}) {
  return <WorkspaceShellSkeleton label={label} variant={variant} />;
}

function platformOverviewStore(store: PageProps["store"]): PageProps["store"] {
  const schools = store.data.schools;
  const names = schools.map(school => school.name.normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase("es").replace(/[^\p{L}\p{N}]+/gu, " ").trim());
  return {
    ...store,
    data: {
      ...store.data,
      schools: schools.map((school, index) => {
        const name = names[index];
        const similar = index < 6 && name && names.some((other, at) => index !== at && other && (
          other === name || (name.length >= 6 && other.startsWith(`${name} `)) || (other.length >= 6 && name.startsWith(`${other} `))
        ));
        return similar && school.slug ? { ...school, name: `${school.name} · ${school.slug}` } : school;
      }),
    },
  };
}
const nav: {
  key: string;
  label: string;
  icon: LucideIcon;
  roles: Role[];
  group: string;
  hidden?: boolean;
}[] = [
  {key:'whatsapp',label:'WhatsApp y consultas',icon:MessageSquare,roles:['director','scheduler','superadmin'],group:'COMUNIDAD'},
  {key:'identityStudio',label:'Identidad y documentos',icon:Building2,roles:['director'],group:'ADMINISTRACIÓN'},
  {key:'enrollment',label:'Inscripciones',icon:ClipboardList,roles:['director','teacher','scheduler'],group:'ADMINISTRACIÓN'},
  {key:'credentials',label:'Carnets escolares',icon:GraduationCap,roles:['director'],group:'ADMINISTRACIÓN'},
  {key:"centralizers",label:"Centralizadores de notas",icon:GraduationCap,roles:["director"],group:"TU ESPACIO"},
  {key:"schoolCalendar",label:"Calendario escolar",icon:CalendarDays,roles:["director","scheduler","teacher","guardian","student"],group:"TU ESPACIO"},
  {key:"bolivia",label:"Planificación y apoyo",icon:BookOpen,roles:["director","teacher"],group:"TU ESPACIO"},
  {key:"timetables",label:"Horarios de clases",icon:CalendarDays,roles:["director","scheduler","teacher","guardian","student"],group:"TU ESPACIO"},
  {key:"promotion",label:"Promoción anual",icon:GraduationCap,roles:["director"],group:"TU ESPACIO"},
  {key:"notificationTests",label:"Pruebas de notificaciones",icon:Bell,roles:["superadmin"],group:"ADMINISTRACIÓN"},
  {
    key: "overview",
    label: "Resumen",
    icon: LayoutDashboard,
    roles: ALL,
    group: "TU ESPACIO",
  },
  {
    key: "schools",
    label: "Instituciones",
    icon: Building2,
    roles: ["superadmin"],
    group: "TU ESPACIO",
  },
  {
    key: "students",
    label: "Estudiantes",
    icon: Users,
    roles: ["director", "teacher"],
    group: "TU ESPACIO",
  },
  {
    key: "teachers",
    label: "Equipo docente",
    icon: GraduationCap,
    roles: ["director"],
    group: "TU ESPACIO",
  },
  {
    key: "classrooms",
    label: "Aulas y cursos",
    icon: BookOpen,
    roles: ["director", "teacher"],
    group: "TU ESPACIO",
  },
  {
    key: "family",
    label: "Mis hijos",
    icon: Heart,
    roles: ["guardian"],
    group: "TU ESPACIO",
  },
  {
    key: "payments",
    label: "Pagos y mensualidades",
    icon: Wallet,
    roles: ["director", "guardian"],
    group: "TU ESPACIO",
  },
  { key:"viewHistory",label:"Historial de consultas",icon:BookOpen,roles:["director","teacher"],group:"ADMINISTRACIÓN" },
  { key: "cash", label: "Caja y cobros", icon: Wallet, roles: ["director", "teacher", "guardian"], group: "TU ESPACIO" },
  { key: "invoices", label: "Facturas", icon: BookOpen, roles: ["director", "guardian"], group: "TU ESPACIO" },
  { key: "activities", label: "Actividades y salidas", icon: CalendarDays, roles: COMMUNITY_ROLES, group: "COMUNIDAD" },
  {key:"credit",label:"Crédito MiCole",icon:Wallet,roles:["superadmin","director"],group:"TU ESPACIO"},
  {key:"demoRequests",label:"Solicitudes de demo",icon:Building2,roles:["superadmin"],group:"ADMINISTRACIÓN"},
  {
    key: "platform",
    label: "Facturación MiCole",
    icon: Wallet,
    roles: ["superadmin"],
    group: "TU ESPACIO",
  },
  {
    key: "reports",
    label: "Reportes",
    icon: ChartNoAxesCombined,
    roles: ["superadmin", "director"],
    group: "TU ESPACIO",
  },
  {key:"schoolMetrics",label:"Métricas de colegios",icon:ChartNoAxesCombined,roles:["superadmin"],group:"TU ESPACIO"},
  {key:"studentRecord",label:"Expediente del alumno",icon:BookOpen,roles:["director","teacher","guardian"],group:"TU ESPACIO",hidden:true},
  {key:"interviews",label:"Entrevistas",icon:CalendarDays,roles:["director","teacher","guardian"],group:"COMUNIDAD"},
  {key:"studentAttendance",label:"Asistencia de alumnos",icon:ListChecks,roles:["director","teacher","guardian"],group:"COMUNIDAD"},
  {key:"staffAttendance",label:"Asistencia del equipo",icon:CalendarDays,roles:["director","teacher"],group:"EQUIPO"},
  {key:"staffPayroll",label:"Boletas de pago",icon:Wallet,roles:["director","teacher"],group:"EQUIPO"},
  {key:"care",label:"Cuidados diarios",icon:Heart,roles:COMMUNITY_ROLES,group:"COMUNIDAD"},
  {key:"gradebook",label:"Evaluación y libretas",icon:GraduationCap,roles:COMMUNITY_ROLES,group:"COMUNIDAD"},
  {key:"years",label:"Gestiones e historial",icon:BookOpen,roles:COMMUNITY_ROLES,group:"ADMINISTRACIÓN"},
  {key:"sites",label:"Sedes y sucursales",icon:Building2,roles:["director"],group:"ADMINISTRACIÓN"},
  {key:"admissionForms",label:"Formulario de inscripción",icon:BookOpen,roles:["director"],group:"ADMINISTRACIÓN"},
  {key:"calendarImport",label:"Importar calendario",icon:CalendarDays,roles:["director"],group:"COMUNIDAD"},
  {key:"onboarding",label:"Preparar institución",icon:ListChecks,roles:["director"],group:"ADMINISTRACIÓN"},
  {key:"subjects",label:"Materias",icon:BookOpen,roles:["director","teacher","guardian","student"],group:"COMUNIDAD"},
  {key:"assignments",label:"Tareas y entregas",icon:ListChecks,roles:["director","teacher","guardian","student"],group:"COMUNIDAD"},
  {
    key: "journal",
    label: "Cuaderno digital",
    icon: NotebookPen,
    roles: [...COMMUNITY_ROLES, "student"],
    group: "COMUNIDAD",
  },
  {
    key: "calendar",
    label: "Agenda",
    icon: CalendarDays,
    roles: [...COMMUNITY_ROLES, "student"],
    group: "COMUNIDAD",
  },
  {
    key: "announcements",
    label: "Comunicados",
    icon: Megaphone,
    roles: [...COMMUNITY_ROLES, "student"],
    group: "COMUNIDAD",
  },
  {
    key: "messages",
    label: "Mensajes",
    icon: MessageSquare,
    roles: COMMUNITY_ROLES,
    group: "COMUNIDAD",
  },
  {
    key: "requests",
    label: "Permisos y recogidas",
    icon: ShieldCheck,
    roles: COMMUNITY_ROLES,
    group: "COMUNIDAD",
  },
  {
    key: "grades",
    label: "Notas y recomendaciones",
    icon: BookOpen,
    roles: COMMUNITY_ROLES,
    group: "COMUNIDAD",
  },
  {
    key: "gallery",
    label: "Galería",
    icon: Images,
    roles: COMMUNITY_ROLES,
    group: "COMUNIDAD",
  },
  {
    key: "materials",
    label: "Materiales",
    icon: ListChecks,
    roles: [...COMMUNITY_ROLES, "student"],
    group: "COMUNIDAD",
  },
  {
    key: "support",
    label: "Pruebas y soporte",
    icon: Headset,
    roles: ["superadmin"],
    group: "ADMINISTRACIÓN",
  },
  {
    key: "institutionRequests",
    label: "Solicitudes de colegios",
    icon: Building2,
    roles: ["superadmin"],
    group: "ADMINISTRACIÓN",
  },
  {
    key: "audit",
    label: "Historial de cambios",
    icon: ShieldCheck,
    roles: ["superadmin", "director"],
    group: "ADMINISTRACIÓN",
  },
  {
    key: "settings",
    label: "Configuración",
    icon: SettingsIcon,
    roles: ["superadmin", "director"],
    group: "ADMINISTRACIÓN",
  },
];
export default function WorkspaceApp() {
  const location = useLocation();
  const auth = useIdentity();
  const store = useAppStore(
    auth.identity?.id || null,
    !!auth.identity?.roles.includes("superadmin") && !auth.identity.support,
    auth.identity?.support?.id || "",
    auth.identity?.roles[0] === "student",
  );
  if (publicDemo && !demoRole()) return <DemoAccess />;
  if (liveMode && auth.loading)
    return (
      <WorkspaceLoading
        label="Preparando tu espacio…"
        variant={routeSkeletonVariant(location.pathname)}
      />
    );
  if (liveMode && (!auth.identity || !auth.identity.roles.length))
    return <AuthPage auth={auth} store={store} />;
  if (location.pathname === "/login" && !liveMode)
    return <AuthPage auth={auth} store={store} />;
  if (!location.pathname.startsWith("/app/") || location.pathname === "/app")
    return <Navigate to="/app/overview" replace />;
  return (
    <Workspace
      key={
        auth.identity
          ? `${auth.identity.id}-${auth.identity.roles.join("-")}-${auth.identity.support?.id || "platform"}`
          : "local"
      }
      store={store}
      liveIdentity={auth.identity}
      refreshIdentity={auth.refresh}
    />
  );
}
function Workspace({
  store,
  liveIdentity,
  refreshIdentity,
}: {
  store: ReturnType<typeof useAppStore>;
  liveIdentity: Identity | null;
  refreshIdentity: () => Promise<void>;
}) {
  const location = useLocation(),
    navigate = useNavigate();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);
  const [role, setRole] = useState<Role>(liveIdentity?.roles[0] || (publicDemo ? demoRole() : null) || "director");
  useEffect(() => {
    if (!liveMode && !publicDemo) setDemoRole(role);
  }, [role]);
  const siteSelectionKey=`micole_selected_site:${liveIdentity?.id||"local"}:${role}`;
  const [schoolId, setSelectedSchoolId] = useState(
    liveIdentity?.support?.schoolId || sessionStorage.getItem(siteSelectionKey) || "s1",
  );
  const setSchoolId=(id:string)=>{sessionStorage.setItem(siteSelectionKey,id);setSelectedSchoolId(id);};
  const [demoSupport, setDemoSupport] = useState<SupportSession | null>(null);
  const [supportBusy, setSupportBusy] = useState(false);
  const [demoAccount, setDemoAccount] = useState<SupportAccount | null>(null);
  const [studentId, setStudentId] = useState(() => new URLSearchParams(location.search).get("student") || "a1");
  const [modal, setModal] = useState<{ type: string; id?: string } | null>(
    null,
  );
  const [resetOpen,setResetOpen] = useState(false);
  const [toast, setToast] = useState("");
  const [noticeError, setNoticeError] = useState("");
  const [mobile, setMobile] = useState(false),
    [profile, setProfile] = useState(false),
    [notifications, setNotifications] = useState(false);
  const sidebarRef = useRef<HTMLElement>(null);
  const mobileTrigger = useRef<HTMLButtonElement>(null);
  const identity: Identity = liveIdentity || {
    canSupport: !publicDemo,
    id: `demo-${role}`,
    name: publicDemo ? demoAccounts.find(a=>a.role===role)!.name :
      role === "director"
        ? "María Fernández"
        : role === "teacher"
          ? "Camila Vargas"
          : role === "guardian"
            ? "Daniela Martínez"
            : "Administrador",
    email: publicDemo ? demoAccounts.find(a=>a.role===role)!.email : role === "guardian" ? "daniela@example.com" : "demo@micole.local",
    roles: publicDemo ? ALL.filter(r=>r!=="superadmin") : ALL,
    memberships: role === "director" && store.data.schools.some(s=>s.id===schoolId) ? [{schoolId,role:"director"}] : [],
    teacherIds:
      demoAccount?.role === "teacher"
        ? store.data.teachers
            .filter((t) => t.email === demoAccount.email)
            .map((t) => t.id)
        : ["t1"],
    studentIds: store.data.students.slice(0, 1).map((s) => s.id),
    guardianStudentIds: store.data.students
      .filter((s) =>
        [s.motherEmail || s.guardianEmail, s.fatherEmail].includes(
          demoAccount?.role === "guardian"
            ? demoAccount.email
            : publicDemo ? "familia@micole.test" : "daniela@example.com",
        ),
      )
      .map((s) => s.id),
  };
  const support = liveIdentity?.support || demoSupport;
  const isPlatform = role === "superadmin" && !support;
  const availableSchools =
    liveMode && role !== "superadmin"
      ? store.data.schools.filter((s) =>
          identity.memberships.some(
            (m) => m.schoolId === s.id && m.role === role,
          ),
        )
      : store.data.schools;
  const school =
    availableSchools.find((s) => s.id === schoolId) || availableSchools[0];
  const { enabled: whatsappEnabled, loading: whatsappAccessLoading } = useWhatsAppAccess(school?.id, role);
  const [appearancePreview,setAppearancePreview]=useState<SchoolAppearance>();
  useEffect(()=>{
    setAppearancePreview(undefined);
    const change=(event:Event)=>{const detail=(event as CustomEvent).detail;if(detail?.schoolId===school?.id&&school?.appearance&&role==='director')setAppearancePreview(parseAppearance(detail.config));};
    window.addEventListener('micole:appearance-preview',change);
    return()=>window.removeEventListener('micole:appearance-preview',change);
  },[school?.id,role]);
  const institutionalAppearance=!isPlatform?parseAppearance(appearancePreview||school?.appearance):undefined;
  useEffect(()=>{
    if(!institutionalAppearance||!school)return;
    const title=document.title;document.title=`${school.name} · Portal institucional`;
    return()=>{document.title=title;};
  },[school?.id,school?.name,!!institutionalAppearance]);
  const schoolStudents = store.data.students.filter(
    (s) => s.schoolId === school?.id,
  );
  const students =
    role === "teacher"
      ? schoolStudents.filter((s) =>
          store.data.classrooms.some(
            (c) =>
              c.id === s.classroomId &&
              c.teacherIds.some((id) => identity.teacherIds.includes(id)),
          ),
        )
      : role === "student"
        ? schoolStudents.filter((s) => identity.studentIds?.includes(s.id))
      : role === "guardian"
        ? schoolStudents.filter(
            (s) =>
              identity.guardianStudentIds.includes(s.id) ||
              (!liveMode &&
                store.data.invitations.some(
                  (i) =>
                    i.studentId === s.id &&
                    i.email === identity.email &&
                    i.status === "accepted",
                )),
          )
        : schoolStudents;
  const student = students.find((s) => s.id === studentId) || students[0];
  const paymentBypass = ownerPaymentAccess(liveIdentity, school?.id);
  const access = studentAccess(student, store.data);
  const studentLocked = !paymentBypass && role === "student" && store.data.studentPortalAccess?.allowed === false;
  const locked = !paymentBypass && role === "guardian" && !access.allowed;
  const startupLocked=liveMode&&role!=="superadmin"&&!identity.support&&school?.platformEnabled===false;
  const startupAllowed=role==="director"?["credit","settings","onboarding","classrooms","teachers","sites"]:role==="guardian"?["overview","payments","cash","invoices","requests","schoolCalendar","studentAttendance","studentRecord","interviews"]:["overview","requests"];
  const needsProfile =
    !paymentBypass && role === "guardian" && !!student && !student.profileComplete;
  const requestedPage = location.pathname.split("/")[2] || "overview";
  const page = role === "scheduler" && !identity.secretarySchoolIds?.includes(school?.id || '') ? "timetables" : requestedPage === "imports" ? "admissionForms" : requestedPage;
  const waitingForWhatsApp = page === 'whatsapp' && whatsappAccessLoading;
  const familyRole = role === "guardian" || role === "student";
  const careAvailable = store.data.classrooms.some(room => room.schoolId === school?.id &&
    allowsDailyCare(room, school) && (!familyRole || room.id === student?.classroomId) &&
    (role !== "teacher" || room.teacherIds.some(id => identity.teacherIds.includes(id))));
  const schoolAgenda = !!school && ["director","teacher","guardian","student"].includes(role) &&
    (familyRole ? !careAvailable : !isKinderWorkspace(school)) && !locked && !needsProfile && !startupLocked;
  const agendaPages = ["calendar","journal","announcements","messages","interviews"];
  const navItems = nav.filter(
    (n) =>
      (n.roles.includes(role) || isAcademicAdministrator(role,identity,school?.id) && ['overview','classrooms','teachers','students','subjects','enrollment','admissionForms','calendarImport','schoolCalendar','settings'].includes(n.key) || canCollectPayments(role,identity,school?.id) && n.key === 'cash') &&
      (n.key !== "care" || careAvailable) &&
      (!familyRole || n.key !== "years") &&
      (n.key !== 'whatsapp' || whatsappEnabled) &&
      (!['identityStudio','credentials'].includes(n.key)||!!school?.appearance) &&
      (!["bolivia","centralizers"].includes(n.key) || store.data.classrooms.some(r => r.schoolId === school?.id && schoolRoom(r,school))) &&
      (!startupLocked||startupAllowed.includes(n.key))&&
      (n.key !== "support" || identity.canSupport) &&
      (!locked || ["overview", "payments", "cash", "invoices", "schoolCalendar", "studentAttendance", "studentRecord", "interviews", "requests"].includes(n.key)) &&
      (!needsProfile || ["overview", "payments", "cash", "invoices", "family", "schoolCalendar", "studentAttendance", "studentRecord", "interviews", "requests"].includes(n.key)),
  );
  const kinderMode = !isPlatform && ["director", "teacher", "guardian"].includes(role) && isKinderWorkspace(school);
  const visibleNav = organizeNavigation(navItems.filter(n =>
    !(liveMode && ["director","teacher","scheduler"].includes(role) && ["subjects","assignments","gradebook","grades","journal"].includes(n.key)) &&
    (!schoolAgenda || n.key === "calendar" || !agendaPages.includes(n.key)) &&
    (!familyRole || !["grades","materials"].includes(n.key)) &&
    n.key !== "calendarImport" && (!n.hidden || role === "guardian" && n.key === "studentRecord")
  ).map(n => schoolAgenda && n.key === "calendar" ? {...n,label:"Cuaderno digital y agenda"} : n), role);
  const kinderNav = kinderNavigation(visibleNav, role);
  const validPage = startupLocked ? (startupAllowed.includes(page)?page:role==="director"?"credit":startupAllowed[0]) : studentLocked ? (["overview","settings"].includes(page)?page:"overview") : locked
    ? (["overview", "payments", "cash", "invoices", "schoolCalendar", "studentAttendance", "studentRecord", "interviews", "requests"].includes(page) ? page : "payments")
    : needsProfile && !["overview", "payments", "cash", "invoices", "schoolCalendar", "studentAttendance", "studentRecord", "interviews", "requests"].includes(page)
      ? "family"
      : navItems.some((n) => n.key === page)
        ? page
        : "overview";
  const showSchoolAgenda = schoolAgenda && agendaPages.includes(validPage);
  const activeNavPage = showSchoolAgenda ? "calendar" : familyRole && ["materials","grades"].includes(validPage) ? "subjects" : validPage;
  const currentPageLabel = showSchoolAgenda ? "Cuaderno digital y agenda" : validPage === "studentAttendance" && role === "guardian" ? "Asistencia de mi hijo/a" : kinderMode
    ? kinderPageLabel(validPage, role, nav.find(n => n.key === validPage)?.label || "MiCole")
    : nav.find(n => n.key === validPage)?.label;
  const announcements = store.data.announcements.filter(
    (a) =>
      a.schoolId === school?.id &&
      (!a.classroomId || a.createdBy===identity.id ||
        role === "director" ||
        role === "superadmin" ||
        students.some((s) => s.classroomId === a.classroomId)) &&
      (role === "superadmin" ||
        role === "director" ||
        a.createdBy===identity.id || a.audience === "all" ||
        a.audience === (["guardian", "student"].includes(role) ? "families" : "staff")),
  );
  const visibleNotifications = store.data.notifications.filter(
    (n) =>
      (!n.schoolId || role === "superadmin" || n.schoolId === school?.id) &&
      (!n.studentId ||
        role === "superadmin" ||
        role === "director" ||
        students.some((s) => s.id === n.studentId)) &&
      (navItems.some((item) => item.key === n.target.split("?")[0]) ||
        (locked && n.kind === "payment") || isAnnouncementNotice(n.kind)),
  ).sort((a,b)=>b.createdAt.localeCompare(a.createdAt));
  const unreadCount = visibleNotifications.filter((n) => !n.readAt).length;
  const go = (next: string) => {
    if (!window.dispatchEvent(new Event("micole:before-navigate", {cancelable:true}))) return;
    if (next === "notifications") { setNotifications(true); setMobile(false); setProfile(false); return; }
    const linkedStudent = new URLSearchParams(next.split("?")[1] || "").get("student");
    if (linkedStudent) setStudentId(linkedStudent);
    if (next.startsWith("school:")) {
      setSchoolId(next.split(":")[1]);
      navigate(isPlatform ? "/app/support" : "/app/students");
    } else navigate(`/app/${next}`);
    setMobile(false);
    setNotifications(false);
    setProfile(false);
  };
  const renderNavItem = (n: typeof nav[number]) => <button
    key={n.key}
    aria-current={activeNavPage === n.key ? "page" : undefined}
    className={`nav-link ${activeNavPage === n.key ? "active" : ""}`}
    onClick={() => go(n.key)}
  >
    <n.icon size={18} strokeWidth={1.8} />
    <span>{n.label}</span>
    {n.key === "announcements" && announcements.length > 0 && <span className="nav-count" aria-hidden="true">{announcements.length}</span>}
  </button>;
  const open = (type: string, item?: { id: string }) => {
    if (type === "materials") { go("materials"); return; }
    if (["payment", "qr"].includes(type)) {
      const charge = store.data.charges.find(c => c.id === item?.id);
      if (charge) { go(`cash?student=${charge.studentId}&charge=${charge.id}`); return; }
    }
    setModal({ type: type === "subjectMaterials" ? "materials" : type, id: item?.id });
  };
  const act = async (task: () => Promise<unknown>, message: string) => {
    setNoticeError("");
    try {
      await task();
      setToast(message);
    } catch (e) {
      setNoticeError(
        e instanceof Error ? e.message : "La operación no se pudo guardar.",
      );
    }
  };
  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(""), 4500);
    return () => clearTimeout(timer);
  }, [toast]);
  useEffect(() => {
    setProfile(false);
    setNotifications(false);
  }, [location.pathname]);
  const exitSupport = async (destination = "/app/overview") => {
    setSupportBusy(true);
    try {
      if (liveMode && support)
        await rpc("end_support_session", { p_id: support.id });
      setSupportSession(null);
      if (liveMode) await refreshIdentity();
      else {
        setDemoSupport(null);
        setDemoAccount(null);
        setRole("superadmin");
      }
      navigate(destination);
    } catch (e) {
      setNoticeError(
        e instanceof Error ? e.message : "No se pudo cerrar soporte.",
      );
    } finally {
      setSupportBusy(false);
    }
  };
  const startSupport = async (
    sid: string,
    account: SupportAccount,
    reason: string,
  ) => {
    if (liveMode) {
      const session = await rpc<{ id: string }>("start_support_session", {
        p_school_id: sid,
        p_user_id: account.id,
        p_role: account.role,
        p_reason: reason.trim(),
      });
      setSupportSession(session.id);
      await refreshIdentity();
    } else {
      setDemoAccount(account);
      setRole(account.role);
      setSchoolId(sid);
      setDemoSupport({
        id: "demo-support",
        schoolId: sid,
        role: account.role,
        reason,
        adminId: "demo-superadmin",
        expiresAt: new Date(Date.now() + 30 * 60 * 1000).toISOString(),
      });
    }
    navigate("/app/overview");
  };
  const startTest = async (sid: string, account: import("./features/TestWorkspace").TestAccount) => {
    const session = await rpc<{ id: string }>("start_test_session", {
      p_school_id: sid, p_role: account.role,
      p_target_id: account.role === "director" ? null : account.id,
      p_relationship: account.relationship || null,
    });
    setSupportSession(session.id);
    await refreshIdentity();
    navigate("/app/overview");
  };
  useEffect(() => {
    if (page !== validPage && !store.loading && !store.error && !waitingForWhatsApp)
      navigate(`/app/${validPage}`, { replace: true });
  }, [page, validPage, store.loading, store.error, navigate, waitingForWhatsApp]);
  useEffect(() => {
    if (!mobile) return;
    const viewport = window.matchMedia("(max-width: 900px)");
    if (!viewport.matches) { setMobile(false); return; }
    const prior = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const drawer = sidebarRef.current;
    const trigger = mobileTrigger.current;
    drawer?.querySelector<HTMLButtonElement>(".mobile-close")?.focus({ preventScroll: true });
    const close = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        setMobile(false);
      } else if (event.key === "Tab" && drawer) {
        const items = Array.from(drawer.querySelectorAll<HTMLElement>("button:not(:disabled), a[href], select:not(:disabled), summary"))
          .filter(node => node.getClientRects().length);
        const first = items[0], last = items.at(-1);
        if (event.shiftKey && (document.activeElement === first || !drawer.contains(document.activeElement))) {
          event.preventDefault();
          last?.focus();
        } else if (!event.shiftKey && (document.activeElement === last || !drawer.contains(document.activeElement))) {
          event.preventDefault();
          first?.focus();
        }
      }
    };
    const closeAtDesktop = () => { if (!viewport.matches) setMobile(false); };
    window.addEventListener("keydown", close);
    viewport.addEventListener("change", closeAtDesktop);
    return () => {
      document.body.style.overflow = prior;
      window.removeEventListener("keydown", close);
      viewport.removeEventListener("change", closeAtDesktop);
      if (viewport.matches && drawer?.contains(document.activeElement)) trigger?.focus({ preventScroll: true });
    };
  }, [mobile]);
  const props: PageProps = {
    store,
    school,
    role,
    students,
    student,
    identity,
    open,
    act,
    go,
  };
  const ownsPageHeading=["timetables","promotion","bolivia","centralizers","schoolCalendar","gradebook"].includes(validPage)||validPage==="classrooms"&&location.search.includes("classroom=");
  if (store.loading || waitingForWhatsApp)
    return (
      <WorkspaceLoading
        label="Cargando tu comunidad…"
        variant={routeSkeletonVariant(validPage)}
      />
    );
  return (
    <SchoolDocumentContext.Provider value={!isPlatform?school:undefined}><div
      className={`app-layout ${institutionalAppearance?'institution-branded':''}`}
      data-template={institutionalAppearance?.template}
      style={
        { "--school-color": school?.color || "#3D6EF7",...(institutionalAppearance?schoolAppearanceStyle(school,institutionalAppearance):{}) } as React.CSSProperties
      }
    >
      <a className="skip-link" href="#workspace-main">Ir al contenido principal</a>
      <aside ref={sidebarRef} id="workspace-sidebar" className={`sidebar ${mobile ? "sidebar-open" : ""}`}>
        <div className={`brand ${!isPlatform&&school?'brand-institution':''}`}>
          {(isPlatform||!school)&&<Brand />}
          <button
            className="icon-button mobile-close"
            aria-label="Cerrar menú"
            onClick={() => setMobile(false)}
          >
            <X size={20} />
          </button>
        </div>
        {isPlatform ? (
          <div className="platform-context">
            <span className="row-icon">
              <ShieldCheck size={18} />
            </span>
            <div>
              <b>Plataforma MiCole</b>
              <small>Superadministración</small>
            </div>
          </div>
        ) : (
          school?<SchoolSidebarIdentity school={school} schools={availableSchools} support={support} kinderMode={kinderMode} onHome={()=>go('overview')} onChoose={id=>{setSchoolId(id);setStudentId('');}}/>:<div className="school-switcher"><small>No tienes una institución asignada para este rol.</small></div>
        )}
        <nav aria-label="Navegación principal">
          {kinderMode ? <>
            <div className="sidebar-label">TU JORNADA</div>
            {kinderNav.primary.map(renderNavItem)}
            {kinderNav.secondary.length > 0 && <details className="kinder-more-options" open={kinderNav.secondary.some(item => item.key === activeNavPage) || undefined}>
              <summary>Más opciones <ChevronDown size={16} /></summary>
              {navigationGroups(role).map(group => kinderNav.secondary.some(item => item.group === group) && <div key={group}><div className="sidebar-label">{group}</div>{kinderNav.secondary.filter(item => item.group === group).map(renderNavItem)}</div>)}
            </details>}
          </> : navigationGroups(role).map(
            (group) =>
              visibleNav.some((n) => n.group === group) && (
                <div key={group}>
                  <div className="sidebar-label">{group}</div>
                  {visibleNav.filter(n => n.group === group).map(renderNavItem)}
                </div>
              ),
          )}
        </nav>
        <div className="sidebar-bottom">
          <div className="school-year">
            <span className="live-dot" />
            <b>Gestión {today().slice(0, 4)}</b>
            <span>{roleNames[role]}</span>
          </div>
          {!isPlatform&&school?<div className="sidebar-platform-credit"><span>Con tecnología de</span><Brand linked={false} className="sidebar-credit-logo"/></div>:<small>MiCole · Cerca en cada paso</small>}
        </div>
      </aside>
      {mobile && (
        <div className="nav-dimmer" onClick={() => setMobile(false)} />
      )}
      <div className="workspace">
        <header className="topbar">
          <div className="top-left">
            <button
              ref={mobileTrigger}
              className="icon-button mobile-menu"
              aria-label="Abrir menú"
              aria-expanded={mobile}
              aria-controls="workspace-sidebar"
              onClick={() => setMobile(true)}
            >
              <Menu size={22} />
            </button>
            <span className="breadcrumb">
              Mi espacio <ChevronRight size={14} />
              <strong>{currentPageLabel}</strong>
            </span>
          </div>
          <div className="top-actions">
            <span className={`mode-badge ${liveMode ? "connected" : ""}`}>
              <span className="live-dot" />
              {liveMode ? (store.realtimeStatus === "connected" ? "Conectado" : store.realtimeStatus === "offline" ? "Reconectando…" : "Conectando…") : "Datos de prueba"}
            </span>
            {liveMode && (
              <button
                className="icon-button"
                title="Actualizar datos"
                onClick={() => {
                  void store.refresh();
                }}
              >
                <RefreshCw size={18} />
              </button>
            )}
            <button
              className="notification-button"
              aria-label="Notificaciones"
              onClick={() => {
                setNotifications(!notifications);
                setProfile(false);
              }}
            >
              <Bell size={20} />
              {unreadCount > 0 && (
                <i aria-hidden="true">{unreadCount > 9 ? "9+" : unreadCount}</i>
              )}
            </button>
            <div className="top-divider" />
            <button
              className="profile-button"
              aria-label="Menú de perfil"
              aria-expanded={profile}
              onClick={() => {
                setProfile(!profile);
                setNotifications(false);
              }}
            >
              <Avatar name={identity.name} />
              <span>
                <b>{identity.name}</b>
                <small>{roleNames[role]}</small>
              </span>
              <ChevronDown size={15} />
            </button>
          </div>
          {notifications && (
            <section className="floating-panel notifications">
              <div className="notifications-heading">
                <h3>
                  {isPlatform
                    ? "Notificaciones de plataforma"
                    : "Tu comunidad te cuenta"}
                </h3>
                {unreadCount > 0 && (
                  <button
                    className="text-button"
                    disabled={store.busy}
                    onClick={() => {
                      void act(
                        () => store.readNotification(),
                        "Notificaciones marcadas como leídas.",
                      );
                    }}
                  >
                    Marcar como leídas
                  </button>
                )}
              </div>
              {visibleNotifications.length ? (
                visibleNotifications.slice(0, 6).map((n) => (
                  <button
                    className={!n.readAt ? "unread" : ""}
                    key={n.id}
                    disabled={store.busy}
                    onClick={() => {
                      void act(async () => {
                        await store.readNotification(n.id);
                        if (role === "guardian" && n.studentId)
                          setStudentId(n.studentId);
                        if(isAnnouncementNotice(n.kind)&&role!=="student"){setNotifications(false);openAnnouncement(n.sourceId);}
                        else go(n.target);
                      }, "");
                    }}
                  >
                    <span className={`row-icon ${n.kind==='student_observation'?(n.title.startsWith('Reconocimiento')?'observation-notice-positive':'observation-notice-incident'):''}`}>
                      <AlertIcon notice={n} size={18}/>
                    </span>
                    <span>
                      <b>{n.title}</b>
                      <small>{n.body}</small>
                    </span>
                  </button>
                ))
              ) : (
                <p className="muted">
                  {locked
                    ? "Tus novedades de pagos aparecerán aquí."
                    : "Estás al día con tu comunidad."}
                </p>
              )}
            </section>
          )}
          {profile && (
            <section className="floating-panel profile-menu">
              <small>
                {liveMode
                  ? "Tus accesos autorizados"
                  : "Explorar roles · modo local"}
              </small>
              {support && (
                <button
                  disabled={supportBusy}
                  onClick={() => {
                    void exitSupport();
                  }}
                >
                  <ShieldCheck size={16} /> Volver a superadmin
                </button>
              )}
              {isPlatform && identity.canSupport && (
                <button onClick={() => go("support")}>
                  <Headset size={16} /> Pruebas y soporte
                </button>
              )}
              {identity.roles
                .filter((r) => !liveMode || !isPlatform || r === "superadmin")
                .map((r) => (
                  <button
                    key={r}
                    className={role === r ? "selected" : ""}
                    onClick={() => {
                      setRole(r);
                      if(publicDemo) setDemoRole(r);
                      go("overview");
                    }}
                  >
                    {roleNames[r]}
                    {role === r && <span>✓</span>}
                  </button>
                ))}
              {liveMode ? (
                <button
                  onClick={() => {
                    void (async () => {
                      const sid = sessionStorage.getItem(supportStorageKey);
                      if (sid) await rpc("end_support_session", { p_id: sid });
                      setSupportSession(null);
                      clearDrafts();
                      await supabase?.auth.signOut({ scope: "local" });
                    })().catch((e) =>
                      setNoticeError(
                        e instanceof Error
                          ? e.message
                          : "No se pudo cerrar sesión.",
                      ),
                    );
                  }}
                >
                  <LogOut size={16} />
                  Cerrar sesión
                </button>
              ) : (
                <><p>Datos de ejemplo guardados en este navegador.</p>{publicDemo&&<button onClick={()=>{void logoutDemo().catch(e=>setNoticeError(e.message));}}><LogOut size={16}/>Salir de la demo</button>}</>
              )}
            </section>
          )}
        </header>
        {publicDemo && <section className="public-demo-banner" aria-label="Controles de demostración"><div><b>Demo MiCole · Todo es ficticio</b><small>Cambios solo en este navegador. Los pagos y envíos se simulan. Utiliza datos de ejemplo.</small></div><div className="demo-banner-actions"><select aria-label="Rol de demostración" value={role} onChange={e=>{const next=e.target.value as Role;setDemoRole(next);setRole(next);setModal(null);go("overview");}}>{demoAccounts.map(a=><option key={a.role} value={a.role}>{a.label}</option>)}</select><Button variant="secondary" onClick={()=>setResetOpen(true)}>Restablecer demo</Button><Button variant="ghost" onClick={()=>{void logoutDemo().catch(e=>setNoticeError(e.message));}}>Salir</Button></div></section>}
        {identity.testing && <section className="public-demo-banner" aria-label="Institución de pruebas"><div><b>Institución de pruebas · Datos ficticios</b><small>Los cambios se guardan en este entorno de pruebas. Usa datos ficticios; los pagos registrados aquí no son cobros reales.</small></div></section>}
        {support && (
          <div
            className="support-banner"
            role="region"
            aria-label={support.mode === "test" ? "Sesión de pruebas" : "Sesión de soporte"}
          >
            <Headset size={20} />
            <div>
              <b>
                {support.mode === "test" ? "Pruebas" : "Soporte"} · {roleNames[role]}
                {liveMode ? ` · ${identity.name}` : " · datos de ejemplo"}
              </b>
              <small>
                {school?.name} · hasta{" "}
                {new Date(support.expiresAt).toLocaleTimeString("es-BO", {
                  timeZone: "America/La_Paz",
                  hour: "2-digit",
                  minute: "2-digit",
                })}{" "}
                · {support.reason}
                {paymentBypass && " · Revisión sin bloqueo por pagos"}
              </small>
            </div>
            {support.mode === "test" && <Button variant="secondary" disabled={supportBusy} onClick={() => void exitSupport("/app/support")}>Cambiar rol</Button>}
            <Button
              variant="secondary"
              disabled={supportBusy}
              onClick={() => {
                void exitSupport();
              }}
            >
              Volver a superadmin
            </Button>
          </div>
        )}
        <main id="workspace-main" tabIndex={-1} data-page={validPage} aria-labelledby="workspace-page-title" className={`main-content ${["timetables","promotion","bolivia","centralizers","schoolCalendar"].includes(validPage) ? "planning-page" : validPage === "studentAttendance" ? "attendance-page" : validPage === "gradebook" ? "gradebook-page" : validPage === "classrooms" && location.search.includes("classroom=") ? "classroom-page" : ""}`}>
          {ownsPageHeading && <h1 id="workspace-page-title" className="visually-hidden">{currentPageLabel}</h1>}
          {startupLocked&&validPage!=="credit"&&<div className="platform-startup-notice" role="status"><b>Crédito inicial pendiente de confirmación</b><p>Dirección debe completar el adelanto de Bs 500 para habilitar la institución. El importe se utilizará para cubrir licencias mensuales.</p></div>}
          {publicDemo && <details className="demo-tour"><summary>Qué puedes probar como {roleNames[role]}</summary><p>{role==="director"?"Crea aulas, inscribe un estudiante con su plan, registra un cobro y consulta los reportes. También puedes probar avisos con confirmación, formularios de inscripción, importación de calendarios, facturas e historial de consultas.":role==="teacher"?"Explora tus aulas, publica una tarea y revisa las entregas. Publica un aviso obligatorio y cambia a Familia para aceptarlo; al volver podrás ver el reporte de confirmaciones.":role==="guardian"?"Consulta las tareas, la agenda y las libretas. Prueba la revisión de una tarea, un permiso o un pago simulado.":"Consulta las tareas de Sofía, escribe una respuesta y entrégala. Luego cambia a Docente para revisar tu entrega."}</p><div className="demo-tour-links">{(role==="director"?[["students","Estudiantes"],["cash","Caja y cobros"],["announcements","Avisos y confirmaciones"],["sites","Sedes"],["admissionForms","Ficha de inscripción"],["calendarImport","Calendario anual"],["invoices","Facturas"],["viewHistory","Historial de consultas"],["reports","Reportes"]]:role==="teacher"?[["assignments","Tareas y entregas"],["announcements","Avisos y confirmaciones"],["care","Cuidados diarios"],["gradebook","Evaluación"],["viewHistory","Historial de consultas"]]:role==="guardian"?[["family","Mis hijos"],["calendar","Agenda"],["gradebook","Libretas"],["cash","Pagos"]]:[["assignments","Tareas y entregas"],["calendar","Agenda"]]).filter(([key])=>key!=="care"||careAvailable).map(([key,label])=><button key={key} onClick={()=>go(key)}>{label}</button>)}</div></details>}
          {resetOpen && <section className="panel" role="alert"><h2>¿Restablecer los datos de la demo?</h2><p>Se borrarán tus cambios locales y volverán los ejemplos iniciales. Los datos de la plataforma real no se modifican.</p><div className="demo-reset-actions"><Button onClick={()=>{store.reset();setResetOpen(false);setModal(null);go("overview");setToast("Demo restablecida. Puedes empezar de nuevo.");}}>Sí, restablecer</Button><Button variant="secondary" onClick={()=>setResetOpen(false)}>Conservar mis pruebas</Button></div></section>}
          <div className="view-top">
            <div>
              <div className="eyebrow">
                {isPlatform ? "PLATAFORMA MICOLE" : school?.name || "MICOLE"}
              </div>
              <h1 id={ownsPageHeading ? undefined : "workspace-page-title"}>
                {validPage === "overview"
                  ? isPlatform
                    ? "Resumen de plataforma"
                    : role === 'director' ? 'Tablero de Dirección' : role === 'teacher' ? 'Mi jornada docente' : role === 'scheduler' ? 'Gestión de Secretaría' : "Tu día, de un vistazo"
                  : currentPageLabel}
              </h1>
              {!["overview", "students"].includes(validPage) && <p>{validPage === "studentAttendance"
                ? role === "guardian" ? "Consulta el historial de asistencia." :
                  role === "director" ? "Consulta la asistencia y sus justificativos." : "Revisa los permisos, pasa lista y confirma al terminar."
                : pageDescriptions[validPage] || "Tu espacio en MiCole."}</p>}
            </div>
            <div className="page-date">
              <CalendarDays size={17} />
              <span>
                {new Date(`${today()}T12:00:00`).toLocaleDateString("es-BO", {
                  day: "numeric",
                  month: "long",
                  year: "numeric",
                })}
              </span>
            </div>
          </div>
          {role === "guardian" && students.length > 0 && (
            <div className="child-switcher">
              <Heart size={18} />
              <label>
                Estás acompañando a{" "}
                <select
                  aria-label="Mi hijo"
                  value={student?.id || ""}
                  onChange={(e) => setStudentId(e.target.value)}
                >
                  {students.map((s) => (
                    <option value={s.id} key={s.id}>
                      {s.firstName} {s.lastName}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          )}
          {(store.error || noticeError) && (
            <div className="message error" role="alert">
              <span>{noticeError || store.error}</span>
              <Button
                variant="ghost"
                onClick={() => {
                  setNoticeError("");
                  void store.refresh();
                }}
              >
                Reintentar
              </Button>
            </div>
          )}
          {studentLocked && <div className="access-banner" role="status"><LockKeyhole size={24} /><p>{store.data.studentPortalAccess?.message}</p></div>}
          {locked && (
            <div className="access-banner">
              <LockKeyhole size={24} />
              <div>
                <b>Tu agenda está en pausa</b>
                <p>{access.reason} Tus pagos siguen disponibles.</p>
              </div>
            </div>
          )}
          {role === "guardian" && student && !student.profileComplete && (
            <div className="message warn">
              <span>
                Completa la ficha de salud y los contactos de emergencia de{" "}
                {student.firstName}.
              </span>
              <Button
                variant="secondary"
                onClick={() => open("profile", student)}
              >
                Completar ficha
              </Button>
            </div>
          )}
          {(!liveMode || !store.error) && (
            <div className="workspace-page" key={`${validPage}-${school?.id || "platform"}-${identity.id}`}>
              <FeatureBoundary
                key={role}
                label={currentPageLabel || "este módulo"}
                variant={routeSkeletonVariant(validPage)}
              >
              {validPage==='overview'&&institutionalAppearance&&school&&<section className="institution-welcome">{school.bannerUrl&&<img src={school.bannerUrl} alt=""/>}<div><span>{school.siteName||school.name}</span><h2>{institutionalAppearance.welcome||`Bienvenidos a ${school.name}`}</h2><p>{institutionalAppearance.tagline}</p></div></section>}
              {validPage === "overview" && isPlatform && (
                <PlatformOverview {...props} store={platformOverviewStore(store)} />
              )}
              {validPage === "support" && isPlatform && (
                <PlatformSupport
                  key={schoolId}
                  initialSchoolId={schoolId === "s1" ? undefined : schoolId}
                  {...props}
                  onStart={startSupport}
                  onTest={startTest}
                />
              )}
              {validPage === 'overview' && liveMode && role === 'teacher' && <TeacherHome {...props}/>}
              {validPage === 'overview' && role === 'scheduler' && <SecretaryHome {...props}/>}
              {validPage === 'overview' && liveMode && role === 'director' && <InstitutionDashboard {...props}/>}
              {validPage === "overview" && role === "student" && <StudentOverview {...props} /> }
              {validPage === "overview" && !isPlatform && role !== "student" && (!liveMode || role !== "director" && role !== "teacher" && role !== "scheduler") && (
                <Overview
                  data={store.data}
                  school={school}
                  role={role}
                  students={students}
                  name={identity.name}
                  identity={identity}
                  student={student}
                  go={go}
                  open={open}
                />
              )}
              {["schools", "students", "teachers"].includes(
                validPage,
              ) && (
                <Directory
                  key={`${validPage}-${school?.id}`}
                  page={validPage}
                  {...props}
                />
              )}
              {["payments", "platform"].includes(validPage) && (
                <Payments {...props} platform={validPage === "platform"} />
              )}
              {showSchoolAgenda && <SchoolAgenda {...props} initialTab={validPage === "journal" ? "reports" : validPage}/>}
              {!showSchoolAgenda && [
                "journal",
                "calendar",
                "announcements",
                "messages",
                "requests",
                "grades",
              ].includes(validPage) && (
                <Community
                  key={`${validPage}-${school?.id}`}
                  page={validPage}
                  {...props}
                />
              )}
              {validPage === "care" && <Care key={`${school?.id}-${student?.id}`} {...props} />}
              {validPage === "gradebook" && <Gradebook key={`${school?.id}-${student?.id}`} {...props} />}
              {validPage === "years" && <Years key={`${school?.id}-${student?.id}`} {...props} />}
              {validPage === "sites" && <InstitutionSites {...props} onIdentityChanged={refreshIdentity} onChoose={id=>{setSchoolId(id);setStudentId("");go("overview");}}/>}
              {["admissionForms","calendarImport"].includes(validPage) && <DocumentImports key={`${school?.id}:${validPage}`} {...props} documentKind={validPage==="admissionForms"?"form":"calendar"}/>}
              {["staffAttendance","staffPayroll"].includes(validPage) && <StaffWorkspaceScreen key={`${school?.id}:${validPage}`} {...props} view={validPage as "staffAttendance"|"staffPayroll"}/>}
              {validPage === 'settings' && liveMode && role === 'director' && school && <AcademicAdministration {...props}/>}
              {validPage === "onboarding" && <Onboarding {...props} />}
              {validPage === "classrooms" && <ClassroomEntry {...props}/>}
              {validPage === "studentRecord" && <StudentRecord {...props}/>}
              {validPage === "notificationTests" && <NotificationTests {...props}/>}
              {["bolivia","centralizers"].includes(validPage) && <BoliviaSchool key={`${school?.id}:${validPage}`} {...props} initialTab={validPage === "centralizers" ? "records" : "summary"}/>}
              {validPage === "schoolCalendar" && <SchoolCalendar key={school?.id} schoolId={school?.id} role={role} expandedByDefault/>}
              {validPage === "timetables" && <Timetables key={`${school?.id}:${role}`} {...props}/>}
              {validPage === "promotion" && <AnnualPromotion key={school?.id} {...props}/>}
              {validPage === "interviews" && !showSchoolAgenda && <Interviews key={`${school?.id}:${student?.id}:${role}`} {...props}/>}
              {validPage === "studentAttendance" && <StudentAttendance key={`${school?.id}-${student?.id}-${role}`} {...props} showTitle={false} />}
              {validPage === "subjects" && (familyRole ? <FamilySubjects key={`${school?.id}-${student?.id}`} {...props}/> : <Subjects key={`${school?.id}-${student?.id}`} {...props} />)}
              {validPage === "assignments" && <Assignments key={`${school?.id}-${student?.id}`} {...props} />}
              {validPage === "cash" && <Collections key={`${school?.id}-${student?.id}`} {...props} />}
              {validPage === "invoices" && <Invoices key={`${school?.id}-${student?.id}`} {...props} />}
              {validPage === "materials" && (familyRole
                ? <FamilySubjects key={`${school?.id}:${student?.id}`} {...props} initialCourseMaterials/>
                : <LearningRequests key={`${school?.id}-${student?.id}-materials`} page="materials" {...props} />)}
              {validPage === "activities" && <LearningRequests key={`${school?.id}-${student?.id}-activities`} page="activities" {...props} />}
              {validPage === "family" && <Family {...props} />}
              {validPage === "settings" &&
                (isPlatform ? <PlatformSettings schools={store.data.schools} /> : <Settings {...props} />)}
              {["institutionRequests", "audit"].includes(validPage) && (
                <PlatformOperations page={validPage} {...props} />
              )}
              {validPage === "credit" && (identity.testing ? <section className="message info"><h2>Crédito MiCole · Pruebas</h2><p>Esta institución está habilitada para pruebas sin pago inicial. No se emiten cargos de licencias ni se genera crédito real. Las mensualidades ficticias de alumnos se prueban desde Caja y Pagos.</p></section> : <PlatformCreditPanel schoolId={role==="superadmin"?undefined:school?.id} schools={store.data.schools} store={store}/>)}
              {validPage === "demoRequests" && <DemoRequests {...props}/>}
              {validPage === "gallery" && <Gallery {...props} />}
              <ContentAreaTracker key={`${role}:${school?.id}:${student?.id}:${validPage}`} page={validPage==="journal"?"daily":validPage} studentId={student?.id} enabled={["guardian","student"].includes(role)&&!locked&&!studentLocked&&!needsProfile}/>
              {validPage==='viewHistory'&&<ViewHistory {...props}/>}
              {validPage === "reports" && ["superadmin", "director"].includes(role) && <Reports {...props} />}
              {validPage === "whatsapp" && whatsappEnabled && school && <SchoolWhatsApp key={school.id} {...props} />}
              {validPage === "schoolMetrics" && isPlatform && <SchoolMetrics {...props} />}
              {validPage==='identityStudio'&&role==='director'&&school?.appearance&&<InstitutionStudio key={school.id} {...props}/>}
              {validPage==='enrollment'&&school&&['director','teacher','scheduler'].includes(role)&&<VirtualEnrollment key={school.id} {...props}/>}
              {validPage==='credentials'&&role==='director'&&school?.appearance&&<SchoolCredentials key={school.id} {...props}/>}
              {!school && !isPlatform && validPage !== "schools" && (
                <div className="soft-note">
                  {role === "superadmin"
                    ? "Crea tu primera institución para comenzar."
                    : "No tienes una institución disponible para este rol."}
                </div>
              )}
              </FeatureBoundary>
            </div>
          )}
        </main>
        <footer className="footer">
          <span>
            <GraduationCap size={15} /> MiCole · Conectando pequeños mundos
          </span>
          <span>
            {liveMode
              ? "MiCole · Acceso protegido"
              : publicDemo ? "Demo local · datos ficticios" : isPlatform ? "Entorno local · configura Supabase para compartir datos" : "Entorno local · datos de prueba"}
          </span>
        </footer>
      </div>
      <AnnouncementGate key={`announcements:${identity.id}:${identity.support?.id||''}:${role}:${school?.id||''}`} identity={identity} role={role} schoolId={school?.id} store={store} onPaymentOpen={id=>{setStudentId(id);go("payments");}}/>
      {!modal && <DirectorAssistant
        key={`assistant:${identity.id}:${identity.support?.id||""}:${role}:${isPlatform?"platform":school?.id||"none"}`}
        context={{userId:identity.id,role,schoolId:isPlatform?undefined:school?.id,page:validPage}}
        schoolName={school?.name}
        availableActions={(Object.keys(guideActions) as GuideAction[]).filter(id=>{
          const action=guideActions[id];
          if("page" in action)return navItems.some(n=>n.key===action.page);
          const page={student:"students",teacher:"teachers",classroom:"classrooms",announcement:"announcements"}[action.form];
          return navItems.some(n=>n.key===page)&&(role==="director"||role==="teacher"&&action.form==="announcement");
        })}
        onAction={id=>{const action=guideActions[id];if("page" in action){if(navItems.some(n=>n.key===action.page))go(action.page);}else if(role==="director"||role==="teacher"&&action.form==="announcement")open(action.form);}}
        onRefresh={async()=>{await store.refresh();}}
        onPublishDemo={async proposal=>{
          if(liveMode||role!=="director"||proposal.schoolId!==school?.id)throw Error("Esta publicación de demostración no está disponible en este panel.");
          await store.save("announcements",{id:proposal.id,schoolId:proposal.schoolId,title:proposal.payload.title,content:proposal.payload.content,audience:proposal.payload.audience,classroomId:"",category:"general",requiresAcknowledgment:false,remindHourly:false,urgent:false,targetStudentIds:[],targeted:false,createdBy:identity.id,createdAt:new Date().toISOString()});
        }}
      />}
      {modal?.type === "studentLogin" && <StudentLoginModal {...props} id={modal.id} onClose={() => setModal(null)} /> }
      {modal?.type === "emergency" && <StudentEmergency student={store.data.students.find(s=>s.id===modal.id)} onClose={()=>setModal(null)}/>}
      {modal?.type === "intake" && (
        <FamilyIntakeModal
          {...props}
          id={modal.id}
          onClose={() => setModal(null)}
        />
      )}
      {modal?.type === "documents" && (
        <DocumentModal
          {...props}
          id={modal.id}
          onClose={() => setModal(null)}
        />
      )}
      {modal && !["intake", "documents", "studentLogin", "emergency"].includes(modal.type) && (
        <FeatureBoundary key={`${modal.type}-${modal.id}`} label="el formulario" variant="form">
          <Suspense fallback={<Modal title="Preparando formulario" onClose={() => setModal(null)} onSubmit={event => event.preventDefault()} submitDisabled>
            <PageSkeleton variant="form" compact label="Preparando formulario…" />
          </Modal>}>
            <WorkspaceModal
              type={modal.type}
              id={modal.id}
              {...props}
              onClose={() => setModal(null)}
              onSuccess={(message) => {
                setModal(null);
                setToast(message);
              }}
            />
          </Suspense>
        </FeatureBoundary>
      )}
      {toast && (
        <div className="toast" role="status">
          <ShieldCheck size={19} />
          <span>{toast}</span>
          <button
            className="icon-button"
            aria-label="Cerrar aviso"
            onClick={() => setToast("")}
          >
            <X size={17} />
          </button>
        </div>
      )}
    </div></SchoolDocumentContext.Provider>
  );
}
