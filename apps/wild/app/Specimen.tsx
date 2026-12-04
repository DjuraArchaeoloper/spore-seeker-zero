"use client";

import { useEffect, useRef } from "react";
import type { HabitatObservation } from "@spore/shared/habitat";
import type { Anatomy, Encounter } from "./dive/anatomy";
import { acquireCreature, AUTHORED_VERSION, paint, type CreatureArt } from "../creatures/authored/artist";

function AnimalPlate({ profile, animate, label, observation, className, onReady }: {
  profile: Anatomy;
  animate: boolean;
  label?: string;
  observation: HabitatObservation | null;
  className: string;
  onReady?: () => void;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const refresh = useRef<() => void>(undefined);
  const reading = useRef(observation);
  const readyCallback = useRef(onReady);
  reading.current = observation;
  readyCallback.current = onReady;
  useEffect(() => {
    const element = ref.current;
    const ctx = element?.getContext("2d");
    if (!element || !ctx) return;
    const tier = animate ? "portrait" : "thumbnail";
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let frame = 0;
    let previous = -Infinity;
    let ready: CreatureArt | undefined;
    let lease: ReturnType<typeof acquireCreature> | undefined;
    let finished = false;

    function draw(now: number) {
      if (!element || !ctx || !ready) return;
      if (now - previous >= 33 || motion.matches || !animate) {
        const center = element.width / 2;
        const activity = reading.current?.transactions24h;
        const movement = reading.current?.priceMovement24hPct;
        const volume = reading.current?.volume24hUsd;
        const effort = activity == null ? .95 : .64 + Math.min(1.5, Math.log1p(activity) / 8);
        const flare = volume == null ? 0 : Math.min(.1, Math.log1p(volume) * .006);
        const turn = movement == null ? 0 : Math.tanh(movement / 50) * .17;
        ctx.clearRect(0, 0, element.width, element.height);
        ctx.save();
        ctx.translate(center, center);
        ctx.rotate(turn);
        const seconds = animate && !motion.matches ? now * .001 : 0;
        const radius = center * ((animate ? .87 : .82) + flare);
        paint(ctx, ready, [0, 0], radius, ready.family === "shell" ? 1 : -1, seconds, 1, effort, tier);
        ctx.restore();
        previous = now;
        if (element.dataset.art !== "ready") {
          element.dataset.art = "ready";
          readyCallback.current?.();
        }
      }
      frame = animate && !motion.matches ? requestAnimationFrame(draw) : 0;
    }

    function restart() {
      cancelAnimationFrame(frame);
      previous = -Infinity;
      draw(performance.now());
    }

    function stop() {
      cancelAnimationFrame(frame);
      frame = 0;
      ready = undefined;
      lease?.release();
      lease = undefined;
    }

    refresh.current = restart;
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) {
        stop();
        return;
      }
      if (lease || finished) return;
      const current = acquireCreature(profile, tier);
      lease = current;
      void current.ready.then((art) => {
        if (lease !== current) return;
        ready = art;
        restart();
        if (!animate) {
          finished = true;
          stop();
          observer.disconnect();
        }
      }).catch(() => {
        if (lease === current) stop();
      });
    }, { rootMargin: "144px" });
    observer.observe(element);
    motion.addEventListener("change", restart);
    return () => { refresh.current = undefined; stop(); observer.disconnect(); motion.removeEventListener("change", restart); };
  }, [profile, animate]);
  useEffect(() => refresh.current?.(), [observation?.transactions24h, observation?.priceMovement24hPct, observation?.volume24hUsd]);

  return <canvas ref={ref} data-renderer={AUTHORED_VERSION} className={className} width={animate ? 360 : 160} height={animate ? 360 : 160}
    role={label ? "img" : undefined} aria-label={label} aria-hidden={label ? undefined : true} />;
}

export function Portrait({ encounter, label, observation = null, onReady }: {
  encounter: Encounter; label: string; observation?: HabitatObservation | null; onReady?: () => void;
}) {
  return <AnimalPlate key={encounter.model.genome} className="living-creature" profile={encounter.model} label={label}
    observation={observation} onReady={onReady} animate />;
}

export function Thumbnail({ encounter }: { encounter: Encounter }) {
  return <AnimalPlate key={encounter.model.genome} className="thumbnail" profile={encounter.model} observation={null} animate={false} />;
}
