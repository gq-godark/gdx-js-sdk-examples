# GoDark JavaScript SDK Reference (MM Distribution)

This reference describes the API surface used by the examples shipped in this distribution. The primary market-maker flow uses the persistent HPKE WebSocket client, `GodarkClient`. Public `/ws/v1` feeds are `volume`, `open_interest`, and `funding_rate`. The SDK also provides `GodarkRestClient` for Ed25519-signed, one-shot HPKE REST snapshots and supported trading operations.

These examples place post-only `LIMIT` orders priced off the live mark.

## Quick Start

```typescript
import { GodarkClient } from '@godark/sdk';

const client = new GodarkClient({
  apiKeyId:  process.env.GODARK_API_KEY_ID!,
  privateKey: process.env.GODARK_PRIVATE_KEY!, // PKCS#8 PEM text or a PEM file path
    // baseUrl defaults to wss://api.godark-dex.com when omitted
});

await client.connect();

const ack = await client.placeOrder({
  symbol: 'BTC-USDC-PERP',
  side: 'SELL',
  orderType: 'LIMIT',
  price: '999999', // decimal string only — numbers are rejected
  quantity: '0.01',
  timeInForce: 'GTC',
});

await client.cancelOrder(ack.orderId, 'BTC-USDC-PERP');
await client.disconnect();
```

## Configuration

The MM examples expect:

- `GODARK_API_KEY_ID` (required)
- `GODARK_PRIVATE_KEY` (PKCS#8 PEM Ed25519 private key) or `GODARK_PRIVATE_KEY_PATH` (PEM file) — required. Passed as the `privateKey` option. `apiSecret` is a deprecated alias. There is no passphrase.
- `GDX_HPKE_STATIC_PUBLIC_KEY` (optional on TestNet and DevNet — baked into the SDK; required only for Localnet) — 64 hex chars; aliases `GDX_HPKE_STATIC_PUBKEY`, `GODARK_HPKE_STATIC_PUBLIC_KEY`
- `GODARK_EDGE_URL` (optional, defaults to `wss://api.godark-dex.com`)

Use `.env.example` as the template for your local `.env`. The OS environment always wins over `.env`.

## GodarkClient API

**Package:** `@godark/sdk`

### Core lifecycle

| Method        | Signature                                                   | Purpose                                              |
|---------------|-------------------------------------------------------------|------------------------------------------------------|
| constructor   | `new GodarkClient(opts: GodarkClientOptions)`               | Construct the client                                 |
| `connect`     | `connect(): Promise<void>`                                  | Sign the key-pair WebSocket login, then open the HPKE session |
| `disconnect`  | `disconnect(): Promise<void>`                               | Graceful disconnect                                  |
| `account`     | `readonly account: string \| undefined`                     | Authenticated Solana L2 account                      |

### Trading commands

| Method         | Signature (abridged)                                                                                                  | Purpose                                      |
|----------------|-----------------------------------------------------------------------------------------------------------------------|----------------------------------------------|
| `placeOrder`   | `placeOrder(opts: PlaceOrderOptions) -> Promise<OrderAck>`                                                            | Encrypted order placement                    |
| `cancelOrder`  | `cancelOrder(orderId: string, symbol: string) -> Promise<OrderAck>`                                                   | Cancel an open order                         |
| `modifyOrder`  | `modifyOrder(orderId: string, symbol: string, opts: ModifyOrderOptions) -> Promise<OrderAck>`                         | Modify an open order's price / quantity      |
| `updateLeverage` | `updateLeverage(symbol, leverage) -> Promise<OrderAck>` | Set per-market leverage |
| `massQuote` / `batchCancel` / `batchModify` | batch command methods | Manage multiple resting orders |
| `cancelAllOrders` / `closeAll` / `reversePosition` | account-wide command methods | Bulk order/position management |
| `amendTpsl` / `cancelTpsl` | TP/SL command methods | Manage attached TP/SL |

### Subscriptions

| Method                                       | Purpose                                  |
|----------------------------------------------|------------------------------------------|
| `subscribe(['orders', 'positions', 'funding_rate'])` | This edge: `orders`, `positions`, `volume`, `open_interest`, `funding_rate`. Trades and L2 are not on `/ws/v1`. |
| `unsubscribe([...])`                         | Unsubscribe from one or more streams     |

### Push callbacks + async iterators

The SDK exposes both **callback** and **async-iterator** forms for each push stream. Pick one shape per stream:

| Callback                                      | Iterator                              | Stream                                              |
|-----------------------------------------------|---------------------------------------|-----------------------------------------------------|
| `onOrderUpdate((u: OrderUpdate) => void)`     | `orderUpdates(): AsyncIterableIterator<OrderUpdate>`     | Order lifecycle (open / filled / cancelled / ...)   |
| `onPositionUpdate((u: PositionUpdate) => void)` | `positionUpdates(): AsyncIterableIterator<PositionUpdate>` | Per-fill position deltas                            |
| `onPositionsSnapshot(...)` | `positionsSnapshots()` | Full positions snapshots |
| `onOpenOrdersSnapshot(...)` | `openOrdersSnapshots()` | Full open-orders snapshots |
| `onFundingRateUpdate(...)` | `fundingRateUpdates()` | Funding-rate updates |
| `onLeverageSettings(...)` | `leverageSettingsUpdates()` | Leverage settings |
| `onAccountSummary((u: AccountSummaryUpdate) => void)` | (no iterator form) | Account totals: `summary` is an `AccountSummary` or absent (unknown, not zero); `asOfTx` |
| `onReconnect(() => void)`                     | (no iterator form)                    | Fired after auto-reconnect re-subscribes channels   |

`AccountSummary` fields are decimal strings: `cashBalance`, `unrealizedPnl`, `equity`, `positionMargin`, `orderMargin`, `initialMargin`, `maintenanceMargin`, `available`, `withdrawable`, `pendingWithdrawals`, `realizedPnl`. `getAccount()` (REST) returns the same `AccountSummaryUpdate`.

### Private orders and place recovery

- `clientOrderId` is optional. When set, it is trimmed and must be 1-64 chars of `[A-Za-z0-9_-]`. A blank value throws `RangeError` before any send. Use a new id per order: a live, filled, or cancelled order locks its id for 24 h, and a second place with that id returns the original order.
- `getOrder(orderId)` and `getOrderByClientOrderId(id)` return a `PrivateOrder`. An unknown id and another account's id give the same `OrderError` with `errorCode` `'ORDER_NOT_FOUND'` (2003). An admission reject is a `REJECTED` row with order id `'0'`. A fired stop is a `TRIGGERED` row with `triggeredOrderId` (the child).
- `cancelOrderByClientId(id)` looks up the row, uses its symbol, and refuses a terminal row (`FILLED`, `CANCELLED`, `REJECTED`, `TRIGGERED`).
- If a place times out, disconnects, or gets HTTP 408/500/502/503/504, the SDK does not place again. With a `clientOrderId` it runs Get Order by that id: a found row returns the order (`TRIGGERED` counts as placed); a `REJECTED` row throws `OrderError` with the catalog name; `ORDER_NOT_FOUND` throws `RetryablePlaceError` (safe to retry with the same id); anything else throws `UnknownOutcomeError`. Without a `clientOrderId` an unknown outcome throws `UnknownOutcomeError`.
- Limit prices must be a multiple of `tick_size` and quantities a multiple of `lot_size` from `GET /api/v1/instruments` (localnet ticks: BTC 0.5, ETH 0.05, SOL 0.01).

### Error handling

`onError: (err: GodarkError) => void` is set on construction and surfaces non-fatal SDK errors (including stale heartbeat disconnects as `ConnectionError`). Fatal errors are thrown from the awaited methods (`connect`, `placeOrder`, `cancelOrder`, `modifyOrder`, `subscribe`, `disconnect`).

**Heartbeat defaults:** ping every 30s, absolute stale timeout 120s, disconnect after 2 consecutive heartbeat intervals with no inbound traffic. Override via `transportOptions` on `GodarkClient` or `MarketDataClient`.

### Concurrency rule

Trading commands may be in flight concurrently. The SDK serializes HPKE nonce assignment and resolves encrypted acknowledgements by correlation ID. The examples await commands sequentially for readability.

## MarketDataClient API

Public `/ws/v1` channels are `volume`, `open_interest`, and `funding_rate`. Trades and the L2 order book are not on `/ws/v1`.

```typescript
import { MarketDataClient } from '@godark/sdk';

const md = new MarketDataClient('wss://api.godark-dex.com/ws/v1');
await md.connect();
await md.subscribePublicChannel('funding_rate', (msg) => { /* ... */ });
await md.disconnect();
```

## GodarkRestClient API

After `connect()`, `authenticatedAccount` exposes the canonical Solana account identity (`authenticatedUserUuid` is a deprecated compatibility alias).

`connect()` stores `account` (`GODARK_ACCOUNT` / `GDX_ACCOUNT`). It does not mint an access token. Each protected request is Ed25519-signed. Authenticated snapshots and reads: `getOpenOrders`, `getPositions`, `getAccount`, `getOrder`, and `getOrderByClientOrderId`. The current edge does not expose leverage reads (`GET /api/v1/leverage` returns 405); use encrypted `updateLeverage` and the WebSocket `leverage_settings` stream. Encrypted trading: `placeOrder`, `cancelOrder`, `cancelOrderByClientId`, `modifyOrder`, `updateLeverage`, `massQuote`, `batchCancel`, and `batchModify`. `awaitTerminalStatus` polls order state. Public `getFundingRates`, `getOpenInterest`, and `getVolume` reads require no connection. A bot-generated client-order id is sealed inside the encrypted place. The sequencer owns the live mapping. There is no `POST /orders/_register_coid`. Query by that id before retrying an unknown place, then cancel the venue order id. Disconnect does not cancel resting orders. Use `GodarkClient` when persistent private push streams are required.

## Core Types

| Type             | Notable fields                                                                                                                                                |
|------------------|---------------------------------------------------------------------------------------------------------------------------------------------------------------|
| `OrderAck`       | `orderId`, `success`, `sequence`, `errorCode?: string`, `error?: string`                                                                                      |
| `OrderUpdate`    | `orderId`, `account`, `symbolId`, `side`, `status`, `updateType`, `price`, `avgFillPrice?`, `tradingFee?`, `realizedPnl?`, `quantity`, `filledQty`, `remainingQty`, `cumFill`, `cancelReason?`, `timestamp`   |
| `PositionUpdate` | `account`, `symbolId`, `side`, `updateType`, `size`, `entryPrice`, `previousSize`, `fillPrice`, `fillQty`, `correlationId`, `timestamp`                       |

All numeric fields that may overflow `Number.MAX_SAFE_INTEGER` (e.g. `orderId`, `quantity`, `filledQty`) are returned as decimal strings; convert with `BigInt(...)` when you need arithmetic.

`OrderUpdate.price` is the submitted limit (working price). `avgFillPrice` is the execution VWAP. `avgFillPrice`, `tradingFee`, and `realizedPnl` are optional exact decimal strings — keep them as returned, do not convert them to numbers. A negative `tradingFee` is a maker rebate. Opening fills may omit `realizedPnl`.

## Enums

String unions used by the public API:

- `Side`: `'BUY'`, `'SELL'`
- `OrderType`: `'MARKET'`, `'LIMIT'`, `'PEG'`, `'STOP_MARKET'`, `'STOP_LIMIT'`
- `TimeInForce`: `'GTC'`, `'IOC'`, `'FOK'`, `'GTD'`
- `OrderStatus`: `'NEW'`, `'PARTIALLY_FILLED'`, `'FILLED'`, `'CANCELLED'`, `'REJECTED'`, `'TRIGGERED'`
- `OrderUpdateType`: `'OPEN'`, `'FILLED'`, `'PARTIALLY_FILLED'`, `'CANCELLED'`, `'REJECTED'`, `'MODIFIED'`, `'CANCEL_REJECTED'`, `'MODIFY_REJECTED'`
- `PositionUpdateType`: `'SNAPSHOT'`, `'OPEN'`, `'INCREASE'`, `'DECREASE'`, `'CLOSE'`
- `CancelReason`: `'USER_REQUESTED'`, `'IOC_REMAINDER'`, `'FOK_NOT_FILLED'`, `'EXPIRED'`, `'SYSTEM'`, `'ADL'`, `'LIQUIDATED_CANCELED'`, `'MARGIN_CANCELED'`, `'REDUCE_ONLY'`, `'STP_EXPIRE_TAKER'`, `'STP_CANCEL_RESTING'`

Prices, sizes, quote notional, min fill, trigger, take-profit, and stop-loss on place / modify / mass-quote / batch-modify / TP-SL are **decimal strings only** (e.g. `price: '67500.5'`, `quantity: '0.01'`). Numbers and floats are rejected; pass the user-typed decimal string.

`PlaceOrderOptions` accepts `reduceOnly`, `postOnly`, `stpMode`, `pegOffsetBps`, `triggerPrice`, `takeProfitPrice`, `stopLossPrice` (price fields are decimal strings), and `slippageBps`. `slippageBps` applies only to `MARKET` and `STOP_MARKET`. Omit it to use the venue max walk cap (localnet 5%); typical explicit values are 50–500 bps (0.5%–5%). `PEG` pegs to the Pyth oracle mark and is incompatible with post-only.

## Errors

`GodarkError` is the base class for every error type the SDK throws. Concrete subclasses (all in the public exports):

- `AuthenticationError` — API key auth failed
- `SessionError` — HPKE setup handshake or rekey failed
- `OrderError` — server rejected the order; carries `errorCode?: string` for the symbolic reason (e.g. `'PRICE_DEVIATION_TOO_LARGE'`, `'MARGIN_INSUFFICIENT'`). The shared `examples/dotenv.ts` has a `printOrderError(op, err)` helper that surfaces this.
- `ConnectionError` — WebSocket transport failure
- `EncryptionError` — AES-GCM encrypt / decrypt failed
- `TimeoutError` — command timed out waiting for an ack
- `HttpError` — REST non-2xx reply; carries the numeric `status`
- `UnknownOutcomeError` — a place outcome could not be confirmed; the SDK did not place again
- `RetryablePlaceError` — Get Order confirmed the `clientOrderId` is absent; retry with the same id

## Example files in this distribution

| File                                  | What it does                                                                                          |
|---------------------------------------|-------------------------------------------------------------------------------------------------------|
| `examples/quickstart.ts`              | Token login → subscribe `orders` → decimal-string limit sell → cancel                                 |
| `examples/full-trader-example.ts`     | `orders` / `positions` / `funding_rate`, post-only place / modify / cancel, mass-quote / batch-cancel |
| `examples/rest-client-example.ts`     | REST public reads, auth, and encrypted account/open-orders snapshots                                |
| `examples/full-trader-rest.ts`        | REST encrypted snapshots plus place / modify / cancel round trip                                    |
| `examples/dotenv.ts`                  | Shared `.env` loader + `OrderError` pretty-printer used by both example mains                         |

The examples run under `tsx` via `npm run quickstart`, `npm run full-trader`, `npm run rest-client`, and `npm run full-trader-rest`. To check your own `.ts` against the bundled SDK, `npm run typecheck` exercises a strict `tsc --noEmit` pass.

## npm integration (your own bot)

Add `@godark/sdk` from the tarball under `sdk/`:

```json
{
  "type": "module",
  "dependencies": {
    "@godark/sdk": "file:path/to/this-bundle/sdk/gq-godark-sdk-<version>.tgz"
  }
}
```
