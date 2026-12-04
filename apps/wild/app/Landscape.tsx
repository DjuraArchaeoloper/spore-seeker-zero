"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import type { Habitat } from "../lib/ecosystem";
import { habitatArt } from "./world";

function Vista({ habitat, visible, onLoad, foreground }: {
  habitat: Habitat; visible: boolean; onLoad?: () => void; foreground?: boolean;
}) {
  const image = useRef<HTMLImageElement>(null);
  useEffect(() => {
    if (image.current?.complete && image.current.naturalWidth) onLoad?.();
  }, [onLoad]);

  const background = habitatArt(habitat);
  const mobile = habitatArt(habitat, "mobile");
  return <picture className={foreground ? "scenery-vista scenery-occluder" : "scenery-vista"} data-visible={visible}>
    <source media="(max-width: 640px) and (orientation: portrait)" srcSet={foreground ? mobile.replace(".webp", "-front.webp") : mobile} />
    <img ref={image} src={foreground ? background.replace(".webp", "-front.webp") : background} alt=""
      draggable={false} onLoad={onLoad} decoding="async" fetchPriority={onLoad ? "high" : "auto"} />
  </picture>;
}

export function Landscape({ habitat, stage }: { habitat: Habitat; stage: (foreground: ReactNode) => ReactNode }) {
  const [visible, setVisible] = useState<Habitat | null>(null);
  const [fading, setFading] = useState<Habitat | null>(null);
  const committed = useRef<Habitat | null>(null);
  const retire = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(retire.current), []);

  const reveal = useCallback(() => {
    if (committed.current === habitat) return;
    setFading(committed.current);
    setVisible(habitat);
    committed.current = habitat;
    window.clearTimeout(retire.current);
    retire.current = window.setTimeout(() => setFading(null), 480);
  }, [habitat]);

  const outgoing = visible === habitat ? fading : visible;

  return <>
    <div className="dive-parallax" aria-hidden="true">
      {outgoing && outgoing !== habitat && <Vista key={outgoing} habitat={outgoing} visible />}
      <Vista key={habitat} habitat={habitat} visible={visible === habitat} onLoad={reveal} />
      <div className="scenery-light" />
    </div>
    {stage(<div className="scenery-front" aria-hidden="true">
      {outgoing && outgoing !== habitat && <Vista key={outgoing} habitat={outgoing} visible foreground />}
      <Vista key={habitat} habitat={habitat} visible={visible === habitat} foreground />
    </div>)}
  </>;
}
