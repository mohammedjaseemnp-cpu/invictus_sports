import { CONFIRMED_SCORING_CONFIG } from './officialSeed';
import type {
  ComputedStandings,
  EventResult,
  EventScoreContribution,
  House,
  HouseId,
  HousePointsBreakdown,
  HouseStanding,
  ScoringCategory,
  ScoringSchemeConfig,
  SportEvent,
} from './types';

const UNSCORED_STATUSES = new Set([
  'DNS',
  'DNF',
  'DQ',
  'WITHDRAWN',
  'UNRANKED',
]);

/**
 * Returns the base points for an exact placement (1, 2, 3, or 4+) under the confirmed v2.0 scheme.
 * Note: Badminton singles, doubles, and team-format ALWAYS follow 10 / 6 / 4 / 0.
 */
export function getBasePositionPoints(
  scoringCategory: ScoringCategory,
  position: number,
  config: ScoringSchemeConfig = CONFIRMED_SCORING_CONFIG,
): number {
  if (!Number.isInteger(position) || position < 1) {
    return 0;
  }
  const scale = config.scoring[scoringCategory] ?? config.scoring.individual;
  if (position === 1) return scale['1'];
  if (position === 2) return scale['2'];
  if (position === 3) return scale['3'];
  return scale['4'];
}

/**
 * Determines whether a result is eligible to contribute to official public standings.
 * Strictly enforces:
 * - Published & approved
 * - Scoring eligible
 * - Non-demo (unless includeDemo explicitly requested for sandbox previews)
 * - Finished status (not DNS, DNF, DQ, WITHDRAWN, UNRANKED)
 * - Valid integer position >= 1
 */
export function isResultCountable(
  result: EventResult,
  event: SportEvent | undefined,
  options: { includeDemo?: boolean } = {},
): boolean {
  if (!event || !event.scored || event.status === 'canceled') return false;
  if (!options.includeDemo && result.isDemo) return false;
  if (result.workflow_status !== 'published' || !result.approved) return false;
  if (!result.scoring_eligible) return false;
  if (UNSCORED_STATUSES.has(result.result_status)) return false;
  if (result.position === null || !Number.isInteger(result.position) || result.position < 1) {
    return false;
  }
  return true;
}

/**
 * Computes exact points per result within a single event, respecting:
 * 1. Confirmed point schedules (Individual/Badminton 10/6/4/0, Relay 15/9/6/0, Team 20/12/8/0).
 * 2. Shared placing / tie splitting: splits sum of all occupied positions equally among tied entries
 *    without premature rounding (e.g. 2-way tie for 1st individual = (10+6)/2 = 8; 2-way tie for 2nd relay = (9+6)/2 = 7.5).
 * 3. Cumulative individual finishes per house (same house taking 1st and 2nd = 10 + 6 = 16).
 * 4. Relay & Team deduplication: each house counts at most ONE entry per relay/team event.
 */
export function calculateEventPoints(
  event: SportEvent,
  results: EventResult[],
  config: ScoringSchemeConfig = CONFIRMED_SCORING_CONFIG,
  options: { includeDemo?: boolean } = {},
): Map<string, number> {
  const awarded = new Map<string, number>();
  const countable = results.filter((r) => isResultCountable(r, event, options));
  if (countable.length === 0) return awarded;

  // For relay and team events, ensure a house is counted at most once per event (keeping best placing).
  let effectiveResults = countable;
  if (event.scoring_category === 'relay' || event.scoring_category === 'team') {
    const bestByHouse = new Map<HouseId, EventResult>();
    for (const res of countable) {
      const existing = bestByHouse.get(res.house_id);
      if (
        !existing ||
        (res.position ?? Infinity) < (existing.position ?? Infinity)
      ) {
        bestByHouse.set(res.house_id, res);
      }
    }
    effectiveResults = Array.from(bestByHouse.values());
  }

  // Group results by recorded position to detect ties accurately.
  const byPosition = new Map<number, EventResult[]>();
  for (const res of effectiveResults) {
    const pos = res.position as number;
    const bucket = byPosition.get(pos) ?? [];
    bucket.push(res);
    byPosition.set(pos, bucket);
  }

  for (const [startPos, tiedEntries] of byPosition.entries()) {
    const tieCount = tiedEntries.length;
    let totalOccupiedPoints = 0;
    for (let offset = 0; offset < tieCount; offset += 1) {
      totalOccupiedPoints += getBasePositionPoints(
        event.scoring_category,
        startPos + offset,
        config,
      );
    }
    const share = totalOccupiedPoints / tieCount;
    for (const entry of tiedEntries) {
      awarded.set(entry.result_id, share);
    }
  }

  return awarded;
}

/**
 * Formats championship points cleanly without premature rounding:
 * integers display as "16", decimals as "7.5" or up to 2 significant decimals.
 */
export function formatPoints(value: number): string {
  if (Number.isInteger(value)) return String(value);
  return Number(value.toFixed(2)).toString();
}

function assignRanks(
  rows: HouseStanding[],
  isTied: (a: HouseStanding, b: HouseStanding) => boolean,
): HouseStanding[] {
  const ranked: HouseStanding[] = rows.map((row) => ({ ...row }));
  for (let i = 0; i < ranked.length; i += 1) {
    if (i === 0) {
      ranked[i].rank = 1;
      ranked[i].isJointRank =
        ranked.length > 1 && isTied(ranked[0], ranked[1]);
    } else if (isTied(ranked[i], ranked[i - 1])) {
      ranked[i].rank = ranked[i - 1].rank;
      ranked[i].isJointRank = true;
      ranked[i - 1].isJointRank = true;
    } else {
      ranked[i].rank = i + 1;
      ranked[i].isJointRank =
        i + 1 < ranked.length && isTied(ranked[i], ranked[i + 1]);
    }
  }
  return ranked;
}

/**
 * Computes full official Championship Standings (ranked by Points -> Gold -> Silver -> Bronze),
 * Separate Medal Table (ranked by Gold -> Silver -> Bronze), and transparent Event-by-Event Breakdown.
 */
export function computeStandings(
  houses: House[],
  events: SportEvent[],
  results: EventResult[],
  config: ScoringSchemeConfig = CONFIRMED_SCORING_CONFIG,
  options: { includeDemo?: boolean } = {},
): ComputedStandings {
  const eventMap = new Map<string, SportEvent>(
    events.map((ev) => [ev.event_id, ev]),
  );

  const standingsByHouse = new Map<HouseId, HouseStanding>();
  for (const house of houses) {
    standingsByHouse.set(house.id, {
      rank: 1,
      isJointRank: false,
      houseId: house.id,
      houseName: house.name,
      group: house.group,
      colourName: house.colourName,
      brandHex: house.brandHex,
      logoAsset: house.logoAsset,
      totalPoints: 0,
      breakdown: {
        individual: 0,
        badminton: 0,
        relay: 0,
        team: 0,
      },
      gold: 0,
      silver: 0,
      bronze: 0,
      totalMedals: 0,
      scoringResultsCount: 0,
    });
  }

  // Group results by event_id
  const resultsByEvent = new Map<string, EventResult[]>();
  for (const res of results) {
    const list = resultsByEvent.get(res.event_id) ?? [];
    list.push(res);
    resultsByEvent.set(res.event_id, list);
  }

  const eventBreakdowns: EventScoreContribution[] = [];
  let totalApprovedPublishedResults = 0;

  for (const [eventId, eventResults] of resultsByEvent.entries()) {
    const event = eventMap.get(eventId);
    if (!event) continue;

    const countable = eventResults.filter((r) =>
      isResultCountable(r, event, options),
    );
    if (countable.length === 0) continue;

    const awardedPointsMap = calculateEventPoints(
      event,
      countable,
      config,
      options,
    );

    const pointsByHouse: Record<HouseId, number> = {
      'group-a': 0,
      'group-b': 0,
      'group-c': 0,
      'group-d': 0,
    };

    // Track team/relay medal deduplication so team/relay podiums award ONE house medal per event
    const countedTeamMedalKeys = new Set<string>();

    for (const res of countable) {
      const houseRow = standingsByHouse.get(res.house_id);
      if (!houseRow) continue;

      const pts = awardedPointsMap.get(res.result_id) ?? 0;
      const isTeamOrRelay =
        event.scoring_category === 'team' || event.scoring_category === 'relay';

      if (awardedPointsMap.has(res.result_id)) {
        totalApprovedPublishedResults += 1;
        houseRow.totalPoints += pts;
        houseRow.breakdown[event.scoring_category as keyof HousePointsBreakdown] +=
          pts;
        houseRow.scoringResultsCount += 1;
        pointsByHouse[res.house_id] += pts;
      }

      // Medals are explicitly stored on result.medal_award (never inferred solely from points).
      if (res.medal_award !== 'none') {
        const medalKey = `${event.event_id}:${res.house_id}:${res.medal_award}`;
        if (!isTeamOrRelay || !countedTeamMedalKeys.has(medalKey)) {
          if (isTeamOrRelay) countedTeamMedalKeys.add(medalKey);
          if (res.medal_award === 'gold') houseRow.gold += 1;
          else if (res.medal_award === 'silver') houseRow.silver += 1;
          else if (res.medal_award === 'bronze') houseRow.bronze += 1;
          houseRow.totalMedals += 1;
        }
      }
    }

    eventBreakdowns.push({
      eventId: event.event_id,
      eventName: event.displayName ?? event.event_name,
      genderGroup: event.gender_group,
      scoringCategory: event.scoring_category,
      pointsByHouse,
      resultCount: awardedPointsMap.size,
    });
  }

  const baseRows = Array.from(standingsByHouse.values());

  // 1. Overall House Championship Table: totalPoints DESC -> gold DESC -> silver DESC -> bronze DESC
  const sortedChampionship = [...baseRows].sort((a, b) => {
    if (b.totalPoints !== a.totalPoints) return b.totalPoints - a.totalPoints;
    if (b.gold !== a.gold) return b.gold - a.gold;
    if (b.silver !== a.silver) return b.silver - a.silver;
    if (b.bronze !== a.bronze) return b.bronze - a.bronze;
    return a.houseId.localeCompare(b.houseId);
  });

  const championshipTable = assignRanks(
    sortedChampionship,
    (a, b) =>
      a.totalPoints === b.totalPoints &&
      a.gold === b.gold &&
      a.silver === b.silver &&
      a.bronze === b.bronze,
  );

  // 2. Separate Medal Table: gold DESC -> silver DESC -> bronze DESC
  const sortedMedals = [...baseRows].sort((a, b) => {
    if (b.gold !== a.gold) return b.gold - a.gold;
    if (b.silver !== a.silver) return b.silver - a.silver;
    if (b.bronze !== a.bronze) return b.bronze - a.bronze;
    return a.houseId.localeCompare(b.houseId);
  });

  const medalTable = assignRanks(
    sortedMedals,
    (a, b) =>
      a.gold === b.gold && a.silver === b.silver && a.bronze === b.bronze,
  );

  return {
    championshipTable,
    medalTable,
    eventBreakdowns,
    totalApprovedPublishedResults,
    calculatedAt: new Date().toISOString(),
  };
}
