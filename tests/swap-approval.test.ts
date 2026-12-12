import { describe, expect, it } from "vitest";
import { ethers } from "ethers";
import { BroadcastUncertainError } from "@/lib/broadcast";
import { submitSwapApproval } from "@/lib/swap-approval";

const signed = "0x1234";
const hash = ethers.keccak256(signed);

/** Only an in-memory provider sees these disposable bytes. */
function fixture(outcome: "success" | "failed" | "missing" | "unknown" | "unrelated" | "timeout" | "uncertain" | "rejected") {
  const pending: string[] = [];
  const waits: unknown[][] = [];
  const provider = {
    async broadcastTransaction() {
      if (outcome === "uncertain") throw new BroadcastUncertainError(hash);
      if (outcome === "rejected") throw new Error("insufficient funds");
      return { hash };
    },
    async waitForTransaction(...args: unknown[]) {
      waits.push(args);
      if (outcome === "timeout") throw new Error("timeout");
      if (outcome === "missing") return null;
      if (outcome === "unknown") return { hash, status: null };
      if (outcome === "unrelated") return { hash: ethers.keccak256("0x5678"), status: 1 };
      return { hash, status: outcome === "success" ? 1 : 0 };
    },
  } as unknown as ethers.Provider;
  const submit = () => submitSwapApproval(provider, signed, (id) => pending.push(id));
  return { submit, pending, waits };
}

describe("manual and automatic swap approvals", () => {
  it("permits the swap only after a successful receipt", async () => {
    const { submit, waits, pending } = fixture("success");
    expect(await submit()).toEqual({ hash, status: "success" });
    expect(pending).toEqual([hash]);
    expect(waits).toEqual([[hash, 1, 120_000]]);
  });

  it("reports a mined failure", async () => {
    expect(await fixture("failed").submit()).toEqual({ hash, status: "failed" });
  });

  for (const outcome of ["missing", "unknown", "unrelated", "timeout", "uncertain"] as const) {
    it(`keeps one pending approval when the result is ${outcome}`, async () => {
      const { submit, pending, waits } = fixture(outcome);
      expect(await submit()).toEqual({ hash, status: "pending" });
      expect(pending).toEqual([hash]);
      if (outcome === "uncertain") expect(waits).toEqual([]);
    });
  }

  it("keeps a definitive rejection out of Activity", async () => {
    const { submit, pending } = fixture("rejected");
    await expect(submit()).rejects.toThrow("insufficient funds");
    expect(pending).toEqual([]);
  });
});
