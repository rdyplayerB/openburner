"use client";

import { useEffect } from "react";
import { useWalletStore } from "@/store/wallet-store";
import { Loader2, Smartphone } from "lucide-react";
import { QRDisplay } from "@/components/local/qr-display";
import { useGatewayPairing } from "@/hooks/use-gateway-pairing";
import { ConnectLayout, PhoneSteps } from "@/components/connect/connect-layout";

export function HostedDesktopConnect() {
  const setWallet = useWalletStore((s) => s.setWallet);
  const connectionMode = useWalletStore((s) => s.connectionMode);
  const setConnectionMode = useWalletStore((s) => s.setConnectionMode);

  const pairing = useGatewayPairing(({ address, publicKey, keySlot }) => {
    setWallet(address, publicKey, keySlot);
  });
  const showQR = pairing.stage !== "idle";
  const starting = pairing.stage === "starting";

  // Hosted desktop is gateway-only (the local bridge is blocked by mixed-content rules).
  useEffect(() => {
    if (connectionMode === "bridge") setConnectionMode("gateway");
  }, [connectionMode, setConnectionMode]);

  return (
    <>
      <ConnectLayout
        subline="Use an NFC phone to read your Burner card. Your wallet opens on this computer."
        checks={<PhoneSteps />}
        action={
          <button
            onClick={() => { if (!starting) void pairing.start(); }}
            aria-disabled={starting}
            className="sw-btn-primary w-full py-3.5 text-sm flex items-center justify-center gap-2"
          >
            {starting ? (
              <>
                <Loader2 className="animate-spin h-5 w-5" strokeWidth={2.5} aria-hidden="true" />
                <span>Starting…</span>
              </>
            ) : (
              <>
                <Smartphone className="h-5 w-5" strokeWidth={2.5} aria-hidden="true" />
                <span>Connect with your phone</span>
              </>
            )}
          </button>
        }
      />

      {/* Gateway pairing with live progress, errors and QR regeneration */}
      {showQR && (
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
