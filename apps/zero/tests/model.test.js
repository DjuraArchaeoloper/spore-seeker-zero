import test from "node:test";
import assert from "node:assert/strict";
import { replay, payout } from "../public/model.js";
const day = 86400;
const prices = [
  [0, 10],
  [day, 8],
  [2 * day, 4],
  [4 * day, 12],
];
test("replays exact dates, derives the smallest whole-percent floor", () => {
  const r = replay(prices, 1000, 819, 1, 0);
  assert.equal(r.windows.length, 2);
  assert.equal(r.worst.value, 500);
  assert.equal(r.required, 64);
  assert.equal(r.missed, 2);
  assert.equal(replay(prices, 1000, 819, 1, 64).missed, 0);
  assert.equal(replay(prices, 1000, 819, 1, 63).missed, 1);
});
test("flat prices and all-USDC share preserve dollars", () => {
  assert.equal(replay(prices, 1000, 1000, 1, 100).missed, 0);
  assert.equal(
    replay(
      [
        [0, 2],
        [day, 2],
      ],
      1000,
      1000,
      1,
      0,
    ).required,
    0,
  );
});
test("unreachable target is separate from fully stable terms", () => {
  assert.equal(replay(prices, 1000, 1001, 1, 10).required, null);
});
test("insufficient history, invalid fee and non-finite inputs", () => {
  assert.throws(() => replay(prices, 10, 8, 30, 10), /No pairs/);
  for (const fee of [-1, 0, NaN, Infinity])
    assert.throws(() => replay(prices, fee, 10, 1, 10));
});
test("quote uses exactly the SPL quantity printed on the proposal", () => {
  assert.deepEqual(payout(100, 20, { price: 3, decimals: 6 }), {
    stable: 20,
    tokens: "26.666667",
    raw: "26666667",
  });
  assert.equal(payout(100, 20, { price: 3, decimals: 9 }).raw, "26666666670");
  assert.throws(() => payout(1000000, 0, { price: 1e-17, decimals: 9 }));
});

test("an all-USDC token-denominated fee never creates residual token units", () => {
  const market = {price: 0.00000195, decimals: 9};
  const terms = payout(126.12345678, 100, market);
  assert.equal(terms.raw, "0");
  assert.equal(terms.stable, 126.123457);
});
