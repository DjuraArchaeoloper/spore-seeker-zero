import Link from "next/link";
import { COINGECKO_ATTRIBUTION_URL } from "@spore/shared/habitat";
import { POLICY_VERSION } from "../../lib/policy";

export const dynamic = "force-dynamic";
export const metadata = { title: "Player terms and privacy", robots: { index: false, follow: true } };

export default function Policies() {
  const operator = process.env.WILD_OPERATOR_NAME || "The SPØR WILD operator";
  const contact = process.env.WILD_CONTACT_EMAIL;
  const metrics = process.env.WILD_METRICS_ENABLED === "1";
  return <main className="wrap registry policies">
    <p className="overline">SPØR WILD · {POLICY_VERSION}</p>
    <h1>Player terms <em>and privacy</em></h1>
    <section>
      <h2>Playing WILD</h2>
      <p>{operator} operates this browser game. Creatures and Journal records are in-game collectibles and confer no token ownership. Use your own account, keep your passphrase private, and avoid impersonation, abusive handles, or automated actions that unfairly change standings or disrupt the game.</p>
      <p>CoinGecko owns its API and supplies the pool data used by WILD. Use the game under the data restrictions in the linked terms. Do not sell, redistribute, scrape, or use WILD to offer access to CoinGecko’s data or API. Observations can be delayed, incomplete, or wrong and are for the game experience. {operator} is responsible for offering WILD. CoinGecko does not operate WILD or accept responsibility for a player’s use of it or for financial decisions.</p>
      <p><a href={COINGECKO_ATTRIBUTION_URL}>Data provided by CoinGecko</a> · <a href="https://www.coingecko.com/en/api_terms">CoinGecko API terms</a></p>
    </section>
    <section>
      <h2>Your expedition record</h2>
      <p>WILD stores a random session cookie, a short-lived field cookie, discoveries, Journal entries and expedition progress. Named accounts also store a public handle, a hashed passphrase and a policy acceptance record. Your named profile, collected species, discovery history, standings and spore trail are public. Guest discovery history appears without a public handle. A sanctuary stays private until you publish it, and you can withdraw its link in the editor.</p>
      <p>The game uses this information to restore your expedition, validate discoveries, prevent abuse, and display standings. Browser storage remembers your last habitat, sound preference and invitation. The server’s short-lived abuse limits use keyed network groups. It does not keep raw IP addresses in its application database.</p>
    </section>
    <section>
      <h2>Usage measurement</h2>
      {metrics ? <p>WILD counts first captures, return visits after a prior capture and successful copy actions for sharing. It uses the existing session and creates no analytics cookie. Counts are aggregated by UTC day, held for up to 90 days, and aren’t sent to an analytics company. Temporary records used to count an explorer once per day are pruned from the second day onward when measurement resumes. Global Privacy Control and Do Not Track signals skip these measurements.</p>
        : <p>Aggregate usage measurement is disabled on this instance.</p>}
      <p>Passphrases, session tokens, and guest identifiers are private. Operational access to the database and backups is restricted to the operator and its hosting providers.</p>
      {contact && <p>Contact <a href={`mailto:${contact}`}>{contact}</a> for privacy requests, public-content reports and account support.</p>}
    </section>
    <Link className="secondary" href="/">Return to the Wilds</Link>
  </main>;
}
