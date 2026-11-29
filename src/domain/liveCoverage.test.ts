import test from 'node:test';
import assert from 'node:assert/strict';
import { getLiveCoverageSummary } from './liveCoverage';
import {
  OFFICIAL_EVENTS,
  OFFICIAL_FIXTURES,
  OFFICIAL_HOUSES,
} from './officialSeed';

test('getLiveCoverageSummary reports zero live items when all events and fixtures are scheduled', () => {
  const summary = getLiveCoverageSummary({
    events: OFFICIAL_EVENTS,
    fixtures: OFFICIAL_FIXTURES,
    houses: OFFICIAL_HOUSES,
  });

  assert.equal(summary.isAnyLive, false);
  assert.equal(summary.totalLiveCount, 0);
  assert.equal(summary.liveEvents.length, 0);
  assert.equal(summary.liveFixtures.length, 0);
  assert.ok(summary.upcomingEvents.length > 0);
  assert.ok(summary.upcomingFixtures.length > 0);
});

test('getLiveCoverageSummary captures active live events and fixtures cleanly', () => {
  const eventsCopy = OFFICIAL_EVENTS.map((ev, idx) =>
    idx === 0 ? { ...ev, status: 'live' as const } : ev,
  );
  const fixturesCopy = OFFICIAL_FIXTURES.map((fx) =>
    fx.match_id === 'F01'
      ? { ...fx, status: 'live' as const, home_score: '2', away_score: '1' }
      : fx,
  );

  const summary = getLiveCoverageSummary({
    events: eventsCopy,
    fixtures: fixturesCopy,
    houses: OFFICIAL_HOUSES,
  });

  assert.equal(summary.isAnyLive, true);
  assert.equal(summary.totalLiveCount, 2);
  assert.equal(summary.liveEvents.length, 1);
  assert.equal(summary.liveFixtures.length, 1);
  assert.equal(summary.liveFixtures[0].homeDisplayName, 'PATRIOT');
  assert.equal(summary.liveFixtures[0].awayDisplayName, 'CATALONIA');
  assert.equal(summary.liveFixtures[0].home_score, '2');
});
