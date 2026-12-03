// A candle timestamp names the UTC trading day whose closing price is used.
const DAY = 86400;

export function replay(closes, fee, floor, days, stablePercent) {
  if (
    ![fee, floor, days, stablePercent].every(Number.isFinite) ||
    fee <= 0 ||
    floor < 0 ||
    !Number.isInteger(days) ||
    days <= 0 ||
    stablePercent < 0 ||
    stablePercent > 100
  ) {
    throw new Error("Enter a positive offer and a valid minimum payday.");
  }
  const prices = new Map(
    closes.filter(
      ([day, price]) =>
        Number.isInteger(day) && Number.isFinite(price) && price > 0,
    ),
  );
  const windows = [];
  const stable = (fee * stablePercent) / 100;
  for (const [end, close] of prices) {
    const start = end - days * DAY;
    const open = prices.get(start);
    if (!open) continue;
    const ratio = close / open;
    windows.push({ start, end, ratio, value: stable + (fee - stable) * ratio });
  }
  if (!windows.length)
    throw new Error(
      "No pairs of trading days match this delay. Try a shorter delay or another token.",
    );
  windows.sort((a, b) => a.end - b.end);
  const worst = windows.reduce((a, b) => (a.value <= b.value ? a : b));
  const worstRatio = Math.min(...windows.map((w) => w.ratio));
  const missed = windows.filter((w) => w.value + 1e-8 < floor).length;
  // Solve floor <= fee * (s + (1-s) * worstRatio). Round up to a whole percent.
  let required = floor > fee ? null : 0;
  if (required !== null && fee * worstRatio < floor) {
    const fraction = (floor / fee - worstRatio) / (1 - worstRatio);
    required = Math.min(100, Math.ceil(100 * fraction - 1e-10));
  }
  return { windows, worst, missed, required, stable };
}

export function payout(fee, percent, market) {
  const stable = Math.round(((fee * percent) / 100) * 1e6) / 1e6;
  const precision = Math.min(8, market.decimals);
  const tokenValue = (fee * (100 - percent)) / 100;
  const tokens = (tokenValue / market.price).toFixed(precision);
  if (/[eE]/.test(tokens))
    throw new Error("This token quantity is too large to represent.");
  const [whole, fraction = ""] = tokens.split(".");
  const raw = BigInt(whole + fraction.padEnd(market.decimals, "0")).toString();
  if (
    tokenValue > 0 &&
    (BigInt(raw) === 0n ||
      Math.abs(Number(tokens) * market.price - tokenValue) > 0.01)
  ) {
    throw new Error(
      "This mint cannot represent the proposed fee to within one cent. Adjust the fee or choose another token.",
    );
  }
  if (BigInt(raw) >= 2n ** 64n)
    throw new Error("The token amount exceeds the Solana supply limit.");
  return { stable, tokens, raw };
}
