# OpenBurner release checks

**v1.6.0 verification • December 12, 2026.** Card connections and transaction outcomes were simulated. Physical hardware and end-to-end settlement checks remain open. The original test recommendation was a private beta using test funds only.

[Before and after](evidence/README.md) · [Screenshots and launch copy](media/README.md) · [Run the app](../../README.md#quick-start) · [Hosting configuration](../HOSTING.md)

## What changed for card owners

- The welcome screen shows the right reader instructions and a theme switch. A closed phone tab can be replaced with a fresh QR code. A different card cannot silently take over the saved account.
- Receive names the chain, keeps branding outside the code and makes the full address selectable if clipboard access fails. The QR contains only the address. Choose the matching network in the sending wallet.
- A transfer review retains the amount, destination, chain, call and gas fields used for signing. Max gas excludes separate chain data fees. The review warns about known token contracts. Collectible quantities use whole base units.
- If a broadcast cannot be confirmed, save the hash and check Activity before signing again. A late receipt cannot reopen a dismissed tracker over another form. Older unresolved entries remain eligible for checks.
- Swap shows the minimum, platform fee and available gas estimate before approval. A changed spender or fee after automatic approval stops the second signature. Exact and unlimited approvals remain distinct.
- The installed app can show a self-contained offline retry page. It does not offer offline signing or cache wallet pages for replay.

## Measurements

| Check | Observed result |
|---|---|
| Clean install | Node 24.19.0, npm 11.17.0, 839 packages installed with lifecycle scripts disabled. The archive started with 221 production packages |
| Unit and integration | 145 / 145 tests across 17 files, up from 89 tests. Passed in the workspace and an isolated clean install |
| Types and build | TypeScript passed. Hosted Next.js production build and static Ladle build passed. Ladle emitted 85 examples |
| Lint | 0 errors, 39 warnings, down from 55. React hook warnings and unused symbols remain. The lint dependency version also changed |
| Dependency scan | npm audit and production-only audit each reported 0 findings after updating two ws versions, cross-spawn and TypeScript ESLint. Peer range warnings and deprecated tsconfck remain |
| Production smoke | Passed against both the source build and the extracted archive. Same-origin config booleans, 403 cross-origin, 405 POST, 404, keyboard cancellation, theme persistence, install dismissal, worker cache exclusions, 503 offline view and retry |
| Profiles and upgrade | Chromium waited for the old tab to close, then replaced the previous worker without clearing saved activity or an unrelated cache. A pre-existing Base account retained its slot and network. A missing legacy slot required reconnecting |
| Accessibility | Keyboard token search, arrows, Home, End and Enter passed. Axe 4.14.0 reported zero violations on eight scoped surfaces in each theme at 390 × 844. Scope used WCAG 2.0 and 2.1 A/AA tags. This is a partial scan |
| Functional UI | 23 independent Chromium pairing, cancellation, PIN, timeout and short-screen scenarios passed. Clipboard and sharing tests included Chromium and WebKit with simulated browser capabilities. QR payloads decoded at 320 × 568, 390 × 844, 667 × 375 and 1180 × 800 |
| Transaction simulations | Passed one-wei edit, PIN retry, missing and mismatched receipts, uncertain submission, delayed and expired quotes, changed fee after approval, approval settlement, wrong token, 78-digit quantity and account or chain change checks |
| Packaging | Local USB mode tested with the bridge blocked. Hosted mode recovered after one failed chunk request. No physical device, native install, external signing, live RPC, funded transaction or 0x settlement was exercised |

[Raw timing data](evidence/connection.jsonl) covers five fresh Chromium contexts per layout and revision on loopback. Baseline and candidate order alternated. The timer starts at navigation and stops at the first animation frame with a visible enabled connection button. Resource timing sums encoded JavaScript bodies after fonts and an extra 800 ms. Service workers and outside requests were blocked.

| Layout | Median before | Median after | JS before | JS after |
|---|---:|---:|---:|---:|
| Desktop at 1280 × 850 | 373 ms | 378 ms | 157,016 B | 159,539 B |
| Mobile user agent at 390 × 844 | 376 ms | 361 ms | 516,659 B | 519,278 B |

Treat the differences as noise on a busy shared machine. The candidate transferred about 2.5 KiB more per layout. The mobile NFC dependency stays available on the initial tap. These measurements do not predict real radio, battery, device or card latency.

### Test limitations and retries

- In the [85-example browser sweep](evidence/examples.csv), 82 loaded on the first pass. Invalid address, own-address review and blind signing timed out in concurrent contexts. Each rendered the expected warning on a separate retry. No document-width overflow was detected on the rendered views. These are load and layout checks. They do not exercise every action.
- One development Activity example had a transient initialization error during code changes. It passed on clean reruns and on the final static build. The cause was not isolated. The packaged demo was separately extracted and opened at the transfer review screen.
- Earlier verification caught a missing required minimum in a test fixture and accessibility label mismatches. Both were corrected before the passing runs. The [verification record](evidence/checks.txt) includes the final browser checks.
- The project, support and hardware product pages were reachable. The hosted URL returned HTTP 200 to a headers-only check. This does not establish the health or version of the live wallet. No referral conversion, checkout or sale was tested.

## Launch gates in priority order

- [ ] **Critical before real funds** — Use a test-only Burner on a compatible Android phone, iPhone, paired desktop and supported USB reader. Verify account and slot, PIN retry, lock and resume, wrong card, cancellation, message signing, exact transfer and confirmed receipt on a supported test network. Verify a custom RPC and chain change. Stop on any address, amount or network mismatch.
- [ ] **High** — Obtain a separate transaction and dependency review. Verify 0x spender and target handling, returned calldata, gas, signatures and allowance revocation with the actual supported route. Quote matching checks labels, token addresses and native value. It does not independently prove every effect of arbitrary contract calldata. Test a WalletConnect proposal, rejection, approved request and disconnect against a test dApp.
- [ ] **High** — The owner must confirm control of the fee destination in [swap-fee.ts](../../lib/swap-fee.ts), the 88-basis-point rate, eligible chains, 0x terms and key permissions. Verify fee amount, denomination, gas and receipt end to end in an approved test environment. Check accounting, tax, referral disclosures and local policy with qualified reviewers. Hosted secrets belong on the server. No live key, spending, merchant sandbox or store account was used.
- [ ] **High** — Confirm deployment origins, HTTPS, CSP, server-side API keys, shared rate limits and daily caps, provider budgets, RPC selection and the existing analytics/privacy configuration. Review local storage on shared devices and verify no sensitive details enter logs. No new tracking was added.
- [ ] **Medium** — Test a real installed app upgrade on iOS and Android, assistive technology, large text, native keyboards and camera permissions. Recheck browser support, slow networks and repeated tabs. Review outstanding lint and peer warnings before broad release.
- [ ] **Publication** — Confirm release version, branding rights and the live links. Upload the social preview only after approval. Keep prices, terms and deployment unchanged until the owner signs off.

**Fee evidence.** The [mocked quote route tests](../../tests/swap-fee.test.ts) check price and quote requests, sell-token denomination and ignored client overrides. A 0.05 ETH example shows a 0.00044 ETH OpenBurner fee. A 100 USDC example showed 0.88 USDC. Missing fee metadata displays the requested rate. The fee recipient stayed unchanged. There are no subscriptions, refunds, entitlements or restore-purchase flows in this app. The existing hardware links lead to third-party sellers.

**References.** Review [0x fee responses](https://docs.0x.org/docs/introduction/faq) and [transaction receipts](https://ethereum.org/en/developers/docs/apis/json-rpc/#eth_gettransactionreceipt) when checking integrations. Browser checks used the [WAI listbox pattern](https://www.w3.org/WAI/ARIA/apg/patterns/listbox/), [install criteria](https://web.dev/articles/install-criteria) and [GitHub preview guidance](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/customizing-your-repository/customizing-your-repositorys-social-media-preview). Dependency review included [ws](https://github.com/advisories/GHSA-37g9-w4hg-h9qr), [cross-spawn](https://github.com/advisories/GHSA-w3gc-668g-rf8f) and [minimatch](https://github.com/advisories/GHSA-g3hv-75wg-m249).

## Run and reproduce

Use a fresh directory or worktree with no private environment files. Use Node 24 and npm 11 to match this run. The `build/` downloads in the handoff are local, ignored artifacts.

**Packaged hosted app.** From the repository root, extract into a new directory. It needs the production dependencies. This build has no service keys. Do not supply a PIN during a demo.

```sh
preview=$(mktemp -d)
tar -xzf build/openburner-hosted.tar.gz -C "$preview"
cd "$preview"
npm ci --omit=dev --ignore-scripts
npm run start:hosted -- --hostname 127.0.0.1 --port 3400
```

**Interactive demo.** Extract `build/openburner-demo.zip` and follow `START-HERE.txt`. Alternatively, from source run `npm ci`, then `npm run stories`. The examples simulate card and transaction data. They may load external logos. Use a separate browser profile and sample values only.

**Verification from source.** Run in a disposable copy. The development server is for local USB or QR use. The production build targets hosted mode.

```sh
npm ci --ignore-scripts
npm test
./node_modules/.bin/tsc --noEmit
npm run lint
npm audit --omit=dev
npm audit
npm run build
npm run stories:build
npm run start:hosted -- --hostname 127.0.0.1 --port 3400
```

Serve `ladle-build` in a second terminal with `python3 -m http.server 6266 --bind 127.0.0.1 --directory ladle-build`. Run these checks from the repository root. The optional browser driver stays outside the project lockfile. The smoke script expects all four integration flags to be off.

```sh
tools=$(mktemp -d)
npm install --prefix "$tools" playwright@1.66.0
"$tools/node_modules/.bin/playwright" install chromium
export NODE_PATH="$tools/node_modules" OPENBURNER_PORT=3400 LADLE_PORT=6266
node scripts/release-smoke.mjs
node scripts/release-accessibility.mjs
node scripts/release-measure.mjs
node scripts/release-preview.mjs
```

Set `BASELINE_PORT` to the port of a separately built `0b8b6fc` server to regenerate the paired measurements. Redirect the measurement output to `docs/release/evidence/connection.jsonl` only when comparing both versions. The preview exporter writes to `docs/release/media` and `docs/release/evidence`. Keep the original screenshots of the old build. The social preview uses the app's wordmark, Geist and a screenshot of the review sheet. It was checked at full size and reduced to a 320-pixel preview.

## Rollback

1. If a recipient, amount, card, fee or receipt disagrees with the review, stop signing. Preserve transaction hashes. Resolve them against the correct chain before retrying. Changing app versions cannot undo a broadcast or revoke an allowance.
2. For the uncommitted sprint, preserve subsequent changes separately. From the original candidate tree, check `git apply -R --check build/openburner-sprint.patch`. Apply the reverse only after reviewing the patch and confirming it still matches. If already committed, revert the isolated sprint commit in a new review branch. Avoid a blanket reset.
3. For a future deployment, restore the previous known-good artifact. Let pending signing finish, close app tabs and reopen so the worker can update. Keep browser storage, user RPCs and Activity. The old worker has broader cache cleanup behavior. Validate the downgrade in an isolated origin before rollout.

## First usability test

Recruit five Burner owners, including two first-time users. Give them the simulated wallet. Ask them to receive on Base, check a new recipient and gas amount, recover after closing a phone tab and respond to a timed-out submission. Before showing help, ask which token pays the swap fee and what they would do next. Record time to the first correct address, wrong-network choices, unassisted recovery, fee comprehension and attempts to sign twice. Any duplicate-signing attempt or wrong-chain choice warrants revising the flow and repeating the test. No production tracking is needed.
