"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { HABITATS, HABITAT_IDS, rarity, type Finding, type Habitat, type Signal, type Survey } from "../lib/ecosystem";
import { expedition, invitationFromLocation } from "./client";
import { Icon } from "./Icons";
import { describe, Portrait, Thumbnail } from "./Specimen";

const PAGE_SIZE = 5;
function time(days: number) {
  if (days < 1 / 24) return `${Math.max(1, Math.floor(days * 1440))} min`;
  if (days < 1) return `${Math.floor(days * 24)} hr`;
  const whole = Math.floor(days);
  return `${whole} ${whole === 1 ? "day" : "days"}`;
}
const compact = new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 });

function signalDetail(habitat: Habitat, signal: Signal) {
  switch (habitat) {
    case "shoals": return `Opened ${time(signal.ageDays)} ago`;
    case "reef": return `${time(signal.ageDays)} in the current`;
    case "storm": return `${compact.format(Math.abs(signal.movement ?? 0))}% movement`;
    case "deep": return signal.swaps === null ? "Swaps unavailable" : `${signal.swaps} ${signal.swaps === 1 ? "swap" : "swaps"} in 24h`;
  }
}

export function Wild() {
  const [habitat, setHabitat] = useState<Habitat>("shoals");
  const [attempt, setAttempt] = useState(0);
  const [survey, setSurvey] = useState<Survey | null>(null);
  const [offline, setOffline] = useState(false);
  const [selected, setSelected] = useState(0);
  const [findings, setFindings] = useState<Record<string, Finding>>({});
  const [working, setWorking] = useState<"scan" | "collect" | null>(null);
  const [error, setError] = useState("");
  const [invited, setInvited] = useState(false);
  const inviteRef = useRef<string | undefined>(undefined);
  const theme = HABITATS[habitat];
  const signal = survey?.signals[selected];
  const finding = signal && findings[signal.mint];
  const encounter = useMemo(() => signal ? describe(signal.mint) : null, [signal]);

  useEffect(() => {
    inviteRef.current = invitationFromLocation();
    setInvited(Boolean(inviteRef.current));
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    async function read() {
      try {
        const response = await fetch(`/api/field?habitat=${habitat}`, { signal: controller.signal });
        const result = await response.json() as Survey;
        if (!response.ok || result.habitat !== habitat) throw new Error("Survey unavailable");
        if (!controller.signal.aborted) setSurvey(result);
      } catch {
        if (!controller.signal.aborted) setOffline(true);
      }
    }
    void read();
    return () => controller.abort();
  }, [habitat, attempt]);

  function switchHabitat(next: Habitat) {
    if (next === habitat) return;
    setSurvey(null);
    setOffline(false);
    setSelected(0);
    setError("");
    setHabitat(next);
  }

  function retry() {
    setSurvey(null);
    setOffline(false);
    setSelected(0);
    setError("");
    setAttempt((count) => count + 1);
  }

  function select(index: number) {
    setSelected(index);
    setError("");
  }

  async function run(action: "scan" | "collect") {
    if (working || !signal) return;
    setWorking(action);
    setError("");
    try {
      const pause = action === "scan" && !window.matchMedia("(prefers-reduced-motion: reduce)").matches
        ? new Promise((resolve) => window.setTimeout(resolve, habitat === "deep" ? 950 : 650))
        : Promise.resolve();
      const [result] = await Promise.all([
        expedition<Finding>(action === "scan"
          ? { action: "discover", mint: signal.mint, habitat, invite: inviteRef.current }
          : { action: "collect", mint: signal.mint }),
        pause,
      ]);
      setFindings((entries) => ({ ...entries, [signal.mint]: result }));
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "The signal could not be recorded.");
    } finally {
      setWorking(null);
    }
  }

  const signals = survey?.signals ?? [];
  const group = Math.floor(selected / PAGE_SIZE);
  const start = group * PAGE_SIZE;
  const next = signals.findIndex((candidate, index) => index > selected && !findings[candidate.mint]?.collected);
  const remaining = next >= 0 ? next : signals.findIndex((candidate) => !findings[candidate.mint]?.collected);
  const scanning = working === "scan";

  return <main className="wrap atlas" style={{ "--habitat": theme.color } as CSSProperties} data-habitat={habitat}>
    <div className="atlas-heading">
      <div><p className="kicker mono">THE LIVING ECOSYSTEM</p><h1>Field atlas<span>.</span></h1></div>
      <p>{invited ? "A spore brought you here. Your first find can start a new branch of its trail." : "Pick a habitat. Follow a signal. Meet what lives there."}</p>
    </div>

    <nav className="habitat-nav" aria-label="Habitats">
      {HABITAT_IDS.map((id) => <button key={id} aria-pressed={id === habitat} disabled={Boolean(working)} onClick={() => switchHabitat(id)}
        style={{ "--tile-color": HABITATS[id].color } as CSSProperties}>
        <Icon name={HABITATS[id].glyph} size={21} /><span><strong>{HABITATS[id].name}</strong><small>{HABITATS[id].summary}</small></span>
      </button>)}
    </nav>

    <section className="expedition" aria-label={theme.name}>
      <div className="field-art" data-mode={theme.mode} data-scan={scanning || undefined} data-known={Boolean(finding)}>
        <div className="field-art-head mono">
          <span><Icon name={theme.glyph} size={15} /> {theme.name}</span>
          <span className="feed"><i />{offline ? "Survey unavailable" : survey?.status === "cached" ? "Saved survey" : survey ? "Live survey" : "Listening"}</span>
        </div>
        <div className="field-orbit"><i /><i /><i /></div>
        {encounter ? <div className="field-portrait" data-family={encounter.family} key={signal?.mint}>
          <Portrait encounter={encounter} label={finding?.detail.species.name ?? "Unidentified alien organism"}
            observation={finding?.detail.observation ?? null} />
        </div> : <div className="field-quiet"><Icon name={theme.glyph} size={34} /></div>}
        {scanning && <span className="scanner" aria-hidden="true" />}
        <div className="field-art-foot mono">
          <span>{finding ? encounter?.shape : signal ? "Unidentified organism" : "No specimen in view"}</span>
          {survey?.observedAt && <time dateTime={survey.observedAt}>{new Date(survey.observedAt).toISOString().slice(11, 16)} UTC</time>}
        </div>
      </div>
      <div className="field-reading">
        <div className="field-reading-main" aria-live="polite">
          {finding ? <>
            <p className="kicker mono">{finding.discovery.first ? "First discovery in WILD" : "Verified discovery"}</p>
            <h2 dir="auto">{finding.detail.species.name}</h2>
            <p className="token-symbol" dir="auto">${finding.detail.species.symbol} · {rarity(finding.detail.observation?.transactions24h ?? null)}</p>
            <p className="note">{encounter?.note}</p>
          </> : <>
            <p className="kicker mono">{signal ? signalDetail(habitat, signal) : "Habitat survey"}</p>
            <h2>{offline ? "The current went quiet." : theme.name}</h2>
            <p className="note">{offline ? "CoinGecko is unavailable here. Your verified field log is still accessible." : theme.instruction}</p>
          </>}
        </div>
        {finding ? <div className="actions">
          <button className="primary" disabled={Boolean(working)} onClick={() => {
            if (!finding.collected) void run("collect");
            else if (remaining >= 0) select(remaining);
            else retry();
          }}>
            <Icon name={finding.collected ? "radar" : "plus"} size={19} />
            {working === "collect" ? "Recording…" : !finding.collected ? "Collect species" : remaining >= 0 ? "Find another" : "Refresh survey"}
          </button>
          <Link className="quiet-link" href={`/species/${finding.detail.species.mint}`}>Species page <Icon name="external" size={15} /></Link>
        </div> : <div className="actions">
          {offline || (survey && signals.length === 0) ? <button className="primary" onClick={retry}><Icon name="refresh" size={18} /> Retry survey</button>
            : <button className="primary" disabled={!signal || Boolean(working)} onClick={() => void run("scan")}>
              <Icon name={theme.glyph} size={19} /> {scanning ? `${theme.scan}…` : signal ? theme.action : "Listening…"}
            </button>}
        </div>}
        {finding?.collected && <p className="collected-msg" role="status"><Icon name="check" size={15} /> Saved to your field log</p>}
        {error && <p className="error" role="alert">{error}</p>}
        {survey && signals.length === 0 && <p className="note">No eligible signals in the last survey.</p>}
        <div className="signal-list">
          <div className="signal-head">
            <h3>Nearby signals</h3>
            <button aria-label="Refresh habitat survey" disabled={Boolean(working) || (!survey && !offline)} onClick={retry}><Icon name="refresh" size={15} /></button>
            <button aria-label="Previous signals" disabled={group === 0 || Boolean(working)} onClick={() => select(start - PAGE_SIZE)}><Icon name="left" size={16} /></button>
            <button aria-label="More signals" disabled={start + PAGE_SIZE >= signals.length || Boolean(working)} onClick={() => select(start + PAGE_SIZE)}><Icon name="right" size={16} /></button>
          </div>
          <div className="signal-options">
            {signals.slice(start, start + PAGE_SIZE).map((candidate, index) => <button key={candidate.mint}
              aria-pressed={start + index === selected} disabled={Boolean(working)} onClick={() => select(start + index)}>
              <span className="signal-thumb"><Thumbnail encounter={describe(candidate.mint)} sizes="64px" /></span>
              <span><strong dir="auto">{findings[candidate.mint]?.detail.species.name ?? `Signal ${String(start + index + 1).padStart(2, "0")}`}</strong>
                <small>{signalDetail(habitat, candidate)}</small></span>
              {findings[candidate.mint]?.collected && <Icon name="check" size={13} />}
            </button>)}
          </div>
        </div>
        <details className="criteria"><summary>How this habitat is surveyed</summary><p>{theme.criteria}</p></details>
      </div>
    </section>
  </main>;
}
