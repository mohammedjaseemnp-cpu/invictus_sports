import { useState } from 'react';
import { Printer } from 'lucide-react';
import { formatPoints } from '../domain/scoringEngine';
import { buildSupabaseRankingTables } from '../domain/supabaseRankingMapper';
import type { PublicBootstrapPayload } from '../domain/types';
import { HouseCrest } from '../components/HouseCrest';

interface StandingsViewProps {
  data: PublicBootstrapPayload;
}

type StandingsTab = 'points' | 'medals' | 'students' | 'results' | 'rules';

export function StandingsView({ data }: StandingsViewProps) {
  const [subTab, setSubTab] = useState<StandingsTab>('points');
  const [showDemoSamples, setShowDemoSamples] = useState(false);

  const studentRankings = buildSupabaseRankingTables({
    houses: data.houses,
    events: data.events,
    entries: data.entries,
    results: data.publishedResults,
    scoringConfig: data.scoringConfig,
    includeDemoInPoints: false,
  }).studentRankings;

  const getEventName = (eventId: string) => {
    const ev = data.events.find((e) => e.event_id === eventId);
    return ev ? `${ev.displayName ?? ev.event_name} (${ev.gender_group})` : eventId;
  };

  const getHouseName = (houseId: string) =>
    data.houses.find((h) => h.id === houseId)?.name ?? houseId;

  const maxPoints = Math.max(
    1,
    ...data.standings.championshipTable.map((h) => h.totalPoints),
  );

  return (
    <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8 pb-20">
      {/* Header & Controls */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 border-b border-stone-200 pb-6">
        <div>
          <p className="text-xs font-medium text-stone-500">
            Confirmed Scoring Scheme v2.0 ·{' '}
            {data.settings.standingsFinalised
              ? 'Official Finalised Championship Standings'
              : 'Provisional Standings — Subject to Final Sports Committee Sign-Off'}
          </p>
          <h1 className="font-display text-4xl sm:text-5xl font-bold text-[#141413] mt-1">
            Standings, Medals & Official Results
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-3 no-print">
          <div
            role="tablist"
            aria-label="Standings sections"
            className="flex flex-wrap max-w-full items-center gap-1 p-1 bg-[#EFECE6] rounded-lg"
          >
            {(
              [
                { id: 'points', label: 'Championship Points' },
                { id: 'medals', label: 'Separate Medal Table' },
                {
                  id: 'students',
                  label: `Student Rankings (${studentRankings.length})`,
                },
                {
                  id: 'results',
                  label: `Published Results (${data.publishedResults.length})`,
                },
                { id: 'rules', label: 'Scoring Guide v2.0' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={subTab === tab.id}
                onClick={() => setSubTab(tab.id)}
                className={`px-3.5 py-2 text-xs sm:text-sm font-medium rounded-md whitespace-nowrap transition-colors cursor-pointer ${
                  subTab === tab.id
                    ? 'bg-white text-[#141413] shadow-xs'
                    : 'text-stone-600 hover:text-[#141413]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold rounded-md border border-stone-300 bg-white text-[#141413] hover:bg-stone-100 cursor-pointer whitespace-nowrap"
          >
            <Printer className="w-4 h-4" />
            Print Standings
          </button>
        </div>
      </div>

      {/* Provisional Status Notice */}
      {!data.settings.standingsFinalised && (
        <div className="p-4 rounded-xl bg-white border border-stone-300 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-sm">
          <p className="text-stone-800">
            <strong>Provisional Indicator:</strong> Standings reflect only{' '}
            <strong>approved and published</strong> official results. Pending
            draft or judge-submitted scores contribute <strong>0 points</strong>{' '}
            until verified and published by the Sports Committee.
          </p>
          <span className="font-mono text-xs text-stone-500 whitespace-nowrap">
            {data.standings.totalApprovedPublishedResults} approved results counted
          </span>
        </div>
      )}

      {/* SUBTAB 1: OVERALL HOUSE CHAMPIONSHIP POINTS TABLE */}
      {subTab === 'points' && (
        <div className="space-y-8">
          <section className="bg-white border border-stone-200 rounded-xl overflow-x-auto">
            <div className="p-5 border-b border-stone-200 flex flex-wrap items-baseline justify-between gap-4">
              <div>
                <h2 className="font-display text-2xl font-bold text-[#141413]">
                  Overall House Championship Table
                </h2>
                <p className="text-xs text-stone-600 mt-0.5">
                  Determined strictly by total approved championship points (tie-breaker: Gold → Silver → Bronze).
                </p>
              </div>
              <p className="text-xs font-mono text-stone-500">
                Derived dynamically from approved results
              </p>
            </div>

            <table className="w-full text-sm text-left">
              <thead className="bg-[#EFECE6] text-stone-700 text-xs border-b border-stone-200">
                <tr>
                  <th className="py-3 px-4 font-semibold">Rank</th>
                  <th className="py-3 px-4 font-semibold">House</th>
                  <th className="py-3 px-4 font-semibold text-right">Individual</th>
                  <th className="py-3 px-4 font-semibold text-right">Badminton</th>
                  <th className="py-3 px-4 font-semibold text-right">Relays</th>
                  <th className="py-3 px-4 font-semibold text-right">Team Sports</th>
                  <th className="py-3 px-4 font-semibold text-right">Total Points</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-200">
                {data.standings.championshipTable.map((row) => {
                  const house = data.houses.find((h) => h.id === row.houseId)!;
                  const barPct =
                    row.totalPoints > 0
                      ? Math.max(4, Math.round((row.totalPoints / maxPoints) * 100))
                      : 0;
                  return (
                    <tr key={row.houseId}>
                      <td className="py-4 px-4 font-mono tabular-nums font-semibold text-[#141413]">
                        {row.isJointRank ? `=${row.rank}` : row.rank}
                      </td>
                      <td className="py-4 px-4">
                        <div className="flex items-center gap-3">
                          <HouseCrest house={house} size="sm" />
                          <div className="min-w-[140px]">
                            <p className="font-semibold text-[#141413]">
                              {row.houseName}
                            </p>
                            <p className="text-xs text-stone-500">
                              {row.group} · {row.colourName}
                            </p>
                            <div className="mt-1.5 h-1.5 w-32 bg-stone-100 rounded-full overflow-hidden">
                              <div
                                className="h-full rounded-full"
                                style={{
                                  width: `${barPct}%`,
                                  backgroundColor:
                                    house.id === 'group-b' ? '#78716C' : house.brandHex,
                                }}
                              />
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="py-4 px-4 text-right font-mono tabular-nums text-stone-700">
                        {formatPoints(row.breakdown.individual)}
                      </td>
                      <td className="py-4 px-4 text-right font-mono tabular-nums text-stone-700">
                        {formatPoints(row.breakdown.badminton)}
                      </td>
                      <td className="py-4 px-4 text-right font-mono tabular-nums text-stone-700">
                        {formatPoints(row.breakdown.relay)}
                      </td>
                      <td className="py-4 px-4 text-right font-mono tabular-nums text-stone-700">
                        {formatPoints(row.breakdown.team)}
                      </td>
                      <td className="py-4 px-4 text-right font-mono tabular-nums text-lg font-bold text-[#141413]">
                        {formatPoints(row.totalPoints)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </section>

          {/* Event-by-Event Transparent Score Breakdown */}
          <section className="bg-white border border-stone-200 rounded-xl overflow-x-auto">
            <div className="p-5 border-b border-stone-200">
              <h2 className="font-display text-2xl font-bold text-[#141413]">
                Event-by-Event Score Breakdown
              </h2>
              <p className="text-xs text-stone-600 mt-0.5">
                Every house total above is the exact sum of these approved event contributions.
              </p>
            </div>

            {data.standings.eventBreakdowns.length === 0 ? (
              <div className="p-8 text-center text-sm text-stone-600">
                No approved scoring events have been published yet. Once an
                Administrator approves and publishes results in the Staff Portal,
                the full event-by-event breakdown appears here automatically.
              </div>
            ) : (
              <table className="w-full text-sm text-left">
                <thead className="bg-[#EFECE6] text-stone-700 text-xs border-b border-stone-200">
                  <tr>
                    <th className="py-3 px-4 font-semibold">Event</th>
                    <th className="py-3 px-4 font-semibold">Category</th>
                    <th className="py-3 px-4 font-semibold text-right">PATRIOT</th>
                    <th className="py-3 px-4 font-semibold text-right">EMIZANO</th>
                    <th className="py-3 px-4 font-semibold text-right">ROZARIO</th>
                    <th className="py-3 px-4 font-semibold text-right">CATALONIA</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-200">
                  {data.standings.eventBreakdowns.map((ev) => (
                    <tr key={ev.eventId}>
                      <td className="py-3 px-4 font-medium text-[#141413]">
                        {ev.eventName}{' '}
                        <span className="text-xs text-stone-500">
                          ({ev.genderGroup})
                        </span>
                      </td>
                      <td className="py-3 px-4 text-xs capitalize text-stone-600">
                        {ev.scoringCategory}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums">
                        {formatPoints(ev.pointsByHouse['group-a'])}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums">
                        {formatPoints(ev.pointsByHouse['group-b'])}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums">
                        {formatPoints(ev.pointsByHouse['group-c'])}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums">
                        {formatPoints(ev.pointsByHouse['group-d'])}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>
        </div>
      )}

      {/* SUBTAB 2: SEPARATE MEDAL TABLE */}
      {subTab === 'medals' && (
        <section className="bg-white border border-stone-200 rounded-xl overflow-x-auto">
          <div className="p-5 border-b border-stone-200">
            <h2 className="font-display text-2xl font-bold text-[#141413]">
              Separate House Medal Table
            </h2>
            <p className="text-xs text-stone-600 mt-0.5">
              Ranked by Gold → Silver → Bronze. Does NOT override the
              points-based Overall House Champion. Team & relay podiums count as
              ONE house medal per event.
            </p>
          </div>

          <table className="w-full text-sm text-left">
            <thead className="bg-[#EFECE6] text-stone-700 text-xs border-b border-stone-200">
              <tr>
                <th className="py-3 px-4 font-semibold">Rank</th>
                <th className="py-3 px-4 font-semibold">House</th>
                <th className="py-3 px-4 font-semibold text-right">Gold</th>
                <th className="py-3 px-4 font-semibold text-right">Silver</th>
                <th className="py-3 px-4 font-semibold text-right">Bronze</th>
                <th className="py-3 px-4 font-semibold text-right">Total Medals</th>
                <th className="py-3 px-4 font-semibold text-right">Points Ref.</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-200">
              {data.standings.medalTable.map((row) => {
                const house = data.houses.find((h) => h.id === row.houseId)!;
                return (
                  <tr key={row.houseId}>
                    <td className="py-4 px-4 font-mono tabular-nums font-semibold">
                      {row.isJointRank ? `=${row.rank}` : row.rank}
                    </td>
                    <td className="py-4 px-4">
                      <div className="flex items-center gap-3">
                        <HouseCrest house={house} size="sm" />
                        <div>
                          <p className="font-semibold text-[#141413]">
                            {row.houseName}
                          </p>
                          <p className="text-xs text-stone-500">
                            {row.group} · {row.colourName}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="py-4 px-4 text-right font-mono tabular-nums font-semibold text-[#9A6B1C]">
                      {row.gold}
                    </td>
                    <td className="py-4 px-4 text-right font-mono tabular-nums font-semibold text-stone-600">
                      {row.silver}
                    </td>
                    <td className="py-4 px-4 text-right font-mono tabular-nums font-semibold text-amber-900">
                      {row.bronze}
                    </td>
                    <td className="py-4 px-4 text-right font-mono tabular-nums font-bold text-[#141413]">
                      {row.totalMedals}
                    </td>
                    <td className="py-4 px-4 text-right font-mono tabular-nums text-stone-500">
                      {formatPoints(row.totalPoints)} pts
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </section>
      )}

      {/* SUBTAB 2B: INDIVIDUAL STUDENT RANKINGS LEADERBOARD */}
      {subTab === 'students' && (
        <section
          data-testid="public-student-rankings-table"
          className="bg-white border border-stone-200 rounded-xl overflow-x-auto"
        >
          <div className="p-5 border-b border-stone-200 flex flex-wrap items-baseline justify-between gap-4">
            <div>
              <h2 className="font-display text-2xl font-bold text-[#141413]">
                Individual Student Rankings & Points Leaderboard
              </h2>
              <p className="text-xs text-stone-600 mt-0.5">
                Ranked by official championship points contributed → Gold →
                Silver → Bronze → Best Placement. Synced with Supabase (
                <code>invictus_student_entries</code>).
              </p>
            </div>
            <p className="text-xs font-mono text-stone-500">
              {studentRankings.length} registered student athletes
            </p>
          </div>

          <table className="w-full text-sm text-left">
            <thead className="bg-[#EFECE6] text-stone-700 text-xs border-b border-stone-200">
              <tr>
                <th className="py-3 px-4 font-semibold">Rank</th>
                <th className="py-3 px-4 font-semibold">Student Athlete</th>
                <th className="py-3 px-4 font-semibold">House & Division</th>
                <th className="py-3 px-4 font-semibold">Entered Events</th>
                <th className="py-3 px-4 font-semibold text-center">
                  Medals (G/S/B)
                </th>
                <th className="py-3 px-4 font-semibold text-right">
                  Best Finish
                </th>
                <th className="py-3 px-4 font-semibold text-right">
                  Points Contributed
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-200">
              {studentRankings.map((student) => (
                <tr key={student.id}>
                  <td className="py-3.5 px-4 font-mono tabular-nums font-bold text-[#1B2A4A]">
                    #{student.student_rank}
                  </td>
                  <td className="py-3.5 px-4">
                    <p className="font-semibold text-[#141413]">
                      {student.display_name}
                    </p>
                    <p className="text-xs text-stone-500 font-mono">
                      {student.id}
                      {student.squad_role ? ` · ${student.squad_role}` : ''}
                      {student.is_demo ? ' · Demo Sample' : ''}
                    </p>
                  </td>
                  <td className="py-3.5 px-4">
                    <p className="font-semibold text-[#141413]">
                      {student.house_name}
                    </p>
                    <p className="text-xs text-stone-500">
                      {student.gender_category}
                    </p>
                  </td>
                  <td className="py-3.5 px-4 text-xs text-stone-700">
                    {student.event_names.join(', ')}
                    {student.results_summary && (
                      <p className="text-[11px] font-mono text-emerald-800 mt-0.5">
                        {student.results_summary}
                      </p>
                    )}
                  </td>
                  <td className="py-3.5 px-4 text-center font-mono tabular-nums text-xs">
                    {student.medals_gold} / {student.medals_silver} /{' '}
                    {student.medals_bronze}
                  </td>
                  <td className="py-3.5 px-4 text-right font-mono tabular-nums text-xs">
                    {student.best_position !== null
                      ? `#${student.best_position}`
                      : '—'}
                  </td>
                  <td className="py-3.5 px-4 text-right font-mono tabular-nums font-bold text-[#141413]">
                    {formatPoints(student.points_contributed)} pts
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      {/* SUBTAB 3: PUBLISHED OFFICIAL RESULTS (+ OPTIONAL DEMO SANDBOX VIEW) */}
      {subTab === 'results' && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <p className="text-sm text-stone-600">
              Showing officially approved & published results. Revisions and
              corrections are permanently traceable.
            </p>
            <button
              type="button"
              onClick={() => setShowDemoSamples((prev) => !prev)}
              className="px-3.5 py-2 text-xs font-medium rounded-md border border-stone-300 bg-white text-stone-700 hover:bg-stone-100 cursor-pointer"
            >
              {showDemoSamples
                ? 'Hide Kit Demonstration Samples'
                : `Inspect Kit Demonstration Samples (${data.demoResults.length})`}
            </button>
          </div>

          <section className="bg-white border border-stone-200 rounded-xl overflow-x-auto">
            {data.publishedResults.length === 0 ? (
              <div className="p-10 text-center space-y-2">
                <p className="text-base font-semibold text-[#141413]">
                  No official results published yet
                </p>
                <p className="text-sm text-stone-600 max-w-lg mx-auto">
                  Results follow the mandatory approval flow: Judge entry →
                  Organiser verification → Administrator approval & publication.
                  Unapproved drafts are never shown here.
                </p>
              </div>
            ) : (
              <table className="w-full text-sm text-left">
                <thead className="bg-[#EFECE6] text-stone-700 text-xs border-b border-stone-200">
                  <tr>
                    <th className="py-3 px-4 font-semibold">Event</th>
                    <th className="py-3 px-4 font-semibold">Competitor / Team</th>
                    <th className="py-3 px-4 font-semibold">House</th>
                    <th className="py-3 px-4 font-semibold text-right">Pos / Status</th>
                    <th className="py-3 px-4 font-semibold text-right">Mark / Score</th>
                    <th className="py-3 px-4 font-semibold text-right">Medal</th>
                    <th className="py-3 px-4 font-semibold text-right">Revision</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-200">
                  {data.publishedResults.map((res) => (
                    <tr key={res.result_id}>
                      <td className="py-3.5 px-4 font-medium text-[#141413]">
                        {getEventName(res.event_id)}
                      </td>
                      <td className="py-3.5 px-4 text-[#141413]">
                        {res.competitor_or_team}
                      </td>
                      <td className="py-3.5 px-4 text-stone-700">
                        {getHouseName(res.house_id)}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums font-semibold">
                        {res.result_status === 'FINISHED'
                          ? res.position
                          : res.result_status}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums">
                        {res.performance}
                      </td>
                      <td className="py-3.5 px-4 text-right capitalize text-stone-700">
                        {res.medal_award === 'none' ? '—' : res.medal_award}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono text-xs text-stone-500">
                        Rev {res.revision}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>

          {showDemoSamples && (
            <section className="bg-[#F8F7F4] border border-stone-300 rounded-xl p-5 space-y-4">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-amber-800">
                  Demonstration Data — Not Official · 0 Championship Points
                </p>
                <h3 className="font-display text-2xl font-bold text-[#141413] mt-0.5">
                  Developer Kit Sample Result Records
                </h3>
              </div>

              <div className="bg-white border border-stone-200 rounded-lg overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="bg-[#EFECE6] text-stone-700 text-xs">
                    <tr>
                      <th className="py-2.5 px-4 font-semibold">Result ID</th>
                      <th className="py-2.5 px-4 font-semibold">Event</th>
                      <th className="py-2.5 px-4 font-semibold">Competitor</th>
                      <th className="py-2.5 px-4 font-semibold">House</th>
                      <th className="py-2.5 px-4 font-semibold text-right">Performance</th>
                      <th className="py-2.5 px-4 font-semibold text-right">Workflow State</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-200">
                    {data.demoResults.map((res) => (
                      <tr key={res.result_id}>
                        <td className="py-3 px-4 font-mono text-xs">{res.result_id}</td>
                        <td className="py-3 px-4">{getEventName(res.event_id)}</td>
                        <td className="py-3 px-4">{res.competitor_or_team}</td>
                        <td className="py-3 px-4">{getHouseName(res.house_id)}</td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums">
                          {res.performance}
                        </td>
                        <td className="py-3 px-4 text-right text-xs text-stone-600 capitalize">
                          {res.workflow_status} (Demo Only)
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}
        </div>
      )}

      {/* SUBTAB 4: OFFICIAL CONFIRMED SCORING GUIDE v2.0 */}
      {subTab === 'rules' && (
        <div className="space-y-6">
          <section className="bg-white border border-stone-200 rounded-xl p-6 space-y-6">
            <div>
              <p className="text-xs font-medium text-stone-500">
                Developer Reference Specification · Version 2.0 · 28 November 2026
              </p>
              <h2 className="font-display text-3xl font-bold text-[#141413] mt-1">
                Confirmed House Championship Points & Medal Rules
              </h2>
            </div>

            <div className="overflow-x-auto border border-stone-200 rounded-lg">
              <table className="w-full text-sm text-left">
                <thead className="bg-[#EFECE6] text-stone-800 text-xs">
                  <tr>
                    <th className="py-3 px-4 font-semibold">Final Position</th>
                    <th className="py-3 px-4 font-semibold text-right">
                      Individual Athletics / All Badminton Formats
                    </th>
                    <th className="py-3 px-4 font-semibold text-right">
                      Relay Events (4×100 m, 4×400 m)
                    </th>
                    <th className="py-3 px-4 font-semibold text-right">
                      Other Team Sports (Football, Cricket, Kho-Kho)
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-200 font-mono tabular-nums">
                  {(['1', '2', '3', '4'] as const).map((pos) => (
                    <tr key={pos}>
                      <td className="py-3 px-4 font-sans font-semibold text-[#141413]">
                        {pos === '1'
                          ? '1st Place'
                          : pos === '2'
                            ? '2nd Place'
                            : pos === '3'
                              ? '3rd Place'
                              : '4th Place or below'}
                      </td>
                      <td className="py-3 px-4 text-right">
                        {data.scoringConfig.scoring.individual[pos]}
                      </td>
                      <td className="py-3 px-4 text-right">
                        {data.scoringConfig.scoring.relay[pos]}
                      </td>
                      <td className="py-3 px-4 text-right">
                        {data.scoringConfig.scoring.team[pos]}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-sm text-stone-700 leading-relaxed pt-2">
              <div className="space-y-2.5">
                <h3 className="font-semibold text-[#141413]">
                  Key Eligibility & Tie-Splitting Rules
                </h3>
                <ul className="space-y-2 list-disc pl-5">
                  <li>
                    <strong>Same-house cumulative individual finishes:</strong>{' '}
                    Every eligible and officially placed athlete earns points. Two
                    athletes from the same house taking 1st and 2nd earn{' '}
                    <span className="font-mono">10 + 6 = 16</span> points.
                  </li>
                  <li>
                    <strong>Badminton exception:</strong> All badminton formats
                    (boys’/girls’ singles, doubles, and team format) use{' '}
                    <span className="font-mono">10 / 6 / 4 / 0</span>, never{' '}
                    <span className="font-mono">20 / 12 / 8 / 0</span>.
                  </li>
                  <li>
                    <strong>Shared placings / Ties:</strong> Split points for all
                    occupied positions equally without premature rounding (e.g.
                    two tied for 1st individual = <span className="font-mono">(10+6)/2 = 8</span>{' '}
                    each; next is 3rd with <span className="font-mono">4</span>; two tied for 2nd relay ={' '}
                    <span className="font-mono">7.5</span> each).
                  </li>
                </ul>
              </div>

              <div className="space-y-2.5">
                <h3 className="font-semibold text-[#141413]">
                  Approval, Medals & Corrections Governance
                </h3>
                <ul className="space-y-2 list-disc pl-5">
                  <li>
                    <strong>Zero participation or bonus points:</strong> DNS, DNF,
                    DQ, withdrawn, unranked, canceled, and pending results earn{' '}
                    <span className="font-mono">0</span> points.
                  </li>
                  <li>
                    <strong>Separate Medal Table:</strong> Team and relay podiums
                    count as ONE house medal per event. Medals for ties are stored
                    explicitly per sport rules.
                  </li>
                  <li>
                    <strong>Mandatory Approval Pipeline:</strong> Draft → Submitted
                    → Verified → Published. Corrections increment revision numbers
                    with attributable audit trails and recalculate public totals
                    immediately.
                  </li>
                </ul>
              </div>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
