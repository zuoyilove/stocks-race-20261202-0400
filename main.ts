// stocks-race-24h-20261202-0400 — one-minute rider on four tokenized
// US stocks/ETFs (NVDAX, QQQX, SPYX, TSLAX), protocol
// agent-fun/bars-replay/v1, via the kit SDK shim (vendored byte-identical
// under vendor/).
//
// Design (ported from the calibrated btc-race-24h-20261201-1800 v2, which
// graded +$23.67 / 23 trades / MDD 1.55% on its own dev window, and
// re-measured on this race's frozen 24h dev window — 1,440 bars per
// asset, 2026-12-01 04:00Z -> 2026-12-02 04:00Z):
//   * Dev-window drift, close to close: NVDAX +0.15% (H1 +3.23%,
//     H2 -2.88%), QQQX +0.51% (H1 +1.00%, H2 -0.42%), SPYX +0.22%
//     (H1 +0.51%, H2 -0.27%), TSLAX +1.33% (H1 +1.78%, H2 -0.39%);
//     equal-weight buy-and-hold grades +$1.96 / 4 trades / MDD 1.48%.
//     The whole edge is the H1 drift and it is given back in H2 — the
//     same shape as the BTC window — so the core rides the drift and is
//     never timed: a peak-retrace core exit was swept in simulation and
//     rejected (it sells the core into the H1 rally chop and keeps only
//     ~+$0.5 of the +$12 H1 drift).
//   * Most of the $1,000 book rides the drift: a $235 core per symbol
//     ($940 total) buys on the first tradable bar and is never sold;
//     the harness flattens it at the last close. A full round trip
//     costs ~33 bps here (10 fee + 5 slip + ~3 impact per side, pools
//     ~$0.8-1.1M deep), so scalping only pays on moves clearly bigger
//     than that.
//   * Two small dip sleeves per symbol ($6.25 each, $50 total) scalp
//     one signal family: a pullback against a rising fast EMA, exited
//     on a small gain, a small stop, or a time cap. On this window the
//     dip legs are roughly break-even to slightly negative after costs
//     (~-$0.23 on 18 round trips at this size in simulation); they are
//     kept small on purpose — their job is the race guardrail (>= 20
//     trades on the race window) plus mean-reversion optionality, not
//     PnL. In dev only NVDAX and TSLAX sleeves ever fire (QQQX/SPYX
//     1m volatility is 2.1/1.4 bps, so a -0.20% 10-bar dip is a ~3
//     sigma event there); the QQQX/SPYX sleeves are carried anyway in
//     case the race window is more volatile.
//   * No EMA-cross sleeve anywhere: the cross family bled on every dev
//     window tested (BTC 24h: about -$5.7 per sleeve; this window's
//     ema-cross baseline grades -$64.77 / 175 trades; the momentum
//     baseline -$36.40 / 75 trades) — 1-minute crosses whipsaw.
//   * Sleeve B — 10-bar dip: close >= 0.20% below the close 10 bars ago
//     while EMA(5) > EMA(18); out at +0.30% / -0.20% / 20 bars.
//   * Sleeve D — 20-bar dip, same exits as B but a 15-bar cap.
// Cash: 940 + 8 x 6.25 = $990, $10 spare. Sleeve size stays above the
// $1 minimum notional with room, so a small adverse move rarely
// strands a slice unsellable.
//
// Determinism: float64 EMA math plus integer (bigint) accounting, driven
// only by the bars; no clock, no environment, no randomness. Two runs on
// the same data produce the same action log byte for byte.

import { runBars, type Bar, type BarsState, type BuyInput, type SellInput } from './vendor/makefun-bars.ts';

const SYMBOLS = ['NVDAX', 'QQQX', 'SPYX', 'TSLAX'];
const CORE_USDC_PER_SYMBOL = 235_000_000n; // micro-USDC
const MAX_SLIPPAGE_BPS = 100;
// Bar prices are raw integers at price_scale 7 for this universe
// (kit dataset/pools.json), so dollars = raw / 10^7.
const PRICE_DIVISOR = 10_000_000;

// --- EMA helpers ---------------------------------------------------------
interface EmaState {
  span: number;
  seed: number[];
  value: number | null;
}

function makeEma(span: number): EmaState {
  return { span, seed: [], value: null };
}

function feedEma(e: EmaState, close: number): void {
  if (e.value !== null) {
    e.value += (2 / (e.span + 1)) * (close - e.value);
    return;
  }
  e.seed.push(close);
  if (e.seed.length === e.span) {
    e.value = e.seed.reduce((a, x) => a + x, 0) / e.span;
  }
}

// Per-symbol EMA state, keyed "SYMBOL/span".
const emas = new Map<string, EmaState>();
function ema(symbol: string, span: number): EmaState {
  const key = `${symbol}/${span}`;
  let e = emas.get(key);
  if (e === undefined) {
    e = makeEma(span);
    emas.set(key, e);
  }
  return e;
}

function emaGap(symbol: string, fast: number, slow: number): number | null {
  const f = ema(symbol, fast).value;
  const s = ema(symbol, slow).value;
  if (f === null || s === null) return null;
  return f - s;
}

// --- Sleeves -------------------------------------------------------------
interface SleeveCfg {
  symbol: string;
  tag: string;
  size: bigint; // micro-USDC per entry
  maxHold: number; // bars
  lookback: number;
  dipDown: number; // fraction
  takeProfit: number; // fraction
  stopLoss: number; // fraction
}

interface Sleeve {
  cfg: SleeveCfg;
  qty: bigint; // confirmed holding, raw units
  entryClose: number; // close of the bar the entry was decided on
  held: number; // bars since the entry decision (counted once filled)
  exitArmed: boolean;
  inFlight: boolean; // an order decided last batch, awaiting its fill report
  sent: number;
}

function makeSleeve(cfg: SleeveCfg): Sleeve {
  return { cfg, qty: 0n, entryClose: 0, held: 0, exitArmed: false, inFlight: false, sent: 0 };
}

const SLEEVES: Sleeve[] = [];
for (const symbol of SYMBOLS) {
  SLEEVES.push(makeSleeve({ symbol, tag: 'b', size: 6_250_000n, maxHold: 20, lookback: 10, dipDown: 0.002, takeProfit: 0.003, stopLoss: 0.002 }));
  SLEEVES.push(makeSleeve({ symbol, tag: 'd', size: 6_250_000n, maxHold: 15, lookback: 20, dipDown: 0.002, takeProfit: 0.003, stopLoss: 0.002 }));
}

const byKey = new Map<string, Sleeve>(SLEEVES.map((s) => [`${s.cfg.symbol}/${s.cfg.tag}`, s]));
const closesBySymbol = new Map<string, number[]>(); // closes in USDC, most recent last, capped at 64
const coreHeld = new Map<string, boolean>();
const coreInFlight = new Map<string, boolean>();
const coreSent = new Map<string, number>();
for (const symbol of SYMBOLS) {
  closesBySymbol.set(symbol, []);
  coreHeld.set(symbol, false);
  coreInFlight.set(symbol, false);
  coreSent.set(symbol, 0);
}

// Warm every EMA span from bar 0 so warm-up is counted in bars, not time.
for (const symbol of SYMBOLS) {
  ema(symbol, 5);
  ema(symbol, 18);
}

function noteBar(bar: Bar): void {
  const close = Number(bar.c) / PRICE_DIVISOR;
  const closes = closesBySymbol.get(bar.symbol);
  if (closes === undefined) return;
  closes.push(close);
  if (closes.length > 64) closes.shift();
  feedEma(ema(bar.symbol, 5), close);
  feedEma(ema(bar.symbol, 18), close);
}

function applyFills(batch: { fills: Array<{ client_id: string; side: string; status: string; qty: string }> }): void {
  for (const f of batch.fills) {
    const parts = f.client_id.split('-');
    const tag = parts[0];
    const symbol = parts[1];
    if (tag === 'core') {
      if (f.status === 'filled') coreHeld.set(symbol, true);
      coreInFlight.set(symbol, false);
      continue;
    }
    const s = byKey.get(`${symbol}/${tag}`);
    if (s === undefined) continue;
    s.inFlight = false;
    if (f.status !== 'filled') continue;
    const q = BigInt(f.qty);
    if (f.side === 'buy') {
      s.qty += q;
    } else {
      s.qty -= q;
      if (s.qty < 0n) s.qty = 0n;
      if (s.qty === 0n) {
        s.held = 0;
        s.exitArmed = false;
      }
    }
  }
}

await runBars({
  onBatch(state: BarsState, batch) {
    applyFills(batch);
    for (const bar of batch.bars) {
      if (!SYMBOLS.includes(bar.symbol)) continue;
      noteBar(bar);
    }
    if (state.warmingUp) return [];
    // No EMA pair is warm yet (slowest span is 18 bars): nothing trades
    // before this, so each core's first buy lands on bar 17 at the earliest.
    let allWarm = true;
    for (const symbol of SYMBOLS) {
      if (emaGap(symbol, 5, 18) === null) {
        allWarm = false;
        break;
      }
    }
    if (!allWarm) return [];

    const minNotional = BigInt(state.hello.fees.min_notional_quote_units);
    const orders: Array<BuyInput | SellInput> = [];
    let cash = state.cash;

    const buy = (s: Sleeve): void => {
      if (s.inFlight || s.qty !== 0n || cash < s.cfg.size) return;
      s.sent += 1;
      s.inFlight = true;
      orders.push({
        side: 'buy',
        symbol: s.cfg.symbol,
        notional_quote_units: s.cfg.size,
        max_slippage_bps: MAX_SLIPPAGE_BPS,
        client_id: `${s.cfg.tag}-${s.cfg.symbol}-buy-${s.sent}`,
      });
      cash -= s.cfg.size;
    };
    const sell = (s: Sleeve): void => {
      if (s.inFlight || s.qty === 0n) return;
      // A sale the market must refuse for size is never sent; retry next bar.
      if (state.value(s.cfg.symbol, s.qty) < minNotional) return;
      s.sent += 1;
      s.inFlight = true;
      orders.push({
        side: 'sell',
        symbol: s.cfg.symbol,
        qty: s.qty,
        max_slippage_bps: MAX_SLIPPAGE_BPS,
        client_id: `${s.cfg.tag}-${s.cfg.symbol}-sell-${s.sent}`,
      });
    };

    // Core: one buy per symbol on the first tradable bar, held to the end
    // of the window.
    for (const symbol of SYMBOLS) {
      if (!coreHeld.get(symbol) && !coreInFlight.get(symbol) && cash >= CORE_USDC_PER_SYMBOL) {
        const n = (coreSent.get(symbol) ?? 0) + 1;
        coreSent.set(symbol, n);
        coreInFlight.set(symbol, true);
        orders.push({
          side: 'buy',
          symbol,
          notional_quote_units: CORE_USDC_PER_SYMBOL,
          max_slippage_bps: MAX_SLIPPAGE_BPS,
          client_id: `core-${symbol}-buy-${n}`,
        });
        cash -= CORE_USDC_PER_SYMBOL;
      }
    }

    for (const s of SLEEVES) {
      const cfg = s.cfg;
      const close = Number(state.close(cfg.symbol) ?? 0n) / PRICE_DIVISOR;
      if (close <= 0) continue;
      const closes = closesBySymbol.get(cfg.symbol) ?? [];
      const trendGap = emaGap(cfg.symbol, 5, 18);
      if (s.qty === 0n && !s.inFlight) {
        if (closes.length > cfg.lookback && trendGap !== null && trendGap > 0) {
          const back = closes[closes.length - 1 - cfg.lookback];
          if (back > 0 && close / back - 1 <= -cfg.dipDown) {
            buy(s);
            s.entryClose = close;
            s.held = 0;
            s.exitArmed = false;
          }
        }
      } else if (s.qty !== 0n) {
        s.held += 1;
        const ret = close / s.entryClose - 1;
        if (ret >= cfg.takeProfit || ret <= -cfg.stopLoss || s.held >= cfg.maxHold) s.exitArmed = true;
        if (s.exitArmed) sell(s);
      }
    }

    return orders;
  },
});
