import assert from 'node:assert/strict';
import test from 'node:test';
import {
  CONFIRMED_SCORING_CONFIG,
  OFFICIAL_EVENTS,
  OFFICIAL_HOUSES,
} from './officialSeed';
import {
  buildSupabaseRankingTables,
  SUPABASE_SETUP_SQL,
} from './supabaseRankingMapper';
import type { AthleteEntry, EventResult } from './types';

test('buildSupabaseRankingTables computes accurate student details, points, medals, and rankings', () => {
  const entries: AthleteEntry[] = [
    {
      id: 'ATH-101',
      displayName: 'Aarav Menon',
      houseId: 'group-a',
      genderCategory: 'Boys',
      eventIds: ['ath-boys-01', 'ath-boys-02'],
      squadRole: 'Track Captain',
      approved: true,
      isDemo: false,
    },
    {
      id: 'ATH-102',
      displayName: 'Rohan Nair',
      houseId: 'group-b',
      genderCategory: 'Boys',
      eventIds: ['ath-boys-01'],
      approved: true,
      isDemo: false,
    },
    {
      id: 'ATH-103',
      displayName: 'Diya Krishnan',
      houseId: 'group-c',
      genderCategory: 'Girls',
      eventIds: ['ath-girls-01'],
      approved: true,
      isDemo: false,
    },
  ];

  const results: EventResult[] = [
    {
      result_id: 'RES-1',
      event_id: 'ath-boys-01', // Boys 100m (individual: 10/6/4/0)
      house_id: 'group-a',
      participant_id: 'ATH-101',
      competitor_or_team: 'Aarav Menon',
      position: 1,
      performance: '11.12s',
      result_type: 'time',
      result_status: 'FINISHED',
      workflow_status: 'published',
      approved: true,
      scoring_eligible: true,
      medal_award: 'gold',
      revision: 1,
      approved_at: '2026-12-02T10:00:00Z',
      notes: null,
      isDemo: false,
      reviewHistory: [],
    },
    {
      result_id: 'RES-2',
      event_id: 'ath-boys-02', // Boys 200m (individual: 10/6/4/0)
      house_id: 'group-a',
      competitor_or_team: 'Aarav Menon', // matched by house + name
      position: 2,
      performance: '22.85s',
      result_type: 'time',
      result_status: 'FINISHED',
      workflow_status: 'published',
      approved: true,
      scoring_eligible: true,
      medal_award: 'silver',
      revision: 1,
      approved_at: '2026-12-02T11:00:00Z',
      notes: null,
      isDemo: false,
      reviewHistory: [],
    },
    {
      result_id: 'RES-3',
      event_id: 'ath-boys-01',
      house_id: 'group-b',
      competitor_or_team: 'Rohan Nair',
      position: 2,
      performance: '11.40s',
      result_type: 'time',
      result_status: 'FINISHED',
      workflow_status: 'published',
      approved: true,
      scoring_eligible: true,
      medal_award: 'silver',
      revision: 1,
      approved_at: '2026-12-02T10:00:00Z',
      notes: null,
      isDemo: false,
      reviewHistory: [],
    },
  ];

  const mapped = buildSupabaseRankingTables({
    houses: OFFICIAL_HOUSES,
    events: OFFICIAL_EVENTS,
    entries,
    results,
    scoringConfig: CONFIRMED_SCORING_CONFIG,
    nowIso: '2026-12-02T12:00:00Z',
  });

  // Check student rankings order: Aarav (16 pts, 1G 1S) -> Rohan (6 pts, 1S) -> Diya (0 pts)
  assert.equal(mapped.studentRankings.length, 3);
  const aarav = mapped.studentRankings[0];
  assert.equal(aarav.display_name, 'Aarav Menon');
  assert.equal(aarav.student_rank, 1);
  assert.equal(aarav.points_contributed, 16);
  assert.equal(aarav.medals_gold, 1);
  assert.equal(aarav.medals_silver, 1);
  assert.equal(aarav.best_position, 1);
  assert.equal(aarav.house_name, 'PATRIOT');

  const rohan = mapped.studentRankings[1];
  assert.equal(rohan.display_name, 'Rohan Nair');
  assert.equal(rohan.student_rank, 2);
  assert.equal(rohan.points_contributed, 6);
  assert.equal(rohan.medals_silver, 1);
  assert.equal(rohan.best_position, 2);

  const diya = mapped.studentRankings[2];
  assert.equal(diya.display_name, 'Diya Krishnan');
  assert.equal(diya.student_rank, 3);
  assert.equal(diya.points_contributed, 0);
  assert.equal(diya.best_position, null);

  // Check event rankings rows
  assert.equal(mapped.eventRankings.length, 3);
  assert.equal(mapped.eventRankings[0].points_awarded, 10);
  assert.equal(mapped.eventRankings[1].points_awarded, 6);

  // Check house standings rows
  assert.equal(mapped.houseStandings.length, 4);
  assert.equal(mapped.houseStandings[0].house_id, 'group-a');
  assert.equal(mapped.houseStandings[0].total_points, 16);
});

test('SUPABASE_SETUP_SQL includes all 4 required relational tables', () => {
  assert.ok(SUPABASE_SETUP_SQL.includes('invictus_store'));
  assert.ok(SUPABASE_SETUP_SQL.includes('invictus_student_entries'));
  assert.ok(SUPABASE_SETUP_SQL.includes('invictus_event_rankings'));
  assert.ok(SUPABASE_SETUP_SQL.includes('invictus_house_standings'));
});
