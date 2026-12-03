"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { Icon } from "../app/Icons";
import { habitatArt } from "../app/world";
import { HABITATS, HABITAT_IDS, isHabitat, type Habitat } from "../lib/ecosystem";
import { art } from "./art";
import { Portrait, type Sample } from "./Portrait";
import { directionIds, directions, specimens, type Direction, type Specimen } from "./studies";

type View = "habitat" | "collection";
type DirectionFilter = Direction | "compare";
type Reading = Sample & { fps: number; p95: number; draw: number; samples: number };
const motes = Array.from({ length: 11 }, (_, index) => index);

function Stage({ direction, specimen, habitat, paused, onFrame }: {
  direction: Direction;
  specimen: Specimen;
  habitat: Habitat;
  paused: boolean;
  onFrame: (sample: Sample) => void;
}) {
  return <div className="study-stage" data-mode={paused ? "paused" : "playing"} style={{
    "--terrain": `url(${habitatArt(habitat)})`,
  } as CSSProperties}>
    <div className="study-terrain" aria-hidden="true" />
    <div className="study-light" aria-hidden="true" />
    <div className="study-motes" aria-hidden="true">{motes.map((index) => <i key={index} style={{ "--i": index } as CSSProperties} />)}</div>
    <div className="study-habitat"><i /> {HABITATS[habitat].name}</div>
    <Portrait key={`${direction}:${specimen.id}`} direction={direction} specimen={specimen}
      source={art[direction][specimen.id].src} paused={paused} onFrame={onFrame} />
  </div>;
}

function Cabinet({ direction, index, choose }: { direction: Direction; index: number; choose: (index: number) => void }) {
  return <div className="study-cabinet">
    <p className="lab-note">{directions[direction].nickname}</p>
    <div className="study-collection" aria-label={directions[direction].name + " collection"}>
      {specimens.map((specimen, position) => <button key={specimen.id} type="button" aria-pressed={position === index}
        onClick={() => choose(position)} aria-label={direction + " " + specimen.artName}>
        <img src={art[direction][specimen.id].src} alt="" draggable={false} />
        <span>{specimen.artName}</span>
      </button>)}
    </div>
  </div>;
}

function DirectionPanel({ direction, index, choose, habitat, paused, focus, view, onFrame }: {
  direction: Direction;
  index: number;
  choose: (index: number) => void;
  habitat: Habitat;
  paused: boolean;
  focus: boolean;
  view: View;
  onFrame: (sample: Sample) => void;
}) {
  const specimen = specimens[index];
  const treatment = directions[direction];
  const stage = <Stage direction={direction} specimen={specimen} habitat={habitat} paused={paused} onFrame={onFrame} />;
  return <article className="study-panel" data-direction={direction} aria-label={treatment.name} style={{
    "--study-ink": treatment.accent,
  } as CSSProperties}>
    <div className="study-heading">
      <h2>{treatment.name}</h2>
      <span className="lab-note">{treatment.lens}</span>
    </div>
    {view === "habitat" ? stage : focus
      ? <div className="cabinet-spread"><Cabinet direction={direction} index={index} choose={choose} />
          <div className="cabinet-display">{stage}</div>
        </div>
      : <Cabinet direction={direction} index={index} choose={choose} />}
    <div className="study-description">
      <div><p>{treatment.detail}</p><span className="lab-note">{treatment.medium}</span></div>
      {focus && <p className="study-field-note">{specimen.fieldNote}</p>}
    </div>
  </article>;
}

function percentile(numbers: number[], fraction: number) {
  const sorted = numbers.slice().sort((a, b) => a - b);
  return sorted[Math.floor((sorted.length - 1) * fraction)];
}

export function VisualLab() {
  const [index, setIndex] = useState(0);
  const [filter, setFilter] = useState<DirectionFilter>("compare");
  const [view, setView] = useState<View>("habitat");
  const [habitat, setHabitat] = useState<Habitat>("reef");
  const [paused, setPaused] = useState(false);
  const [advance, setAdvance] = useState(false);
  const [testing, setTesting] = useState(false);
  const [results, setResults] = useState<Reading[] | null>(null);
  const active = useRef<Map<Direction, Sample[]> | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const gallery = useRef<HTMLDivElement>(null);
  const specimen = specimens[index];
  const shown = useMemo(() => filter === "compare" ? directionIds : [filter], [filter]);
  const tint = filter === "compare" ? "guild" : filter;
  const canSample = (view === "habitat" || filter !== "compare") && !paused;

  useEffect(() => {
    if (!advance) return;
    const clock = window.setInterval(() => setIndex((value) => (value + 1) % specimens.length), 2050);
    return () => window.clearInterval(clock);
  }, [advance]);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  function cancelMeasure() {
    window.clearTimeout(timer.current);
    active.current = null;
    setTesting(false);
    setResults(null);
  }

  function choose(position: number) {
    cancelMeasure();
    setAdvance(false);
    setIndex(position);
  }

  function onFrame(sample: Sample) {
    const capture = active.current;
    if (!capture) return;
    const bucket = capture.get(sample.direction) ?? [];
    bucket.push(sample);
    capture.set(sample.direction, bucket);
  }

  function measure() {
    if (!canSample || testing) return;
    setAdvance(false);
    active.current = new Map();
    setResults(null);
    setTesting(true);
    gallery.current?.scrollIntoView({ block: "start" });
    timer.current = window.setTimeout(() => {
      const recorded = active.current;
      active.current = null;
      setTesting(false);
      if (!recorded) return;
      setResults(shown.flatMap((key) => {
        const samples = recorded.get(key);
        if (!samples || samples.length < 5) return [];
        const { length } = samples;
        return [{ ...samples[length - 1],
          fps: length * 1000 / samples.reduce((total, sample) => total + sample.frame, 0),
          p95: percentile(samples.map((sample) => sample.frame), .95),
          draw: percentile(samples.map((sample) => sample.cost), .95),
          samples: length,
        }];
      }));
    }, 4000);
  }

  return <main className="visual-lab">
    <div className="lab-top">
      <Link href="/" className="lab-wordmark" aria-label="Return to SPØR WILD"><Icon name="brand" size={22} /> SPØR <i /> WILD</Link>
      <span className="lab-note">Development laboratory</span>
    </div>
    <header className="lab-header">
      <div>
        <p className="lab-kicker">Creature studies</p>
        <h1>Extraordinary <em>Life</em></h1>
      </div>
      <p>Eight species, three visual treatments.<br />{" "}The same genome runs through each study.</p>
    </header>

    <div className="lab-controls">
      <nav aria-label="Art direction" className="study-switch">
        <button type="button" aria-pressed={filter === "compare"} onClick={() => { cancelMeasure(); setFilter("compare"); }}>Compare</button>
        {directionIds.map((id) => <button type="button" key={id} aria-pressed={id === filter}
          style={{ "--study-ink": directions[id].accent } as CSSProperties}
          onClick={() => { cancelMeasure(); setFilter(id); }}>{directions[id].name}</button>)}
      </nav>
      <div className="lab-view-controls">
        <nav aria-label="Preview context" className="study-switch">
          <button type="button" aria-pressed={view === "habitat"} onClick={() => { cancelMeasure(); setView("habitat"); }}>Habitat</button>
          <button type="button" aria-pressed={view === "collection"} onClick={() => { cancelMeasure(); setView("collection"); }}>Collection</button>
        </nav>
        {(view === "habitat" || filter !== "compare") && <select aria-label="Habitat" value={habitat}
          onChange={(event) => { cancelMeasure(); if (isHabitat(event.target.value)) setHabitat(event.target.value); }}>
          {HABITAT_IDS.map((id) => <option key={id} value={id}>{HABITATS[id].name}</option>)}
        </select>}
      </div>
    </div>

    <section className="subject-bar" aria-label="Selected specimen">
      <div className="subject-name"><b>{specimen.artName}</b><span>{specimen.token} · {specimen.anatomy.shape}</span></div>
      <span className="subject-genome"><span>Genome</span> <code>{specimen.anatomy.genome}</code></span>
      <div className="subject-motion">
        <button type="button" aria-pressed={advance} onClick={() => { cancelMeasure(); setAdvance(!advance); }}>
          {advance ? "Stop sequence" : "Play all eight"}
        </button>
        <button type="button" aria-pressed={paused} onClick={() => { cancelMeasure(); setPaused(!paused); }}>
          {paused ? "Resume motion" : "Pause motion"}
        </button>
      </div>
    </section>

    <div ref={gallery} className="study-gallery" data-focus={filter !== "compare"} data-context={view}>
      {shown.map((direction) => <DirectionPanel key={direction} direction={direction} index={index} choose={choose}
        habitat={habitat} paused={paused} focus={filter !== "compare"} view={view} onFrame={onFrame} />)}
    </div>

    <nav className="specimen-ribbon" aria-label="Compare the same specimen">
      {specimens.map((item, position) => <button key={item.id} type="button" aria-pressed={position === index} onClick={() => choose(position)}>
        <img src={art[tint][item.id].src} alt="" draggable={false} />
        <span><b>{item.artName}</b><small>{item.symbol}</small></span>
      </button>)}
    </nav>

    <section className="lab-instrument" aria-labelledby="lab-performance">
      <div><h2 id="lab-performance">Rendering sample</h2><p>Four seconds on this device. Keep the moving studies in view.</p></div>
      <button type="button" disabled={!canSample || testing} onClick={measure}>{testing ? "Measuring…" : "Measure rendering"}</button>
      {results && <div className="lab-results" role="status">
        {!results.length && <p>No moving studies were visible during this sample.</p>}
        {results.map((row) => <div key={row.direction}>
          <b>{directions[row.direction].name}</b><span>{row.engine}</span>
          <span>{row.fps.toFixed(1)} fps · {row.p95.toFixed(1)} ms p95 frame</span>
          <span>{row.draw.toFixed(2)} ms p95 draw submission · {Math.round(row.width)} × {Math.round(row.height)} CSS px</span>
        </div>)}
      </div>}
      {testing && <p className="lab-note">Rendering sample in progress</p>}
    </section>
  </main>;
}
