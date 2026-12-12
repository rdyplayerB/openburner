// Disposable browser profiles on a loopback-only, keyless hosted build.
// No card read, external RPC, real pairing or WalletConnect session.
import { createRequire } from "node:module";
import assert from "node:assert/strict";
const { chromium } = createRequire(import.meta.url)("playwright");
const port = Number(process.env.OPENBURNER_PORT ?? 3000);
assert(Number.isInteger(port) && port > 0 && port <= 65535);
const origin = "http://127.0.0.1:" + port;
const url = origin + "/api/config-status";
const config = await fetch(url, { headers: { "Sec-Fetch-Site": "same-origin" } });
assert.equal(config.status, 200);
assert.deepEqual(await config.json(), { alchemy: false, swap: false, coingecko: false, walletconnect: false });
assert.equal((await fetch(url, { headers: { Origin: "https://example.invalid" } })).status, 403);
assert.equal((await fetch(url, { method: "POST" })).status, 405);
assert.equal((await fetch(origin + "/unknown-page")).status, 404);
console.log("PASS hosted API configuration, origin and method guards, unknown route");

const browser = await chromium.launch();
const errors = [];
async function open(mobile) {
  const context = await browser.newContext({
    reducedMotion: "reduce", colorScheme: "light",
    viewport: mobile ? { width: 390, height: 844 } : { width: 1280, height: 850 },
    ...(mobile ? {
      hasTouch: true, isMobile: true,
      userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148",
    } : {}),
  });
  await context.route("**/*", r => new URL(r.request().url()).origin === origin ? r.continue() : r.abort());
  await context.routeWebSocket("**/*", ws => ws.close());
  const page = await context.newPage();
  page.setDefaultTimeout(20000);
  page.on("pageerror", e => errors.push(e.message));
  await page.goto(origin);
  await page.getByRole("heading", { name: "Open your wallet" }).waitFor();
  assert.equal(await page.locator('link[rel="manifest"]').count(), 1);
  assert.equal(await page.locator('meta[name="viewport"]').count(), 1);
  assert.equal(await page.evaluate(() => document.body.scrollWidth <= innerWidth), true);
  await page.getByText(/Swaps include a 0.88%/).waitFor();
  return page;
}

try {
  const desktop = await open(false);
  await desktop.getByRole("button", { name: "Switch to dark mode" }).click();
  await desktop.reload();
  await desktop.getByRole("button", { name: "Switch to light mode" }).waitFor();
  const connect = desktop.getByRole("button", { name: "Connect with your phone" });
  await connect.focus();
  await desktop.keyboard.press("Enter");
  const pairing = desktop.getByRole("dialog");
  await pairing.waitFor();
  await desktop.keyboard.press("Escape");
  await pairing.waitFor({ state: "detached" });
  assert(await connect.evaluate(el => el === document.activeElement));
  console.log("PASS desktop, theme persistence, keyboard pairing cancellation and focus return");

  await desktop.waitForFunction(() => navigator.serviceWorker.controller !== null);
  await desktop.reload();
  await connect.waitFor();
  await desktop.evaluate(() => fetch("/api/config-status").then(r => r.json()));
  const cachedPaths = await desktop.evaluate(async () => {
    const entries = await Promise.all((await caches.keys()).map(async key => (await caches.open(key)).keys()));
    return entries.flat().map(r => new URL(r.url).pathname);
  });
  assert(!cachedPaths.some(path => path === "/" || path.startsWith("/api/")));
  await desktop.context().setOffline(true);
  const offline = await desktop.reload({ waitUntil: "domcontentloaded" });
  assert.equal(offline.status(), 503);
  await desktop.getByRole("heading", { name: "Can’t reach OpenBurner" }).waitFor();
  await desktop.context().setOffline(false);
  await desktop.getByRole("link", { name: "Try again" }).click();
  await connect.waitFor();
  console.log("PASS service worker, cache exclusions, offline page, online retry");
  await desktop.context().close();

  const mobile = await open(true);
  const install = mobile.getByRole("button", { name: /Install OpenBurner/ });
  await mobile.getByRole("button", { name: "Tap your Burner" }).waitFor();
  await install.click();
  await mobile.getByRole("dialog", { name: "Add to Home Screen" }).waitFor();
  await mobile.keyboard.press("Escape");
  await mobile.getByRole("button", { name: "Dismiss install suggestion" }).click();
  await mobile.reload();
  await mobile.getByRole("button", { name: "Tap your Burner" }).waitFor();
  assert.equal(await install.count(), 0);
  assert.deepEqual(errors, []);
  console.log("PASS mobile install guidance, session dismissal, no uncaught browser errors");
} finally {
  await browser.close();
}
