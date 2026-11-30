import { useState } from 'react';
import { Bookmark, BookmarkCheck, Calendar, MapPin, Printer } from 'lucide-react';
import type { PublicBootstrapPayload, SportEvent } from '../domain/types';
import { VenueMapSection } from '../components/VenueMapSection';

interface ScheduleVenuesViewProps {
  data: PublicBootstrapPayload;
  followedEventIds: string[];
  onToggleFollow: (eventId: string) => void;
  onSelectEvent: (event: SportEvent) => void;
}

type ScheduleTab = 'programme' | 'planner' | 'venues';

export function ScheduleVenuesView({
  data,
  followedEventIds,
  onToggleFollow,
  onSelectEvent,
}: ScheduleVenuesViewProps) {
  const [subTab, setSubTab] = useState<ScheduleTab>('programme');

  const followedEvents = data.events.filter((e) =>
    followedEventIds.includes(e.event_id),
  );

  const getVenueName = (venueId: string | null) => {
    if (!venueId) return 'To be announced';
    const v = data.venues.find((item) => item.id === venueId);
    return v ? `${v.name}, ${v.city}` : venueId;
  };

  return (
    <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8 pb-20">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 border-b border-stone-200 pb-6">
        <div>
          <p className="text-xs font-medium text-stone-500">
            Three-Day Competition Programme · Asia/Kolkata (IST)
          </p>
          <h1 className="font-display text-4xl sm:text-5xl font-bold text-[#141413] mt-1">
            Schedule, Planner & Venues
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-3 no-print max-w-full">
          <div
            role="tablist"
            aria-label="Schedule sections"
            className="flex flex-wrap items-center gap-1 p-1 bg-[#EFECE6] rounded-lg max-w-full"
          >
            {(
              [
                { id: 'programme', label: '3-Day Timetable' },
                {
                  id: 'planner',
                  label: `My Planner (${followedEvents.length})`,
                },
                { id: 'venues', label: 'Venues & Visitor Guide' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={subTab === tab.id}
                onClick={() => setSubTab(tab.id)}
                className={`px-3 py-2 text-xs sm:text-sm font-medium rounded-md whitespace-nowrap transition-colors cursor-pointer ${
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
            Print Schedule
          </button>
        </div>
      </div>

      {/* SUBTAB 1: 3-DAY PROGRAMME */}
      {subTab === 'programme' && (
        <div className="space-y-8">
          {data.schedule.map((day) => {
            const dayEvents = data.events.filter((e) => e.date === day.date);
            const venue = day.venueId
              ? data.venues.find((v) => v.id === day.venueId)
              : null;

            return (
              <section
                key={day.id}
                className="bg-white border border-stone-200 rounded-xl overflow-hidden"
              >
                <div className="p-6 bg-[#F8F7F4] border-b border-stone-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div>
                    <p className="text-xs font-mono text-stone-500">
                      {day.date} · {day.startTime ?? 'Start time: To be announced'}
                    </p>
                    <h2 className="font-display text-3xl font-bold text-[#141413] mt-0.5">
                      {day.label}
                    </h2>
                  </div>
                  <div className="text-sm text-stone-700 sm:text-right">
                    <p className="font-medium text-[#141413]">
                      {venue
                        ? venue.name
                        : day.venueId
                          ? day.venueId
                          : 'Venue: To be announced'}
                    </p>
                    <p className="text-xs text-stone-500 mt-0.5">
                      {venue
                        ? `${venue.city}, ${venue.district}, ${venue.state}`
                        : day.venueStatus}
                    </p>
                  </div>
                </div>

                <div className="divide-y divide-stone-200">
                  {dayEvents.map((ev) => {
                    const isFollowed = followedEventIds.includes(ev.event_id);
                    return (
                      <div
                        key={ev.event_id}
                        className="px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-[#F8F7F4]/60"
                      >
                        <div>
                          <button
                            type="button"
                            onClick={() => onSelectEvent(ev)}
                            className="text-left group cursor-pointer"
                          >
                            <p className="text-base font-semibold text-[#141413] group-hover:text-[#1B2A4A] group-hover:underline">
                              {ev.displayName ?? ev.event_name}
                            </p>
                          </button>
                          <p className="text-xs text-stone-500 mt-0.5">
                            {ev.gender_group} · {ev.category} · {ev.subcategory} ·{' '}
                            <span className="font-mono">
                              {ev.startTime ?? 'Time TBA'}
                            </span>{' '}
                            · {getVenueName(ev.venueId)}
                          </p>
                        </div>

                        <div className="flex items-center gap-4">
                          <span
                            className={`text-xs font-semibold ${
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
                          <button
                            type="button"
                            onClick={() => onToggleFollow(ev.event_id)}
                            aria-label={
                              isFollowed
                                ? `Remove ${ev.event_name} (${ev.gender_group}) from planner`
                                : `Follow ${ev.event_name} (${ev.gender_group}) in planner`
                            }
                            className={`no-print inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded border cursor-pointer transition-colors ${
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
                        </div>
                      </div>
                    );
                  })}

                  {day.date === '2026-12-09' && (
                    <div className="px-6 py-4 bg-[#F8F7F4]/50 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div>
                        <p className="text-base font-semibold text-[#141413]">
                          Closing Ceremony & Championship Awards
                        </p>
                        <p className="text-xs text-stone-500 mt-0.5">
                          Ceremony · Overall House Trophy & Medal Presentation · Time To be announced
                        </p>
                      </div>
                      <span className="text-xs text-stone-600">
                        M. K. Jinachandran Memorial District Stadium
                      </span>
                    </div>
                  )}
                </div>
              </section>
            );
          })}
        </div>
      )}

      {/* SUBTAB 2: PERSONAL PLANNER (P19 - No login required) */}
      {subTab === 'planner' && (
        <section className="bg-white border border-stone-200 rounded-xl p-6 space-y-5">
          <div className="flex flex-wrap items-baseline justify-between gap-4 border-b border-stone-200 pb-4">
            <div>
              <h2 className="font-display text-3xl font-bold text-[#141413]">
                My Personal Sports Day Planner
              </h2>
              <p className="text-sm text-stone-600 mt-1">
                Follow events across all three competition days to build your
                personal itinerary—no account or sign-in required.
              </p>
            </div>
            <span className="font-mono text-xs text-stone-500">
              {followedEvents.length} saved event{followedEvents.length === 1 ? '' : 's'}
            </span>
          </div>

          {followedEvents.length === 0 ? (
            <div className="py-10 text-center space-y-3">
              <p className="text-base font-semibold text-[#141413]">
                Your personal planner is empty
              </p>
              <p className="text-sm text-stone-600 max-w-md mx-auto">
                Click &ldquo;Follow&rdquo; on any event in the 3-Day Timetable or
                Event Directory to keep track of its date, venue updates, and
                published results here.
              </p>
              <button
                type="button"
                onClick={() => setSubTab('programme')}
                className="px-4 py-2 text-sm font-semibold rounded-md bg-[#1B2A4A] text-white hover:bg-[#14203A] cursor-pointer"
              >
                Browse 3-Day Timetable
              </button>
            </div>
          ) : (
            <div className="divide-y divide-stone-200 border border-stone-200 rounded-lg">
              {followedEvents.map((ev) => (
                <div
                  key={ev.event_id}
                  className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div>
                    <button
                      type="button"
                      onClick={() => onSelectEvent(ev)}
                      className="text-left font-semibold text-[#141413] hover:text-[#1B2A4A] hover:underline cursor-pointer"
                    >
                      {ev.displayName ?? ev.event_name} ({ev.gender_group})
                    </button>
                    <p className="text-xs text-stone-500 mt-0.5 font-mono">
                      {ev.date} · {ev.startTime ?? 'Time TBA'} · {getVenueName(ev.venueId)}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onToggleFollow(ev.event_id)}
                    className="self-start sm:self-auto px-3 py-1.5 text-xs font-medium rounded border border-stone-300 text-stone-700 hover:bg-stone-100 cursor-pointer"
                  >
                    Remove
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* SUBTAB 3: VENUES & VISITOR GUIDE (P14) */}
      {subTab === 'venues' && (
        <div className="space-y-6">
          {data.venues.map((venue) => (
            <section
              key={venue.id}
              className="bg-white border border-stone-200 rounded-xl p-6 space-y-6"
            >
              <div className="border-b border-stone-200 pb-4">
                <p className="text-xs font-medium text-stone-500">
                  Confirmed Venue · 9 December 2026 (Athletics & Closing Ceremony)
                </p>
                <h2 className="font-display text-3xl sm:text-4xl font-bold text-[#141413] mt-1">
                  {venue.name}
                </h2>
                <p className="text-sm text-stone-600 mt-1">
                  Also known as: {venue.alsoKnownAs.join(' · ')}
                </p>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 text-sm">
                <div className="space-y-4">
                  <div className="flex items-start gap-3">
                    <MapPin className="w-4 h-4 text-stone-500 mt-1 shrink-0" />
                    <div>
                      <p className="font-semibold text-[#141413]">
                        Address for Directions
                      </p>
                      <p className="text-stone-700 mt-0.5 leading-relaxed">
                        {venue.addressForDirections}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-start gap-3">
                    <Calendar className="w-4 h-4 text-stone-500 mt-1 shrink-0" />
                    <div>
                      <p className="font-semibold text-[#141413]">
                        Operational Status & Organiser Note
                      </p>
                      <p className="text-stone-700 mt-0.5 leading-relaxed">
                        {venue.venueStatus}
                      </p>
                      <p className="text-xs text-stone-500 mt-1">
                        {venue.sourceNote}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="space-y-4">
                  <div>
                    <p className="font-semibold text-[#141413]">
                      Facilities & Logistics
                    </p>
                    <ul className="mt-1.5 space-y-1.5 list-disc pl-5 text-stone-700">
                      {venue.facilities.map((fac) => (
                        <li key={fac}>{fac}</li>
                      ))}
                    </ul>
                  </div>

                  <div>
                    <p className="font-semibold text-[#141413]">
                      Accessibility & Spectator Support
                    </p>
                    <p className="text-stone-700 mt-1 leading-relaxed">
                      {venue.accessibilityNotes}
                    </p>
                  </div>
                </div>
              </div>

              <VenueMapSection venue={venue} />
            </section>
          ))}

          {/* Team Sports Day 1 & Day 2 Venue Status Cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {(() => {
              const day1 = data.schedule.find((d) => d.id === 'day-1');
              const day2 = data.schedule.find((d) => d.id === 'day-2');
              return (
                <>
                  <section className="bg-white border border-stone-200 rounded-xl p-6 space-y-2">
                    <p className="text-xs font-mono text-stone-500">
                      2 December 2026 ·{' '}
                      {day1?.startTime ?? 'Start time: To be announced'}
                    </p>
                    <h3 className="font-display text-2xl font-bold text-[#141413]">
                      Team Sports Day 1 Grounds
                    </h3>
                    <p className="text-sm text-stone-600">
                      Hosting Football, Cricket, and Girls’ Penalty Shootout.
                    </p>
                    <p className="text-sm font-semibold text-[#141413] pt-2">
                      Venue:{' '}
                      {day1?.venueId
                        ? getVenueName(day1.venueId)
                        : 'To be announced'}
                    </p>
                    {day1?.venueStatus && (
                      <p className="text-xs text-stone-500">
                        Status: {day1.venueStatus}
                      </p>
                    )}
                  </section>

                  <section className="bg-white border border-stone-200 rounded-xl p-6 space-y-2">
                    <p className="text-xs font-mono text-stone-500">
                      3 December 2026 ·{' '}
                      {day2?.startTime ?? 'Start time: To be announced'}
                    </p>
                    <h3 className="font-display text-2xl font-bold text-[#141413]">
                      Team Sports Day 2 Courts & Grounds
                    </h3>
                    <p className="text-sm text-stone-600">
                      Hosting Kho-Kho and Boys’ & Girls’ Badminton (Singles &
                      Doubles).
                    </p>
                    <p className="text-sm font-semibold text-[#141413] pt-2">
                      Venue:{' '}
                      {day2?.venueId
                        ? getVenueName(day2.venueId)
                        : 'To be announced'}
                    </p>
                    {day2?.venueStatus && (
                      <p className="text-xs text-stone-500">
                        Status: {day2.venueStatus}
                      </p>
                    )}
                  </section>
                </>
              );
            })()}
          </div>
        </div>
      )}
    </div>
  );
}
