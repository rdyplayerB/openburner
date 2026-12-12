"use client";

import { SWAP_FEE_RATE } from "@/lib/swap-fee";
import type { ReactNode } from "react";
import { Wordmark as BrandWordmark } from "@/components/common/brand-mark";
import { ArrowUpRight, Check, KeyRound, Loader2 } from "lucide-react";
import { ThemeToggle } from "@/components/common/theme-toggle";
import { CardTapArt, useReader } from "@/components/signing/signing-progress";

/**
 * The connect screen shared by every flow (USB reader, phone as reader, phone
 * NFC): one centred card with the wordmark, the card-tap animation for this
 * reader, a line on what to do, the main button, and what's ready underneath.
 */

/** OpenBurner wordmark at the connect screen's two sizes. */
export function Wordmark({ size = "sm" }: { size?: "sm" | "lg" }) {
  return <BrandWordmark fontSize={size === "lg" ? 30 : 18} />;
}

interface ConnectLayoutProps {
  /** One line under the wordmark: what to do. */
  subline: ReactNode;
  /** Reader choice, when the installation supports more than one. */
  controls?: ReactNode;
  /** The main button plus anything that belongs right under it (cancel). */
  action: ReactNode;
  /** Rows in the card's lower section (CheckRow). */
  checks?: ReactNode;
  /** Quiet extras at the very bottom (e.g. install suggestion). */
  extra?: ReactNode;
}

export function ConnectLayout({ subline, controls, action, checks, extra }: ConnectLayoutProps) {
  const reader = useReader();
  return (
    <div className="sw-screen min-h-dvh flex flex-col">
      <div className="flex-1 flex items-center justify-center px-4 pt-[max(1.5rem,env(safe-area-inset-top))] pb-5">
        <div className="w-full max-w-md md:max-w-[840px]">
          <div className="sw-surface rounded-xl border border-(--sw-line) overflow-hidden md:grid md:grid-cols-[0.9fr_1.1fr]">
            <div className="flex flex-col items-center justify-between gap-5 bg-(--sw-fill) px-5 py-6 md:py-10 md:px-8 border-b md:border-b-0 md:border-r border-(--sw-line-soft)">
              <Wordmark size="lg" />
              <CardTapArt reader={reader} className="block w-full max-w-48 md:max-w-72 h-auto" />
              <p className="hidden md:flex items-center gap-2 text-sm text-(--sw-ink-soft)">
                <KeyRound className="w-4 h-4" aria-hidden="true" />
                Your keys stay on your card.
              </p>
            </div>

            <div className="px-5 py-6 sm:p-8 lg:p-10 flex flex-col justify-center">
              {controls && <div className="mb-5">{controls}</div>}
              <h1 className="text-2xl md:text-[1.75rem] font-bold tracking-tight leading-tight">
                Open your wallet
              </h1>
              <p className="mt-2 text-[0.9375rem] leading-snug text-(--sw-ink-soft)" aria-live="polite">
                {subline}
              </p>
              {checks && (
                <div className="sw-list mt-4 border-y border-(--sw-line-soft)" aria-live="polite">
                  {checks}
                </div>
              )}
              <div className="mt-6">{action}</div>
              <p className="mt-3 text-center text-xs text-(--sw-muted)">
                Connecting won’t sign a transaction.
              </p>
            </div>
          </div>

          <footer className="mt-3 md:mt-4 flex flex-wrap items-center justify-between gap-x-3 text-xs text-(--sw-muted)">
            <a
              href="https://openburner.xyz"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 min-h-11 text-sm font-medium text-(--sw-ink-soft) hover:text-(--sw-ink) transition-colors"
            >
              What is OpenBurner?
              <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
            </a>
            <p className="order-last w-full md:order-none md:w-auto md:ml-auto">Open source. Network fees apply. Swaps include a {SWAP_FEE_RATE}&nbsp;fee.</p>
            <ThemeToggle />
          </footer>
        </div>
      </div>
      {extra && (
        <div className="px-4 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
          <div className="max-w-md mx-auto">{extra}</div>
        </div>
      )}
    </div>
  );
}

export function PhoneSteps() {
  return (
    <>
      <CheckRow state={1} title="Scan the QR code" detail="Open the link with your phone’s camera." />
      <CheckRow state={2} title="Tap your Burner to the phone" detail="Hold it flat against the back until it reads." />
    </>
  );
}

/** One row in the card's lower section: a status mark (or step number), a title and a detail. */
export function CheckRow({
  state,
  title,
  detail,
}: {
  /** ok / waiting / checking, or a step number. */
  state: "ok" | "waiting" | "checking" | number;
  title: string;
  detail: ReactNode;
}) {
  return (
    <div className="flex items-center gap-4 py-3">
      <span className="shrink-0 w-6 h-6 flex items-center justify-center" aria-hidden="true">
        {state === "checking" ? (
          <Loader2 className="w-5 h-5 text-(--sw-muted) animate-spin" strokeWidth={2.5} />
        ) : state === "ok" ? (
          <span className="w-5 h-5 rounded-full bg-(--sw-up) text-white flex items-center justify-center">
            <Check className="w-3 h-3" strokeWidth={3.5} />
          </span>
        ) : state === "waiting" ? (
          <span className="w-5 h-5 rounded-full border-2 border-dashed border-(--sw-muted)" />
        ) : (
          <span className="w-5 h-5 rounded-full bg-(--sw-fill-strong) text-(--sw-ink) text-[11px] font-bold sw-num flex items-center justify-center">
            {state}
          </span>
        )}
      </span>
      <div className="flex-1 min-w-0">
        <p className="font-semibold text-sm text-(--sw-ink)">{title}</p>
        <p className="text-[0.8125rem] text-(--sw-muted) mt-0.5 leading-snug">{detail}</p>
      </div>
    </div>
  );
}
