"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { readingLabel, type CollectionWatch } from "../../lib/living";
import { Icon } from "../Icons";

const date = new Intl.DateTimeFormat("en", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "UTC" });

export function Watch({ total, revision }: { total: number; revision: number }) {
  const [data, setData] = useState<CollectionWatch | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setFailed(false);
    void fetch("/api/explorer?view=changes", { signal: controller.signal }).then(async (response) => {
      if (!response.ok) throw new Error();
      const result = await response.json() as CollectionWatch;
      if (!controller.signal.aborted) setData(result);
    }).catch(() => {
      if (!controller.signal.aborted) setFailed(true);
    }).finally(() => {
      if (!controller.signal.aborted) setLoading(false);
    });
    return () => controller.abort();
  }, [attempt, revision, total]);

  return <section className="collection-watch" id="changes" aria-labelledby="watch-title">
    <div className="section-line"><div><p className="overline"><Icon name="wave" size={16} /> Field observations</p><h2 id="watch-title">The living record</h2></div>
      <button className="secondary" disabled={loading} onClick={() => setAttempt((value) => value + 1)}><Icon name="refresh" size={16} /> Check readings</button></div>
    <p className="watch-summary" role="status">{loading ? "Checking observations…" : failed ? "Couldn’t check for updates. Try again."
      : data?.status === "unavailable" ? "No recent readings are available." : data?.changes.length ? "Changes in your collected species." : "No significant changes in the available readings."}</p>
    {data && <div className="watch-coverage" aria-label="Reading freshness">
      <span data-status="fresh">{data.totals.fresh} fresh</span>
      <span data-status="cached">{data.totals.cached} cached</span>
      <span data-status="unavailable">{data.totals.unavailable} unavailable</span>
    </div>}
    {data?.changes.length ? <ul className="watch-list">
      {data.changes.map((change) => <li key={change.mint}><Link href={`/species/${change.mint}`}>
        <span><small data-status={change.status}>{readingLabel[change.status]}</small><strong dir="auto">{change.name}</strong></span>
        <span><b>{change.label}</b><span>{change.detail}</span>
          <time dateTime={change.observedAt}>{date.format(new Date(change.observedAt))} UTC</time></span>
        <Icon name="right" size={20} />
      </Link></li>)}
    </ul> : null}
    <details><summary>About these readings</summary><p>CoinGecko readings are fresh for 30 minutes and cached for up to 24 hours. Changes compare observations of the same pool. A missing reading leaves the creature’s last known appearance in place.</p></details>
  </section>;
}
