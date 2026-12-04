"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { Habitat } from "../lib/ecosystem";
import { habitatArt } from "./world";

function Vista({ habitat, visible, onLoad }: { habitat: Habitat; visible: boolean; onLoad?: () => void }) {
  const image = useRef<HTMLImageElement>(null);
  useEffect(() => {
    if (image.current?.complete && image.current.naturalWidth) onLoad?.();
  }, [onLoad]);

  return <picture className="scenery-vista" data-visible={visible}>
    <source media="(max-width: 640px) and (orientation: portrait)" srcSet={habitatArt(habitat, "mobile")} />
    <img ref={image} src={habitatArt(habitat)} alt="" draggable={false} onLoad={onLoad} decoding="async" fetchPriority={onLoad ? "high" : "auto"} />
  </picture>;
}

export function Landscape({ habitat }: { habitat: Habitat }) {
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
    {outgoing && outgoing !== habitat && <Vista key={outgoing} habitat={outgoing} visible />}
    <Vista key={habitat} habitat={habitat} visible={visible === habitat} onLoad={reveal} />
    <div className="scenery-light" />
    <div className="scenery-edge" />
  </>;
}
