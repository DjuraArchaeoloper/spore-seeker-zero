"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { HABITATS, HABITAT_IDS, type CollectionItem } from "../../lib/ecosystem";
import { SANCTUARY_LIMIT, type Sanctuary } from "../../lib/living";
import { expedition } from "../client";
import { describe } from "../dive/anatomy";
import { Icon } from "../Icons";
import { Share } from "../Share";
import { Thumbnail } from "../Specimen";
import { habitatArt } from "../world";
import { SanctuaryHabitat } from "./Habitat";

type Options = { collection: CollectionItem[]; more: boolean };

export function SanctuaryEditor({ initial, options, handle }: { initial: Sanctuary; options: Options; handle: string | null }) {
  const [saved, setSaved] = useState(initial);
  const [draft, setDraft] = useState(initial);
  const [editing, setEditing] = useState(!initial.residents.length);
  const [available, setAvailable] = useState(options);
  const [query, setQuery] = useState({ text: "", page: 1 });
  const [loading, setLoading] = useState(false);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const selected = new Set(draft.residents.map(({ species }) => species.mint));

  useEffect(() => {
    if (!query.text && query.page === 1) {
      setAvailable(options);
      setLoading(false);
      return;
    }
    const controller = new AbortController();
    setLoading(true);
    void fetch(`/api/explorer?view=sanctuary&page=${query.page}&q=${encodeURIComponent(query.text)}`, { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error();
        const result = await response.json() as Options;
        if (!controller.signal.aborted) setAvailable(result);
      }).catch(() => {
        if (!controller.signal.aborted) setError("The resident list is unavailable. Try searching again.");
      }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [query, options]);

  function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setQuery({ text: String(new FormData(event.currentTarget).get("q")).trim(), page: 1 });
  }

  async function save() {
    if (working) return;
    setWorking(true);
    setError("");
    setStatus("");
    try {
      const result = await expedition<Sanctuary>({ action: "sanctuary", habitat: draft.habitat, publish: draft.published,
        mints: draft.residents.map(({ species }) => species.mint) });
      setSaved(result);
      setDraft(result);
      setEditing(false);
      setStatus("Sanctuary saved.");
    } catch (failure) { setError(failure instanceof Error ? failure.message : "The sanctuary couldn’t be saved."); }
    finally { setWorking(false); }
  }

  return <>
    <div className="page-head sanctuary-head">
      <div><p className="overline"><Icon name="leaf" size={16} /> Personal habitat</p><h1>My <em>Sanctuary</em></h1></div>
      <div className="actions">
        {saved.published && handle && <Share label="Share sanctuary" path={`/explorers/${handle}/sanctuary`} />}
        {!editing && <button className="primary" onClick={() => { setDraft(saved); setEditing(true); }}>Edit sanctuary <Icon name="plus" size={17} /></button>}
      </div>
    </div>
    <SanctuaryHabitat sanctuary={editing ? draft : saved} />
    <p className="sanctuary-save-status" role="status">{status}</p>
    {editing && <section className="sanctuary-editor" aria-labelledby="sanctuary-edit">
      <div className="section-line"><h2 id="sanctuary-edit">Make it yours</h2><span className="mono">{selected.size} / {SANCTUARY_LIMIT} residents</span></div>
      <fieldset disabled={working}>
        <legend>Habitat</legend>
        <div className="sanctuary-choices">
          {HABITAT_IDS.map((id) => <button className="sanctuary-choice" key={id} aria-pressed={id === draft.habitat}
            onClick={() => setDraft({ ...draft, habitat: id })}><img src={habitatArt(id, "chart")} alt="" /><span>{HABITATS[id].name}</span></button>)}
        </div>
      </fieldset>
      {draft.residents.length > 0 && <div className="picked-residents" aria-label="Selected residents">
        {draft.residents.map(({ species }) => <button key={species.mint} type="button" disabled={working}
          onClick={() => setDraft({ ...draft, residents: draft.residents.filter((item) => item.species.mint !== species.mint) })}
          aria-label={`Remove ${species.name}`}><span dir="auto">{species.name}</span><Icon name="close" size={15} /></button>)}
      </div>}
      <div className="sanctuary-options">
        <form role="search" className="guide-search" onSubmit={search}>
          <label className="sr-only" htmlFor="sanctuary-query">Find a collected species</label>
          <input id="sanctuary-query" name="q" placeholder="Find a collected species" type="search" maxLength={80} />
          <button aria-label="Find residents" disabled={working}><Icon name="crosshair" size={18} /></button>
        </form>
        <div className="sanctuary-gallery" aria-busy={loading}>
          {available.collection.map(({ detail }) => {
            const { species } = detail, active = selected.has(species.mint);
            return <button key={species.mint} className="index-species" aria-pressed={active} disabled={working || (!active && selected.size >= SANCTUARY_LIMIT)}
              onClick={() => setDraft({ ...draft, residents: active ? draft.residents.filter((item) => item.species.mint !== species.mint) : [...draft.residents, detail] })}>
              <Thumbnail encounter={describe(species.mint)} /><span dir="auto">{species.name}</span>{active && <Icon name="check" size={16} />}
            </button>;
          })}
        </div>
        {!available.collection.length && <p className="note">{query.text ? "No collected species match this search." : "Collect a specimen first to give it a home."}</p>}
        <div className="actions">
          {query.page > 1 && <button className="secondary" disabled={loading || working} onClick={() => setQuery({ ...query, page: query.page - 1 })}>Previous specimens</button>}
          {available.more && <button className="secondary" disabled={loading || working} onClick={() => setQuery({ ...query, page: query.page + 1 })}>More specimens</button>}
        </div>
      </div>
      {handle ? <label className="sanctuary-publish"><input type="checkbox" checked={draft.published} disabled={working}
        onChange={(event) => setDraft({ ...draft, published: event.target.checked })} /> Publish a public sanctuary link</label>
        : <p className="note">Guest sanctuaries are private. <Link href="/collection#explorer-account">Name your expedition to share yours.</Link></p>}
      {error && <p className="journal-error" role="alert">{error}</p>}
      <div className="actions sanctuary-actions">
        <button className="primary" disabled={working} onClick={() => void save()}>{working ? "Saving…" : "Save sanctuary"}</button>
        <button className="text-button" disabled={working} onClick={() => { setDraft(saved); setEditing(false); setError(""); }}>Cancel</button>
      </div>
    </section>}
  </>;
}
