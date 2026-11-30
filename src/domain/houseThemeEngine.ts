import { resolveBracketFixtures } from './bracketEngine';
import {
  buildSupabaseRankingTables,
  type StudentRankingRecord,
} from './supabaseRankingMapper';
import type {
  AthleteEntry,
  BracketFixture,
  ComputedStandings,
  EventResult,
  House,
  HouseId,
  ResolvedFixture,
  ScoringSchemeConfig,
  SportEvent,
} from './types';

export interface HouseThemePalette {
  houseId: HouseId;
  houseName: string;
  colourName: string;
  primaryHex: string;
  primaryHoverHex: string;
  accentTextHex: string;
  pageBgHex: string;
  headerBgHex: string;
  cardTintHex: string;
  borderHex: string;
  badgeBgHex: string;
  badgeTextHex: string;
  rippleHex: string;
}

export interface HouseEventParticipationSummary {
  event: SportEvent;
  participants: AthleteEntry[];
  results: EventResult[];
}

export interface HouseProfileStats {
  house: House;
  theme: HouseThemePalette;
  championshipRank: number;
  isJointChampionshipRank: boolean;
  medalRank: number;
  isJointMedalRank: boolean;
  totalPoints: number;
  individualPoints: number;
  badmintonPoints: number;
  relayPoints: number;
  teamPoints: number;
  gold: number;
  silver: number;
  bronze: number;
  totalMedals: number;
  totalParticipants: number;
  approvedParticipantsCount: number;
  demoParticipantsCount: number;
  boysCount: number;
  girlsCount: number;
  distinctEventsEnteredCount: number;
  athleticsEventsEnteredCount: number;
  teamSportsEventsEnteredCount: number;
  participants: StudentRankingRecord[];
  eventsParticipated: HouseEventParticipationSummary[];
  knockoutFixtures: ResolvedFixture[];
  publishedResults: EventResult[];
}

const HOUSE_THEME_PALETTES: Record<HouseId, HouseThemePalette> = {
  'group-a': {
    houseId: 'group-a',
    houseName: 'PATRIOT',
    colourName: 'Burgundy',
    primaryHex: '#7C1D26',
    primaryHoverHex: '#5E141B',
    accentTextHex: '#FFFFFF',
    pageBgHex: '#FAF1F2',
    headerBgHex: '#FDF7F8',
    cardTintHex: '#FDF2F3',
    borderHex: '#E5B8BD',
    badgeBgHex: '#7C1D26',
    badgeTextHex: '#FFFFFF',
    rippleHex: '#7C1D26',
  },
  'group-b': {
    houseId: 'group-b',
    houseName: 'EMIZANO',
    colourName: 'Off-white & Warm Bronze',
    primaryHex: '#4A3828',
    primaryHoverHex: '#35271B',
    accentTextHex: '#FFFFFF',
    pageBgHex: '#F3EFE6',
    headerBgHex: '#FAF8F3',
    cardTintHex: '#F9F7F3',
    borderHex: '#D5CBB8',
    badgeBgHex: '#EAE5DC',
    badgeTextHex: '#2C221E',
    rippleHex: '#8C6D4F',
  },
  'group-c': {
    houseId: 'group-c',
    houseName: 'ROZARIO',
    colourName: 'Royal Blue',
    primaryHex: '#173EA5',
    primaryHoverHex: '#102D7A',
    accentTextHex: '#FFFFFF',
    pageBgHex: '#EEF3FF',
    headerBgHex: '#F6F9FF',
    cardTintHex: '#EFF4FF',
    borderHex: '#B8CCF8',
    badgeBgHex: '#173EA5',
    badgeTextHex: '#FFFFFF',
    rippleHex: '#173EA5',
  },
  'group-d': {
    houseId: 'group-d',
    houseName: 'CATALONIA',
    colourName: 'Forest Green',
    primaryHex: '#146336',
    primaryHoverHex: '#0E4827',
    accentTextHex: '#FFFFFF',
    pageBgHex: '#EEF8F2',
    headerBgHex: '#F6FCF8',
    cardTintHex: '#F0F9F4',
    borderHex: '#B4DFC4',
    badgeBgHex: '#146336',
    badgeTextHex: '#FFFFFF',
    rippleHex: '#146336',
  },
};

export function getHouseThemePalette(houseId: HouseId): HouseThemePalette {
  return HOUSE_THEME_PALETTES[houseId] ?? HOUSE_THEME_PALETTES['group-a'];
}

export function computeHouseProfileStats(params: {
  houseId: HouseId;
  houses: House[];
  events: SportEvent[];
  entries: AthleteEntry[];
  publishedResults: EventResult[];
  fixtures: BracketFixture[];
  standings: ComputedStandings;
  scoringConfig?: ScoringSchemeConfig;
}): HouseProfileStats {
  const {
    houseId,
    houses,
    events,
    entries,
    publishedResults,
    fixtures,
    standings,
    scoringConfig,
  } = params;

  const house = houses.find((h) => h.id === houseId) ?? houses[0];
  const theme = getHouseThemePalette(house.id);

  const champRow = standings.championshipTable.find(
    (r) => r.houseId === house.id,
  );
  const medalRow = standings.medalTable.find((r) => r.houseId === house.id);

  const houseEntries = entries.filter((e) => e.houseId === house.id);
  const boysCount = houseEntries.filter(
    (e) => e.genderCategory === 'Boys',
  ).length;
  const girlsCount = houseEntries.filter(
    (e) => e.genderCategory === 'Girls',
  ).length;
  const approvedParticipantsCount = houseEntries.filter(
    (e) => e.approved && !e.isDemo,
  ).length;
  const demoParticipantsCount = houseEntries.filter((e) => e.isDemo).length;

  const rankingTables = buildSupabaseRankingTables({
    houses,
    events,
    entries,
    results: publishedResults,
    scoringConfig,
    includeDemoInPoints: false,
  });

  const participants = rankingTables.studentRankings.filter(
    (s) => s.house_id === house.id,
  );

  const housePublishedResults = publishedResults.filter(
    (r) => r.house_id === house.id,
  );

  // Events in which this house has either registered participants or published results
  const enteredEventIds = new Set<string>();
  for (const entry of houseEntries) {
    for (const evId of entry.eventIds) {
      enteredEventIds.add(evId);
    }
  }
  for (const res of housePublishedResults) {
    enteredEventIds.add(res.event_id);
  }

  const eventsParticipated: HouseEventParticipationSummary[] = events
    .filter((ev) => enteredEventIds.has(ev.event_id))
    .map((ev) => ({
      event: ev,
      participants: houseEntries.filter((e) => e.eventIds.includes(ev.event_id)),
      results: housePublishedResults
        .filter((r) => r.event_id === ev.event_id)
        .sort((a, b) => (a.position ?? 99) - (b.position ?? 99)),
    }));

  const athleticsEventsEnteredCount = eventsParticipated.filter(
    (item) => item.event.category === 'Athletics',
  ).length;
  const teamSportsEventsEnteredCount = eventsParticipated.filter(
    (item) => item.event.category === 'Team Sports',
  ).length;

  const resolvedFootball = resolveBracketFixtures(
    fixtures.filter((f) => f.sport === 'football'),
    houses,
  );
  const resolvedCricket = resolveBracketFixtures(
    fixtures.filter((f) => f.sport === 'cricket'),
    houses,
  );
  const knockoutFixtures = [...resolvedFootball, ...resolvedCricket].filter(
    (m) => m.homeHouseId === house.id || m.awayHouseId === house.id,
  );

  return {
    house,
    theme,
    championshipRank: champRow?.rank ?? 1,
    isJointChampionshipRank: champRow?.isJointRank ?? false,
    medalRank: medalRow?.rank ?? 1,
    isJointMedalRank: medalRow?.isJointRank ?? false,
    totalPoints: champRow?.totalPoints ?? 0,
    individualPoints: champRow?.breakdown.individual ?? 0,
    badmintonPoints: champRow?.breakdown.badminton ?? 0,
    relayPoints: champRow?.breakdown.relay ?? 0,
    teamPoints: champRow?.breakdown.team ?? 0,
    gold: champRow?.gold ?? 0,
    silver: champRow?.silver ?? 0,
    bronze: champRow?.bronze ?? 0,
    totalMedals: champRow?.totalMedals ?? 0,
    totalParticipants: houseEntries.length,
    approvedParticipantsCount,
    demoParticipantsCount,
    boysCount,
    girlsCount,
    distinctEventsEnteredCount: eventsParticipated.length,
    athleticsEventsEnteredCount,
    teamSportsEventsEnteredCount,
    participants,
    eventsParticipated,
    knockoutFixtures,
    publishedResults: housePublishedResults,
  };
}
