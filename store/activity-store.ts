import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import { useWalletStore } from "./wallet-store";

/**
 * Transactions sent from this browser, newest first. Kept on this device only
 * (localStorage) — OpenBurner has no server that knows your history.
 */

export type ActivityKind = "send" | "swap" | "nft" | "dapp" | "approve";
/** Older versions wrote "dropped" when one node couldn't find the hash. It is still unresolved. */
export type ActivityStatus = "pending" | "success" | "failed" | "dropped";

export interface ActivityItem {
  hash: string;
  chainId: number;
  /** Lower-cased wallet address that sent it. */
  owner: string;
  kind: ActivityKind;
  status: ActivityStatus;
  timestamp: number;
  fromToken?: string;
  fromAmount?: string;
  toToken?: string;
  toAmount?: string;
  recipient?: string;
  /** dApp name (WalletConnect) or NFT name. */
  label?: string;
}

const MAX_ITEMS = 200;

export function isUnresolved(item: ActivityItem) {
  return item.status === "pending" || item.status === "dropped";
}

export const RECHECK_MS = 15_000;
const lastCheck = new WeakMap<ActivityItem, number>();
const slowCheck = (item: ActivityItem, now: number) =>
  item.status === "dropped" || now - item.timestamp >= 10 * 60_000;

/** Keep polling metadata out of persisted history. Limit each round, rotating
 * through large backlogs and slowing down after ten minutes. Reopening Activity
 * can refresh older entries, but rapid tab switches share the same cooldown.
 */
export function takeActivityChecks(items: ActivityItem[], owner: string, returning: boolean, now = Date.now()) {
  const due = items.filter((item) => {
    if (item.owner !== owner || !isUnresolved(item)) return false;
    const interval = slowCheck(item, now) && !returning ? 5 * 60_000 : RECHECK_MS;
    const last = lastCheck.get(item);
    return last === undefined || now - last >= interval;
  });
  due.sort((a, b) => (lastCheck.get(a) ?? 0) - (lastCheck.get(b) ?? 0));
  // Reserve room for both recent transfers and older unresolved entries.
  const recent = due.filter((item) => !slowCheck(item, now));
  const older = due.filter((item) => slowCheck(item, now));
  const batch = [...recent.slice(0, 4), ...older, ...recent.slice(4)].slice(0, 5);
  for (const item of batch) lastCheck.set(item, now);
  return batch;
}

/** An absent, incomplete or unrelated receipt says nothing about the outcome. */
export function receiptStatus(hash: string, receipt: { hash: string; status: number | null } | null) {
  if (!receipt || receipt.hash?.toLowerCase() !== hash.toLowerCase()) return null;
  return receipt.status === 1 ? "success" : receipt.status === 0 ? "failed" : null;
}

interface ActivityState {
  items: ActivityItem[];
  add: (item: Omit<ActivityItem, "timestamp" | "owner"> & { owner: string; timestamp?: number }) => void;
  update: (target: string | ActivityItem, patch: Partial<ActivityItem>) => void;
  clear: (owner: string) => void;
}

export const useActivityStore = create<ActivityState>()(
  persist(
    (set) => ({
      items: [],
      add: (item) =>
        set((state) => {
          const owner = item.owner.toLowerCase();
          const rest = state.items.filter((i) =>
            i.owner !== owner || i.chainId !== item.chainId || i.hash.toLowerCase() !== item.hash.toLowerCase()
          );
          return {
            items: [{ ...item, owner, timestamp: item.timestamp ?? Date.now() }, ...rest].slice(0, MAX_ITEMS),
          };
        }),
      // Trackers settle by hash for the connected wallet. The activity poller
      // passes the original entry so late replies cannot update a replacement.
      update: (target, patch) =>
        set((state) => {
          const owner = useWalletStore.getState().address?.toLowerCase();
          const item = typeof target === "string"
            ? state.items.find((i) => i.owner === owner && i.hash.toLowerCase() === target.toLowerCase())
            : target;
          if (!item || item.owner !== owner || !isUnresolved(item)) return state;
          return { items: state.items.map((i) => (i === item ? { ...i, ...patch } : i)) };
        }),
      clear: (owner) =>
        set((state) => ({ items: state.items.filter((i) => i.owner !== owner.toLowerCase()) })),
    }),
    {
      name: "openburner-activity",
      version: 1,
      storage: createJSONStorage(() => localStorage),
    }
  )
);

/** Record a transaction for the connected wallet. Safe to call from anywhere. */
export function recordActivity(item: Omit<ActivityItem, "timestamp" | "owner" | "status"> & { status?: ActivityStatus }) {
  const owner = useWalletStore.getState().address;
  if (!owner) return;
  try {
    useActivityStore.getState().add({ status: "pending", ...item, owner });
  } catch {
    // History is a convenience: a full or blocked storage must never turn a
    // broadcast transaction into an error.
  }
}

/** Update an activity item's status; never throws (see recordActivity). */
export function settleActivity(hash: string, patch: Partial<ActivityItem>) {
  try {
    useActivityStore.getState().update(hash, patch);
  } catch {
    /* storage unavailable */
  }
}
