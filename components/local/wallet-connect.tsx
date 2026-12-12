"use client";

import { useState, useEffect, useRef } from "react";
import { useWalletStore } from "@/store/wallet-store";
import { Nfc, Loader2, Smartphone, ArrowUpRight, X } from "lucide-react";
import { QRDisplay } from "./qr-display";
import { ModeToggle } from "./mode-toggle";
import { ErrorModal } from "./error-modal";
import { useGatewayPairing } from "@/hooks/use-gateway-pairing";
import { ConnectLayout, CheckRow, PhoneSteps } from "@/components/connect/connect-layout";

const BRIDGE_WS_URL = "ws://127.0.0.1:32868/ws";
const BRIDGE_DOWNLOAD_URL = "https://github.com/arx-research/libhalo/releases";

export function WalletConnect() {
  const [isConnecting, setIsConnecting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errorMode, setErrorMode] = useState<'bridge' | 'gateway' | null>(null);
  const [bridgeConnected, setBridgeConnected] = useState<boolean | null>(null);
  const [readerConnected, setReaderConnected] = useState<boolean | null>(null);
  const setWallet = useWalletStore((s) => s.setWallet);
  const connectionMode = useWalletStore((s) => s.connectionMode);
  const setConnectionMode = useWalletStore((s) => s.setConnectionMode);

  const pairing = useGatewayPairing(({ address, publicKey, keySlot }) => {
    setWallet(address, publicKey, keySlot);
  });
  const showQR = pairing.stage !== "idle";

  const cardRead = useRef<AbortController | null>(null);
  // Bumped on cancel so a card read that finishes later is ignored.
  const attemptRef = useRef(0);

  useEffect(() => () => {
    attemptRef.current++;
    cardRead.current?.abort();
  }, []);

  // A readiness probe must never outlive its tab or compete with a real read.
  useEffect(() => {
    if (connectionMode !== "bridge" || isConnecting) return;
    let stopProbe: (() => void) | undefined;
    function probe() {
      stopProbe?.();
      if (document.hidden) return;
      try {
        const ws = new WebSocket(BRIDGE_WS_URL);
        let running = false;
        const finish = (detected: boolean) => {
          stopProbe?.();
          setBridgeConnected(running);
          setReaderConnected(detected);
        };
        const timer = setTimeout(() => finish(false), 2000);
        stopProbe = () => {
          clearTimeout(timer);
          ws.onopen = ws.onmessage = ws.onerror = ws.onclose = null;
          ws.close();
          stopProbe = undefined;
        };
        ws.onopen = () => {
          running = true;
          setBridgeConnected(true);
        };
        ws.onmessage = (event) => {
          try {
            const msg = JSON.parse(event.data);
            if (msg.event === "handle_added" || msg.event === "handle_present") finish(true);
          } catch { /* ignore malformed bridge messages */ }
        };
        ws.onerror = ws.onclose = () => finish(false);
      } catch {
        setBridgeConnected(false);
        setReaderConnected(false);
      }
    }
    probe();
    const interval = setInterval(probe, 3000);
    document.addEventListener("visibilitychange", probe);
    return () => {
      document.removeEventListener("visibilitychange", probe);
      clearInterval(interval);
      stopProbe?.();
    };
  }, [connectionMode, isConnecting]);

  function handleCancel() {
    attemptRef.current++;
    cardRead.current?.abort();
    cardRead.current = null;
    setIsConnecting(false);
    setError(null);
    setErrorMode(null);
  }

  function handleTryAgain() {
    if (errorMode) void handleConnect(errorMode);
  }

  function handleModeChange() {
    handleCancel();
    setBridgeConnected(null);
    setReaderConnected(null);
  }

  async function handleConnect(mode = connectionMode) {
    setError(null);
    if (mode === 'gateway') {
      // Pairing progress and errors are shown in the QR dialog.
      pairing.start();
      return;
    }

    const attempt = ++attemptRef.current;
    setIsConnecting(true);
    const controller = new AbortController();
    cardRead.current = controller;
    try {
      const { getBurnerAddress } = await import("@/lib/burner");
      if (controller.signal.aborted) return;
      const { address, publicKey, keySlot } = await getBurnerAddress(controller.signal);
      if (attempt !== attemptRef.current) return; // cancelled meanwhile
      setWallet(address, publicKey, keySlot);
    } catch (err: any) {
      // Only report if this attempt is still current and on the same mode
      if (attempt === attemptRef.current && useWalletStore.getState().connectionMode === mode) {
        setError(err.message || "Failed to connect Burner card");
        setErrorMode(mode);
      }
    } finally {
      if (attempt === attemptRef.current) {
        setIsConnecting(false);
        cardRead.current = null;
      }
    }
  }

  const isBridge = connectionMode === "bridge";
  const busy = isConnecting || pairing.stage === "starting";

  const action = (
    <>
      <button
        onClick={() => { if (!busy) void handleConnect(); }}
        disabled={isConnecting}
        aria-disabled={busy}
        className="sw-btn-primary w-full py-3.5 text-sm flex items-center justify-center gap-2"
      >
        {busy ? (
          <>
            <Loader2 className="animate-spin h-5 w-5" strokeWidth={2.5} aria-hidden="true" />
            <span>{isBridge ? "Reading card…" : "Starting…"}</span>
          </>
        ) : (
          <>
            {isBridge ? (
              <Nfc className="h-5 w-5" strokeWidth={2.5} aria-hidden="true" />
            ) : (
              <Smartphone className="h-5 w-5" strokeWidth={2.5} aria-hidden="true" />
            )}
            <span>{isBridge ? "Connect with USB reader" : "Connect with your phone"}</span>
          </>
        )}
      </button>

      {isConnecting && (
        <button
          onClick={handleCancel}
          className="sw-btn-ghost w-full mt-3 py-3 text-sm flex items-center justify-center gap-2"
        >
          <X className="h-4 w-4" strokeWidth={2.5} aria-hidden="true" />
          <span>Cancel</span>
        </button>
      )}
    </>
  );

  const checks = isBridge ? (
    <>
      <CheckRow
        state={bridgeConnected === null ? "checking" : bridgeConnected ? "ok" : "waiting"}
        title="HaLo Bridge"
        detail={
          bridgeConnected === null ? (
            "Checking…"
          ) : bridgeConnected ? (
            "Running"
          ) : (
            <>
              Not running.{" "}
              <a
                href={BRIDGE_DOWNLOAD_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="sw-link inline-flex items-center gap-0.5"
              >
                Set it up
                <ArrowUpRight className="w-3 h-3" aria-hidden="true" />
              </a>
            </>
          )
        }
      />
      <CheckRow
        state={readerConnected === null ? "checking" : readerConnected ? "ok" : "waiting"}
        title="Reader and card"
        detail={
          readerConnected === null
            ? "Checking…"
            : readerConnected
              ? "Card detected"
              : bridgeConnected ? "Place your Burner card on the reader" : "Start HaLo Bridge to check for a card"
        }
      />
    </>
  ) : (
    <PhoneSteps />
  );

  return (
    <>
      <ConnectLayout
        controls={<ModeToggle onModeChange={handleModeChange} />}
        subline={isBridge ? "Read your Burner card with a USB NFC reader." : "Use an NFC phone to read your Burner card. Your wallet opens on this computer."}
        action={action}
        checks={checks}
      />

      {/* QR Code Display (gateway pairing with live progress) */}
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

      {/* Error Modal */}
      <ErrorModal
        error={error}
        mode={errorMode}
        onClose={() => {
          setError(null);
          setErrorMode(null);
        }}
        onTryAgain={handleTryAgain}
        onUsePhone={() => {
          handleModeChange();
          setConnectionMode("gateway");
        }}
      />
    </>
  );
}
