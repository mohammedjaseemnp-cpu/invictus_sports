import type {
  AthleteEntry,
  ComputedStandings,
  EventResult,
  House,
  HouseId,
  HouseStanding,
  MediaStory,
  SportEvent,
} from './types';

export type SlideshowFilterMode = 'all' | 'leaderboard' | 'teams' | 'achievements';

export interface HouseWinnerSpotlight {
  studentOrTeamName: string;
  eventName: string;
  position: number | null;
  medal: 'gold' | 'silver' | 'bronze' | 'none';
  performance: string;
}

export interface LeaderboardSlide {
  id: string;
  kind: 'leaderboard';
  label: string;
  championshipTable: HouseStanding[];
  totalApprovedPublishedResults: number;
}

export interface HouseTeamPointsSlide {
  id: string;
  kind: 'house-spotlight';
  label: string;
  house: House;
  standing: HouseStanding;
  registeredStudentsCount: number;
  eventsEnteredCount: number;
  prizeWinners: HouseWinnerSpotlight[];
  featuredSquadMembers: string[];
  latestHousePhoto: MediaStory | null;
}

export interface AchievementPhotoSlide {
  id: string;
  kind: 'achievement-photo';
  label: string;
  story: MediaStory;
  house: House | null;
  houseStanding: HouseStanding | null;
  studentDisplay: string;
  badgeDisplay: string;
  eventDisplay: string;
}

export type SlideshowDeckItem =
  | LeaderboardSlide
  | HouseTeamPointsSlide
  | AchievementPhotoSlide;

export interface BuildSlideshowDeckInput {
  houses: House[];
  standings: ComputedStandings;
  events: SportEvent[];
  entries: AthleteEntry[];
  publishedResults: EventResult[];
  mediaStories: MediaStory[];
}

export function buildChampionshipSlideshowDeck(
  input: BuildSlideshowDeckInput,
  filterMode: SlideshowFilterMode = 'all',
): SlideshowDeckItem[] {
  const {
    houses,
    standings,
    events,
    entries,
    publishedResults,
    mediaStories,
  } = input;

  const houseById = new Map<HouseId, House>(houses.map((h) => [h.id, h]));
  const standingByHouse = new Map<HouseId, HouseStanding>(
    standings.championshipTable.map((row) => [row.houseId, row]),
  );
  const eventById = new Map<string, SportEvent>(
    events.map((ev) => [ev.event_id, ev]),
  );

  const publishedSlideshowMedia = mediaStories.filter(
    (m) =>
      m.status === 'published' &&
      m.consentVerified &&
      m.featuredInSlideshow !== false,
  );

  // Sort media so photos with real uploaded imageUrl or studentName come first
  const sortedAchievementMedia = [...publishedSlideshowMedia].sort((a, b) => {
    const aHasImg = a.imageUrl ? 1 : 0;
    const bHasImg = b.imageUrl ? 1 : 0;
    if (aHasImg !== bHasImg) return bHasImg - aHasImg;
    const aHasStudent = a.studentName ? 1 : 0;
    const bHasStudent = b.studentName ? 1 : 0;
    if (aHasStudent !== bHasStudent) return bHasStudent - aHasStudent;
    return (b.publishedAt ?? '').localeCompare(a.publishedAt ?? '');
  });

  const leaderboardSlide: LeaderboardSlide = {
    id: 'slide-leaderboard-all',
    kind: 'leaderboard',
    label: 'Points Table',
    championshipTable: standings.championshipTable,
    totalApprovedPublishedResults: standings.totalApprovedPublishedResults,
  };

  const teamSlides: HouseTeamPointsSlide[] = standings.championshipTable.map(
    (row) => {
      const house = houseById.get(row.houseId) ?? houses[0];
      const houseEntries = entries.filter((e) => e.houseId === row.houseId);
      const uniqueEventIds = new Set<string>();
      for (const entry of houseEntries) {
        for (const evId of entry.eventIds) {
          uniqueEventIds.add(evId);
        }
      }

      const houseResults = publishedResults
        .filter(
          (r) =>
            r.house_id === row.houseId &&
            r.approved &&
            r.workflow_status === 'published',
        )
        .sort((a, b) => (a.position ?? 99) - (b.position ?? 99));

      const prizeWinners: HouseWinnerSpotlight[] = houseResults
        .slice(0, 3)
        .map((r) => {
          const ev = eventById.get(r.event_id);
          return {
            studentOrTeamName: r.competitor_or_team,
            eventName: ev
              ? `${ev.displayName ?? ev.event_name} (${ev.gender_group})`
              : r.event_id,
            position: r.position,
            medal: r.medal_award,
            performance: r.performance,
          };
        });

      const featuredSquadMembers = houseEntries
        .slice(0, 4)
        .map((e) =>
          e.squadRole ? `${e.displayName} (${e.squadRole})` : e.displayName,
        );

      const latestHousePhoto =
        sortedAchievementMedia.find(
          (m) => m.houseId === row.houseId && Boolean(m.imageUrl),
        ) ??
        sortedAchievementMedia.find((m) => m.houseId === row.houseId) ??
        null;

      return {
        id: `slide-house-${row.houseId}`,
        kind: 'house-spotlight',
        label: `${house.name} Points`,
        house,
        standing: row,
        registeredStudentsCount: houseEntries.length,
        eventsEnteredCount: uniqueEventIds.size,
        prizeWinners,
        featuredSquadMembers,
        latestHousePhoto,
      };
    },
  );

  const achievementSlides: AchievementPhotoSlide[] =
    sortedAchievementMedia.map((story) => {
      const house = story.houseId ? houseById.get(story.houseId) ?? null : null;
      const houseStanding = story.houseId
        ? standingByHouse.get(story.houseId) ?? null
        : null;

      return {
        id: `slide-achievement-${story.id}`,
        kind: 'achievement-photo',
        label: story.studentName
          ? `Winner: ${story.studentName}`
          : story.title.slice(0, 22),
        story,
        house,
        houseStanding,
        studentDisplay:
          story.studentName?.trim() ||
          (house ? `${house.name} House Achievement` : 'Invictus 2.0 Spotlight'),
        badgeDisplay:
          story.achievementBadge?.trim() ||
          (story.category === 'Ceremonies'
            ? 'Official Prize & Ceremony'
            : `${story.category} Highlight`),
        eventDisplay: story.eventName?.trim() || story.editionLabel,
      };
    });

  if (filterMode === 'leaderboard') {
    return [leaderboardSlide];
  }
  if (filterMode === 'teams') {
    return teamSlides;
  }
  if (filterMode === 'achievements') {
    return achievementSlides.length > 0 ? achievementSlides : [leaderboardSlide];
  }

  // Default 'all' mode: Leaderboard -> 4 House Team-Wise Points Slides -> Achievement Photo Slides
  return [leaderboardSlide, ...teamSlides, ...achievementSlides];
}
