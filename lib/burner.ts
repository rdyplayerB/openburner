import { isBridgeRunning, withBridge } from "./burner-bridge";
import { scanCardKeys } from "./card/keys";
import { log } from "./log";

export interface BurnerKeyInfo {
  address: string;
  publicKey: string;
  keySlot: number;
}

/**
 * Read the wallet key from a Burner card on a USB NFC reader (HaLo Bridge).
 */
export async function getBurnerAddress(signal?: AbortSignal): Promise<BurnerKeyInfo> {
  const key = await withBridge((exec) => scanCardKeys(exec, { allowPerSlotFallback: true }), signal);
  log.debug(`[Burner] Using key slot ${key.keySlot}`);
  return { address: key.address, publicKey: key.publicKey, keySlot: key.keySlot };
}

/**
 * Run one HaLo command on the card via the USB bridge (connect → exec → disconnect).
 */
export async function runBridgeCommand(command: Record<string, unknown>): Promise<any> {
  if (!(await isBridgeRunning())) {
    throw new Error("No Burner card detected. Please place your Burner card on the reader and try again.");
  }
  return withBridge((exec) => exec(command));
}
