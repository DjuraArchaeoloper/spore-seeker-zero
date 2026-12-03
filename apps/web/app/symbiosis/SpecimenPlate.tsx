"use client";

import { useEffect, useMemo, useState } from "react";
import {
  COINGECKO_ATTRIBUTION_URL,
  geckoTerminalPoolUrl,
  createOrganismRenderModel,
  habitatObservationState,
  habitatUsd,
  type HabitatObservation,
  type ObservatoryResponse,
} from "@spore/shared";
import { LivingPortrait } from "./LivingPortrait";
import styles from "./observatory.module.css";

type Specimen = NonNullable<ObservatoryResponse["selected"]>;
const timestamp = new Intl.DateTimeFormat("en-GB", {
  dateStyle: "medium", timeStyle: "short", timeZone: "UTC",
});
const number = new Intl.NumberFormat("en-US", { maximumFractionDigits: 1 });

export function SpecimenPlate({ specimen, checkedAt }: { specimen: Specimen; checkedAt: number }) {
  const habitat = specimen.habitat?.state === "assigned" ? specimen.habitat : null;
  const [mode, setMode] = useState<"baseline" | "latest">(habitat && !habitat.current ? "baseline" : "latest");
  const [now, setNow] = useState(checkedAt);
  const [paused, setPaused] = useState(false);
  const model = useMemo(() => createOrganismRenderModel(specimen.genome), [specimen.genome]);
  const poolUrl = habitat ? geckoTerminalPoolUrl(habitat.pool) : null;
  const baseline = mode === "baseline";
  const reading = habitat ? (baseline ? habitat.baseline : habitat.current) : null;
  const state = habitatObservationState(reading, now);
  const code = `#${specimen.number.padStart(6, "0")}`;
  const family = model.phenotype.family.replaceAll("-", " ");

  useEffect(() => {
    if (!habitat) return;
    const timer = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(timer);
  }, [habitat]);

  return (
    <section className={styles.plate} aria-labelledby="specimen-title">
      <figure className={styles.chamber}>
        <div className={styles.aperture} aria-hidden="true" />
        <div className={styles.creature}>
          <LivingPortrait model={model} label={`${family} specimen ${code}`}
            observation={reading} now={now} paused={paused}
            imageSizes="(max-width: 752px) 76vw, 590px" />
        </div>
        <figcaption className={styles.plateCaption}>
          <span>{code} · Gen {specimen.generation}</span>
          <button type="button" className={styles.motionButton} aria-pressed={paused}
            onClick={() => setPaused(!paused)}>{paused ? "Resume motion" : "Pause motion"}</button>
        </figcaption>
      </figure>

      <div className={styles.reading}>
        <h2 id="specimen-title">{specimen.number === "0" ? "Seeker Zero" : family}</h2>
        {habitat ? (
          <>
            <p className={styles.pool}>{habitat.pool.label}</p>
            <div className={styles.toggle} role="group" aria-label="Observation">
              <button type="button" aria-pressed={!baseline} onClick={() => setMode("latest")}>Latest</button>
              <button type="button" aria-pressed={baseline} onClick={() => setMode("baseline")}>Baseline</button>
            </div>
            <div className={styles.observation} aria-live="polite">
              <p className={styles.label}>
                {baseline ? (habitat.baselineBasis === "discovery" ? "Discovery observation" : "Prior catalogue observation")
                  : state === "unavailable" ? "Reading unavailable" : state === "stale" ? "Last known reading" : "Recent reading"}
              </p>
              {reading ? (
                <time dateTime={reading.observedAt}>{timestamp.format(new Date(reading.observedAt))} UTC</time>
              ) : <p>The baseline is available while this habitat awaits a refresh.</p>}
            </div>
            <details className={styles.record}>
              <summary>Habitat readings</summary>
              {reading ? <Metrics reading={reading} /> : <p>No reading available.</p>}
              <dl className={styles.association}>
                <dt>Pool address</dt><dd>{habitat.pool.address}</dd>
                <dt>Catalogue</dt><dd>{habitat.catalogueVersion}</dd>
                <dt>Recorded by SPØR</dt><dd>{timestamp.format(new Date(habitat.assignedAt))} UTC</dd>
              </dl>
              {poolUrl ? <a className={styles.source} href={poolUrl}>View pool on GeckoTerminal</a> : null}
            </details>
            <a className={styles.source} href={COINGECKO_ATTRIBUTION_URL}>Data provided by CoinGecko</a>
          </>
        ) : (
          <p className={styles.quiet}>{specimen.habitat?.state === "pending"
            ? "Habitat discovery is pending."
            : specimen.habitat?.state === "unavailable"
              ? "The habitat record is temporarily unavailable."
              : "This specimen has no recorded habitat."}</p>
        )}
      </div>
    </section>
  );
}

function Metrics({ reading }: { reading: HabitatObservation }) {
  return (
    <dl className={styles.metrics}>
      <div><dt>Pool reserve</dt><dd>{habitatUsd(reading.reserveUsd)}</dd></div>
      <div><dt>24h volume</dt><dd>{habitatUsd(reading.volume24hUsd)}</dd></div>
      <div><dt>24h swaps</dt><dd>{reading.transactions24h == null ? "—" : number.format(reading.transactions24h)}</dd></div>
      <div><dt>24h price movement</dt><dd>{reading.priceMovement24hPct == null ? "—" : `${number.format(reading.priceMovement24hPct)}%`}</dd></div>
      <div><dt>Pool age</dt><dd>{number.format(reading.poolAgeDays)} days</dd></div>
    </dl>
  );
}
