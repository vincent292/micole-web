import { useEffect, useId, useRef, useState } from "react";
import {
  ChevronDown,
  Download,
  FileUp,
  Settings2,
  Users,
} from "lucide-react";

export interface SecondaryActionsMenuProps {
  canManage: boolean;
  campaignOpen: boolean;
  hasDrafts: boolean;
  busy?: boolean;
  onImport: () => void;
  onPrepareClass: () => void;
  onScrollToBulkQr: () => void;
  onToggleSetup: () => void;
}

export function SecondaryActionsMenu({
  canManage,
  campaignOpen,
  hasDrafts,
  busy = false,
  onImport,
  onPrepareClass,
  onScrollToBulkQr,
  onToggleSetup,
}: SecondaryActionsMenuProps) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuId = useId();

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (
        event.target instanceof Node &&
        !wrapRef.current?.contains(event.target)
      ) {
        setOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const choose = (action: () => void) => {
    setOpen(false);
    action();
  };

  return (
    <div className="enrollment-more-menu" ref={wrapRef}>
      <button
        ref={triggerRef}
        type="button"
        className="btn btn-secondary enrollment-more-trigger"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        disabled={busy}
        onClick={() => setOpen((v) => !v)}
      >
        <span>Más operaciones</span>
        <ChevronDown size={16} aria-hidden="true" />
      </button>

      {open && (
        <div
          id={menuId}
          role="menu"
          className="enrollment-more-dropdown"
          aria-label="Operaciones secundarias de inscripciones"
        >
          {canManage && (
            <button
              type="button"
              role="menuitem"
              disabled={busy || !campaignOpen}
              onClick={() => choose(onImport)}
            >
              <FileUp size={16} aria-hidden="true" />
              <span>Importar Excel o PDF</span>
            </button>
          )}
          <button
            type="button"
            role="menuitem"
            disabled={busy || !campaignOpen}
            onClick={() => choose(onPrepareClass)}
          >
            <Users size={16} aria-hidden="true" />
            <span>Preparar reinscripciones del aula</span>
          </button>
          <button
            type="button"
            role="menuitem"
            disabled={busy || !hasDrafts}
            onClick={() => choose(onScrollToBulkQr)}
          >
            <Download size={16} aria-hidden="true" />
            <span>Descargar fichas QR</span>
          </button>
          {canManage && (
            <button
              type="button"
              role="menuitem"
              disabled={busy}
              onClick={() => choose(onToggleSetup)}
            >
              <Settings2 size={16} aria-hidden="true" />
              <span>Configurar campaña</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
}
