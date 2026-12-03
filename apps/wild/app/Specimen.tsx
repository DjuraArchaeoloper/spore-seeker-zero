"use client";

import { useEffect, useRef } from "react";
import type { HabitatObservation } from "@spore/shared/habitat";
import type { Anatomy, Encounter } from "./dive/anatomy";
import { sprite, swimmer } from "./dive/render";
import { useCreatureArtist } from "./dive/preview";

function AnimalPlate({ profile, animate, label, observation, className }: {
  profile: Anatomy;
  animate: boolean;
  label?: string;
  observation: HabitatObservation | null;
  className: string;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const preview = useCreatureArtist();
  const artist = preview?.isAuthoredFamily(profile.kind) ? preview : preview === undefined ? undefined : null;
  const activity = observation?.transactions24h ?? null;
  const movement = observation?.priceMovement24hPct ?? null;
  const volume = observation?.volume24hUsd ?? null;
  useEffect(() => {
    const element = ref.current;
    const ctx = element?.getContext("2d");
    if (!element || !ctx || artist === undefined) return;
    const image = artist ? null : sprite(profile);
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let frame = 0;
    let onscreen = true;
    let previous = -Infinity;
    function draw(now: number) {
      if (now - previous >= 33 || motion.matches || !animate) {
        const center = element!.width / 2;
        ctx!.clearRect(0, 0, center * 2, center * 2);
        const effort = activity == null ? .95 : .64 + Math.min(1.5, Math.log1p(activity) / 8);
        const flare = volume == null ? 0 : Math.min(.1, Math.log1p(volume) * .006);
        const turn = movement == null ? 0 : Math.tanh(movement / 50) * .17;
        ctx!.save();
        ctx!.translate(center, center);
        ctx!.rotate(turn);
        const seconds = animate && !motion.matches ? now * .001 : 0;
        const radius = center * ((animate ? .87 : .95) + flare);
        if (artist) {
          if (animate) artist.paint(ctx!, profile, [0, 0], radius, -1, seconds, 1, effort, "portrait");
          else ctx!.drawImage(artist.still(profile), -center, -center, center * 2, center * 2);
        } else if (image) {
          swimmer(ctx!, profile, image, [0, 0], radius, 1, seconds, 1, effort);
        }
        ctx!.restore();
        previous = now;
      }
      frame = animate && onscreen && !motion.matches ? requestAnimationFrame(draw) : 0;
    }
    function restart() {
      cancelAnimationFrame(frame);
      draw(performance.now());
    }
    const observer = animate ? new IntersectionObserver(([entry]) => {
      onscreen = entry.isIntersecting;
      if (onscreen && !frame) restart();
      else if (!onscreen) { cancelAnimationFrame(frame); frame = 0; }
    }) : null;
    observer?.observe(element);
    motion.addEventListener("change", restart);
    restart();
    return () => { cancelAnimationFrame(frame); observer?.disconnect(); motion.removeEventListener("change", restart); };
  }, [artist, profile, animate, activity, movement, volume]);

  return <canvas ref={ref} data-renderer={artist === undefined ? "pending" : artist?.AUTHORED_VERSION} className={className} width={animate ? 360 : 160} height={animate ? 360 : 160}
    role={label ? "img" : undefined} aria-label={label} aria-hidden={label ? undefined : true} />;
}

export function Portrait({ encounter, label, observation = null }: {
  encounter: Encounter; label: string; observation?: HabitatObservation | null;
}) {
  return <AnimalPlate className="living-creature" profile={encounter.model} label={label} observation={observation} animate />;
}

export function Thumbnail({ encounter }: { encounter: Encounter }) {
  return <AnimalPlate className="thumbnail" profile={encounter.model} observation={null} animate={false} />;
}
