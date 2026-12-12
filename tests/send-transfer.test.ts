import { describe, expect, it } from "vitest";
import { ethers } from "ethers";
import { buildUnsignedTx } from "@/lib/card/tx";
import { prepareTransfer, quoteGas, sameSession } from "@/lib/send-transfer";

const send = {
  from: "0x" + "11".repeat(20),
  to: "0x" + "22".repeat(20),
  tokenAddress: "native",
  chainId: 1,
  amountWei: 1234567n,
};
const token = "0x" + "33".repeat(20);
const fees = new ethers.FeeData(3n, 7n, 2n);

function provider(balance: bigint, estimate = 21000n) {
  return {
    async estimateGas() { return estimate; },
    async getFeeData() { return fees; },
    async getBalance() { return balance; },
  };
}

describe("transfer review", () => {
  it("requires the same wallet, key slot, chain and RPC before signing and broadcast", () => {
    const session = { address: send.from, keySlot: 9, chainId: 1, rpcUrl: "https://example.invalid" };
    expect(sameSession(session, { ...session })).toBe(true);
    for (const change of [{ address: send.to }, { keySlot: 1 }, { chainId: 2 }, { rpcUrl: "https://other.invalid" }]) {
      expect(sameSession(session, { ...session, ...change })).toBe(false);
    }
  });

  it("prices the actual legacy transaction on Base even with EIP-1559 fee data", async () => {
    const fee = 21000n * 3n;
    const { transaction, feeWei } = await prepareTransfer(provider(send.amountWei + fee), { ...send, chainId: 8453 });
    expect(feeWei).toBe(fee);
    expect(transaction).toMatchObject({ chainId: 8453, type: 0, to: send.to, value: send.amountWei, data: "0x" });
    const unsigned = buildUnsignedTx({ ...transaction, nonce: 7 });
    expect(unsigned.gasLimit * unsigned.gasPrice!).toBe(feeWei);
  });

  it("checks the live native balance against the amount plus the gas cap", async () => {
    const needed = send.amountWei + 21000n * 7n;
    expect((await prepareTransfer(provider(needed - 1n), send)).transaction).toBeNull();
    expect((await prepareTransfer(provider(needed), send)).transaction).toMatchObject({ gasLimit: 21000n, maxFeePerGas: 7n });
  });

  it("keeps the estimated ERC-20 contract, recipient, units and cap when adding the nonce", async () => {
    const gasLimit = 60000n;
    const fee = gasLimit * 7n;
    const draft = { ...send, tokenAddress: token };
    const { transaction, feeWei } = await prepareTransfer(provider(fee, 50000n), draft);
    const unsigned = buildUnsignedTx({ ...transaction, nonce: 8 });
    expect(unsigned.to).toBe(token);
    expect(unsigned.value).toBe(0n);
    expect(unsigned.data).toBe("0xa9059cbb" + send.to.slice(2).padStart(64, "0") + send.amountWei.toString(16).padStart(64, "0"));
    expect(unsigned.maxPriorityFeePerGas).toBe(2n);
    expect(unsigned.gasLimit * unsigned.maxFeePerGas!).toBe(feeWei);
    expect(feeWei).toBe(fee);
    expect((await prepareTransfer(provider(fee - 1n, 50000n), draft)).transaction).toBeNull();
  });

  it("doesn't guess a 21000 gas limit after an RPC error on a native transfer", async () => {
    const rpc = { ...provider(9999999n), async estimateGas() { throw new Error("timeout"); } };
    await expect(prepareTransfer(rpc, send)).rejects.toThrow("timeout");
  });

  it("buffers contract execution even for native value transfers", () => {
    expect(quoteGas(1, 50000n, fees, true).gasLimit).toBe(60000n);
  });

  it("distinguishes unavailable fee data from a valid zero gas price", () => {
    expect(() => quoteGas(1, 21000n, new ethers.FeeData(null, null, null))).toThrow("network fee");
    expect(() => quoteGas(8453, 21000n, new ethers.FeeData(null, 7n, 2n))).toThrow("network fee");
    expect(() => quoteGas(1, 0n, fees)).toThrow("network fee");
    expect(quoteGas(1, 21000n, new ethers.FeeData(0n, null, null)).feeWei).toBe(0n);
  });
});
