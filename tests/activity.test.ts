import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import {
  RECHECK_MS, receiptStatus, settleActivity, takeActivityChecks, useActivityStore, type ActivityItem,
} from "@/store/activity-store";
import { useWalletStore } from "@/store/wallet-store";

vi.hoisted(() => {
  const memory = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => memory.get(key) ?? null,
    setItem: (key: string, value: string) => memory.set(key, value),
    removeItem: (key: string) => memory.delete(key),
  });
});

afterAll(() => vi.unstubAllGlobals());

const owner = "0x" + "a".repeat(40);
const other = "0x" + "b".repeat(40);
const hash = "0x" + "c".repeat(64);
const now = 10_000_000;
const pending: ActivityItem = { hash, owner, chainId: 1, kind: "send", status: "pending", timestamp: now };
const dropped: ActivityItem = { ...pending, status: "dropped", timestamp: 1 };

describe("activity confirmation", () => {
  it("only settles on a matching receipt with an explicit result", () => {
    expect(receiptStatus(hash, null)).toBeNull();
    expect(receiptStatus(hash, { hash, status: null })).toBeNull();
    expect(receiptStatus(hash, { hash, status: 2 })).toBeNull();
    expect(receiptStatus(hash, { hash: "0x" + "d".repeat(64), status: 1 })).toBeNull();
    expect(receiptStatus(hash, { hash: hash.toUpperCase(), status: 1 })).toBe("success");
    expect(receiptStatus(hash, { hash, status: 0 })).toBe("failed");
  });

  it("rechecks legacy dropped and older pending entries sparingly, including on return", () => {
    const old = { ...pending, timestamp: 1 };
    const items: ActivityItem[] = [
      old, dropped, { ...pending, owner: other }, { ...pending, status: "success" }, { ...pending, status: "failed" },
    ];
    expect(takeActivityChecks(items, owner, true, now)).toEqual([old, dropped]);
    expect(takeActivityChecks(items, owner, true, now + 1)).toEqual([]);
    expect(takeActivityChecks(items, owner, false, now + RECHECK_MS)).toEqual([]);
    expect(takeActivityChecks(items, owner, true, now + RECHECK_MS)).toEqual([old, dropped]);
    expect(takeActivityChecks(items, owner, false, now + RECHECK_MS + 300_000)).toEqual([old, dropped]);
    expect(old.status).toBe("pending");
    expect(dropped.status).toBe("dropped");
  });

  it("bounds each round without starving recent transfers behind a large backlog", () => {
    const older = Array.from({ length: 20 }, (_, i) => ({ ...dropped, hash: String(i) }));
    const items = [pending, ...older];
    expect(takeActivityChecks(items, owner, true, now)).toEqual([pending, ...older.slice(0, 4)]);
    expect(takeActivityChecks(items, owner, false, now + RECHECK_MS)).toEqual([pending, ...older.slice(4, 8)]);
  });
});

describe("local history", () => {
  beforeEach(() => {
    useActivityStore.setState({ items: [] });
    useWalletStore.setState({ address: owner.toUpperCase() });
  });

  it("only settles or clears this wallet and preserves the v1 storage shape", () => {
    const { add, clear } = useActivityStore.getState();
    add({ ...pending, owner: other });
    add(dropped);
    settleActivity(hash, { status: "success" });
    expect(useActivityStore.getState().items.map((item) => item.status)).toEqual(["success", "pending"]);
    clear(owner.toUpperCase());
    expect(JSON.parse(localStorage.getItem("openburner-activity")!)).toEqual({
      version: 1, state: { items: [{ ...pending, owner: other }] },
    });
  });

  it("ignores stale checks after another tracker settled or the user cleared history", () => {
    const { add, clear, update } = useActivityStore.getState();
    add(pending);
    const [target] = useActivityStore.getState().items;
    settleActivity(hash, { status: "success" });
    update(target, { status: "failed" });
    expect(useActivityStore.getState().items[0].status).toBe("success");
    clear(owner);
    add(pending);
    update(target, { status: "failed" });
    expect(useActivityStore.getState().items).toEqual([pending]);
  });
});
