"use client";

import { useEffect, useMemo, useState, type CSSProperties } from "react";
import {
  COINGECKO_ATTRIBUTION_URL,
  geckoTerminalPoolUrl,
  createOrganismRenderModel,
  habitatExpression,
  habitatUsd,
  type HabitatObservation,
  type ObservatoryResponse,
} from "@spore/shared";
import { CreaturePortrait } from "../SeekerZeroHero";
import { creatureLayers } from "./creatureLayers";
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
  const model = useMemo(() => createOrganismRenderModel(specimen.genome), [specimen.genome]);
  const poolUrl = habitat ? geckoTerminalPoolUrl(habitat.pool) : null;
  const baseline = mode === "baseline";
  const reading = habitat ? (baseline ? habitat.baseline : habitat.current) : null;
  const expression = habitatExpression(reading, now);
  const observed = expression.state !== "unavailable";
  const code = `#${specimen.number.padStart(6, "0")}`;
  const name = specimen.number === "0" ? "Seeker Zero" : "Seekerborne";

  useEffect(() => {
    if (!habitat) return;
    const timer = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(timer);
  }, [habitat]);

  const light = observed ? 0.58 + expression.glow * 0.42 : 1;
  const variables = {
    "--membrane": observed ? 1 + (expression.membrane - 0.5) * 0.12 : 1,
    "--pulse": `${observed ? 12 - expression.pulse * 5 : 12}s`,
    "--stress": `${observed ? 0.2 + expression.stress * 0.7 : 0.2}deg`,
  } as CSSProperties;

  return (
    <section className={styles.plate} aria-labelledby="specimen-title">
      <div className={styles.creatureFrame}>
        <div className={styles.creature} style={variables}>
          <CreaturePortrait
            label={`${name} ${code}`}
            model={model}
            layers={creatureLayers[model.phenotype.family]}
            light={light}
            surface={observed ? 0.89 + expression.surface * 0.25 : 1}
          />
        </div>
        <span className={styles.plateCaption}>GEN {specimen.generation} · {code}</span>
      </div>
      <div className={styles.reading}>
        <p className={styles.label}>{name}</p>
        <h2 id="specimen-title">{habitat?.pool.label ?? code}</h2>
        {habitat ? (
          <>
            <p className={styles.quiet}>Solana pool · Backend-recorded association</p>
            <div className={styles.toggle} role="group" aria-label="Observation">
              <button type="button" aria-pressed={!baseline} onClick={() => setMode("latest")}>Latest</button>
              <button type="button" aria-pressed={baseline} onClick={() => setMode("baseline")}>Baseline</button>
            </div>
            <div className={styles.observation} aria-live="polite">
              <p className={styles.label}>
                {baseline ? (habitat.baselineBasis === "discovery" ? "Discovery observation" : "Prior catalogue observation")
                  : expression.state === "unavailable" ? "Reading unavailable" : expression.state === "stale" ? "Last known reading" : "Recent reading"}
              </p>
              {reading ? (
                <>
                  <p className={styles.quiet}>
                    <time dateTime={reading.observedAt}>{timestamp.format(new Date(reading.observedAt))} UTC</time>
                  </p>
                  <Metrics reading={reading} />
                </>
              ) : <p className={styles.quiet}>The baseline is available while this habitat awaits a refresh.</p>}
            </div>
            <details className={styles.record}>
              <summary>Habitat record</summary>
              <dl>
                <dt>Pool address</dt><dd>{habitat.pool.address}</dd>
                <dt>Catalogue</dt><dd>{habitat.catalogueVersion}</dd>
                <dt>Assigned</dt><dd>{timestamp.format(new Date(habitat.assignedAt))} UTC</dd>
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
