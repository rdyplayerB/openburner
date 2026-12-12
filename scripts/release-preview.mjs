// Re-export from the local Ladle fixtures only. No real dashboard, RPC, card,
// clipboard, pairing link or externally hosted asset is used for launch art.
import { createRequire } from "node:module";
import { readFile, mkdir, stat } from "node:fs/promises";
import { resolve } from "node:path";
import assert from "node:assert/strict";

const { chromium } = createRequire(import.meta.url)("playwright");
const port = Number(process.env.LADLE_PORT ?? 61000);
assert(Number.isInteger(port) && port > 0 && port <= 65535);
const origin = "http://127.0.0.1:" + port;
const output = resolve("docs/release");
for (const folder of ["media", "evidence"]) await mkdir(resolve(output, folder), { recursive: true });
const browser = await chromium.launch();
const dimensions = (width, height) => ({ width, height });

async function capture(story, name, waitFor, width, height, theme = "light") {
  const page = await browser.newPage({ viewport: dimensions(width, height), deviceScaleFactor: 1, reducedMotion: "reduce", serviceWorkers: "block" });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.route("**/*", (r) => new URL(r.request().url()).origin === origin ? r.continue() : r.abort());
  await page.routeWebSocket("**/*", () => {});
  await page.goto(origin + "/?mode=preview&theme=" + theme + "&story=" + story);
  await page.locator(waitFor).first().waitFor({ timeout: 45000 });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(750);
  assert.equal(await page.evaluate(() => document.body.scrollWidth <= innerWidth), true, story + " overflows");
  assert.deepEqual(errors, []);
  await page.screenshot({ path: resolve(output, name + ".png"), animations: "disabled" });
  const review = story === "send--review" ? await page.getByRole("dialog").last().screenshot({ animations: "disabled" }) : null;
  await page.close();
  console.log("Captured", story, width, height);
  return review;
}

async function social(review) {
  const font = await readFile("node_modules/geist/dist/fonts/geist-sans/Geist-Variable.woff2", "base64");
  const flame = await readFile("public/images/openburnerlogo.svg", "base64");
  const page = await browser.newPage({ viewport: dimensions(1280, 640) });
  await page.setContent(`<!doctype html><html lang="en"><meta charset="utf-8"><style>
    @font-face{font-family:Geist;src:url(data:font/woff2;base64,${font});font-weight:100 900}
    *{box-sizing:border-box}
    body{font:24px Geist;margin:0;color:#111114;display:grid;grid-template-columns:58% 42%;height:100vh}
    main{padding:76px 40px 76px 80px;display:flex;flex-direction:column;align-items:start}
    header{font-size:36px;display:flex;align-items:center;font-weight:700;letter-spacing:-.015em;gap:.26em}
    header img{height:1.16em}
    h1{font-size:65px;line-height:1.05;font-weight:730;letter-spacing:-.035em;white-space:nowrap;margin:auto 0 24px}
    p{color:#515158;line-height:1.36;font-size:29px;letter-spacing:-.024em;margin:0 0 auto}
    footer{font-size:21px;font-weight:550;color:#515158;display:flex;gap:18px;align-items:center}
    footer b{font-weight:650;color:#b43c1b}
    aside{background-color:#f1f1f2;background-image:radial-gradient(#d1d1d5 1.2px, transparent 1.2px);background-size:20px 20px;
      display:grid;justify-items:center;align-content:center;gap:12px}
    aside img{height:528px;border:1px solid #c8c8ce;border-radius:16px;background:white}
    aside span{font-size:16px;font-weight:550;color:#515158;background:#f1f1f2;padding:2px 12px}
    </style><main><header><img src="data:image/svg+xml;base64,${flame}" alt="">OpenBurner</header>
    <h1>Your Burner card.<br>Any EVM network.</h1>
    <p>Use your own RPC URL. Check the address<br>and gas before you tap to sign.</p>
    <footer><b>Open source</b> / &nbsp; MIT license</footer></main>
    <aside><img src="data:image/png;base64,${review.toString("base64")}" alt="OpenBurner transaction review">
    <span>Example transfer on Base</span></aside></html>`);
  await page.evaluate(() => document.fonts.ready);
  assert(await page.evaluate(() => document.body.scrollHeight === innerHeight && [...document.images].every(i => i.naturalWidth)));
  const path = resolve(output, "media/github-preview.png");
  await page.screenshot({ path });
  assert((await stat(path)).size < 1_000_000);
  await page.close();
}

try {
  const review = await capture("send--review", "media/review", 'button:has-text("Confirm and sign")', 390, 844);
  await social(review);
  await capture("swap--quote", "media/swap", 'text=OpenBurner fee', 390, 844);
  await capture("dashboard--receive", "evidence/receive-after", 'img[alt="QR code of your wallet address"]', 390, 844);
  await capture("dashboard--overview", "media/dashboard", 'text=Coinbase Wrapped BTC', 1180, 860);
  await capture("welcome--card-reader-bridge-not-running", "evidence/reader-after", 'text=Set it up', 1180, 860);
  await capture("dashboard--phone-session-ended", "media/reconnect", 'button:has-text("Reconnect phone")', 1180, 780);
  await capture("welcome--hosted-phone", "media/phone-dark", 'button:has-text("Tap your Burner")', 390, 844, "dark");
} finally {
  await browser.close();
}
