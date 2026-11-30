import assert from 'node:assert/strict';
import test from 'node:test';
import {
  computeHouseProfileStats,
  getHouseThemePalette,
} from './houseThemeEngine';
import {
  CONFIRMED_SCORING_CONFIG,
  OFFICIAL_EVENTS,
  OFFICIAL_FIXTURES,
  OFFICIAL_HOUSES,
} from './officialSeed';
import { computeStandings } from './scoringEngine';
import type { AthleteEntry, EventResult } from './types';

test('getHouseThemePalette returns distinct official palettes for all 4 houses', () => {
  const patriot = getHouseThemePalette('group-a');
  const emizano = getHouseThemePalette('group-b');
  const rozario = getHouseThemePalette('group-c');
  const catalonia = getHouseThemePalette('group-d');

  assert.equal(patriot.houseName, 'PATRIOT');
  assert.equal(patriot.primaryHex, '#7C1D26');
  assert.equal(emizano.houseName, 'EMIZANO');
  assert.equal(rozario.houseName, 'ROZARIO');
  assert.equal(rozario.primaryHex, '#173EA5');
  assert.equal(catalonia.houseName, 'CATALONIA');
  assert.equal(catalonia.primaryHex, '#146336');
});

test('computeHouseProfileStats aggregates house participant counts, events entered, fixtures, and points', () => {
  const sampleEntries: AthleteEntry[] = [
    {
      id: 'ATH-PAT-1',
      displayName: 'Aarav Menon',
      houseId: 'group-a',
      genderCategory: 'Boys',
      eventIds: ['ath-boys-01'],
      approved: true,
      isDemo: false,
    },
    {
      id: 'ATH-PAT-2',
      displayName: 'Meera Nair',
      houseId: 'group-a',
      genderCategory: 'Girls',
      eventIds: ['ath-girls-13'],
      approved: true,
      isDemo: false,
    },
  ];

  const sampleResults: EventResult[] = [
    {
      result_id: 'res-patriot-100m',
      event_id: 'ath-boys-01',
      house_id: 'group-a',
      participant_id: 'ATH-PAT-1',
      competitor_or_team: 'Aarav Menon',
      position: 1,
      performance: '11.15s',
      result_type: 'time',
      result_status: 'FINISHED',
      medal_award: 'gold',
      workflow_status: 'published',
      approved: true,
      approved_at: '2026-12-09T10:30:00Z',
      scoring_eligible: true,
      isDemo: false,
      notes: '',
      revision: 1,
      reviewHistory: [],
    },
  ];

  const standings = computeStandings(
    OFFICIAL_HOUSES,
    OFFICIAL_EVENTS,
    sampleResults,
    CONFIRMED_SCORING_CONFIG,
  );

  const profile = computeHouseProfileStats({
    houseId: 'group-a',
    houses: OFFICIAL_HOUSES,
    events: OFFICIAL_EVENTS,
    entries: sampleEntries,
    publishedResults: sampleResults,
    fixtures: OFFICIAL_FIXTURES,
    standings,
    scoringConfig: CONFIRMED_SCORING_CONFIG,
  });

  assert.equal(profile.house.name, 'PATRIOT');
  assert.equal(profile.totalPoints, 10);
  assert.equal(profile.gold, 1);
  assert.equal(profile.totalParticipants, 2);
  assert.equal(profile.boysCount, 1);
  assert.equal(profile.girlsCount, 1);
  assert.equal(profile.distinctEventsEnteredCount, 2);
  assert.ok(
    profile.knockoutFixtures.some(
      (f) => f.homeHouseId === 'group-a' || f.awayHouseId === 'group-a',
    ),
  );
});
