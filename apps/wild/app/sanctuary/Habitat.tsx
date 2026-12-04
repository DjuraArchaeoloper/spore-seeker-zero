"use client";

import Link from "next/link";
import { useMemo, type CSSProperties } from "react";
import { HABITATS } from "../../lib/ecosystem";
import type { Sanctuary } from "../../lib/living";
import { Dive } from "../dive/Dive";
import { Icon } from "../Icons";
import { habitatTint } from "../world";

export function SanctuaryHabitat({ sanctuary }: { sanctuary: Sanctuary }) {
  const { habitat, residents } = sanctuary;
  const signals = useMemo(() => residents.map(({ species, observation }) => ({
    mint: species.mint, ageDays: observation?.poolAgeDays ?? 0,
    movement: observation?.priceMovement24hPct ?? null, swaps: observation?.transactions24h ?? null,
  })), [residents]);
  return <>
    <section className="sanctuary-window" data-place={habitat} style={{ "--place-accent": habitatTint[habitat] } as CSSProperties} aria-label={HABITATS[habitat].name}>
      <Dive habitat={habitat} signals={signals} />
      <div className="dive-shade" aria-hidden="true" />
      <div className="sanctuary-scene-title">
        <p className="overline"><Icon name="leaf" size={17} /> {residents.length} {residents.length === 1 ? "resident" : "residents"}</p>
        <h2>{HABITATS[habitat].name}</h2>
      </div>
      {!residents.length && <p className="sanctuary-scene-empty">Your sanctuary is waiting for its first resident.</p>}
    </section>
    {residents.length > 0 && <ul className="resident-links" aria-label="Resident species">
      {residents.map(({ species }) => <li key={species.mint}>
        <Link href={`/species/${species.mint}`}><Icon name="leaf" size={16} /> <span dir="auto">{species.name}</span> <Icon name="right" size={15} /></Link>
      </li>)}
    </ul>}
  </>;
}
