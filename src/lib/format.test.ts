import { test } from "node:test";
import assert from "node:assert/strict";
import { exposureParts, usdValue } from "./format";

// Values read on Robinhood Chain 10-11 Dec 2026 for the prefilled example account: 0.0988 ETH and 2.09 NVDA, with the
// Chainlink ETH / USD and NVDA / USD answers (8 decimals) of that read.
const ETH_WEI = 98834397578878000n;
const ETH_USD8 = 147236935867n; // $1,472.36935867
const NVDA = 2091200299437611281n;
const NVDA_USD8 = 12703662510n; // $127.03662510

test("usdValue: 18-decimal amount × 8-decimal answer gives dollars with cents", () => {
  assert.equal(usdValue(ETH_WEI, ETH_USD8), 145.52);
  assert.equal(usdValue(NVDA, NVDA_USD8), 265.65);
  assert.equal(usdValue(10n ** 18n, 100000000n), 1);
  assert.equal(usdValue(10n ** 18n, 147236935867n), 1472.36);
  assert.equal(usdValue(0n, ETH_USD8), 0);
  assert.equal(usdValue("1000000000000000000", "250000000"), 2.5);
});

test("usdValue rounds down to whole cents", () => {
  // 0.009999… of a $1 asset is less than a cent.
  assert.equal(usdValue(9_999_999_999_999_999n, 100000000n), 0);
  assert.equal(usdValue(10_000_000_000_000_000n, 100000000n), 0.01);
});

test("exposureParts keeps proven and nonce-based exposure apart", () => {
  const p = exposureParts(["4000000000000000000", "2000000000000000000", "1000000000000000000", "3000000000000000000"], 100000000n);
  assert.equal(p.sum, 10n * 10n ** 18n);
  assert.equal(p.none, 4n * 10n ** 18n);
  assert.equal(p.nonce, 2n * 10n ** 18n);
  assert.equal(p.proven, 10n ** 18n);
  assert.equal(p.contract, 3n * 10n ** 18n);
  assert.equal(p.visible, 3n * 10n ** 18n);
  assert.equal(p.provenUsd, 1);
  assert.equal(p.nonceUsd, 2);
  assert.equal(p.visibleUsd, 3);
});

test("exposureParts without a feed answer gives no USD", () => {
  const p = exposureParts(["1", "2", "3", "4"], null);
  assert.equal(p.provenUsd, null);
  assert.equal(p.nonceUsd, null);
  assert.equal(p.sum, 10n);
});
