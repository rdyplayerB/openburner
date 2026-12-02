import { describe, it, expect } from "vitest";
import { validateSwapQuote, type SwapQuote } from "@/lib/swap-api";

const HOLDER = "0x0000000000001fF3684f28c67538d4D072C22734";
const NATIVE = "0xEeeeeEeeeEeEeeEeEeEeeEEEeeeeEeeeeeeeEEeE";
const USDC = "0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48";
const WETH = "0xC02aaA39b223FE8D0A0e5C4F27eAD9083C756Cc2";
const ATTACKER = "0x2222222222222222222222222222222222222222";

function quote(over: Partial<SwapQuote> = {}, tx: Partial<SwapQuote["transaction"]> = {}): SwapQuote {
  return {
    sellToken: USDC,
    buyToken: WETH,
    sellAmount: "1000000",
    buyAmount: "500",
    minBuyAmount: "490",
    allowanceTarget: HOLDER,
    blockNumber: "1",
    liquidityAvailable: true,
    transaction: { to: HOLDER, data: "0x12345678", gas: "200000", gasPrice: "1", value: "0", ...tx },
    ...over,
  };
}

const erc20Sell = { sellToken: USDC, buyToken: WETH, sellAmount: "1000000" };
const nativeSell = { sellToken: "native", buyToken: USDC, sellAmount: "1000000" };

describe("swap quote validation", () => {
  it("accepts a quote that matches the request", () => {
    expect(validateSwapQuote(quote(), erc20Sell)).toBe(true);
    expect(validateSwapQuote(quote({ sellToken: NATIVE, buyToken: USDC }, { value: "1000000" }), nativeSell)).toBe(true);
  });

  it("refuses a different sell amount or token pair", () => {
    expect(validateSwapQuote(quote({ sellAmount: "9000000" }), erc20Sell)).toBe(false);
    expect(validateSwapQuote(quote({ buyToken: ATTACKER }), erc20Sell)).toBe(false);
    expect(validateSwapQuote(quote({ sellToken: WETH }), erc20Sell)).toBe(false);
  });

  it("refuses an approval or call target that isn't 0x's AllowanceHolder", () => {
    expect(validateSwapQuote(quote({ allowanceTarget: ATTACKER }), erc20Sell)).toBe(false);
    expect(validateSwapQuote(quote({}, { to: ATTACKER }), erc20Sell)).toBe(false);
    expect(validateSwapQuote(quote({}, { to: USDC }), erc20Sell)).toBe(false);
  });

  it("refuses native value the user didn't ask to spend", () => {
    expect(validateSwapQuote(quote({}, { value: "1" }), erc20Sell)).toBe(false);
    expect(validateSwapQuote(quote({ sellToken: NATIVE, buyToken: USDC }, { value: "1000001" }), nativeSell)).toBe(false);
    expect(validateSwapQuote(quote({ sellToken: NATIVE, buyToken: USDC }, { value: "0" }), nativeSell)).toBe(false);
  });

  it("refuses malformed quotes", () => {
    expect(validateSwapQuote({} as SwapQuote, erc20Sell)).toBe(false);
    expect(validateSwapQuote(quote({ liquidityAvailable: false }), erc20Sell)).toBe(false);
    expect(validateSwapQuote(quote({}, { data: "0x" }), erc20Sell)).toBe(false);
  });
});
