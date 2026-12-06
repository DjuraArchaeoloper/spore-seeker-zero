import assert from "node:assert/strict";
import test from "node:test";
import { parseScan, SCAN_MAX_LENGTH } from "@spore/shared/wild/scan";

const USDC = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
const BONK = "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263";
const JUP = "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN";
const WIF = "EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm";
const RECIPIENT = "So11111111111111111111111111111111111111112";

const reason = (input) => { const result = parseScan(input); return result.kind === "refused" ? result.reason : result.kind; };

test("bare canonical mints are accepted as-is, trimmed", () => {
  for (const mint of [USDC, BONK, JUP, WIF]) assert.deepEqual(parseScan(mint), { kind: "mint", mint, source: "address" });
  assert.deepEqual(parseScan(`  ${BONK}\n`), { kind: "mint", mint: BONK, source: "address" });
});

test("base58-looking strings that are not 32-byte public keys are refused", () => {
  assert.equal(reason("11111111111111111111111111111111"), "invalid-address"); // decodes to zero
  assert.equal(reason(USDC.slice(0, 33)), "invalid-address");
  assert.equal(reason(USDC + "z"), "invalid-address");
  assert.equal(reason("0OIl" + USDC.slice(4)), "unsupported"); // characters outside base58
});

test("Solana Pay transfer requests yield only their spl-token", () => {
  assert.deepEqual(parseScan(`solana:${RECIPIENT}?amount=1&spl-token=${USDC}&label=Coffee&message=Thanks`),
    { kind: "mint", mint: USDC, source: "solana-pay" });
  assert.deepEqual(parseScan(`solana:${RECIPIENT}?spl-token=${BONK}`), { kind: "mint", mint: BONK, source: "solana-pay" });
  assert.deepEqual(parseScan(`solana:${RECIPIENT}?spl-token=${encodeURIComponent(JUP)}&reference=${WIF}&memo=a%20b`),
    { kind: "mint", mint: JUP, source: "solana-pay" });
});

test("plain SOL transfers, transaction requests and malformed Solana Pay URLs are refused", () => {
  assert.equal(reason(`solana:${RECIPIENT}?amount=0.5&label=Tip`), "sol-transfer");
  assert.equal(reason(`solana:${RECIPIENT}`), "sol-transfer");
  assert.equal(reason("solana:https://merchant.example/api/pay?order=1"), "transaction-request");
  assert.equal(reason("solana:https%3A%2F%2Fmerchant.example%2Fapi"), "transaction-request");
  assert.equal(reason(`solana:${RECIPIENT}?spl-token=${USDC}&spl-token=${BONK}`), "invalid-solana-pay");
  assert.equal(reason(`solana:${RECIPIENT}?spl-token=${USDC}&redirect=https://x`), "invalid-solana-pay");
  assert.equal(reason(`solana:not-an-address?spl-token=${USDC}`), "invalid-solana-pay");
  assert.equal(reason(`solana:${RECIPIENT}?spl-token=nope`), "invalid-address");
  assert.equal(reason(`solana:${RECIPIENT}?spl-token=${USDC}?x`), "invalid-solana-pay");
});

test("SPØR reproduction spores are refused, never treated as tokens", () => {
  const spore = `spore://claim?v=1&p=${RECIPIENT}&s=${"A".repeat(43)}`;
  assert.equal(reason(spore), "spor-reproduction");
  assert.equal(reason("SPORE://claim?v=1"), "spor-reproduction");
});

test("web links, other schemes, empty and oversized payloads are refused", () => {
  assert.equal(reason("https://example.com/?mint=" + USDC), "web-link");
  assert.equal(reason("http://192.168.1.1/" + USDC), "web-link");
  assert.equal(reason("ftp://example.com"), "unsupported");
  assert.equal(reason("javascript:alert(1)"), "unsupported");
  assert.equal(reason("bitcoin:bc1qxyz"), "unsupported");
  assert.equal(reason("hello world"), "unsupported");
  assert.equal(reason(""), "empty");
  assert.equal(reason("   "), "empty");
  assert.equal(reason(null), "empty");
  assert.equal(reason(42), "empty");
  assert.equal(reason("a".repeat(SCAN_MAX_LENGTH + 1)), "too-long");
});

test("spor-wild creature codes parse to a species and an expiry; anything else under spor-wild: is refused", () => {
  const signature = "A".repeat(22);
  assert.deepEqual(parseScan(`spor-wild:c1.${USDC}.1765000000.${signature}`), { kind: "share", mint: USDC, expires: 1765000000, signature });
  for (const bad of ["spor-wild://species/" + USDC, `spor-wild:c1.${USDC}.1765000000`, `spor-wild:c1.${USDC}.17650.${signature}`,
    `spor-wild:c2.${USDC}.1765000000.${signature}`, `spor-wild:c1.1111111111111111111111111111111O.1765000000.${signature}`]) {
    assert.equal(parseScan(bad).kind, "refused", bad);
    assert.equal(parseScan(bad).reason, "invalid-share", bad);
  }
});

test("every refusal carries a plain-words message", () => {
  for (const input of ["", "spore://claim", "https://x.y", `solana:${RECIPIENT}`, "solana:https://x", "zzz", "11111111111111111111111111111111"]) {
    const result = parseScan(input);
    assert.equal(result.kind, "refused");
    assert.ok(result.message.length > 10 && !/undefined|null/.test(result.message));
  }
});
