# GoDark JavaScript / TypeScript SDK Examples

> **Latest Releases (`v0.2.0-devnet` & `v0.2.0-testnet` — 2026-12-15):** `main` tracks upcoming `0.3.0` staging. To integrate against live GoDark environments today, clone `-b v0.2.0-devnet` (DevNet) or `-b v0.2.0-testnet` (TestNet), or download the pre-packaged `.zip` bundles from [**GitHub Releases**](https://github.com/gq-godark/gdx-js-sdk-examples/releases). See [`CHANGELOG.md`](./CHANGELOG.md) for release notes and DevNet reset policy.

Official GoDark JS/TS SDK and runnable dark-pool trading examples. The platform-independent SDK tarball is bundled under `./sdk/` (`file:./sdk/*.tgz` in `package.json`) — either download the self-contained [`godark-js-sdk-v0.2.0-testnet-node.zip`](https://github.com/gq-godark/gdx-js-sdk-examples/releases/tag/v0.2.0-testnet) release bundle or clone `-b v0.2.0-testnet` directly.

- **Requirements:** Node.js 18+ and `npm` 9+ (Linux, macOS, Windows)

## Onboarding (TestNet)

1. Open the GoDark TestNet app: `https://app.godark-dex.com`
2. Sign up, fund your wallet via Circle's faucet at `https://faucet.circle.com` (select **Solana Devnet** for USDC, plus Solana Devnet SOL for network fees), and deposit USDC into your **Trading Balance** (collateral vault).
3. Go to **Settings → API Key Management → Create API Key** and save:
   - **API Key ID** (`gdk_...`)
   - **Ed25519 Private Key** (`PKCS#8 PEM`, displayed once)
4. Copy `.env.example` to `.env` and set `GODARK_API_KEY_ID` and `GODARK_PRIVATE_KEY_PATH` (or single-line `GODARK_PRIVATE_KEY`). `GODARK_EDGE_URL`, `GODARK_REST_URL`, and `GDX_HPKE_STATIC_PUBLIC_KEY` are already pre-configured for TestNet on `v0.2.0-testnet` (for DevNet `https://app.devnet.godark-dex.com`, clone `-b v0.2.0-devnet` instead).

## Install, build, and run

> **Pre-packaged Release `.zip` option:** Prefer a standalone archive without `git`? Download [`godark-js-sdk-v0.2.0-testnet-node.zip`](https://github.com/gq-godark/gdx-js-sdk-examples/releases/tag/v0.2.0-testnet), run `unzip godark-js-sdk-v0.2.0-testnet-node.zip && cd godark-js-sdk-v0.2.0-testnet-node`, copy `.env.example` to `.env`, and run `npm install && npm run typecheck`.

### 1. One-time OS and Node.js LTS setup

- **Linux (Ubuntu / Debian):**
  ```bash
  sudo apt-get update && sudo apt-get install -y git curl ca-certificates
  curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
  sudo apt-get install -y nodejs
  node -v && npm -v
  ```
- **macOS:**
  ```bash
  brew install git node@22
  node -v && npm -v
  ```
- **Windows (PowerShell):**
  ```powershell
  winget install --id Git.Git -e
  winget install --id OpenJS.NodeJS.LTS -e
  # Open a new PowerShell window, then verify:
  node -v; npm -v
  ```

### 2. Clone, configure `.env`, install dependencies, typecheck, and run

**Linux and macOS:**

```bash
git clone -b v0.2.0-testnet https://github.com/gq-godark/gdx-js-sdk-examples.git
cd gdx-js-sdk-examples
cp .env.example .env
# Save your Ed25519 private key to ./godark-key.pem (chmod 600 godark-key.pem), then set in .env:
#   GODARK_API_KEY_ID=gdk_...
#   GODARK_PRIVATE_KEY_PATH=./godark-key.pem

npm install
npm run typecheck

npm run quickstart
npm run full-trader
npm run rest-client
```

**Windows (PowerShell):**

```powershell
git clone -b v0.2.0-testnet https://github.com/gq-godark/gdx-js-sdk-examples.git
cd gdx-js-sdk-examples
Copy-Item .env.example .env
# Save your Ed25519 private key to .\godark-key.pem, then set in .env:
#   GODARK_API_KEY_ID=gdk_...
#   GODARK_PRIVATE_KEY_PATH=./godark-key.pem

npm install
npm run typecheck

npm run quickstart
npm run full-trader
npm run rest-client
```

## Examples

| Script | Source | Purpose |
| --- | --- | --- |
| `npm run quickstart` | `examples/quickstart.ts` | Ed25519-signed WebSocket login → `subscribe(['orders'])` → post-only `LIMIT` sell priced off the live mark → cancel |
| `npm run full-trader` | `examples/full-trader-example.ts` | Private streams (`orders`, `positions`, `funding_rate`), post-only place / modify / cancel, mass quote / batch cancel |
| `npm run rest-client` | `examples/rest-client-example.ts` | Ed25519-signed REST, encrypted account / position / open-order snapshots, public market reads |
| `npm run full-trader-rest` | `examples/full-trader-rest.ts` | One-shot HPKE REST snapshots and post-only place / modify / cancel |

## Bulk / Mass Quoting & Batch Orders

Both the WebSocket client and REST client natively support market-maker bulk operations (demonstrated in `full_trader_example` and `full_trader_rest`):

- **Mass Quote (`mass_quote` / `massQuote` / `MassQuote`):** Submit **1–20** two-sided `LIMIT` (`GTC` / `GTD`) legs on one symbol in a single encrypted batch; pass `cancel_order_id` (`cancelOrderId` / `CancelOrderID`) per leg on refresh ticks for atomic cancel-replace.
- **Batch Modify (`batch_modify` / `batchModify` / `BatchModify`):** Post-only bulk amend of **1–20** resting orders (quantity-only decreases preserve FIFO queue priority).
- **Batch Cancel (`batch_cancel` / `batchCancel` / `BatchCancel`) & Cancel All (`cancel_all_orders` / `cancelAllOrders` / `CancelAllOrders`):** Cancel **1–20** resting order IDs in one batch, or pull all resting orders for a symbol / account over WebSocket.

All prices and sizes on the trading API are **decimal strings** (`"0.001"`, `"67500.5"`). In the bundled examples, `GODARK_ACCOUNT` is resolved automatically via WebSocket login if omitted in `.env`. See [`SDK_REFERENCE.md`](./SDK_REFERENCE.md) for the full client reference.
