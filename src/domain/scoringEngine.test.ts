import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateEventPoints,
  computeStandings,
  formatPoints,
  getBasePositionPoints,
} from './scoringEngine';
import {
  CONFIRMED_SCORING_CONFIG,
  OFFICIAL_EVENTS,
  OFFICIAL_HOUSES,
} from './officialSeed';
import type { EventResult } from './types';

function makeResult(overrides: Partial<EventResult>): EventResult {
  return {
    result_id: 'R-TEST',
    event_id: 'ath-boys-01',
    house_id: 'group-a',
    competitor_or_team: 'Athlete 1',
    position: 1,
    performance: '11.50s',
    result_type: 'time',
    result_status: 'FINISHED',
    workflow_status: 'published',
    approved: true,
    scoring_eligible: true,
    medal_award: 'gold',
    revision: 1,
    approved_at: '2026-12-09T12:00:00+05:30',
    isDemo: false,
    reviewHistory: [],
    ...overrides,
  };
}

test('base scoring schedule matches confirmed Invictus 2.0 v2.0 rules', () => {
  // Individual: 10 / 6 / 4 / 0
  assert.equal(getBasePositionPoints('individual', 1), 10);
  assert.equal(getBasePositionPoints('individual', 2), 6);
  assert.equal(getBasePositionPoints('individual', 3), 4);
  assert.equal(getBasePositionPoints('individual', 4), 0);
  assert.equal(getBasePositionPoints('individual', 5), 0);

  // Badminton (all formats): 10 / 6 / 4 / 0 (NOT 20 / 12 / 8 / 0)
  assert.equal(getBasePositionPoints('badminton', 1), 10);
  assert.equal(getBasePositionPoints('badminton', 2), 6);
  assert.equal(getBasePositionPoints('badminton', 3), 4);
  assert.equal(getBasePositionPoints('badminton', 4), 0);

  // Relay: 15 / 9 / 6 / 0
  assert.equal(getBasePositionPoints('relay', 1), 15);
  assert.equal(getBasePositionPoints('relay', 2), 9);
  assert.equal(getBasePositionPoints('relay', 3), 6);
  assert.equal(getBasePositionPoints('relay', 4), 0);

  // Other Team Sports: 20 / 12 / 8 / 0
  assert.equal(getBasePositionPoints('team', 1), 20);
  assert.equal(getBasePositionPoints('team', 2), 12);
  assert.equal(getBasePositionPoints('team', 3), 8);
  assert.equal(getBasePositionPoints('team', 4), 0);
});

test('same house athletes finishing 1st and 2nd in an individual event earn cumulative 16 points', () => {
  const results: EventResult[] = [
    makeResult({
      result_id: 'R1',
      event_id: 'ath-boys-01',
      house_id: 'group-a',
      competitor_or_team: 'Runner A1',
      position: 1,
      medal_award: 'gold',
    }),
    makeResult({
      result_id: 'R2',
      event_id: 'ath-boys-01',
      house_id: 'group-a',
      competitor_or_team: 'Runner A2',
      position: 2,
      medal_award: 'silver',
    }),
    makeResult({
      result_id: 'R3',
      event_id: 'ath-boys-01',
      house_id: 'group-b',
      competitor_or_team: 'Runner B1',
      position: 3,
      medal_award: 'bronze',
    }),
  ];

  const standings = computeStandings(OFFICIAL_HOUSES, OFFICIAL_EVENTS, results);
  const patriot = standings.championshipTable.find((h) => h.houseId === 'group-a')!;
  const emizano = standings.championshipTable.find((h) => h.houseId === 'group-b')!;

  assert.equal(patriot.totalPoints, 16);
  assert.equal(patriot.gold, 1);
  assert.equal(patriot.silver, 1);
  assert.equal(emizano.totalPoints, 4);
  assert.equal(emizano.bronze, 1);
});

test('ties split occupied position points equally without premature rounding', () => {
  // Two-way tie for individual 1st: (10 + 6) / 2 = 8 each; next rank is 3rd with 4
  const indivEvent = OFFICIAL_EVENTS.find((e) => e.event_id === 'ath-boys-08')!;
  const indivTies: EventResult[] = [
    makeResult({ result_id: 'T1', event_id: 'ath-boys-08', house_id: 'group-a', position: 1, medal_award: 'gold' }),
    makeResult({ result_id: 'T2', event_id: 'ath-boys-08', house_id: 'group-c', position: 1, medal_award: 'gold' }),
    makeResult({ result_id: 'T3', event_id: 'ath-boys-08', house_id: 'group-d', position: 3, medal_award: 'bronze' }),
  ];
  const indivPoints = calculateEventPoints(indivEvent, indivTies);
  assert.equal(indivPoints.get('T1'), 8);
  assert.equal(indivPoints.get('T2'), 8);
  assert.equal(indivPoints.get('T3'), 4);

  // Two-way tie for relay 2nd: (9 + 6) / 2 = 7.5 each
  const relayEvent = OFFICIAL_EVENTS.find((e) => e.event_id === 'ath-boys-06')!;
  const relayTies: EventResult[] = [
    makeResult({ result_id: 'RT1', event_id: 'ath-boys-06', house_id: 'group-a', position: 1, medal_award: 'gold' }),
    makeResult({ result_id: 'RT2', event_id: 'ath-boys-06', house_id: 'group-b', position: 2, medal_award: 'silver' }),
    makeResult({ result_id: 'RT3', event_id: 'ath-boys-06', house_id: 'group-c', position: 2, medal_award: 'silver' }),
  ];
  const relayPoints = calculateEventPoints(relayEvent, relayTies);
  assert.equal(relayPoints.get('RT1'), 15);
  assert.equal(relayPoints.get('RT2'), 7.5);
  assert.equal(relayPoints.get('RT3'), 7.5);
  assert.equal(formatPoints(7.5), '7.5');

  // Two-way tie for team 3rd: (8 + 0) / 2 = 4 each
  const teamEvent = OFFICIAL_EVENTS.find((e) => e.event_id === 'sport-boys-17')!;
  const teamTies: EventResult[] = [
    makeResult({ result_id: 'FT3A', event_id: 'sport-boys-17', house_id: 'group-b', position: 3, medal_award: 'bronze' }),
    makeResult({ result_id: 'FT3B', event_id: 'sport-boys-17', house_id: 'group-d', position: 3, medal_award: 'bronze' }),
  ];
  const teamPoints = calculateEventPoints(teamEvent, teamTies);
  assert.equal(teamPoints.get('FT3A'), 4);
  assert.equal(teamPoints.get('FT3B'), 4);
});

test('badminton doubles uses 10/6/4/0 (never 20/12/8/0) and football uses 20/12/8/0', () => {
  const results: EventResult[] = [
    makeResult({
      result_id: 'BAD-1',
      event_id: 'sport-boys-20',
      house_id: 'group-b',
      competitor_or_team: 'EMIZANO Pair',
      position: 1,
      medal_award: 'gold',
    }),
    makeResult({
      result_id: 'FB-1',
      event_id: 'sport-boys-17',
      house_id: 'group-d',
      competitor_or_team: 'CATALONIA Football',
      position: 1,
      medal_award: 'gold',
    }),
  ];

  const standings = computeStandings(
    OFFICIAL_HOUSES,
    OFFICIAL_EVENTS,
    results,
    CONFIRMED_SCORING_CONFIG,
  );
  const emizano = standings.championshipTable.find((h) => h.houseId === 'group-b')!;
  const catalonia = standings.championshipTable.find((h) => h.houseId === 'group-d')!;

  assert.equal(emizano.totalPoints, 10);
  assert.equal(emizano.breakdown.badminton, 10);
  assert.equal(catalonia.totalPoints, 20);
  assert.equal(catalonia.breakdown.team, 20);
});

test('pending, unapproved, DQ/DNS/DNF, and demo results earn 0 official public points', () => {
  const results: EventResult[] = [
    makeResult({ result_id: 'P1', workflow_status: 'draft', approved: false }),
    makeResult({ result_id: 'P2', workflow_status: 'submitted', approved: false }),
    makeResult({ result_id: 'P3', workflow_status: 'verified', approved: false }),
    makeResult({ result_id: 'P4', result_status: 'DQ' }),
    makeResult({ result_id: 'P5', result_status: 'DNS' }),
    makeResult({ result_id: 'P6', result_status: 'DNF' }),
    makeResult({ result_id: 'P7', isDemo: true }),
  ];

  const standings = computeStandings(OFFICIAL_HOUSES, OFFICIAL_EVENTS, results);
  assert.equal(standings.totalApprovedPublishedResults, 0);
  for (const row of standings.championshipTable) {
    assert.equal(row.totalPoints, 0);
    assert.equal(row.totalMedals, 0);
  }
});

test('championship table ranks by points first while separate medal table ranks by gold first', () => {
  // House A wins Football (20 pts, 1 gold).
  // House C wins 2 individual events (10 + 10 = 20 pts, 2 golds) -> C beats A on tie-breaker (gold)!
  // House B takes 3 individual silvers + 1 individual bronze (6+6+6+4 = 22 pts, 0 golds) -> B leads Championship Points Table, while C leads Separate Medal Table!
  const results: EventResult[] = [
    makeResult({ result_id: 'M1', event_id: 'sport-boys-17', house_id: 'group-a', position: 1, medal_award: 'gold' }),
    makeResult({ result_id: 'M2', event_id: 'ath-boys-01', house_id: 'group-c', position: 1, medal_award: 'gold' }),
    makeResult({ result_id: 'M3', event_id: 'ath-boys-02', house_id: 'group-c', position: 1, medal_award: 'gold' }),
    makeResult({ result_id: 'M4', event_id: 'ath-boys-01', house_id: 'group-b', position: 2, medal_award: 'silver' }),
    makeResult({ result_id: 'M5', event_id: 'ath-boys-02', house_id: 'group-b', position: 2, medal_award: 'silver' }),
    makeResult({ result_id: 'M6', event_id: 'ath-boys-03', house_id: 'group-b', position: 2, medal_award: 'silver' }),
    makeResult({ result_id: 'M7', event_id: 'ath-boys-04', house_id: 'group-b', position: 3, medal_award: 'bronze' }),
  ];

  const standings = computeStandings(OFFICIAL_HOUSES, OFFICIAL_EVENTS, results);

  // Points table: EMIZANO (22 pts) -> ROZARIO (20 pts, 2G) -> PATRIOT (20 pts, 1G) -> CATALONIA (0 pts)
  assert.equal(standings.championshipTable[0].houseName, 'EMIZANO');
  assert.equal(standings.championshipTable[0].totalPoints, 22);
  assert.equal(standings.championshipTable[1].houseName, 'ROZARIO');
  assert.equal(standings.championshipTable[2].houseName, 'PATRIOT');

  // Medal table: ROZARIO (2G) -> PATRIOT (1G) -> EMIZANO (0G, 3S, 1B) -> CATALONIA (0)
  assert.equal(standings.medalTable[0].houseName, 'ROZARIO');
  assert.equal(standings.medalTable[1].houseName, 'PATRIOT');
  assert.equal(standings.medalTable[2].houseName, 'EMIZANO');
});
