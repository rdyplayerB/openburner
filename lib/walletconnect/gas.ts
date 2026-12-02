import type { ethers } from "ethers";
import { rpcRateLimiter } from "../rpc-rate-limiter";
import { feeFields, maxFeeWei } from "@/lib/card/tx";

export const MAX_UNESTIMATED_GAS = 1_000_000n;

interface TxGasRequest {
  to?: string;
  data: string;
  value: bigint;
  gas?: bigint;
}

export async function prepareTxGas(
  provider: ethers.Provider,
  from: string,
  tx: TxGasRequest
): Promise<{ gasLimit: bigint; estimated: boolean }> {
  const est = await rpcRateLimiter
    .makeRequest(async () => provider.estimateGas({ from, to: tx.to, data: tx.data, value: tx.value }))
    .catch(() => null);
  let gasLimit: bigint;
  if (tx.gas) {
    const cap = est ? est * 3n : MAX_UNESTIMATED_GAS;
    gasLimit = tx.gas < cap ? tx.gas : cap;
  } else {
    gasLimit = ((est ?? 100000n) * 120n) / 100n;
  }
  return { gasLimit, estimated: est !== null };
}

export async function previewTxFee(
  provider: ethers.Provider,
  chainId: number,
  from: string,
  tx: TxGasRequest
): Promise<{ gasLimit: bigint; maxFeeWei: bigint; estimated: boolean }> {
  const [{ gasLimit, estimated }, feeData] = await Promise.all([
    prepareTxGas(provider, from, tx),
    rpcRateLimiter.makeRequest(async () => provider.getFeeData()),
  ]);
  return { gasLimit, maxFeeWei: maxFeeWei(gasLimit, feeFields(chainId, feeData)), estimated };
}
