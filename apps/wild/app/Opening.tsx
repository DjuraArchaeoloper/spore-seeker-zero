"use client";

import Link from "next/link";
import { describe } from "./dive/anatomy";
import { Icon } from "./Icons";
import { Portrait } from "./Specimen";
import { SporeSeal, Wordmark } from "./Wordmark";

const lanternveil = describe("6GmAFSYs4gk3FDao5FzzySQpPZaWsa4rUJHacpMpUNgx");

export function Opening({ enter, inviter }: { enter: () => void; inviter?: string }) {
  return <section className="opening" aria-labelledby="opening-title">
    <div className="opening-landscape" aria-hidden="true">
      <picture>
        <source media="(max-width: 640px) and (orientation: portrait)" srcSet="/habitats/arrival-mobile.webp" />
        <img src="/habitats/arrival.webp" alt="" fetchPriority="high" width={1600} height={900} />
      </picture>
    </div>
    <div className="opening-stage">
      <div className="opening-creature"><Portrait encounter={lanternveil} label="Lanternveil with translucent trailing filaments" /></div>
    </div>
    <div className="opening-inner wrap">
      <div className="opening-seal"><SporeSeal size={45} /></div>
      <div className="opening-copy">
        <h1 id="opening-title" aria-label="SPØR WILD"><Wordmark /></h1>
        <p className="opening-premise">Every token is a species.</p>
        {inviter && <Link className="companion" href={`/explorers/${inviter}`}>Following @{inviter}’s spore</Link>}
        <button className="primary opening-enter" onClick={enter}>Enter the Wilds <Icon name="forward" size={21} /></button>
        <p className="opening-terms">By entering, you agree to the <Link href="/policies">player terms</Link>.</p>
      </div>
      <p className="opening-caption"><strong>Lanternveil</strong><span>STONK on Solana</span></p>
    </div>
  </section>;
}
