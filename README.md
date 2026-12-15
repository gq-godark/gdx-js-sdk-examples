# GoDark JavaScript / TypeScript SDK Examples

Official GoDark JS/TS SDK and runnable dark-pool trading examples. The platform-independent SDK tarball is bundled under `./sdk/` (`file:./sdk/*.tgz` in `package.json`) — clone this tag and run `npm install` directly (do not download older unpinned `*-node.zip` archives from Releases).

- **Requirements:** Node.js 18+ and `npm` 9+ (Linux, macOS, Windows)

## Onboarding (TestNet)

1. Open the GoDark TestNet app: `https://app.godark-dex.com`
2. Sign up, fund your wallet via `https://faucet.godark-dex.com`, and deposit USDC into your **Trading Wallet** (collateral vault).
3. Go to **Settings → API Key Management → Create API Key** and save:
   - **API Key ID** (`gdk_...`)
   - **Ed25519 Private Key** (`PKCS#8 PEM`, displayed once)
4. Copy `.env.example` to `.env` and set `GODARK_API_KEY_ID` and `GODARK_PRIVATE_KEY_PATH` (or single-line `GODARK_PRIVATE_KEY`). `GODARK_EDGE_URL`, `GODARK_REST_URL`, and `GDX_HPKE_STATIC_PUBLIC_KEY` are already pre-configured for TestNet on `v0.2.0-testnet` (for DevNet `https://app.devnet.godark-dex.com`, clone `-b v0.2.0-devnet` instead).

## Install, build, and run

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

All prices and sizes on the trading API are **decimal strings** (`"0.001"`, `"67500.5"`). In the bundled examples, `GODARK_ACCOUNT` is resolved automatically via WebSocket login if omitted in `.env`. See [`SDK_REFERENCE.md`](./SDK_REFERENCE.md) for the full client reference.
