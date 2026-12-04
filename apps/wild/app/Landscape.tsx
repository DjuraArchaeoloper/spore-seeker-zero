"use client";

import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import type { Habitat } from "../lib/ecosystem";
import { habitatArt } from "./world";

function Vista({ habitat, visible, onLoad }: { habitat: Habitat; visible: boolean; onLoad?: () => void }) {
  const image = useRef<HTMLImageElement>(null);
  useEffect(() => {
    if (image.current?.complete && image.current.naturalWidth) onLoad?.();
  }, [onLoad]);

  return <picture className="scenery-vista" data-visible={visible}
    style={{ "--foreground": `url(/habitats/${habitat}-foreground.webp)` } as CSSProperties}>
    <source media="(max-width: 640px)" srcSet={habitatArt(habitat, "mobile")} />
    <img ref={image} src={habitatArt(habitat)} alt="" draggable={false} onLoad={onLoad} decoding="async" fetchPriority={onLoad ? "high" : "auto"} />
  </picture>;
}

export function Landscape({ habitat }: { habitat: Habitat }) {
  const [previous, setPrevious] = useState<Habitat | null>(null);
  const [loaded, setLoaded] = useState<Habitat | null>(null);
  const retire = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(retire.current), [habitat]);

  const reveal = useCallback(() => {
    setLoaded(habitat);
    window.clearTimeout(retire.current);
    retire.current = window.setTimeout(() => setPrevious(habitat), 580);
  }, [habitat]);

  return <>
    {previous && previous !== habitat && <Vista key={previous} habitat={previous} visible />}
    <Vista key={habitat} habitat={habitat} visible={loaded === habitat || previous === habitat} onLoad={reveal} />
    <div className="scenery-light" />
    <div className="scenery-drift" />
    <div className="scenery-edge" />
  </>;
}
