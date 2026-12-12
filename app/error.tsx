"use client";

import { Wordmark } from "@/components/common/brand-mark";

/** Recover the view without echoing RPC or card errors or replaying an action. */
export default function WalletError({ retry }: { error: unknown; retry: () => void }) {
  return (
    <main className="sw-screen min-h-dvh grid place-items-center p-4">
      <section className="sw-surface max-w-sm rounded-xl border border-(--sw-line) p-6">
        <Wordmark />
        <h1 className="mt-6 text-xl font-bold tracking-tight">Couldn’t display your wallet</h1>
        <p className="mt-2 text-sm text-(--sw-ink-soft)">
          Check your connection, then try opening the wallet again.
        </p>
        <p className="sw-callout sw-callout-warn my-5">
          If you just signed a transaction, it may still go through. Check Activity or a block explorer before sending again.
        </p>
        <button className="sw-btn-primary w-full py-3.5 text-sm" onClick={retry}>Try again</button>
        <button className="sw-btn-ghost w-full py-3 mt-3 text-sm" onClick={() => window.location.reload()}>
          Reload OpenBurner
        </button>
      </section>
    </main>
  );
}
