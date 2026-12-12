import { afterEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { GET } from "@/app/api/swap/quote/route";
import { AFFILIATE_FEE_RECIPIENT, SWAP_FEE_RATE } from "@/lib/swap-fee";
import { matchesSwapQuote, type SwapQuote } from "@/lib/swap-api";

vi.mock("@/lib/rate-limit", () => ({ rateLimit: async () => null }));

const token = "0x" + "a1".repeat(20);
const buyer = "0x" + "b2".repeat(20);
const taker = "0x" + "c3".repeat(20);
const native = "0xEeeeeEeeeEeEeeEeEeEeeEEEeeeeEeeeeeeeEEeE";

describe("swap fee disclosure", () => {
  afterEach(() => vi.unstubAllGlobals());

  it.each([["price", token], ["quote", "native"]])("keeps the %s fee in the sell token and ignores client overrides", async (endpoint, sellToken) => {
    const request = vi.fn<(url: string, init: RequestInit) => Promise<Response>>()
      .mockResolvedValue(Response.json({ liquidityAvailable: true }));
    vi.stubGlobal("fetch", request);
    const params = new URLSearchParams({
      endpoint, sellToken, buyToken: buyer, taker, sellAmount: "10000", chainId: "8453",
      swapFeeRecipient: taker, swapFeeToken: buyer, swapFeeBps: "999",
    });
    const response = await GET(new NextRequest("http://localhost/api/swap/quote?" + params, {
      headers: { "x-0x-key": "test-key" },
    }));
    expect(response.status).toBe(200);
    expect(request).toHaveBeenCalledTimes(1);
    const [url, init] = request.mock.calls[0];
    const upstream = new URL(url);
    expect(upstream.pathname).toBe("/swap/allowance-holder/" + endpoint);
    expect(upstream.searchParams.get("swapFeeRecipient")).toBe(AFFILIATE_FEE_RECIPIENT);
    expect(upstream.searchParams.get("swapFeeBps")).toBe("88");
    expect(upstream.searchParams.get("swapFeeToken")).toBe(sellToken === "native" ? native : sellToken);
    expect(SWAP_FEE_RATE).toBe("0.88%");
    expect(new Headers(init.headers).get("0x-api-key")).toBe("test-key");
    expect(url).not.toContain("test-key");
  });

  it("rejects a malformed fee or a fee denominated in a different token", () => {
    const matches = (amount: string, feeToken: string) => {
      const quote: SwapQuote = {
        liquidityAvailable: true, sellToken: native, buyToken: buyer,
        sellAmount: "10000", buyAmount: "3", minBuyAmount: "2", blockNumber: "1", allowanceTarget: token,
        fees: { integratorFee: { amount, token: feeToken }, gasFee: null },
        transaction: { to: token, value: "10000", data: "0x12", gas: "50000", gasPrice: "2" },
      };
      return matchesSwapQuote(quote, "native", buyer, 10000n);
    };
    expect(matches("88", native)).toBe(true);
    expect(matches("0", native)).toBe(true);
    expect(matches("88", token)).toBe(false);
    for (const amount of ["1.5", "-1", "10001", "1e2", ""]) expect(matches(amount, native)).toBe(false);
  });
});
