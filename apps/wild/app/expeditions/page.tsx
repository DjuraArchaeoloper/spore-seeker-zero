import Link from "next/link";
import { cookies } from "next/headers";
import { POINTS, WEEK, weekStart } from "../../lib/living";
import { getStore } from "../../lib/server/store";
import { sessionCookie } from "../../lib/server/security";
import { Icon } from "../Icons";
import { Weekly } from "./Weekly";

export const dynamic = "force-dynamic";
export const metadata = { title: "Expeditions" };

export default async function Expeditions({ searchParams }: { searchParams: Promise<{ board?: string }> }) {
  const [query, cookie] = await Promise.all([searchParams, cookies()]);
  const period = query.board === "global" ? "global" : "weekly";
  const now = Date.now();
  const store = await getStore();
  const player = await store.actor(sessionCookie(cookie), now);
  const rows = await store.leaders(now, period);
  const current = await store.weekly(now);
  const progress = (await store.progress(player?.id, now)).weekly;
  const deadline = new Intl.DateTimeFormat("en", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: "UTC" }).format(weekStart(now) + WEEK);

  return <main className="wrap registry expedition-hall">
    <div className="compete-intro"><h1>Compete together.</h1><p>Catch unique creatures, complete this week’s expedition and rise in the explorer rankings.</p></div>
    <Weekly key={progress.week} initial={{ route: current, progress }} deadline={deadline} />
    <section className="leaderboard" id="leaderboard" aria-labelledby="leaderboard-title">
      <div className="section-line">
        <div><p className="overline"><Icon name="laurel" size={15} /> Explorer standings</p><h2 id="leaderboard-title">The honor roll</h2></div>
        <nav className="leader-tabs" aria-label="Leaderboard period">
          <Link href="/expeditions?board=weekly#leaderboard" aria-current={period === "weekly" ? "page" : undefined}>This week</Link>
          <Link href="/expeditions?board=global#leaderboard" aria-current={period === "global" ? "page" : undefined}>All time</Link>
        </nav>
      </div>
      {!player?.handle && <p className="board-guest">Name your expedition to appear with the discoveries you’ve already made. <Link href="/collection#explorer-account">Open your Journal</Link></p>}
      {rows.length > 0 ? <div className="board-scroll">
        <table>
          <caption className="sr-only">{period === "weekly" ? "This week’s explorer leaderboard" : "All-time explorer leaderboard"}</caption>
          <thead><tr><th scope="col">Place</th><th scope="col">Explorer</th><th scope="col">Finds</th><th scope="col">Firsts</th><th scope="col">Score</th></tr></thead>
          <tbody>{rows.map((row) => <tr key={row.handle} data-player={row.handle === player?.handle} data-leader={row.place === 1}>
            <td>{row.place === 1 && <Icon name="laurel" size={17} />} {row.place}</td>
            <th scope="row"><Link href={`/explorers/${row.handle}`}>@{row.handle}</Link></th>
            <td>{row.finds}</td><td>{row.firsts}</td><td><strong>{row.score}</strong></td>
          </tr>)}</tbody>
        </table>
      </div> : <p className="empty">The first ranked discovery is still out there.</p>}
      <details className="board-rules">
        <summary>How scoring works</summary>
        <p>Each species added to your Journal for the first time earns {POINTS.find}. A world-first find adds {POINTS.first}. Your first new find in each habitat adds {POINTS.habitat}. Completing the four-leg weekly route adds {POINTS.weekly} once per week.</p>
        <p>Repeat captures and invitations earn no score. Previously collected specimens can complete a marked weekly leg. Scores reset on the weekly board at Monday 00:00 UTC. Tied scores share a place. The boards show the top 50 named explorers.</p>
      </details>
    </section>
  </main>;
}
