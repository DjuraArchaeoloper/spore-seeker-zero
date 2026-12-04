import Link from "next/link";
import { HABITATS, HABITAT_IDS } from "../../lib/ecosystem";
import { explorerRank } from "../../lib/living";
import { achievements, MILESTONES, nextMilestone, type Progress } from "../../lib/play";
import { Icon } from "../Icons";
import { habitatArt } from "../world";

export function RankStrip({ record }: { record: Progress }) {
  const rank = explorerRank(record);
  const next = rank.next;
  return <section className="rank-strip" aria-label="Explorer rank">
    <span className="rank-crest"><Icon name="laurel" size={33} /></span>
    <div><p className="overline">Explorer rank</p><h2>{rank.name}</h2></div>
    {next ? <div className="rank-road">
      <p>Next rank <strong>{next.name}</strong></p>
      <div><span>{Math.min(record.total, next.finds)}/{next.finds} species</span>
        {next.waters > 0 && <span>{Math.min(rank.waters, next.waters)}/{next.waters} habitats</span>}
        {next.routes > 0 && <span>{Math.min(rank.routes, next.routes)}/{next.routes} expeditions</span>}</div>
    </div> : <p className="rank-road">Highest rank reached</p>}
  </section>;
}

export function ExpeditionProgress({ record }: { record: Progress }) {
  const badges = achievements(record);
  return <section className="expedition-progress" id="milestones" aria-labelledby="expedition-progress-title">
    <div className="section-line"><h2 id="expedition-progress-title">Achievements & challenges</h2>
      <p>{record.total} species recorded</p>
    </div>
    <div className="progress-waters">
      {HABITAT_IDS.map((habitat) => {
        const count = record.habitats[habitat];
        const next = nextMilestone(count);
        return <Link key={habitat} href={`/?habitat=${habitat}`} className="progress-shore"
          style={{ backgroundImage: `linear-gradient(0deg,#101b17f0,#10271c65),url(${habitatArt(habitat, "chart")})` }}>
          <h3>{HABITATS[habitat].name}</h3>
          <p>{count} found{next ? ` · Next milestone ${next}` : " · All milestones reached"}</p>
          <div aria-label="Collection milestones">
            {MILESTONES.map((goal) => <span key={goal} data-earned={count >= goal}><Icon name={count >= goal ? "check" : "brand"} size={13} /> {goal}</span>)}
          </div>
        </Link>;
      })}
    </div>
    <div className="expedition-honors">
      <div><p className="overline">Today’s dive</p>
        <p>{record.daily.goal ? `${record.daily.seen.length}/${record.daily.goal} marked specimens` : "Explore today’s habitat to chart a route"} · <Link href={`/?habitat=${record.daily.habitat}`}>{HABITATS[record.daily.habitat].name}</Link></p>
        {record.expeditions > 0 && <p>{record.expeditions} daily {record.expeditions === 1 ? "route" : "routes"} completed</p>}
        <p><Link href="/expeditions">Weekly expedition</Link>{record.weekly.goal > 0 && ` · ${record.weekly.seen.length}/${record.weekly.goal}`}
          {record.weekly.completed > 0 && ` · ${record.weekly.completed} completed`}</p>
      </div>
      {badges.length > 0 && <ul aria-label="Discovery achievements">{badges.map((badge) => <li key={badge}><Icon name="brand" size={14} /> {badge}</li>)}</ul>}
    </div>
  </section>;
}
