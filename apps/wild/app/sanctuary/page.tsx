import Link from "next/link";
import { cookies } from "next/headers";
import { getStore } from "../../lib/server/store";
import { sessionCookie } from "../../lib/server/security";
import { Icon } from "../Icons";
import { SanctuaryEditor } from "./Editor";

export const dynamic = "force-dynamic";
export const metadata = { title: "My Sanctuary" };

export default async function SanctuaryPage() {
  const store = await getStore();
  const player = await store.actor(sessionCookie(await cookies()), Date.now());
  const options = player ? await store.collection(player.id, 19) : [];
  return <main className="wrap registry sanctuary">
    <Link className="quiet-link back-link" href="/collection"><Icon name="left" size={16} /> My collection</Link>
    {player ? <SanctuaryEditor initial={await store.sanctuary(player.id)} options={{ collection: options.slice(0, 18), more: options.length > 18 }} handle={player.handle} />
      : <div className="empty first-page"><h1>My <em>Sanctuary</em></h1><p>Collect a specimen to make it a home.</p>
        <Link className="primary" href="/">Find a creature <Icon name="right" size={17} /></Link></div>}
  </main>;
}
