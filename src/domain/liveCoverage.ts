import { resolveBracketFixtures } from './bracketEngine';
import type {
  PublicBootstrapPayload,
  ResolvedFixture,
  SportEvent,
} from './types';

export interface LiveCoverageSummary {
  isAnyLive: boolean;
  totalLiveCount: number;
  liveEvents: SportEvent[];
  liveFixtures: ResolvedFixture[];
  upcomingEvents: SportEvent[];
  upcomingFixtures: ResolvedFixture[];
}

export function getLiveCoverageSummary(
  data: Pick<
    PublicBootstrapPayload,
    'events' | 'fixtures' | 'houses'
  >,
): LiveCoverageSummary {
  const liveEvents = data.events.filter((ev) => ev.status === 'live');

  const resolvedFootball = resolveBracketFixtures(
    data.fixtures.filter((f) => f.sport === 'football'),
    data.houses,
  );
  const resolvedCricket = resolveBracketFixtures(
    data.fixtures.filter((f) => f.sport === 'cricket'),
    data.houses,
  );
  const allResolvedFixtures = [...resolvedFootball, ...resolvedCricket];

  const liveFixtures = allResolvedFixtures.filter((f) => f.status === 'live');

  const upcomingEvents = data.events
    .filter((ev) => ev.status === 'scheduled')
    .slice()
    .sort((a, b) => {
      if (a.date !== b.date) return a.date.localeCompare(b.date);
      const timeA = a.startTime ?? '99:99';
      const timeB = b.startTime ?? '99:99';
      if (timeA !== timeB) return timeA.localeCompare(timeB);
      return a.event_name.localeCompare(b.event_name);
    })
    .slice(0, 6);

  const upcomingFixtures = allResolvedFixtures
    .filter((f) => f.status === 'scheduled')
    .slice(0, 4);

  const totalLiveCount = liveEvents.length + liveFixtures.length;

  return {
    isAnyLive: totalLiveCount > 0,
    totalLiveCount,
    liveEvents,
    liveFixtures,
    upcomingEvents,
    upcomingFixtures,
  };
}
