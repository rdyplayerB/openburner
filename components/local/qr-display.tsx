"use client";

import { useState, useEffect } from "react";
import { Copy, Check, X, Loader2, Nfc, CheckCircle2, AlertTriangle, RefreshCw } from "lucide-react";
import { Modal } from "@/components/common/modal";
import type { PairingStage } from "@/hooks/use-gateway-pairing";

interface QRDisplayProps {
  qrCodeDataURL: string | null;
  execURL: string | null;
  stage: PairingStage;
  error?: string | null;
  onClose: () => void;
  /** Retry the card read (same session) or re-pair. */
  onRetry?: () => void;
  /** Throw away this QR/session and generate a new one. */
  onRegenerate?: () => void;
}

const STEPS: { key: "scan" | "tap" | "done"; title: string; hint: string }[] = [
  { key: "scan", title: "Scan with your phone", hint: "Point your phone's camera at the code and open the link." },
  { key: "tap", title: "Tap your Burner to the phone", hint: "Keep the HaLo Gateway page open. Hold the card flat until it reads." },
  { key: "done", title: "Your wallet opens here", hint: "Keep the phone nearby. You'll tap again to sign." },
];

function stepState(stage: PairingStage, key: "scan" | "tap" | "done"): "todo" | "active" | "done" {
  const order = { scan: 0, tap: 1, done: 2 } as const;
  const current = stage === "done" ? 2 : stage === "phone-connected" ? 1 : 0;
  if (order[key] < current) return "done";
  if (order[key] === current) return stage === "done" ? "done" : "active";
  return "todo";
}

const STATUS: Partial<Record<PairingStage, string>> = {
  starting: "Creating your pairing code…",
  "waiting-phone": "Waiting for your phone…",
  "phone-connected": "Phone connected. Tap your card to it.",
  done: "Card read. Opening your wallet…",
};

function CopyPairingLink({ url }: { url: string }) {
  const [status, setStatus] = useState<"idle" | "copying" | "copied" | "blocked">("idle");
  useEffect(() => {
    if (status !== "copied") return;
    const timer = setTimeout(() => setStatus("idle"), 2500);
    return () => clearTimeout(timer);
  }, [status]);

  async function copy() {
    setStatus("copying");
    try {
      await navigator.clipboard.writeText(url);
      setStatus("copied");
    } catch {
      setStatus("blocked");
    }
  }

  return (
    <>
      <button onClick={copy} disabled={status === "copying"} className="sw-link min-h-11 text-sm inline-flex items-center gap-1.5" aria-live="polite">
        {status === "copied" ? <Check className="w-4 h-4" aria-hidden="true" /> : <Copy className="w-4 h-4" aria-hidden="true" />}
        {status === "copied" ? "Copied" : "Copy link"}
      </button>
      {status === "blocked" && <p role="alert" className="order-last w-full text-center text-xs text-(--sw-down)">Copy blocked. Scan the code instead.</p>}
    </>
  );
}

export function QRDisplay({ qrCodeDataURL, execURL, stage, error, onClose, onRetry, onRegenerate }: QRDisplayProps) {
  if (stage === "error") {
    return (
      <Modal onClose={onClose} labelledBy="qr-error-title" closeOnBackdrop={false}>
        <div className="p-6 text-center">
          <AlertTriangle className="mx-auto mb-4 text-(--sw-down) w-8 h-8" aria-hidden="true" />
          <h2 id="qr-error-title" className="text-xl font-bold tracking-tight">Couldn’t connect</h2>
          <p role="alert" className="mt-2 mb-5 text-sm text-(--sw-ink-soft)">
            {error || "Check your connection and try again."}
          </p>
          <button onClick={onRetry} className="sw-btn-primary w-full py-3.5 text-sm">Try again</button>
          {qrCodeDataURL && onRegenerate && (
            <button onClick={onRegenerate} className="sw-btn-ghost w-full py-3 mt-3 text-sm">Start over with a new code</button>
          )}
          <button onClick={onClose} className="w-full pt-4 pb-1 text-sm font-semibold text-(--sw-ink-soft)">Cancel</button>
        </div>
      </Modal>
    );
  }

  const dimmed = stage === "phone-connected" || stage === "done";
  const statusText = STATUS[stage] ?? null;

  return (
    <Modal
      onClose={onClose}
      labelledBy="qr-title"
      closeOnBackdrop={false}
      className="sw-surface rounded-2xl border border-(--sw-line) w-full max-w-sm sm:max-w-2xl max-h-[90dvh] flex flex-col overflow-hidden"
    >
      <div className="flex items-start justify-between gap-4 px-6 pt-6 pb-2">
        <div>
          <h2 id="qr-title" className="text-xl font-bold tracking-tight text-(--sw-ink)">
            Connect with your phone
          </h2>
          <p className="text-sm text-(--sw-ink-soft) mt-1">Keep this code and link private. Only open them on your own phone.</p>
        </div>
        <button onClick={onClose} className="sw-icon-btn p-2 -mr-2 -mt-1" aria-label="Cancel and close">
          <X className="w-5 h-5" aria-hidden="true" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto overscroll-contain px-6 pt-4 pb-6 sm:grid sm:grid-cols-[auto_1fr] sm:gap-8 sm:items-start">
        {/* QR code */}
        <div className="flex flex-col items-center">
          <div className="relative w-64 max-w-full aspect-square rounded-xl bg-white p-4 shadow-[0_0_0_1px_var(--sw-line)]">
            {qrCodeDataURL ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={qrCodeDataURL}
                alt="Gateway pairing QR code"
                className={`w-full h-auto transition-opacity duration-300 ${dimmed ? "opacity-10" : ""}`}
              />
            ) : (
              <div className="w-full h-full flex items-center justify-center" aria-hidden="true">
                <Loader2 className="w-7 h-7 animate-spin text-neutral-400" />
              </div>
            )}
            {(stage === "phone-connected" || stage === "done") && (
              <div className="absolute inset-0 flex items-center justify-center" aria-hidden="true">
                {stage === "done" ? (
                  <CheckCircle2 className="w-14 h-14 text-(--sw-up) ob-pop-in" strokeWidth={1.75} />
                ) : (
                  <span className="w-16 h-16 rounded-full bg-(--sw-accent) text-white flex items-center justify-center ob-pop-in">
                    <Nfc className="w-8 h-8 animate-pulse" />
                  </span>
                )}
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-center gap-x-5 mt-1 max-w-64">
            {stage === "waiting-phone" && execURL && <CopyPairingLink url={execURL} />}
            {onRegenerate && stage !== "starting" && stage !== "done" && (
              <button onClick={onRegenerate} className="sw-link min-h-11 text-sm inline-flex items-center gap-1.5">
                <RefreshCw className="w-4 h-4" aria-hidden="true" />
                New code
              </button>
            )}
          </div>
        </div>

        <div className="mt-4 sm:mt-0">
          <div aria-live="polite" className="mb-5">
            {statusText ? (
              <span className="inline-flex items-center gap-2 rounded-full bg-(--sw-fill) px-3 py-1.5 text-xs font-semibold text-(--sw-ink)">
                {stage === "done" ? (
                  <CheckCircle2 className="w-3.5 h-3.5 text-(--sw-up)" aria-hidden="true" />
                ) : (
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-(--sw-accent)" aria-hidden="true" />
                )}
                {statusText}
              </span>
            ) : null}
          </div>

          {/* Steps */}
          <ol className="space-y-4" aria-label="Steps">
            {STEPS.map((step, i) => {
              const st = stepState(stage, step.key);
              return (
                <li key={step.key} className="flex items-start gap-3" aria-current={st === "active" ? "step" : undefined}>
                  <span
                    className={`shrink-0 w-6 h-6 rounded-full text-xs font-bold sw-num flex items-center justify-center transition-colors ${
                      st === "done"
                        ? "bg-(--sw-up) text-white"
                        : st === "active"
                          ? "bg-(--sw-ink) text-(--sw-paper)"
                          : "bg-(--sw-fill-strong) text-(--sw-muted)"
                    }`}
                  >
                    {st === "done" ? <Check className="w-3.5 h-3.5" strokeWidth={3} aria-hidden="true" /> : i + 1}
                  </span>
                  <span className="text-sm pt-0.5">
                    <span className={`font-semibold ${st === "todo" ? "text-(--sw-muted)" : "text-(--sw-ink)"}`}>
                      {step.title}
                    </span>
                    <span className="block text-xs text-(--sw-muted) mt-0.5 leading-snug">{step.hint}</span>
                  </span>
                </li>
              );
            })}
          </ol>
        </div>
      </div>
    </Modal>
  );
}
