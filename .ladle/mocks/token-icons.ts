import { IMAGES } from "../fixtures";
import { tokenKey } from "@/lib/token-lists";

type IconToken = { symbol: string; address?: string; chainId?: number };

export function getCachedTokenImage(token: IconToken): string | null {
  return IMAGES[token.symbol.toUpperCase()] ?? null;
}
export async function getTokenImage(token: IconToken): Promise<string | null> {
  return getCachedTokenImage(token);
}
export async function batchGetTokenImages(tokens: IconToken[]) {
  const out = new Map<string, string>();
  for (const t of tokens) {
    const url = getCachedTokenImage(t);
    if (url) out.set(tokenKey(t), url);
  }
  return out;
}
export function clearTokenImageCache() {}
export function preloadCommonTokenImages(_chainId: number) {}
