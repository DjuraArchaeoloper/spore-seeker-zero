"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import type { CollectionItem, Explorer } from "../../lib/ecosystem";
import { COLLECTION_KEY, readCollection, type Collected } from "../../lib/species";
import { expedition, invitationFromLocation } from "../client";
import { Icon } from "../Icons";
import { Share } from "../Share";
import { SpeciesTile } from "../Shell";
import { Thumbnail } from "../Specimen";
import { describe } from "../dive/anatomy";

import type { Progress } from "../../lib/play";
import { ExpeditionProgress } from "./Progress";

type FieldLogData = { progress: Progress; explorer: Explorer | null; collection: CollectionItem[]; more: boolean };

export function FieldLog() {
  const [data, setData] = useState<FieldLogData | null>(null);
  const [legacy, setLegacy] = useState<Collected[]>([]);
  const [mode, setMode] = useState<"register" | "login">("register");
  const [attempt, setAttempt] = useState(0);
  const [page, setPage] = useState(1);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    try { setLegacy(readCollection(localStorage.getItem(COLLECTION_KEY))); } catch { /* storage may be blocked */ }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const response = await fetch(`/api/explorer?page=${page}`, { signal: controller.signal });
        if (!response.ok) throw new Error();
        const result = await response.json() as FieldLogData;
        if (!controller.signal.aborted) setData(result);
      } catch {
        if (!controller.signal.aborted) setError("The field log is unavailable. Try reloading this page.");
      }
    }
    void load();
    return () => controller.abort();
  }, [page, attempt]);

  async function account(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (working) return;
    const form = new FormData(event.currentTarget);
    setWorking(true);
    setError("");
    try {
      await expedition({ action: mode, handle: form.get("handle"), password: form.get("password"), invite: invitationFromLocation() });
      setData(null);
      setPage(1);
      setAttempt((value) => value + 1);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Could not open the expedition.");
    } finally { setWorking(false); }
  }

  async function logout() {
    setWorking(true);
    setError("");
    try {
      await expedition({ action: "logout" });
      setData(null);
      setPage(1);
      setMode("login");
      setAttempt((value) => value + 1);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Could not sign out.");
    } finally { setWorking(false); }
  }

  const explorer = data?.explorer;
  return <main className="wrap registry journal">
    <div className="page-head journal-heading">
      <div><p className="overline">{explorer?.handle ? `@${explorer.handle}’s expedition` : "Your record of the Wilds"}</p>
        <h1>My <em>Journal</em></h1>
        <p>{explorer?.handle ? "The creatures you brought back, and the trails you started." : "The Wilds leave a record of what you find."}</p>
      </div>
      <Link href="/#chart" className="primary"><Icon name="radar" size={18} /> Back to the Wilds</Link>
    </div>
    {error && <p className="error" role="alert">{error}</p>}
    <section className="collection-section" aria-labelledby="verified-finds">
      <div className="section-line"><h2 id="verified-finds">Your specimens</h2>
        <Link className="quiet-link" href="/species">Browse the Field Guide <Icon name="right" size={15} /></Link>
      </div>
      {data ? data.collection.length ? <div className="species-grid">{data.collection.map(({ detail, first, collectedAt }) =>
        <SpeciesTile detail={detail} first={first} collectedAt={collectedAt} key={detail.species.mint} />)}</div>
        : <div className="empty first-page"><Icon name="collection" size={37} /><h3>Your first page is waiting</h3>
          <Link href="/" className="quiet-link">Find your first creature <Icon name="right" size={15} /></Link></div>
        : <p className="note" role="status">Opening your journal…</p>}
      {data && (page > 1 || data.more) && <div className="pagination">
        {page > 1 && <button className="secondary" onClick={() => setPage(page - 1)}>Previous page</button>}
        {data.more && <button className="secondary" onClick={() => setPage(page + 1)}>Next page</button>}
      </div>}
    </section>
    {data && <ExpeditionProgress record={data.progress} />}
    {data && (explorer?.handle ? (
      <section className="journal-expedition">
        <div><p className="overline">From your expedition</p><h2>Send a spore</h2><p>Invite a friend. Their discoveries become part of your shared trail.</p></div>
        <div className="actions">
          {explorer.invite && <Share label="Share a spore" path={`/?spore=${explorer.invite}`} />}
          <Link className="quiet-link" href={`/explorers/${explorer.handle}`}>Open public expedition <Icon name="right" size={15} /></Link>
          <button className="text-button" disabled={working} onClick={() => void logout()}>Sign out</button>
        </div>
      </section>
    ) : (
      <details className="journal-account">
        <summary><Icon name="brand" size={20} /> Make this expedition yours <span>Keep your guest finds and invite friends</span></summary>
        <div className="account-panel">
          <div><h2>{mode === "register" ? "Name your expedition" : "Return to an expedition"}</h2>
            <p>{mode === "register" ? "Keep this guest journal across devices and share it under your public handle." : "Sign in to open your existing account. To keep this guest journal, create an account for it."}</p>
          </div>
          <form onSubmit={account} className="account-form">
            <label>Explorer handle<input name="handle" autoComplete="username" required minLength={3} maxLength={24} autoCapitalize="none" /></label>
            <label>Passphrase<input name="password" type="password" autoComplete={mode === "register" ? "new-password" : "current-password"} required minLength={12} maxLength={128} /></label>
            <div className="actions"><button className="primary" disabled={working}>{working ? "Opening…" : mode === "register" ? "Create explorer account" : "Sign in"}</button>
              <button type="button" className="text-button" disabled={working} onClick={() => { setMode(mode === "register" ? "login" : "register"); setError(""); }}>
                {mode === "register" ? "Sign in instead" : "Create an account instead"}
              </button>
            </div>
          </form>
        </div>
      </details>
    ))}
    {legacy.length > 0 && <section className="legacy" aria-labelledby="legacy-title">
      <p className="overline">First Contact archive</p><h2 id="legacy-title">Local finds</h2>
      <p className="note">These original finds are saved in this browser, without a verified discovery claim.</p>
      <ul>{legacy.map(({ species }) => <li key={species.mint}><Thumbnail encounter={describe(species.mint)} /><span dir="auto">{species.name}</span></li>)}</ul>
    </section>}
    <p className="note ownership">Your journal records species. It does not confer ownership of tokens.</p>
  </main>;
}
