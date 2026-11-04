# @godark/sdk

TypeScript SDK for encrypted trading on the GoDark DEX over WebSocket.

## WebSocket endpoints

The trading WebSocket lives at `/ws/v1`. The SDK appends this suffix to the
configured base URL (and upgrades a legacy `/ws` to `/ws/v1` automatically).

| Environment | Canonical URL |
|---|---|
| Testnet (default) | `wss://api.godark-dex.com/ws/v1` |
| Localnet | `ws://127.0.0.1:13300/ws/v1` |

Set the host via `GODARK_EDGE_URL` / `GDX_EDGE_URL` or the client `baseUrl`
option. The public market-data feed (`volume`, `open_interest`, `funding_rate`)
uses the same `/ws/v1` endpoint.

## Install

This distribution ships as a local tarball:

```bash
npm install ./sdk/gq-godark-sdk-0.2.0.tgz
```

Or reference it from your own `package.json`:

```json
{
  "dependencies": {
    "@godark/sdk": "file:path/to/gq-godark-sdk-0.2.0.tgz"
  }
}
```
