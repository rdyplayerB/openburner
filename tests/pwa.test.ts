import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { describe, expect, it, vi } from "vitest";
import manifest from "../public/manifest.json";

const workerSource = readFileSync(new URL("../public/sw.js", import.meta.url), "utf8");
const origin = "https://wallet.example";
const chunk = "/_next/static/chunks/test.js";

function asset(type = "text/javascript", policy = "public, immutable") {
  return new Response("asset", { headers: { "Content-Type": type, "Cache-Control": policy } });
}

// Exercise the public worker as shipped, with only in-memory storage and fetch.
function worker() {
  const handlers: Record<string, (event: object) => void> = {};
  const claim = vi.fn();
  const fetch = vi.fn(async () => asset());
  const entries = new Map<string, Response>();
  const cache = {
    match: async (url: string) => entries.get(url)?.clone(),
    put: async (url: string, response: Response) => { entries.set(url, response); },
    keys: async () => [...entries.keys()],
    delete: async (url: string) => entries.delete(url),
  };
  const caches = {
    keys: vi.fn(async (): Promise<string[]> => []),
    delete: vi.fn(async (name: string) => !!name),
    open: vi.fn(async () => cache),
  };
  const self = {
    location: new URL("/sw.js?v=test", origin),
    clients: { claim },
    addEventListener(name: string, handler: (event: object) => void) { handlers[name] = handler; },
  };
  runInNewContext(workerSource, { self, fetch, caches, URL, Response });

  async function dispatch(path?: string, options: Partial<Request> = {}) {
    const work: Promise<unknown>[] = [];
    let result: Promise<Response> | undefined;
    handlers[path ? "fetch" : "activate"]({
      request: path && {
        method: "GET", url: new URL(path, origin).href, headers: new Headers(), destination: "script", ...options,
      },
      waitUntil: (task: Promise<unknown>) => work.push(task),
      respondWith: (task: Promise<Response>) => { result = task; },
    });
    const response = await result;
    await Promise.all(work);
    return response;
  }
  return { dispatch, entries, caches, claim, fetch };
}

describe("PWA lifecycle", () => {
  it("references shipped install assets at the advertised sizes", () => {
    expect(manifest.id).toBe(manifest.start_url);
    const { screenshots = [] } = manifest as typeof manifest & { screenshots?: typeof manifest.icons };
    const shortcutIcons = manifest.shortcuts.flatMap((shortcut) => shortcut.icons);
    for (const item of [...manifest.icons, ...shortcutIcons, ...screenshots]) {
      const bytes = readFileSync(new URL(`../public${item.src}`, import.meta.url));
      if (item.type === "image/png") {
        expect(`${bytes.readUInt32BE(16)}x${bytes.readUInt32BE(20)}`).toBe(item.sizes);
      }
    }
  });

  it("prunes only obsolete OpenBurner asset caches", async () => {
    const { dispatch, caches, claim } = worker();
    caches.keys.mockResolvedValue([
      "another-app", "openburner-settings", "openburner-static-v3-test",
      "openburner-images-v3-test", "openburner-token-images-v3",
      "openburner-static", "openburner-images-old", "openburner-token-images-v2",
    ]);
    await dispatch();
    expect(caches.delete.mock.calls.flat()).toEqual([
      "openburner-static", "openburner-images-old", "openburner-token-images-v2",
    ]);
    expect(claim).toHaveBeenCalledOnce();
  });

  it("stays usable when storage is unavailable", async () => {
    const { dispatch, caches, claim } = worker();
    caches.keys.mockRejectedValue(new Error("storage blocked"));
    caches.open.mockRejectedValue(new Error("storage blocked"));
    await dispatch();
    expect(claim).toHaveBeenCalledOnce();
    expect(await (await dispatch(chunk))?.text()).toBe("asset");
  });

  it("keeps documents out of storage and offers a clean retry only on connection failure", async () => {
    const { dispatch, caches, fetch } = worker();
    const navigation = { mode: "navigate", destination: "document" } as const;
    fetch.mockResolvedValueOnce(new Response("server error", { status: 500 }));
    expect((await dispatch("/", navigation))?.status).toBe(500);
    fetch.mockRejectedValueOnce(new Error("offline"));
    const response = await dispatch("/?session=example-secret", navigation);
    expect(response?.status).toBe(503);
    expect(response?.headers.get("Cache-Control")).toBe("no-store");
    const html = await response?.text();
    expect(html).toContain('href="/"');
    expect(html).not.toMatch(/example-secret|<script/i);
    expect(await dispatch("/api/config-status", navigation)).toBeUndefined();
    expect(caches.open).not.toHaveBeenCalled();
  });

  it("ignores dynamic, authenticated, and unrelated requests", async () => {
    const { dispatch, caches, fetch } = worker();
    await dispatch("/api/coingecko");
    await dispatch("/?_rsc=123");
    await dispatch("https://rpc.example/_next/static/call.js");
    await dispatch(chunk, { method: "POST" });
    await dispatch(chunk, { headers: new Headers({ Authorization: "test" }) });
    await dispatch(chunk, { cache: "no-store" });
    await dispatch(chunk + "?key=private");
    await dispatch("/images/avatar.png?address=test", { destination: "image" });
    expect(fetch).not.toHaveBeenCalled();
    expect(caches.open).not.toHaveBeenCalled();
  });

  it("only reuses immutable assets with a public asset type", async () => {
    const { dispatch, fetch, entries } = worker();
    fetch.mockResolvedValueOnce(asset("text/html"))
      .mockResolvedValueOnce(asset("application/json"))
      .mockResolvedValueOnce(asset("text/javascript", "private, immutable"))
      .mockResolvedValueOnce(asset("text/javascript", "no-store, immutable"))
      .mockResolvedValueOnce(asset("text/javascript", "max-age=0"));
    for (let i = 0; i < 5; i++) await dispatch(chunk);
    expect(entries.size).toBe(0);
    await dispatch(chunk);
    await dispatch(chunk);
    expect(fetch).toHaveBeenCalledTimes(6);
    expect([...entries.keys()]).toEqual([origin + chunk]);
  });

  it("serves cached app images while safely refreshing in the background", async () => {
    const { dispatch, fetch } = worker();
    const getLogo = () => dispatch("/images/openburnerlogo.svg", { destination: "image" });
    fetch.mockResolvedValueOnce(asset("image/svg+xml"))
      .mockResolvedValueOnce(asset("text/html"))
      .mockRejectedValueOnce(new Error("offline"));
    await getLogo();
    await getLogo();
    expect((await getLogo())?.headers.get("Content-Type")).toBe("image/svg+xml");
    expect(fetch).toHaveBeenCalledTimes(3);
  });

  it("keeps the CORS token icon cache bounded and skips opaque requests", async () => {
    const { dispatch, entries, fetch } = worker();
    const icon = "https://coin-images.coingecko.com/coins/images/1/small/test.png?1234";
    await dispatch(icon, { destination: "image", mode: "no-cors" });
    expect(fetch).not.toHaveBeenCalled();
    const image = Object.defineProperty(asset("image/png"), "type", { value: "cors" });
    for (let i = 0; i < 300; i++) entries.set(String(i), image);
    fetch.mockResolvedValueOnce(image);
    await dispatch(icon, { destination: "image", mode: "cors" });
    expect(entries.size).toBe(300);
    expect(entries.has("0")).toBe(false);
    expect(entries.has(icon)).toBe(true);
  });
});
