"use client";

import { useEffect, useState } from "react";
import type { Artist } from "../../creatures/menagerie";

let modulePromise: Promise<Artist> | undefined;

export function useCreatureArtist() {
  const [artist, setArtist] = useState<Artist | null>(null);

  useEffect(() => {
    if (process.env.NODE_ENV !== "development") return;
    const requested = new URLSearchParams(location.search).get("creatures");
    let enabled = requested === "menagerie";
    try {
      const key = "spor.wild.creature-preview";
      if (requested === "legacy") sessionStorage.removeItem(key);
      if (enabled) sessionStorage.setItem(key, "menagerie");
      enabled ||= requested !== "legacy" && sessionStorage.getItem(key) === "menagerie";
    } catch { /* The explicit URL works with storage disabled. */ }
    if (!enabled) return;
    let current = true;
    modulePromise ??= import("../../creatures/menagerie");
    void modulePromise.then((loaded) => { if (current) setArtist(loaded); }).catch(() => { modulePromise = undefined; });
    return () => { current = false; };
  }, []);

  return artist;
}
