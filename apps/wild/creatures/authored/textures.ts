import { components } from "./components.ts";
import type { Tier } from "./plan.ts";

export type Texture = ImageBitmap | HTMLImageElement;
type Entry = {
  url: string;
  users: number;
  stamp: number;
  bytes: number;
  image?: Texture;
  task: Promise<Texture>;
};

const limit = 16 * 1024 * 1024;
const concurrency = 6;
const entries = new Map<string, Entry>();
const queue: Array<() => void> = [];
let active = 0;
let bytes = 0;
let clock = 0;

function trim() {
  if (bytes <= limit) return;
  const reusable = [...entries.values()].filter((entry) => !entry.users && entry.image);
  reusable.sort((left, right) => left.stamp - right.stamp);
  for (const entry of reusable) {
    if (bytes <= limit) break;
    const image = entry.image;
    if (image && "close" in image) image.close();
    bytes -= entry.bytes;
    entries.delete(entry.url);
  }
}

async function decode(url: string): Promise<Texture> {
  const response = await fetch(url);
  if (!response.ok) throw new Error("Cutout request failed (" + response.status + ")");
  const blob = await response.blob();
  if (typeof createImageBitmap === "function") {
    try {
      return await createImageBitmap(blob);
    } catch {
      // Some browsers can decode a format as an image but not directly as a bitmap.
    }
  }
  const image = new Image();
  const temporary = URL.createObjectURL(blob);
  try {
    image.src = temporary;
    await image.decode();
    return image;
  } finally {
    URL.revokeObjectURL(temporary);
  }
}

function drain() {
  while (active < concurrency && queue.length) queue.shift()!();
}

function entryFor(url: string): Entry {
  const cached = entries.get(url);
  if (cached) {
    cached.users++;
    cached.stamp = ++clock;
    return cached;
  }

  let resolve!: (image: Texture) => void;
  let reject!: (error: unknown) => void;
  const task = new Promise<Texture>((yes, no) => { resolve = yes; reject = no; });
  const entry: Entry = { url, users: 1, stamp: ++clock, bytes: 0, task };
  entries.set(url, entry);
  queue.push(() => {
    if (!entry.users) {
      entries.delete(url);
      reject(new DOMException("Cutout no longer needed", "AbortError"));
      return;
    }
    active++;
    // Retry a transient request or decode without changing the creature's art.
    void decode(url).catch(() => decode(url)).then((image) => {
      entry.image = image;
      entry.bytes = image.width * image.height * 4;
      bytes += entry.bytes;
      resolve(image);
      trim();
    }).catch((error) => {
      if (entries.get(url) === entry) entries.delete(url);
      reject(error);
    }).finally(() => {
      active--;
      drain();
    });
  });
  drain();
  return entry;
}

export function retainCutouts(parts: readonly string[], tier: Tier) {
  const selected = parts.map((name) => {
    const component = components[name];
    if (!component) throw new Error("Unknown authored cutout " + name);
    return [name, entryFor("/menagerie/" + component[tier === "portrait" ? 1 : 0])] as const;
  });
  let released = false;
  return {
    ready: Promise.all(selected.map(async ([name, entry]) => [name, await entry.task] as const)).then(
      (pairs) => new Map<string, Texture>(pairs),
    ),
    release() {
      if (released) return;
      released = true;
      for (const [, entry] of selected) {
        entry.users--;
        entry.stamp = ++clock;
      }
      trim();
    },
  };
}
