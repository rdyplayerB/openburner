import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ethers } from "ethers";
import {
  cleanupGateway, getBurnerAddressViaGateway, getGatewayConnectionState, startGatewayPairing,
} from "@/lib/burner-gateway";

// The transport is entirely in memory. A real scan produces only one
// executor_connected event, even when several reads are requested.
vi.mock("@arx-research/libhalo/api/web", () => ({
  HaloGateway: class {
    ws = {
      onUnpackedMessage: { addListener: (fn: (message: { type: string }) => void) => { message = fn; } },
      onClose: { addListener: (fn: () => void) => { close = fn; } },
    };
    constructor(_url: string, private options: { createWebSocket: (url: string) => WebSocket }) {}
    async startPairing() {
      await Promise.resolve();
      this.options.createWebSocket("wss://example.invalid");
      if (failStart) throw new Error("No welcome packet");
      return { execURL: "https://example.invalid/fixture" };
    }
    async execHaloCmd() {
      return { "compressedPublicKey:9": key.signingKey.compressedPublicKey };
    }
  },
}));

const key = ethers.Wallet.createRandom();
let message: (message: { type: string }) => void;
let close: () => void;
let failStart = false;
const closed = vi.fn();

beforeEach(() => {
  closed.mockClear();
  failStart = false;
  vi.stubGlobal("WebSocket", class {
    private end = close;
    close() {
      closed();
      this.end();
    }
  });
});
afterEach(() => {
  cleanupGateway();
  vi.unstubAllGlobals();
});

describe("gateway lifecycle", () => {
  it("can retry a read without a second phone scan", async () => {
    await startGatewayPairing();
    const first = getBurnerAddressViaGateway();
    message({ type: "executor_connected" });
    expect((await first).address).toBe(key.address);
    expect((await getBurnerAddressViaGateway()).address).toBe(key.address);
  });

  it("resumes when the paired phone comes back", async () => {
    await startGatewayPairing();
    message({ type: "executor_connected" });
    message({ type: "executor_disconnected" });
    expect(getGatewayConnectionState()).toBe("executor-away");
    const read = getBurnerAddressViaGateway();
    message({ type: "executor_connected" });
    expect((await read).address).toBe(key.address);
  });

  it("cancels the first scan on regeneration and leaves the new session usable", async () => {
    await startGatewayPairing();
    const pending = expect(getBurnerAddressViaGateway()).rejects.toThrow("GATEWAY_SESSION_CLOSED");
    await startGatewayPairing();
    await pending;
    expect(closed).toHaveBeenCalledOnce();
    message({ type: "executor_connected" });
    expect((await getBurnerAddressViaGateway()).address).toBe(key.address);
  });

  it("closes a socket even when cancellation precedes its creation", async () => {
    const start = startGatewayPairing();
    cleanupGateway();
    await expect(start).rejects.toThrow("GATEWAY_SESSION_CLOSED");
    expect(closed).toHaveBeenCalledOnce();
    expect(getGatewayConnectionState()).toBe("closed");
  });

  it("closes a failed attempt and does not retain a half-open session", async () => {
    failStart = true;
    await expect(startGatewayPairing()).rejects.toThrow("No welcome packet");
    expect(closed).toHaveBeenCalledOnce();
    expect(getGatewayConnectionState()).toBe("closed");
  });
});
