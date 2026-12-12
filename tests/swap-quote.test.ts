import { describe, expect, it } from "vitest";
import { matchesSwapQuote, validateSwapQuote, type SwapQuote } from "@/lib/swap-api";
import { allowanceMatchesQuote } from "@/lib/swap-approval";

const native = "0x" + "Ee".repeat(20);
const token = "0x" + "aa".repeat(20);
const otherToken = "0x" + "bb".repeat(20);
const spender = "0x" + "cc".repeat(20);
const sellWei = 10n ** 16n;
const quote: SwapQuote = {
  sellToken: native,
  buyToken: token,
  sellAmount: sellWei.toString(),
  buyAmount: "25280000",
  minBuyAmount: "25000000",
  allowanceTarget: spender,
  blockNumber: "1",
  liquidityAvailable: true,
  transaction: { to: spender, value: sellWei.toString(), data: "0x12", gas: "50000", gasPrice: "2" },
};

describe("swap quote binding", () => {
  it("rejects the delayed 0.9 ETH response when the current input is 0.01 ETH", () => {
    const previous = { ...quote, sellAmount: (sellWei * 90n).toString() };
    expect(validateSwapQuote(previous, sellWei.toString())).toBe(false);
    expect(matchesSwapQuote(previous, "native", token, sellWei)).toBe(false);
  });

  it("accepts the API native address, local sentinel and alternate address fields", () => {
    expect(matchesSwapQuote(quote, "native", token.toUpperCase(), sellWei)).toBe(true);
    expect(matchesSwapQuote({ ...quote, sellToken: "native" }, "native", token, sellWei)).toBe(true);
    expect(matchesSwapQuote({ ...quote, buyToken: "", buyTokenAddress: token }, "native", token, sellWei)).toBe(true);
  });

  it("rejects a different token on either side, even for the same amount", () => {
    expect(matchesSwapQuote(quote, "native", otherToken, sellWei)).toBe(false);
    expect(matchesSwapQuote({ ...quote, sellToken: otherToken }, "native", token, sellWei)).toBe(false);
  });

  it("rejects a different transaction value even with matching quote labels", () => {
    const edited = { ...quote, transaction: { ...quote.transaction, value: (sellWei + 1n).toString() } };
    expect(matchesSwapQuote(edited, "native", token, sellWei)).toBe(false);
    expect(matchesSwapQuote({ ...quote, sellToken: otherToken }, otherToken, token, sellWei)).toBe(false);
    const erc20 = { ...quote, sellToken: otherToken, transaction: { ...quote.transaction, value: "0" } };
    expect(matchesSwapQuote(erc20, otherToken, token, sellWei)).toBe(true);
  });

  it("rejects fractional base units, missing liquidity and unexpected buy amounts", () => {
    expect(validateSwapQuote({ ...quote, sellAmount: "1.1" })).toBe(false);
    expect(validateSwapQuote({ ...quote, liquidityAvailable: false })).toBe(false);
    expect(validateSwapQuote(quote, quote.sellAmount, "999")).toBe(false);
  });

  it("rejects malformed or impossible minimum received amounts before rendering", () => {
    for (const minBuyAmount of ["invalid", "-10", "1.2", "25280001", "9".repeat(90)]) {
      expect(validateSwapQuote({ ...quote, minBuyAmount })).toBe(false);
    }
    expect(validateSwapQuote({ ...quote, minBuyAmount: quote.buyAmount })).toBe(true);
  });

  it("requires a fresh matching allowance for the token, spender and amount", () => {
    const allowance = {
      tokenAddress: token, spender, requiredAmount: quote.sellAmount, currentAllowance: "0",
      needsApproval: true, isInfinite: false, symbol: "TKN",
    };
    expect(allowanceMatchesQuote(null, quote, "native")).toBe(true);
    expect(allowanceMatchesQuote(null, quote, token)).toBe(false);
    expect(allowanceMatchesQuote(allowance, quote, token)).toBe(true);
    expect(allowanceMatchesQuote(allowance, quote, otherToken)).toBe(false);
    expect(allowanceMatchesQuote(allowance, { ...quote, allowanceTarget: otherToken }, token)).toBe(false);
    expect(allowanceMatchesQuote(allowance, { ...quote, sellAmount: "3" }, token)).toBe(false);
  });
});
