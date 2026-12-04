"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { anatomy, type Anatomy } from "../app/dive/anatomy";
import { Icon } from "../app/Icons";
import { habitatArt } from "../app/world";
import { art } from "../lab/art";
import { authoredSubjects } from "./authored/subjects";
import { assembly, familyInfo } from "./authored/plan";
import { acquireCreature, AUTHORED_VERSION, paint, type CreatureArt } from "./authored/artist";
import { paint as paintGeometry } from "./menagerie";

const subjects = authoredSubjects.map((record) => ({ ...record, anatomy: anatomy(record.mint) }));
const groups = [...new Set(subjects.map((subject) => subject.anatomy.kind))];

function Plate({ profile, live = false, prior = false, paused = false }: {
  profile: Anatomy; live?: boolean; prior?: boolean; paused?: boolean;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const extent = canvas.width;
    const tier = live ? "portrait" : "thumbnail";
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const lease = prior ? undefined : acquireCreature(profile, tier);
    let ready: CreatureArt | undefined;
    let disposed = false;
    let frame = 0;
    let run = true;
    let elapsed = 0;
    let previous = 0;
    function draw(now: number) {
      if (disposed || (!prior && !ready)) return;
      const delta = previous ? Math.min(55, now - previous) : 0;
      previous = now;
      const moves = live && !paused && !motion.matches;
      if (moves) elapsed += delta * .001;
      ctx!.clearRect(0, 0, extent, extent);
      const center = extent / 2;
      if (prior) paintGeometry(ctx!, profile, [center, center], center * .90, 1, elapsed, 1, 1, "portrait", !moves);
      else if (ready) paint(ctx!, ready, [center, center], center * (live ? .97 : .86),
        ready.family === "shell" ? 1 : -1, elapsed, 1, 1, tier, !moves);
      canvas!.dataset.art = "ready";
      if (run && moves) frame = requestAnimationFrame(draw);
    }
    const observer = live ? new IntersectionObserver(([entry]) => {
      run = entry.isIntersecting;
      cancelAnimationFrame(frame);
      previous = 0;
      if (run) draw(performance.now());
    }) : null;
    function updateMotion() {
      cancelAnimationFrame(frame);
      draw(performance.now());
    }
    observer?.observe(canvas);
    if (live) motion.addEventListener("change", updateMotion);
    if (lease) {
      void lease.ready.then((art) => {
        if (disposed) return;
        ready = art;
        draw(performance.now());
        if (!live) lease.release();
      }).catch(() => { if (!disposed) canvas.dataset.art = "failed"; });
    } else draw(performance.now());
    return () => {
      disposed = true;
      lease?.release();
      observer?.disconnect();
      cancelAnimationFrame(frame);
      motion.removeEventListener("change", updateMotion);
    };
  }, [profile, live, prior, paused]);
  return <canvas ref={ref} width={live ? 540 : 160} height={live ? 540 : 160} aria-hidden="true" />;
}

export function Atlas() {
  const [selected, setSelected] = useState(0);
  const [filter, setFilter] = useState<Anatomy["kind"] | "all">("all");
  const [compare, setCompare] = useState(true);
  const [paused, setPaused] = useState(false);
  const pick = subjects[selected];
  const plan = assembly(pick.anatomy);
  const benchmark = familyInfo[plan.family];
  const visible = filter === "all" ? subjects : subjects.filter(({ anatomy }) => anatomy.kind === filter);
  const figure = useRef<HTMLElement>(null);

  function choose(index: number) {
    setSelected(index);
    figure.current?.scrollIntoView({ block: "nearest" });
  }

  return <main className="creature-atlas">
    <div className="atlas-top">
      <Link href="/visual-lab" className="atlas-mark"><Icon name="brand" size={20} /> SPØR <i /> WILD</Link>
      <span>Creature system · Atlas</span>
    </div>
    <header className="atlas-title">
      <div><p className="atlas-eyebrow">Menagerie</p><h1>Creature <em>Atlas</em></h1></div>
      <div className="atlas-links"><Link href="/">Explore the Wilds <Icon name="right" size={16} /></Link></div>
    </header>
    <section aria-labelledby="atlas-featured" className="atlas-feature" ref={figure}>
      <div className="atlas-stage" data-compare={compare} style={{ "--atlas-terrain": `url(${habitatArt(benchmark.habitat)})` } as CSSProperties}>
        {compare && <>
          <div className="atlas-window"><span>Approved · {benchmark.title}</span>
            <img src={art.guild[benchmark.reference].src} alt={benchmark.title + " approved Menagerie concept"} />
          </div>
          <div className="atlas-window"><span>Prior generated atlas</span>
            <Plate key={pick.mint} profile={pick.anatomy} live prior paused={paused} />
          </div>
        </>}
        <div className="atlas-window"><span>Authored assembly</span>
          <Plate key={pick.mint} profile={pick.anatomy} live paused={paused} />
        </div>
      </div>
      <div className="atlas-caption">
        <div><p className="atlas-eyebrow">{pick.anatomy.shape}</p><h2 id="atlas-featured">{("reference" in pick && pick.reference) || pick.name}</h2>
          <p>{pick.name} · {pick.symbol}</p><code title={pick.mint}>{pick.anatomy.genome}</code>
        </div>
        <div className="atlas-options">
          <button type="button" aria-pressed={compare} onClick={() => setCompare(!compare)}>Compare concept and prior art</button>
          <button type="button" aria-pressed={paused} onClick={() => setPaused(!paused)}>{paused ? "Resume motion" : "Pause motion"}</button>
        </div>
      </div>
    </section>
    <section aria-labelledby="plates-heading" className="atlas-plates">
      <div className="atlas-table-title"><h2 id="plates-heading">{visible.length} specimens</h2><span>{AUTHORED_VERSION}</span></div>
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
