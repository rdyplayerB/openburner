import { afterEach, describe, expect, it, vi } from "vitest";
import { runNfcCommand } from "@/lib/mobile/nfc";

const cancel = vi.fn();
let started = 0;
vi.mock("@arx-research/libhalo/api/web", () => ({
  execHaloCmdWeb: (_cmd: unknown, { statusCallback }: { statusCallback: (status: string, data: object) => void }) =>
    new Promise((_, reject) => {
      started++;
      statusCallback("init", {
        cancelScan() {
          cancel();
          reject(new Error("AbortError"));
        },
      });
    }),
}));

afterEach(() => {
  vi.useRealTimers();
  cancel.mockClear();
  started = 0;
});

describe("mobile credential prompt", () => {
  it("cancels the underlying scan when the user closes the reader", async () => {
    const controller = new AbortController();
    const pending = runNfcCommand({}, controller.signal);
    controller.abort();
    await expect(pending).rejects.toMatchObject({ code: "NFC_CANCELLED" });
    expect(cancel).toHaveBeenCalledOnce();
  });

  it("does not start a cancelled attempt", async () => {
    const controller = new AbortController();
    controller.abort();
    await expect(runNfcCommand({}, controller.signal)).rejects.toMatchObject({ code: "NFC_CANCELLED" });
    expect(started).toBe(0);
  });

  it("closes a timed-out scan and still gives card placement guidance", async () => {
    vi.useFakeTimers();
    const pending = expect(runNfcCommand({})).rejects.toThrow("No card detected");
    await vi.advanceTimersByTimeAsync(60_000);
    await pending;
    expect(cancel).toHaveBeenCalledOnce();
  });
});
