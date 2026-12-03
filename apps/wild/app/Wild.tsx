"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { HABITATS, HABITAT_IDS, rarity, type Habitat } from "../lib/ecosystem";
import { achievements, MILESTONES, nextMilestone, observationNote, type Catch, type DiveSurvey, type Progress } from "../lib/play";
import { expedition, invitationFromLocation } from "./client";
import { Icon } from "./Icons";
import { Portrait } from "./Specimen";
import { habitatArt, places, sound } from "./world";
import { Dive } from "./dive/Dive";
import { describe } from "./dive/anatomy";

const SOUND_KEY = "spor.wild.sound";
const emptySignals: DiveSurvey["signals"] = [];
const timestamp = new Intl.DateTimeFormat("en", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "UTC" });

function CatchPlate({ caught, close, achievement }: { caught: Catch; close: () => void; achievement: string | null }) {
  const { species, observation } = caught.detail;
  const form = useMemo(() => describe(species.mint), [species.mint]);
  const first = caught.discovery.first && caught.newDiscovery;
  return <section className="catch-plate" aria-label="Captured species" data-first={Boolean(first)}>
    <div className="catch-art"><Portrait encounter={form} label={species.name + " organism"} observation={observation} /></div>
    <div className="catch-record">
      <p className="overline"><Icon name={first ? "brand" : "check"} size={16} /> {first ? "First discovery" : caught.newCollection ? "Captured · In your journal" : "Encounter recorded"}</p>
      <h2 dir="auto">{species.name}</h2>
      <p className="catch-taxonomy"><span dir="auto">{species.symbol}</span> · {form.shape} {form.iridescent ? "· Iridescent morph" : ""}</p>
      <p className="catch-fact">{observationNote(caught.discovery.habitat, observation) ?? form.note}</p>
      {observation && <p className="catch-source">{rarity(observation.transactions24h)} signal · CoinGecko · {timestamp.format(new Date(observation.observedAt))} UTC</p>}
      {achievement && <p className="catch-earned"><Icon name="brand" size={15} /> {achievement}</p>}
      <div className="actions">
        <button className="primary" onClick={close}>Keep diving <Icon name="right" size={15} /></button>
        <Link className="quiet-link" href={`/species/${species.mint}`}>Field Guide <Icon name="right" size={13} /></Link>
      </div>
    </div>
    <button className="catch-close icon-button" aria-label="Close discovery" onClick={close}><Icon name="close" size={18} /></button>
  </section>;
}

export function Wild({ initialHabitat, inviter }: { initialHabitat: Habitat; inviter?: string }) {
  const [habitat, setHabitat] = useState(initialHabitat);
  const [attempt, setAttempt] = useState(0);
  const [survey, setSurvey] = useState<DiveSurvey | null>(null);
  const [progress, setProgress] = useState<Progress | null>(null);
  const [removed, setRemoved] = useState<ReadonlySet<string>>(new Set());
  const [offline, setOffline] = useState(false);
  const [error, setError] = useState("");
  const [caught, setCaught] = useState<Catch | null>(null);
  const [award, setAward] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [audible, setAudible] = useState(false);
  const invite = useRef<string | undefined>(undefined);
  const busy = useRef(false);
  const section = useRef<HTMLElement>(null);

  const place = places[habitat];
  const theme = HABITATS[habitat];
  const daily = progress?.daily;
  const targets = useMemo(() => new Set(
    survey?.expedition?.habitat === habitat ? survey.expedition.signals.map(({ mint }) => mint) : [],
  ), [habitat, survey?.expedition]);
  const captured = useMemo(() => {
    const seen = new Set(survey?.progress.daily.seen ?? []);
    const hidden = (survey?.collected ?? []).filter((mint) => !targets.has(mint) || seen.has(mint));
    return new Set([...hidden, ...removed]);
  }, [removed, survey, targets]);
  const count = progress?.habitats[habitat] ?? 0;
  const next = nextMilestone(count);
  const swimming = survey?.signals.some(({ mint }) => !captured.has(mint));

  useEffect(() => {
    invite.current = invitationFromLocation();
    try { setAudible(localStorage.getItem(SOUND_KEY) === "on"); } catch { /* optional setting */ }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const response = await fetch(`/api/field?habitat=${habitat}`, { signal: controller.signal });
        const result = await response.json() as DiveSurvey;
        if (controller.signal.aborted) return;
        if (result.habitat === habitat) setProgress(result.progress);
        if (!response.ok || result.habitat !== habitat) setOffline(true);
        else setSurvey(result);
      } catch {
        if (!controller.signal.aborted) setOffline(true);
      }
    }
    void load();
    return () => controller.abort();
  }, [habitat, attempt]);

  function clearDive() {
    setSurvey(null);
    setRemoved(new Set());
    setOffline(false);
    setCaught(null);
    setError("");
  }

  function travel(nextHabitat: Habitat) {
    if (busy.current) return;
    if (habitat !== nextHabitat) {
      clearDive();
      setHabitat(nextHabitat);
      const url = new URL(window.location.href);
      url.searchParams.set("habitat", nextHabitat);
      url.hash = "";
      window.history.replaceState(null, "", url);
    }
    window.scrollTo({ top: 0, behavior: "instant" });
  }

  function refresh() {
    if (busy.current) return;
    clearDive();
    setAttempt((value) => value + 1);
  }

  async function capture(mint: string) {
    if (busy.current || captured.has(mint)) return false;
    busy.current = true;
    setPending(true);
    setError("");
    setCaught(null);
    setAward(null);
    try {
      const result = await expedition<Catch>({ action: "capture", habitat, mint, invite: invite.current });
      const earlier = progress?.habitats[habitat] ?? 0;
      const amount = result.progress.habitats[habitat];
      const earned = new Set(progress ? achievements(progress) : []);
      const badge = achievements(result.progress).find((item) => !earned.has(item));
      setAward(MILESTONES.some((value) => earlier < value && amount >= value) ? `${amount} species found in ${theme.name}` : badge ?? null);
      setProgress(result.progress);
      setRemoved((history) => new Set([...history, mint]));
      setCaught(result);
      if (audible) sound(result.discovery.first && result.newDiscovery ? "first" : "collected");
      return true;
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "The creature slipped away. Try again.");
      return false;
    } finally {
      busy.current = false;
      setPending(false);
    }
  }

  function close() {
    setCaught(null);
    section.current?.querySelector<HTMLElement>(".dive-surface")?.focus({ preventScroll: true });
  }

  return <main className="world dive-world" data-place={habitat}
    style={{ "--place-accent": place.light, "--dive-picture": `url(${habitatArt(habitat)})` } as CSSProperties}>
    <section className="dive-hero" ref={section} aria-label={theme.name} onKeyDown={(event) => {
      if (event.key === "Escape" && caught) close();
    }}>
      <Dive habitat={habitat} signals={survey?.signals ?? emptySignals} captured={captured}
        daily={targets} unavailable={offline} onCapture={capture} onRoam={() => { setCaught(null); setError(""); }} />
      <div className="dive-shade" aria-hidden="true" />
      <div className="dive-heading wrap">
        <div className="dive-place">
          <p className="overline"><Icon name={theme.glyph} size={15} /> The Wilds</p>
          <h1>{place.title[0]} <em>{place.title[1]}</em></h1>
          {!caught && <p className="dive-place-story">{place.story}</p>}
          {inviter && <Link className="companion" href={`/explorers/${inviter}`}><Icon name="brand" size={14} /> With @{inviter}’s spore</Link>}
        </div>
        <aside className="dive-mission" aria-label="Daily expedition">
          {daily && <button className="daily-route" disabled={pending} onClick={() => travel(daily.habitat)}>
            <Icon name="brand" size={18} /><span><strong>Today’s dive</strong><small>{HABITATS[daily.habitat].name}
              {daily.goal > 0 ? ` · ${daily.seen.length}/${daily.goal}` : ""}</small></span>
          </button>}
          <Link className="dive-count" href="/collection">{count} found here{next ? ` · Next milestone ${next}` : ""}</Link>
        </aside>
      </div>
      {!swimming && !caught && <div className="water-status">
        <p role="status">{offline ? "The current is quiet here." : survey ? "You’ve followed every trail in this part of the Wilds." : "Listening for life…"}</p>
        {(survey || offline) && <div className="actions"><button className="secondary" onClick={refresh}><Icon name="refresh" size={16} /> Check for life</button>
          <a className="secondary" href="#chart">Choose a habitat</a></div>}
      </div>}
      {caught && <div className="catch-inlet"><CatchPlate caught={caught} close={close} achievement={award} /></div>}
      <span className="sr-only" role="status">{pending ? "Recording your catch" : caught ? `${caught.detail.species.name} recorded in your journal` : ""}</span>
      {error && <div className="dive-error" role="alert">{error} <button onClick={refresh}>Refresh the current</button></div>}
      <div className="dive-edges wrap">
        <a href="#chart" className="dive-map"><Icon name="collection" size={16} /> World map</a>
        <span>{survey?.status === "cached" ? "Last known sightings" : swimming ? "Live sightings" : ""}</span>
        <button aria-pressed={audible} onClick={() => {
          const nextSound = !audible;
          setAudible(nextSound);
          try { localStorage.setItem(SOUND_KEY, nextSound ? "on" : "off"); } catch { /* optional setting */ }
          if (nextSound) sound("approach");
        }}><Icon name="wave" size={16} /> Sound {audible ? "on" : "off"}</button>
      </div>
    </section>
    <section className="world-chart wrap" id="chart" aria-labelledby="chart-title">
      <div className="chart-heading"><h2 id="chart-title">World map</h2>
        <details className="survey-details"><summary>Habitat observations</summary><p>{theme.criteria} Today’s dive follows marked specimens from a dated CoinGecko survey and resets at midnight UTC.</p></details>
      </div>
      <nav className="chart-grid" aria-label="Habitats">
        {HABITAT_IDS.map((id) => <button key={id} aria-pressed={id === habitat} disabled={pending} onClick={() => travel(id)}
          style={{ "--chart-ink": places[id].light } as CSSProperties}>
          <img src={habitatArt(id, "chart")} alt="" loading="lazy" draggable={false} />
          <span className="chart-caption"><span><span className="chart-note">{progress ? `${progress.habitats[id]} found` : places[id].trail}</span>
            <strong>{HABITATS[id].name}</strong></span><Icon name={id === habitat ? "crosshair" : "right"} size={18} /></span>
        </button>)}
      </nav>
    </section>
  </main>;
}
