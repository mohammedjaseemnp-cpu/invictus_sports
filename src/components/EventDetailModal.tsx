import { Bookmark, BookmarkCheck, Calendar, MapPin, Trophy, Users, X } from 'lucide-react';
import type {
  AthleteEntry,
  EventResult,
  House,
  ScoringSchemeConfig,
  SportEvent,
  Venue,
} from '../domain/types';

interface EventDetailModalProps {
  event: SportEvent | null;
  venues: Venue[];
  houses: House[];
  entries: AthleteEntry[];
  publishedResults: EventResult[];
  scoringConfig: ScoringSchemeConfig;
  isFollowed: boolean;
  onToggleFollow: (eventId: string) => void;
  onClose: () => void;
}

export function EventDetailModal({
  event,
  venues,
  houses,
  entries,
  publishedResults,
  scoringConfig,
  isFollowed,
  onToggleFollow,
  onClose,
}: EventDetailModalProps) {
  if (!event) return null;

  const venue = event.venueId
    ? venues.find((v) => v.id === event.venueId)
    : null;
  const scale = scoringConfig.scoring[event.scoring_category];
  const eventEntries = entries.filter((e) => e.eventIds.includes(event.event_id));
  const eventResults = publishedResults
    .filter((r) => r.event_id === event.event_id)
    .sort((a, b) => (a.position ?? 99) - (b.position ?? 99));

  const getHouseName = (id: string) =>
    houses.find((h) => h.id === id)?.name ?? id;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="event-detail-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl max-h-[88vh] overflow-y-auto bg-white rounded-xl border border-stone-200 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 p-6 border-b border-stone-200">
          <div>
            <p className="text-xs font-medium text-stone-500">
              {event.category} · {event.subcategory} · {event.gender_group} ·{' '}
              <span className="font-mono">{event.event_id}</span>
            </p>
            <h2
              id="event-detail-title"
              className="mt-1 font-display text-3xl font-bold text-[#141413]"
            >
              {event.displayName ?? event.event_name}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close event details"
            className="inline-flex items-center justify-center w-10 h-10 rounded-md border border-stone-200 text-stone-600 hover:bg-stone-100 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-6">
          {/* Core facts grid */}
          <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 pb-6 border-b border-stone-200 text-sm">
            <div className="flex items-start gap-2.5">
              <Calendar className="w-4 h-4 text-stone-500 mt-0.5 shrink-0" />
              <div>
                <dt className="text-xs text-stone-500">Scheduled Date & Time</dt>
                <dd className="font-medium text-[#141413] font-mono tabular-nums mt-0.5">
                  {event.date} · {event.startTime ?? 'Time to be announced'}
                </dd>
              </div>
            </div>

            <div className="flex items-start gap-2.5">
              <MapPin className="w-4 h-4 text-stone-500 mt-0.5 shrink-0" />
              <div>
                <dt className="text-xs text-stone-500">Venue</dt>
                <dd className="font-medium text-[#141413] mt-0.5">
                  {venue
                    ? `${venue.name}, ${venue.city}`
                    : event.venueId || 'To be announced'}
                </dd>
              </div>
            </div>

            <div className="flex items-start gap-2.5">
              <Trophy className="w-4 h-4 text-stone-500 mt-0.5 shrink-0" />
              <div>
                <dt className="text-xs text-stone-500">
                  Confirmed Points Scale ({event.scoring_category})
                </dt>
                <dd className="font-mono tabular-nums font-medium text-[#141413] mt-0.5">
                  1st: {scale['1']} · 2nd: {scale['2']} · 3rd: {scale['3']} · 4th+: 0
                </dd>
                {event.scoring_category === 'badminton' && (
                  <p className="text-xs text-stone-600 mt-1">
                    Confirmed rule: all badminton formats (singles, doubles, team)
                    follow the 10 / 6 / 4 / 0 individual scale.
                  </p>
                )}
              </div>
            </div>

            <div className="flex items-start gap-2.5">
              <Users className="w-4 h-4 text-stone-500 mt-0.5 shrink-0" />
              <div>
                <dt className="text-xs text-stone-500">Format & Roster Rules</dt>
                <dd className="font-medium text-[#141413] mt-0.5">
                  {event.competitionFormat}
                  {event.minParticipants && event.maxParticipants
                    ? ` · Squad ${event.minParticipants}–${event.maxParticipants}`
                    : ''}
                  {event.teamRosterMin && event.teamRosterMax
                    ? ` · Gender Squad ${event.teamRosterMin}–${event.teamRosterMax} (max ${event.maxSubstitutesPerGender ?? 1} sub)`
                    : ''}
                </dd>
              </div>
            </div>
          </dl>

          {/* Official notes / pending clarifications */}
          {(event.sourceNote || event.limitScope || event.formatClarificationNeeded) && (
            <div className="p-4 rounded-lg bg-[#F8F7F4] border border-stone-200 space-y-2 text-sm text-stone-700">
              <p className="text-xs font-semibold text-stone-900">
                Official Event Notes & Clarifications
              </p>
              {event.sourceNote && <p>{event.sourceNote}</p>}
              {event.limitScope && <p>{event.limitScope}</p>}
              {event.formatClarificationNeeded && (
                <p className="text-stone-600">{event.formatClarificationNeeded}</p>
              )}
            </div>
          )}

          {/* Published official results */}
          <div>
            <h3 className="text-sm font-semibold text-[#141413] mb-3">
              Published Official Results ({eventResults.length})
            </h3>
            {eventResults.length === 0 ? (
              <p className="text-sm text-stone-600 py-4 px-4 rounded-lg border border-stone-200 bg-[#F8F7F4]">
                No approved results have been published for this event yet. Pending
                or draft judge entries are excluded until verified and published.
              </p>
            ) : (
              <div className="overflow-x-auto border border-stone-200 rounded-lg">
                <table className="w-full text-sm text-left">
                  <thead className="bg-[#EFECE6] text-stone-700 text-xs">
                    <tr>
                      <th className="py-2.5 px-3 font-semibold">Pos</th>
                      <th className="py-2.5 px-3 font-semibold">Competitor / Team</th>
                      <th className="py-2.5 px-3 font-semibold">House</th>
                      <th className="py-2.5 px-3 font-semibold text-right">Mark / Score</th>
                      <th className="py-2.5 px-3 font-semibold text-right">Medal</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-200">
                    {eventResults.map((res) => (
                      <tr key={res.result_id}>
                        <td className="py-2.5 px-3 font-mono tabular-nums font-semibold">
                          {res.result_status === 'FINISHED'
                            ? res.position
                            : res.result_status}
                        </td>
                        <td className="py-2.5 px-3 font-medium text-[#141413]">
                          {res.competitor_or_team}
                          {res.revision > 1 && (
                            <span className="ml-2 text-xs text-stone-500 font-mono">
                              Rev {res.revision}
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-stone-700">
                          {getHouseName(res.house_id)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                          {res.performance}
                        </td>
                        <td className="py-2.5 px-3 text-right capitalize text-stone-700">
                          {res.medal_award === 'none' ? '—' : res.medal_award}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Registered entries */}
          <div>
            <h3 className="text-sm font-semibold text-[#141413] mb-3">
              Registered Entries ({eventEntries.length})
            </h3>
            {eventEntries.length === 0 ? (
              <p className="text-sm text-stone-600">
                Official start lists for this event are To be announced.
              </p>
            ) : (
              <ul className="divide-y divide-stone-200 border border-stone-200 rounded-lg">
                {eventEntries.map((entry) => (
                  <li
                    key={entry.id}
                    className="px-4 py-2.5 flex items-center justify-between text-sm"
                  >
                    <div>
                      <span className="font-medium text-[#141413]">
                        {entry.displayName}
                      </span>
                      <span className="text-stone-500 ml-2 text-xs">
                        {getHouseName(entry.houseId)} · {entry.genderCategory}
                      </span>
                    </div>
                    <span className="text-xs text-stone-500 font-mono">
                      {entry.isDemo ? 'Demo Sample' : 'Approved Entry'}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Actions */}
          <div className="pt-2 flex flex-wrap items-center justify-between gap-3 border-t border-stone-200">
            <button
              type="button"
              onClick={() => onToggleFollow(event.event_id)}
              className={`inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold rounded-md transition-colors cursor-pointer ${
                isFollowed
                  ? 'bg-[#1B2A4A] text-white'
                  : 'border border-stone-300 text-[#141413] hover:bg-stone-100'
              }`}
            >
              {isFollowed ? (
                <>
                  <BookmarkCheck className="w-4 h-4" />
                  Saved in My Planner
                </>
              ) : (
                <>
                  <Bookmark className="w-4 h-4" />
                  Add to My Planner
                </>
              )}
            </button>

            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-stone-700 hover:text-[#141413] cursor-pointer"
            >
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
