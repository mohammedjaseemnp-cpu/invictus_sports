import { useState, type FormEvent } from 'react';
import {
  deriveTournamentFinalPlacements,
  resolveBracketFixtures,
} from '../domain/bracketEngine';
import { formatPoints } from '../domain/scoringEngine';
import { buildSupabaseRankingTables } from '../domain/supabaseRankingMapper';
import { apiClient, type StaffWorkspacePayload } from '../services/apiClient';
import type {
  Announcement,
  EventStatus,
  House,
  HouseId,
  ResolvedFixture,
} from '../domain/types';
import { SupabaseBackendStatusCard } from './SupabaseBackendStatusCard';

interface StaffOperationsDeskProps {
  token: string;
  workspace: StaffWorkspacePayload;
  houses: House[];
  activeSection: 'fixtures' | 'schedule' | 'entries' | 'content';
  onRefresh: () => Promise<void>;
}

export function StaffOperationsDesk({
  token,
  workspace,
  houses,
  activeSection,
  onRefresh,
}: StaffOperationsDeskProps) {
  const role = workspace.user.role;
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Fixture editor state
  const [editingMatchId, setEditingMatchId] = useState<string | null>(null);
  const [matchStatus, setMatchStatus] = useState<'scheduled' | 'live' | 'completed'>('scheduled');
  const [homeScore, setHomeScore] = useState('');
  const [awayScore, setAwayScore] = useState('');
  const [winnerId, setWinnerId] = useState<string>('');
  const [matchTime, setMatchTime] = useState('');
  const [matchVenue, setMatchVenue] = useState('');

  // New Entry state
  const [entryName, setEntryName] = useState('');
  const [entryHouse, setEntryHouse] = useState<HouseId>('group-a');
  const [entryGender, setEntryGender] = useState<'Boys' | 'Girls'>('Boys');
  const [entryEventId, setEntryEventId] = useState('ath-boys-01');
  const [entryRole, setEntryRole] = useState('');

  // New Announcement state
  const [annHeadline, setAnnHeadline] = useState('');
  const [annBody, setAnnBody] = useState('');
  const [annCategory, setAnnCategory] = useState<Announcement['category']>('official');
  const [annPublishNow, setAnnPublishNow] = useState(false);

  // Schedule Event Time & Venue Editor state
  const [editingEventId, setEditingEventId] = useState<string | null>(null);
  const [evDate, setEvDate] = useState('');
  const [evStartTime, setEvStartTime] = useState('');
  const [evVenueMode, setEvVenueMode] = useState<'tba' | 'official' | 'custom'>('tba');
  const [evVenueSelectId, setEvVenueSelectId] = useState('');
  const [evCustomVenueText, setEvCustomVenueText] = useState('');
  const [scheduleDateFilter, setScheduleDateFilter] = useState<'All' | '2026-12-02' | '2026-12-03' | '2026-12-09'>('All');

  // Day-Wise Team Sports & Programme Venue/Time Editor state
  const [editingDayId, setEditingDayId] = useState<string | null>(null);
  const [dayStartTime, setDayStartTime] = useState('');
  const [dayVenueMode, setDayVenueMode] = useState<'tba' | 'official' | 'custom'>('tba');
  const [dayVenueSelectId, setDayVenueSelectId] = useState('');
  const [dayCustomVenueText, setDayCustomVenueText] = useState('');
  const [dayVenueStatusNote, setDayVenueStatusNote] = useState('');
  const [applyDayToEvents, setApplyDayToEvents] = useState(true);

  // Add New Official Venue Form state
  const [newVenueName, setNewVenueName] = useState('');
  const [newVenueCity, setNewVenueCity] = useState('Kalpetta');
  const [newVenueAddress, setNewVenueAddress] = useState('');
  const [newVenueFacilities, setNewVenueFacilities] = useState('');
  const [newVenueAssignDayId, setNewVenueAssignDayId] = useState<'' | 'day-1' | 'day-2' | 'day-3'>('day-1');

  const getVenueDisplayLabel = (venueId: string | null) => {
    if (!venueId) return 'To be announced (TBA)';
    const v = workspace.venues.find((item) => item.id === venueId);
    return v ? `${v.name}, ${v.city}` : venueId;
  };

  const startEditEventSchedule = (ev: StaffWorkspacePayload['events'][number]) => {
    setEditingEventId(ev.event_id);
    setEvDate(ev.date);
    setEvStartTime(ev.startTime ?? '');
    if (!ev.venueId) {
      setEvVenueMode('tba');
      setEvVenueSelectId(workspace.venues[0]?.id ?? 'kalpetta-stadium');
      setEvCustomVenueText('');
    } else if (workspace.venues.some((v) => v.id === ev.venueId)) {
      setEvVenueMode('official');
      setEvVenueSelectId(ev.venueId);
      setEvCustomVenueText('');
    } else {
      setEvVenueMode('custom');
      setEvVenueSelectId(workspace.venues[0]?.id ?? 'kalpetta-stadium');
      setEvCustomVenueText(ev.venueId);
    }
  };

  const handleSaveEventSchedule = async (eventId: string) => {
    setNotice(null);
    setBusy(true);
    try {
      const resolvedVenueId =
        evVenueMode === 'tba'
          ? null
          : evVenueMode === 'official'
            ? evVenueSelectId || null
            : evCustomVenueText.trim() || null;

      await apiClient.updateEventSchedule(token, eventId, {
        date: evDate,
        startTime: evStartTime.trim() || null,
        venueId: resolvedVenueId,
      });
      setEditingEventId(null);
      setNotice({
        type: 'ok',
        text: `Updated scheduled time (${evStartTime.trim() || 'Time TBA'}) and venue (${resolvedVenueId ? getVenueDisplayLabel(resolvedVenueId) : 'To be announced'}) for ${eventId}.`,
      });
      await onRefresh();
    } catch (err) {
      setNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Could not update event schedule.',
      });
    } finally {
      setBusy(false);
    }
  };

  const startEditScheduleDay = (day: StaffWorkspacePayload['schedule'][number]) => {
    setEditingDayId(day.id);
    setDayStartTime(day.startTime ?? '');
    setDayVenueStatusNote(day.venueStatus ?? '');
    setApplyDayToEvents(true);
    if (!day.venueId) {
      setDayVenueMode('tba');
      setDayVenueSelectId(workspace.venues[0]?.id ?? 'kalpetta-stadium');
      setDayCustomVenueText('');
    } else if (workspace.venues.some((v) => v.id === day.venueId)) {
      setDayVenueMode('official');
      setDayVenueSelectId(day.venueId);
      setDayCustomVenueText('');
    } else {
      setDayVenueMode('custom');
      setDayVenueSelectId(workspace.venues[0]?.id ?? 'kalpetta-stadium');
      setDayCustomVenueText(day.venueId);
    }
  };

  const handleSaveScheduleDay = async (dayId: string) => {
    setNotice(null);
    setBusy(true);
    try {
      const resolvedVenueId =
        dayVenueMode === 'tba'
          ? null
          : dayVenueMode === 'official'
            ? dayVenueSelectId || null
            : dayCustomVenueText.trim() || null;

      const resolvedVenueStatus =
        dayVenueStatusNote.trim() ||
        (resolvedVenueId
          ? `Confirmed Venue: ${getVenueDisplayLabel(resolvedVenueId)}`
          : 'To be announced');

      await apiClient.updateScheduleDay(token, dayId, {
        startTime: dayStartTime.trim() || null,
        venueId: resolvedVenueId,
        venueStatus: resolvedVenueStatus,
        applyVenueToDayEvents: applyDayToEvents,
      });
      setEditingDayId(null);
      setNotice({
        type: 'ok',
        text: `Updated ${dayId} schedule (${dayStartTime.trim() || 'Time TBA'} · ${resolvedVenueId ? getVenueDisplayLabel(resolvedVenueId) : 'Venue TBA'})${applyDayToEvents ? ' and applied to all events on that day' : ''}.`,
      });
      await onRefresh();
    } catch (err) {
      setNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Could not update competition day.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleCreateVenue = async (e: FormEvent) => {
    e.preventDefault();
    setNotice(null);
    setBusy(true);
    try {
      const created = await apiClient.createVenue(token, {
        name: newVenueName.trim(),
        city: newVenueCity.trim() || 'Kalpetta',
        addressForDirections:
          newVenueAddress.trim() ||
          `${newVenueName.trim()}, ${newVenueCity.trim() || 'Kalpetta'}, Wayanad, Kerala`,
        facilities: newVenueFacilities.trim() || undefined,
        assignToDayId: newVenueAssignDayId || undefined,
      });
      setNewVenueName('');
      setNewVenueAddress('');
      setNewVenueFacilities('');
      setNotice({
        type: 'ok',
        text: `Added official venue "${created.name}"${newVenueAssignDayId ? ` and assigned it to ${newVenueAssignDayId}` : ''}.`,
      });
      await onRefresh();
    } catch (err) {
      setNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Could not add venue.',
      });
    } finally {
      setBusy(false);
    }
  };

  const resolvedFootball = resolveBracketFixtures(
    workspace.fixtures.filter((f) => f.sport === 'football'),
    houses,
  );
  const resolvedCricket = resolveBracketFixtures(
    workspace.fixtures.filter((f) => f.sport === 'cricket'),
    houses,
  );

  const footballReady = deriveTournamentFinalPlacements(
    workspace.fixtures.filter((f) => f.sport === 'football'),
    houses,
  ).complete;
  const cricketReady = deriveTournamentFinalPlacements(
    workspace.fixtures.filter((f) => f.sport === 'cricket'),
    houses,
  ).complete;

  const startEditFixture = (m: ResolvedFixture) => {
    setEditingMatchId(m.match_id);
    setMatchStatus(m.status);
    setHomeScore(m.home_score ?? '');
    setAwayScore(m.away_score ?? '');
    setWinnerId(m.winner_house_id ?? '');
    setMatchTime(m.scheduled_time ?? '');
    setMatchVenue(m.venue ?? '');
  };

  const handleSaveFixture = async (m: ResolvedFixture, approve?: boolean) => {
    setNotice(null);
    setBusy(true);
    try {
      await apiClient.updateFixture(token, m.match_id, {
        status: matchStatus,
        home_score: homeScore || null,
        away_score: awayScore || null,
        winner_house_id: winnerId ? (winnerId as HouseId) : null,
        scheduled_time: matchTime || null,
        venue: matchVenue || null,
        approved: role === 'admin' ? approve : undefined,
      });
      setEditingMatchId(null);
      setNotice({ type: 'ok', text: `Updated fixture ${m.match_id}.` });
      await onRefresh();
    } catch (err) {
      setNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to update fixture.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handlePublishSportPlacements = async (sport: 'football' | 'cricket') => {
    setNotice(null);
    setBusy(true);
    try {
      await apiClient.publishTournamentPlacements(token, sport);
      setNotice({
        type: 'ok',
        text: `Published official ${sport} final placements (20/12/8/0 points).`,
      });
      await onRefresh();
    } catch (err) {
      setNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Could not publish placements.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleEventStatusChange = async (
    eventId: string,
    status: EventStatus,
  ) => {
    setNotice(null);
    setBusy(true);
    try {
      await apiClient.updateEventSchedule(token, eventId, { status });
      setNotice({ type: 'ok', text: `Event ${eventId} status updated to ${status}.` });
      await onRefresh();
    } catch (err) {
      setNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Could not update event.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleCreateEntry = async (e: FormEvent) => {
    e.preventDefault();
    setNotice(null);
    setBusy(true);
    try {
      await apiClient.createEntry(token, {
        displayName: entryName,
        houseId: entryHouse,
        genderCategory: entryGender,
        eventIds: [entryEventId],
        squadRole: entryRole.trim() || undefined,
        isDemo: false,
      });
      setEntryName('');
      setEntryRole('');
      setNotice({
        type: 'ok',
        text: 'Student entry registered, checked against eligibility rules, and synced to Supabase.',
      });
      await onRefresh();
    } catch (err) {
      setNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Could not add entry.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleToggleApproveEntry = async (entryId: string, nextApproved: boolean) => {
    setNotice(null);
    setBusy(true);
    try {
      await apiClient.updateEntry(token, entryId, { approved: nextApproved });
      setNotice({
        type: 'ok',
        text: `Student entry ${nextApproved ? 'approved' : 'moved to pending'} and synced to Supabase.`,
      });
      await onRefresh();
    } catch (err) {
      setNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Could not update student entry.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteEntry = async (entryId: string) => {
    setNotice(null);
    setBusy(true);
    try {
      await apiClient.deleteEntry(token, entryId);
      setNotice({
        type: 'ok',
        text: 'Student entry removed and synced to Supabase.',
      });
      await onRefresh();
    } catch (err) {
      setNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Could not remove student entry.',
      });
    } finally {
      setBusy(false);
    }
  };

  const mappedRankings = buildSupabaseRankingTables({
    houses,
    events: workspace.events,
    entries: workspace.entries,
    results: workspace.results,
  });

  const handleCreateAnnouncement = async (e: FormEvent) => {
    e.preventDefault();
    setNotice(null);
    setBusy(true);
    try {
      await apiClient.createAnnouncement(token, {
        headline: annHeadline,
        body: annBody,
        category: annCategory,
        publishNow: role === 'admin' && annPublishNow,
      });
      setAnnHeadline('');
      setAnnBody('');
      setNotice({
        type: 'ok',
        text:
          role === 'admin' && annPublishNow
            ? 'Announcement published to the public portal.'
            : 'Announcement saved as Draft for Admin approval.',
      });
      await onRefresh();
    } catch (err) {
      setNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Could not save announcement.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleModerate = async (id: string, decision: 'approved' | 'rejected') => {
    setNotice(null);
    setBusy(true);
    try {
      await apiClient.moderateCommunityMessage(token, id, decision);
      setNotice({ type: 'ok', text: `Community message ${decision}.` });
      await onRefresh();
    } catch (err) {
      setNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Moderation failed.',
      });
    } finally {
      setBusy(false);
    }
  };

  const renderFixtureList = (
    title: string,
    sport: 'football' | 'cricket',
    list: ResolvedFixture[],
    readyForPublish: boolean,
  ) => (
    <section className="bg-white border border-stone-200 rounded-xl p-6 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-stone-200 pb-4">
        <div>
          <h2 className="font-display text-2xl font-bold text-[#141413]">
            {title}
          </h2>
          <p className="text-xs text-stone-600 mt-0.5">
            Winners advance automatically to Final; losers to 3rd-Place Playoff.
          </p>
        </div>
        {role === 'admin' && (
          <button
            type="button"
            disabled={!readyForPublish || busy}
            onClick={() => void handlePublishSportPlacements(sport)}
            className="px-3.5 py-2 text-xs font-semibold rounded-md bg-emerald-800 text-white hover:bg-emerald-900 disabled:opacity-40 cursor-pointer"
          >
            Publish Official 20/12/8/0 Placements
          </button>
        )}
      </div>

      <div className="divide-y divide-stone-200">
        {list.map((m) => {
          const isEditing = editingMatchId === m.match_id;
          return (
            <div key={m.match_id} className="py-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-mono text-stone-500">
                    {m.match_id} · {m.round.replace('_', ' ')} ·{' '}
                    <span className="font-semibold text-[#141413]">
                      {m.status.toUpperCase()}
                    </span>
                    {m.approved ? ' · Admin Approved' : ''}
                  </p>
                  <p className="text-base font-semibold text-[#141413] mt-0.5">
                    {m.homeDisplayName} ({m.home_score ?? '—'}) vs{' '}
                    {m.awayDisplayName} ({m.away_score ?? '—'})
                  </p>
                </div>
                {!isEditing && (
                  <button
                    type="button"
                    onClick={() => startEditFixture(m)}
                    className="px-3 py-1.5 text-xs font-semibold rounded border border-stone-300 hover:bg-stone-100 cursor-pointer"
                  >
                    Update Match
                  </button>
                )}
              </div>

              {isEditing && (
                <div className="p-4 rounded-lg bg-[#F8F7F4] border border-stone-200 space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-stone-700 mb-1">
                        Match Status
                      </label>
                      <select
                        value={matchStatus}
                        onChange={(e) =>
                          setMatchStatus(
                            e.target.value as 'scheduled' | 'live' | 'completed',
                          )
                        }
                        className="w-full px-2.5 py-1.5 text-sm bg-white border border-stone-300 rounded"
                      >
                        <option value="scheduled">Scheduled</option>
                        <option value="live">LIVE</option>
                        <option value="completed">Completed</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-stone-700 mb-1">
                        {m.homeDisplayName} Score
                      </label>
                      <input
                        type="text"
                        value={homeScore}
                        onChange={(e) => setHomeScore(e.target.value)}
                        placeholder="e.g. 2 or 124/6"
                        className="w-full px-2.5 py-1.5 text-sm font-mono bg-white border border-stone-300 rounded"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-stone-700 mb-1">
                        {m.awayDisplayName} Score
                      </label>
                      <input
                        type="text"
                        value={awayScore}
                        onChange={(e) => setAwayScore(e.target.value)}
                        placeholder="e.g. 1 or 118/8"
                        className="w-full px-2.5 py-1.5 text-sm font-mono bg-white border border-stone-300 rounded"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-stone-700 mb-1">
                        Winner House
                      </label>
                      <select
                        value={winnerId}
                        onChange={(e) => setWinnerId(e.target.value)}
                        className="w-full px-2.5 py-1.5 text-sm bg-white border border-stone-300 rounded"
                      >
                        <option value="">Not decided</option>
                        {m.homeHouseId && (
                          <option value={m.homeHouseId}>{m.homeDisplayName}</option>
                        )}
                        {m.awayHouseId && (
                          <option value={m.awayHouseId}>{m.awayDisplayName}</option>
                        )}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-stone-700 mb-1">
                        Kick-off / Start Time
                      </label>
                      <input
                        type="text"
                        value={matchTime}
                        onChange={(e) => setMatchTime(e.target.value)}
                        placeholder="Leave blank for TBA"
                        className="w-full px-2.5 py-1.5 text-sm bg-white border border-stone-300 rounded"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-stone-700 mb-1">
                        Venue
                      </label>
                      <input
                        type="text"
                        value={matchVenue}
                        onChange={(e) => setMatchVenue(e.target.value)}
                        placeholder="Leave blank for TBA"
                        className="w-full px-2.5 py-1.5 text-sm bg-white border border-stone-300 rounded"
                      />
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleSaveFixture(m, false)}
                      className="px-3 py-1.5 text-xs font-semibold rounded bg-[#1B2A4A] text-white cursor-pointer"
                    >
                      Save Match Update
                    </button>
                    {role === 'admin' && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleSaveFixture(m, true)}
                        className="px-3 py-1.5 text-xs font-semibold rounded bg-emerald-800 text-white cursor-pointer"
                      >
                        Save & Approve Outcome
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setEditingMatchId(null)}
                      className="px-3 py-1.5 text-xs text-stone-600 cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );

  return (
    <div className="space-y-6">
      {notice && (
        <p
          role="status"
          className={`text-sm p-3.5 rounded-lg border ${
            notice.type === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-red-50 border-red-200 text-red-900'
          }`}
        >
          {notice.text}
        </p>
      )}

      {activeSection === 'fixtures' && (
        <div className="space-y-6">
          {renderFixtureList(
            'Boys’ Football Bracket (F01–F04)',
            'football',
            resolvedFootball,
            footballReady,
          )}
          {renderFixtureList(
            'Boys’ Cricket Bracket (C01–C04)',
            'cricket',
            resolvedCricket,
            cricketReady,
          )}
        </div>
      )}

      {activeSection === 'schedule' && (
        <div className="space-y-6">
          {/* 1. Day-Wise Team Sports & Programme Venue / Time Manager */}
          <section
            data-testid="day-schedule-manager"
            className="bg-white border border-stone-200 rounded-xl p-6 space-y-4"
          >
            <div className="border-b border-stone-200 pb-4">
              <h2 className="font-display text-2xl font-bold text-[#141413]">
                Day-Wise Programme Venues & Start Times (Team Sports & Athletics)
              </h2>
              <p className="text-xs text-stone-600 mt-0.5">
                Update start times and venues for Team Sports Day 1 (2 Dec), Team
                Sports Day 2 (3 Dec), or Athletics Finale (9 Dec). Optionally apply
                the venue and start time to all events and knockout fixtures on
                that day in one click.
              </p>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              {workspace.schedule.map((day) => {
                const isEditingDay = editingDayId === day.id;
                const dayEventsCount = workspace.events.filter(
                  (e) => e.date === day.date,
                ).length;

                return (
                  <div
                    key={day.id}
                    className="p-4 rounded-xl border border-stone-200 bg-[#F8F7F4] flex flex-col justify-between gap-4"
                  >
                    <div className="space-y-1.5">
                      <p className="text-xs font-mono text-stone-500">
                        {day.date} · {dayEventsCount} scheduled events
                      </p>
                      <h3 className="font-display text-xl font-bold text-[#141413]">
                        {day.label}
                      </h3>
                      <p className="text-xs text-stone-700 font-mono">
                        Start Time:{' '}
                        <span className="font-semibold text-[#141413]">
                          {day.startTime ?? 'Time TBA'}
                        </span>
                      </p>
                      <p className="text-xs text-stone-700">
                        Venue:{' '}
                        <span className="font-semibold text-[#141413]">
                          {getVenueDisplayLabel(day.venueId)}
                        </span>
                      </p>
                      <p className="text-[11px] text-stone-500">
                        Status note: {day.venueStatus}
                      </p>
                    </div>

                    {!isEditingDay ? (
                      <button
                        type="button"
                        onClick={() => startEditScheduleDay(day)}
                        className="self-start px-3.5 py-2 text-xs font-bold rounded-md border border-[#141413] bg-[#141413] text-white hover:bg-[#1B2A4A] hover:border-[#1B2A4A] shadow-xs cursor-pointer transition-colors"
                      >
                        Edit Day Time & Venue
                      </button>
                    ) : (
                      <div className="p-3.5 rounded-lg bg-white border border-stone-200 space-y-3 text-xs">
                        <div>
                          <label className="block font-semibold text-stone-700 mb-1">
                            Opening / Start Time (leave blank for TBA)
                          </label>
                          <input
                            type="text"
                            value={dayStartTime}
                            onChange={(e) => setDayStartTime(e.target.value)}
                            placeholder="e.g. 09:00 AM IST"
                            className="w-full px-2.5 py-1.5 text-xs font-mono bg-[#F8F7F4] border border-stone-300 rounded"
                          />
                        </div>

                        <div>
                          <label className="block font-semibold text-stone-700 mb-1">
                            Day Venue Assignment
                          </label>
                          <select
                            value={dayVenueMode}
                            onChange={(e) =>
                              setDayVenueMode(
                                e.target.value as 'tba' | 'official' | 'custom',
                              )
                            }
                            className="w-full px-2.5 py-1.5 text-xs bg-[#F8F7F4] border border-stone-300 rounded"
                          >
                            <option value="tba">To be announced (TBA)</option>
                            <option value="official">
                              Select from Official Venues ({workspace.venues.length})
                            </option>
                            <option value="custom">
                              Enter Custom Ground / Court Name
                            </option>
                          </select>
                        </div>

                        {dayVenueMode === 'official' && (
                          <div>
                            <label className="block font-semibold text-stone-700 mb-1">
                              Official Venue
                            </label>
                            <select
                              value={dayVenueSelectId}
                              onChange={(e) => setDayVenueSelectId(e.target.value)}
                              className="w-full px-2.5 py-1.5 text-xs bg-[#F8F7F4] border border-stone-300 rounded"
                            >
                              {workspace.venues.map((v) => (
                                <option key={v.id} value={v.id}>
                                  {v.name} ({v.city})
                                </option>
                              ))}
                            </select>
                          </div>
                        )}

                        {dayVenueMode === 'custom' && (
                          <div>
                            <label className="block font-semibold text-stone-700 mb-1">
                              Custom Venue / Ground Name
                            </label>
                            <input
                              type="text"
                              value={dayCustomVenueText}
                              onChange={(e) =>
                                setDayCustomVenueText(e.target.value)
                              }
                              placeholder="e.g. Campus Turf & Indoor Badminton Court, Kalpetta"
                              className="w-full px-2.5 py-1.5 text-xs bg-[#F8F7F4] border border-stone-300 rounded"
                            />
                          </div>
                        )}

                        <div>
                          <label className="block font-semibold text-stone-700 mb-1">
                            Public Venue Status Note
                          </label>
                          <input
                            type="text"
                            value={dayVenueStatusNote}
                            onChange={(e) => setDayVenueStatusNote(e.target.value)}
                            placeholder="e.g. Confirmed Team Sports Ground"
                            className="w-full px-2.5 py-1.5 text-xs bg-[#F8F7F4] border border-stone-300 rounded"
                          />
                        </div>

                        <label className="flex items-start gap-2 text-xs text-stone-700 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={applyDayToEvents}
                            onChange={(e) => setApplyDayToEvents(e.target.checked)}
                            className="mt-0.5"
                          />
                          <span>
                            Also apply this venue & start time to all{' '}
                            {dayEventsCount} events on {day.date}
                          </span>
                        </label>

                        <div className="flex flex-wrap gap-2 pt-1">
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleSaveScheduleDay(day.id)}
                            className="px-3 py-1.5 text-xs font-semibold rounded bg-[#1B2A4A] text-white hover:bg-[#14203A] cursor-pointer"
                          >
                            Save Day Venue & Time
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingDayId(null)}
                            className="px-2.5 py-1.5 text-xs text-stone-600 cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>

          {/* 2. Add New Official Competition Venue (with Google Maps support) */}
          <section
            data-testid="add-venue-form-section"
            className="bg-white border border-stone-200 rounded-xl p-6 space-y-4"
          >
            <div>
              <h3 className="font-display text-2xl font-bold text-[#141413]">
                Add New Official Venue (Team Sports Grounds / Courts)
              </h3>
              <p className="text-xs text-stone-600 mt-0.5">
                Register a new official venue once finalized so it appears in venue
                dropdowns and on the public Venues & Visitor Guide with an
                interactive Google Map pin.
              </p>
            </div>

            <form
              onSubmit={handleCreateVenue}
              className="grid grid-cols-1 md:grid-cols-6 gap-3 items-end"
            >
              <div className="md:col-span-2">
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  Venue / Ground Name
                </label>
                <input
                  type="text"
                  required
                  minLength={2}
                  value={newVenueName}
                  onChange={(e) => setNewVenueName(e.target.value)}
                  placeholder="e.g. Wayanad Indoor Court & Turf Arena"
                  className="w-full px-3 py-2 text-sm bg-[#F8F7F4] border border-stone-300 rounded-md"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  City / Locality
                </label>
                <input
                  type="text"
                  required
                  value={newVenueCity}
                  onChange={(e) => setNewVenueCity(e.target.value)}
                  placeholder="Kalpetta"
                  className="w-full px-3 py-2 text-sm bg-[#F8F7F4] border border-stone-300 rounded-md"
                />
              </div>

              <div className="md:col-span-2">
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  Address for Map Pin & Visitor Guide
                </label>
                <input
                  type="text"
                  value={newVenueAddress}
                  onChange={(e) => setNewVenueAddress(e.target.value)}
                  placeholder="e.g. NH 766, Kalpetta, Wayanad, Kerala 673121"
                  className="w-full px-3 py-2 text-sm bg-[#F8F7F4] border border-stone-300 rounded-md"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  Assign to Programme Day
                </label>
                <select
                  value={newVenueAssignDayId}
                  onChange={(e) =>
                    setNewVenueAssignDayId(
                      e.target.value as '' | 'day-1' | 'day-2' | 'day-3',
                    )
                  }
                  className="w-full px-3 py-2 text-sm bg-[#F8F7F4] border border-stone-300 rounded-md"
                >
                  <option value="day-1">Day 1 (2 Dec Team Sports)</option>
                  <option value="day-2">Day 2 (3 Dec Team Sports)</option>
                  <option value="">Save to Venue List Only</option>
                </select>
              </div>

              <div className="md:col-span-5">
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  Key Facilities (comma-separated, optional)
                </label>
                <input
                  type="text"
                  value={newVenueFacilities}
                  onChange={(e) => setNewVenueFacilities(e.target.value)}
                  placeholder="e.g. Football Turf, Cricket Pitch, First-Aid Desk, Spectator Seating"
                  className="w-full px-3 py-2 text-sm bg-[#F8F7F4] border border-stone-300 rounded-md"
                />
              </div>

              <button
                type="submit"
                disabled={busy}
                className="px-4 py-2 text-sm font-semibold rounded-md bg-[#1B2A4A] text-white hover:bg-[#14203A] cursor-pointer"
              >
                Add Venue
              </button>
            </form>
          </section>

          {/* 3. Individual Event Time, Venue & Live Status Table */}
          <section className="bg-white border border-stone-200 rounded-xl overflow-x-auto">
            <div className="p-5 border-b border-stone-200 flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2 className="font-display text-2xl font-bold text-[#141413]">
                  Scheduled Events: Start Time, Venue & Live Status ({workspace.events.length})
                </h2>
                <p className="text-xs text-stone-600 mt-0.5">
                  Click <strong>Edit Time & Venue</strong> on any event to replace{' '}
                  <code>Time TBA</code> or <code>Venue: To be announced</code> with
                  confirmed timings and grounds, or toggle live coverage status.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-1.5 p-1.5 bg-[#E2DDD4] border border-stone-300 rounded-lg">
                {(
                  [
                    { id: 'All', label: 'All 25 Events' },
                    { id: '2026-12-02', label: '2 Dec (Day 1)' },
                    { id: '2026-12-03', label: '3 Dec (Day 2)' },
                    { id: '2026-12-09', label: '9 Dec (Day 3)' },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setScheduleDateFilter(tab.id)}
                    className={`px-3 py-1.5 text-xs font-bold rounded-md cursor-pointer transition-colors ${
                      scheduleDateFilter === tab.id
                        ? 'bg-[#141413] text-white shadow-xs'
                        : 'bg-white/80 text-[#141413] border border-stone-400 hover:bg-[#1B2A4A] hover:text-white'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            <table className="w-full text-sm text-left">
              <thead className="bg-[#EFECE6] text-stone-700 text-xs">
                <tr>
                  <th className="py-3 px-4 font-semibold">Event</th>
                  <th className="py-3 px-4 font-semibold">Date & Start Time</th>
                  <th className="py-3 px-4 font-semibold">Assigned Venue</th>
                  <th className="py-3 px-4 font-semibold">Status</th>
                  <th className="py-3 px-4 font-semibold text-right">
                    Schedule & Live Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-200">
                {workspace.events
                  .filter(
                    (ev) =>
                      scheduleDateFilter === 'All' ||
                      ev.date === scheduleDateFilter,
                  )
                  .map((ev) => {
                    const isEditingEv = editingEventId === ev.event_id;
                    return (
                      <tr key={ev.event_id} className="align-top">
                        <td className="py-3.5 px-4 font-medium text-[#141413]">
                          <p className="font-semibold">
                            {ev.displayName ?? ev.event_name} ({ev.gender_group})
                          </p>
                          <p className="text-xs text-stone-500 font-mono mt-0.5">
                            {ev.event_id} · {ev.category} · {ev.subcategory}
                          </p>
                        </td>

                        <td className="py-3.5 px-4 font-mono text-xs text-stone-700 whitespace-nowrap">
                          <p className="font-semibold text-[#141413]">{ev.date}</p>
                          <p
                            className={`mt-0.5 ${
                              ev.startTime
                                ? 'text-emerald-800 font-semibold'
                                : 'text-amber-800'
                            }`}
                          >
                            {ev.startTime ?? 'Time TBA'}
                          </p>
                        </td>

                        <td className="py-3.5 px-4 text-xs">
                          <span
                            className={
                              ev.venueId
                                ? 'font-medium text-[#141413]'
                                : 'text-amber-800 font-mono'
                            }
                          >
                            {getVenueDisplayLabel(ev.venueId)}
                          </span>
                        </td>

                        <td className="py-3.5 px-4 text-xs font-semibold uppercase text-stone-700 whitespace-nowrap">
                          {ev.status}
                        </td>

                        <td className="py-3.5 px-4 text-right">
                          <div className="flex flex-wrap items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() =>
                                isEditingEv
                                  ? setEditingEventId(null)
                                  : startEditEventSchedule(ev)
                              }
                              className={`px-3 py-1.5 text-xs font-bold rounded-md border shadow-xs transition-colors cursor-pointer ${
                                isEditingEv
                                  ? 'bg-amber-900 text-white border-amber-950 hover:bg-amber-950'
                                  : 'bg-[#141413] text-white border-[#141413] hover:bg-[#1B2A4A] hover:border-[#1B2A4A]'
                              }`}
                            >
                              {isEditingEv ? 'Close Editor' : 'Edit Time & Venue'}
                            </button>

                            {(
                              ['scheduled', 'live', 'completed', 'canceled'] as const
                            ).map((st) => {
                              const isCurrent = ev.status === st;
                              const activeStyle =
                                st === 'live'
                                  ? 'bg-red-700 text-white border-red-900 ring-2 ring-red-700/25'
                                  : st === 'completed'
                                    ? 'bg-emerald-800 text-white border-emerald-950 ring-2 ring-emerald-800/25'
                                    : st === 'canceled'
                                      ? 'bg-stone-800 text-white border-stone-950 ring-2 ring-stone-800/25'
                                      : 'bg-[#1B2A4A] text-white border-[#141413] ring-2 ring-[#1B2A4A]/25';

                              return (
                                <button
                                  key={st}
                                  type="button"
                                  disabled={busy || isCurrent}
                                  onClick={() =>
                                    void handleEventStatusChange(ev.event_id, st)
                                  }
                                  className={`px-2.5 py-1.5 text-xs font-bold rounded-md border capitalize transition-colors ${
                                    isCurrent
                                      ? `${activeStyle} shadow-xs cursor-default`
                                      : 'bg-[#E5E0D8] text-[#141413] border-stone-500 hover:bg-[#1B2A4A] hover:text-white hover:border-[#1B2A4A] cursor-pointer shadow-2xs'
                                  } ${busy ? 'opacity-60' : ''}`}
                                >
                                  {st}
                                </button>
                              );
                            })}
                          </div>

                          {isEditingEv && (
                            <div className="mt-3 p-4 rounded-lg bg-[#F8F7F4] border border-stone-200 text-left space-y-3">
                              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                                <div>
                                  <label className="block text-xs font-semibold text-stone-700 mb-1">
                                    Event Date
                                  </label>
                                  <select
                                    value={evDate}
                                    onChange={(e) => setEvDate(e.target.value)}
                                    className="w-full px-2.5 py-1.5 text-xs bg-white border border-stone-300 rounded font-mono"
                                  >
                                    <option value="2026-12-02">
                                      2026-12-02 (Day 1 Team Sports)
                                    </option>
                                    <option value="2026-12-03">
                                      2026-12-03 (Day 2 Team Sports)
                                    </option>
                                    <option value="2026-12-09">
                                      2026-12-09 (Day 3 Athletics)
                                    </option>
                                  </select>
                                </div>

                                <div>
                                  <label className="block text-xs font-semibold text-stone-700 mb-1">
                                    Start Time (blank = TBA)
                                  </label>
                                  <input
                                    type="text"
                                    value={evStartTime}
                                    onChange={(e) => setEvStartTime(e.target.value)}
                                    placeholder="e.g. 09:30 AM or 02:15 PM"
                                    className="w-full px-2.5 py-1.5 text-xs font-mono bg-white border border-stone-300 rounded"
                                  />
                                </div>

                                <div>
                                  <label className="block text-xs font-semibold text-stone-700 mb-1">
                                    Venue Option
                                  </label>
                                  <select
                                    value={evVenueMode}
                                    onChange={(e) =>
                                      setEvVenueMode(
                                        e.target.value as
                                          | 'tba'
                                          | 'official'
                                          | 'custom',
                                      )
                                    }
                                    className="w-full px-2.5 py-1.5 text-xs bg-white border border-stone-300 rounded"
                                  >
                                    <option value="tba">
                                      To be announced (TBA)
                                    </option>
                                    <option value="official">
                                      Official Venue ({workspace.venues.length})
                                    </option>
                                    <option value="custom">
                                      Custom Ground / Court Name
                                    </option>
                                  </select>
                                </div>
                              </div>

                              {evVenueMode === 'official' && (
                                <div>
                                  <label className="block text-xs font-semibold text-stone-700 mb-1">
                                    Select Official Competition Venue
                                  </label>
                                  <select
                                    value={evVenueSelectId}
                                    onChange={(e) =>
                                      setEvVenueSelectId(e.target.value)
                                    }
                                    className="w-full px-2.5 py-1.5 text-xs bg-white border border-stone-300 rounded"
                                  >
                                    {workspace.venues.map((v) => (
                                      <option key={v.id} value={v.id}>
                                        {v.name} ({v.city})
                                      </option>
                                    ))}
                                  </select>
                                </div>
                              )}

                              {evVenueMode === 'custom' && (
                                <div>
                                  <label className="block text-xs font-semibold text-stone-700 mb-1">
                                    Custom Venue / Ground Name
                                  </label>
                                  <input
                                    type="text"
                                    value={evCustomVenueText}
                                    onChange={(e) =>
                                      setEvCustomVenueText(e.target.value)
                                    }
                                    placeholder="e.g. College Main Football Ground, Kalpetta"
                                    className="w-full px-2.5 py-1.5 text-xs bg-white border border-stone-300 rounded"
                                  />
                                </div>
                              )}

                              <div className="flex flex-wrap items-center gap-2 pt-1">
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() =>
                                    void handleSaveEventSchedule(ev.event_id)
                                  }
                                  className="px-3 py-1.5 text-xs font-semibold rounded bg-[#1B2A4A] text-white hover:bg-[#14203A] cursor-pointer"
                                >
                                  Save Time & Venue
                                </button>
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => {
                                    setEvStartTime('');
                                    setEvVenueMode('tba');
                                  }}
                                  className="px-2.5 py-1.5 text-xs rounded border border-stone-300 text-stone-700 hover:bg-stone-100 cursor-pointer"
                                >
                                  Reset to TBA
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setEditingEventId(null)}
                                  className="px-2.5 py-1.5 text-xs text-stone-600 cursor-pointer"
                                >
                                  Cancel
                                </button>
                              </div>
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
              </tbody>
            </table>
          </section>
        </div>
      )}

      {activeSection === 'entries' && (
        <div className="space-y-6">
          {/* Supabase Backend Connection & Student Rankings Sync */}
          <SupabaseBackendStatusCard token={token} onSynced={onRefresh} />

          {/* Live Eligibility Validator Alerts (P08) */}
          <section className="bg-white border border-stone-200 rounded-xl p-6 space-y-3">
            <h2 className="font-display text-2xl font-bold text-[#141413]">
              Eligibility & Duplicate Audit ({workspace.eligibilityIssues.length} flags)
            </h2>
            {workspace.eligibilityIssues.length === 0 ? (
              <p className="text-sm text-emerald-800">
                No duplicate registrations, gender mismatches, or squad limit
                violations detected across current entries.
              </p>
            ) : (
              <ul className="space-y-2 text-sm">
                {workspace.eligibilityIssues.map((issue, idx) => (
                  <li
                    key={`${issue.code}-${idx}`}
                    className={`p-3 rounded-lg border ${
                      issue.severity === 'error'
                        ? 'bg-red-50 border-red-200 text-red-900'
                        : 'bg-amber-50 border-amber-200 text-amber-900'
                    }`}
                  >
                    <strong>{issue.code}:</strong> {issue.message}
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* Add New Registration */}
          <section className="bg-white border border-stone-200 rounded-xl p-6 space-y-4">
            <h3 className="font-display text-2xl font-bold text-[#141413]">
              Register Student Athlete Entry
            </h3>
            <form
              onSubmit={handleCreateEntry}
              className="grid grid-cols-1 md:grid-cols-6 gap-3 items-end"
            >
              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  Student Name
                </label>
                <input
                  type="text"
                  required
                  minLength={2}
                  value={entryName}
                  onChange={(e) => setEntryName(e.target.value)}
                  placeholder="Student Name"
                  className="w-full px-3 py-2 text-sm bg-[#F8F7F4] border border-stone-300 rounded-md"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  House
                </label>
                <select
                  value={entryHouse}
                  onChange={(e) => setEntryHouse(e.target.value as HouseId)}
                  className="w-full px-3 py-2 text-sm bg-[#F8F7F4] border border-stone-300 rounded-md"
                >
                  {houses.map((h) => (
                    <option key={h.id} value={h.id}>
                      {h.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  Division
                </label>
                <select
                  value={entryGender}
                  onChange={(e) =>
                    setEntryGender(e.target.value as 'Boys' | 'Girls')
                  }
                  className="w-full px-3 py-2 text-sm bg-[#F8F7F4] border border-stone-300 rounded-md"
                >
                  <option value="Boys">Boys</option>
                  <option value="Girls">Girls</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  Event
                </label>
                <select
                  value={entryEventId}
                  onChange={(e) => setEntryEventId(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-[#F8F7F4] border border-stone-300 rounded-md"
                >
                  {workspace.events.map((ev) => (
                    <option key={ev.event_id} value={ev.event_id}>
                      {ev.displayName ?? ev.event_name} ({ev.gender_group})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  Squad Role (Optional)
                </label>
                <input
                  type="text"
                  value={entryRole}
                  onChange={(e) => setEntryRole(e.target.value)}
                  placeholder="e.g. Captain, Sprinter"
                  className="w-full px-3 py-2 text-sm bg-[#F8F7F4] border border-stone-300 rounded-md"
                />
              </div>
              <button
                type="submit"
                disabled={busy}
                className="px-4 py-2 text-sm font-semibold rounded-md bg-[#1B2A4A] text-white hover:bg-[#14203A] cursor-pointer"
              >
                Add Student
              </button>
            </form>
          </section>

          {/* Student Details & Calculated Individual Rankings Table */}
          <section
            data-testid="student-rankings-ledger"
            className="bg-white border border-stone-200 rounded-xl overflow-x-auto"
          >
            <div className="p-5 border-b border-stone-200 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-display text-2xl font-bold text-[#141413]">
                  Student Details & Individual Rankings Ledger (
                  {mappedRankings.studentRankings.length})
                </h3>
                <p className="text-xs text-stone-600 mt-0.5">
                  Automatically calculates each student’s individual rank,
                  medals, best placement, and points contributed, and syncs to
                  Supabase (<code>invictus_student_entries</code> &{' '}
                  <code>invictus_event_rankings</code>).
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  const headers = [
                    'Rank',
                    'Student ID',
                    'Student Name',
                    'House',
                    'Division',
                    'Squad Role',
                    'Approved',
                    'Events',
                    'Gold',
                    'Silver',
                    'Bronze',
                    'Best Position',
                    'Points Contributed',
                    'Results Summary',
                  ];
                  const escapeCsv = (v: unknown) =>
                    `"${String(v ?? '').replace(/"/g, '""')}"`;
                  const rows = mappedRankings.studentRankings.map((s) =>
                    [
                      s.student_rank,
                      s.id,
                      s.display_name,
                      s.house_name,
                      s.gender_category,
                      s.squad_role ?? '',
                      s.approved ? 'Yes' : 'No',
                      s.event_names.join('; '),
                      s.medals_gold,
                      s.medals_silver,
                      s.medals_bronze,
                      s.best_position ?? '',
                      s.points_contributed,
                      s.results_summary,
                    ]
                      .map(escapeCsv)
                      .join(','),
                  );
                  const csvContent = [headers.map(escapeCsv).join(','), ...rows].join('\n');
                  const blob = new Blob([csvContent], {
                    type: 'text/csv;charset=utf-8;',
                  });
                  const url = URL.createObjectURL(blob);
                  const link = document.createElement('a');
                  link.href = url;
                  link.download = `invictus-2-0-student-rankings.csv`;
                  document.body.appendChild(link);
                  link.click();
                  document.body.removeChild(link);
                  URL.revokeObjectURL(url);
                }}
                className="px-3.5 py-2 text-xs font-semibold rounded-md border border-stone-300 text-stone-700 hover:bg-stone-100 cursor-pointer shrink-0"
              >
                Export CSV
              </button>
            </div>
            <table className="w-full text-xs sm:text-sm text-left">
              <thead className="bg-[#EFECE6] text-stone-700 text-xs">
                <tr>
                  <th className="py-3 px-4 font-semibold">Rank</th>
                  <th className="py-3 px-4 font-semibold">Student Details</th>
                  <th className="py-3 px-4 font-semibold">House & Division</th>
                  <th className="py-3 px-4 font-semibold">Registered Events & Results</th>
                  <th className="py-3 px-4 font-semibold text-center">Medals</th>
                  <th className="py-3 px-4 font-semibold text-right">Points</th>
                  <th className="py-3 px-4 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-200">
                {mappedRankings.studentRankings.map((student) => (
                  <tr key={student.id} className="align-top">
                    <td className="py-3 px-4 font-mono font-bold text-[#1B2A4A] whitespace-nowrap">
                      #{student.student_rank}
                    </td>
                    <td className="py-3 px-4">
                      <p className="font-semibold text-[#141413]">
                        {student.display_name}
                      </p>
                      <p className="text-xs text-stone-500 font-mono">
                        {student.id}
                        {student.squad_role ? ` · ${student.squad_role}` : ''}
                      </p>
                      <div className="mt-1 flex flex-wrap gap-1">
                        {student.approved ? (
                          <span className="px-1.5 py-0.5 text-[10px] font-mono uppercase rounded bg-emerald-50 text-emerald-800 border border-emerald-200">
                            Approved
                          </span>
                        ) : (
                          <span className="px-1.5 py-0.5 text-[10px] font-mono uppercase rounded bg-amber-50 text-amber-800 border border-amber-200">
                            Pending Approval
                          </span>
                        )}
                        {student.is_demo && (
                          <span className="px-1.5 py-0.5 text-[10px] font-mono uppercase rounded bg-stone-100 text-stone-700">
                            Demo Sample
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <p className="font-semibold text-[#141413]">
                        {student.house_name}
                      </p>
                      <p className="text-xs text-stone-600">
                        {student.gender_category}
                      </p>
                    </td>
                    <td className="py-3 px-4">
                      <p className="text-xs text-stone-800 font-medium">
                        {student.event_names.join(', ')}
                      </p>
                      {student.results_summary ? (
                        <p className="text-xs text-emerald-800 font-mono mt-1">
                          {student.results_summary}
                        </p>
                      ) : (
                        <p className="text-xs text-stone-500 mt-1">
                          No recorded event results yet
                        </p>
                      )}
                    </td>
                    <td className="py-3 px-4 text-center font-mono text-xs whitespace-nowrap">
                      {student.medals_gold}G · {student.medals_silver}S ·{' '}
                      {student.medals_bronze}B
                    </td>
                    <td className="py-3 px-4 text-right font-mono font-bold text-[#141413] whitespace-nowrap">
                      {formatPoints(student.points_contributed)} pts
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        {role === 'admin' && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() =>
                              void handleToggleApproveEntry(
                                student.id,
                                !student.approved,
                              )
                            }
                            className="px-2.5 py-1 text-xs font-semibold rounded border border-stone-300 text-stone-700 hover:bg-stone-100 cursor-pointer"
                          >
                            {student.approved ? 'Unapprove' : 'Approve'}
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleDeleteEntry(student.id)}
                          className="px-2.5 py-1 text-xs font-semibold rounded border border-red-200 text-red-700 hover:bg-red-50 cursor-pointer"
                        >
                          Remove
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        </div>
      )}

      {activeSection === 'content' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Announcements Publishing */}
          <section className="bg-white border border-stone-200 rounded-xl p-6 space-y-5">
            <h2 className="font-display text-2xl font-bold text-[#141413]">
              Editorial Announcements (A05)
            </h2>
            <form onSubmit={handleCreateAnnouncement} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  Headline
                </label>
                <input
                  type="text"
                  required
                  minLength={4}
                  value={annHeadline}
                  onChange={(e) => setAnnHeadline(e.target.value)}
                  placeholder="e.g. Day 1 Football venue confirmed"
                  className="w-full px-3 py-2 text-sm bg-[#F8F7F4] border border-stone-300 rounded-md"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  Body
                </label>
                <textarea
                  required
                  minLength={8}
                  rows={3}
                  value={annBody}
                  onChange={(e) => setAnnBody(e.target.value)}
                  placeholder="Write verified committee update..."
                  className="w-full px-3 py-2 text-sm bg-[#F8F7F4] border border-stone-300 rounded-md"
                />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <select
                  value={annCategory}
                  onChange={(e) =>
                    setAnnCategory(e.target.value as Announcement['category'])
                  }
                  className="px-3 py-2 text-xs bg-[#F8F7F4] border border-stone-300 rounded-md"
                >
                  <option value="official">Official</option>
                  <option value="schedule">Schedule</option>
                  <option value="result">Result</option>
                  <option value="ceremony">Ceremony</option>
                </select>

                {role === 'admin' && (
                  <label className="inline-flex items-center gap-2 text-xs text-stone-700">
                    <input
                      type="checkbox"
                      checked={annPublishNow}
                      onChange={(e) => setAnnPublishNow(e.target.checked)}
                    />
                    Publish immediately
                  </label>
                )}

                <button
                  type="submit"
                  disabled={busy}
                  className="px-4 py-2 text-xs font-semibold rounded-md bg-[#1B2A4A] text-white cursor-pointer"
                >
                  Save Notice
                </button>
              </div>
            </form>

            <div className="pt-4 border-t border-stone-200 divide-y divide-stone-200">
              {workspace.announcements.map((a) => (
                <div
                  key={a.id}
                  className="py-3 flex items-start justify-between gap-3 text-sm"
                >
                  <div>
                    <p className="font-semibold text-[#141413]">{a.headline}</p>
                    <p className="text-xs text-stone-500 capitalize">
                      {a.status} · Rev {a.revision}
                      {a.isDemo ? ' · Demo' : ''}
                    </p>
                  </div>
                  {role === 'admin' && !a.isDemo && (
                    <div className="flex gap-1.5 shrink-0">
                      {a.status !== 'published' && (
                        <button
                          type="button"
                          onClick={async () => {
                            await apiClient.updateAnnouncementStatus(
                              token,
                              a.id,
                              'published',
                            );
                            await onRefresh();
                          }}
                          className="px-2.5 py-1 text-xs font-semibold rounded bg-emerald-800 text-white cursor-pointer"
                        >
                          Publish
                        </button>
                      )}
                      {a.status === 'published' && (
                        <button
                          type="button"
                          onClick={async () => {
                            await apiClient.updateAnnouncementStatus(
                              token,
                              a.id,
                              'archived',
                            );
                            await onRefresh();
                          }}
                          className="px-2.5 py-1 text-xs rounded border border-stone-300 text-stone-700 cursor-pointer"
                        >
                          Archive
                        </button>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </section>

          {/* Community Moderation Queue (P18) */}
          <section className="bg-white border border-stone-200 rounded-xl p-6 space-y-4">
            <div>
              <h2 className="font-display text-2xl font-bold text-[#141413]">
                Community Moderation Queue
              </h2>
              <p className="text-xs text-stone-600 mt-0.5">
                Spectator messages remain hidden from the public site until
                approved here.
              </p>
            </div>

            <div className="divide-y divide-stone-200">
              {workspace.communityMessages.map((msg) => (
                <div key={msg.id} className="py-3.5 space-y-2 text-sm">
                  <div className="flex items-center justify-between gap-2">
                    <p className="font-semibold text-[#141413]">
                      {msg.authorName}{' '}
                      <span className="text-xs font-normal text-stone-500 uppercase">
                        · {msg.status}
                      </span>
                    </p>
                    {msg.status === 'pending' && (
                      <div className="flex gap-2">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleModerate(msg.id, 'approved')}
                          className="px-2.5 py-1 text-xs font-semibold rounded bg-emerald-800 text-white cursor-pointer"
                        >
                          Approve
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleModerate(msg.id, 'rejected')}
                          className="px-2.5 py-1 text-xs font-medium rounded border border-red-300 text-red-800 cursor-pointer"
                        >
                          Reject
                        </button>
                      </div>
                    )}
                  </div>
                  <p className="text-stone-700">{msg.message}</p>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
