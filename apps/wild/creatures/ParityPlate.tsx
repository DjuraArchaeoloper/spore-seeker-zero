"use client";

import { useEffect, useRef } from "react";
import { anatomy } from "@spore/shared/wild/anatomy";
import { acquireCreature, paint } from "./authored/artist";

/**
 * Development-only parity plate. Draws one species exactly as the Seeker parity screen does
 * (apps/wild-mobile/src/app/parity.tsx): field-tier cutouts, still pose (time 0), heading 1, radius 0.4 of the plate,
 * on white, at `px` device pixels for a `size`-unit plate.
 */
export function ParityPlate({ mint, size, px }: { mint: string; size: number; px: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    // The plate must be the only thing in the capture: drop the Next.js dev badge (this page is development-only).
    document.querySelectorAll("nextjs-portal").forEach((node) => node.remove());
    const lease = acquireCreature(anatomy(mint), "field");
    let disposed = false;
    lease.ready.then((rig) => {
      if (disposed) return;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.fillStyle = "#FFFFFF";
      ctx.fillRect(0, 0, px, px);
      ctx.scale(px / size, px / size);
      paint(ctx, rig, [size / 2, size / 2], size * 0.4, 1, 0, 1, 1, "field", true);
      canvas.dataset.art = "ready";
    }).catch(() => { canvas.dataset.art = "failed"; });
    return () => { disposed = true; lease.release(); };
  }, [mint, size, px]);
  return <canvas ref={ref} width={px} height={px} style={{ position: "fixed", left: 0, top: 0, width: px, height: px, zIndex: 2147483647 }} />;
}
