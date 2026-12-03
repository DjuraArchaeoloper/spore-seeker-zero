import Link from "next/link";
import { HABITATS, HABITAT_IDS } from "../../lib/ecosystem";
import { achievements, MILESTONES, nextMilestone, type Progress } from "../../lib/play";
import { Icon } from "../Icons";
import { habitatArt } from "../world";

export function ExpeditionProgress({ record }: { record: Progress }) {
  const badges = achievements(record);
  return <section className="expedition-progress" aria-labelledby="expedition-progress-title">
    <div className="section-line"><h2 id="expedition-progress-title">Expedition progress</h2>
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
      </div>
      {badges.length > 0 && <ul aria-label="Discovery achievements">{badges.map((badge) => <li key={badge}><Icon name="brand" size={14} /> {badge}</li>)}</ul>}
    </div>
  </section>;
}
