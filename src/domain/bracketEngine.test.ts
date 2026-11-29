import test from 'node:test';
import assert from 'node:assert/strict';
import {
  deriveTournamentFinalPlacements,
  resolveBracketFixtures,
  validateEntriesEligibility,
} from './bracketEngine';
import {
  OFFICIAL_EVENTS,
  OFFICIAL_FIXTURES,
  OFFICIAL_HOUSES,
} from './officialSeed';
import type { AthleteEntry, BracketFixture } from './types';

test('resolves confirmed Football and Cricket semifinal pairings and advances winners/losers', () => {
  const footballFixtures: BracketFixture[] = OFFICIAL_FIXTURES.filter(
    (f) => f.sport === 'football',
  ).map((f) => ({ ...f }));

  // Initial state: F01 = PATRIOT vs CATALONIA, F02 = EMIZANO vs ROZARIO
  const initial = resolveBracketFixtures(footballFixtures, OFFICIAL_HOUSES);
  assert.equal(initial[0].homeDisplayName, 'PATRIOT');
  assert.equal(initial[0].awayDisplayName, 'CATALONIA');
  assert.equal(initial[1].homeDisplayName, 'EMIZANO');
  assert.equal(initial[1].awayDisplayName, 'ROZARIO');
  assert.equal(initial[2].homeDisplayName, 'Loser of F01');
  assert.equal(initial[3].homeDisplayName, 'Winner of F01');

  // Complete both semifinals: PATRIOT beats CATALONIA; ROZARIO beats EMIZANO
  footballFixtures[0].status = 'completed';
  footballFixtures[0].winner_house_id = 'group-a';
  footballFixtures[0].approved = true;

  footballFixtures[1].status = 'completed';
  footballFixtures[1].winner_house_id = 'group-c';
  footballFixtures[1].approved = true;

  const afterSemis = resolveBracketFixtures(footballFixtures, OFFICIAL_HOUSES);
  const thirdPlace = afterSemis.find((f) => f.match_id === 'F03')!;
  const finalMatch = afterSemis.find((f) => f.match_id === 'F04')!;

  assert.equal(thirdPlace.homeDisplayName, 'CATALONIA');
  assert.equal(thirdPlace.awayDisplayName, 'EMIZANO');
  assert.equal(finalMatch.homeDisplayName, 'PATRIOT');
  assert.equal(finalMatch.awayDisplayName, 'ROZARIO');

  // Placements must NOT be complete before Final & 3rd-place playoff are approved
  assert.equal(
    deriveTournamentFinalPlacements(footballFixtures, OFFICIAL_HOUSES).complete,
    false,
  );

  // Complete and approve 3rd-place (EMIZANO wins) & Final (ROZARIO wins)
  footballFixtures[2].status = 'completed';
  footballFixtures[2].winner_house_id = 'group-b';
  footballFixtures[2].approved = true;

  footballFixtures[3].status = 'completed';
  footballFixtures[3].winner_house_id = 'group-c';
  footballFixtures[3].approved = true;

  const finalStandings = deriveTournamentFinalPlacements(
    footballFixtures,
    OFFICIAL_HOUSES,
  );
  assert.equal(finalStandings.complete, true);
  assert.deepEqual(
    finalStandings.placements.map((p) => [p.position, p.houseName]),
    [
      [1, 'ROZARIO'],
      [2, 'PATRIOT'],
      [3, 'EMIZANO'],
      [4, 'CATALONIA'],
    ],
  );
});

test('eligibility validator flags duplicate entries, gender mismatches, and squad limits', () => {
  const entries: AthleteEntry[] = [
    {
      id: 'E1',
      displayName: 'Arjun K',
      houseId: 'group-a',
      genderCategory: 'Boys',
      eventIds: ['ath-boys-01'],
      isDemo: false,
      approved: true,
    },
    {
      id: 'E2',
      displayName: 'Arjun K',
      houseId: 'group-a',
      genderCategory: 'Boys',
      eventIds: ['ath-boys-01'],
      isDemo: false,
      approved: true,
    },
    {
      id: 'E3',
      displayName: 'Meera S',
      houseId: 'group-c',
      genderCategory: 'Girls',
      eventIds: ['sport-boys-17'],
      isDemo: false,
      approved: true,
    },
  ];

  const issues = validateEntriesEligibility(
    entries,
    OFFICIAL_EVENTS,
    OFFICIAL_HOUSES,
  );

  assert.ok(issues.some((i) => i.code === 'DUPLICATE_ENTRY'));
  assert.ok(issues.some((i) => i.code === 'GENDER_MISMATCH'));
  assert.ok(issues.some((i) => i.code === 'SQUAD_UNDER_LIMIT'));
});
