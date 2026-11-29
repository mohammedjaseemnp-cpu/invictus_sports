import type {
  AthleteEntry,
  BracketFixture,
  House,
  HouseCode,
  HouseId,
  ResolvedFixture,
  SportEvent,
} from './types';

const CODE_TO_HOUSE_ID: Record<HouseCode, HouseId> = {
  A: 'group-a',
  B: 'group-b',
  C: 'group-c',
  D: 'group-d',
};

/**
 * Resolves single-elimination + third-place playoff fixture slots (e.g. "A", "WINNER:F01", "LOSER:F02")
 * based on approved/completed semifinal outcomes.
 */
export function resolveBracketFixtures(
  fixtures: BracketFixture[],
  houses: House[],
): ResolvedFixture[] {
  const houseMap = new Map<HouseId, House>(houses.map((h) => [h.id, h]));
  const sorted = [...fixtures].sort((a, b) => a.display_order - b.display_order);
  const resolvedMap = new Map<string, ResolvedFixture>();

  const resolveSlot = (
    source: string,
  ): { houseId: HouseId | null; displayName: string } => {
    if (source in CODE_TO_HOUSE_ID) {
      const hid = CODE_TO_HOUSE_ID[source as HouseCode];
      const house = houseMap.get(hid);
      return {
        houseId: hid,
        displayName: house ? house.name : source,
      };
    }

    if (source.startsWith('WINNER:') || source.startsWith('LOSER:')) {
      const [kind, refMatchId] = source.split(':');
      const refMatch = resolvedMap.get(refMatchId);
      if (
        refMatch &&
        refMatch.status === 'completed' &&
        refMatch.winner_house_id &&
        refMatch.homeHouseId &&
        refMatch.awayHouseId
      ) {
        const winnerId = refMatch.winner_house_id;
        const loserId =
          winnerId === refMatch.homeHouseId
            ? refMatch.awayHouseId
            : refMatch.homeHouseId;
        const targetId = kind === 'WINNER' ? winnerId : loserId;
        const targetHouse = houseMap.get(targetId);
        return {
          houseId: targetId,
          displayName: targetHouse ? targetHouse.name : source,
        };
      }
      return {
        houseId: null,
        displayName:
          kind === 'WINNER' ? `Winner of ${refMatchId}` : `Loser of ${refMatchId}`,
      };
    }

    return { houseId: null, displayName: source };
  };

  for (const fixture of sorted) {
    const home = resolveSlot(fixture.home_source);
    const away = resolveSlot(fixture.away_source);
    resolvedMap.set(fixture.match_id, {
      ...fixture,
      homeHouseId: home.houseId,
      awayHouseId: away.houseId,
      homeDisplayName: home.displayName,
      awayDisplayName: away.displayName,
    });
  }

  return Array.from(resolvedMap.values());
}

/**
 * Derives official 1st/2nd/3rd/4th final tournament placements ONLY when both the Final
 * and Third-Place Playoff are completed and approved (never guesses 3rd place from incomplete brackets).
 */
export function deriveTournamentFinalPlacements(
  sportFixtures: BracketFixture[],
  houses: House[],
): {
  complete: boolean;
  placements: Array<{ position: 1 | 2 | 3 | 4; houseId: HouseId; houseName: string }>;
} {
  const resolved = resolveBracketFixtures(sportFixtures, houses);
  const finalMatch = resolved.find((f) => f.round === 'final');
  const thirdMatch = resolved.find((f) => f.round === 'third_place');

  if (
    !finalMatch ||
    !thirdMatch ||
    !finalMatch.approved ||
    !thirdMatch.approved ||
    !finalMatch.winner_house_id ||
    !thirdMatch.winner_house_id ||
    !finalMatch.homeHouseId ||
    !finalMatch.awayHouseId ||
    !thirdMatch.homeHouseId ||
    !thirdMatch.awayHouseId
  ) {
    return { complete: false, placements: [] };
  }

  const houseName = (id: HouseId) =>
    houses.find((h) => h.id === id)?.name ?? id;

  const first = finalMatch.winner_house_id;
  const second =
    first === finalMatch.homeHouseId
      ? finalMatch.awayHouseId
      : finalMatch.homeHouseId;
  const third = thirdMatch.winner_house_id;
  const fourth =
    third === thirdMatch.homeHouseId
      ? thirdMatch.awayHouseId
      : thirdMatch.homeHouseId;

  return {
    complete: true,
    placements: [
      { position: 1, houseId: first, houseName: houseName(first) },
      { position: 2, houseId: second, houseName: houseName(second) },
      { position: 3, houseId: third, houseName: houseName(third) },
      { position: 4, houseId: fourth, houseName: houseName(fourth) },
    ],
  };
}

export interface EligibilityIssue {
  code: 'DUPLICATE_ENTRY' | 'GENDER_MISMATCH' | 'SQUAD_OVER_LIMIT' | 'SQUAD_UNDER_LIMIT';
  severity: 'error' | 'warning';
  message: string;
  eventId?: string;
  houseId?: HouseId;
  entryId?: string;
}

/**
 * Validates athlete registrations & team squads against official Invictus 2.0 rules:
 * - Flags duplicate entries (same name + house + event)
 * - Flags gender category mismatch between athlete and entered event
 * - Flags squad limits for Football (10-12), Cricket (10-12), and Badminton per-gender squad (3-5)
 */
export function validateEntriesEligibility(
  entries: AthleteEntry[],
  events: SportEvent[],
  houses: House[],
): EligibilityIssue[] {
  const issues: EligibilityIssue[] = [];
  const eventMap = new Map(events.map((e) => [e.event_id, e]));
  const houseMap = new Map(houses.map((h) => [h.id, h]));

  const seenKey = new Set<string>();

  // Count non-demo (or all provided) entries per house per event for squad bounds
  const countsByEventHouse = new Map<string, number>();

  for (const entry of entries) {
    const normalizedName = entry.displayName.trim().toLowerCase();

    for (const eventId of entry.eventIds) {
      const ev = eventMap.get(eventId);
      if (!ev) continue;

      const dupKey = `${normalizedName}|${entry.houseId}|${eventId}`;
      if (seenKey.has(dupKey)) {
        issues.push({
          code: 'DUPLICATE_ENTRY',
          severity: 'error',
          message: `Duplicate registration detected: ${entry.displayName} is entered more than once in ${ev.event_name} (${ev.gender_group}).`,
          eventId,
          houseId: entry.houseId,
          entryId: entry.id,
        });
      } else {
        seenKey.add(dupKey);
      }

      if (ev.gender_group !== 'Mixed' && entry.genderCategory !== ev.gender_group) {
        issues.push({
          code: 'GENDER_MISMATCH',
          severity: 'error',
          message: `Gender mismatch: ${entry.displayName} (${entry.genderCategory}) entered in ${ev.event_name} (${ev.gender_group}).`,
          eventId,
          houseId: entry.houseId,
          entryId: entry.id,
        });
      }

      if (!entry.isDemo) {
        const countKey = `${eventId}|${entry.houseId}`;
        countsByEventHouse.set(countKey, (countsByEventHouse.get(countKey) ?? 0) + 1);
      }
    }
  }

  for (const [key, count] of countsByEventHouse.entries()) {
    const [eventId, houseId] = key.split('|') as [string, HouseId];
    const ev = eventMap.get(eventId);
    const house = houseMap.get(houseId);
    if (!ev || !house) continue;

    if (ev.maxParticipants !== null && count > ev.maxParticipants) {
      issues.push({
        code: 'SQUAD_OVER_LIMIT',
        severity: 'error',
        message: `${house.name} has ${count} registered players in ${ev.event_name}, exceeding the maximum of ${ev.maxParticipants}.`,
        eventId,
        houseId,
      });
    }
    if (ev.minParticipants !== null && count > 0 && count < ev.minParticipants) {
      issues.push({
        code: 'SQUAD_UNDER_LIMIT',
        severity: 'warning',
        message: `${house.name} has ${count} registered players in ${ev.event_name} (minimum squad size is ${ev.minParticipants}).`,
        eventId,
        houseId,
      });
    }
  }

  return issues;
}
