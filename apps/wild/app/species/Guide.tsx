"use client";

import Link from "next/link";
import { useMemo, useRef, useState } from "react";
import { rarity, type CatalogueSpecies } from "../../lib/ecosystem";
import { Portrait, Thumbnail } from "../Specimen";
import { describe } from "../dive/anatomy";
import { Icon } from "../Icons";

export function Guide({ items, marked }: { items: CatalogueSpecies[]; marked: string[] }) {
  const [index, setIndex] = useState(0);
  const plate = useRef<HTMLElement>(null);
  const entry = items[index];
  const morphologies = useMemo(() => items.map(({ species }) => describe(species.mint)), [items]);
  const captured = useMemo(() => new Set(marked), [marked]);
  if (!entry) return null;
  const { species, observation } = entry;
  return <div className="guide-book">
    <section ref={plate} className="guide-plate" data-family={morphologies[index].family} tabIndex={-1} aria-label="Selected field plate">
      <div className="plate-caption"><span className="overline"><Icon name="crosshair" size={15} /> Specimen</span>
        {captured.has(species.mint) && <span className="plate-mark"><Icon name="check" size={15} /> In your journal</span>}
      </div>
      <div className="guide-art">
        <div className="engraving" aria-hidden="true" />
        <div className="guide-creature" data-family={morphologies[index].family} key={species.mint}>
          <Portrait encounter={morphologies[index]} label={species.name + " organism"} observation={observation} />
        </div>
      </div>
      <div className="plate-notes">
        <div aria-live="polite">
          <p className="overline">{morphologies[index].shape} <span>·</span> {rarity(observation?.transactions24h ?? null)}{morphologies[index].iridescent ? " · Iridescent morph" : ""}</p>
          <h2 dir="auto">{species.name}</h2>
          <p className="plate-symbol" dir="auto">{species.symbol}</p>
          <p>{morphologies[index].note}</p>
        </div>
        <Link className="secondary" href={`/species/${species.mint}`}>Read this entry <Icon name="right" size={16} /></Link>
      </div>
      <div className="plate-nav">
        <button aria-label="Previous specimen" disabled={index === 0} onClick={() => setIndex(index - 1)}><Icon name="left" size={17} /></button>
        <button aria-label="Next specimen" disabled={index + 1 >= items.length} onClick={() => setIndex(index + 1)}><Icon name="right" size={17} /></button>
      </div>
    </section>
    <div className="guide-index">
      {items.map(({ species: item }, itemIndex) => <button className="index-species" data-family={morphologies[itemIndex].family} key={item.mint} aria-pressed={index === itemIndex}
        onClick={() => {
          setIndex(itemIndex);
          if (window.matchMedia("(max-width: 760px)").matches) {
            plate.current?.focus({ preventScroll: true });
            plate.current?.scrollIntoView({ block: "start", behavior: "instant" });
          }
        }}>
        <Thumbnail encounter={morphologies[itemIndex]} />
        <span dir="auto">{item.name}</span>
        {captured.has(item.mint) && <Icon name="check" size={12} />}
      </button>)}
    </div>
  </div>;
}
