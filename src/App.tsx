import "./demo.css";
import {useSearchMetadata} from "./lib/useSearchMetadata";
import { publicDemo, publicDemoUrl } from "./lib/demo-config";
import { lazy, Suspense, useEffect, useRef } from "react";
import { Link, Navigate, useLocation } from "react-router-dom";
import { Brand } from "./components/Brand";
import {
  PublicPageSkeleton,
  WorkspaceShellSkeleton,
  routeSkeletonVariant,
} from "./components/PageSkeleton";
const DemoAccess = lazy(() =>
  import("./features/public/DemoAccess").then((module) => ({
    default: module.DemoAccess,
  })),
);
const Landing = lazy(() =>
  import("./features/public/Landing").then((module) => ({
    default: module.Landing,
  })),
);
const FamilyIntakePage = lazy(() =>
  import("./features/public/FamilyIntakePage").then((module) => ({
    default: module.FamilyIntakePage,
  })),
);
const PaymentLinkPage = lazy(() => import("./features/public/PaymentLinkPage").then(module => ({ default: module.PaymentLinkPage })));
const RegistrationPage = lazy(() => import('./features/public/RegistrationPage').then(module=>({default:module.RegistrationPage})));
const WorkspaceApp = lazy(() => import("./WorkspaceApp"));
const InstitutionPage = lazy(() => import("./features/public/InstitutionPage").then(module => ({ default: module.InstitutionPage })));
const PrivacyPolicyPage = lazy(() => import("./features/public/LegalPages").then(module => ({ default: module.PrivacyPolicyPage })));
const TermsPage = lazy(() => import("./features/public/LegalPages").then(module => ({ default: module.TermsPage })));
const AccountDeletionPage = lazy(() => import("./features/public/LegalPages").then(module => ({ default: module.AccountDeletionPage })));
const SupportPage = lazy(() => import("./features/public/LegalPages").then(module => ({ default: module.SupportPage })));
const legacyPages = new Set([
  "overview",
  "schools",
  "students",
  "teachers",
  "classrooms",
  "family",
  "payments", "cash", "invoices", "activities",
  "platform",
  "reports",
  "journal",
  "calendar",
  "announcements",
  "messages",
  "requests",
  "grades",
  "gallery",
  "materials",
  "settings",
  "institutionRequests",
  "audit",
]);
export default function App() {
  useSearchMetadata();
  const location = useLocation();
  if (publicDemo && ["/", "/demo", "/login"].includes(location.pathname)) return <Suspense fallback={<PublicPageSkeleton variant="card" label="Cargando demostración…" />}><DemoAccess /></Suspense>;
  if (!publicDemo && location.pathname === "/demo") return <DemoRedirect />;
  if (location.pathname === "/") {
    if (
      location.hash.includes("access_token=") ||
      new URLSearchParams(location.search).has("code")
    )
      return (
        <Navigate
          to={`/auth/callback${location.search}${location.hash}`}
          replace
        />
      );
    return <Suspense fallback={<PublicPageSkeleton variant="landing" label="Cargando MiCole…" />}><Landing /></Suspense>;
  }
  if (location.pathname === "/privacidad" || location.pathname === "/privacy-policy") return <Suspense fallback={<PublicPageSkeleton variant="document" label="Cargando política de privacidad…" />}><PrivacyPolicyPage /></Suspense>;
  if (location.pathname === "/terminos" || location.pathname === "/terms") return <Suspense fallback={<PublicPageSkeleton variant="document" label="Cargando términos de uso…" />}><TermsPage /></Suspense>;
  if (location.pathname === "/eliminar-cuenta" || location.pathname === "/delete-account") return <Suspense fallback={<PublicPageSkeleton variant="document" label="Cargando eliminación de cuenta…" />}><AccountDeletionPage /></Suspense>;
  if (location.pathname === "/soporte" || location.pathname === "/support") return <Suspense fallback={<PublicPageSkeleton variant="document" label="Cargando soporte…" />}><SupportPage /></Suspense>;
  if (location.pathname.startsWith("/pago/")) return <Suspense fallback={<PublicPageSkeleton variant="card" label="Cargando pago…" />}><PaymentLinkPage /></Suspense>;
  if (location.pathname.startsWith('/matricula/')) return <Suspense fallback={<PublicPageSkeleton variant="card" label="Preparando inscripción…" />}><RegistrationPage/></Suspense>;
  if (location.pathname.startsWith("/instituciones/")) return <Suspense fallback={<PublicPageSkeleton variant="landing" label="Preparando la institución…" />}><InstitutionPage /></Suspense>;
  if (location.pathname.startsWith("/inscripcion/"))
    return (
      <Suspense
        fallback={
          <PublicPageSkeleton variant="card" label="Preparando la ficha…" />
        }
      >
        <FamilyIntakePage />
      </Suspense>
    );
  if (legacyPages.has(location.pathname.split("/")[1]))
    return (
      <Navigate to={`/app${location.pathname}${location.search}`} replace />
    );
  if (
    location.pathname === "/app" ||
    location.pathname.startsWith("/app/") ||
    location.pathname === "/login" ||
    location.pathname === "/auth/callback" ||
    location.pathname.startsWith("/invite/")
  )
    return (
      <Suspense
        fallback={
          location.pathname.startsWith("/app") ? (
            <WorkspaceShellSkeleton
              label="Preparando tu espacio MiCole…"
              variant={routeSkeletonVariant(location.pathname)}
            />
          ) : (
            <PublicPageSkeleton
              variant="card"
              label="Preparando tu espacio MiCole…"
            />
          )
        }
      >
        <WorkspaceApp />
      </Suspense>
    );
  return (
    <main className="not-found">
      <Brand />
      <h1>Este camino no llega a tu cole.</h1>
      <p>La página que buscas no está disponible.</p>
      <Link to="/" className="btn btn-primary">
        Volver al inicio
      </Link>
    </main>
  );
}

function DemoRedirect() {
  const started=useRef(false);
  const valid=/^https:\/\//.test(publicDemoUrl);
  useEffect(()=>{if(valid&&!started.current){started.current=true;window.location.replace(publicDemoUrl);}},[valid]);
  return <main className="loading-screen"><Brand/><h1>Demostración de MiCole</h1><p>Abriendo el acceso privado a la demo…</p>{valid?<a className="btn btn-primary" href={publicDemoUrl}>Abrir demo</a>:<Link className="btn btn-primary" to="/">Volver a MiCole</Link>}</main>;
}
