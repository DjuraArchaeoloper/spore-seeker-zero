"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { rarity, type CatalogueSpecies } from "../../lib/ecosystem";
import { Portrait, Thumbnail } from "../Specimen";
import { describe } from "../dive/anatomy";
import { Icon } from "../Icons";
import { SpecimenCode } from "../SpecimenEdition";

export function Guide({ items, marked }: { items: CatalogueSpecies[]; marked: string[] }) {
  const [index, setIndex] = useState(0);
  const [queued, setQueued] = useState<number | null>(null);

  const entry = items[index];
  const morphologies = useMemo(() => items.map(({ species }) => describe(species.mint)), [items]);
  const captured = useMemo(() => new Set(marked), [marked]);
  if (!entry) return null;
  const { species, observation } = entry;
  const recorded = captured.has(species.mint);
  function select(next: number) { setQueued(next === index ? null : next); }
  return <div className="guide-book">
    <section className="guide-plate" data-family={morphologies[index].family} data-recorded={recorded} tabIndex={-1} aria-label="Selected field plate" aria-busy={queued !== null}>
      <div className="guide-art">
        <span className="sleeve-aperture" aria-hidden="true" />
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
          <p className="plate-mark"><Icon name={recorded ? "check" : "guide"} size={15} /> {recorded ? "In your Journal" : "Unrecorded"}</p>
          <h2 dir="auto">{species.name}</h2>
          <p className="overline">{morphologies[index].shape} <span>·</span> {rarity(observation?.transactions24h ?? null)}{recorded && morphologies[index].iridescent ? " · Iridescent morph" : ""}</p>
          <p className="plate-symbol" dir="auto">{species.symbol} <SpecimenCode mint={species.mint} /></p>
          <p className="plate-anatomy">{morphologies[index].note}</p>
        </div>
        <div className="actions">
          {!recorded && <Link className="primary" href="/">Look in the Wilds <Icon name="right" size={16} /></Link>}
          <Link className="secondary" href={`/species/${species.mint}`}>Read this entry <Icon name="right" size={16} /></Link>
        </div>
      </div>
      <div className="plate-nav">
        <span className="guide-position">{index + 1} / {items.length}</span>
        <button aria-label="Previous specimen" disabled={index === 0} onClick={() => select(index - 1)}><Icon name="left" size={17} /></button>
        <button aria-label="Next specimen" disabled={index + 1 >= items.length} onClick={() => select(index + 1)}><Icon name="right" size={17} /></button>
      </div>
    </section>
    <div className="guide-cabinet">
      <div className="guide-cabinet-heading"><Icon name="collection" size={19} /><h2>Specimen drawer</h2><span>{items.length} shown</span></div>
      <div className="guide-index">
      {items.map(({ species: item }, itemIndex) => <button className="index-species" data-family={morphologies[itemIndex].family} data-recorded={captured.has(item.mint)} key={item.mint} aria-pressed={index === itemIndex}
        title={item.name === item.symbol ? item.name : `${item.name} · ${item.symbol}`}
        onClick={() => select(itemIndex)}>
        <Thumbnail encounter={morphologies[itemIndex]} />
        <span dir="auto">{item.name}</span>
        {captured.has(item.mint) && <Icon name="check" size={12} />}
      </button>)}
      </div>
    </div>
  </div>;
}
