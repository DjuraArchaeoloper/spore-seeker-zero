"use client";

import { useEffect, useMemo, useState, type CSSProperties } from "react";
import { habitatUsd, type HabitatObservation } from "@spore/shared/habitat";
import { rarity, type CatalogueSpecies, type Evolution as Readings } from "../lib/ecosystem";
import { describe, Portrait } from "./Specimen";
import { Icon } from "./Icons";
import { when } from "./Shell";

const compact = new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 });
const percent = new Intl.NumberFormat("en", { style: "percent", maximumFractionDigits: 2, signDisplay: "exceptZero" });

function previous(readings: Readings): HabitatObservation | null {
  if (readings.earlier) return readings.earlier;
  if (!readings.historical || !readings.current) return null;
  return {
    observedAt: readings.historical.through,
    volume24hUsd: readings.historical.volumeUsd,
    priceMovement24hPct: readings.historical.movementPct,
    poolAgeDays: Math.max(0, readings.current.poolAgeDays
      - (Date.parse(readings.current.observedAt) - Date.parse(readings.historical.through)) / 86_400_000),
    reserveUsd: null,
    transactions24h: null,
  };
}

function expression(chosen: HabitatObservation | null, baseline: HabitatObservation | null) {
  const volume = chosen?.volume24hUsd;
  const past = baseline?.volume24hUsd;
  const energy = volume == null || past == null ? 0 : Math.tanh((Math.log1p(volume) - Math.log1p(past)) * .9);
  const movement = chosen?.priceMovement24hPct;
  const chroma = movement == null ? 0 : Math.tanh(movement / 42);
  return {
    "--expression-scale": 1 + energy * .16,
    "--expression-hue": `${chroma * 58}deg`,
    "--expression-light": .88 + energy * .12,
    "--expression-chroma": 1 + Math.abs(chroma) * .30,
  } as CSSProperties;
}

export function Evolution({ detail, initial }: { detail: CatalogueSpecies; initial: Readings }) {
  const { species } = detail;
  const [readings, setReadings] = useState(initial);
  const [view, setView] = useState<"current" | "earlier">("current");
  const [refreshing, setRefreshing] = useState(false);
  const [checkedAt, setCheckedAt] = useState(0);
  const [attempt, setAttempt] = useState(0);
  const encounter = useMemo(() => describe(species.mint), [species.mint]);
  const earlier = previous(readings);
  const latest = readings.current;
  const reading = view === "earlier" ? earlier : latest;
  const visual = reading && view === "current" && earlier ? {
    ...reading,
    volume24hUsd: reading.volume24hUsd ?? earlier.volume24hUsd,
    priceMovement24hPct: reading.priceMovement24hPct ?? earlier.priceMovement24hPct,
    reserveUsd: reading.reserveUsd ?? earlier.reserveUsd,
    transactions24h: reading.transactions24h ?? earlier.transactions24h,
  } : reading;
  const isOld = latest && checkedAt - Date.parse(latest.observedAt) >= 30 * 60_000;
  const source = view === "earlier" ? (readings.earlier ? "Archived survey" : "Historical hourly bars")
    : isOld ? "Last recorded reading" : "Latest recorded reading";

  useEffect(() => {
    const controller = new AbortController();
    async function update() {
      setRefreshing(true);
      try {
        const response = await fetch(`/api/species/${species.mint}/observation`, { signal: controller.signal });
        if (response.ok) {
          const result = await response.json() as Readings;
          if (!controller.signal.aborted) setReadings(result);
        }
      } catch {
        // Leave the previous verified reading in place.
      } finally {
        if (!controller.signal.aborted) {
          setCheckedAt(Date.now());
          setRefreshing(false);
        }
      }
    }
    void update();
    const interval = window.setInterval(update, 120_000);
    return () => { controller.abort(); window.clearInterval(interval); };
  }, [species.mint, attempt]);

  const movement = reading?.priceMovement24hPct;
  return <section className="evolution" aria-labelledby="evolution-title">
    <div className="field-art evolution-art" data-known="true">
      <div className="field-art-head mono"><span><Icon name="wave" size={16}/> Living expression</span><span>{source}</span></div>
      <div className="field-orbit"><i /><i /><i /></div>
      <div className="field-portrait expression" data-family={encounter.family} style={expression(visual, earlier)}>
        <Portrait encounter={encounter} label={species.name + " organism"} observation={visual} />
      </div>
      <div className="field-art-foot mono"><span>{encounter.shape}</span><span>Genome stable</span></div>
    </div>
    <div className="evolution-reading">
      <p className="kicker mono">Environmental expression · {rarity(latest?.transactions24h ?? null)}</p><h2 id="evolution-title">Living readings</h2>
      <p className="note">{encounter.note}</p>
      <div className="read-switch" aria-label="Observation comparison">
        <button aria-pressed={view === "current"} onClick={() => setView("current")}>Latest</button>
        <button aria-pressed={view === "earlier"} disabled={!earlier} onClick={() => setView("earlier")}>Earlier</button>
        <button className="refresh-reading" aria-label="Refresh readings" disabled={refreshing} onClick={() => setAttempt((value) => value + 1)}><Icon name="refresh" size={16} /></button>
      </div>
      {reading ? <>
        <p className="reading-time mono">{source} · <time dateTime={reading.observedAt}>{when(reading.observedAt)}</time></p>
        <dl className="read-metrics">
          <div><dt>Pool volume · 24h</dt><dd>{habitatUsd(reading.volume24hUsd)}</dd></div>
          <div><dt>Pool swaps · 24h</dt><dd>{reading.transactions24h === null ? "—" : compact.format(reading.transactions24h)}</dd></div>
          <div><dt>Price movement · 24h</dt><dd>{movement == null ? "—" : percent.format(movement / 100)}</dd></div>
        </dl>
      </> : <p className="note">No verified reading yet. The organism keeps its resting expression.</p>}
      {isOld && view === "current" && <p className="note">Showing the last observation while the current reading is unavailable.</p>}
      {!earlier && <p className="note">An earlier comparison will appear when a complete historical window or a second survey is available.</p>}
      <details className="criteria"><summary>What changes the organism?</summary>
        <p>Swap activity affects motion. Price movement changes color. Volume relative to the earlier reading changes glow and extension. Missing readings do not indicate collapse.</p>
      </details>
      <a className="quiet-link" href={`https://www.geckoterminal.com/solana/pools/${species.pool}`} target="_blank" rel="noreferrer">Monitored pool <Icon name="external" size={13} /></a>
    </div>
  </section>;
}
