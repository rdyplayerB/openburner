"use client";

import { useEffect, useState } from "react";
import { Smartphone, WifiOff } from "lucide-react";
import type { GatewayConnState } from "@/lib/burner-gateway";
import { useGatewayPairing } from "@/hooks/use-gateway-pairing";
import { QRDisplay } from "@/components/local/qr-display";
import { useWalletStore } from "@/store/wallet-store";
import { showToast } from "@/store/toast-store";

/** The account persists across a reload, but its phone socket cannot. */
export function GatewayStatus({ address }: { address: string }) {
  const [state, setState] = useState<GatewayConnState | null>(null);
  const pairing = useGatewayPairing((card) => {
    const wallet = useWalletStore.getState();
    if (wallet.address !== address) throw new Error("Wallet changed");
    wallet.setWallet(card.address, card.publicKey, card.keySlot);
    setState("connected");
    showToast("Phone reconnected");
  }, address);

  const pairingOpen = pairing.stage !== "idle" && pairing.stage !== "done";
  useEffect(() => {
    if (pairingOpen) return;
    let cancelled = false;
    let unsubscribe: (() => void) | undefined;
    import("@/lib/burner-gateway").then((gateway) => {
      if (cancelled) return;
      setState(gateway.getGatewayConnectionState());
      unsubscribe = gateway.onGatewayStateChange(setState);
    }).catch(() => {
      if (!cancelled) setState("closed");
    });
    return () => {
      cancelled = true;
      unsubscribe?.();
    };
  }, [pairingOpen]);

  if (state === "executor-away" && !pairingOpen) {
    return (
      <div role="alert" className="sw-callout sw-callout-warn mb-4 flex items-start gap-3">
        <WifiOff className="w-4 h-4 mt-0.5 shrink-0 text-(--sw-warn)" aria-hidden="true" />
        <div>
          <p><strong>Your phone disconnected.</strong> Reload the HaLo Gateway tab on your phone to resume. If you closed it, start a new session with the same card.</p>
          <button type="button" className="sw-link text-sm mt-1 min-h-11" onClick={pairing.start}>
            Get a new QR code
          </button>
        </div>
      </div>
    );
  }

  if (state !== "closed" && !pairingOpen) return null;
  return (
    <>
      <div className="sw-surface rounded-xl border border-(--sw-line) mb-4 p-4 flex flex-wrap items-center gap-3">
        <Smartphone className="w-5 h-5 shrink-0 text-(--sw-ink-soft)" aria-hidden="true" />
        <div className="flex-1 min-w-44" role="status">
          <p className="text-sm font-semibold">Phone session ended</p>
          <p className="text-sm text-(--sw-ink-soft)">You can still view balances and receive funds. Reconnect the same card to sign.</p>
        </div>
        <button className="sw-btn-ghost px-4 py-3 text-xs w-full sm:w-auto" onClick={pairing.start}>
          Reconnect phone
        </button>
      </div>
      {pairingOpen && (
        <QRDisplay
          qrCodeDataURL={pairing.qr?.qrCodeDataURL ?? null}
          execURL={pairing.qr?.execURL ?? null}
          stage={pairing.stage}
          error={pairing.error}
          onClose={pairing.cancel}
          onRetry={pairing.retry}
          onRegenerate={pairing.regenerate}
        />
      )}
    </>
  );
}
