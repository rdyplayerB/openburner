// Populate evidence/desktop-after.png and mobile-after.png on the local hosted build.
// An optional second, baseline port alternates fresh contexts on the same browser.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { mkdir } from "node:fs/promises";
const { chromium } = createRequire(import.meta.url)("playwright");
const current = Number(process.env.OPENBURNER_PORT ?? 3000);
const baseline = Number(process.env.BASELINE_PORT ?? 0);
const ports = baseline ? [baseline, current] : [current];
for (const port of ports) assert(Number.isInteger(port) && port > 0 && port <= 65535);
const dir = "docs/release/evidence";
await mkdir(dir, { recursive: true });
const browser = await chromium.launch();
try {
  for (const mobile of [false, true]) {
    const layout = mobile ? "mobile" : "desktop";
    for (let sample = 0; sample < 5; sample++) {
      for (const port of sample % 2 ? [...ports].reverse() : ports) {
        const stage = port === current ? "after" : "before";
        const origin = "http://127.0.0.1:" + port;
        const page = await browser.newPage({
          serviceWorkers: "block", reducedMotion: "reduce",
          viewport: mobile ? { width: 390, height: 844 } : { width: 1280, height: 850 },
          ...(mobile ? { userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148" } : {}),
        });
        const errors = [];
        page.on("pageerror", e => errors.push(e.message));
        await page.route("**/*", r => new URL(r.request().url()).origin === origin ? r.continue() : r.abort());
        await page.routeWebSocket("**/*", () => {});
        await page.goto(origin, { waitUntil: "commit" });
        const label = mobile ? "Tap your Burner" : "Connect with your phone";
        const ms = await page.evaluate(async text => {
          while (![...document.querySelectorAll("button")].some(b =>
            !b.disabled && b.textContent.trim() === text && b.getBoundingClientRect().height > 0)) {
            await new Promise(resolve => requestAnimationFrame(resolve));
            if (performance.now() > 30000) throw new Error("Connection action did not appear");
          }
          return Math.round(performance.now());
        }, label);
        await page.evaluate(() => document.fonts.ready);
        await page.waitForTimeout(800);
        const jsBytes = await page.evaluate(() => performance.getEntriesByType("resource")
          .filter(entry => new URL(entry.name).pathname.endsWith(".js"))
          .reduce((sum, entry) => sum + entry.encodedBodySize, 0));
        assert.deepEqual(errors, []);
        assert.equal(await page.evaluate(() => document.body.scrollWidth <= innerWidth), true);
        if (sample === 0) await page.screenshot({ path: dir + "/" + layout + "-" + stage + ".png", animations: "disabled" });
        console.log(JSON.stringify({ layout, stage, sample: sample + 1, ms, jsBytes }));
        await page.close();
      }
    }
  }
} finally {
  await browser.close();
}
