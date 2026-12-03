"use client";

import { useEffect, useSyncExternalStore } from "react";
import type { Artist } from "../../creatures/authored/artist";

type Preview = Artist | null | undefined;
const listeners = new Set<() => void>();
const serverSnapshot = (): Preview => process.env.NODE_ENV === "development" ? undefined : null;
let snapshot = serverSnapshot();
let initializing = false;

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

function publish(value: Preview) {
  snapshot = value;
  for (const listener of listeners) listener();
}

function initialize() {
  if (process.env.NODE_ENV !== "development" || initializing) return;
  initializing = true;
  const requested = new URLSearchParams(location.search).get("creatures");
  let enabled = requested === "menagerie";
  try {
    const key = "spor.wild.creature-preview";
    if (requested === "legacy") sessionStorage.removeItem(key);
    if (enabled) sessionStorage.setItem(key, "menagerie");
    enabled ||= requested !== "legacy" && sessionStorage.getItem(key) === "menagerie";
  } catch { /* The explicit URL works with storage disabled. */ }
  if (!enabled) {
    publish(null);
    return;
  }

  // The tab publishes exactly one renderer after the module and entire cutout pack are ready.
  // New routes reuse this snapshot instead of painting the legacy art while an import resolves.
  void import("../../creatures/authored/artist").then(async (artist) => {
    await artist.preload();
    publish(artist);
  }).catch(() => publish(null));
}

const clientSnapshot = () => snapshot;

export function useCreatureArtist() {
  const artist = useSyncExternalStore(subscribe, clientSnapshot, serverSnapshot);
  useEffect(initialize, []);
  return artist;
}
