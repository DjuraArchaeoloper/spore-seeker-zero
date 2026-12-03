"use client";

import { useState, type CSSProperties } from "react";
import Link from "next/link";
import { habitatExpression, type HabitatObservation, type OrganismRenderModel } from "@spore/shared";
import { CreaturePortrait } from "../../SeekerZeroHero";
import { creatureLayers } from "../creatureLayers";
import { LivingPortrait } from "../LivingPortrait";
import { conditions, simulationTime, specimens } from "./fixtures";
import styles from "./lab.module.css";

type PortraitTreatment = "uniform" | "anatomical";
type View = "specimen" | "conditions" | "treatments";
const treatmentNames = { uniform: "Uniform drift", anatomical: "Articulated anatomy" } as const;

export function SimulationLab({ initialView }: { initialView: View }) {
  const [view, setView] = useState(initialView);
  const [family, setFamily] = useState("silk-ray");
  const [condition, setCondition] = useState(0);
  const [treatment, setTreatment] = useState<PortraitTreatment>("anatomical");
  const [paused, setPaused] = useState(false);
  const selected = specimens.find((specimen) => specimen.family === family) ?? specimens[0];
  const rowIds = view === "treatments" ? ["silk-ray", "pearl-medusa", "prism-spine", "ribbon-leviathan"] : null;

  return (
    <main className={styles.lab}>
      <header className={styles.header}>
        <Link href="/symbiosis">SPØR Observatory</Link>
        <h1>Symbiosis laboratory</h1>
        <p><strong>Development only · Synthetic observations.</strong> Each family keeps one specimen and one genome across every condition.</p>
      </header>
      <nav className={styles.controls} aria-label="Simulation view">
        {([
          ["specimen", "Live specimen"], ["conditions", "Six-condition atlas"], ["treatments", "Treatment comparison"],
        ] as const).map(([id, name]) => (
          <button key={id} type="button" aria-pressed={view === id} onClick={() => setView(id)}>{name}</button>
        ))}
      </nav>
      {view === "specimen" ? (
        <section className={styles.live} aria-label="Live synthetic specimen">
          <div className={styles.stage}>
            <LabPortrait
              model={selected.model} label={`${selected.name}, synthetic ${conditions[condition].name}`}
              observation={conditions[condition].reading} treatment={treatment} paused={paused}
            />
          </div>
          <div className={styles.inputs}>
            <label>Family
              <select value={family} onChange={(event) => setFamily(event.target.value)}>
                {specimens.map(({ family, name }) => <option key={family} value={family}>{name}</option>)}
              </select>
            </label>
            <label>Synthetic condition
              <select value={condition} onChange={(event) => setCondition(Number(event.target.value))}>
                {conditions.map(({ name }, index) => <option key={name} value={index}>{name}</option>)}
              </select>
            </label>
            <label>Treatment
              <select value={treatment} onChange={(event) => setTreatment(event.target.value === "uniform" ? "uniform" : "anatomical")}>
                {Object.entries(treatmentNames).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
              </select>
            </label>
            <button type="button" onClick={() => setPaused(!paused)}>{paused ? "Resume motion" : "Pause motion"}</button>
          </div>
        </section>
      ) : (
        <div className={styles.sheetScroll} tabIndex={0} role="region" aria-label="Synthetic comparison sheet">
          <table className={styles.sheet}>
            <caption>{view === "conditions" ? "Six synthetic conditions · Articulated anatomy" : "Two treatments · Synthetic volatile observation"}</caption>
            <thead><tr>
              <th scope="col">Family</th>
              {view === "conditions" ? conditions.map(({ name }) => <th key={name} scope="col">{name}</th>)
                : Object.values(treatmentNames).map((name) => <th key={name} scope="col">{name}</th>)}
            </tr></thead>
            <tbody>
              {specimens.filter(({ family }) => !rowIds || rowIds.includes(family)).map(({ family, name, model }) => (
                <tr key={family}>
                  <th scope="row">{name}</th>
                  {(view === "conditions" ? conditions.map((entry) => ({ ...entry, treatment: "anatomical" as const }))
                    : (["uniform", "anatomical"] as const).map((id) => ({
                      ...conditions[3], name: treatmentNames[id], treatment: id,
                    }))).map(({ name: state, reading, treatment }) => (
                    <td key={state}>
                      <LabPortrait
                        model={model} label={`${name} · ${state} · synthetic`} observation={reading}
                        treatment={treatment} paused
                        imageSizes={view === "conditions" ? "195px" : "340px"}
                      />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </main>
  );
}


function LabPortrait({ model, label, observation, treatment, paused, imageSizes }: {
  model: OrganismRenderModel;
  label: string;
  observation: HabitatObservation;
  treatment: PortraitTreatment;
  paused: boolean;
  imageSizes?: string;
}) {
  if (treatment === "anatomical") {
    return <LivingPortrait model={model} label={label} observation={observation}
      now={simulationTime} paused={paused} imageSizes={imageSizes} />;
  }
  const expression = habitatExpression(observation, simulationTime);
  const duration = 12 - expression.pulse * 5;
  const variables = {
    "--legacy-width": 1 + (expression.membrane - 0.5) * 0.12,
    "--legacy-time": `${duration}s`,
    "--legacy-sample": `${-0.26 * duration}s`,
    "--legacy-roll": `${0.2 + expression.stress * 0.7}deg`,
  } as CSSProperties;
  return (
    <div className={styles.original} style={variables} data-paused={paused ? "true" : undefined}>
      <CreaturePortrait model={model} label={label} layers={creatureLayers[model.phenotype.family]}
        light={0.58 + expression.glow * 0.42} surface={0.89 + expression.surface * 0.25} imageSizes={imageSizes} />
    </div>
  );
}
