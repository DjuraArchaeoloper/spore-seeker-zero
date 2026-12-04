"use client";

import Link from "next/link";
import { COINGECKO_ATTRIBUTION_URL } from "@spore/shared/habitat";
import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { HABITATS, HABITAT_IDS, isHabitat, rarity, type Habitat } from "../lib/ecosystem";
import { POLICY_VERSION } from "../lib/policy";
import { explorerRank, readingLabel, readingStatus } from "../lib/living";
import { achievements, nextMilestone, observationNote, type Catch, type DiveSurvey, type Progress } from "../lib/play";
import { expedition, invitationFromLocation } from "./client";
import { GameDialog } from "./GameDialog";
import { Icon } from "./Icons";
import { Opening } from "./Opening";
import { Portrait } from "./Specimen";
import { habitatArt, habitatTint, sound } from "./world";
import { Dive } from "./dive/Dive";
import { describe } from "./dive/anatomy";
import { SporeSeal, Wordmark } from "./Wordmark";
import { SpecimenCode, SpecimenEdition } from "./SpecimenEdition";

const SOUND_KEY = "spor.wild.sound";
const ARRIVAL_KEY = "spor.wild.entered";
const HABITAT_KEY = "spor.wild.habitat";
const emptySignals: DiveSurvey["signals"] = [];
const DAILY_AWARD = "Daily expedition complete";
const date = new Intl.DateTimeFormat("en", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });

function CatchPlate({ caught, close, awards }: { caught: Catch; close: () => void; awards: string[] }) {
  const { species, observation } = caught.detail;
  const form = useMemo(() => describe(species.mint), [species.mint]);
  const first = caught.discovery.first && caught.newDiscovery;
  const classification = rarity(observation?.transactions24h ?? null);
  const elusive = classification === "Elusive";
  const freshness = readingStatus(observation?.observedAt, Date.now());
  const habitat = caught.discovery.habitat;
  const longestWord = Math.max(1, ...species.name.split(/\s+/u).map((word) => [...word].length));
  const fact = freshness === "unavailable" ? null : observationNote(habitat, observation);
  const edition = first ? "first" : elusive ? "elusive" : "standard";
  return <GameDialog title="caught-name" variant="discovery" dismiss={close}>
    <section className="catch-plate" data-celebration={edition}>
      <div className="catch-art">
        <div className="sleeve-spine"><SporeSeal size={25} /><span>{HABITATS[habitat].name}</span><SpecimenCode mint={species.mint} /></div>
        <div className="sleeve-window">
          <picture aria-hidden="true">
            <source media="(max-width: 640px) and (orientation: portrait)" srcSet={habitatArt(habitat, "mobile")} />
            <img className="sleeve-scene" src={habitatArt(habitat)} alt="" />
          </picture>
          <Portrait encounter={form} label={species.name + " organism"} observation={observation} />
          <span className="sleeve-loading" aria-hidden="true">Preparing specimen…</span>
          <span className="sleeve-aperture" aria-hidden="true" />
        </div>
      </div>
      <div className="catch-record" style={{ "--name-span": longestWord } as CSSProperties}>
        <SpecimenEdition edition={edition} label={edition === "standard" ? (caught.newCollection ? "Added to your Journal" : "Encounter recorded") : undefined} />
        <p className="catch-headline">You caught <span dir="auto">{species.symbol}</span>!</p>
        <h2 id="caught-name" dir="auto">{species.name}</h2>
        <p className="catch-rarity">{classification === "Unclassified" ? "Rarity unavailable" : `${classification} rarity`}{classification !== "Unclassified" && <small>Based on observed pool activity</small>}</p>
        <p className="catch-taxonomy">{form.shape} <span dir="auto">{species.symbol} on Solana</span>{form.iridescent && <small>Iridescent morph</small>}</p>
        <div className="catch-observation">
          <p>{fact ?? form.note}</p>
          {fact && observation && <small>CoinGecko · {readingLabel[freshness]} · {date.format(new Date(observation.observedAt))} UTC</small>}
        </div>
        {first && <p className="catch-earned"><Icon name="brand" size={15} /> Your first finder mark is on this species.</p>}
        {!first && elusive && caught.newCollection && <p className="catch-earned"><Icon name="check" size={15} /> Added to your journal</p>}
        {awards.map((award) => <p className="catch-earned" key={award}><Icon name="check" size={15} /> {award}</p>)}
        <div className="catch-next"><strong>{caught.progress.total} {caught.progress.total === 1 ? "creature" : "creatures"} collected</strong>
          {caught.newCollection && caught.progress.habitats[habitat] < 3 && <span>Catch {3 - caught.progress.habitats[habitat]} more in {HABITATS[habitat].name} to reach your first habitat milestone.</span>}
          <small>Collecting a creature does not give you its token.</small>
        </div>
        <div className="actions">
          <button data-dialog-primary className="primary" onClick={close}>Catch another <Icon name="forward" size={17} /></button>
          <Link className="quiet-link" href="/collection">See my collection <Icon name="right" size={15} /></Link>
        </div>
      </div>
    </section>
  </GameDialog>;
}

export function Wild({ initialHabitat, inviter, direct, requireEntry }: { initialHabitat: Habitat; inviter?: string; direct: boolean; requireEntry: boolean }) {
  const [habitat, setHabitat] = useState(initialHabitat);
  const arrivalValue = requireEntry ? POLICY_VERSION : "yes";
  const [arrived, setArrived] = useState<boolean | null>(direct && !requireEntry ? true : null);
  const [map, setMap] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [survey, setSurvey] = useState<DiveSurvey | null>(null);
  const [progress, setProgress] = useState<Progress | null>(null);
  const [removed, setRemoved] = useState<ReadonlySet<string>>(new Set());
  const [offline, setOffline] = useState(false);
  const [error, setError] = useState("");
  const [caught, setCaught] = useState<Catch | null>(null);
  const [awards, setAwards] = useState<string[]>([]);
  const [pending, setPending] = useState(false);
  const [audible, setAudible] = useState(false);
  const invite = useRef<string | undefined>(undefined);
  const busy = useRef(false);
  const section = useRef<HTMLElement>(null);
  const mapTrigger = useRef<HTMLButtonElement | null>(null);

  const theme = HABITATS[habitat];
  const daily = progress?.daily;
  const dailyComplete = daily && daily.goal > 0 && daily.seen.length === daily.goal;
  const expeditionBadge = daily && <>
    <Icon name={dailyComplete ? "check" : "brand"} size={23} />
    <span><strong>{dailyComplete ? "Today’s dive complete" : "Today’s dive"}</strong>
      <small>{HABITATS[daily.habitat].name}{daily.goal > 0 && ` · ${daily.seen.length}/${daily.goal}`}</small></span>
  </>;
  const targets = useMemo(() => new Set(
    survey?.expedition?.habitat === habitat ? survey.expedition.signals.map(({ mint }) => mint) : [],
  ), [habitat, survey?.expedition]);
  const weeklyTargets = useMemo(() => new Set(survey?.weeklyTarget && !progress?.weekly.seen.includes(survey.weeklyTarget.mint)
    ? [survey.weeklyTarget.mint] : []), [survey?.weeklyTarget, progress?.weekly.seen]);
  const captured = useMemo(() => {
    const seen = new Set(progress?.daily.seen ?? []);
    const hidden = (survey?.collected ?? []).filter((mint) => ((!targets.has(mint) || seen.has(mint)) && !weeklyTargets.has(mint)));
    return new Set([...hidden, ...removed]);
  }, [removed, survey, targets, weeklyTargets, progress?.daily.seen]);
  const count = progress?.habitats[habitat] ?? 0;
  const next = nextMilestone(count);
  const swimming = survey?.signals.some(({ mint }) => !captured.has(mint));
  const readyToSurvey = arrived !== null;

  useEffect(() => {
    invite.current = invitationFromLocation();
    let returning = direct && !requireEntry;
    try {
      returning ||= localStorage.getItem(ARRIVAL_KEY) === arrivalValue;
      setAudible(localStorage.getItem(SOUND_KEY) === "on");
      const lastHabitat = localStorage.getItem(HABITAT_KEY);
      if (direct) {
        if (returning) localStorage.setItem(ARRIVAL_KEY, arrivalValue);
        localStorage.setItem(HABITAT_KEY, initialHabitat);
      } else if (returning && isHabitat(lastHabitat)) setHabitat(lastHabitat);
    } catch { /* optional preferences */ }
    setArrived(returning);
  }, [direct, initialHabitat, requireEntry, arrivalValue]);

  useEffect(() => {
    if (!readyToSurvey) return;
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
  }, [habitat, attempt, readyToSurvey]);

  function enter() {
    setArrived(true);
    try { localStorage.setItem(ARRIVAL_KEY, arrivalValue); } catch { /* optional preference */ }
    if (audible) sound("approach");
    focusWater();
  }

  function focusWater() {
    requestAnimationFrame(() => section.current?.querySelector<HTMLElement>(".dive-surface")?.focus({ preventScroll: true }));
  }

  function openMap(trigger: HTMLButtonElement) {
    mapTrigger.current = trigger;
    setMap(true);
  }

  function closeMap() {
    setMap(false);
    requestAnimationFrame(() => mapTrigger.current?.focus({ preventScroll: true }));
  }

  function clearDive() {
    setSurvey(null);
    setRemoved(new Set());
    setOffline(false);
    setCaught(null);
    setError("");
  }

  function travel(nextHabitat: Habitat) {
    if (busy.current) return;
    setMap(false);
    if (habitat !== nextHabitat) {
      focusWater();
      clearDive();
      setHabitat(nextHabitat);
      const url = new URL(window.location.href);
      url.searchParams.set("habitat", nextHabitat);
      url.hash = "";
      window.history.replaceState(null, "", url);
      try { localStorage.setItem(HABITAT_KEY, nextHabitat); } catch { /* optional preference */ }
      if (audible) sound("approach");
    } else {
      closeMap();
    }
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
    setAwards([]);
    try {
      const result = await expedition<Catch>({ action: "capture", habitat, mint, sighting: survey?.sightings?.[mint], invite: invite.current });
      const amount = result.progress.habitats[habitat];
      const earned = new Set(progress ? achievements(progress) : []);
      const unlocked = achievements(result.progress).filter((item) => !earned.has(item));
      const completedWeek = result.progress.weekly.completed > (progress?.weekly.completed ?? 0);
      const rank = explorerRank(result.progress);
      const oldRank = progress ? explorerRank(progress).name : "Tidewalker";
      const badge = unlocked.includes(DAILY_AWARD) ? DAILY_AWARD : completedWeek ? null : unlocked[0];
      const milestone = next !== undefined && amount >= next ? `${amount} species found in ${theme.name}` : null;
      setAwards([rank.name !== oldRank ? `Promoted to ${rank.name}` : null,
        completedWeek ? "Weekly expedition complete" : null, milestone, badge].filter((value): value is string => Boolean(value)));
      setProgress(result.progress);
      setRemoved((history) => new Set([...history, mint]));
      setCaught(result);
      if (audible) sound(result.discovery.first && result.newDiscovery ? "first"
        : rarity(result.detail.observation?.transactions24h ?? null) === "Elusive" ? "elusive" : "collected");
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
    focusWater();
  }

  return <main className="world" data-place={habitat} data-beginner={progress?.total === 0} data-arrival={arrived === true ? "dive" : "opening"}
    style={{ "--place-accent": habitatTint[habitat] } as CSSProperties}>
    {arrived === null && <div className="world-loading"><Wordmark /><p role="status">Opening the Wilds…</p></div>}
    {arrived === false && <Opening enter={enter} inviter={inviter} />}
    {arrived && <section className="dive-hero" ref={section} aria-label={theme.name}>
      <Dive habitat={habitat} signals={survey?.signals ?? emptySignals} captured={captured} beginner={progress?.total === 0}
        daily={targets} weekly={weeklyTargets} unavailable={offline} onCapture={capture} onRoam={() => setError("")} />
      <div className="dive-shade" aria-hidden="true" />
      <div className="dive-heading wrap">
        <div className="dive-place" key={habitat}>
          <h1>{progress?.total === 0 ? "Catch your first creature" : theme.name}</h1>
          {progress?.total === 0 && <p className="beginner-instruction">Follow the glowing creature, or press Catch a creature below.</p>}
          <button className="dive-map text-button" disabled={pending} onClick={(event) => openMap(event.currentTarget)}><Icon name="map" size={18} /> Habitat map</button>
          {inviter && <Link className="companion" href={`/explorers/${inviter}`}>With @{inviter}’s spore</Link>}
        </div>
        <div className="dive-mission">
        {daily && (daily.habitat !== habitat
          ? <button className="daily-route" disabled={pending} onClick={() => travel(daily.habitat)}>{expeditionBadge}</button>
          : <div className="daily-route" data-complete={dailyComplete}>{expeditionBadge}</div>)}
        {(survey || offline) && <Link href="/expeditions" className="weekly-hud"><Icon name="laurel" size={16} />
          <span>Weekly route{progress?.weekly.goal ? ` · ${progress.weekly.seen.length}/${progress.weekly.goal}` : ""}</span></Link>}
        </div>
      </div>
      {!swimming && !caught && <div className="water-status">
        {!offline && !survey && <i className="sonar" aria-hidden="true" />}
        <p role="status">{offline ? "No recent sightings" : survey ? "You’ve followed every trail here" : "Listening for life"}</p>
        {(survey || offline) && <div className="actions"><button className="secondary" onClick={refresh}><Icon name="refresh" size={16} /> Check again</button>
          <button className="primary" onClick={(event) => openMap(event.currentTarget)}>Other habitats <Icon name="right" size={16} /></button></div>}
      </div>}
      <span className="sr-only" role="status">{pending ? "Recording your catch" : caught ? `${caught.detail.species.name} recorded in your journal` : ""}</span>
      {pending && <p className="capture-pending" aria-hidden="true"><Icon name="brand" size={16} /> Recording encounter</p>}
      {error && <div className="dive-error" role="alert">{error} <button onClick={refresh}>Check again</button></div>}
      <div className="dive-edges wrap">
        <div className="dive-meta">
          <Link href="/collection"><strong>{count}</strong>{next ? ` / ${next} to milestone` : " found here"}</Link>
          {survey?.status === "cached" && <span>Last known sightings</span>}
          {survey?.status === "live" && <span className="fresh-sightings">Fresh sightings</span>}
          {offline && <span>Survey unavailable</span>}
          <a className="dive-provider" href={COINGECKO_ATTRIBUTION_URL} target="_blank" rel="noreferrer">Data provided by CoinGecko</a>
        </div>
        <button className="dive-sound icon-button" aria-label="Sound" title="Sound" aria-pressed={audible} onClick={() => {
          const nextSound = !audible;
          setAudible(nextSound);
          try { localStorage.setItem(SOUND_KEY, nextSound ? "on" : "off"); } catch { /* optional setting */ }
          if (nextSound) sound("approach");
        }}><Icon name={audible ? "sound" : "mute"} size={19} /></button>
      </div>
    </section>}
    {caught && <CatchPlate caught={caught} close={close} awards={awards} />}
    {map && <GameDialog title="chart-title" variant="chart" dismiss={closeMap}>
      <div className="chart-heading">
        <h2 id="chart-title">Habitat map</h2>
      </div>
      <nav className="chart-grid" aria-label="Habitats">
        {HABITAT_IDS.map((id) => <button key={id} aria-pressed={id === habitat} disabled={pending} onClick={() => travel(id)}
          style={{ "--chart-ink": habitatTint[id] } as CSSProperties}>
          <img src={habitatArt(id, "chart")} alt="" draggable={false} />
          <span className="chart-caption">
            <strong>{HABITATS[id].name}</strong>
            <span className="chart-note">{HABITATS[id].summary}{progress && ` · ${progress.habitats[id]} found`}</span>
          </span>
          <Icon name={id === habitat ? "crosshair" : "right"} size={18} />
        </button>)}
      </nav>
      <div className="chart-footer">
        <details className="survey-details"><summary>How habitats are surveyed</summary>
          <p>{theme.criteria} The daily expedition refreshes at midnight UTC.</p>
        </details>
        <a href={COINGECKO_ATTRIBUTION_URL} target="_blank" rel="noreferrer">Data provided by CoinGecko <Icon name="external" size={13} /></a>
      </div>
    </GameDialog>}
  </main>;
}
