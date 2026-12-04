"use client";

import Link from "next/link";
import { useMemo, useRef, useState } from "react";
import { rarity, type CatalogueSpecies } from "../../lib/ecosystem";
import { Portrait, Thumbnail } from "../Specimen";
import { describe } from "../dive/anatomy";
import { Icon } from "../Icons";

export function Guide({ items, marked }: { items: CatalogueSpecies[]; marked: string[] }) {
  const [index, setIndex] = useState(0);
  const [queued, setQueued] = useState<number | null>(null);
  const plate = useRef<HTMLElement>(null);
  const entry = items[index];
  const morphologies = useMemo(() => items.map(({ species }) => describe(species.mint)), [items]);
  const captured = useMemo(() => new Set(marked), [marked]);
  if (!entry) return null;
  const { species, observation } = entry;
  const recorded = captured.has(species.mint);
  function select(next: number) { setQueued(next === index ? null : next); }
  return <div className="guide-book">
    <section ref={plate} className="guide-plate" data-family={morphologies[index].family} data-recorded={recorded} tabIndex={-1} aria-label="Selected field plate" aria-busy={queued !== null}>
      <p className="plate-mark"><Icon name={recorded ? "check" : "guide"} size={15} /> {recorded ? "In your Journal" : "Unrecorded"}</p>
      <div className="guide-art">
        <div className="engraving" aria-hidden="true" />
        {(queued === null ? [index] : [index, queued]).map((slot) => {
          const { species: specimen, observation: reading } = items[slot];
          const incoming = slot !== index;
          return <div className="guide-creature" data-incoming={incoming} key={specimen.mint} aria-hidden={incoming || undefined}>
            <Portrait encounter={morphologies[slot]} label={captured.has(specimen.mint) ? specimen.name + " organism" : "Silhouette of an unrecorded species"}
              observation={reading} onReady={incoming ? () => { setIndex(slot); setQueued(null); } : undefined} />
          </div>;
        })}
      </div>
      <div className="plate-notes">
        <div aria-live="polite">
          <p className="overline">{morphologies[index].shape} <span>·</span> {rarity(observation?.transactions24h ?? null)}{recorded && morphologies[index].iridescent ? " · Iridescent morph" : ""}</p>
          <h2 dir="auto">{species.name}</h2>
          <p className="plate-symbol" dir="auto">{species.symbol}</p>
          <p>{morphologies[index].note}</p>
        </div>
        <div className="actions">
          {!recorded && <Link className="primary" href="/">Look in the Wilds <Icon name="right" size={16} /></Link>}
          <Link className="secondary" href={`/species/${species.mint}`}>Read this entry <Icon name="right" size={16} /></Link>
        </div>
      </div>
      <div className="plate-nav">
        <button aria-label="Previous specimen" disabled={index === 0} onClick={() => select(index - 1)}><Icon name="left" size={17} /></button>
        <button aria-label="Next specimen" disabled={index + 1 >= items.length} onClick={() => select(index + 1)}><Icon name="right" size={17} /></button>
      </div>
    </section>
    <div className="guide-index">
      {items.map(({ species: item }, itemIndex) => <button className="index-species" data-family={morphologies[itemIndex].family} data-recorded={captured.has(item.mint)} key={item.mint} aria-pressed={index === itemIndex}
        onClick={() => {
          select(itemIndex);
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
