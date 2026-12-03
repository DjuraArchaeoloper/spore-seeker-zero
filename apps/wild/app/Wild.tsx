"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { HABITATS, HABITAT_IDS, rarity, type Finding, type Habitat, type Survey } from "../lib/ecosystem";
import { expedition, invitationFromLocation } from "./client";
import { Icon } from "./Icons";
import { describe, Portrait } from "./Specimen";
import { habitatArt, places, sound } from "./world";

const TRAILS = 4;
const SOUND_KEY = "spor.wild.sound";

export function Wild({ initialHabitat, inviter }: { initialHabitat: Habitat; inviter?: string }) {
  const [habitat, setHabitat] = useState(initialHabitat);
  const [attempt, setAttempt] = useState(0);
  const [survey, setSurvey] = useState<Survey | null>(null);
  const [offline, setOffline] = useState(false);
  const [selected, setSelected] = useState(0);
  const [approached, setApproached] = useState(false);
  const [findings, setFindings] = useState<Record<string, Finding>>({});
  const [working, setWorking] = useState<"scan" | "collect" | null>(null);
  const [celebration, setCelebration] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [audible, setAudible] = useState(false);
  const invite = useRef<string | undefined>(undefined);
  const mainAction = useRef<HTMLButtonElement>(null);

  const signals = survey?.signals ?? [];
  const signal = signals[selected];
  const theme = HABITATS[habitat];
  const place = places[habitat];
  const mint = signal?.mint;
  const encounter = useMemo(() => mint ? describe(mint) : null, [mint]);
  const finding = mint ? findings[mint] : undefined;
  const firstContact = finding?.discovery.first === true;
  const phase = working === "scan" ? "attuning" : finding?.collected ? "recorded"
    : finding ? "reveal" : approached ? "approach" : "roam";

  useEffect(() => {
    invite.current = invitationFromLocation();
    try { setAudible(localStorage.getItem(SOUND_KEY) === "on"); } catch { /* sound remains optional */ }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    async function read() {
      try {
        const response = await fetch(`/api/field?habitat=${habitat}`, { signal: controller.signal });
        if (!response.ok) throw new Error("Survey unavailable");
        const result = await response.json() as Survey;
        if (!controller.signal.aborted && result.habitat === habitat) setSurvey(result);
      } catch {
        if (!controller.signal.aborted) setOffline(true);
      }
    }
    void read();
    return () => controller.abort();
  }, [habitat, attempt]);

  function select(index: number) {
    setSelected(index);
    setApproached(false);
    setCelebration(null);
    setError("");
  }

  function reset() {
    select(0);
    setSurvey(null);
    setOffline(false);
  }

  function visit(next: Habitat) {
    if (working) return;
    if (next !== habitat) {
      reset();
      setHabitat(next);
      const url = new URL(window.location.href);
      url.searchParams.set("habitat", next);
      window.history.replaceState(null, "", url);
    }
    if (window.scrollY > 100) window.scrollTo({ top: 0, behavior: "instant" });
  }

  function retry() {
    reset();
    setAttempt((current) => current + 1);
  }

  function approach(index = selected) {
    if (!signals[index] || working) return;
    select(index);
    setApproached(true);
    if (audible) sound("approach");
    // Keep keyboard users on the next action when a trail was the entry point.
    mainAction.current?.focus({ preventScroll: true });
  }

  async function run(action: "scan" | "collect") {
    if (working || !mint) return;
    setWorking(action);
    setError("");
    if (audible && action === "scan") sound("attune");
    try {
      const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      const delay = action === "scan" && !reducedMotion
        ? new Promise((resolve) => window.setTimeout(resolve, habitat === "deep" ? 1120 : 860))
        : Promise.resolve();
      const [result] = await Promise.all([
        expedition<Finding>(action === "scan"
          ? { action: "discover", mint, habitat, invite: invite.current }
          : { action: "collect", mint }),
        delay,
      ]);
      setFindings((entries) => ({ ...entries, [mint]: result }));
      if (action === "scan") {
        const first = result.discovery.first && result.newDiscovery;
        if (first) setCelebration(mint);
        if (audible) sound(first ? "first" : "found");
      } else if (audible) sound("collected");
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "You lost the trail. Try again.");
    } finally {
      setWorking(null);
    }
  }

  function toggleSound() {
    const next = !audible;
    setAudible(next);
    try { localStorage.setItem(SOUND_KEY, next ? "on" : "off"); } catch { /* preference is session-only */ }
    if (next) sound("approach");
  }

  const group = Math.floor(selected / TRAILS);
  const start = group * TRAILS;
  const next = signals.findIndex((candidate, index) => index > selected && !findings[candidate.mint]?.collected);
  const remaining = next >= 0 ? next : signals.findIndex((candidate) => !findings[candidate.mint]?.collected);
  const empty = offline || (Boolean(survey) && signals.length === 0);
  const kicker = finding ? firstContact ? "First discovery" : "Species found"
    : phase === "attuning" || approached ? "Close encounter" : "The Wilds";
  const folio = finding ? `/species/${finding.detail.species.mint}` : "";

  return <main className="world" style={{ "--place-accent": place.light, "--pan": `${(selected % TRAILS - 1) * 1.6}%` } as CSSProperties} data-place={habitat} data-phase={phase}>
    <section className="world-hero" aria-label={theme.name}>
      <picture className="terrain" key={habitat}>
        <source media="(max-width: 650px)" srcSet={habitatArt(habitat, "mobile")} />
        <img src={habitatArt(habitat)} alt="" fetchPriority="high" draggable={false} />
      </picture>
      <div className="terrain-shade" aria-hidden="true" />
      <div className="wind" aria-hidden="true" />
      <div className="world-inner wrap">
        <div className="world-copy" aria-live="polite">
          <p className="overline world-kicker"><i />{kicker}</p>
          {finding ? <h1 dir="auto" className="found-name">{finding.detail.species.name}</h1>
            : <h1>{place.title[0]} <em>{place.title[1]}</em></h1>}
          {finding ? <>
            <p className="fauna-label"><span>{encounter?.shape}</span><span>{rarity(finding.detail.observation?.transactions24h ?? null)}</span></p>
            <p className="world-story">{encounter?.note}</p>
          </> : <p className="world-story">{empty ? "This habitat is quiet for now. Try listening again or visit another shore."
            : approached ? place.encounter : place.story}</p>}
          {inviter && !finding && !approached && <Link className="companion" href={`/explorers/${inviter}`}>
            <Icon name="brand" size={15} /> Following @{inviter}’s spore
          </Link>}
        </div>
        <div className="encounter-viewport" data-tone={place.tone}>
          <div className="specimen-aura" aria-hidden="true"><i /><i /><i /></div>
          {encounter && <div className="wild-creature" key={mint} data-family={encounter.family}>
            <Portrait encounter={encounter} label={finding?.detail.species.name ?? "Unidentified creature"}
              observation={finding?.detail.observation ?? null} />
          </div>}
          <div className="encounter-motes" aria-hidden="true">
            {Array.from({ length: 13 }, (_, index) => <i key={index} style={{ "--i": index } as CSSProperties} />)}
          </div>
          {phase === "roam" && signal && <div className="drifting-traces" role="group" aria-label="Traces in the habitat">
            {signals.slice(start, start + TRAILS).map((candidate, index) => <button key={candidate.mint}
              aria-label={`Follow the ${["near", "left", "far", "right"][index]} trace`}
              data-active={start + index === selected}
              onClick={() => approach(start + index)}
              style={{ "--trace": index } as CSSProperties}><Icon name="brand" size={19} /></button>)}
          </div>}
          {working === "scan" && <div className="attunement" data-kind={theme.mode} aria-hidden="true"><i /><i /><i /></div>}
          {celebration === mint && mint && <div className="first-burst" aria-hidden="true">
            <i />{Array.from({ length: 18 }, (_, index) => <b key={index} style={{ "--ray": index } as CSSProperties} />)}
          </div>}
          {firstContact ? <span className="first-seal"><Icon name="brand" size={18} /> First finder</span>
            : signal && <span className="creature-caption">{finding ? encounter?.temperament : "Wild trace"}</span>}
        </div>
        <div className="world-actions">
          <button ref={mainAction} className="primary call-to-wild" aria-disabled={(!signal && !empty) || Boolean(working)} onClick={() => {
            if (working || (!signal && !empty)) return;
            if (empty) retry();
            else if (finding?.collected) {
              if (remaining >= 0) select(remaining);
              else retry();
            } else if (finding) void run("collect");
            else if (approached) void run("scan");
            else approach();
          }}>
            <Icon name={finding?.collected ? "right" : finding ? "plus" : empty ? "refresh" : theme.glyph} size={20} />
            {empty ? "Listen again" : working === "scan" ? place.motion : working === "collect" ? "Recording…"
              : finding?.collected ? (remaining >= 0 ? "Follow the next trail" : "Refresh the trails")
              : finding ? "Record in journal" : approached ? place.attune : signal ? "Approach creature" : "Listening…"}
          </button>
          {finding && <Link className="underlink" href={folio}>Open field plate <Icon name="right" size={13} /></Link>}
          {finding?.collected && <p className="recorded" role="status"><Icon name="check" size={16} /> In your journal</p>}
          {error && <p className="world-error" role="alert">{error} <button type="button" onClick={retry}>Check the trails</button></p>}
        </div>
        <div className="trail-controls">
          <span className="overline">Nearby trails</span>
          <button className="trail-arrow" aria-label="Previous trails" disabled={group === 0 || Boolean(working)} onClick={() => select(start - TRAILS)}><Icon name="left" size={15} /></button>
          <div className="trail-dots">
            {signals.slice(start, start + TRAILS).map((item, index) => <button key={item.mint}
              aria-pressed={start + index === selected} disabled={Boolean(working)}
              aria-label={findings[item.mint]?.detail.species.name ?? `Approach trail ${start + index + 1}`}
              onClick={() => approach(start + index)}
            ><Icon name={findings[item.mint]?.collected ? "check" : "brand"} size={17} /></button>)}
          </div>
          <button className="trail-arrow" aria-label="More trails" disabled={start + TRAILS >= signals.length || Boolean(working)} onClick={() => select(start + TRAILS)}><Icon name="right" size={15} /></button>
        </div>
      </div>
      <div className="world-hud wrap">
        <a href="#chart" className="chart-jump"><Icon name="collection" size={17} /> World chart</a>
        <span className="survey-state"><i />{survey?.status === "cached" ? "Last known trails" : offline ? "Trails unavailable" : survey ? "Live ecosystem" : "Listening"}</span>
        <button className="sound-toggle" onClick={toggleSound} aria-pressed={audible}><Icon name="wave" size={17} /> Sound {audible ? "on" : "off"}</button>
      </div>
    </section>

    <section className="world-chart wrap" id="chart" aria-labelledby="chart-title">
      <div className="chart-heading"><div><p className="overline">Across the wilds</p><h2 id="chart-title">World chart</h2></div>
        <details className="survey-details"><summary>About this habitat</summary><p>{theme.criteria}</p></details>
      </div>
      <nav className="chart-grid" aria-label="Habitats">
        {HABITAT_IDS.map((id) => <button key={id} aria-pressed={id === habitat} disabled={Boolean(working)} onClick={() => visit(id)}
          style={{ "--chart-ink": places[id].light } as CSSProperties}>
          <img src={habitatArt(id, "chart")} alt="" loading="lazy" draggable={false} />
          <span className="chart-caption"><span><span className="chart-note">{places[id].trail}</span><strong>{HABITATS[id].name}</strong></span>
            <Icon name={id === habitat ? "crosshair" : "right"} size={18} />
          </span>
        </button>)}
      </nav>
    </section>
  </main>;
}
