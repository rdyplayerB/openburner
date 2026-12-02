import { describe, it, expect, vi, afterEach } from "vitest";
import { tokenKey } from "@/lib/token-lists";
import { getTokenPricesWithAddresses, sourceFor, clearPriceCache } from "@/lib/price-oracle";
import { batchGetTokenImages, getTokenImage, clearTokenImageCache } from "@/lib/token-icons";

const BASE = 8453;
const USDC = "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913";
const FAKE = "0x00000000000000000000000000000000000bad01";
const realUsdc = { symbol: "USDC", address: USDC, chainId: BASE };
const fakeUsdc = { symbol: "USDC", address: FAKE, chainId: BASE };

function serve(routes: Record<string, unknown>): string[] {
  const urls: string[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => {
      urls.push(url);
      const hit = Object.keys(routes).find((k) => url.includes(k));
      return hit ? new Response(JSON.stringify(routes[hit])) : new Response("{}", { status: 404 });
    })
  );
  return urls;
}

afterEach(() => {
  vi.unstubAllGlobals();
  clearPriceCache();
  clearTokenImageCache();
});

describe("tokenKey", () => {
  it("names the native coin and lowercases contract addresses", () => {
    expect(tokenKey({ address: "native" })).toBe("native");
    expect(tokenKey({})).toBe("native");
    expect(tokenKey({ address: USDC })).toBe(USDC.toLowerCase());
  });
});

describe("prices by token identity", () => {
  it("gives two tokens with the same symbol separate prices", async () => {
    serve({
      "simple/price?": { ethereum: { usd: 2500 }, "usd-coin": { usd: 1 } },
      "simple/token_price/base": { [FAKE]: { usd: 0.0001 } },
    });
    const prices = await getTokenPricesWithAddresses([
      { symbol: "ETH", address: "native", chainId: BASE },
      realUsdc,
      fakeUsdc,
    ]);
    expect(prices).toEqual({ native: 2500, [USDC.toLowerCase()]: 1, [FAKE]: 0.0001 });
  });

  it("prices a copycat symbol only by its contract", () => {
    expect(sourceFor(realUsdc)).toMatchObject({ kind: "id", id: "usd-coin" });
    expect(sourceFor(fakeUsdc)).toMatchObject({ kind: "contract", platform: "base", address: FAKE });
  });
});

describe("icons by token identity", () => {
  it("never gives an unlisted token a symbol-based icon", async () => {
    const urls = serve({ "coins/usd-coin": { image: { small: "https://img.example/usdc.png" } } });
    expect(await getTokenImage(fakeUsdc)).toBeNull();
    expect(urls.some((u) => u.includes(`contract/${FAKE}`))).toBe(true);
    expect(urls.some((u) => u.includes("search") || u.includes("coins/usd-coin"))).toBe(false);
    expect(await getTokenImage(realUsdc)).toBe("https://img.example/usdc.png");
  });

  it("keys icons by address, so a copycat can't take the real logo", async () => {
    serve({
      "coins/usd-coin": { image: { small: "https://img.example/usdc.png" } },
      [`contract/${FAKE}`]: { image: { small: "https://img.example/copy.png" } },
    });
    const images = await batchGetTokenImages([realUsdc, fakeUsdc]);
    expect(images.get(USDC.toLowerCase())).toBe("https://img.example/usdc.png");
    expect(images.get(FAKE)).toBe("https://img.example/copy.png");
  });
});
