"use client";

import Link from "next/link";
import { useEffect, useState, type CSSProperties } from "react";
import { HABITATS, HABITAT_IDS } from "../../lib/ecosystem";
import { type WeeklyProgress, type WeeklyRoute } from "../../lib/living";
import { Icon } from "../Icons";
import { habitatArt, habitatTint } from "../world";

type Data = { route: WeeklyRoute | null; progress: WeeklyProgress };

export function Weekly({ initial, deadline }: { initial: Data; deadline: string }) {
  const [data, setData] = useState(initial);
  const [attempt, setAttempt] = useState(0);
  const [loading, setLoading] = useState(!initial.route);

  useEffect(() => {
    if (initial.route) return;
    const controller = new AbortController();
    void fetch("/api/expedition", { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error();
        const result = await response.json() as Data;
        if (!controller.signal.aborted) setData(result);
      }).catch(() => {}).finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [initial.route, attempt]);

  const { route, progress } = data;
  const complete = Boolean(progress.goal && progress.goal === progress.seen.length);
  return <section className="weekly-course" aria-labelledby="course-title">
    <div className="weekly-banner">
      <div>
        <p className="overline"><Icon name="brand" size={16} /> Weekly expedition</p>
        <h1 id="course-title">Across the <em>Wilds</em></h1>
        <p>Follow one marked creature in each habitat. Every explorer shares the same route.</p>
      </div>
      <div className="route-progress">
        <strong>{complete ? "Route complete" : route ? `${progress.seen.length} / ${progress.goal} found` : "Awaiting sightings"}</strong>
        <span>Closes {deadline} UTC</span>
      </div>
    </div>
    <div className="weekly-legs">
      {HABITAT_IDS.map((id) => {
        const leg = route?.targets.find(({ habitat }) => habitat === id);
        const checked = Boolean(leg && progress.seen.includes(leg.signal.mint));
        const body = <><img src={habitatArt(id, "chart")} alt="" /><span className="weekly-leg-status"><Icon name={checked ? "check" : "brand"} size={17} />
          {checked ? "Recorded" : leg ? "Marked sighting" : "Awaiting survey"}</span><strong>{HABITATS[id].name}</strong></>;
        const props = { className: "weekly-leg", style: { "--leg-tint": habitatTint[id] } as CSSProperties, "data-recorded": checked };
        return leg ? <Link key={id} href={`/?habitat=${id}`} {...props}>{body}</Link> : <div key={id} {...props}>{body}</div>;
      })}
    </div>
    <div className="route-footer">
      {route ? <p>Marked sightings are pinned for the week from CoinGecko habitat surveys.</p> :
        <p role="status">{loading ? "Listening for a route across all four habitats…" : "A verified route is unavailable. Check again when the surveys return."}</p>}
      {!route && !loading && <button className="secondary" onClick={() => { setLoading(true); setAttempt((value) => value + 1); }}>
        <Icon name="refresh" size={16} /> Check again</button>}
    </div>
  </section>;
}
