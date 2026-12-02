import { describe, it, expect } from "vitest";
import { ethers } from "ethers";
import { MAX_UNESTIMATED_GAS, prepareTxGas, previewTxFee } from "@/lib/walletconnect/gas";

const ME = "0x1111111111111111111111111111111111111111";
const TO = "0x2222222222222222222222222222222222222222";
const GWEI = 1_000_000_000n;

function fakeProvider(estimate: bigint | null, feeData = new ethers.FeeData(GWEI, 3n * GWEI, GWEI)) {
  return {
    async estimateGas() {
      if (estimate === null) throw new Error("execution reverted");
      return estimate;
    },
    async getFeeData() {
      return feeData;
    },
  } as unknown as ethers.Provider;
}

const tx = (gas?: bigint) => ({ to: TO, data: "0x", value: 0n, gas });

describe("prepareTxGas", () => {
  it("adds 20% to the estimate when the dApp gives no gas", async () => {
    expect(await prepareTxGas(fakeProvider(50_000n), ME, tx())).toEqual({ gasLimit: 60_000n, estimated: true });
  });

  it("keeps the dApp's gas when it is under three times the estimate", async () => {
    expect(await prepareTxGas(fakeProvider(50_000n), ME, tx(80_000n))).toEqual({ gasLimit: 80_000n, estimated: true });
  });

  it("caps the dApp's gas at three times the estimate", async () => {
    expect(await prepareTxGas(fakeProvider(50_000n), ME, tx(500_000n))).toEqual({ gasLimit: 150_000n, estimated: true });
  });

  it("caps the dApp's gas at 1M when the estimate fails", async () => {
    expect(await prepareTxGas(fakeProvider(null), ME, tx(2_000_000n))).toEqual({
      gasLimit: MAX_UNESTIMATED_GAS,
      estimated: false,
    });
  });

  it("falls back to 120000 when the estimate fails and the dApp gives no gas", async () => {
    expect(await prepareTxGas(fakeProvider(null), ME, tx())).toEqual({ gasLimit: 120_000n, estimated: false });
  });
});

describe("previewTxFee", () => {
  it("uses maxFeePerGas for an EIP-1559 network", async () => {
    expect(await previewTxFee(fakeProvider(50_000n), 1, ME, tx())).toEqual({
      gasLimit: 60_000n,
      maxFeeWei: 60_000n * 3n * GWEI,
      estimated: true,
    });
  });

  it("uses gasPrice on Base, which is signed as legacy", async () => {
    expect(await previewTxFee(fakeProvider(50_000n), 8453, ME, tx())).toEqual({
      gasLimit: 60_000n,
      maxFeeWei: 60_000n * GWEI,
      estimated: true,
    });
  });
});
