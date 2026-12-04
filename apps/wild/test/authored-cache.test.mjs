import assert from "node:assert/strict";
import test from "node:test";
import { components } from "../creatures/authored/components.ts";
import { retainCutouts } from "../creatures/authored/textures.ts";

test("cutouts share in-flight work, retry once, and close idle bitmaps under budget", async (t) => {
  const active = new Map();
  let peak = 0;
  let decoded = 0;
  let failures = 0;
  const names = Object.keys(components);
  const [first] = names;

  t.mock.method(globalThis, "fetch", async (url) => {
    const count = (active.get(url) ?? 0) + 1;
    active.set(url, count);
    if (url.endsWith(components[first][0]) && count === 1) {
      failures++;
      return new Response(null, { status: 503 });
    }
    // Keep each request active until its decoder consumes the response.
    return new Response(url);
  });
  const bitmap = globalThis.createImageBitmap;
  let working = 0;
  globalThis.createImageBitmap = async () => {
    working++;
    peak = Math.max(peak, working);
    await new Promise((resolve) => setImmediate(resolve));
    working--;
    decoded++;
    return { width: 512, height: 512, close: () => { decoded--; } };
  };
  t.after(() => {
    if (bitmap) globalThis.createImageBitmap = bitmap;
    else delete globalThis.createImageBitmap;
  });

  const retained = retainCutouts([first], "field");
  const shared = retainCutouts([first], "thumbnail");
  const batch = retainCutouts(names.slice(1, 22), "field");
  const [one, two] = await Promise.all([retained.ready, shared.ready, batch.ready]);

  assert.equal(failures, 1);
  assert.equal(active.get("/menagerie/" + components[first][0]), 2, "one request plus a transient retry");
  assert.equal(one.get(first), two.get(first));
  assert.equal(peak, 6);
  assert.equal(decoded, 22, "in-use bitmaps remain pinned");
  batch.release();
  assert.equal(decoded, 16, "only retained or cached cutouts within the 16 MiB budget remain");
  const again = retainCutouts([first], "field");
  assert.equal((await again.ready).get(first), one.get(first), "trimming kept the leased cutout");
  again.release();
  retained.release();
  shared.release();
  shared.release();
});
