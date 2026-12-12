"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Check, Copy, Share2, X } from "lucide-react";
import { Modal } from "../common/modal";
import { AddressText } from "../common/address-text";
import { ChainLogo } from "../common/token-icon";
import { getChainConfig } from "@/lib/supported-chains";

interface ReceiveProps {
  address: string;
  chainId: number;
  chainName: string;
  noun?: string;
  onClose: () => void;
}

/** Never pair an old QR or copy confirmation with a new destination. */
export function ReceiveSheet(props: ReceiveProps) {
  return <ReceiveDetails key={`${props.chainId}:${props.address}`} {...props} />;
}

function ReceiveDetails({ address, chainId, chainName: name, noun = "tokens", onClose }: ReceiveProps) {
  const titleId = useId();
  const addressRef = useRef<HTMLDivElement>(null);
  const [qr, setQr] = useState<string | null>();
  const [feedback, setFeedback] = useState<"copied" | "copyError" | "shareError" | null>(null);
  const copied = feedback === "copied";
  const canShare = typeof navigator !== "undefined" && typeof navigator.share === "function";
  const network = getChainConfig(chainId);
  const chainName = network?.name ?? name;

  useEffect(() => {
    let cancelled = false;
    // High error correction leaves room for the logo in the middle.
    import("qrcode")
      .then((QR) => QR.toDataURL(address, { width: 492, margin: 4, errorCorrectionLevel: "H" }))
      .then((url) => !cancelled && setQr(url))
      .catch(() => !cancelled && setQr(null));
    return () => {
      cancelled = true;
    };
  }, [address]);

  useEffect(() => {
    if (!copied) return;
    const timeout = setTimeout(() => setFeedback(null), 1800);
    return () => clearTimeout(timeout);
  }, [copied]);

  async function copy() {
    setFeedback(null);
    try {
      await navigator.clipboard.writeText(address);
      setFeedback("copied");
    } catch {
      setFeedback("copyError");
      const node = addressRef.current;
      if (node) node.ownerDocument.getSelection()?.selectAllChildren(node);
    }
  }

  async function share() {
    setFeedback(null);
    try {
      await navigator.share({ title: `My ${chainName} address`, text: address });
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return;
      setFeedback("shareError");
    }
  }

  return (
    <Modal
      onClose={onClose}
      labelledBy={titleId}
      className="sw-surface rounded-xl border border-(--sw-line) w-full max-w-sm max-h-full overflow-y-auto"
    >
      <div className="flex items-center justify-between gap-3 px-5 pt-4">
        <h2 id={titleId} className="text-lg font-bold text-(--sw-ink) tracking-tight wrap-anywhere">
          Receive {noun} on{" "}
          <span className="inline-flex items-center gap-1.5 max-w-full align-bottom">
            <ChainLogo chainId={chainId} name={chainName} className="w-5 h-5 shrink-0" />
            <bdi>{chainName}</bdi>
          </span>
        </h2>
        <button type="button" onClick={onClose} className="sw-icon-btn p-3 -mr-3" aria-label="Close">
          <X className="w-5 h-5" aria-hidden="true" />
        </button>
      </div>

      <div className="px-5 pt-1 pb-5">
        <p className="text-sm text-(--sw-ink-soft) mb-4">
          Choose {network ? chainName : `chain ID ${chainId}`} in the sending wallet.
          {qr !== null && " The QR code contains only your address."}
        </p>

        {qr === null ? (
          <p role="status" className="sw-callout sw-callout-info">
            QR code unavailable. Copy the address below instead.
          </p>
        ) : (
          <div className="relative mx-auto w-full max-w-[clamp(184px,35dvh,248px)] aspect-square bg-white rounded-2xl border border-(--sw-line) overflow-hidden">
            {qr ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={qr} alt="QR code of your wallet address" onError={() => setQr(null)} className="w-full h-full" />
            ) : (
              <div className="w-full h-full sw-skeleton" aria-hidden="true" />
            )}
            {qr && network?.logo && (
              <span className="absolute inset-0 flex items-center justify-center pointer-events-none" aria-hidden="true">
                <span className="bg-white w-1/5 aspect-square p-[2.4%] rounded-xl">
                  <ChainLogo chainId={chainId} className="w-full h-full" />
                </span>
              </span>
            )}
          </div>
        )}

        <div ref={addressRef} className="mt-4 rounded-xl bg-(--sw-fill) px-4 py-3 text-center text-balance">
          <AddressText address={address} className="text-[15px]" />
        </div>

        <div role="status">
          {copied && <span className="sr-only">Address copied</span>}
          {feedback === "copyError" && (
            <p className="sw-callout sw-callout-warn mt-3">Copy failed. Use your device’s Copy command on the address above.</p>
          )}
          {feedback === "shareError" && (
            <p className="sw-callout sw-callout-warn mt-3">Couldn’t share. Copy the address instead.</p>
          )}
        </div>
        <div className={`mt-4 grid gap-2 ${canShare ? "grid-cols-[3fr_2fr]" : "grid-cols-1"}`}>
          <button type="button" onClick={copy} className="sw-btn-primary py-3.5 text-sm flex items-center justify-center gap-2">
            {copied ? <Check className="w-4 h-4" aria-hidden="true" /> : <Copy className="w-4 h-4" aria-hidden="true" />}
            {copied ? "Copied" : "Copy address"}
          </button>
          {canShare && (
            <button type="button" onClick={share} className="sw-btn-ghost py-3.5 text-sm flex items-center justify-center gap-2">
              <Share2 className="w-4 h-4" aria-hidden="true" />
              Share
            </button>
          )}
        </div>
      </div>
    </Modal>
  );
}
