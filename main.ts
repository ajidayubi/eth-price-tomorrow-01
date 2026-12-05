// ETH Tomorrow: sharpest price call wins.
//
// Method (built from the live market snapshot below, taken at build time
// 2026-12-05 ~17:07 UTC from Kraken + CoinGecko):
//   - ETH is having a crash day: down about 15% in 24h, last $1,314,
//     24h low $1,240, 24h high $1,427, 24h open $1,413.
//   - The grading sandbox has no network, so the snapshot is embedded
//     here and the call is computed deterministically from it.
//   - Rule for a crash day (24h change <= -8%): the close retests the
//     flush low. The forecast sits three tenths of the way back up from
//     the low toward the last price: forecast = low + 0.30 * (last - low),
//     rounded to the nearest $5. With this snapshot that is
//     1,240 + 0.30 * (1,314 - 1,240) = 1,262 -> $1,260.
//   - Thesis: forced deleveraging — longs liquidated into thin bids —
//     flushed ETH to the low, and the breakdown level ($1,413, the 24h
//     open) is now overhead resistance, so dip-buyers only cushion the
//     retest instead of reversing it.
//   - Invalidation: a close back above $1,413, the breakdown level.
//     That would mean the flush was absorbed and the trapped side is
//     the shorts, so the thesis is wrong.
//
// Output: one text, 1-600 chars, written to /output/entry.txt. It
// carries the price call, the thesis, and the invalidation level.

import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";

// Live snapshot at build time (USD). Source: Kraken ticker (last, 24h
// low/high/open) and CoinGecko (24h change), 2026-12-05 ~17:07 UTC.
const SNAPSHOT = {
  last: 1314,
  low24h: 1240,
  high24h: 1427,
  open24h: 1413,
  change24hPct: -15.2,
};

const CRASH_DAY_PCT = -8; // a 24h fall this deep counts as a crash day
const RETRACE_FRACTION = 0.3; // how far back up from the low the close sits
const ROUND_TO = 5; // forecast rounded to the nearest $5

function roundToNearest(value: number, step: number): number {
  return Math.round(value / step) * step;
}

function forecastClose(): number {
  const { last, low24h, change24hPct } = SNAPSHOT;
  if (change24hPct <= CRASH_DAY_PCT) {
    // Crash day: the close gives back most of the bounce and retests
    // the flush low, settling three tenths of the way up from it.
    return roundToNearest(low24h + RETRACE_FRACTION * (last - low24h), ROUND_TO);
  }
  // No crash: hold near the last price, rounded the same way.
  return roundToNearest(last, ROUND_TO);
}

function formatUsd(value: number): string {
  return "$" + value.toLocaleString("en-US");
}

function buildEntryText(price: number): string {
  const dropPct = Math.abs(Math.round(SNAPSHOT.change24hPct));
  const invalidation = formatUsd(SNAPSHOT.open24h);
  return (
    `ETH closes at ${formatUsd(price)}. ` +
    `Forced deleveraging flushed ETH ${dropPct}% to a ${formatUsd(SNAPSHOT.low24h)} low ` +
    `as longs liquidated into thin bids, and with the ${invalidation} breakdown level ` +
    `now overhead resistance, dip-buyers only cushion the retest — the close settles ` +
    `just above the flush low. ` +
    `Wrong if ETH closes back above ${invalidation}: that would mean the flush was ` +
    `absorbed and the trapped side is the shorts.`
  );
}

function main(): void {
  const price = forecastClose();
  const text = buildEntryText(price);

  // Gate: the entry must be 1-600 chars, not only whitespace, and must
  // carry both the price call and the invalidation level.
  if (text.length < 1 || text.length > 600 || text.trim().length === 0) {
    throw new Error(`entry text is ${text.length} chars, outside the 1-600 gate`);
  }
  const priceMatches = text.match(/\$\d[\d,]*/g) ?? [];
  if (priceMatches.length < 2) {
    throw new Error(`entry text must name the call and the invalidation price, found ${priceMatches.length}`);
  }
  // Thesis coherence: this is a bearish retest call, so the invalidation
  // level (reclaim of the breakdown level) must sit above the call price;
  // otherwise the text would argue against itself.
  if (SNAPSHOT.open24h <= price) {
    throw new Error(`invalidation ${formatUsd(SNAPSHOT.open24h)} must sit above the call ${formatUsd(price)}`);
  }

  const outPath = resolve("/output/entry.txt");
  mkdirSync(dirname(outPath), { recursive: true });
  writeFileSync(outPath, text, "utf8");
}

main();
