"use client";

import { useEffect, useMemo, useState } from "react";
import { ArrowUpRight, Repeat2, Image as ImageIcon, Globe, Shield, ShieldCheck, ExternalLink, Clock } from "lucide-react";
import { isUnresolved, receiptStatus, RECHECK_MS, takeActivityChecks, useActivityStore, type ActivityItem } from "@/store/activity-store";
import { showToast } from "@/store/toast-store";
import { getChainDisplayName, getExplorerTxUrl } from "@/lib/supported-chains";
import { getRpcForChain } from "@/lib/walletconnect/chains";
import { getProvider } from "@/lib/provider";
import { ChainLogo } from "../common/token-icon";
import { shortAddress } from "../common/address-text";
import { Modal } from "../common/modal";

/** Transactions sent from this device, grouped by day, with live status. */
export function ActivityList({ address }: { address: string }) {
  const all = useActivityStore((s) => s.items);
  const owner = address.toLowerCase();
  const items = useMemo(() => all.filter((i) => i.owner === owner), [all, owner]);
  const unresolved = items.some(isUnresolved);

  // Read a fresh batch each round. Resolving a row must not restart polling
  // for every other row, and slow responses must not stack up between rounds.
  useEffect(() => {
    if (!unresolved) return;
    let cancelled = false;
    let returning = true;
    let timer: ReturnType<typeof setTimeout>;
    async function check() {
      if (!document.hidden && navigator.onLine !== false) {
        const { items, update } = useActivityStore.getState();
        const batch = takeActivityChecks(items, owner, returning);
        returning = false;
        await Promise.all(batch.map(async (item) => {
          try {
            const rpc = getRpcForChain(item.chainId);
            if (!rpc) return;
            const receipt = await getProvider(item.chainId, rpc).getTransactionReceipt(item.hash);
            const status = receiptStatus(item.hash, receipt);
            if (!cancelled && status) update(item, { status });
          } catch {
            // A provider outage doesn't establish a transaction outcome.
          }
        }));
      } else returning = true;
      if (!cancelled) timer = setTimeout(check, RECHECK_MS);
    }
    timer = setTimeout(check, 0);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [owner, unresolved]);

  const groups = useMemo(() => {
    const out: { label: string; items: ActivityItem[] }[] = [];
    for (const item of items) {
      const label = dayLabel(item.timestamp);
      const last = out[out.length - 1];
      if (last?.label === label) last.items.push(item);
      else out.push({ label, items: [item] });
    }
    return out;
  }, [items]);

  if (items.length === 0) {
    return (
      <div className="text-center px-6 py-16">
        <span className="mx-auto mb-4 w-12 h-12 rounded-full bg-(--sw-fill-strong) flex items-center justify-center">
          <Clock className="w-5 h-5 text-(--sw-ink-soft)" aria-hidden="true" />
        </span>
        <p className="text-sm font-semibold text-(--sw-ink)">No activity yet</p>
        <p className="text-sm text-(--sw-muted) mt-1 max-w-xs mx-auto">
          Sends, swaps and dApp transactions you make from this device show up here.
        </p>
      </div>
    );
  }

  return (
    <div className="px-2 sm:px-3 pb-3">
      {unresolved && (
        <p className="sw-callout sw-callout-warn mx-2 mt-3">
          Unconfirmed transactions may still go through. Check the transaction hash before trying again.
        </p>
      )}
      {groups.map((group) => (
        <section key={group.label} className="pt-3">
          <h3 className="px-2 pb-1 text-xs font-semibold text-(--sw-muted)">{group.label}</h3>
          <ul>
            {group.items.map((item) => (
              <ActivityRow key={`${item.chainId}:${item.hash}`} item={item} />
            ))}
          </ul>
        </section>
      ))}
      <div className="flex items-center justify-between gap-3 px-2 pt-4 text-xs text-(--sw-muted)">
        <span>Kept on this device only.</span>
        <ClearHistory key={owner} owner={owner} unresolved={unresolved} />
      </div>
    </div>
  );
}

function ClearHistory({ owner, unresolved }: { owner: string; unresolved: boolean }) {
  const [confirming, setConfirming] = useState(false);
  const close = () => setConfirming(false);
  const clear = () => {
    close();
    try {
      useActivityStore.getState().clear(owner);
    } catch {
      showToast("Couldn’t save this change. History may return when you reopen the app.", "error");
    }
  };
  return (
    <>
      <button onClick={() => setConfirming(true)} className="py-3 font-semibold hover:text-(--sw-ink)">
        Clear history
      </button>
      {confirming && (
        <Modal onClose={close} labelledBy="clear-activity-title">
          <div className="p-5 max-h-[90dvh] overflow-y-auto">
            <h2 id="clear-activity-title" className="text-lg font-bold text-(--sw-ink)">Clear history?</h2>
            <p className="mt-2 text-sm text-(--sw-ink-soft)">
              This permanently removes activity for {shortAddress(owner)} from this device. It won’t cancel any transactions.
            </p>
            {unresolved && (
              <p className="sw-callout sw-callout-warn mt-3">
                Some transactions are unconfirmed. Save their hashes before clearing history.
              </p>
            )}
            <div className="mt-5 grid grid-cols-2 gap-3 text-sm">
              <button className="sw-btn-ghost py-3" onClick={close} data-autofocus>Cancel</button>
              <button className="sw-btn-primary py-3" onClick={clear}>Clear history</button>
            </div>
          </div>
        </Modal>
      )}
    </>
  );
}

function ActivityRow({ item }: { item: ActivityItem }) {
  const url = getExplorerTxUrl(item.chainId, item.hash);
  const { title, detail, Icon } = describe(item);
  const time = new Date(item.timestamp).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  const network = getChainDisplayName(item.chainId);

  const content = (
    <>
      <span className="relative w-9 h-9 shrink-0">
        <span className="w-9 h-9 rounded-full bg-(--sw-fill-strong) text-(--sw-ink) flex items-center justify-center">
          <Icon className="w-4 h-4" aria-hidden="true" />
        </span>
        <span className="absolute -right-0.5 -bottom-0.5 w-3.5 h-3.5 rounded-full ring-2 ring-(--sw-surface) bg-(--sw-surface) overflow-hidden">
          <ChainLogo chainId={item.chainId} className="w-full h-full" />
        </span>
      </span>
      <span className="flex-1 min-w-0">
        <span className="block text-sm font-semibold text-(--sw-ink) truncate">{title}</span>
        <span className="block text-xs text-(--sw-muted) truncate">
          {detail ? `${detail} · ` : ""}
          {time} · {network}
        </span>
      </span>
      <StatusPill status={item.status} />
      {url && <ExternalLink className="w-3.5 h-3.5 text-(--sw-muted) opacity-0 group-hover:opacity-100 transition-opacity" aria-hidden="true" />}
    </>
  );

  const cls = "group flex items-center gap-3 px-2 py-2.5 rounded-xl transition-colors";
  return (
    <li>
      {url ? (
        <a href={url} target="_blank" rel="noopener noreferrer" className={`${cls} hover:bg-(--sw-fill)`}>
          {content}
          <span className="sr-only">View on explorer</span>
        </a>
      ) : (
        <div className={cls}>{content}</div>
      )}
      {(isUnresolved(item) || !url) && (
        <details className="ml-14 mr-2 mb-2 text-xs text-(--sw-ink-soft)">
          <summary className="cursor-pointer py-1.5">
            Transaction hash <span className="sw-mono">{shortAddress(item.hash)}</span>
          </summary>
          <code className="block sw-mono break-all select-all py-1" dir="ltr" translate="no">{item.hash}</code>
        </details>
      )}
    </li>
  );
}

function StatusPill({ status }: { status: ActivityItem["status"] }) {
  if (status === "success") return <span className="sr-only">Confirmed</span>;
  if (status === "failed") {
    return <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-(--sw-down-bg) text-(--sw-down)">Failed</span>;
  }
  if (status === "dropped") {
    return <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-(--sw-fill-strong) text-(--sw-ink-soft)">Unconfirmed</span>;
  }
  return (
    <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-(--sw-warn-bg) text-(--sw-warn) inline-flex items-center gap-1">
      <span className="w-1.5 h-1.5 rounded-full bg-current animate-pulse" aria-hidden="true" />
      Pending
    </span>
  );
}

function describe(item: ActivityItem): { title: string; detail?: string; Icon: typeof ArrowUpRight } {
  const confirmed = item.status === "success";
  switch (item.kind) {
    case "send":
      return {
        title: `${confirmed ? "Sent" : "Transfer"} ${item.fromAmount ?? ""} ${item.fromToken ?? ""}`.trim(),
        detail: item.recipient ? `To ${shortAddress(item.recipient)}` : undefined,
        Icon: ArrowUpRight,
      };
    case "swap":
      return {
        title: `${confirmed ? "Swapped" : "Swap"} ${item.fromToken ?? ""} → ${item.toToken ?? ""}`,
        detail: item.fromAmount && item.toAmount ? `${item.fromAmount} → ${item.toAmount}` : undefined,
        Icon: Repeat2,
      };
    case "nft":
      return {
        title: `${confirmed ? "Sent" : "Transfer"} ${item.label || "NFT"}`,
        detail: item.recipient ? `To ${shortAddress(item.recipient)}` : undefined,
        Icon: ImageIcon,
      };
    case "approve":
      return {
        title: confirmed ? `Approved ${item.fromToken ?? "token"}` : `${item.fromToken ?? "Token"} approval`,
        detail: "Spending allowance",
        Icon: confirmed ? ShieldCheck : Shield,
      };
    case "dapp":
    default:
      return { title: item.label ? `${item.label} transaction` : "dApp transaction", Icon: Globe };
  }
}

function dayLabel(ts: number): string {
  const d = new Date(ts);
  const today = new Date();
  const yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);
  if (d.toDateString() === today.toDateString()) return "Today";
  if (d.toDateString() === yesterday.toDateString()) return "Yesterday";
  return d.toLocaleDateString([], { month: "short", day: "numeric", year: d.getFullYear() === today.getFullYear() ? undefined : "numeric" });
}
