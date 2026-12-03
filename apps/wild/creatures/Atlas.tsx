"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { anatomy, type Anatomy } from "../app/dive/anatomy";
import { sprite, swimmer } from "../app/dive/render";
import { Icon } from "../app/Icons";
import { habitatArt } from "../app/world";
import { atlasSubjects } from "./atlas-data";
import { blueprint, MENAGERIE_VERSION, paint, still } from "./menagerie";

const subjects = atlasSubjects.map((record) => ({ ...record, anatomy: anatomy(record.mint) }));
const groups = [...new Set(subjects.map((subject) => subject.anatomy.kind))];
const biome = { ray: "reef", bell: "deep", chain: "reef", shell: "reef", angler: "deep", bloom: "shoals", walker: "shoals", kite: "storm" } as const;

function Plate({ profile, live = false, original = false, paused = false }: {
  profile: Anatomy; live?: boolean; original?: boolean; paused?: boolean
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const extent = canvas.width;
    if (!live) {
      ctx.clearRect(0, 0, extent, extent);
      ctx.drawImage(still(profile), 0, 0, extent, extent);
      return;
    }
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
    const old = original ? sprite(profile) : null;
    let frame = 0;
    let run = true;
    let elapsed = 0;
    let previous = 0;
    function draw(now: number) {
      const delta = previous ? Math.min(55, now - previous) : 0;
      previous = now;
      const moves = !paused && !reduce.matches;
      if (moves) elapsed += delta * .001;
      ctx!.clearRect(0, 0, extent, extent);
      const center = extent / 2;
      if (old) swimmer(ctx!, profile, old, [center, center], center * .88, 1, elapsed, 1);
      else paint(ctx!, profile, [center, center], center * .90, 1, elapsed, 1, 1, "portrait", !moves);
      if (run && moves) frame = requestAnimationFrame(draw);
    }
    const observer = new IntersectionObserver(([entry]) => {
      run = entry.isIntersecting;
      cancelAnimationFrame(frame);
      previous = 0;
      if (run) draw(performance.now());
    });
    function updateMotion() {
      cancelAnimationFrame(frame);
      draw(performance.now());
    }
    observer.observe(canvas);
    reduce.addEventListener("change", updateMotion);
    draw(performance.now());
    return () => { observer.disconnect(); cancelAnimationFrame(frame); reduce.removeEventListener("change", updateMotion); };
  }, [profile, live, original, paused]);

  return <canvas ref={ref} width={live ? 540 : 160} height={live ? 540 : 160} aria-hidden="true" />;
}

export function Atlas() {
  const [selected, setSelected] = useState(0);
  const [filter, setFilter] = useState<Anatomy["kind"] | "all">("all");
  const [compare, setCompare] = useState(false);
  const [paused, setPaused] = useState(false);
  const pick = subjects[selected];
  const plan = blueprint(pick.anatomy);
  const visible = filter === "all" ? subjects : subjects.filter(({ anatomy }) => anatomy.kind === filter);
  const figure = useRef<HTMLElement>(null);

  function choose(index: number) {
    setSelected(index);
    figure.current?.scrollIntoView({ block: "nearest" });
  }

  return <main className="creature-atlas">
    <div className="atlas-top">
      <Link href="/visual-lab" className="atlas-mark"><Icon name="brand" size={20} /> SPØR <i /> WILD</Link>
      <span>Creature system · Development preview</span>
    </div>
    <header className="atlas-title">
      <div><p className="atlas-eyebrow">Menagerie</p><h1>Creature <em>Atlas</em></h1></div>
      <div className="atlas-links"><Link href="/?creatures=menagerie">Explore with Menagerie <Icon name="right" size={16} /></Link>
        <Link href="/?creatures=legacy">Explore with original art</Link></div>
    </header>
    <section aria-labelledby="atlas-featured" className="atlas-feature" ref={figure}>
      <div className="atlas-stage" data-compare={compare} style={{ "--atlas-terrain": `url(${habitatArt(biome[pick.anatomy.kind])})` } as CSSProperties}>
        {compare && <div className="atlas-window"><span>Original</span><Plate profile={pick.anatomy} live original paused={paused} /></div>}
        <div className="atlas-window"><span>Menagerie</span><Plate profile={pick.anatomy} live paused={paused} /></div>
      </div>
      <div className="atlas-caption">
        <div><p className="atlas-eyebrow">{pick.anatomy.shape} · {plan.variant} form</p><h2 id="atlas-featured">{("reference" in pick && pick.reference) || pick.name}</h2>
          <p>{pick.name} · {pick.symbol}</p><code title={pick.mint}>{pick.anatomy.genome}</code>
        </div>
        <div className="atlas-options">
          <button type="button" aria-pressed={compare} onClick={() => setCompare(!compare)}>Compare original</button>
          <button type="button" aria-pressed={paused} onClick={() => setPaused(!paused)}>{paused ? "Resume motion" : "Pause motion"}</button>
        </div>
      </div>
    </section>
    <section aria-labelledby="plates-heading" className="atlas-plates">
      <div className="atlas-table-title"><h2 id="plates-heading">{visible.length} specimens</h2><span>{MENAGERIE_VERSION}</span></div>
      <nav aria-label="Anatomical family">
        <button type="button" aria-pressed={filter === "all"} onClick={() => setFilter("all")}>All</button>
        {groups.map((group) => <button type="button" key={group} aria-pressed={filter === group}
          onClick={() => setFilter(group)}>{subjects.find(({ anatomy }) => anatomy.kind === group)?.anatomy.shape}</button>)}
      </nav>
      <div className="atlas-grid">
        {visible.map((subject) => {
          const index = subjects.indexOf(subject);
          return <button key={subject.mint} type="button" aria-pressed={index === selected} onClick={() => choose(index)}>
            <Plate profile={subject.anatomy} />
            <span>{("reference" in subject && subject.reference) || subject.name}</span>
            <small>{subject.symbol} · {subject.mint.slice(0, 4)}…{subject.mint.slice(-4)}</small>
          </button>;
        })}
      </div>
    </section>
  </main>;
}
