import { ethers } from "ethers";
import { feeFields } from "./card/tx";

interface WalletSession {
  address: string | null;
  keySlot: number | null;
  chainId: number;
  rpcUrl: string;
}

export function sameSession(a: WalletSession, b: WalletSession) {
  return a.address === b.address && a.keySlot === b.keySlot && a.chainId === b.chainId && a.rpcUrl === b.rpcUrl;
}

const erc20 = new ethers.Interface(["function transfer(address to, uint256 amount) returns (bool)"]);

/** Price the exact fee fields the card will sign, including Base's legacy gas price. */
export function quoteGas(chainId: number, estimate: bigint, feeData: ethers.FeeData, isNative = false) {
  const fields = feeFields(chainId, feeData);
  const price = fields.gasPrice ?? fields.maxFeePerGas;
  if (price == null || estimate <= 0n) {
    throw new Error("Couldn't estimate the network fee. Try again in a moment.");
  }
  const gasLimit = isNative && estimate === 21000n ? estimate : (estimate * 120n) / 100n;
  return { gasLimit, feeWei: gasLimit * BigInt(price), fields };
}

interface Transfer {
  chainId: number;
  from: string;
  tokenAddress: string;
  to: string;
  amountWei: bigint;
}

/** Prepare one transfer for review. Only the pending nonce is added at signing. */
export async function prepareTransfer(
  provider: Pick<ethers.Provider, "estimateGas" | "getFeeData" | "getBalance">,
  { chainId, from, tokenAddress, to, amountWei }: Transfer
) {
  const isNative = tokenAddress === "native";
  const call = isNative
    ? { to, value: amountWei, data: "0x" }
    : { to: tokenAddress, value: 0n, data: erc20.encodeFunctionData("transfer", [to, amountWei]) };

  // A native recipient can be a contract. Never substitute a plain transfer
  // limit when the RPC couldn't estimate its execution.
  const [estimate, feeData, balance] = await Promise.all([
    provider.estimateGas({ ...call, from }),
    provider.getFeeData(),
    provider.getBalance(from),
  ]);
  const { gasLimit, feeWei, fields } = quoteGas(chainId, estimate, feeData, isNative);
  const transaction = balance < call.value + feeWei ? null : { ...call, chainId, gasLimit, ...fields };
  return { transaction, feeWei };
}
