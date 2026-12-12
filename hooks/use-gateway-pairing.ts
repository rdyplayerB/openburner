"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { BurnerKeyInfo } from "@/lib/burner-gateway";
import { log } from "@/lib/log";

export type PairingStage = "idle" | "starting" | "waiting-phone" | "phone-connected" | "done" | "error";

export interface PairingQr {
  qrCodeDataURL: string;
  execURL: string;
}

function friendlyGatewayError(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err ?? "");
  if (/GATEWAY_SESSION_CLOSED|closed/i.test(msg)) {
    return "The gateway session closed. Generate a new QR code and scan it again.";
  }
  if (/timeout|timed out/i.test(msg)) return "Timed out waiting for the phone. Generate a new QR code and try again.";
  if (/websocket|network|failed to fetch|welcome packet|loading chunk/i.test(msg)) {
    return "Couldn't reach the HaLo Gateway. Check your internet connection and try again.";
  }
  return "Couldn't read your Burner card. Hold it flat against the phone and try again.";
}

/** A successful read hands the live connection to the dashboard. All other
 * exits, including cancellation during a dynamic import, discard the session. */
export function useGatewayPairing(onConnected: (info: BurnerKeyInfo) => void, expectedAddress?: string) {
  const [stage, setStage] = useState<PairingStage>("idle");
  const [qr, setQr] = useState<PairingQr | null>(null);
  const [error, setError] = useState<string | null>(null);
  const attempt = useRef(0);
  const unsub = useRef<(() => void) | null>(null);
  const session = useRef<typeof import("@/lib/burner-gateway") | null>(null);
  const callback = useRef(onConnected);
  useEffect(() => { callback.current = onConnected; }, [onConnected]);

  const release = useCallback(() => {
    ++attempt.current;
    unsub.current?.();
    unsub.current = null;
    session.current?.cleanupGateway();
    session.current = null;
  }, []);
  useEffect(() => release, [release]);

  const run = useCallback(async (reuse: boolean) => {
    const canReuse = reuse && session.current?.getGatewayConnectionState() === "connected";
    if (!canReuse) {
      release();
      setQr(null);
    }
    const id = ++attempt.current;
    setError(null);
    setStage(canReuse ? "phone-connected" : "starting");
    try {
      const gw = await import("@/lib/burner-gateway");
      if (id !== attempt.current) return;
      if (!canReuse) {
        session.current = gw;
        const info = await gw.startGatewayPairing();
        if (id !== attempt.current) return;
        setQr(info);
        setStage("waiting-phone");
      }
      unsub.current?.();
      unsub.current = gw.onGatewayStateChange((state) => {
        if (id !== attempt.current) return;
        if (state === "closed") {
          release();
          setQr(null);
          setError(friendlyGatewayError(new Error("GATEWAY_SESSION_CLOSED")));
          setStage("error");
        } else {
          setStage(state === "connected" ? "phone-connected" : "waiting-phone");
        }
      });
      const card = await gw.getBurnerAddressViaGateway();
      if (id !== attempt.current) return;
      if (expectedAddress && card.address.toLowerCase() !== expectedAddress.toLowerCase()) {
        unsub.current?.();
        setError("That card belongs to another wallet. Tap the original Burner to reconnect.");
        setStage("error");
        return;
      }
      callback.current(card);
      // Keep the socket alive for signatures, including after this hook unmounts.
      session.current = null;
      unsub.current?.();
      unsub.current = null;
      setQr(null);
      setStage("done");
    } catch (err) {
      if (id !== attempt.current) return;
      unsub.current?.();
      if (session.current?.getGatewayConnectionState() !== "connected") {
        release();
        setQr(null);
      }
      log.warn("[gateway] pairing or card read failed");
      setError(friendlyGatewayError(err));
      setStage("error");
    }
  }, [expectedAddress, release]);

  const start = useCallback(() => run(false), [run]);
  const retry = useCallback(() => run(true), [run]);
  const cancel = useCallback(() => {
    release();
    setStage("idle");
    setQr(null);
    setError(null);
  }, [release]);

  return { stage, qr, error, start, retry, regenerate: start, cancel };
}
