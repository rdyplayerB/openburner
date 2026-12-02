# 🔥 OpenBurner

An open-source app for Burner Ethereum cards. Use it on any EVM network with your own RPC URL, or start your own Burner project from its code. Built with Next.js, TypeScript and ethers.js.

[![TypeScript](https://img.shields.io/badge/TypeScript-6-blue.svg)](https://www.typescriptlang.org/)
[![Next.js](https://img.shields.io/badge/Next.js-16-black.svg)](https://nextjs.org/)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)

## What is Burner?

[Burner](https://burner.pro) is an affordable, credit-card-sized hardware wallet built for gifting and everyday crypto use. It uses the same secure chip technology found in traditional hardware wallets like Ledger or Trezor, but reimagines the hardware wallet experience with a seedless design, web-based interface, and NFC connectivity. Burner combines the security of cold storage with the convenience of a software wallet, offering an accessible self-custody solution for spending, saving, and gifting crypto securely.

## What is OpenBurner?

OpenBurner has two goals:

- **Use your Burner on other EVM networks.** OpenBurner works with any EVM-compatible network you have an RPC URL for, including ones Burner doesn't officially support.
- **A starting point for your own Burner project.** The code is MIT-licensed, so you can fork it and build on it. It already covers reading the card over NFC, signing with a PIN and a tap, checking every signature against the card's address, and connecting to apps through WalletConnect.

You can run it locally with a USB NFC reader, or host it and use your phone as the reader. Either way, your private keys stay in the card's secure element.

## ✨ Features

### Core Functionality
- 🔐 **Hardware-Secured Keys** - Private keys never leave the secure element chip
- 📱 **Flexible Connectivity** - Use a desktop USB NFC reader (HaLo Bridge) locally, or use your phone as the reader when hosted. On a phone, tap your card directly; on a computer, pair your phone by scanning the HaLo Gateway's QR code. Gateway sessions stay alive through brief phone sleeps so you keep working without re-pairing
- 💰 **Token Management** - View balances for ETH and ERC-20 tokens
- 💸 **Send Transactions** - Native and ERC-20 transfers with hardware signing
- 🔄 **Token Swaps** - Decentralized swaps using [0x Standard Swap API](https://0x.org/docs/category/swap-api) (requires a 0x API key — your own locally, or one configured by the deployer when hosted)
- 🖼️ **NFT Management** - View, receive, and send ERC-721 & ERC-1155 collectibles with a gallery view, full detail pages, and OpenSea links. Auto-discovery via an optional [Alchemy NFT API](https://www.alchemy.com) key, plus manual add-by-contract on any chain
- 🔗 **WalletConnect** - Connect to dApps by scanning a WalletConnect QR or pasting its link (powered by [Reown](https://reown.com)). A header chip shows connected dApps with a live indicator and lets you manage or disconnect them
- 📊 **Real-Time Prices** - CoinGecko price feeds, available in both local and hosted modes (hosted needs a CoinGecko API key — the free Demo tier works)
- 🚀 **Any EVM Network** - Add a network with its RPC URL and chain ID, and optionally its currency symbol. OpenBurner checks that the RPC serves that chain ID before saving the network. Apps you've already connected can use the new network right away
- 🛡️ **Card Checks** - Every key the card reports is validated, and every signature is checked against your connected card before anything is sent

### Technical Highlights
- **Fast First Load** - About 111 kB of JavaScript up front; WalletConnect, the card libraries and each connect screen load only when you need them
- **Multicall3 Integration** - One batched RPC call for native and token balances
- **Public RPCs with a Backup** - Each built-in network has two tested public RPCs from different operators. If the first stops answering or rate-limits, the app switches to the second and goes back a few minutes later. Batches are capped at 10 calls, and a batch an RPC rejects is re-sent one call at a time
- **Sends That Are Safe to Retry** - If an RPC times out after you sign, the app resends the same transaction, which can only land once, instead of asking you to sign again
- **Advanced Caching** - Multi-tier price caching with a rate-limited server-side proxy
- **Resilient Gateway Sessions** - Hosted phone-as-reader connections survive brief phone sleeps and resume in place, no constant QR re-scanning
- **Burner Ethereum card integration** - NFC through a USB reader locally, or your phone when hosted (directly or through the HaLo Gateway)
- **Signature Binding** - Every transaction and message signature must recover to the connected address, so a different card or a tampered link can't sign for you
- **Locked-Down API** - The proxy routes only answer the app's own origin, validate every input, and rate-limit per IP (shared across instances with Upstash)
- **No Card Data in Logs** - Production builds don't log keys, signatures, pairing links or PINs
- **Modern Stack** - Next.js 16, React 19, TypeScript, Tailwind CSS, ethers.js v6
- **State Persistence** - localStorage-backed state management with Zustand

## Local vs Hosted

OpenBurner runs in two modes, selected by `NEXT_PUBLIC_APP_MODE`:

**Local (`local`)** — desktop + USB NFC reader via HaLo Bridge
- Connects to your Burner through a local NFC reader
- Full functionality (pricing, swaps, NFTs, sends) using your own API keys
- Best for development and power users

**Hosted (`hosted`)** — your phone is the NFC reader
- On a phone, tap your card to the phone directly. On a computer, scan the HaLo Gateway's QR code with your phone, then tap your card to the phone. No reader or bridge install needed
- Optional integrations are enabled per deployment with server-side keys:
  - **Pricing** — `COINGECKO_API_KEY` (free Demo tier works) + `NEXT_PUBLIC_PRICING_ENABLED=true`
  - **NFTs** — `ALCHEMY_API_KEY`
  - **Swaps** — `ZEROX_API_KEY`
  - **dApp connections** — `NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID`
- Users can also bring their own keys in **Settings** (stored only in their browser, used for read-only data)

*Missing keys don't hide features. Without pricing set up, hosted tokens show no dollar values. Swap stays visible, but quotes need a 0x key. **Connect to a dApp** is always there and asks for a WalletConnect project ID if none is set. The NFT gallery explains how to turn on discovery, and you can still add NFTs by contract address. Sending, receiving and managing tokens always work. OpenBurner uses 0x's standard swap API (not gasless), so users pay their own gas fees.*

## 🚀 Quick Start

### Prerequisites

1. **Burner Ethereum card** - [Order here](https://www.burner.pro/ethereum)
2. **Desktop NFC Reader** - ACR1252U (recommended) or ACR122U (budget option) USB NFC reader
   - Recommended: [ACR1252U on Amazon](https://amzn.to/3ISNwd7)
   - Budget option: [ACR122U on Amazon](https://amzn.to/3WQxGms)
3. **HaLo Bridge** - Local WebSocket bridge software ([HaLo Tools](https://github.com/arx-research/libhalo/releases))
4. **Node.js 22.12+** - [Download](https://nodejs.org)

### Installation

```bash
# Clone the repository
git clone https://github.com/rdyplayerB/openburner.git
cd openburner

# Install dependencies
npm install

# Create environment file
cp env.example .env.local

# Start development server
npm run dev

# Run the test suite
npm test

# Browse every screen and state (no card needed)
npm run stories
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

### Run with Docker (no Node needed)

```bash
docker compose up --build -d
```

This builds the local-mode app and serves it at [http://localhost:3000](http://localhost:3000), reachable from this machine only. The container runs as a non-root user on a read-only filesystem with all capabilities dropped. Server-side API keys are read from `.env.local` if it exists; they are never copied into the image. The HaLo Bridge still runs on your machine, not in the container.

### HaLo Bridge Setup

Install and run the HaLo Bridge to connect your NFC reader. The bridge runs on `ws://127.0.0.1:32868/ws` by default.

See **[DOCS.md](DOCS.md)** for complete setup instructions.

## 📖 Documentation

**[→ Read the full documentation](DOCS.md)**

Complete guide covering:
- Installation & setup
- Architecture
- HaLo Bridge configuration
- API reference
- Security model
- Troubleshooting

## 🏗️ Architecture

```
┌─────────────────────────────────────────┐
│       Web Application (Next.js)         │
│  • Wallet UI                            │
│  • Transaction Building                 │
│  • Token Management                     │
│  • Price Oracle                         │
└─────────────┬───────────────────────────┘
              │
              │ WebSocket (127.0.0.1:32868)
              ↓
┌─────────────────────────────────────────┐
│          HaLo Bridge (Local)            │
│  • NFC Communication                    │
│  • Command Routing                      │
│  • PC/SC Interface                      │
└─────────────┬───────────────────────────┘
              │
              │ NFC (13.56 MHz)
              ↓
┌─────────────────────────────────────────┐
│       Burner NFC Chip (Secure Element)  │
│  • Private Key Storage                  │
│  • Transaction Signing                  │
│  • ECDSA Operations                     │
└─────────────────────────────────────────┘
```

*Hosted mode replaces the local HaLo Bridge + USB reader with your phone's NFC. On a phone, you tap your card directly. On a computer, you pair a phone through the HaLo Gateway's QR code. Keys still never leave the card's secure element either way.*

## 🔒 Security

Your private keys never leave the Burner Ethereum card's secure element (EAL6+ certified). All signing happens on-chip. The app only handles public keys and coordinates transactions via the local bridge or the phone gateway.

On top of that, OpenBurner:
- **Rejects malformed card keys** - A key that isn't exactly a valid secp256k1 public key ends the connection. It's never padded or "repaired" into an address nobody controls
- **Checks every signature** - Each signature must recover to the address you connected with before it's broadcast or handed to a dApp
- **Keeps its API to itself** - The pricing, swap and NFT proxies refuse other websites and validate every request
- **Doesn't log card data** - No keys, signatures, pairing links or PINs in the console

## 📊 Networks

OpenBurner works with any EVM-compatible network. The network menu lists some networks as examples. To add another, choose **Add a custom network** and enter its name, chain ID and your own RPC URL. Add the network's currency symbol too, even if it's ETH, so the balance can show a price. Before saving, OpenBurner checks that the RPC URL returns the chain ID you entered.

To use your own RPC for a built-in network, enter its chain ID in the same form. Your RPC replaces the public ones in that browser. Otherwise, built-in networks use free public RPCs that OpenBurner doesn't run (PublicNode, Pocket Network, dRPC and the networks' own endpoints). They can be slow or go down, and like any RPC they see your address and the transactions you send.

## 📝 License & Usage

This project is licensed under the MIT License. You can:

- Use it for personal or commercial purposes
- Modify and customize the code
- Fork and build your own version
- Distribute your modified versions

See the [LICENSE](LICENSE) file for full terms. OpenBurner comes as is, with no warranty, so try a small amount first.

## Maintenance

This project is actively maintained by [@rdyplayerB](https://github.com/rdyplayerB) — find me on [𝕏](https://x.com/rdyplayerB) / [Farcaster](https://farcaster.xyz/rdyplayerb). Updates and improvements will be made over time.

**Not accepting pull requests** - This is a personal project rather than a community-driven one. If you want to customize OpenBurner or add features, please fork the repository.

## Forking & Customization

You're encouraged to fork OpenBurner for your own use:

1. Fork the repository
2. Modify chain configurations in `lib/supported-chains.ts`
3. Update token lists in `lib/token-lists.ts`
4. Customize UI in `components/` and `app/`
5. Deploy to Vercel or run locally

**Fee Recipient Address:**
- **Default fee recipient**: `0x084A66020a0CAc73a7161dD473740C82295683Fb` (configured in `lib/swap-api.ts` and `app/api/swap/quote/route.ts`)
- **Keeping it is appreciated**: If you fork OpenBurner and use it, maintaining the default fee recipient address helps support the project
- **Fee rate**: Currently set at 0.88% (88 basis points) in the swap function code

**Use cases for forking:**
- Add support for specific L2s or custom chains
- Build a branded wallet for your project
- Experiment with new Burner Ethereum card features
- Create specialized tools (NFT minting, DAO voting, etc.)

**Code structure:**
- `app/` - Next.js pages and routing
- `components/` - React components for UI
- `lib/` - Core libraries (Burner, multicall, pricing)
- `lib/card/` - Card key parsing and signature checks (shared by every connection mode)
- `proxy.ts` - Origin guard for the API routes
- `tests/` - Vitest suite (`npm test`)
- `stories/` - Every screen and state as a [Ladle](https://ladle.dev) story (`npm run stories`)
- `store/` - Zustand state management
- `design/brand/` - Logo source; `npm run brand` rebuilds the logo, app icons and favicon from it

## How can I support OpenBurner?

If you find OpenBurner useful, there are a few ways you can help:

- Share your feedback by [opening an issue](https://github.com/rdyplayerB/openburner/issues), reaching out on [𝕏](https://x.com/rdyplayerB), [Farcaster](https://farcaster.xyz/rdyplayerb), or [email me](mailto:rdyplayerb@gmail.com)
- You can also find me in the official [Burner Telegram channel](https://t.me/burnerofficial) (@rdyplayerB)
- Share OpenBurner on [𝕏](https://x.com/rdyplayerB) or [Farcaster](https://farcaster.xyz/rdyplayerb)
- Use my link to get a [Burner](https://www.burner.pro/ethereum) or [USB NFC reader](https://amzn.to/3ISNwd7) (ACR1252U recommended, [ACR122U budget option](https://amzn.to/3WQxGms))
- Make token swaps - Using token swaps is a great way to support the project (platform fee included). If you fork OpenBurner, maintaining the default fee recipient address is appreciated
- Support development with a donation to `rdyplayerB.eth`

## Links

- **GitHub**: https://github.com/rdyplayerB/openburner
- **Get a Burner Ethereum card**: [Order here](https://www.burner.pro/ethereum)
- **LibHalo Documentation**: https://github.com/arx-research/libhalo
- **ethers.js Docs**: https://docs.ethers.org

---

Built by [@rdyplayerB](https://github.com/rdyplayerB) ([𝕏](https://x.com/rdyplayerB) / [Farcaster](https://farcaster.xyz/rdyplayerb)) • MIT License
