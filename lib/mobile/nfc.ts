import { execHaloCmdWeb } from "@arx-research/libhalo/api/web";
import { scanCardKeys } from "../card/keys";
import { log } from "../log";
import type { BurnerKeyInfo } from "../burner";

/** How long to wait for a tap before giving up. */
const NFC_TIMEOUT_MS = 60_000;

export class NfcCancelledError extends Error {
  readonly code = "NFC_CANCELLED";
  constructor() {
    super("Card read cancelled.");
    this.name = "NfcCancelledError";
  }
}

function isCancel(error: any): boolean {
  const name = String(error?.name || "");
  const message = String(error?.message || "");
  return (
    name === "NotAllowedError" ||
    name === "AbortError" ||
    message.includes("AbortError") ||
    message.includes("NotAllowedError") ||
    message.includes("cancel")
  );
}

/**
 * Run one HaLo command by tapping the card to this phone (Web NFC / credential
 * prompt). Every call is a separate tap.
 */
export async function runNfcCommand(command: Record<string, unknown>, signal?: AbortSignal): Promise<any> {
  if (signal?.aborted) throw new NfcCancelledError();
  let timer: ReturnType<typeof setTimeout> | undefined;
  let cancelScan: (() => void) | undefined;
  let ended = false;
  const stop = () => {
    ended = true;
    cancelScan?.();
  };
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      reject(new Error("No card detected. Hold your card to the top of your phone and try again."));
      stop();
    }, NFC_TIMEOUT_MS);
  });
  signal?.addEventListener("abort", stop, { once: true });
  try {
    const result = await Promise.race([
      execHaloCmdWeb(command as any, {
        method: "credential",
        statusCallback(status, details) {
          if (status !== "init") return;
          cancelScan = details.cancelScan;
          if (ended) cancelScan();
        },
      }),
      timeout,
    ]);
    if (signal?.aborted) throw new NfcCancelledError();
    return result;
  } catch (error) {
    if (signal?.aborted || isCancel(error)) throw new NfcCancelledError();
    throw error;
  } finally {
    signal?.removeEventListener("abort", stop);
    clearTimeout(timer);
  }
}

/**
 * Connect by tapping the card to the phone: one tap reads the wallet key.
 */
export async function connectWithMobileNFC(signal?: AbortSignal): Promise<BurnerKeyInfo> {
  // No per-slot fallback here: each extra command would be another tap.
  const key = await scanCardKeys((command) => runNfcCommand(command, signal));
  log.debug(`[Mobile NFC] Using key slot ${key.keySlot}`);
  return { address: key.address, publicKey: key.publicKey, keySlot: key.keySlot };
}
