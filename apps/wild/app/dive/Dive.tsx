"use client";

import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import type { Habitat, Signal } from "../../lib/ecosystem";
import { anatomy, sequence } from "./anatomy";
import { CAMERA_MAX, CAMERA_MIN, clamp, habitatPosition, HORIZON, trackCapture, waters } from "./current";
import { acquireCreature, AUTHORED_VERSION, paint, type CreatureArt } from "../../creatures/authored/artist";
import { Icon } from "../Icons";
import { Landscape } from "../Landscape";
import { createWaterLight } from "./lighting";

type Diver = {
  signal: Signal; model: ReturnType<typeof anatomy>; radius: number; x: number; y: number;
  heading: number; effort: number; index: number; art?: CreatureArt; release?: () => void;
};
type Gesture = { id: number; diver?: Diver; lastX: number; progress: number };
type Controls = { turn: (step: number) => void; closest: () => void };
const empty = new Set<string>();

type Spark = { x: number; y: number; time: number; hue: number; radius: number };

export function Dive({ habitat, signals, captured = empty, daily = empty, weekly = empty, unavailable = false, beginner = false, onCapture, onRoam }: {
  habitat: Habitat;
  signals: Signal[];
  captured?: ReadonlySet<string>;
  daily?: ReadonlySet<string>;
  weekly?: ReadonlySet<string>;
  unavailable?: boolean;
  beginner?: boolean;
  onCapture?: (mint: string) => Promise<boolean>;
  onRoam?: () => void;
}) {
  const stage = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const cameraLayer = useRef<HTMLDivElement>(null);
  const marker = useRef<HTMLDivElement>(null);
  const meter = useRef<HTMLDivElement>(null);
  const compass = useRef<HTMLSpanElement>(null);
  const pointerEvent = useRef<(event: PointerEvent<HTMLDivElement>, phase: "start" | "move" | "end" | "leave") => void>(undefined);
  const controls = useRef<Controls>(undefined);
  const current = useRef({ captured, daily, weekly, onCapture, onRoam });
  const [canvasUnavailable, setCanvasUnavailable] = useState(false);
  const [assist, setAssist] = useState(false);
  const beginnerMode = useRef(beginner);
  beginnerMode.current = beginner;
  current.current = { captured, daily, weekly, onCapture, onRoam };
  const watching = !onCapture;
  const hasLife = signals.some(({ mint }) => !captured.has(mint));

  useEffect(() => {
    const field = stage.current;
    const surface = canvas.current;
    const context = surface?.getContext("2d", { alpha: true });
    const backdrop = cameraLayer.current;
    const cue = marker.current;
    const progressRing = meter.current;
    const compassPointer = compass.current;
    if (!field || !surface || !backdrop || !cue || !progressRing || !compassPointer) return;
    if (!context) setCanvasUnavailable(true);
    const creatures: Diver[] = signals.map((signal, index) => ({
      signal, index, model: anatomy(signal.mint), radius: 0, x: 0, y: 0, heading: 1, effort: 1,
    }));
    let disposed = false;
    surface.dataset.creaturesLoaded = "0/" + creatures.length;
    surface.dataset.creaturesDrawn = "0/0";
    surface.dataset.renderQuality = "field";

    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
    const water = waters[habitat];
    const random = sequence(habitat.charCodeAt(0) * 12132);
    const particles = Array.from({ length: water.particles }, () => ({
      x: random(), y: random(), depth: .2 + random() * .8, seed: random() * 6,
    }));
    const sparks: Spark[] = [];
    const waterLight = context ? createWaterLight(habitat) : null;
    let width = 1;
    let height = 1;
    let camera = .5;
    let targetCamera = .5;
    let lastParallax = -1;
    let previous = 0;
    let time = 0;
    let animation = 0;
    let pending = false;
    let frameAvailable = true;
    let gesture: Gesture | undefined;
    let portrait: { diver: Diver; lease: ReturnType<typeof acquireCreature> } | undefined;
    let pointer: { x: number; y: number } | undefined;

    let lastReadiness = "";
    let loadedCount = 0;
    let lastWarm = -Infinity;
    let narrow = false;
    let economy = false;
    let rollingFrame = 16.7;
    let budgetSamples = 0;
    const resize = () => {
      const rect = field.getBoundingClientRect();
      width = Math.max(1, rect.width);
      height = Math.max(1, rect.height);
      narrow = width < 620;
      const density = Math.min(narrow ? (economy ? 1 : 1.35) : 1.55, window.devicePixelRatio || 1);
      surface.width = Math.round(width * density);
      surface.height = Math.round(height * density);
      context?.setTransform(density, 0, 0, density, 0, 0);
      lastParallax = -1;
    };
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(field);

    function position(creature: Diver) {
      return { x: ((creature.x - camera) * HORIZON + .5) * width, y: creature.y * height };
    }

    function visible() {
      return creatures.filter((creature) => !current.current.captured.has(creature.signal.mint));
    }

    function nearest(x: number, y: number, inReach: boolean) {
      let choice: Diver | undefined;
      let best = Number.POSITIVE_INFINITY;
      for (const creature of visible()) {
        const point = position(creature);
        const distance = Math.hypot(point.x - x, point.y - y);
        if (point.x < -20 || point.x > width + 20) continue;
        if (inReach && (!creature.art || distance > creature.radius * .72 + 18)) continue;
        if (distance < best) { best = distance; choice = creature; }
      }
      return choice;
    }

    function drawReticle(target?: Diver) {
      if (!target || pending) {
        cue!.hidden = true;
        return;
      }
      const point = position(target);
      const span = Math.max(55, target.radius * 1.62);
      cue!.hidden = false;
      cue!.style.transform = `translate3d(${point.x - span / 2}px,${point.y - span / 2}px,0)`;
      cue!.style.width = `${span}px`;
      cue!.style.height = `${span}px`;
      cue!.dataset.tracking = String(Boolean(gesture?.diver));
      cue!.dataset.elusive = String(target.signal.swaps !== null && target.signal.swaps < 100);
      progressRing!.style.setProperty("--bond", `${(gesture?.progress ?? 0) * 360}deg`);
    }

    function releasePortrait() {
      portrait?.lease.release();
      portrait = undefined;
    }

    function preparePortrait(target: Diver) {
      if (portrait?.diver === target) return;
      releasePortrait();
      const lease = acquireCreature(target.model, "portrait");
      portrait = { diver: target, lease };
      void lease.ready.catch(() => {
        if (portrait?.lease === lease) releasePortrait();
      });
    }

    function capture(target: Diver) {
      const record = current.current.onCapture;
      if (!record || pending || current.current.captured.has(target.signal.mint)) return;
      pending = true;
      preparePortrait(target);
      gesture = undefined;
      const { x, y } = position(target);
      if (!reduce.matches) sparks.push({ x, y, time, hue: target.signal.swaps !== null && target.signal.swaps < 100 ? 266 : target.model.hue, radius: target.radius });
      void record(target.signal.mint).finally(() => {
        pending = false;
        releasePortrait();
      });
    }

    function onPointer(event: PointerEvent<HTMLDivElement>, phase: "start" | "move" | "end" | "leave") {
      if (phase === "leave") {
        if (!gesture) pointer = undefined;
        return;
      }
      if (phase === "end") {
        if (gesture?.id === event.pointerId) {
          gesture = undefined;
          if (!pending) releasePortrait();
        }
        if (event.pointerType !== "mouse") pointer = undefined;
        return;
      }
      if (!event.isPrimary) return;
      const rect = field!.getBoundingClientRect();
      pointer = { x: event.clientX - rect.left, y: event.clientY - rect.top };
      if (phase === "start" && event.button === 0) {
        const diver = watching ? undefined : nearest(pointer.x, pointer.y, true);
        gesture = { id: event.pointerId, diver, lastX: pointer.x, progress: 0 };
        if (diver && !pending) preparePortrait(diver);
        event.currentTarget.setPointerCapture(event.pointerId);
        current.current.onRoam?.();
      } else if (gesture && gesture.id === event.pointerId && !gesture.diver) {
        targetCamera = clamp(targetCamera + (gesture.lastX - pointer.x) / (width * HORIZON), CAMERA_MIN, CAMERA_MAX);
        gesture.lastX = pointer.x;
      }
    }

    function turn(step: number) {
      targetCamera = clamp(targetCamera + step * .17, CAMERA_MIN, CAMERA_MAX);
      current.current.onRoam?.();
    }

    controls.current = {
      turn,
      closest: () => {
        if (watching) return;
        const creature = nearest(width * .55, height * .51, false) ?? visible().reduce<Diver | undefined>((best, candidate) =>
          !best || Math.abs(candidate.x - camera) < Math.abs(best.x - camera) ? candidate : best, undefined);
        if (!creature) return;
        targetCamera = clamp(creature.x, CAMERA_MIN, CAMERA_MAX);
        if (!context || reduce.matches) camera = targetCamera;
        current.current.onRoam?.();
        capture(creature);
      },
    };
    pointerEvent.current = onPointer;

    function frame(timestamp: number) {
      const frameMs = previous ? timestamp - previous : 0;
      const dt = clamp(frameMs / 1000, 0, .055);
      previous = timestamp;
      // Evaluate once the startup cutouts have given the animation loop meaningful work.
      // Keep the chosen tier for the dive to avoid repeated canvas resizes.
      if (narrow && !economy && loadedCount >= 6 && frameMs > 0 && frameMs < 80) {
        rollingFrame = rollingFrame * .86 + frameMs * .14;
        if (++budgetSamples >= 24 && rollingFrame > 21) {
          economy = true;
          surface!.dataset.renderQuality = "economy";
          resize();
        }
      }
      if (!reduce.matches) time += dt;
      const motionScale = reduce.matches ? 1 : 1 - Math.exp(-dt * 12);
      camera += (targetCamera - camera) * motionScale;
      if (Math.abs(camera - lastParallax) >= .001) {
        backdrop!.style.setProperty("--offset", `${(.5 - camera) * 100}%`);
        compassPointer!.style.left = `${(camera - CAMERA_MIN) / (CAMERA_MAX - CAMERA_MIN) * 100}%`;
        lastParallax = camera;
      }
      for (const creature of creatures) {
        Object.assign(creature, habitatPosition(habitat, creature.model, creature.signal, creature.index, time, reduce.matches));
        if (watching) creature.x = .5 + (creature.x - .5) * .54;
        const depth = creature.index === 0 ? 1.13 : .69 + (creature.index % 7) * .052;
        creature.radius = Math.min(131, Math.max(width < 620 ? 67 : 80, Math.min(width, height) * .185)) * creature.model.size * depth;
      }
      if (context && timestamp - lastWarm >= 100) {
        lastWarm = timestamp;
        const candidates = visible().filter((creature) => {
          if (creature.release) return false;
          const x = position(creature).x;
          const margin = width * .24 + creature.radius;
          return x >= -margin && x <= width + margin;
        });
        candidates.sort((a, b) => Math.abs(position(a).x - width / 2) - Math.abs(position(b).x - width / 2));
        for (const creature of candidates) {
          const lease = acquireCreature(creature.model, "field");
          creature.release = lease.release;
          void lease.ready.then((art) => {
            if (disposed) return;
            creature.art = art;
            surface!.dataset.creaturesLoaded = ++loadedCount + "/" + creatures.length;
          }).catch(() => {
            lease.release();
            if (!disposed) setCanvasUnavailable(true);
          });
        }
      }
      const followed = gesture?.diver;
      if (followed && pointer && gesture && !pending) {
        const point = position(followed);
        const reach = followed.radius * .83 + 23;
        gesture.progress = trackCapture(gesture.progress, Math.hypot(point.x - pointer.x, point.y - pointer.y), reach, dt);
        if (gesture.progress === 1) capture(followed);
      }
      const guided = beginnerMode.current && !pointer && !followed ? nearest(width * .55, height * .51, false) : undefined;
      const aim = followed ?? (!watching && pointer ? nearest(pointer.x, pointer.y, true) : undefined);
      drawReticle(aim);
      if (context) {
        context.clearRect(0, 0, width, height);
        const storm = habitat === "storm" ? Math.sin(time * .67) * 1.9 : 0;
        for (const p of particles) {
          const x = ((p.x - camera * p.depth * .3 + time * (.008 * p.depth + storm * .008) + 400) % 1) * width;
          const y = ((p.y - time * (habitat === "shoals" ? .009 : .004) * p.depth + 400) % 1) * height;
          context.beginPath();
          context.arc(x, y + Math.sin(time + p.seed) * 7, .6 + p.depth * 1.2, 0, Math.PI * 2);
          context.fillStyle = water.tint;
          context.globalAlpha = Math.max(.15, .48 + Math.sin(time * 2 + p.seed) * .24);
          context.fill();
        }
        context.globalAlpha = 1;
        const living = visible().sort((a, b) => a.radius - b.radius);
        let nearby = 0;
        let drawn = 0;
        for (const creature of living) {
          const point = position(creature);
          if (point.x < -creature.radius || point.x > width + creature.radius) continue;
          nearby++;
          if (!creature.art) continue;
          drawn++;
          const distance = pointer ? Math.hypot(point.x - pointer.x, point.y - pointer.y) : width;
          const lit = clamp(1 - distance / water.lens);
          const weeklyMark = current.current.weekly.has(creature.signal.mint);
          const anchored = creature.index === 0 || weeklyMark || current.current.daily.has(creature.signal.mint);
          const cover = habitat === "reef" ? Math.max(0, Math.sin(creature.x * 21.5 + time * .31)) * .24 : 0;
          const visibility = followed === creature || reduce.matches ? 1
            : Math.max(anchored || watching ? .84 : .18, water.visibility + (1 - water.visibility) * lit - cover * (1 - lit));
          const tier = narrow && economy ? "economy" : creature.radius < 53 ? "thumbnail" : "field";
          if (waterLight) {
            waterLight.draw(context, width, height, {
              art: creature.art, x: point.x, y: point.y, radius: creature.radius, heading: creature.heading,
              time, visibility, effort: creature.effort, tier, still: reduce.matches,
              focus: followed === creature ? 1 : lit * .65,
              distance: creature.index === 0 ? 0 : 1 - (creature.index % 7) / 6,
            });
          } else {
            paint(context, creature.art, [point.x, point.y], creature.radius, creature.heading, time,
              visibility, creature.effort, tier, reduce.matches);
          }
          if (weeklyMark || current.current.daily.has(creature.signal.mint)) {
            const y = Math.max(25, point.y - creature.radius * .68);
            context.fillStyle = weeklyMark ? "#fdf0c3" : "#d5f4a4";
            context.strokeStyle = context.fillStyle;
            context.lineWidth = 1;
            context.beginPath();
            context.moveTo(point.x, y - 6);
            context.lineTo(point.x + 4, y);
            context.lineTo(point.x, y + 6);
            context.lineTo(point.x - 4, y);
            context.closePath();
            context.fill();
            if (weeklyMark) {
              context.beginPath();
              context.arc(point.x, y, 9, 0, Math.PI * 2);
              context.stroke();
            }
          }
        }
        if (guided?.art && !pending) {
          const point = position(guided);
          context.save();
          context.strokeStyle = "#ffe6b2";
          context.lineWidth = 3;
          context.beginPath();
          context.arc(point.x, point.y, Math.max(44, guided.radius * .86), 0, Math.PI * 2);
          context.stroke();
          context.restore();
        }
        const readiness = drawn + "/" + nearby;
        if (lastReadiness !== readiness) {
          lastReadiness = readiness;
          surface!.dataset.creaturesDrawn = readiness;
        }
        // Keep local depth and contact shadows in economy mode and skip the full-canvas pass.
        if (!economy) waterLight?.wash(context, width, height);
        if (!reduce.matches) for (let i = sparks.length - 1; i >= 0; i--) {
          const spark = sparks[i];
          const elapsed = (time - spark.time) / .76;
          if (elapsed > 1) { sparks.splice(i, 1); continue; }
          const wave = 1 - (1 - elapsed) ** 2;
          const size = spark.radius * (.52 + wave * 1.66);
          context.strokeStyle = `hsl(${spark.hue}, 88%, 83%)`;
          context.lineWidth = 2 - elapsed;
          for (let ring = 0; ring < 3; ring++) {
            context.globalAlpha = (1 - elapsed) * (.7 - ring * .19);
            context.beginPath();
            context.ellipse(spark.x, spark.y, size * (1 - ring * .13), size * (1 - ring * .12), ring * .1, 0, Math.PI * 2);
            context.stroke();
          }
          for (let ray = 0; ray < 23; ray++) {
            const angle = ray * 2.39996;
            const spread = size * (.70 + (ray % 8) * .085);
            const point = 1 + (ray % 4) * .65;
            context.globalAlpha = (1 - elapsed) * (.49 + (ray % 3) * .2);
            context.fillStyle = `hsl(${spark.hue + (ray % 4) * 6}, 90%, 85%)`;
            context.fillRect(spark.x + Math.cos(angle) * spread, spark.y + Math.sin(angle) * spread, point, point);
          }
          context.globalAlpha = 1;
        }
      }
      animation = frameAvailable ? window.requestAnimationFrame(frame) : 0;
    }

    const intersection = new IntersectionObserver(([entry]) => {
      frameAvailable = entry.isIntersecting;
      if (!frameAvailable) {
        window.cancelAnimationFrame(animation);
        animation = 0;
      } else if (!animation) {
        previous = 0;
        animation = window.requestAnimationFrame(frame);
      }
    });
    intersection.observe(field);
    animation = window.requestAnimationFrame(frame);
    return () => {
      disposed = true;
      releasePortrait();
      for (const creature of creatures) creature.release?.();
      observer.disconnect();
      intersection.disconnect();
      window.cancelAnimationFrame(animation);
      pointerEvent.current = undefined;
      controls.current = undefined;
    };
  }, [habitat, signals, watching]);

  function keyboard(event: KeyboardEvent<HTMLDivElement>) {
    if (event.target !== event.currentTarget || event.repeat) return;
    if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
      event.preventDefault();
      controls.current?.turn(event.key === "ArrowLeft" ? -1 : 1);
    }
    if (!watching && (event.key === "Enter" || event.key === " ")) {
      event.preventDefault();
      controls.current?.closest();
    }
  }

  return <>
    <div ref={cameraLayer} className="dive-scene"><Landscape habitat={habitat} stage={(foreground) => <div className="dive-surface" ref={stage} tabIndex={0} role="region" aria-label={watching ? "Watch sanctuary residents" : "Explore the habitat"}
      aria-describedby="swim-controls" onKeyDown={keyboard}
      onPointerDown={(event) => pointerEvent.current?.(event, "start")}
      onPointerMove={(event) => pointerEvent.current?.(event, "move")}
      onPointerUp={(event) => pointerEvent.current?.(event, "end")}
      onPointerCancel={(event) => pointerEvent.current?.(event, "end")}
      onLostPointerCapture={(event) => pointerEvent.current?.(event, "end")}
      onPointerLeave={(event) => pointerEvent.current?.(event, "leave")}>
      <canvas ref={canvas} aria-hidden="true" data-renderer={AUTHORED_VERSION} />
      {foreground}
      <div ref={marker} className="dive-reticle" aria-hidden="true" hidden><div ref={meter} /><i /></div>
    </div>} /></div>
    <div className="dive-controls">
      <p id="swim-controls">
        {!watching && <Icon name="track" size={17} />}
        <strong>{watching ? "Drag to look around" : beginner ? "Hold a creature to catch it" : "Hold and follow"}</strong>
        {!watching && <span className="roam-hint">Drag to explore</span>}
        <span className="sr-only"> Use the left and right arrows to explore{watching ? "." : " or Enter to capture a nearby creature."}</span>
      </p>
      <div className="dive-instrument">
        <button className="steer" aria-label="Look left" onClick={() => controls.current?.turn(-1)}><Icon name="left" size={19} /></button>
        <div className="dive-compass" aria-hidden="true"><span ref={compass} /></div>
        <button className="steer" aria-label="Look right" onClick={() => controls.current?.turn(1)}><Icon name="right" size={19} /></button>
      </div>
      {!watching && !beginner && <button className="dive-help" aria-label="Capture assist" aria-expanded={assist || canvasUnavailable} onClick={() => setAssist(!assist)}><Icon name="crosshair" size={16} /> <span>Assist</span></button>}
      {!watching && beginner && <button className="dive-help beginner-catch" disabled={!hasLife || unavailable} onClick={() => controls.current?.closest()}><Icon name="crosshair" size={16} /> <span>Catch a creature</span></button>}
      {!watching && (assist || canvasUnavailable) && <div className="assist-buttons">
        <button className="primary" disabled={!hasLife || unavailable} onClick={() => controls.current?.closest()}>Capture nearest creature</button>
      </div>}
    </div>
  </>;
}
