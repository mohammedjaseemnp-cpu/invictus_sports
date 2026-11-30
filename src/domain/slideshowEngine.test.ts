import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CONFIRMED_SCORING_CONFIG,
  DEMO_ENTRIES,
  INITIAL_MEDIA_STORIES,
  OFFICIAL_EVENTS,
  OFFICIAL_HOUSES,
} from './officialSeed';
import { computeStandings } from './scoringEngine';
import { buildChampionshipSlideshowDeck } from './slideshowEngine';
import type { EventResult, MediaStory } from './types';

test('buildChampionshipSlideshowDeck creates overall leaderboard, 4 team-wise house slides, and admin achievement photo slides', () => {
  const sampleResults: EventResult[] = [
    {
      result_id: 'RES-TEST-1',
      event_id: 'ath-boys-01',
      house_id: 'group-a',
      participant_id: 'DEMO-A-01',
      competitor_or_team: 'MuhammedSinan',
      position: 1,
      performance: '11.42s',
      result_type: 'time',
      result_status: 'FINISHED',
      workflow_status: 'published',
      approved: true,
      approved_at: '2026-12-09T10:00:00Z',
      scoring_eligible: true,
      medal_award: 'gold',
      revision: 1,
      isDemo: false,
      reviewHistory: [],
    },
  ];

  const standings = computeStandings(
    OFFICIAL_HOUSES,
    OFFICIAL_EVENTS,
    sampleResults,
    CONFIRMED_SCORING_CONFIG,
    { includeDemo: false },
  );

  const adminPrizePhoto: MediaStory = {
    id: 'MED-PRIZE-1',
    title: '100m Sprint Gold Medal Podium',
    caption: 'MuhammedSinan clinches 1st place for PATRIOT at Kalpetta District Stadium.',
    collection: 'current',
    editionYear: 2026,
    editionLabel: 'Invictus 2.0 (2026)',
    category: 'Athletics',
    houseId: 'group-a',
    imageUrl: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
    credit: 'Admin Desk',
    consentVerified: true,
    status: 'published',
    isDemo: false,
    publishedAt: '2026-12-09T11:00:00Z',
    studentName: 'MuhammedSinan',
    achievementBadge: 'Gold Medal · 1st Prize',
    eventName: '100 m Race (Boys)',
    featuredInSlideshow: true,
  };

  const deck = buildChampionshipSlideshowDeck({
    houses: OFFICIAL_HOUSES,
    standings,
    events: OFFICIAL_EVENTS,
    entries: DEMO_ENTRIES,
    publishedResults: sampleResults,
    mediaStories: [adminPrizePhoto, ...INITIAL_MEDIA_STORIES],
  });

  // 1 leaderboard + 4 house team slides + 3 published media slides = 8 slides
  assert.equal(deck[0].kind, 'leaderboard');
  const teamSlides = deck.filter((s) => s.kind === 'house-spotlight');
  assert.equal(teamSlides.length, 4);

  // Rank #1 team slide should be PATRIOT with 10 points and prize winner MuhammedSinan
  assert.equal(teamSlides[0].house.name, 'PATRIOT');
  assert.equal(teamSlides[0].standing.totalPoints, 10);
  assert.equal(teamSlides[0].prizeWinners[0].studentOrTeamName, 'MuhammedSinan');
  assert.equal(teamSlides[0].latestHousePhoto?.id, 'MED-PRIZE-1');

  const achievementSlides = deck.filter((s) => s.kind === 'achievement-photo');
  assert.equal(achievementSlides.length, 3);
  assert.equal(achievementSlides[0].studentDisplay, 'MuhammedSinan');
  assert.equal(achievementSlides[0].badgeDisplay, 'Gold Medal · 1st Prize');
  assert.equal(achievementSlides[0].eventDisplay, '100 m Race (Boys)');
});
