"use client";

import Link from "next/link";
import { describe } from "./dive/anatomy";
import { Icon } from "./Icons";
import { Landscape } from "./Landscape";
import { Portrait } from "./Specimen";

const lanternveil = describe("6GmAFSYs4gk3FDao5FzzySQpPZaWsa4rUJHacpMpUNgx");

export function Opening({ enter, inviter }: { enter: () => void; inviter?: string }) {
  return <section className="opening" aria-labelledby="opening-title">
    <div className="opening-landscape" aria-hidden="true"><Landscape habitat="reef" /></div>
    <div className="opening-stage">
      <div className="opening-orbit" aria-hidden="true"><span /><span /><span /><span /></div>
      <div className="opening-creature"><Portrait encounter={lanternveil} label="A translucent Lanternveil with trailing tendrils" /></div>
    </div>
    <div className="opening-inner wrap">
      <div className="opening-copy">
        <p className="overline"><Icon name="brand" size={17} /> A living world on Solana</p>
        <h1 id="opening-title">Every token<br />is a <em>species.</em></h1>
        <p className="opening-subtitle">Dive into alien waters and collect the creatures you find.</p>
        {inviter && <Link className="companion" href={`/explorers/${inviter}`}>Following @{inviter}’s spore</Link>}
        <button className="primary opening-enter" onClick={enter}>Enter the Wilds <Icon name="right" size={21} /></button>
        <p className="opening-terms">By entering, you agree to the <Link href="/policies">player terms</Link>.</p>
      </div>
      <p className="opening-caption"><span /> Lanternveil <small>Menagerie specimen</small></p>
    </div>
  </section>;
}
