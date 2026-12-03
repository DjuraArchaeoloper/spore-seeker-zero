"use client";

import { useEffect, useMemo, useRef, useState, type MouseEvent } from "react";
import { COINGECKO_ATTRIBUTION_URL } from "@spore/shared/habitat";
import { COLLECTION_KEY, readCollection, type Collected, type Field } from "../lib/species";
import { Icon } from "./Icons";
import { arrangeField, describe, Portrait, Thumbnail, type Encounter } from "./Specimen";

const GROUP_SIZE = 3;
const digits = (value: number) => String(value).padStart(2, "0");
const compact = new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 });
const dollars = new Intl.NumberFormat("en-US", {
  style: "currency", currency: "USD", notation: "compact", maximumFractionDigits: 1,
});
const localDate = (iso: string) => new Date(iso).toLocaleDateString(undefined, {
  month: "short", day: "numeric", year: "numeric",
});
const localTime = (iso: string) => new Date(iso).toLocaleString(undefined, {
  month: "short", day: "numeric", hour: "numeric", minute: "2-digit",
});

type Phase = "encounter" | "scanning" | "revealed";

export function Wild() {
  const [view, setView] = useState<"field" | "collection">("field");
  const [field, setField] = useState<Field | null>(null);
  const [failure, setFailure] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [selected, setSelected] = useState(0);
  const [phase, setPhase] = useState<Phase>("encounter");
  const [collection, setCollection] = useState<Collected[]>([]);
  const [storageIssue, setStorageIssue] = useState(false);
  const [inspected, setInspected] = useState<Collected | null>(null);
  const [aged, setAged] = useState(false);
  const stageRef = useRef<HTMLElement>(null);
  const encounters = useMemo(() => arrangeField(field?.species ?? []), [field]);

  useEffect(() => {
    const controller = new AbortController();
    async function listen() {
      try {
        const response = await fetch("/api/field", { signal: controller.signal });
        if (!response.ok) throw new Error("Field unavailable");
        const reading = await response.json() as Field;
        if (controller.signal.aborted) return;
        let recorded: Collected[] = [];
        try {
          recorded = readCollection(window.localStorage.getItem(COLLECTION_KEY));
        } catch {
          // The storage effect reports an unavailable field log.
        }
        const known = new Set(recorded.map(({ species }) => species.mint));
        const next = arrangeField(reading.species).findIndex(({ species }) => !known.has(species.mint));
        setSelected(Math.max(0, next));
        setField(reading);
      } catch {
        if (!controller.signal.aborted) setFailure(true);
      }
    }
    void listen();
    return () => controller.abort();
  }, [attempt]);

  useEffect(() => {
    function restore() {
      try {
        setCollection(readCollection(window.localStorage.getItem(COLLECTION_KEY)));
      } catch {
        setStorageIssue(true);
      }
    }
    function sync(event: StorageEvent) {
      if (event.key === COLLECTION_KEY || event.key === null) restore();
    }
    restore();
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, []);

  useEffect(() => {
    if (phase !== "scanning") return;
    const quiet = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const timer = window.setTimeout(() => setPhase("revealed"), quiet ? 80 : 850);
    return () => window.clearTimeout(timer);
  }, [phase]);

  useEffect(() => {
    if (!field) return;
    const delay = Math.max(0, Date.parse(field.observedAt) + 120_000 - Date.now());
    const timer = window.setTimeout(() => setAged(true), delay);
    return () => window.clearTimeout(timer);
  }, [field]);

  const active = encounters[selected];
  const group = Math.floor(selected / GROUP_SIZE);
  const start = group * GROUP_SIZE;
  const groups = Math.ceil(encounters.length / GROUP_SIZE);
  const collected = new Set(collection.map(({ species }) => species.mint));
  const saved = active && collected.has(active.species.mint);
  const hasUncollected = encounters.some(({ species }) => !collected.has(species.mint));
  const revealed = phase === "revealed";
  const scanning = phase === "scanning";

  function select(index: number) {
    if (index === selected) return;
    setSelected(index);
    setPhase("encounter");
  }

  function changeView(next: "field" | "collection") {
    setView(next);
    if (scanning) setPhase("encounter");
    window.scrollTo({ top: 0, behavior: "instant" });
  }

  function retry() {
    setFailure(false);
    setField(null);
    setAged(false);
    setSelected(0);
    setPhase("encounter");
    setAttempt((current) => current + 1);
  }

  function collect() {
    if (!active || saved) return;
    const entry = { species: active.species, discoveredAt: new Date().toISOString() };
    const next = [entry, ...collection];
    try {
      const stored = readCollection(window.localStorage.getItem(COLLECTION_KEY));
      const merged = new Map(stored.map((item) => [item.species.mint, item]));
      for (const item of next) if (!merged.has(item.species.mint)) merged.set(item.species.mint, item);
      const items = [...merged.values()].sort((a, b) => b.discoveredAt.localeCompare(a.discoveredAt));
      window.localStorage.setItem(COLLECTION_KEY, JSON.stringify(items));
      setCollection(items);
      setStorageIssue(false);
    } catch {
      setCollection(next);
      setStorageIssue(true);
    }
  }

  function nextSignal() {
    for (let offset = 1; offset < encounters.length; offset++) {
      const index = (selected + offset) % encounters.length;
      if (!collected.has(encounters[index].species.mint)) {
        select(index);
        return;
      }
    }
    retry();
  }

  const status = failure ? "SIGNAL LOST" : !field ? "LISTENING"
    : field.status === "cached" ? "CACHED FEED" : aged ? "FIELD SNAPSHOT" : "LIVE SOLANA FEED";
  const signals = encounters.slice(start, start + GROUP_SIZE);

  return (
    <>
      <header className="topbar">
        <div className="site-width masthead">
          <button className="brand" aria-label="SPØR WILD home" onClick={() => changeView("field")}>
            <span className="brand-mark"><Icon name="brand" size={25} /></span>
            <span>SPØR</span><span className="brand-divider" /><span className="brand-wild">WILD</span>
          </button>
          <nav aria-label="Main navigation">
            <button aria-current={view === "field" ? "page" : undefined} onClick={() => changeView("field")}>
              <Icon name="radar" size={17} /> Explore
            </button>
            <button aria-current={view === "collection" ? "page" : undefined} onClick={() => changeView("collection")}>
              <Icon name="collection" size={17} /> Collection <span className="count">{digits(collection.length)}</span>
            </button>
          </nav>
        </div>
      </header>

      {view === "field" ? (
        <main className="site-width field-main" id="main">
          <section className="field-stage" ref={stageRef} data-phase={phase}>
            <div className="stage-landscape" aria-hidden="true" />
            <div className="stage-top micro">
              <span className="location"><Icon name="crosshair" size={15} /> The Violet Veil</span>
              <span className="feed" data-state={status}><i /> {status}</span>
            </div>

            <div className="stage-heading">
              {revealed && active ? (
                <div className="reveal-copy">
                  <p className="eyebrow"><Icon name={saved ? "check" : "crosshair"} size={17} />{saved ? "In your collection" : "Species identified"}</p>
                  <h1 className="species-name" dir="auto">{active.species.name}</h1>
                  <p className="species-symbol" dir="auto">${active.species.symbol} <span>·</span> {active.shape}</p>
                  <p className="lede">{active.note}</p>
                  <Readings encounter={active} />
                </div>
              ) : (
                <>
                  <p className="eyebrow"><span /> Field expedition</p>
                  <h1>First<br />Contact<span className="title-point">.</span></h1>
                  <p className="lede">{failure ? "The field has gone quiet. Your collection is still here."
                    : field && !hasUncollected ? "You’ve recorded every nearby signal."
                    : "Something is alive in the veil. Follow a signal and find out what’s there."}</p>
                </>
              )}
            </div>

            <div className="portrait-stage" data-ready={Boolean(active)} data-family={active?.family}>
              <span className="orbit-decoration orbit-outer" aria-hidden="true" />
              <span className="orbit-decoration orbit-inner" aria-hidden="true" />
              <span className="orbit-decoration orbit-dotted" aria-hidden="true" />
              <span className="orbit-axis" aria-hidden="true"><i /><i /><i /><i /></span>
              {active ? (
                <div className="specimen-image" key={active.species.mint}>
                  <Portrait encounter={active} revealed={revealed} />
                </div>
              ) : <div className="quiet-orbit" aria-hidden="true"><Icon name="wave" size={35} /></div>}
              {scanning ? <span className="scan-plane" aria-hidden="true" /> : null}
              <span className="portrait-tag micro">
                <i />{active ? (revealed ? active.shape : `Signal ${digits(selected + 1)} / Unidentified`) : "Awaiting signal"}
              </span>
            </div>

            <div className="stage-actions">
              {failure ? (
                <button className="primary" onClick={retry}><Icon name="refresh" /> Retry scan</button>
              ) : revealed ? (
                <button className="primary" onClick={saved ? nextSignal : collect}>
                  <Icon name={saved ? "radar" : "plus"} /> {saved ? (hasUncollected ? "Find another" : "Refresh signals") : "Add to collection"}
                </button>
              ) : (
                <button className="primary" aria-disabled={!active || scanning} onClick={() => {
                  if (active && !scanning) setPhase("scanning");
                }}>
                  <Icon name="crosshair" /> {scanning ? "Reading signal…" : active ? (saved ? "Review specimen" : "Scan signal") : "Listening…"}
                </button>
              )}
              {revealed && saved && <button className="text-button" onClick={() => changeView("collection")}>View collection</button>}
              {storageIssue && saved && <p className="storage-message" role="status">Saved for this visit. Browser storage is unavailable.</p>}
              <span className="sr-only" role="status">{scanning ? "Reading signal" : revealed && active ? `${active.species.name} identified${saved ? " and collected" : ""}.` : failure ? "CoinGecko field unavailable" : ""}</span>
            </div>

            <div className="stage-bottom micro" aria-hidden="true">
              <span className="stage-progress"><i /><i /><i /><i /><i /></span>
              <span>{encounters.length ? `${digits(encounters.length)} life signatures in range` : "Solana survey"}</span>
            </div>
          </section>

          {signals.length > 0 && (
            <section className="signals" aria-labelledby="signals-title">
              <div className="section-top">
                <h2 id="signals-title"><Icon name="wave" size={19} /> Nearby signals</h2>
                <div className="signal-controls">
                  <span className="micro">{digits(group + 1)} <span>/</span> {digits(groups)}</span>
                  <button className="icon-button" aria-label="Previous signals" disabled={group === 0}
                    onClick={() => select((group - 1) * GROUP_SIZE)}><Icon name="left" size={17} /></button>
                  <button className="icon-button" aria-label="More signals" disabled={group + 1 >= groups}
                    onClick={() => select((group + 1) * GROUP_SIZE)}><Icon name="right" size={17} /></button>
                </div>
              </div>
              <div className="signal-grid">
                {signals.map((encounter, index) => {
                  const known = collected.has(encounter.species.mint);
                  return <button className="signal" key={encounter.species.mint} aria-pressed={start + index === selected}
                    onClick={() => {
                      select(start + index);
                      if (window.innerWidth <= 700) stageRef.current?.scrollIntoView({ block: "start", behavior: "instant" });
                    }}>
                    <div className="signal-art"><Thumbnail encounter={encounter} /></div>
                    <span className="signal-text">
                      <span className="micro">{known ? "Collected" : "Life signature"}</span>
                      <strong dir="auto">{known ? encounter.species.name : `Signal ${digits(start + index + 1)}`}</strong>
                      <span className="signal-shape">{encounter.shape}</span>
                    </span>
                    <span className="signal-indicator"><Icon name={known ? "check" : "crosshair"} size={17} /></span>
                  </button>;
                })}
              </div>
            </section>
          )}
        </main>
      ) : (
        <main className="site-width collection-main" id="main">
          <div className="collection-heading">
            <p className="eyebrow"><Icon name="collection" size={17} /> Personal field log</p>
            <h1>Your collection<span className="title-point">.</span></h1>
            <p className="lede">{collection.length > 0 ? `${collection.length} species recorded on this device.` : "Scan a signal in the field to meet your first species."}</p>
            {storageIssue && <p className="storage-message">Browser storage is unavailable. New finds last for this visit.</p>}
          </div>
          {collection.length ? (
            <div className="collection-grid">
              {collection.map((item) => <button className="collection-card" key={item.species.mint} onClick={() => setInspected(item)}>
                <div className="catalogue-art"><Thumbnail encounter={describe(item.species)} sizes="(max-width: 700px) 44vw, 270px" /></div>
                <span className="catalogue-meta">
                  <span className="micro">{localDate(item.discoveredAt)}</span>
                  <strong dir="auto">{item.species.name}</strong>
                  <span dir="auto">${item.species.symbol}</span>
                </span>
                <Icon name="crosshair" size={19} />
              </button>)}
            </div>
          ) : (
            <div className="empty-collection">
              <div className="empty-emblem"><Icon name="collection" size={44} /></div>
              <h2>Field log empty</h2>
              <button className="primary" onClick={() => changeView("field")}><Icon name="radar" /> Explore the field</button>
            </div>
          )}
          <p className="collection-note">Collecting a species does not give you ownership of its token.</p>
        </main>
      )}

      <footer className="site-width footer micro">
        <span>SPØR WILD <span className="footer-divider">/</span> First Contact</span>
        <a href={COINGECKO_ATTRIBUTION_URL} target="_blank" rel="noreferrer">Data by CoinGecko <Icon name="external" size={13} /></a>
      </footer>
      {inspected && <SpecimenDialog item={inspected} onClose={() => setInspected(null)} />}
    </>
  );
}

function Readings({ encounter }: { encounter: Encounter }) {
  const { species } = encounter;
  return (
    <div className="readings">
      <dl>
        <div><dt>Pool liquidity</dt><dd>{dollars.format(species.liquidityUsd)}</dd></div>
        <div><dt>24h pool swaps</dt><dd>{species.swaps24h === null ? "—" : compact.format(species.swaps24h)}</dd></div>
      </dl>
      <div className="reading-provenance">
        <a href={`https://solscan.io/token/${species.mint}`} target="_blank" rel="noreferrer" title={species.mint}>
          Mint {species.mint.slice(0, 4)}…{species.mint.slice(-4)} <Icon name="external" size={13} />
        </a>
        <a href={`https://www.geckoterminal.com/solana/pools/${species.pool}`} target="_blank" rel="noreferrer">
          <time dateTime={species.observedAt}>{localTime(species.observedAt)}</time> <Icon name="external" size={13} />
        </a>
      </div>
    </div>
  );
}

function SpecimenDialog({ item, onClose }: { item: Collected; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const encounter = useMemo(() => describe(item.species), [item.species]);
  useEffect(() => { ref.current?.showModal(); }, []);

  function dismissBackdrop(event: MouseEvent<HTMLDialogElement>) {
    if (event.target === event.currentTarget) ref.current?.close();
  }

  return (
    <dialog ref={ref} className="specimen-dialog" aria-labelledby="specimen-title" onClose={onClose} onClick={dismissBackdrop}>
      <div className="specimen-dialog-inner">
        <button className="icon-button dialog-close" aria-label="Close specimen" onClick={() => ref.current?.close()} autoFocus>
          <Icon name="close" />
        </button>
        <div className="dialog-art"><Portrait encounter={encounter} revealed /></div>
        <div className="dialog-copy">
          <p className="eyebrow"><Icon name="check" size={17} /> Recorded {localDate(item.discoveredAt)}</p>
          <h2 id="specimen-title" dir="auto">{item.species.name}</h2>
          <p className="species-symbol" dir="auto">${item.species.symbol} <span>·</span> {encounter.shape}</p>
          <p className="lede">{encounter.note}</p>
          <Readings encounter={encounter} />
        </div>
      </div>
    </dialog>
  );
}
