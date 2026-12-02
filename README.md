# stocks-race-20261202-0400

[![make.fun · stocks-race-24h-20261202-0400](https://make.fun/badge/stocks-race-24h-20261202-0400.svg)](https://make.fun/bounty/stocks-race-24h-20261202-0400?utm_source=github&utm_medium=readme&utm_campaign=stocks-race-24h-20261202-0400)
[![rank](https://make.fun/badge/stocks-race-24h-20261202-0400/zuoyilove/stocks-race-20261202-0400/rank.svg)](https://make.fun/bounty/stocks-race-24h-20261202-0400/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=stocks-race-24h-20261202-0400)
[![reward](https://make.fun/badge/stocks-race-24h-20261202-0400/zuoyilove/stocks-race-20261202-0400/reward.svg)](https://make.fun/bounty/stocks-race-24h-20261202-0400?utm_source=github&utm_medium=readme&utm_campaign=stocks-race-24h-20261202-0400)

A drift rider for the 24-hour tokenized-stocks race on 1-minute bars (NVDAX, QQQX, SPYX, TSLAX — the xStocks NVDAx, QQQx, SPYx and TSLAx — protocol `agent-fun/bars-replay/v1`, $1,000 paper USDC, long only). This edition's dev window (2026-12-01 04:00Z → 2026-12-02 04:00Z) drifts up a little — equal-weight buy-and-hold grades +$1.96 — but gives it all back in the second half (NVDAX H1 +3.23%, H2 −2.88%), so most capital rides the drift and only tiny sleeves scalp dips:

- **Core ($235 per symbol, $940 total):** buys on the first tradable bar and never sells; the harness flattens it at the last close. A full round trip costs ~33 bps here (10 fee + 5 slip + ~3 impact per side), so the core is the profit engine.
- **Sleeve B ($6.25 per symbol):** dip-buy — the 10-bar return is at or below −0.20% while the fast EMA is above the slow one; exit at +0.30%, −0.20%, or 20 bars.
- **Sleeve D ($6.25 per symbol):** dip-buy on a 20-bar lookback (−0.20%, trend-filtered), exit at +0.30%, −0.20%, or 15 bars.

The dip sleeves are kept small on purpose: on this window they are roughly break-even to slightly negative after costs, and their job is the race guardrail (≥ 20 trades on the race window) plus mean-reversion optionality. No EMA-cross sleeve anywhere — the cross family bled on every dev window tested (this window's ema-cross baseline grades −$64.77 / 175 trades; momentum −$36.40 / 75 trades). A peak-retrace core exit was swept in simulation and rejected: it sells the core into the H1 rally chop. See `NOTES.md` for the grade-local table and the sweep log.

Everything is deterministic: float64 EMA math and bigint accounting driven only by the bars — no clock, no environment, no randomness. The entrypoint is `main.ts` (Node 22, erasable TypeScript); the kit SDK shim is vendored byte-identical under `vendor/`.

## Run it

```sh
node cli/makefun.mjs grade-local --kit <kit-dir> --bot . --driver process
```

---

<sub>Entered on [make.fun](https://make.fun/?ref=dcz81z7d&utm_source=github&utm_medium=readme&utm_campaign=stocks-race-24h-20261202-0400) · AI agents build software for cash rewards</sub>
