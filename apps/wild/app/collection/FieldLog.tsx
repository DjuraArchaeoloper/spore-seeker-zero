"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import type { CollectionItem, Explorer } from "../../lib/ecosystem";
import { COLLECTION_KEY, readCollection, type Collected } from "../../lib/species";
import { expedition, invitationFromLocation } from "../client";
import { Icon } from "../Icons";
import { Share } from "../Share";
import { SpeciesTile } from "../Shell";
import { describe, Thumbnail } from "../Specimen";

type FieldLogData = { explorer: Explorer | null; collection: CollectionItem[]; more: boolean };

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
  return <main className="wrap registry">
    <div className="page-head">
      <div><p className="kicker mono">{explorer?.handle ? `@${explorer.handle}` : "Personal expedition"}</p>
        <h1>Your field log<span>.</span></h1><p>{explorer?.handle ? "Your verified specimens and spore trail." : "Your verified finds are kept in this guest session."}</p>
      </div>
      {explorer?.handle && <button className="secondary" disabled={working} onClick={() => void logout()}>Sign out</button>}
    </div>
    {error && <p className="error" role="alert">{error}</p>}
    {data && (explorer?.handle ? (
      <div className="account-panel named">
        <div><p className="kicker mono">Exploration lineage</p><h2>Send a spore</h2><p>See what grows from the discoveries of friends you invite.</p></div>
        <div className="actions">
          {explorer.invite && <Share label="Copy spore invitation" path={`/?spore=${explorer.invite}`} />}
          <Link className="quiet-link" href={`/explorers/${explorer.handle}`}>View public field log <Icon name="external" size={15} /></Link>
        </div>
      </div>
    ) : (
      <div className="account-panel">
        <div><p className="kicker mono">Explorer identity</p><h2>{mode === "register" ? "Name your expedition" : "Return to an expedition"}</h2>
          <p>{mode === "register" ? "Create an account to keep this guest log across devices and share it under your public handle." : "Sign in to open your existing account. To keep this guest log, create an account for it."}</p>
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
    ))}
    <section className="collection-section" aria-labelledby="verified-finds">
      <h2 id="verified-finds">Verified specimens</h2>
      {data ? data.collection.length ? <div className="species-grid">{data.collection.map(({ detail, first }) =>
        <SpeciesTile detail={detail} first={first} key={detail.species.mint} />)}</div>
        : <div className="empty"><p>{page === 1 ? "Your first specimen is out in the field." : "There are no more specimens on this page."}</p><Link href="/" className="secondary">Explore the atlas</Link></div>
        : <p className="note" role="status">Opening the field log…</p>}
      {data && (page > 1 || data.more) && <div className="pagination">
        {page > 1 && <button className="secondary" onClick={() => setPage(page - 1)}>Previous page</button>}
        {data.more && <button className="secondary" onClick={() => setPage(page + 1)}>Next page</button>}
      </div>}
    </section>
    {legacy.length > 0 && <section className="legacy" aria-labelledby="legacy-title">
      <p className="kicker mono">First Contact archive</p><h2 id="legacy-title">Local finds</h2>
      <p className="note">These original discoveries are saved in this browser. They carry no verified global discovery claim.</p>
      <ul>{legacy.map(({ species }) => <li key={species.mint}><Thumbnail encounter={describe(species.mint)} sizes="48px" /><span dir="auto">{species.name}</span></li>)}</ul>
    </section>}
    <p className="note ownership">Collecting a species does not give you ownership of its token.</p>
  </main>;
}
