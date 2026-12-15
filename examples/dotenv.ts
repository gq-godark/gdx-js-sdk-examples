/**
 * Minimal `.env` loader shared by the example scripts (stdlib-only).
 *
 *   - `loadDotenv()` reads `.env` from the bundle root if present and copies
 *     unset keys into `process.env`. The OS environment always wins over the
 *     file, matching standard dotenv behaviour.
 *   - `printOrderError()` pretty-prints `OrderError` rejections with the
 *     symbolic `errorCode` (e.g. `PRICE_DEVIATION_TOO_LARGE`) so MMs can spot
 *     the canonical reject reason at a glance.
 */
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { DEFAULT_SYMBOLS, Environment, GodarkClient, GodarkRestClient, OrderError } from '@godark/sdk';

/** Demo size cap: at most 0.001 and at most 4 decimal places. */
export const MAX_DEMO_QTY = '0.001';
/** Rest at least this long after a place before cancel. */
export const CANCEL_DELAY_MS = 1000;

/** Keys that were non-blank in the real process env before `.env` merge. */
const osPresent = new Set<string>();
const fileVals = new Map<string, string>();
let osSnapshotted = false;

function nonempty(v: string | undefined): string {
  return v?.trim() ?? '';
}

/** OS `GODARK_*` then OS `GDX_*`, then the same order from `.env`. */
export function envFirst(names: readonly string[], fallback = ''): string {
  if (osSnapshotted) {
    for (const n of names) {
      if (osPresent.has(n)) {
        const v = nonempty(process.env[n]);
        if (v) return v;
      }
    }
    for (const n of names) {
      const v = nonempty(fileVals.get(n));
      if (v) return v;
    }
    return fallback;
  }
  for (const n of names) {
    const v = nonempty(process.env[n]);
    if (v) return v;
  }
  return fallback;
}

export function loadDotenv(): void {
  if (osSnapshotted) return;
  osPresent.clear();
  fileVals.clear();
  for (const [k, v] of Object.entries(process.env)) {
    if (nonempty(v)) osPresent.add(k);
  }
  osSnapshotted = true;
  const here = dirname(fileURLToPath(import.meta.url));
  const path = resolve(here, '..', '.env');
  let text: string;
  try {
    text = readFileSync(path, 'utf8');
  } catch {
    return;
  }
  for (const raw of text.split('\n')) {
    const line = raw.trim();
    if (!line || line.startsWith('#') || !line.includes('=')) continue;
    const eq = line.indexOf('=');
    const key = line.slice(0, eq).trim();
    let val = line.slice(eq + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    if (!key) continue;
    fileVals.set(key, val);
    if (process.env[key] === undefined) {
      process.env[key] = val;
    }
  }
}

export function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

function toHttpOrigin(url: string): string {
  let u = url.trim().replace(/\/+$/, '');
  if (u.endsWith('/ws/v1')) u = u.slice(0, -'/ws/v1'.length);
  else if (u.endsWith('/ws')) u = u.slice(0, -'/ws'.length);
  if (u.startsWith('wss://')) return `https://${u.slice('wss://'.length)}`;
  if (u.startsWith('ws://')) return `http://${u.slice('ws://'.length)}`;
  return u;
}

/** REST origin from GODARK_REST_URL / GDX_REST_URL, else the edge URL, else Testnet. */
export function restBaseFromEnv(): string {
  const rest = envFirst(['GODARK_REST_URL', 'GDX_REST_URL'], '');
  if (rest) return toHttpOrigin(rest);
  const edge = envFirst(['GODARK_EDGE_URL', 'GDX_EDGE_URL'], '');
  if (edge) return toHttpOrigin(edge);
  return 'https://api.godark-dex.com';
}

function asNumber(v: unknown): number | undefined {
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  if (typeof v === 'string' && v.trim()) {
    const n = Number(v);
    if (Number.isFinite(n)) return n;
  }
  return undefined;
}

/**
 * Mark used to price post-only limits.
 * An explicit GODARK_E2E_PRICE / GDX_E2E_PRICE / GDX_LIVE_PRICE wins.
 * Otherwise the mark is open-interest notional divided by size for `symbol`.
 * Throws when no positive mark is available so callers place nothing.
 */
export async function resolveLiveMark(symbol: string): Promise<number> {
  const raw = envFirst(['GODARK_E2E_PRICE', 'GDX_E2E_PRICE', 'GDX_LIVE_PRICE'], '');
  if (raw) {
    const n = Number(raw);
    if (!Number.isFinite(n) || n <= 0) {
      throw new Error(`Price override is not a positive number; refusing to place`);
    }
    return n;
  }
  const symbolId = DEFAULT_SYMBOLS[symbol];
  const base = restBaseFromEnv();
  const rest = new GodarkRestClient(base ? { restBaseUrl: base } : {});
  let rows: unknown[];
  try {
    rows = await rest.getOpenInterest();
  } catch (err) {
    const detail = err instanceof Error ? err.message : String(err);
    throw new Error(
      `No live mark for ${symbol}: open interest read failed (${detail}). Refusing to place.`,
    );
  }
  for (const row of rows) {
    if (!row || typeof row !== 'object') continue;
    const rec = row as Record<string, unknown>;
    const id = asNumber(rec.symbol_id ?? rec.symbolId);
    const sym = typeof rec.symbol === 'string' ? rec.symbol : '';
    if (sym !== symbol && id !== symbolId) continue;
    const size = asNumber(rec.open_interest ?? rec.openInterest);
    const notional = asNumber(rec.oi_ccy ?? rec.oiCcy ?? rec.notional);
    if (size !== undefined && size > 0 && notional !== undefined && notional > 0) {
      const mark = notional / size;
      if (Number.isFinite(mark) && mark > 0) return mark;
    }
  }
  throw new Error(
    `No live mark for ${symbol} in open interest notional/size. Refusing to place.`,
  );
}

/**
 * PKCS#8 PEM text (GODARK_PRIVATE_KEY / GDX_PRIVATE_KEY) or a PEM file path
 * (GODARK_PRIVATE_KEY_PATH / GDX_PRIVATE_KEY_PATH) for the `privateKey` option.
 */
export function privateKeyFromEnv(): string {
  return envFirst([
    'GODARK_PRIVATE_KEY',
    'GDX_PRIVATE_KEY',
    'GODARK_PRIVATE_KEY_PATH',
    'GDX_PRIVATE_KEY_PATH',
  ]);
}

/** Localnet BTC-USDC-PERP tick when the instruments API has no row. */
const FALLBACK_TICK = 0.5;

/** `tick_size` for `symbol` from `GET /api/v1/instruments`, else 0.5. */
export async function resolveTickSize(symbol: string): Promise<number> {
  const base = restBaseFromEnv();
  const rest = new GodarkRestClient(base ? { restBaseUrl: base } : {});
  try {
    const data = await rest.getInstruments();
    const rows = Array.isArray(data.instruments) ? data.instruments : [];
    for (const row of rows) {
      const rec = row as Record<string, unknown>;
      const tick = asNumber(rec.tick_size);
      if (rec.symbol === symbol && tick !== undefined && tick > 0) return tick;
    }
  } catch {
    // Use the fallback tick.
  }
  return FALLBACK_TICK;
}

function formatTicks(ticks: number, tick: number): string {
  const decimals = (String(tick).split('.')[1] ?? '').length;
  return (ticks * tick).toFixed(decimals);
}

/** Post-only sell at least 500 above the mark, on a `tick` multiple. */
export function postOnlySellPrice(mark: number, tick = FALLBACK_TICK): string {
  return formatTicks(Math.ceil((mark + 500) / tick - 1e-6), tick);
}

/** Post-only buy at least 500 below the mark. `extraBelow` widens the gap. */
export function postOnlyBuyPrice(mark: number, extraBelow = 0, tick = FALLBACK_TICK): string {
  return formatTicks(Math.floor((mark - 500 - extraBelow) / tick + 1e-6), tick);
}

export function printOrderError(operation: string, err: unknown): void {
  if (err instanceof OrderError) {
    const code = err.errorCode ?? '<none>';
    console.error(`${operation}: OrderError code=${code} reason=${err.message}`);
  } else if (err instanceof Error) {
    console.error(`${operation}: ${err.name}: ${err.message}`);
  } else {
    console.error(`${operation}:`, err);
  }
}

export const TESTNET_HPKE_PIN =
  'ebd6646795900d8db2fe30a8f990476aef82a0967b312e556f79e955bc778f20';

/** Resolve account from GODARK_ACCOUNT / GDX_ACCOUNT, else via WebSocket login. */
export async function resolveAccountFromEnvOrWs(
  apiKeyId: string,
  privateKey: string,
  baseUrl?: string,
): Promise<string> {
  const configured = envFirst(['GODARK_ACCOUNT', 'GDX_ACCOUNT']);
  if (configured) return configured;
  const target = baseUrl || restBaseFromEnv();
  if (target.includes('127.0.0.1') || target.includes('localhost')) {
    return '4uQeVj5tqViQh7yWWGStvkEG1Zmhx6uasJtWCJziofM';
  }
  const wsUrl = target.replace(/^https:/, 'wss:').replace(/^http:/, 'ws:');
  const hpkePin = envFirst(
    ['GODARK_HPKE_STATIC_PUBLIC_KEY', 'GDX_HPKE_STATIC_PUBLIC_KEY'],
    target.includes('devnet') ? '' : TESTNET_HPKE_PIN,
  );
  const ws = new GodarkClient({
    environment: Environment.Testnet,
    baseUrl: wsUrl,
    apiKeyId,
    privateKey,
    ...(hpkePin ? { hpkeStaticPublicKeyHex: hpkePin } : {}),
  });
  try {
    await ws.connect();
    if (!ws.account) {
      throw new Error('WebSocket login did not return an account');
    }
    return ws.account;
  } finally {
    await ws.disconnect().catch(() => {});
  }
}
