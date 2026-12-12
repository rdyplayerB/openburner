# Before and after

The hosted connection screens were captured in disposable Chromium profiles against revision `0b8b6fc` and the local production build. The remaining views use the app's Ladle examples. The card, wallet, destination, prices and balances in these examples are fixtures. **Never fund a screenshot address or QR code.**

| Screen | Before | After |
|---|---|---|
| Desktop · 1280 × 850 | ![Original desktop connection](desktop-before.png) | ![Phone pairing guidance and theme control](desktop-after.png) |
| Direct phone · 390 × 844 | ![Original mobile connection](mobile-before.png) | ![NFC instructions, fees and install guidance](mobile-after.png) |
| Local reader · 1180 × 860 | ![Original bridge status](reader-before.png) | ![Reader choice, setup and status before connecting](reader-after.png) |
| Portfolio · 1180 × 860 | ![Original wallet](dash-before.png) | ![Updated wallet](../media/dashboard.png) |
| Receive · 390 × 844 | ![Original receive sheet](receive-before.png) | ![Network instructions and unobstructed QR code](receive-after.png) |
| Review · 390 × 844 | ![Original rounded gas and total](send-before.png) | ![Amount plus maximum gas on Base](../media/review.png) |

The review example previously rounded the total to 0.25 ETH. The new example shows 0.250000126 ETH for the transfer plus maximum gas. The old and new gas estimates use different fee logic. This comparison does not imply a fee reduction.

[Raw connection samples](connection.jsonl) record milliseconds from navigation start to the first frame with the visible enabled connection button, plus encoded JavaScript bytes. See the [test method](../README.md#measurements).
