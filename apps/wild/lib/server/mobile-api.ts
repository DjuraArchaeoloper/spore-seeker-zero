import { isCanonicalSolanaAddress } from "@spore/shared/habitat";
import { HABITAT_IDS, isHabitat, type Habitat } from "../ecosystem.ts";
import { achievements, expeditionHabitat } from "../play.ts";
import {
  ATTRIBUTION, authenticated, bearer, failure, habitatInfo, limited, networkOf, problem, RARITY_WORDS, readJson, reply, sightingView,
  speciesView, unauthorized, within,
} from "./mobile.ts";
import { significantChange } from "../living.ts";
import { getSurvey, refreshEvolution } from "./provider.ts";
import { metricsAllowed } from "./security.ts";
import { getStore } from "./store.ts";
import { habitatOffer } from "./world.ts";

/**
 * /api/mobile/v1 handlers. The route files are thin wrappers; the logic lives here so contract tests can drive it with
 * plain Request objects. Contract: apps/wild/docs/MOBILE_API.md.
 */
type Defer = (task: () => Promise<void>) => void;
const COLLECTION_PAGE = 48;

/**
 * Guest starts allowed per network per 10 minutes. Raised from 10 in Run 3: a play-test table or a conference shares one
 * IP. Abuse protection stays layered: a per-install allowance (the app's random install id), the per-network one, and a
 * global ceiling.
 */
export const GUEST_LIMITS = { network: 40, install: 5, window: 10 * 60_000, globalPerMinute: 300 } as const;
const installPattern = /^[A-Za-z0-9_-]{16,64}$/;

/** POST session/guest — a guest explorer for a native client. No wallet, account or payment is needed to play. */
export async function guestSession(request: Request) {
  const now = Date.now();
  try {
    const store = await getStore();
    const network = networkOf(request);
    const install = request.headers.get("x-wild-install");
    const limits: [string, number, number][] = [
      [`mobile:guest:${network}`, GUEST_LIMITS.network, GUEST_LIMITS.window], ["mobile:guest:global", GUEST_LIMITS.globalPerMinute, 60_000],
    ];
    if (install && installPattern.test(install)) limits.unshift([`mobile:guest:install:${install}`, GUEST_LIMITS.install, GUEST_LIMITS.window]);
    if (!await within(store, limits, now)) return limited();
    const body = request.headers.get("content-type") ? await readJson(request) : {};
    const invite = typeof body?.invite === "string" ? body.invite : undefined;
    return reply(await store.mobileGuest(now, invite), 201);
  } catch (error) { return failure(error); }
}

/** POST session/revoke — the presented token stops working; the explorer and collection remain. */
export async function revokeSession(request: Request) {
  try {
    return await (await getStore()).revokeMobile(bearer(request), Date.now()) ? reply({ revoked: true }) : unauthorized();
  } catch (error) { return failure(error); }
}

/**
 * GET world — four habitats, what each offers now, when CoinGecko last observed it, and the explorer's progress.
 * Cached surveys are served while a bounded refresh runs after the response. When everything is older than 24 hours a
 * habitat still lists what was last seen, marked uncatchable, with that time.
 */
export async function world(request: Request, defer?: Defer) {
  try {
    const started = Date.now();
    const { store, actor } = await authenticated(request, started);
    const network = networkOf(request);
    if (!await within(store, [[`mobile:world:${actor?.id ?? network}`, 60, 60_000], [`mobile:world:network:${network}`, 240, 60_000]], started)) {
      return limited();
    }
    const surveys = await Promise.all(HABITAT_IDS.map((habitat) => getSurvey(habitat, defer)));
    const now = Date.now();
    const habitats = [];
    for (const survey of surveys) {
      const habitat: Habitat = survey.habitat;
      const offer = await habitatOffer(store, survey, now);
      const status: "live" | "cached" | "unavailable" = offer.status;
      const observedAt = offer.observedAt;
      const signals = offer.signals;
      const catchable = true;
      // Past 24 h nothing from CoinGecko is shown (API Terms s.6.1); the habitat only says when it was last seen.
      const lastSeenAt = signals.length ? null : (await store.lastSurvey(habitat))?.observedAt ?? null;
      const mints = signals.map(({ mint }) => mint);
      const details = await store.speciesMany(mints);
      const collected = new Set(await store.collectedMints(actor?.id, mints));
      const dailyMints = new Set(offer.expedition?.habitat === habitat ? offer.expedition.signals.map(({ mint }) => mint) : []);
      habitats.push({
        ...habitatInfo(habitat), status, observedAt, lastSeenAt,
        daily: expeditionHabitat(now) === habitat,
        sightings: signals.map((signal) => sightingView(signal, habitat, details.get(signal.mint), {
          collected: collected.has(signal.mint), daily: dailyMints.has(signal.mint),
          weekly: offer.weeklyTarget?.mint === signal.mint, catchable,
        }, observedAt, now)),
      });
    }
    return reply({
      servedAt: new Date(now).toISOString(), habitats,
      progress: await store.progress(actor?.id, now),
      attribution: ATTRIBUTION,
      notice: "Creatures are game characters. Catching one does not buy, sell or give you any token.",
    });
  } catch (error) { return failure(error); }
}

/** POST encounter/grant — the habitat must offer this mint now; returns a single-use grant. */
export async function grant(request: Request) {
  const now = Date.now();
  try {
    const { store, token, actor } = await authenticated(request, now);
    if (!actor) return unauthorized();
    const body = await readJson(request);
    if (!body || !isHabitat(body.habitat) || !isCanonicalSolanaAddress(body.mint)) {
      return problem("invalid_request", "Send { habitat, mint } with a known habitat and a Solana mint.", 400);
    }
    if (!await within(store, [[`mobile:grant:${actor.id}`, 30, 60_000], [`mobile:grant:network:${networkOf(request)}`, 180, 60_000]], now)) {
      return limited();
    }
    const issued = await store.issueGrant(token, body.habitat, body.mint, now);
    const detail = await store.species(body.mint);
    return reply({ ...issued, species: detail ? speciesView(detail, body.habitat) : null }, 201);
  } catch (error) { return failure(error); }
}

/**
 * POST encounter/capture — consumes the grant and records the catch atomically: one collection entry per explorer and
 * species, one world-first per species, route and expedition credit at most once. Replays fail.
 */
export async function capture(request: Request) {
  const now = Date.now();
  try {
    const { store, token, actor } = await authenticated(request, now);
    if (!actor) return unauthorized();
    const body = await readJson(request);
    if (!body || typeof body.grant !== "string") return problem("invalid_request", "Send { grant } from an open encounter.", 400);
    if (!await within(store, [[`mobile:capture:${actor.id}`, 8, 10_000], [`mobile:capture:network:${networkOf(request)}`, 120, 60_000]], now)) {
      return limited();
    }
    const caught = await store.captureGrant(token, body.grant, now, metricsAllowed(request.headers));
    const view = speciesView(caught.detail, caught.discovery.habitat);
    return reply({
      species: view, rarityWords: RARITY_WORDS[view.rarity], source: caught.source,
      newCollection: caught.newCollection,
      newDiscovery: caught.newDiscovery ?? false,
      worldFirst: caught.discovery.first,
      firstDiscovery: { handle: caught.first.handle, habitat: caught.first.habitat, discoveredAt: caught.first.discoveredAt },
      habitat: caught.discovery.habitat,
      progress: caught.progress,
      attribution: ATTRIBUTION,
    });
  } catch (error) { return failure(error); }
}

/** GET collection?page=N */
export async function collection(request: Request) {
  const now = Date.now();
  try {
    const { store, actor } = await authenticated(request, now);
    if (!actor) return unauthorized();
    if (!await within(store, [[`mobile:read:${actor.id}`, 120, 60_000]], now)) return limited();
    const raw = new URL(request.url).searchParams.get("page") ?? "1";
    const page = /^\d{1,5}$/.test(raw) ? Math.max(1, Number(raw)) : 1;
    const items = await store.mobileCollection(actor.id, COLLECTION_PAGE + 1, (page - 1) * COLLECTION_PAGE);
    const { total } = await store.guideProgress(actor.id, []);
    return reply({
      page, more: items.length > COLLECTION_PAGE, catalogue: total,
      collected: (await store.progress(actor.id, now)).total,
      items: items.slice(0, COLLECTION_PAGE).map((item) => ({ ...speciesView(item.detail, item.habitat), collectedAt: item.collectedAt,
        first: item.first, habitat: item.habitat, favorite: item.favorite })),
      attribution: ATTRIBUTION,
    });
  } catch (error) { return failure(error); }
}

/** GET species/:mint — identity, latest observation, change against an earlier one, first finder. */
export async function species(request: Request, mint: string) {
  const now = Date.now();
  try {
    if (!isCanonicalSolanaAddress(mint)) return problem("invalid_mint", "That is not a Solana mint address.", 400);
    const { store, actor } = await authenticated(request, now);
    if (!await within(store, [[`mobile:species:${actor?.id ?? networkOf(request)}`, 60, 60_000]], now)) return limited();
    const detail = await store.species(mint);
    if (!detail) return problem("unknown_species", "WILD has not seen this token in any habitat yet.", 404);
    const first = await store.first(mint);
    const evolution = await refreshEvolution(mint);
    const collected = actor ? (await store.collectedMints(actor.id, [mint])).length === 1 : false;
    const since = actor && collected ? await store.sinceCaught(actor.id, mint, now) : null;
    const view = speciesView(detail, first?.habitat);
    return reply({
      species: view, rarityWords: RARITY_WORDS[view.rarity],
      habitat: first ? habitatInfo(first.habitat) : null,
      firstDiscovery: first ? { handle: first.handle, habitat: first.habitat, discoveredAt: first.discoveredAt } : null,
      evolution, collected,
      // Observed changes since you caught it, compared on the same pinned pool (retention: 7 days).
      sinceCaught: since ? { caughtAt: since.caughtAt, atCatch: since.atCatch, current: since.current,
        change: since.atCatch && since.current ? significantChange(since.current, since.atCatch) : null } : null,
      attribution: ATTRIBUTION,
    });
  } catch (error) { return failure(error); }
}

/** GET progress */
export async function progress(request: Request) {
  const now = Date.now();
  try {
    const { store, actor } = await authenticated(request, now);
    if (!actor) return unauthorized();
    if (!await within(store, [[`mobile:read:${actor.id}`, 120, 60_000]], now)) return limited();
    const summary = await store.progress(actor.id, now);
    const { total } = await store.guideProgress(actor.id, []);
    return reply({ progress: summary, catalogue: total, achievements: achievements(summary), explorer: { handle: actor.handle } });
  } catch (error) { return failure(error); }
}
