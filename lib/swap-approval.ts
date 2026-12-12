import type { ethers } from "ethers";
import type { SwapQuote } from "./swap-api";
import type { AllowanceInfo } from "./token-allowance";
import { receiptStatus } from "@/store/activity-store";
import { broadcastSigned, BroadcastUncertainError } from "./broadcast";

/** Never apply an allowance fetched for a different token, amount or spender. */
export function allowanceMatchesQuote(info: AllowanceInfo | null, quote: SwapQuote, token: string): boolean {
  if (token === "native") return true;
  return !!info &&
    info.tokenAddress.toLowerCase() === token.toLowerCase() &&
    info.spender.toLowerCase() === quote.allowanceTarget?.toLowerCase() &&
    info.requiredAmount === quote.sellAmount;
}

/** A swap can proceed only after an explicit success receipt for its approval. */
export async function submitSwapApproval(
  provider: ethers.Provider,
  signed: string,
  onPending: (hash: string) => void
): Promise<{ hash: string; status: "success" | "failed" | "pending" }> {
  let hash: string;
  try {
    hash = await broadcastSigned(provider, signed);
  } catch (error) {
    if (!(error instanceof BroadcastUncertainError)) throw error;
    onPending(error.hash);
    return { hash: error.hash, status: "pending" };
  }

  onPending(hash);
  // If the RPC stops answering after broadcast, Activity can still settle it.
  const receipt = await provider.waitForTransaction(hash, 1, 120_000).catch(() => null);
  return { hash, status: receiptStatus(hash, receipt) ?? "pending" };
}
