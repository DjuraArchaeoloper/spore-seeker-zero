"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { imagePlane, photoMotion, puppetMotion, rigFor, stopAt, type Draw, type Size } from "./motion";
import { parallaxMotion } from "./parallax";
import type { Direction, Specimen } from "./studies";

export type Sample = { direction: Direction; engine: string; frame: number; cost: number; width: number; height: number };

export function Portrait({ direction, specimen, source, paused, onFrame }: {
  direction: Direction;
  specimen: Specimen;
  source: string;
  paused: boolean;
  onFrame: (sample: Sample) => void;
}) {
  const holder = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const puppet = useRef<HTMLDivElement>(null);
  const still = useRef<HTMLImageElement>(null);
  const callback = useRef(onFrame);
  const isPaused = useRef(paused);
  const redraw = useRef<(() => void) | undefined>(undefined);
  const [engine, setEngine] = useState("Loading");
  callback.current = onFrame;

  useEffect(() => {
    isPaused.current = paused;
    redraw.current?.();
  }, [paused]);

  useEffect(() => {
    const frame = holder.current;
    const surface = canvas.current;
    const fallback = still.current;
    if (!frame || !fallback) return;
    let alive = true;
    let glDispose: (() => void) | undefined;
    let rAF = 0;
    let prior = 0;
    let elapsed = stopAt;
    let visible = true;
    let needsPaint = true;
    let draw: Draw | undefined;
    let label = "Photo fallback";
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
    const size: Size = { width: 1, height: 1, density: Math.min(window.devicePixelRatio || 1, 1.5) };

    function loop(now: number) {
      rAF = 0;
      if (!alive || !draw || (!visible && !needsPaint)) return;
      const delta = prior ? now - prior : 0;
      prior = now;
      const play = visible && !isPaused.current && !reduce.matches;
      if (play) elapsed += Math.min(delta, 100) * .001;
      const begin = performance.now();
      draw(elapsed, size);
      needsPaint = false;
      const cost = performance.now() - begin;
      if (delta && play) callback.current({ direction, engine: label, frame: delta, cost, width: size.width, height: size.height });
      if (play) rAF = requestAnimationFrame(loop);
    }

    function start() {
      if (rAF) cancelAnimationFrame(rAF);
      prior = 0;
      rAF = requestAnimationFrame(loop);
    }

    function resize() {
      const rect = frame!.getBoundingClientRect();
      size.width = Math.max(1, rect.width);
      size.height = Math.max(1, rect.height);
      if (surface) {
        surface.width = Math.round(size.width * size.density);
        surface.height = Math.round(size.height * size.density);
      }
      const { side } = imagePlane(size);
      fallback!.style.width = `${side}px`;
      fallback!.style.height = `${side}px`;
      needsPaint = true;
      start();
    }

    function activate(engineName: string, drawFrame: Draw) {
      label = engineName;
      draw = drawFrame;
      needsPaint = true;
      setEngine(engineName);
      start();
    }

    function fallbackMode() {
      activate("Image · 2D fallback", (seconds) => {
        const wave = Math.sin(seconds * 1.7 + specimen.anatomy.seed % 22);
        fallback!.style.transform = `translate(-50%, -50%) translateY(${wave * 6}px) rotate(${wave * 3}deg) scale(${1 + wave * .022})`;
      });
    }

    function lost(event: Event) {
      event.preventDefault();
      fallbackMode();
    }

    if (direction === "guild" && puppet.current) {
      const layers = Array.from(puppet.current.querySelectorAll<HTMLElement>("[data-link]"));
      activate("DOM · linked rig", puppetMotion(puppet.current, layers, specimen));
    } else {
      const image = new Image();
      image.src = source;
      void image.decode().then(() => {
        if (!alive || !surface) return;
        if (direction === "paradox") {
          const program = parallaxMotion(surface, image, specimen);
          if (program) {
            glDispose = program.dispose;
            activate("WebGL · spectral mesh", program.draw);
          } else fallbackMode();
        } else {
          const context = surface.getContext("2d");
          if (context) activate("Canvas · fluid strips", photoMotion(context, image, specimen));
          else fallbackMode();
        }
      }).catch(() => { if (alive) fallbackMode(); });
    }

    const sizeObserver = new ResizeObserver(resize);
    sizeObserver.observe(frame);
    const viewport = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      if (visible || needsPaint) start();
      else if (rAF) { cancelAnimationFrame(rAF); rAF = 0; }
    });
    viewport.observe(frame);
    reduce.addEventListener("change", start);
    surface?.addEventListener("webglcontextlost", lost);
    redraw.current = start;
    resize();

    return () => {
      alive = false;
      if (rAF) cancelAnimationFrame(rAF);
      glDispose?.();
      sizeObserver.disconnect();
      viewport.disconnect();
      reduce.removeEventListener("change", start);
      surface?.removeEventListener("webglcontextlost", lost);
      redraw.current = undefined;
    };
  }, [direction, source, specimen]);

  const skeleton = direction === "guild" ? rigFor(specimen) : null;
  return <div className="portrait-lab" data-engine={engine} data-fallback={engine.startsWith("Image") || engine === "Loading"} ref={holder}
    role="img" aria-label={`${specimen.artName}, ${direction} creature study`}>
    <img className="lab-still" alt="" draggable={false} aria-hidden="true" src={source} ref={still} />
    {skeleton ? <div ref={puppet} className="lab-puppet" aria-hidden="true">
      {skeleton.map(({ mask, origin }, index) => <img key={index} data-link={index} src={source}
        style={{ clipPath: mask, transformOrigin: origin } as CSSProperties} alt="" draggable={false} />)}
    </div> : <canvas ref={canvas} aria-hidden="true" />}
  </div>;
}
