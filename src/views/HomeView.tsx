import { ArrowRight, Calendar, MapPin, Palette, RotateCcw, Trophy, Users } from 'lucide-react';
import { resolveBracketFixtures } from '../domain/bracketEngine';
import { resolveEventTimeWindow } from '../domain/countdownUtils';
import { getHouseThemePalette } from '../domain/houseThemeEngine';
import { formatPoints } from '../domain/scoringEngine';
import type { HouseId, PublicBootstrapPayload, SportEvent } from '../domain/types';
import { CountdownTimerCard } from '../components/CountdownTimerCard';
import { HouseCrest } from '../components/HouseCrest';
import type { NavTab } from '../components/LayoutHeader';

interface HomeViewProps {
  data: PublicBootstrapPayload;
  onNavigate: (tab: NavTab) => void;
  onSelectEvent: (event: SportEvent) => void;
  activeThemeHouseId?: HouseId | null;
  onSelectHouse?: (houseId: HouseId) => void;
  onResetHouseTheme?: () => void;
  onRefresh?: () => Promise<void>;
}

function getEventCountdownLabel(
  startAtMs: number,
  endAtMs: number,
): { primary: string; detail: string } {
  const nowMs = Date.now();

  if (nowMs < startAtMs) {
    const diffDays = Math.max(
      1,
      Math.ceil((startAtMs - nowMs) / (1000 * 60 * 60 * 24)),
    );
    return {
      primary: `${diffDays} Day${diffDays === 1 ? '' : 's'} to Opening Match`,
      detail: 'Team Sports Day 1 begins 2 December 2026',
    };
  }
  if (nowMs <= endAtMs) {
    return {
      primary: 'Championship Underway',
      detail: '2 Dec – 9 Dec 2026 · Athletics Finale 9 Dec at Kalpetta Stadium',
    };
  }
  return {
    primary: '2026 Edition Concluded',
    detail: 'Official archive & verified championship standings',
  };
}

export function HomeView({
  data,
  onNavigate,
  onSelectEvent,
  activeThemeHouseId,
  onSelectHouse,
  onResetHouseTheme,
}: HomeViewProps) {
  const activeHouseTheme = activeThemeHouseId
    ? getHouseThemePalette(activeThemeHouseId)
    : null;
  const eventWindow = resolveEventTimeWindow(data.settings, data.schedule);
  const countdown = getEventCountdownLabel(
    eventWindow.startAtMs,
    eventWindow.endAtMs,
  );
  const liveEvents = data.events.filter((e) => e.status === 'live');
  const liveFixtures = data.fixtures.filter((f) => f.status === 'live');
  const hasLiveCoverage = liveEvents.length > 0 || liveFixtures.length > 0;

  const footballSemis = resolveBracketFixtures(
    data.fixtures.filter((f) => f.sport === 'football'),
    data.houses,
  ).slice(0, 2);

  const cricketSemis = resolveBracketFixtures(
    data.fixtures.filter((f) => f.sport === 'cricket'),
    data.houses,
  ).slice(0, 2);

  const officialAnnouncements = data.announcements
    .filter((a) => !a.isDemo && a.status === 'published')
    .slice(0, 3);

  const featuredEvents = data.events.filter((e) =>
    ['sport-boys-17', 'sport-boys-18', 'sport-girls-21', 'ath-boys-01', 'ath-girls-walk-25', 'ath-boys-06'].includes(
      e.event_id,
    ),
  );

  const freshnessFormatted = new Date(
    data.settings.dataFreshnessAt,
  ).toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

  return (
    <div className="space-y-16 pb-20">
      {/* 1. Institutional Athletic Hero */}
      <section
        className="border-b transition-colors duration-500 bg-white"
        style={{
          borderColor: activeHouseTheme ? activeHouseTheme.borderHex : '#e7e5e4',
        }}
      >
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-12 lg:py-16">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
            {/* Primary Focal Anchor */}
            <div className="lg:col-span-7 flex flex-col justify-between space-y-6">
              <div className="space-y-4">
                <p className="text-xs font-semibold tracking-widest uppercase text-stone-500">
                  Official Championship Portal · Sports Day 2026 ·{' '}
                  {data.settings.standingsFinalised
                    ? 'Finalised Standings'
                    : 'Provisional Standings'}
                </p>

                <h1 className="font-display text-5xl sm:text-6xl lg:text-7xl font-bold tracking-tight text-[#141413] leading-[0.98]">
                  {data.settings.displayTitle}
                </h1>

                <p className="text-base sm:text-lg text-stone-600 max-w-2xl leading-relaxed">
                  Four houses competing across 25 confirmed athletic and team
                  disciplines—from knockout football and cricket on 2 December to
                  the track, field, and closing ceremony finale at M. K.
                  Jinachandran Memorial District Stadium, Kalpetta.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-4 pt-2">
                <button
                  type="button"
                  onClick={() => onNavigate('events')}
                  className="inline-flex items-center gap-2 px-5 py-3 text-sm font-semibold rounded-md transition-colors duration-300 cursor-pointer"
                  style={{
                    backgroundColor: activeHouseTheme
                      ? activeHouseTheme.primaryHex
                      : '#1B2A4A',
                    color: activeHouseTheme
                      ? activeHouseTheme.accentTextHex
                      : '#FFFFFF',
                  }}
                >
                  Explore Events & Brackets
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('standings')}
                  className="inline-flex items-center gap-2 px-5 py-3 text-sm font-semibold rounded-md border border-stone-300 text-[#141413] hover:bg-stone-100 transition-colors cursor-pointer"
                >
                  View Points & Medal Tables
                </button>
              </div>

              <CountdownTimerCard
                settings={data.settings}
                schedule={data.schedule}
              />
            </div>

            {/* Championship Status & Four Houses Quick Board */}
            <div
              className="lg:col-span-5 flex flex-col justify-between border rounded-xl p-6 transition-colors duration-500"
              style={{
                backgroundColor: activeHouseTheme
                  ? activeHouseTheme.cardTintHex
                  : '#F8F7F4',
                borderColor: activeHouseTheme
                  ? activeHouseTheme.borderHex
                  : '#e7e5e4',
              }}
            >
              <div className="space-y-4">
                <div className="flex items-baseline justify-between gap-4 border-b border-stone-200 pb-4">
                  <div>
                    <p className="text-xs text-stone-500 font-medium">
                      Championship Status
                    </p>
                    <p className="font-display text-2xl font-bold text-[#141413] mt-0.5">
                      {countdown.primary}
                    </p>
                    <p className="text-xs text-stone-600 mt-0.5">
                      {countdown.detail}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="text-xs text-stone-500">Approved Results</p>
                    <p className="font-mono tabular-nums text-2xl font-semibold text-[#141413]">
                      {data.standings.totalApprovedPublishedResults}
                    </p>
                  </div>
                </div>

                {/* Live standings preview */}
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between text-xs text-stone-500">
                    <span>Overall House Championship (Points)</span>
                    <span className="font-mono">
                      {data.settings.standingsFinalised ? 'Official Final' : 'Provisional'}
                    </span>
                  </div>
                  {data.standings.championshipTable.map((row) => {
                    const house = data.houses.find((h) => h.id === row.houseId)!;
                    const isSelectedHouse = activeThemeHouseId === house.id;
                    return (
                      <button
                        key={row.houseId}
                        type="button"
                        onClick={() => onSelectHouse?.(house.id)}
                        className="w-full text-left flex items-center justify-between py-2 px-3 bg-white border rounded-lg transition-all hover:shadow-xs cursor-pointer"
                        style={{
                          borderColor: isSelectedHouse
                            ? getHouseThemePalette(house.id).primaryHex
                            : 'rgba(231, 229, 228, 0.8)',
                        }}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <span className="font-mono tabular-nums text-xs text-stone-500 w-5">
                            {row.isJointRank ? `=${row.rank}` : `#${row.rank}`}
                          </span>
                          <HouseCrest house={house} size="sm" />
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-[#141413] truncate">
                              {row.houseName}
                            </p>
                            <p className="text-xs text-stone-500">
                              {row.group} · {row.colourName}
                            </p>
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <p className="font-mono tabular-nums text-base font-semibold text-[#141413]">
                            {formatPoints(row.totalPoints)}{' '}
                            <span className="text-xs font-normal text-stone-500">
                              pts
                            </span>
                          </p>
                          <p className="font-mono tabular-nums text-[11px] text-stone-500">
                            G {row.gold} · S {row.silver} · B {row.bronze}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="mt-4 pt-3 border-t border-stone-200 flex items-center justify-between text-xs text-stone-500">
                <span>Source kit v{data.settings.version} · Scoring v2.0</span>
                <span className="font-mono tabular-nums">
                  Refreshed {freshnessFormatted}
                </span>
              </div>
            </div>
          </div>

          {/* Operational Utility Ribbon (Full-width row below hero split) */}
          <div className="mt-10 pt-6 border-t border-stone-200 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 text-sm">
            <div>
              <p className="text-xs text-stone-500">Team Sports Days 1 & 2</p>
              <p className="font-semibold text-[#141413] mt-0.5 font-mono tabular-nums">
                2–3 Dec 2026
              </p>
              <p className="text-xs text-stone-600 mt-0.5">
                {(() => {
                  const d1 = data.schedule.find((d) => d.id === 'day-1');
                  const d2 = data.schedule.find((d) => d.id === 'day-2');
                  const resolveDayVenue = (vId?: string | null) => {
                    if (!vId) return null;
                    const v = data.venues.find((item) => item.id === vId);
                    return v ? v.name : vId;
                  };
                  const v1 = resolveDayVenue(d1?.venueId);
                  const v2 = resolveDayVenue(d2?.venueId);
                  if (v1 && v2) return v1 === v2 ? v1 : `${v1} · ${v2}`;
                  if (v1) return `Day 1: ${v1} · Day 2: TBA`;
                  if (v2) return `Day 1: TBA · Day 2: ${v2}`;
                  return 'Venues: To be announced';
                })()}
              </p>
            </div>
            <div>
              <p className="text-xs text-stone-500">Athletics & Closing Ceremony</p>
              <p className="font-semibold text-[#141413] mt-0.5 font-mono tabular-nums">
                9 Dec 2026
              </p>
              <p className="text-xs text-stone-600 mt-0.5">
                Kalpetta District Stadium, Wayanad
              </p>
            </div>
            <div>
              <p className="text-xs text-stone-500">Confirmed Programme</p>
              <p className="font-semibold text-[#141413] mt-0.5 font-mono tabular-nums">
                25 Events · 4 Houses
              </p>
              <p className="text-xs text-stone-600 mt-0.5">
                17 Athletics · 8 Team & Badminton
              </p>
            </div>
            <div>
              <p className="text-xs text-stone-500">Live Coverage Feed</p>
              <p className="font-semibold text-[#141413] mt-0.5">
                {hasLiveCoverage
                  ? `LIVE: ${liveEvents.length + liveFixtures.length} active`
                  : 'No event live right now'}
              </p>
              <p className="text-xs text-stone-600 mt-0.5">
                Only approved official results score
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* 2. The Four Houses Identity Showcase */}
      <section className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-end justify-between gap-4 mb-6">
          <div>
            <p className="text-xs font-medium text-stone-500">
              Competing Houses · Click any house card to view full roster, participant counts & transform website theme
            </p>
            <h2 className="font-display text-3xl sm:text-4xl font-bold text-[#141413] mt-1">
              Four Official House Identities
            </h2>
          </div>
          <div className="flex flex-wrap items-center gap-4">
            {activeHouseTheme && onResetHouseTheme && (
              <button
                type="button"
                onClick={onResetHouseTheme}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md border border-stone-300 bg-white text-[#141413] hover:bg-stone-100 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reset Default Theme
              </button>
            )}
            <button
              type="button"
              onClick={() => onNavigate('standings')}
              className="text-sm font-medium hover:underline cursor-pointer"
              style={{
                color: activeHouseTheme ? activeHouseTheme.primaryHex : '#1B2A4A',
              }}
            >
              Full standings & house rosters →
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {data.houses.map((house) => {
            const standing = data.standings.championshipTable.find(
              (s) => s.houseId === house.id,
            )!;
            const houseEntries = data.entries.filter(
              (e) => e.houseId === house.id,
            );
            const boysCount = houseEntries.filter(
              (e) => e.genderCategory === 'Boys',
            ).length;
            const girlsCount = houseEntries.filter(
              (e) => e.genderCategory === 'Girls',
            ).length;
            const enteredEventsCount = new Set(
              houseEntries.flatMap((e) => e.eventIds),
            ).size;
            const palette = getHouseThemePalette(house.id);
            const isSelected = activeThemeHouseId === house.id;

            return (
              <button
                key={house.id}
                type="button"
                data-testid={`house-identity-card-${house.id}`}
                onClick={() => onSelectHouse?.(house.id)}
                className="text-left group bg-white border rounded-xl p-5 flex flex-col justify-between gap-5 transition-all duration-300 hover:-translate-y-1 hover:shadow-lg cursor-pointer relative overflow-hidden"
                style={{
                  backgroundColor: isSelected ? palette.cardTintHex : '#FFFFFF',
                  borderColor: isSelected ? palette.primaryHex : '#e7e5e4',
                  boxShadow: isSelected
                    ? `0 0 0 2px ${palette.primaryHex}`
                    : undefined,
                }}
              >
                {/* Top Accent Strip */}
                <div
                  className="absolute top-0 left-0 right-0 h-1.5 transition-all duration-300"
                  style={{ backgroundColor: house.brandHex }}
                />

                <div className="flex items-start gap-4 pt-1">
                  <HouseCrest house={house} size="lg" />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs text-stone-500">
                        {house.group} · {house.colourName}
                      </p>
                      <span className="font-mono text-xs font-bold text-stone-600">
                        {standing.isJointRank
                          ? `=${standing.rank}`
                          : `#${standing.rank}`}
                      </span>
                    </div>
                    <h3 className="font-display text-2xl font-bold text-[#141413] mt-0.5 group-hover:underline">
                      {house.name}
                    </h3>
                    <div className="mt-2 flex items-center gap-2 text-xs text-stone-600">
                      <span
                        className="inline-block w-3 h-3 rounded-sm border border-stone-300"
                        style={{ backgroundColor: house.brandHex }}
                        aria-hidden="true"
                      />
                      <span>
                        {isSelected
                          ? 'Active Theme · Click for Details'
                          : 'Click for Details & Theme'}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Participant & Event Count Summary */}
                <div
                  className="p-3 rounded-lg border text-xs space-y-1.5 transition-colors duration-300"
                  style={{
                    backgroundColor: palette.cardTintHex,
                    borderColor: palette.borderHex,
                  }}
                >
                  <div className="flex items-center justify-between font-semibold text-[#141413]">
                    <span className="inline-flex items-center gap-1.5">
                      <Users className="w-3.5 h-3.5 text-stone-600" />
                      Participants
                    </span>
                    <span className="font-mono">
                      {houseEntries.length} Student
                      {houseEntries.length === 1 ? '' : 's'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-stone-600 font-mono">
                    <span>
                      Boys: {boysCount} · Girls: {girlsCount}
                    </span>
                    <span>
                      {enteredEventsCount} Event
                      {enteredEventsCount === 1 ? '' : 's'}
                    </span>
                  </div>
                </div>

                <div className="pt-3 border-t border-stone-200 grid grid-cols-2 gap-3 text-sm">
                  <div>
                    <p className="text-xs text-stone-500">Approved Points</p>
                    <p className="font-mono tabular-nums text-xl font-semibold text-[#141413] mt-0.5">
                      {formatPoints(standing.totalPoints)}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-xs text-stone-500">Medals (G/S/B)</p>
                    <p className="font-mono tabular-nums text-sm font-semibold text-[#141413] mt-1.5">
                      {standing.gold} / {standing.silver} / {standing.bronze}
                    </p>
                  </div>
                </div>

                <div className="pt-2 border-t border-stone-100 flex items-center justify-between text-xs font-semibold"
                  style={{ color: palette.primaryHex }}
                >
                  <span className="inline-flex items-center gap-1.5">
                    <Palette className="w-3.5 h-3.5" />
                    {isSelected ? 'House Theme Active' : `Explore ${house.name}`}
                  </span>
                  <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-1" />
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* 3. Confirmed Knockout Semifinals & Featured Events */}
      <section className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          {/* Confirmed Football & Cricket Semifinals */}
          <div className="lg:col-span-7 space-y-5">
            <div className="flex items-end justify-between gap-4">
              <div>
                <p className="text-xs font-medium text-stone-500">
                  Day 1 · 2 December 2026 ·{' '}
                  {(() => {
                    const d1 = data.schedule.find((d) => d.id === 'day-1');
                    if (!d1?.venueId) return 'Venue To Be Announced';
                    const v = data.venues.find((item) => item.id === d1.venueId);
                    return v ? v.name : d1.venueId;
                  })()}
                </p>
                <h2 className="font-display text-3xl font-bold text-[#141413] mt-1">
                  Confirmed Knockout Semifinals
                </h2>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('events')}
                className="text-sm font-medium text-[#1B2A4A] hover:underline cursor-pointer"
              >
                Full brackets →
              </button>
            </div>

            <div className="bg-white border border-stone-200 rounded-xl divide-y divide-stone-200">
              {[...footballSemis, ...cricketSemis].map((match) => (
                <div
                  key={match.match_id}
                  className="p-4 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div>
                    <p className="text-xs text-stone-500 font-mono">
                      {match.sport.toUpperCase()} · {match.match_id} · Semifinal ·{' '}
                      {match.status === 'live'
                        ? 'LIVE'
                        : match.status === 'completed'
                          ? 'Completed'
                          : 'Scheduled'}
                    </p>
                    <p className="text-base font-semibold text-[#141413] mt-1">
                      {match.homeDisplayName}{' '}
                      <span className="text-stone-400 font-normal mx-1.5">vs</span>{' '}
                      {match.awayDisplayName}
                    </p>
                  </div>
                  <div className="text-left sm:text-right text-xs text-stone-600 font-mono tabular-nums">
                    {match.home_score || match.away_score ? (
                      <p className="text-sm font-semibold text-[#141413]">
                        {match.home_score ?? '0'} – {match.away_score ?? '0'}
                      </p>
                    ) : (
                      <p>Kick-off: To be announced</p>
                    )}
                    <p className="text-stone-500 mt-0.5">
                      {match.venue ?? 'Venue: To be announced'}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Official Announcements Preview */}
          <div className="lg:col-span-5 space-y-5">
            <div className="flex items-end justify-between gap-4">
              <div>
                <p className="text-xs font-medium text-stone-500">
                  Committee Notices
                </p>
                <h2 className="font-display text-3xl font-bold text-[#141413] mt-1">
                  Official Updates
                </h2>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('updates')}
                className="text-sm font-medium text-[#1B2A4A] hover:underline cursor-pointer"
              >
                All notices →
              </button>
            </div>

            <div className="bg-white border border-stone-200 rounded-xl divide-y divide-stone-200">
              {officialAnnouncements.map((item) => (
                <article key={item.id} className="p-5 space-y-2">
                  <p className="text-xs text-stone-500">
                    Official Notice ·{' '}
                    {item.publishedAt
                      ? new Date(item.publishedAt).toLocaleDateString('en-IN', {
                          day: '2-digit',
                          month: 'short',
                          year: 'numeric',
                        })
                      : 'Draft'}
                  </p>
                  <h3 className="text-base font-semibold text-[#141413] leading-snug">
                    {item.headline}
                  </h3>
                  <p className="text-sm text-stone-600 line-clamp-3 leading-relaxed">
                    {item.body}
                  </p>
                </article>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* 4. Featured Events & 3-Day Programme Highlights */}
      <section className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-end justify-between gap-4 mb-6">
          <div>
            <p className="text-xs font-medium text-stone-500">
              Highlighted Disciplines
            </p>
            <h2 className="font-display text-3xl font-bold text-[#141413] mt-1">
              Featured Programme Events
            </h2>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('schedule')}
            className="text-sm font-medium text-[#1B2A4A] hover:underline cursor-pointer"
          >
            Full 3-day schedule & personal planner →
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {featuredEvents.map((ev) => {
            const venue = ev.venueId
              ? data.venues.find((v) => v.id === ev.venueId)
              : null;
            const scale = data.scoringConfig.scoring[ev.scoring_category];
            return (
              <button
                key={ev.event_id}
                type="button"
                onClick={() => onSelectEvent(ev)}
                className="text-left bg-white border border-stone-200 rounded-xl p-5 hover:border-stone-400 transition-colors cursor-pointer flex flex-col justify-between gap-4"
              >
                <div>
                  <p className="text-xs text-stone-500">
                    {ev.gender_group} · {ev.category} · {ev.competitionFormat}
                  </p>
                  <h3 className="font-display text-2xl font-bold text-[#141413] mt-1">
                    {ev.displayName ?? ev.event_name}
                  </h3>
                </div>
                <div className="space-y-1.5 text-xs text-stone-600 pt-3 border-t border-stone-100">
                  <div className="flex items-center gap-2">
                    <Calendar className="w-3.5 h-3.5 text-stone-400" />
                    <span className="font-mono tabular-nums">
                      {ev.date} · {ev.startTime ?? 'Time TBA'}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <MapPin className="w-3.5 h-3.5 text-stone-400" />
                    <span>
                      {venue
                        ? venue.name
                        : ev.venueId
                          ? ev.venueId
                          : 'Venue: To be announced'}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Trophy className="w-3.5 h-3.5 text-stone-400" />
                    <span className="font-mono tabular-nums">
                      Points: {scale['1']} / {scale['2']} / {scale['3']} / 0
                    </span>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
}
