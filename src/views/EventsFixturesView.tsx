import { useMemo, useState } from 'react';
import { Bookmark, BookmarkCheck, Search } from 'lucide-react';
import {
  deriveTournamentFinalPlacements,
  resolveBracketFixtures,
} from '../domain/bracketEngine';
import { formatPoints } from '../domain/scoringEngine';
import { buildSupabaseRankingTables } from '../domain/supabaseRankingMapper';
import type { PublicBootstrapPayload, SportEvent } from '../domain/types';
import { HouseCrest } from '../components/HouseCrest';

interface EventsFixturesViewProps {
  data: PublicBootstrapPayload;
  followedEventIds: string[];
  onToggleFollow: (eventId: string) => void;
  onSelectEvent: (event: SportEvent) => void;
}

type SubTab = 'directory' | 'brackets' | 'athletes';

export function EventsFixturesView({
  data,
  followedEventIds,
  onToggleFollow,
  onSelectEvent,
}: EventsFixturesViewProps) {
  const [subTab, setSubTab] = useState<SubTab>('directory');
  const [search, setSearch] = useState('');
  const [genderFilter, setGenderFilter] = useState<'All' | 'Boys' | 'Girls'>('All');
  const [categoryFilter, setCategoryFilter] = useState<'All' | 'Athletics' | 'Team Sports'>('All');
  const [dateFilter, setDateFilter] = useState<'All' | '2026-12-02' | '2026-12-03' | '2026-12-09'>('All');
  const [athleteHouseFilter, setAthleteHouseFilter] = useState<string>('All');
  const [athleteSearch, setAthleteSearch] = useState('');

  const filteredEvents = useMemo(() => {
    const q = search.trim().toLowerCase();
    return data.events.filter((ev) => {
      if (genderFilter !== 'All' && ev.gender_group !== genderFilter) return false;
      if (categoryFilter !== 'All' && ev.category !== categoryFilter) return false;
      if (dateFilter !== 'All' && ev.date !== dateFilter) return false;
      if (q) {
        const hay = `${ev.event_name} ${ev.displayName ?? ''} ${ev.subcategory} ${ev.gender_group} ${ev.event_id}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [data.events, genderFilter, categoryFilter, dateFilter, search]);

  const footballBracket = useMemo(
    () =>
      resolveBracketFixtures(
        data.fixtures.filter((f) => f.sport === 'football'),
        data.houses,
      ),
    [data.fixtures, data.houses],
  );
  const cricketBracket = useMemo(
    () =>
      resolveBracketFixtures(
        data.fixtures.filter((f) => f.sport === 'cricket'),
        data.houses,
      ),
    [data.fixtures, data.houses],
  );

  const footballPlacements = useMemo(
    () =>
      deriveTournamentFinalPlacements(
        data.fixtures.filter((f) => f.sport === 'football'),
        data.houses,
      ),
    [data.fixtures, data.houses],
  );
  const cricketPlacements = useMemo(
    () =>
      deriveTournamentFinalPlacements(
        data.fixtures.filter((f) => f.sport === 'cricket'),
        data.houses,
      ),
    [data.fixtures, data.houses],
  );

  const filteredEntries = useMemo(() => {
    const q = athleteSearch.trim().toLowerCase();
    return data.entries.filter((entry) => {
      if (athleteHouseFilter !== 'All' && entry.houseId !== athleteHouseFilter) {
        return false;
      }
      if (q && !entry.displayName.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [data.entries, athleteHouseFilter, athleteSearch]);

  const getVenueLabel = (venueId: string | null) => {
    if (!venueId) return 'To be announced';
    const v = data.venues.find((item) => item.id === venueId);
    return v ? `${v.name}, ${v.city}` : venueId;
  };

  const renderBracketCard = (
    title: string,
    matches: ReturnType<typeof resolveBracketFixtures>,
    placements: ReturnType<typeof deriveTournamentFinalPlacements>,
  ) => {
    const semis = matches.filter((m) => m.round === 'semifinal');
    const third = matches.find((m) => m.round === 'third_place');
    const finalMatch = matches.find((m) => m.round === 'final');

    return (
      <section className="bg-white border border-stone-200 rounded-xl p-6 space-y-6">
        <div className="flex flex-wrap items-baseline justify-between gap-4 border-b border-stone-200 pb-4">
          <div>
            <p className="text-xs text-stone-500">
              Single Elimination with Third-Place Playoff · 2 December 2026
            </p>
            <h2 className="font-display text-3xl font-bold text-[#141413] mt-0.5">
              {title}
            </h2>
          </div>
          <p className="text-xs font-mono text-stone-600">
            Team Points: Champion 20 · Runner-up 12 · 3rd 8 · 4th 0
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Semifinals column */}
          <div className="space-y-4">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-stone-500">
              Semifinals (0 championship points awarded for semis)
            </h3>
            {semis.map((m) => (
              <div
                key={m.match_id}
                className="p-4 rounded-lg border border-stone-200 bg-[#F8F7F4] space-y-2.5"
              >
                <div className="flex items-center justify-between text-xs text-stone-500 font-mono">
                  <span>
                    {m.match_id} · {m.scheduled_time ?? 'Time TBA'}
                  </span>
                  <span className="font-semibold text-[#141413]">
                    {m.status === 'live'
                      ? 'LIVE'
                      : m.status === 'completed'
                        ? m.approved
                          ? 'Approved Final'
                          : 'Completed (Pending Approval)'
                        : 'Scheduled'}
                  </span>
                </div>
                <div className="space-y-1.5 text-sm">
                  <div className="flex items-center justify-between py-2 px-3 bg-white rounded border border-stone-200">
                    <div className="flex items-center gap-2.5 min-w-0">
                      {m.homeHouseId && (
                        <HouseCrest
                          house={data.houses.find((h) => h.id === m.homeHouseId)!}
                          size="sm"
                        />
                      )}
                      <span
                        className={`font-semibold truncate ${
                          m.winner_house_id === m.homeHouseId
                            ? 'text-[#1B2A4A]'
                            : 'text-[#141413]'
                        }`}
                      >
                        {m.homeDisplayName}
                      </span>
                    </div>
                    <span className="font-mono tabular-nums font-semibold">
                      {m.home_score ?? '—'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between py-2 px-3 bg-white rounded border border-stone-200">
                    <div className="flex items-center gap-2.5 min-w-0">
                      {m.awayHouseId && (
                        <HouseCrest
                          house={data.houses.find((h) => h.id === m.awayHouseId)!}
                          size="sm"
                        />
                      )}
                      <span
                        className={`font-semibold truncate ${
                          m.winner_house_id === m.awayHouseId
                            ? 'text-[#1B2A4A]'
                            : 'text-[#141413]'
                        }`}
                      >
                        {m.awayDisplayName}
                      </span>
                    </div>
                    <span className="font-mono tabular-nums font-semibold">
                      {m.away_score ?? '—'}
                    </span>
                  </div>
                </div>
                <p className="text-xs text-stone-500">
                  Venue: {m.venue ?? 'To be announced'}
                </p>
              </div>
            ))}
          </div>

          {/* Medal Matches column */}
          <div className="space-y-4">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-stone-500">
              Final & Third-Place Playoff
            </h3>
            {[finalMatch, third].filter(Boolean).map((m) => {
              if (!m) return null;
              return (
                <div
                  key={m.match_id}
                  className="p-4 rounded-lg border border-stone-200 bg-[#F8F7F4] space-y-2.5"
                >
                  <div className="flex items-center justify-between text-xs text-stone-500 font-mono">
                    <span>
                      {m.match_id} ·{' '}
                      {m.round === 'final'
                        ? 'Championship Final (1st / 2nd)'
                        : 'Third-Place Playoff (3rd / 4th)'}
                    </span>
                    <span className="font-semibold text-[#141413]">
                      {m.status === 'live'
                        ? 'LIVE'
                        : m.status === 'completed'
                          ? m.approved
                            ? 'Approved'
                            : 'Pending Approval'
                          : 'Scheduled'}
                    </span>
                  </div>
                  <div className="space-y-1.5 text-sm">
                    <div className="flex items-center justify-between py-2 px-3 bg-white rounded border border-stone-200">
                      <div className="flex items-center gap-2.5 min-w-0">
                        {m.homeHouseId && (
                          <HouseCrest
                            house={data.houses.find((h) => h.id === m.homeHouseId)!}
                            size="sm"
                          />
                        )}
                        <span className="font-semibold text-[#141413] truncate">
                          {m.homeDisplayName}
                        </span>
                      </div>
                      <span className="font-mono tabular-nums font-semibold">
                        {m.home_score ?? '—'}
                      </span>
                    </div>
                    <div className="flex items-center justify-between py-2 px-3 bg-white rounded border border-stone-200">
                      <div className="flex items-center gap-2.5 min-w-0">
                        {m.awayHouseId && (
                          <HouseCrest
                            house={data.houses.find((h) => h.id === m.awayHouseId)!}
                            size="sm"
                          />
                        )}
                        <span className="font-semibold text-[#141413] truncate">
                          {m.awayDisplayName}
                        </span>
                      </div>
                      <span className="font-mono tabular-nums font-semibold">
                        {m.away_score ?? '—'}
                      </span>
                    </div>
                  </div>
                  <p className="text-xs text-stone-500">
                    Venue: {m.venue ?? 'To be announced'} · Kick-off:{' '}
                    {m.scheduled_time ?? 'To be announced'}
                  </p>
                </div>
              );
            })}
          </div>
        </div>

        {/* Derived Final Placements */}
        <div className="pt-4 border-t border-stone-200 text-sm">
          {placements.complete ? (
            <div className="flex flex-wrap items-center gap-6">
              <span className="font-semibold text-[#141413]">
                Approved Final Placements:
              </span>
              {placements.placements.map((p) => (
                <span key={p.position} className="font-mono text-stone-700">
                  {p.position}. {p.houseName}
                </span>
              ))}
            </div>
          ) : (
            <p className="text-xs text-stone-600">
              Final tournament placements (20 / 12 / 8 / 0 points) are recorded
              once both the Final and Third-Place Playoff are played and
              officially approved.
            </p>
          )}
        </div>
      </section>
    );
  };

  return (
    <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8 pb-20">
      {/* Page Header & Segmented Sub-Navigation */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 border-b border-stone-200 pb-6">
        <div>
          <p className="text-xs font-medium text-stone-500">
            Invictus 2.0 Official Competition Catalogue
          </p>
          <h1 className="font-display text-4xl sm:text-5xl font-bold text-[#141413] mt-1">
            Events, Brackets & Entries
          </h1>
        </div>

        <div
          role="tablist"
          aria-label="Events sections"
          className="flex flex-wrap max-w-full items-center gap-1 p-1 bg-[#EFECE6] rounded-lg self-start md:self-auto"
        >
          {(
            [
              { id: 'directory', label: `Event Directory (${data.events.length})` },
              { id: 'brackets', label: 'Football & Cricket Brackets' },
              { id: 'athletes', label: `Athletes & Entries (${data.entries.length})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={subTab === tab.id}
              onClick={() => setSubTab(tab.id)}
              className={`px-3.5 py-2 text-xs sm:text-sm font-semibold rounded-md whitespace-nowrap cursor-pointer ${
                subTab === tab.id
                  ? 'bg-[#1B2A4A] text-white'
                  : 'text-stone-700 hover:text-[#141413]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* SUBTAB 1: 25 OFFICIAL EVENTS DIRECTORY */}
      {subTab === 'directory' && (
        <div className="space-y-6">
          {/* Search & Filter Bar */}
          <div className="bg-white border border-stone-200 rounded-xl p-4 flex flex-col lg:flex-row gap-4 lg:items-center justify-between">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <label htmlFor="event-search" className="sr-only">
                Search official events
              </label>
              <input
                id="event-search"
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search 25 events (e.g. Relay, Badminton, Shot Put)..."
                className="w-full pl-9 pr-3 py-2 text-sm bg-[#F8F7F4] border border-stone-300 rounded-md focus:outline-none focus:border-[#1B2A4A]"
              />
            </div>

            <div className="flex flex-wrap items-center gap-3">
              {/* Gender Filter */}
              <div className="inline-flex items-center gap-1 p-1 bg-[#EFECE6] rounded-md">
                {(['All', 'Boys', 'Girls'] as const).map((g) => (
                  <button
                    key={g}
                    type="button"
                    onClick={() => setGenderFilter(g)}
                    className={`px-3 py-1.5 text-xs font-medium rounded whitespace-nowrap cursor-pointer ${
                      genderFilter === g
                        ? 'bg-white text-[#141413] shadow-xs'
                        : 'text-stone-600 hover:text-[#141413]'
                    }`}
                  >
                    {g}
                  </button>
                ))}
              </div>

              {/* Category Filter */}
              <div className="inline-flex items-center gap-1 p-1 bg-[#EFECE6] rounded-md">
                {(['All', 'Athletics', 'Team Sports'] as const).map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCategoryFilter(cat)}
                    className={`px-3 py-1.5 text-xs font-medium rounded whitespace-nowrap cursor-pointer ${
                      categoryFilter === cat
                        ? 'bg-white text-[#141413] shadow-xs'
                        : 'text-stone-600 hover:text-[#141413]'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>

              {/* Date Select */}
              <label htmlFor="date-filter" className="sr-only">
                Filter by date
              </label>
              <select
                id="date-filter"
                value={dateFilter}
                onChange={(e) =>
                  setDateFilter(
                    e.target.value as 'All' | '2026-12-02' | '2026-12-03' | '2026-12-09',
                  )
                }
                className="px-3 py-2 text-xs font-medium bg-white border border-stone-300 rounded-md text-stone-700"
              >
                <option value="All">All Dates</option>
                <option value="2026-12-02">2 Dec — Team Sports Day 1</option>
                <option value="2026-12-03">3 Dec — Team Sports Day 2</option>
                <option value="2026-12-09">9 Dec — Athletics Finale</option>
              </select>
            </div>
          </div>

          <p className="text-xs text-stone-500 font-mono tabular-nums">
            Showing {filteredEvents.length} of {data.events.length} confirmed events
          </p>

          {filteredEvents.length === 0 ? (
            <div className="bg-white border border-stone-200 rounded-xl p-10 text-center space-y-3">
              <p className="text-base font-semibold text-[#141413]">
                No events match your current filters
              </p>
              <button
                type="button"
                onClick={() => {
                  setSearch('');
                  setGenderFilter('All');
                  setCategoryFilter('All');
                  setDateFilter('All');
                }}
                className="px-4 py-2 text-sm font-medium rounded-md border border-stone-300 hover:bg-stone-100 cursor-pointer"
              >
                Reset Filters
              </button>
            </div>
          ) : (
            <div className="bg-white border border-stone-200 rounded-xl overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-[#EFECE6] text-stone-700 text-xs border-b border-stone-200">
                  <tr>
                    <th className="py-3 px-4 font-semibold">Event</th>
                    <th className="py-3 px-4 font-semibold">Division</th>
                    <th className="py-3 px-4 font-semibold">Date & Venue</th>
                    <th className="py-3 px-4 font-semibold">Scoring Scale</th>
                    <th className="py-3 px-4 font-semibold">Status</th>
                    <th className="py-3 px-4 font-semibold text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-200">
                  {filteredEvents.map((ev) => {
                    const scale = data.scoringConfig.scoring[ev.scoring_category];
                    const isFollowed = followedEventIds.includes(ev.event_id);
                    const resultCount = data.publishedResults.filter(
                      (r) => r.event_id === ev.event_id,
                    ).length;

                    return (
                      <tr
                        key={ev.event_id}
                        className="hover:bg-[#F8F7F4]/70 transition-colors"
                      >
                        <td className="py-3.5 px-4">
                          <button
                            type="button"
                            onClick={() => onSelectEvent(ev)}
                            className="text-left group cursor-pointer"
                          >
                            <p className="font-semibold text-[#141413] group-hover:text-[#1B2A4A] group-hover:underline">
                              {ev.displayName ?? ev.event_name}
                            </p>
                            <p className="text-xs text-stone-500 mt-0.5">
                              {ev.category} · {ev.subcategory} · {ev.competitionFormat}
                            </p>
                          </button>
                        </td>
                        <td className="py-3.5 px-4 text-stone-700 whitespace-nowrap">
                          {ev.gender_group}
                        </td>
                        <td className="py-3.5 px-4">
                          <p className="font-mono tabular-nums text-xs text-[#141413]">
                            {ev.date} · {ev.startTime ?? 'Time TBA'}
                          </p>
                          <p className="text-xs text-stone-500 mt-0.5">
                            {getVenueLabel(ev.venueId)}
                          </p>
                        </td>
                        <td className="py-3.5 px-4 font-mono tabular-nums text-xs text-stone-700 whitespace-nowrap">
                          {scale['1']} / {scale['2']} / {scale['3']} / 0
                          <span className="block text-[11px] text-stone-500 font-sans capitalize">
                            {ev.scoring_category === 'badminton'
                              ? 'Badminton (Individual scale)'
                              : ev.scoring_category}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 text-xs whitespace-nowrap">
                          <span
                            className={`font-semibold ${
                              ev.status === 'live'
                                ? 'text-red-700'
                                : ev.status === 'completed'
                                  ? 'text-emerald-800'
                                  : 'text-stone-600'
                            }`}
                          >
                            {ev.status === 'live'
                              ? 'LIVE'
                              : ev.status[0].toUpperCase() + ev.status.slice(1)}
                          </span>
                          {resultCount > 0 && (
                            <span className="block text-stone-500 font-mono">
                              {resultCount} published
                            </span>
                          )}
                        </td>
                        <td className="py-3.5 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => onToggleFollow(ev.event_id)}
                              aria-label={
                                isFollowed
                                  ? `Remove ${ev.event_name} (${ev.gender_group}) from My Planner`
                                  : `Save ${ev.event_name} (${ev.gender_group}) to My Planner`
                              }
                              className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded border cursor-pointer transition-colors ${
                                isFollowed
                                  ? 'bg-[#1B2A4A] text-white border-[#1B2A4A]'
                                  : 'border-stone-300 text-stone-700 hover:bg-stone-100'
                              }`}
                            >
                              {isFollowed ? (
                                <>
                                  <BookmarkCheck className="w-3.5 h-3.5" />
                                  Saved
                                </>
                              ) : (
                                <>
                                  <Bookmark className="w-3.5 h-3.5" />
                                  Follow
                                </>
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={() => onSelectEvent(ev)}
                              className="px-2.5 py-1.5 text-xs font-medium text-[#1B2A4A] hover:underline cursor-pointer"
                            >
                              Details
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* SUBTAB 2: CONFIRMED FOOTBALL & CRICKET BRACKETS */}
      {subTab === 'brackets' && (
        <div className="space-y-8">
          {renderBracketCard(
            'Boys’ Football Knockout Bracket',
            footballBracket,
            footballPlacements,
          )}
          {renderBracketCard(
            'Boys’ Cricket Knockout Bracket',
            cricketBracket,
            cricketPlacements,
          )}
        </div>
      )}

      {/* SUBTAB 3: ATHLETE PROFILES & REGISTERED ENTRIES */}
      {subTab === 'athletes' && (
        <div className="space-y-6">
          <div className="p-4 rounded-xl bg-[#EFECE6] border border-stone-300 text-sm text-stone-800">
            <strong>Data Transparency Notice:</strong> Official participant
            rosters are published here only after organiser verification. Sample
            athletes labelled <strong>Demonstration Sample</strong> are supplied
            from the official developer demo kit for testing and are never
            presented as official student rosters. No private phone numbers or
            personal addresses are stored or displayed.
          </div>

          <div className="bg-white border border-stone-200 rounded-xl p-4 flex flex-col sm:flex-row gap-4 items-stretch sm:items-center justify-between">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <label htmlFor="athlete-search" className="sr-only">
                Search athletes
              </label>
              <input
                id="athlete-search"
                type="search"
                value={athleteSearch}
                onChange={(e) => setAthleteSearch(e.target.value)}
                placeholder="Search athletes by name..."
                className="w-full pl-9 pr-3 py-2 text-sm bg-[#F8F7F4] border border-stone-300 rounded-md focus:outline-none focus:border-[#1B2A4A]"
              />
            </div>

            <div className="flex flex-wrap max-w-full items-center gap-1 p-1 bg-[#EFECE6] rounded-md">
              <button
                type="button"
                onClick={() => setAthleteHouseFilter('All')}
                className={`px-3 py-1.5 text-xs font-medium rounded whitespace-nowrap cursor-pointer ${
                  athleteHouseFilter === 'All'
                    ? 'bg-white text-[#141413] shadow-xs'
                    : 'text-stone-600'
                }`}
              >
                All Houses
              </button>
              {data.houses.map((h) => (
                <button
                  key={h.id}
                  type="button"
                  onClick={() => setAthleteHouseFilter(h.id)}
                  className={`px-3 py-1.5 text-xs font-medium rounded whitespace-nowrap cursor-pointer ${
                    athleteHouseFilter === h.id
                      ? 'bg-white text-[#141413] shadow-xs'
                      : 'text-stone-600'
                  }`}
                >
                  {h.name}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {(() => {
              const rankingByStudentId = new Map(
                buildSupabaseRankingTables({
                  houses: data.houses,
                  events: data.events,
                  entries: data.entries,
                  results: data.publishedResults,
                  scoringConfig: data.scoringConfig,
                  includeDemoInPoints: false,
                }).studentRankings.map((s) => [s.id, s]),
              );

              return filteredEntries.map((entry) => {
                const house = data.houses.find((h) => h.id === entry.houseId)!;
                const enteredEvents = entry.eventIds
                  .map((id) => data.events.find((e) => e.event_id === id))
                  .filter(Boolean) as SportEvent[];
                const athleteResults = data.publishedResults.filter(
                  (r) =>
                    r.participant_id === entry.id ||
                    r.competitor_or_team.toLowerCase() ===
                      entry.displayName.toLowerCase(),
                );
                const rankRow = rankingByStudentId.get(entry.id);

                return (
                  <article
                    key={entry.id}
                    className="bg-white border border-stone-200 rounded-xl p-5 space-y-4"
                  >
                    <div className="flex items-start justify-between gap-4">
                      <div className="flex items-center gap-3.5">
                        <HouseCrest house={house} size="md" />
                        <div>
                          <p className="text-xs text-stone-500">
                            {house.name} ({house.group}) · {entry.genderCategory} ·{' '}
                            <span className="font-mono">{entry.id}</span>
                          </p>
                          <h3 className="text-lg font-bold text-[#141413] mt-0.5">
                            {entry.displayName}
                          </h3>
                          {entry.squadRole && (
                            <p className="text-xs text-stone-600">{entry.squadRole}</p>
                          )}
                        </div>
                      </div>
                      <div className="text-right shrink-0 space-y-1">
                        <span className="block text-xs font-mono text-stone-600">
                          {entry.isDemo ? 'Demonstration Sample' : 'Approved Entry'}
                        </span>
                        {rankRow && (
                          <span className="inline-block px-2 py-0.5 rounded bg-[#F8F7F4] border border-stone-200 text-[11px] font-mono font-semibold text-[#1B2A4A]">
                            Rank #{rankRow.student_rank} ·{' '}
                            {formatPoints(rankRow.points_contributed)} pts
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="pt-3 border-t border-stone-200 space-y-2 text-xs">
                      <p className="font-semibold text-stone-700">Entered Events</p>
                      <div className="flex flex-wrap gap-x-3 gap-y-1 text-stone-600">
                        {enteredEvents.map((ev) => (
                          <button
                            key={ev.event_id}
                            type="button"
                            onClick={() => onSelectEvent(ev)}
                            className="text-[#1B2A4A] hover:underline cursor-pointer"
                          >
                            {ev.displayName ?? ev.event_name} ({ev.gender_group})
                          </button>
                        ))}
                      </div>

                      {athleteResults.length > 0 && (
                        <div className="pt-2">
                          <p className="font-semibold text-stone-700">
                            Approved Performances
                          </p>
                          {athleteResults.map((res) => (
                            <p
                              key={res.result_id}
                              className="font-mono text-stone-700 mt-0.5"
                            >
                              Pos {res.position ?? res.result_status} · {res.performance} ·{' '}
                              {res.medal_award !== 'none'
                                ? `${res.medal_award.toUpperCase()} medal`
                                : 'No medal'}
                            </p>
                          ))}
                        </div>
                      )}
                    </div>
                  </article>
                );
              });
            })()}
          </div>
        </div>
      )}
    </div>
  );
}
