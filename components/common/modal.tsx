"use client";

import { useEffect, useLayoutEffect, useId, useRef, useState, type CSSProperties, type ReactNode, type RefObject } from "react";
import { createPortal } from "react-dom";
import { usePortalRoot } from "./portal-root";

/**
 * Shared accessible modal.
 *
 * - Portalled to <body>, so stacking never depends on where it is rendered.
 *   Modals opened later sit above earlier ones; toasts (z 2000) sit above all.
 * - role="dialog" + aria-modal, labelled by `title`/`labelledBy`/`ariaLabel`.
 * - Escape closes the top-most modal only; backdrop click closes (opt-out).
 * - Focus moves to the dialog (or initialFocusRef / [data-autofocus]), is
 *   trapped while open, and is restored after.
 * - Body scroll is locked while any modal is open.
 * - On phones it opens as a bottom sheet (align="center"), lifted above the
 *   on-screen keyboard so inputs and the main button stay visible.
 */

const stack: string[] = [];
let scrollLocks = 0;
let savedOverflow = "";

function lockScroll(doc: Document) {
  if (scrollLocks++ === 0) {
    savedOverflow = doc.body.style.overflow;
    doc.body.style.overflow = "hidden";
  }
}
function unlockScroll(doc: Document) {
  if (--scrollLocks === 0) doc.body.style.overflow = savedOverflow;
}

const FOCUSABLE =
  'a[href], button:enabled, textarea:enabled, input:enabled:not([type="hidden"]), select:enabled, [tabindex]:not([tabindex="-1"])';

export interface ModalProps {
  onClose: () => void;
  children: ReactNode;
  /** Accessible name when there is no visible heading with `labelledBy`. */
  ariaLabel?: string;
  /** id of the visible heading that names the dialog. */
  labelledBy?: string;
  /** Classes for the dialog panel (width, radius, overflow…). */
  className?: string;
  /** Close on backdrop click (default true). Disable for in-progress/irreversible steps. */
  closeOnBackdrop?: boolean;
  /** Close on Escape (default true). */
  closeOnEscape?: boolean;
  /** Element to focus first; defaults to the first focusable element. */
  initialFocusRef?: RefObject<HTMLElement | null>;
  /** Small screens: "center" opens as a bottom sheet, "top" pins to the top. */
  align?: "center" | "top";
}

/** Height of the on-screen keyboard (visual viewport inset), 0 when closed. */
function useKeyboardInset(active: boolean): number {
  const [inset, setInset] = useState(0);
  useEffect(() => {
    const vv = typeof window !== "undefined" ? window.visualViewport : null;
    if (!active || !vv) return;
    // Phones only: on desktop a pinch-zoom also shrinks the visual viewport.
    const update = () =>
      setInset((window.innerWidth < 640 || window.matchMedia("(pointer: coarse)").matches) && vv.scale === 1 ? Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop)) : 0);
    update();
    vv.addEventListener("resize", update);
    vv.addEventListener("scroll", update);
    return () => {
      vv.removeEventListener("resize", update);
      vv.removeEventListener("scroll", update);
    };
  }, [active]);
  return inset;
}

export function Modal({
  onClose,
  children,
  ariaLabel,
  labelledBy,
  className = "sw-surface w-full max-w-sm rounded-xl border border-(--sw-line) max-h-full overflow-y-auto",
  closeOnBackdrop = true,
  closeOnEscape = true,
  initialFocusRef,
  align = "center",
}: ModalProps) {
  const id = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const escapeEnabled = useRef(closeOnEscape);
  const onCloseRef = useRef(onClose);
  useLayoutEffect(() => {
    escapeEnabled.current = closeOnEscape;
    onCloseRef.current = onClose;
  }, [closeOnEscape, onClose]);
  const [mounted, setMounted] = useState(false);
  const portalRoot = usePortalRoot();
  const sheet = align === "center";
  const keyboardInset = useKeyboardInset(mounted && sheet);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!mounted) return;
    // The document the dialog lives in (not always the global one, e.g. in an iframe).
    const doc = panelRef.current?.ownerDocument ?? document;
    const previouslyFocused = doc.activeElement as HTMLElement | null;
    stack.push(id);
    lockScroll(doc);

    // Focus the dialog itself unless something asks for focus (initialFocusRef,
    // data-autofocus, or a React autoFocus input that already took it), so
    // opening a sheet doesn't light up its close button.
    const alreadyInside = !!panelRef.current?.contains(doc.activeElement);
    if (!alreadyInside || initialFocusRef?.current) {
      const focusTarget =
        initialFocusRef?.current ||
        panelRef.current?.querySelector<HTMLElement>("[data-autofocus]") ||
        panelRef.current;
      focusTarget?.focus({ preventScroll: true });
    }

    function onKeyDown(e: KeyboardEvent) {
      if (stack[stack.length - 1] !== id) return;
      if (e.key === "Escape" && escapeEnabled.current) {
        e.stopPropagation();
        onCloseRef.current();
        return;
      }
      if (e.key === "Tab" && panelRef.current) {
        const nodes = Array.from(panelRef.current.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
          (el) => el.tabIndex >= 0 && (el.offsetParent !== null || el === doc.activeElement)
        );
        if (nodes.length === 0) {
          e.preventDefault();
          panelRef.current.focus();
          return;
        }
        const first = nodes[0];
        const last = nodes[nodes.length - 1];
        const active = doc.activeElement;
        if (active === panelRef.current || !panelRef.current.contains(active)) {
          e.preventDefault();
          (e.shiftKey ? last : first).focus();
          return;
        }
        if (e.shiftKey && active === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && (active === last || !panelRef.current.contains(active))) {
          e.preventDefault();
          first.focus();
        }
      }
    }
    doc.addEventListener("keydown", onKeyDown);

    return () => {
      doc.removeEventListener("keydown", onKeyDown);
      const idx = stack.lastIndexOf(id);
      if (idx >= 0) stack.splice(idx, 1);
      unlockScroll(doc);
      if (previouslyFocused && doc.contains(previouslyFocused)) {
        previouslyFocused.focus({ preventScroll: true });
      }
    };
    // Run once per open; handlers read the latest props through refs/closure flags.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mounted, id]);

  useLayoutEffect(() => {
    const panel = panelRef.current;
    if (!keyboardInset || !panel || stack.at(-1) !== id) return;
    const focused = panel.ownerDocument.activeElement;
    if (focused && focused !== panel && panel.contains(focused)) {
      focused.scrollIntoView({ block: "nearest", inline: "nearest" });
    }
  }, [id, keyboardInset]);

  if (!mounted || !portalRoot) return null;

  return createPortal(
    <div
      className={`ob-modal-backdrop fixed inset-0 z-1000 flex justify-center bg-black/50 backdrop-blur-xs p-3 ${
        align === "top" ? "items-start sm:items-center pt-[max(0.75rem,env(safe-area-inset-top))]" : "items-center ob-sheet-host"
      }`}
      style={keyboardInset ? ({ "--ob-kb": `${keyboardInset}px`, paddingBottom: keyboardInset } as CSSProperties) : undefined}
      onMouseDown={(e) => {
        if (closeOnBackdrop && e.target === e.currentTarget) onCloseRef.current();
      }}
    >
      <div
        ref={panelRef}
        style={keyboardInset ? { maxHeight: "100%" } : undefined}
        role="dialog"
        aria-modal="true"
        aria-label={labelledBy ? undefined : ariaLabel}
        aria-labelledby={labelledBy}
        tabIndex={-1}
        className={`ob-modal-panel outline-hidden ${sheet ? "ob-sheet" : ""} ${className}`}
      >
        {children}
      </div>
    </div>,
    portalRoot
  );
}
