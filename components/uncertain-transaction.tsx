"use client";

import { UNCERTAIN_SEND_MESSAGE } from "@/lib/broadcast";
import { Modal } from "./common/modal";

const titles = {
  send: "Send status unknown",
  nft: "Collectible transfer status unknown",
  swap: "Swap status unknown",
  approve: "Approval status unknown",
};

/** Replace the form so an uncertain transaction cannot be signed a second time here. */
export function UncertainTransaction({
  kind,
  hash,
  onClose,
}: {
  kind: keyof typeof titles;
  hash: string;
  onClose: () => void;
}) {
  return (
    <Modal onClose={onClose} labelledBy="uncertain-title">
      <div className="p-5 max-h-[90dvh] overflow-y-auto">
        <h2 id="uncertain-title" className="text-lg font-bold text-(--sw-ink) tracking-tight mb-3">
          {titles[kind]}
        </h2>
        <p role="alert" className="sw-callout sw-callout-warn">
          {kind === "approve"
            ? "Your approval may still confirm. No swap was sent. Check Activity before approving again."
            : UNCERTAIN_SEND_MESSAGE}
        </p>
        <p className="sw-label mt-4 mb-1">Transaction hash</p>
        <p className="sw-mono text-xs break-all select-all text-(--sw-ink-soft) mb-5">{hash}</p>
        <button onClick={onClose} className="sw-btn-primary w-full py-3.5 text-sm">Done</button>
      </div>
    </Modal>
  );
}
