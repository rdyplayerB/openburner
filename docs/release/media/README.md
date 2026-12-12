# OpenBurner press kit

For Burner card owners trying another EVM network and developers building a wallet around the card. Lead with the review screen. You can see the destination, the chain and the maximum gas fee before you reach for the card.

## Launch copy

### Headline

Your Burner card. Any EVM network.

### Short description

OpenBurner is an open-source wallet for Burner Ethereum cards. Connect with a compatible NFC phone or a desktop reader. Choose an EVM network or add your own RPC URL. Review the full destination and gas, then enter your PIN and tap the card to sign.

### Social post for X or Farcaster

Where is your ETH going? Check the full address, network and gas before you tap your Burner card. Try OpenBurner’s review screen with sample balances and no card. Open source. Network fees apply. Swaps include a 0.88% fee. https://github.com/rdyplayerB/openburner

Attach `github-preview.png`. The suggested alt text is “An example 0.25 ETH transfer on Base shows the full recipient address and maximum gas fee before signing.”

### GitHub release introduction

OpenBurner now shows the token amount and maximum gas fee together before signing. Some networks charge an additional data fee. If a submission times out, follow its hash in Activity before attempting another transfer. If your phone tab closes, reconnect the same Burner without leaving your dashboard.

Try the simulated wallet with `npm ci` and `npm run stories`. Choose **Send → Review** or **Swap → Quote**. No card or API key is required for these examples.

## Artwork

| File | Size | Suggested caption |
|---|---|---|
| [GitHub social preview](github-preview.png) | 1280 × 640 | Check where your ETH is going before you sign. |
| [Review](review.png) | 390 × 844 | A first-time recipient, the full address and a gas cap on Base. |
| [Swap](swap.png) | 390 × 844 | Minimum received, OpenBurner fee and estimated network fee in one view. |
| [Phone in dark mode](phone-dark.png) | 390 × 844 | Start a card read from a compatible NFC phone. |
| [Wallet](dashboard.png) | 1180 × 860 | An example token portfolio on Base. |
| [Phone reconnection](reconnect.png) | 1180 × 780 | Return to a saved account and pair the same Burner to sign. |

These are captures of the working interface using simulated balances, prices, addresses and quotes. Never send assets to example addresses. The kit uses the project's existing artwork, wordmark and bundled Geist typeface. Keep the example label visible in crops. No PIN or pairing link appears in the kit.

## Quick answers

**Can I try it before I own a card?** Run the examples in the [repository](https://github.com/rdyplayerB/openburner). Actual signing needs a Burner Ethereum card.

**Do I need a reader?** A compatible NFC phone can pair with a computer. The hosted app also supports tapping the card on a phone. Local USB use requires HaLo Bridge.

**What does it cost?** The software is MIT-licensed. Network fees apply. Swaps include a 0.88% OpenBurner fee in the token sold. Swap availability depends on 0x support and configuration. A token approval can require its own transaction and gas.

**What if the status is unknown?** Open Activity and check the hash on the correct network before signing again. Closing the status panel does not cancel a broadcast.

**Where can I report a problem?** [Open a GitHub issue](https://github.com/rdyplayerB/openburner/issues) with the device, browser and steps. Omit PINs, QR codes, pairing links, keys, wallet details and transaction data.

## Production notes

Use the copy after the corresponding version is available. The images and copy are ready for review. Nothing has been posted. Recreate the images from the repository with `scripts/release-preview.mjs` and the instructions in `docs/release/README.md`.
