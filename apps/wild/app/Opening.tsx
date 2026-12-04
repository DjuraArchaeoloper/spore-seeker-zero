"use client";

import Link from "next/link";
import { useEffect } from "react";
import { describe } from "./dive/anatomy";
import { Icon } from "./Icons";
import { Portrait } from "./Specimen";
import { SporeSeal, Wordmark } from "./Wordmark";
import { habitatArt } from "./world";

const lanternveil = describe("6GmAFSYs4gk3FDao5FzzySQpPZaWsa4rUJHacpMpUNgx");

export function Opening({ enter, inviter }: { enter: () => void; inviter?: string }) {
  useEffect(() => {
    const art = new Image();
    art.src = habitatArt("shoals", window.matchMedia("(max-width: 640px) and (orientation: portrait)").matches ? "mobile" : undefined);
  }, []);
  return <section className="opening" aria-labelledby="opening-title">
    <div className="opening-landscape" aria-hidden="true">
      <picture>
        <source media="(max-width: 640px) and (orientation: portrait)" srcSet="/habitats/catch-arrival-mobile.webp" />
        <img src="/habitats/catch-arrival.webp" alt="" fetchPriority="high" width={1672} height={941} />
      </picture>
    </div>
    <div className="opening-stage">
      <div className="opening-creature"><Portrait encounter={lanternveil} label="Lanternveil with translucent trailing filaments" /></div>
    </div>
    <div className="opening-inner wrap">
      <div className="opening-seal"><SporeSeal size={45} /></div>
      <div className="opening-copy">
        <h1 id="opening-title" aria-label="SPØR WILD"><Wordmark /></h1>
        <p className="opening-premise">Every Solana token is a creature to catch.</p>
        <p className="opening-invitation">Real tokens. Living creatures. Your collection starts here.</p>
        {inviter && <Link className="companion" href={`/explorers/${inviter}`}>Following @{inviter}’s spore</Link>}
        <button className="primary opening-enter" onClick={enter}>Catch your first creature <Icon name="forward" size={21} /></button>
        <p className="opening-free">Free to play · No wallet needed</p>
        <p className="opening-terms">By entering, you agree to the <Link href="/policies">player terms</Link>.</p>
      </div>
      <p className="opening-caption"><strong>Lanternveil</strong><span>STONK on Solana</span></p>
    </div>
  </section>;
}
