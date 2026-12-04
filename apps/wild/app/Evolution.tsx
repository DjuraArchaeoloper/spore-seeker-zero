"use client";

import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { habitatUsd, type HabitatObservation } from "@spore/shared/habitat";
import { rarity, type CatalogueSpecies, type Evolution as Readings, type Habitat } from "../lib/ecosystem";
import { readingLabel, readingStatus, significantChange } from "../lib/living";
import { Portrait } from "./Specimen";
import { describe } from "./dive/anatomy";
import { Icon } from "./Icons";
import { when } from "./Shell";
import { habitatArt } from "./world";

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
    style: {
      "--expression-scale": 1 + energy * .28,
      "--expression-hue": `${chroma * 74}deg`,
      "--expression-light": .88 + energy * .13,
      "--expression-chroma": 1 + Math.abs(chroma) * .36,
      "--expression-bloom": Math.max(.12, .48 + energy * .38),
    } as CSSProperties,
    energy,
    chroma,
  };
}

export function Evolution({ detail, initial, habitat, asOf }: { detail: CatalogueSpecies; initial: Readings; habitat: Habitat; asOf: number }) {
  const { species } = detail;
  const [readings, setReadings] = useState(initial);
  const [view, setView] = useState<"current" | "earlier">("current");
  const [refreshing, setRefreshing] = useState(false);
  const [checkedAt, setCheckedAt] = useState(asOf);
  const [attempt, setAttempt] = useState(0);
  const replayTimer = useRef<number | undefined>(undefined);
  const [reduceMotion, setReduceMotion] = useState(false);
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
  const freshness = readingStatus(latest?.observedAt, checkedAt);
  const verifiedChange = freshness !== "unavailable" ? significantChange(latest, readings.earlier) : null;
  const source = view === "earlier" ? (readings.earlier ? "Archived survey" : "Historical hourly bars") : readingLabel[freshness];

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

  useEffect(() => {
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReduceMotion(query.matches);
    update();
    query.addEventListener("change", update);
    return () => { query.removeEventListener("change", update); window.clearTimeout(replayTimer.current); };
  }, []);

  function choose(era: "current" | "earlier") {
    window.clearTimeout(replayTimer.current);
    setView(era);
  }

  function replay() {
    choose("earlier");
    replayTimer.current = window.setTimeout(() => setView("current"), 1050);
  }

  const movement = reading?.priceMovement24hPct;
  const appearance = expression(visual, earlier);
  const form = !reading ? "Resting form" : view === "earlier" ? "An earlier form" : appearance.energy > .12
    ? "Light in bloom" : appearance.energy < -.12 ? "Settling into shadow" : Math.abs(appearance.chroma) > .2 ? "Color in motion" : "Holding its form";
  return <section className="evolution" aria-labelledby="evolution-title" data-era={view}>
    <div className="evo-stage" style={appearance.style}>
      <picture className="evo-landscape">
        <source media="(max-width: 650px)" srcSet={habitatArt(habitat, "mobile")} />
        <img src={habitatArt(habitat)} alt="" draggable={false} />
      </picture>
      <div className="evo-vignette" aria-hidden="true" />
      <div className="evo-bloom" aria-hidden="true" />
      <div className="evo-portrait" data-family={encounter.family}>
        <Portrait encounter={encounter} label={species.name + " organism"} observation={visual} />
      </div>
      <div className="evo-note">
        <p className="overline">{source}</p>
        <h2 id="evolution-title">{view === "current" && verifiedChange ? verifiedChange.label : form}</h2>
        {reading && <time dateTime={reading.observedAt}>{when(reading.observedAt)}</time>}
      </div>
    </div>
    <div className="evo-reading">
      <div><p className="overline">{encounter.shape} <span>·</span> {rarity(latest?.transactions24h ?? null)}{encounter.iridescent ? " · Iridescent morph" : ""}</p>
        <p>{encounter.note}</p>
      </div>
      <div className="era-switch" aria-label="Compare appearances">
        <button aria-pressed={view === "earlier"} disabled={!earlier} onClick={() => choose("earlier")}>Earlier</button>
        <button aria-pressed={view === "current"} onClick={() => choose("current")}>Now</button>
      </div>
      <div className="evo-tools">
        {earlier && !reduceMotion && <button className="secondary" onClick={replay}><Icon name="wave" size={16} /> Replay the change</button>}
        <button className="icon-button" aria-label="Refresh observation" disabled={refreshing} onClick={() => setAttempt((value) => value + 1)}><Icon name="refresh" size={17} /></button>
      </div>
    </div>
    {view === "current" && verifiedChange && <p className="species-change-note"><Icon name="wave" size={17} /> {verifiedChange.detail}</p>}
    <div className="evo-source">
      <details>
        <summary>About this observation</summary>
        <p>Its DNA stays the same. Swaps affect motion, volume changes its glow, and price movement changes its color.</p>
        {reading && (view === "earlier" || freshness !== "unavailable") ? <dl className="study-metrics">
          <div><dt>Pool volume · 24h</dt><dd>{habitatUsd(reading.volume24hUsd)}</dd></div>
          <div><dt>Pool swaps · 24h</dt><dd>{reading.transactions24h === null ? "—" : compact.format(reading.transactions24h)}</dd></div>
          <div><dt>Price movement · 24h</dt><dd>{movement == null ? "—" : percent.format(movement / 100)}</dd></div>
        </dl> : <p>No verified observation yet.</p>}
        <a className="quiet-link" href={`https://www.geckoterminal.com/solana/pools/${species.pool}`} target="_blank" rel="noreferrer">Source pool <Icon name="external" size={13} /></a>
      </details>
      {!earlier && <p className="note">Check back when an earlier reading is available to compare.</p>}
      {freshness === "unavailable" && view === "current" && latest && <p className="note">Showing the last recorded appearance while a new reading is unavailable.</p>}
    </div>
  </section>;
}
