import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ethers } from "ethers";
import { getBurnerAddress, runBridgeCommand } from "@/lib/burner";
import {
  connectToBridge,
  disconnectBridge,
  execBridgeCommand,
  isBridgeRunning,
  isCardConnected,
} from "@/lib/burner-bridge";
import { MalformedCardKeyError } from "@/lib/card/keys";

// No reader or network. Keep the callbacks so a test can deliver events already
// queued by the browser before a socket was closed.
const sockets: FakeSocket[] = [];
class FakeSocket {
  onopen?: () => void;
  onclose?: () => void;
  onerror?: () => void;
  onmessage?: (event: { data: string }) => void;
  sent: { uid: string; handle: string; command: Record<string, unknown> }[] = [];
  close = vi.fn();

  constructor() {
    sockets.push(this);
  }

  send(text: string) {
    this.sent.push(JSON.parse(text));
  }

  event(event: string, data: unknown, uid = this.sent.at(-1)?.uid) {
    this.onmessage?.({ data: JSON.stringify({ event, data, uid }) });
  }

  card(handle = "test-card") {
    this.event("handle_added", { handle });
  }
}

const wallet = ethers.Wallet.createRandom();
const publicKey = wallet.signingKey.compressedPublicKey.slice(2);
const keyResult = { res: { data: { "compressedPublicKey:9": publicKey } } };
const flush = () => vi.advanceTimersByTimeAsync(0);

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("WebSocket", FakeSocket);
  vi.stubGlobal("window", { WebSocket: FakeSocket, open: vi.fn() });
});

afterEach(() => {
  disconnectBridge();
  sockets.length = 0;
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("USB card reads", () => {
  it("honors cancellation before opening a socket and while waiting for a card", async () => {
    await expect(getBurnerAddress(AbortSignal.abort())).rejects.toMatchObject({ name: "AbortError" });
    expect(sockets).toHaveLength(0);
    const controller = new AbortController();
    const read = getBurnerAddress(controller.signal);
    controller.abort();
    await expect(read).rejects.toMatchObject({ name: "AbortError" });
    expect(sockets[0].close).toHaveBeenCalledOnce();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("isolates an immediate retry from old commands, cleanup and queued events", async () => {
    const controller = new AbortController();
    const first = getBurnerAddress(controller.signal);
    const old = sockets[0];
    old.card("previous");
    await flush();
    const lateClose = old.onclose!;
    const lateMessage = old.onmessage!;
    controller.abort();

    // Retry before the cancelled read has had a chance to run its finally.
    const second = getBurnerAddress();
    const next = sockets[1];
    next.card("next");
    await expect(first).rejects.toMatchObject({ name: "AbortError" });
    lateClose();
    lateMessage({ data: JSON.stringify({ event: "handle_added", data: { handle: "previous" } }) });
    expect(isCardConnected()).toBe(true);
    expect(old.sent).toHaveLength(1);
    expect(next.sent).toMatchObject([{ handle: "next", command: { name: "get_data_struct" } }]);
    expect(next.close).not.toHaveBeenCalled();
    next.event("exec_success", keyResult);
    await expect(second).resolves.toEqual({ publicKey, address: wallet.address, keySlot: 9 });
    expect(isCardConnected()).toBe(false);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("closes on detection timeout and never sends fallback commands after a command timeout", async () => {
    const noCard = expect(getBurnerAddress()).rejects.toThrow("No Burner card detected");
    await vi.advanceTimersByTimeAsync(2000);
    await noCard;
    expect(sockets[0].close).toHaveBeenCalledOnce();

    const hung = expect(getBurnerAddress()).rejects.toThrow("Command timeout");
    sockets[1].card();
    await vi.advanceTimersByTimeAsync(30000);
    await hung;
    expect(sockets[1].sent).toHaveLength(1);
    expect(sockets[1].close).toHaveBeenCalledOnce();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("rejects immediately on an early close, card removal or socket error", async () => {
    const waiting = getBurnerAddress();
    sockets[0].onclose!();
    await expect(waiting).rejects.toThrow(/disconnected/);

    const reading = getBurnerAddress();
    sockets[1].card();
    await flush();
    sockets[1].event("handle_removed", { handle: "other-card" });
    expect(isCardConnected()).toBe(true);
    sockets[1].event("handle_removed", { handle: "test-card" });
    await expect(reading).rejects.toThrow("No Burner card detected");

    const interrupted = getBurnerAddress();
    sockets[2].card();
    await flush();
    sockets[2].onerror!();
    await expect(interrupted).rejects.toThrow("Failed to connect");
    expect(vi.getTimerCount()).toBe(0);
  });

  it("keeps per-slot fallback for unsupported commands and rejects malformed keys", async () => {
    const read = getBurnerAddress();
    const socket = sockets[0];
    socket.card();
    await flush();
    socket.event("exec_exception", { exception: { message: "unsupported" } });
    await flush();
    expect(socket.sent[1].command).toEqual({ name: "get_key_info", keyNo: 9 });
    socket.event("exec_success", { res: { publicKey: "bad" } });
    await expect(read).rejects.toBeInstanceOf(MalformedCardKeyError);
    expect(socket.sent).toHaveLength(2);
    expect(vi.getTimerCount()).toBe(0);
  });
});

describe("USB bridge commands", () => {
  it("settles all pending commands on disconnect and rejects overlapping reads without disrupting them", async () => {
    const ready = connectToBridge();
    sockets[0].card();
    await ready;
    const commands = Promise.allSettled([execBridgeCommand({}), execBridgeCommand({})]);
    await expect(getBurnerAddress()).rejects.toThrow("busy");
    expect(sockets[0].close).not.toHaveBeenCalled();
    disconnectBridge();
    expect(await commands).toMatchObject([{ status: "rejected" }, { status: "rejected" }]);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("cleans up a timed-out probe and preserves consent through the matching result", async () => {
    const probe = isBridgeRunning();
    await vi.advanceTimersByTimeAsync(500);
    await expect(probe).resolves.toBe(false);
    expect(sockets[0].close).toHaveBeenCalledOnce();

    const result = runBridgeCommand({ name: "fixture" });
    sockets[1].onopen!();
    await flush();
    const socket = sockets[2];
    socket.card();
    await flush();
    socket.event("exec_exception", { exception: { message: "NEEDS_CONSENT" } });
    expect(window.open).toHaveBeenCalledWith(
      `http://localhost:32868/consent?uid=${socket.sent[0].uid}`,
      "Burner PIN",
      "width=400,height=600"
    );
    socket.event("consent_success", {});
    socket.event("exec_success", { res: "unrelated" }, "other-uid");
    await flush();
    expect(socket.close).not.toHaveBeenCalled();
    socket.event("exec_success", { res: { ok: true } });
    await expect(result).resolves.toEqual({ ok: true });
    expect(socket.close).toHaveBeenCalledOnce();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("reports a wrong PIN without opening consent or retrying the command", async () => {
    const ready = connectToBridge();
    const socket = sockets[0];
    socket.card();
    await ready;
    const result = execBridgeCommand({ name: "fixture" });
    socket.event("exec_exception", { exception: { message: "ERROR_CODE_WRONG_PWD" } });
    await expect(result).rejects.toThrow("Incorrect PIN");
    expect(window.open).not.toHaveBeenCalled();
    expect(socket.sent).toHaveLength(1);
    expect(vi.getTimerCount()).toBe(0);
  });
});
