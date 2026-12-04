"use client";

import { useState } from "react";
import { Icon } from "./Icons";

export function Share({ path, label }: { path: string; label: string }) {
  const [copied, setCopied] = useState(false);
  const [manual, setManual] = useState("");

  async function copy() {
    const url = new URL(path, window.location.origin).href;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      if ((navigator as Navigator & { globalPrivacyControl?: boolean }).globalPrivacyControl !== true && navigator.doNotTrack !== "1") {
        const kind = path.endsWith("/sanctuary") ? "sanctuary" : path.startsWith("/species/") ? "species" : "spore";
        void fetch("/api/explorer", { method: "POST", headers: { "content-type": "application/json" },
          keepalive: true, body: JSON.stringify({ action: "shared", kind }) }).catch(() => {});
      }
    } catch {
      setManual(url);
    }
  }

  return <div className="share-control">
    <button className="secondary" onClick={() => void copy()}><Icon name={copied ? "check" : "external"} size={16} />{copied ? "Link copied" : label}</button>
    {manual && <label className="manual-link">Share link<input readOnly value={manual} onFocus={(event) => event.target.select()} /></label>}
    <span className="sr-only" role="status">{copied ? "Link copied" : ""}</span>
  </div>;
}
