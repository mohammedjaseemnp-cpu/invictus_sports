import { useState } from 'react';
import {
  Award,
  Calendar,
  Palette,
  RotateCcw,
  Shield,
  Swords,
  Trophy,
  Users,
  X,
} from 'lucide-react';
import { computeHouseProfileStats } from '../domain/houseThemeEngine';
import { formatPoints } from '../domain/scoringEngine';
import type {
  HouseId,
  PublicBootstrapPayload,
  SportEvent,
} from '../domain/types';
import { HouseCrest } from './HouseCrest';

interface HouseIdentityModalProps {
  houseId: HouseId | null;
  data: PublicBootstrapPayload;
  activeThemeHouseId: HouseId | null;
  onSelectHouse: (houseId: HouseId) => void;
  onResetTheme: () => void;
  onSelectEvent: (event: SportEvent) => void;
  onClose: () => void;
}

type ModalTab = 'overview' | 'participants' | 'events' | 'fixtures';

export function HouseIdentityModal({
  houseId,
  data,
  activeThemeHouseId,
  onSelectHouse,
  onResetTheme,
  onSelectEvent,
  onClose,
}: HouseIdentityModalProps) {
  const [activeTab, setActiveTab] = useState<ModalTab>('overview');

  if (!houseId) return null;

  const profile = computeHouseProfileStats({
    houseId,
    houses: data.houses,
    events: data.events,
    entries: data.entries,
    publishedResults: data.publishedResults,
    fixtures: data.fixtures,
    standings: data.standings,
    scoringConfig: data.scoringConfig,
  });

  const { house, theme } = profile;
  const isThemeActive = activeThemeHouseId === house.id;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="house-identity-modal-title"
      data-testid="house-identity-modal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-xs p-3 sm:p-4 transition-opacity duration-300"
      onClick={onClose}
    >
      <div
        className="w-full max-w-4xl max-h-[90vh] overflow-y-auto rounded-2xl border shadow-2xl transition-all duration-500 bg-white"
        style={{
          borderColor: theme.borderHex,
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Hero Banner in House Theme Colour */}
        <div
          className="p-6 sm:p-8 border-b transition-colors duration-500"
          style={{
            backgroundColor: theme.cardTintHex,
            borderColor: theme.borderHex,
          }}
        >
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex items-center gap-4 sm:gap-5">
              <HouseCrest house={house} size="lg" />
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className="px-2.5 py-0.5 text-xs font-mono font-semibold uppercase rounded"
                    style={{
                      backgroundColor: theme.badgeBgHex,
                      color: theme.badgeTextHex,
                    }}
                  >
                    {house.group} · {house.colourName}
                  </span>
                  <span className="text-xs font-mono text-stone-600">
                    Championship Rank{' '}
                    {profile.isJointChampionshipRank
                      ? `=${profile.championshipRank}`
                      : `#${profile.championshipRank}`}
                  </span>
                </div>

                <h2
                  id="house-identity-modal-title"
                  className="font-display text-4xl sm:text-5xl font-bold text-[#141413] mt-1.5 tracking-tight"
                >
                  {house.name}
                </h2>
                <p className="text-xs sm:text-sm text-stone-700 mt-1">
                  Official Competing House · Invictus 2.0 Sports Day 2026 ·{' '}
                  <strong>{profile.totalParticipants}</strong> registered student
                  participant{profile.totalParticipants === 1 ? '' : 's'} across{' '}
                  <strong>{profile.distinctEventsEnteredCount}</strong> event
                  {profile.distinctEventsEnteredCount === 1 ? '' : 's'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              {isThemeActive ? (
                <button
                  type="button"
                  onClick={onResetTheme}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-md border border-stone-300 bg-white text-[#141413] hover:bg-stone-100 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Default Theme
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => onSelectHouse(house.id)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-md cursor-pointer"
                  style={{
                    backgroundColor: theme.primaryHex,
                    color: theme.accentTextHex,
                  }}
                >
                  <Palette className="w-3.5 h-3.5" />
                  Apply {house.name} Theme
                </button>
              )}

              <button
                type="button"
                onClick={onClose}
                aria-label="Close house identity profile"
                className="inline-flex items-center justify-center w-10 h-10 rounded-md border border-stone-300 bg-white text-stone-700 hover:bg-stone-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Quick House Switcher Bar */}
          <div className="mt-5 pt-4 border-t border-stone-200/80 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold text-stone-600 mr-1">
                Switch House & Website Theme:
              </span>
              {data.houses.map((h) => {
                const selected = h.id === house.id;
                return (
                  <button
                    key={h.id}
                    type="button"
                    onClick={() => onSelectHouse(h.id)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md border transition-all cursor-pointer ${
                      selected
                        ? 'shadow-xs scale-[1.02]'
                        : 'bg-white/80 border-stone-300 text-stone-700 hover:bg-white'
                    }`}
                    style={
                      selected
                        ? {
                            backgroundColor: theme.primaryHex,
                            color: theme.accentTextHex,
                            borderColor: theme.primaryHex,
                          }
                        : undefined
                    }
                  >
                    <span
                      className="w-2.5 h-2.5 rounded-xs border border-black/15"
                      style={{ backgroundColor: h.brandHex }}
                    />
                    {h.name}
                  </button>
                );
              })}
            </div>

            {isThemeActive && (
              <span className="text-xs font-mono text-stone-700 flex items-center gap-1.5">
                <span
                  className="inline-block w-2 h-2 rounded-full"
                  style={{ backgroundColor: theme.primaryHex }}
                />
                {house.name} Website Theme Active
              </span>
            )}
          </div>
        </div>

        {/* Key Participation & Championship Metrics Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-stone-200 border-b border-stone-200 bg-[#F8F7F4]">
          <div className="p-4">
            <p className="text-xs text-stone-500 flex items-center gap-1.5">
              <Users className="w-3.5 h-3.5" />
              Total Participants
            </p>
            <p className="font-mono tabular-nums text-2xl font-bold text-[#141413] mt-1">
              {profile.totalParticipants}
            </p>
            <p className="text-[11px] text-stone-600 mt-0.5 font-mono">
              Boys: {profile.boysCount} · Girls: {profile.girlsCount}
            </p>
          </div>

          <div className="p-4">
            <p className="text-xs text-stone-500 flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5" />
              Events Contested
            </p>
            <p className="font-mono tabular-nums text-2xl font-bold text-[#141413] mt-1">
              {profile.distinctEventsEnteredCount}{' '}
              <span className="text-xs font-normal text-stone-500">/ 25</span>
            </p>
            <p className="text-[11px] text-stone-600 mt-0.5 font-mono">
              {profile.athleticsEventsEnteredCount} Athletics ·{' '}
              {profile.teamSportsEventsEnteredCount} Team
            </p>
          </div>

          <div className="p-4">
            <p className="text-xs text-stone-500 flex items-center gap-1.5">
              <Trophy className="w-3.5 h-3.5" />
              Approved Points
            </p>
            <p className="font-mono tabular-nums text-2xl font-bold text-[#141413] mt-1">
              {formatPoints(profile.totalPoints)}{' '}
              <span className="text-xs font-normal text-stone-500">pts</span>
            </p>
            <p className="text-[11px] text-stone-600 mt-0.5 font-mono">
              Rank{' '}
              {profile.isJointChampionshipRank
                ? `=${profile.championshipRank}`
                : `#${profile.championshipRank}`}{' '}
              Overall
            </p>
          </div>

          <div className="p-4">
            <p className="text-xs text-stone-500 flex items-center gap-1.5">
              <Award className="w-3.5 h-3.5" />
              Medal Tally (G / S / B)
            </p>
            <p className="font-mono tabular-nums text-2xl font-bold text-[#141413] mt-1">
              {profile.gold} / {profile.silver} / {profile.bronze}
            </p>
            <p className="text-[11px] text-stone-600 mt-0.5 font-mono">
              Total Medals: {profile.totalMedals}
            </p>
          </div>
        </div>

        {/* Navigation Tabs inside House Profile */}
        <div className="px-6 pt-4 border-b border-stone-200 bg-white flex flex-wrap items-center gap-2">
          {(
            [
              {
                id: 'overview',
                label: 'House Overview & Points Breakdown',
              },
              {
                id: 'participants',
                label: `Student Participants (${profile.totalParticipants})`,
              },
              {
                id: 'events',
                label: `Events Entered (${profile.distinctEventsEnteredCount})`,
              },
              {
                id: 'fixtures',
                label: `Knockout Matches (${profile.knockoutFixtures.length})`,
              },
            ] as const
          ).map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`px-3.5 py-2 text-xs sm:text-sm font-semibold rounded-t-lg border-b-2 transition-colors cursor-pointer ${
                  active
                    ? 'text-[#141413]'
                    : 'text-stone-600 border-transparent hover:text-[#141413]'
                }`}
                style={
                  active
                    ? {
                        borderColor: theme.primaryHex,
                        backgroundColor: theme.cardTintHex,
                      }
                    : undefined
                }
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Modal Tab Content */}
        <div className="p-6 space-y-6">
          {activeTab === 'overview' && (
            <div className="space-y-6">
              {/* House Identity & Squad Breakdown */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                <section
                  className="p-5 rounded-xl border space-y-3"
                  style={{
                    backgroundColor: theme.cardTintHex,
                    borderColor: theme.borderHex,
                  }}
                >
                  <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-stone-700">
                    <Shield className="w-4 h-4" />
                    Official House Identity
                  </div>
                  <dl className="grid grid-cols-2 gap-3 text-sm">
                    <div>
                      <dt className="text-xs text-stone-500">House Name</dt>
                      <dd className="font-bold text-[#141413] mt-0.5">
                        {house.name}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs text-stone-500">Official Group</dt>
                      <dd className="font-semibold text-[#141413] mt-0.5">
                        {house.group} (Code {house.code})
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs text-stone-500">House Colour</dt>
                      <dd className="font-semibold text-[#141413] mt-0.5 flex items-center gap-2">
                        <span
                          className="inline-block w-3.5 h-3.5 rounded-xs border border-stone-400"
                          style={{ backgroundColor: house.brandHex }}
                        />
                        {house.colourName} ({house.brandHex})
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs text-stone-500">Squad Roster</dt>
                      <dd className="font-mono font-semibold text-[#141413] mt-0.5">
                        {profile.totalParticipants} Student
                        {profile.totalParticipants === 1 ? '' : 's'} (
                        {profile.boysCount}B / {profile.girlsCount}G)
                      </dd>
                    </div>
                  </dl>
                </section>

                {/* Category Points Breakdown */}
                <section className="p-5 rounded-xl border border-stone-200 bg-[#F8F7F4] space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold uppercase tracking-wider text-stone-700">
                      Points Breakdown by Scoring Scale (v2.0)
                    </span>
                    <span className="font-mono text-xs font-bold text-[#141413]">
                      Total: {formatPoints(profile.totalPoints)} pts
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-3 text-sm">
                    <div className="p-3 bg-white rounded-lg border border-stone-200">
                      <p className="text-xs text-stone-500">
                        Individual Athletics (10/6/4/0)
                      </p>
                      <p className="font-mono text-lg font-bold text-[#141413] mt-0.5">
                        {formatPoints(profile.individualPoints)} pts
                      </p>
                    </div>
                    <div className="p-3 bg-white rounded-lg border border-stone-200">
                      <p className="text-xs text-stone-500">
                        Badminton Singles & Doubles (10/6/4/0)
                      </p>
                      <p className="font-mono text-lg font-bold text-[#141413] mt-0.5">
                        {formatPoints(profile.badmintonPoints)} pts
                      </p>
                    </div>
                    <div className="p-3 bg-white rounded-lg border border-stone-200">
                      <p className="text-xs text-stone-500">
                        Relay Events (15/9/6/0)
                      </p>
                      <p className="font-mono text-lg font-bold text-[#141413] mt-0.5">
                        {formatPoints(profile.relayPoints)} pts
                      </p>
                    </div>
                    <div className="p-3 bg-white rounded-lg border border-stone-200">
                      <p className="text-xs text-stone-500">
                        Team Sports (20/12/8/0)
                      </p>
                      <p className="font-mono text-lg font-bold text-[#141413] mt-0.5">
                        {formatPoints(profile.teamPoints)} pts
                      </p>
                    </div>
                  </div>
                </section>
              </div>

              {/* Top Contributors & Recent Published Results for this House */}
              <section className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-display text-2xl font-bold text-[#141413]">
                    {house.name} Participating Athletes & Squad Members (
                    {profile.totalParticipants})
                  </h3>
                  <button
                    type="button"
                    onClick={() => setActiveTab('participants')}
                    className="text-xs font-semibold hover:underline cursor-pointer"
                    style={{ color: theme.primaryHex }}
                  >
                    View full participant table →
                  </button>
                </div>

                {profile.participants.length === 0 ? (
                  <p className="text-sm text-stone-600 p-4 rounded-xl bg-[#F8F7F4] border border-stone-200">
                    No student participants have been registered for {house.name}{' '}
                    yet. Organisers can register athletes in Staff Portal →
                    Entries & Eligibility.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {profile.participants.map((student) => (
                      <div
                        key={student.id}
                        className="p-4 rounded-xl border border-stone-200 bg-white flex items-start justify-between gap-3"
                      >
                        <div>
                          <div className="flex items-center gap-2">
                            <span
                              className="px-2 py-0.5 text-xs font-mono font-bold rounded"
                              style={{
                                backgroundColor: theme.cardTintHex,
                                color: '#141413',
                                border: `1px solid ${theme.borderHex}`,
                              }}
                            >
                              Rank #{student.student_rank}
                            </span>
                            <p className="font-semibold text-[#141413]">
                              {student.display_name}
                            </p>
                          </div>
                          <p className="text-xs text-stone-500 mt-1">
                            {student.gender_category}
                            {student.squad_role ? ` · ${student.squad_role}` : ''}{' '}
                            · <span className="font-mono">{student.id}</span>
                          </p>
                          <p className="text-xs text-stone-700 mt-1.5">
                            <strong>Events ({student.event_names.length}):</strong>{' '}
                            {student.event_names.join(', ')}
                          </p>
                        </div>

                        <div className="text-right shrink-0 font-mono">
                          <p className="text-sm font-bold text-[#141413]">
                            {formatPoints(student.points_contributed)} pts
                          </p>
                          <p className="text-[11px] text-stone-500 mt-0.5">
                            {student.medals_gold}G · {student.medals_silver}S ·{' '}
                            {student.medals_bronze}B
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>
          )}

          {activeTab === 'participants' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="font-display text-2xl font-bold text-[#141413]">
                    {house.name} Registered Student Roster (
                    {profile.totalParticipants})
                  </h3>
                  <p className="text-xs text-stone-600">
                    Showing all students registered under {house.name} (
                    {house.group}), their assigned events, medals, and points
                    contributed.
                  </p>
                </div>
                <span className="text-xs font-mono text-stone-600">
                  Boys: {profile.boysCount} · Girls: {profile.girlsCount}
                </span>
              </div>

              {profile.participants.length === 0 ? (
                <p className="text-sm text-stone-600 p-6 rounded-xl bg-[#F8F7F4] border border-stone-200 text-center">
                  No student participants registered for {house.name} yet.
                </p>
              ) : (
                <div className="overflow-x-auto border border-stone-200 rounded-xl">
                  <table className="w-full text-sm text-left">
                    <thead
                      className="text-xs text-stone-800 border-b border-stone-200"
                      style={{ backgroundColor: theme.cardTintHex }}
                    >
                      <tr>
                        <th className="py-3 px-4 font-semibold">Overall Rank</th>
                        <th className="py-3 px-4 font-semibold">Student Name</th>
                        <th className="py-3 px-4 font-semibold">Division & Role</th>
                        <th className="py-3 px-4 font-semibold">
                          Participating Events
                        </th>
                        <th className="py-3 px-4 font-semibold text-center">
                          Medals
                        </th>
                        <th className="py-3 px-4 font-semibold text-right">
                          Points
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-stone-200">
                      {profile.participants.map((student) => (
                        <tr key={student.id}>
                          <td className="py-3 px-4 font-mono font-bold text-[#141413]">
                            #{student.student_rank}
                          </td>
                          <td className="py-3 px-4">
                            <p className="font-semibold text-[#141413]">
                              {student.display_name}
                            </p>
                            <p className="text-xs font-mono text-stone-500">
                              {student.id}
                              {student.is_demo ? ' · Demo Sample' : ''}
                            </p>
                          </td>
                          <td className="py-3 px-4 text-xs text-stone-700">
                            {student.gender_category}
                            {student.squad_role ? ` · ${student.squad_role}` : ''}
                          </td>
                          <td className="py-3 px-4 text-xs text-stone-700">
                            {student.event_names.join(', ')}
                            {student.results_summary && (
                              <span className="block font-mono text-emerald-800 mt-0.5">
                                {student.results_summary}
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-4 text-center font-mono text-xs">
                            {student.medals_gold}G · {student.medals_silver}S ·{' '}
                            {student.medals_bronze}B
                          </td>
                          <td className="py-3 px-4 text-right font-mono font-bold text-[#141413]">
                            {formatPoints(student.points_contributed)} pts
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {activeTab === 'events' && (
            <div className="space-y-4">
              <div>
                <h3 className="font-display text-2xl font-bold text-[#141413]">
                  Events Contested by {house.name} (
                  {profile.distinctEventsEnteredCount})
                </h3>
                <p className="text-xs text-stone-600">
                  Click any event below to open its full event rules, venue,
                  start time, and official results.
                </p>
              </div>

              {profile.eventsParticipated.length === 0 ? (
                <p className="text-sm text-stone-600 p-6 rounded-xl bg-[#F8F7F4] border border-stone-200 text-center">
                  No specific event entries recorded for {house.name} yet.
                </p>
              ) : (
                <div className="divide-y divide-stone-200 border border-stone-200 rounded-xl">
                  {profile.eventsParticipated.map(
                    ({ event, participants, results }) => (
                      <div
                        key={event.event_id}
                        className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-[#F8F7F4]/60"
                      >
                        <div>
                          <button
                            type="button"
                            onClick={() => {
                              onClose();
                              onSelectEvent(event);
                            }}
                            className="text-left font-semibold text-[#141413] hover:underline cursor-pointer"
                          >
                            {event.displayName ?? event.event_name} (
                            {event.gender_group})
                          </button>
                          <p className="text-xs text-stone-500 font-mono mt-0.5">
                            {event.date} · {event.startTime ?? 'Time TBA'} ·{' '}
                            {event.category} ({event.subcategory})
                          </p>
                          <p className="text-xs text-stone-700 mt-1">
                            <strong>
                              {house.name} Participants ({participants.length}):
                            </strong>{' '}
                            {participants.length > 0
                              ? participants.map((p) => p.displayName).join(', ')
                              : 'Team / Squad Entry'}
                          </p>
                        </div>

                        <div className="text-left sm:text-right shrink-0">
                          {results.length > 0 ? (
                            results.map((r) => (
                              <span
                                key={r.result_id}
                                className="inline-block px-2.5 py-1 text-xs font-mono font-semibold rounded bg-emerald-50 text-emerald-900 border border-emerald-200"
                              >
                                Pos #{r.position ?? r.result_status} ·{' '}
                                {r.performance}
                              </span>
                            ))
                          ) : (
                            <span className="text-xs font-mono text-stone-500 uppercase">
                              {event.status}
                            </span>
                          )}
                        </div>
                      </div>
                    ),
                  )}
                </div>
              )}
            </div>
          )}

          {activeTab === 'fixtures' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="font-display text-2xl font-bold text-[#141413]">
                    {house.name} Knockout Football & Cricket Fixtures (
                    {profile.knockoutFixtures.length})
                  </h3>
                  <p className="text-xs text-stone-600">
                    Confirmed Day 1 (2 December 2026) knockout semifinal and
                    medal matches involving {house.name}.
                  </p>
                </div>
                <Swords className="w-5 h-5 text-stone-500" />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {profile.knockoutFixtures.map((match) => (
                  <div
                    key={match.match_id}
                    className="p-4 rounded-xl border border-stone-200 bg-[#F8F7F4] space-y-2"
                  >
                    <div className="flex items-center justify-between text-xs font-mono text-stone-500">
                      <span>
                        {match.sport.toUpperCase()} · {match.match_id} ·{' '}
                        {match.round.replace('_', ' ').toUpperCase()}
                      </span>
                      <span className="font-semibold text-[#141413]">
                        {match.status.toUpperCase()}
                      </span>
                    </div>
                    <p className="text-base font-bold text-[#141413]">
                      {match.homeDisplayName} ({match.home_score ?? '—'}){' '}
                      <span className="text-stone-400 font-normal mx-1">vs</span>{' '}
                      {match.awayDisplayName} ({match.away_score ?? '—'})
                    </p>
                    <p className="text-xs font-mono text-stone-600">
                      Kick-off: {match.scheduled_time ?? 'Time TBA'} · Venue:{' '}
                      {match.venue ?? 'To be announced'}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
