import { knobs, net } from "../scenario";
import { BALANCES, IMAGES, PRICES } from "../fixtures";
import { tokenKey } from "@/lib/token-lists";

export async function getTokenPricesWithAddresses(tokens: Array<{ symbol: string; address: string }>) {
  await net();
  const out: Record<string, number> = {};
  for (const t of tokens) out[tokenKey(t)] = knobs.pricing ? (PRICES[t.symbol] ?? 0) : 0;
  return out;
}
export async function fetchTokenDataByContract(address: string) {
  await net();
  const t = BALANCES[address.toLowerCase()];
  return t ? { symbol: t.symbol, name: t.name, decimals: t.decimals, price: PRICES[t.symbol] ?? 0, imageUrl: IMAGES[t.symbol.toUpperCase()] ?? null } : null;
}
export function clearPriceCache() {}
