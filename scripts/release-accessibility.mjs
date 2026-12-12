// Run against a local static Ladle build. Only the open app surface is scanned.
// Browser emulation cannot verify real assistive technology or card hardware.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const axe = require.resolve("axe-core/axe.min.js");
const port = Number(process.env.LADLE_PORT ?? 61000);
assert(Number.isInteger(port) && port > 0 && port <= 65535);
const origin = "http://127.0.0.1:" + port;
const browser = await chromium.launch();
const failures = [];
const stories = [
  ["welcome--hosted-phone", "text=Tap your Burner"],
  ["welcome--card-reader-bridge-not-running", "text=Set it up"],
  ["dashboard--overview", "text=Coinbase Wrapped BTC"],
  ["dashboard--receive", 'img[alt="QR code of your wallet address"]'],
  ["send--start", "#send-recipient"],
  ["send--review", 'button:has-text("Confirm and sign")'],
  ["swap--quote", "text=OpenBurner fee"],
  ["dashboard--phone-session-ended", 'button:has-text("Reconnect phone")'],
];

async function preview(story, theme, selector) {
  const page = await browser.newPage({
    serviceWorkers: "block", viewport: { width: 390, height: 844 }, reducedMotion: "reduce",
  });
  page.on("pageerror", e => failures.push([story, theme, e.message]));
  await page.route("**/*", route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
  await page.routeWebSocket("**/*", () => {});
  await page.goto(origin + "/?mode=preview&theme=" + theme + "&story=" + story);
  await page.locator(selector).first().waitFor();
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(500);
  return page;
}

async function scan(story, theme, selector) {
  const page = await preview(story, theme, selector);
  await page.addScriptTag({ path: axe });
  const violations = await page.evaluate(async () => {
    const scope = document.querySelector('[role="dialog"]') ?? document.querySelector(".sw-screen") ?? document.body;
    const report = await window.axe.run(scope, {
      runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"] },
    });
    return report.violations.map(v => [v.id, v.nodes.map(n => n.target)]);
  });
  if (violations.length) failures.push([story, theme, violations]);
  console.log(story, theme, violations.length, "rules failed");
  await page.close();
}

async function keyboard() {
  const page = await preview("swap--choose-token", "light", '[role="listbox"]');
  const search = page.getByRole("textbox", { name: "Search tokens", exact: true });
  const options = page.getByRole("option");
  await search.focus();
  await page.keyboard.press("ArrowDown");
  const active = locator => locator.evaluate(el => el === document.activeElement);
  assert(await active(options.first()));
  await page.keyboard.press("End");
  assert(await active(options.last()));
  await page.keyboard.press("Home");
  assert(await active(options.first()));
  await page.keyboard.press("ArrowDown");
  assert(await active(options.nth(1)));
  await page.keyboard.press("ArrowUp");
  assert(await active(options.first()));
  await search.fill("USDC");
  await page.keyboard.press("ArrowDown");
  assert(await active(options.first()));
  await page.keyboard.press("Enter");
  await page.getByRole("button", { name: /Change token to receive, currently USDC/ }).waitFor();
  assert.equal(await page.getByRole("listbox").count(), 0);
  console.log("PASS keyboard navigation, filtering and token selection");
  await page.close();
}

try {
  await keyboard();
  for (const [story, selector] of stories) {
    for (const theme of ["light", "dark"]) await scan(story, theme, selector);
  }
  assert.deepEqual(failures, []);
} finally {
  await browser.close();
}
