import { Component, Suspense, type ReactNode } from "react";
import { Button } from "./UI";
import { PageSkeleton, type PageSkeletonVariant } from "./PageSkeleton";

class FeatureErrorBoundary extends Component<
  { children: ReactNode; fallback: ReactNode },
  { failed: boolean }
> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

/** Keep the workspace shell usable while a feature loads or fails to load. */
export function FeatureBoundary({
  children,
  label,
  variant = "cards",
}: {
  children: ReactNode;
  label: string;
  variant?: PageSkeletonVariant;
}) {
  return (
    <FeatureErrorBoundary
      fallback={
        <section className="panel" role="alert">
          <h2>No pudimos abrir {label}</h2>
          <p>Recarga esta página para volver a intentarlo.</p>
          <Button variant="secondary" onClick={() => window.location.reload()}>
            Recargar página
          </Button>
        </section>
      }
    >
      <Suspense
        fallback={
          <PageSkeleton variant={variant} label={`Cargando ${label}…`} />
        }
      >
        {children}
      </Suspense>
    </FeatureErrorBoundary>
  );
}
