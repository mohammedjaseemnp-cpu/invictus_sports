import { useState, type FormEvent } from 'react';
import {
  deriveTournamentFinalPlacements,
  resolveBracketFixtures,
} from '../domain/bracketEngine';
import { apiClient, type StaffWorkspacePayload } from '../services/apiClient';
import type {
  Announcement,
  EventStatus,
  House,
  HouseId,
  ResolvedFixture,
} from '../domain/types';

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

  // New Announcement state
  const [annHeadline, setAnnHeadline] = useState('');
  const [annBody, setAnnBody] = useState('');
  const [annCategory, setAnnCategory] = useState<Announcement['category']>('official');
  const [annPublishNow, setAnnPublishNow] = useState(false);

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
        isDemo: false,
      });
      setEntryName('');
      setNotice({ type: 'ok', text: 'Athlete entry added and checked against eligibility rules.' });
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
        <section className="bg-white border border-stone-200 rounded-xl overflow-x-auto">
          <div className="p-5 border-b border-stone-200">
            <h2 className="font-display text-2xl font-bold text-[#141413]">
              Event Status & Live Coverage Control
            </h2>
            <p className="text-xs text-stone-600 mt-0.5">
              Public LIVE banners activate strictly when an event or fixture is
              explicitly set to Live here.
            </p>
          </div>
          <table className="w-full text-sm text-left">
            <thead className="bg-[#EFECE6] text-stone-700 text-xs">
              <tr>
                <th className="py-3 px-4 font-semibold">Event</th>
                <th className="py-3 px-4 font-semibold">Date</th>
                <th className="py-3 px-4 font-semibold">Current Status</th>
                <th className="py-3 px-4 font-semibold text-right">Set Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-200">
              {workspace.events.map((ev) => (
                <tr key={ev.event_id}>
                  <td className="py-3 px-4 font-medium text-[#141413]">
                    {ev.displayName ?? ev.event_name} ({ev.gender_group})
                  </td>
                  <td className="py-3 px-4 font-mono text-xs text-stone-600">
                    {ev.date}
                  </td>
                  <td className="py-3 px-4 text-xs font-semibold uppercase text-stone-700">
                    {ev.status}
                  </td>
                  <td className="py-3 px-4 text-right whitespace-nowrap">
                    <div className="inline-flex gap-1.5">
                      {(['scheduled', 'live', 'completed', 'canceled'] as const).map(
                        (st) => (
                          <button
                            key={st}
                            type="button"
                            disabled={busy || ev.status === st}
                            onClick={() =>
                              void handleEventStatusChange(ev.event_id, st)
                            }
                            className={`px-2 py-1 text-xs rounded border capitalize cursor-pointer disabled:opacity-40 ${
                              ev.status === st
                                ? 'bg-[#1B2A4A] text-white border-[#1B2A4A]'
                                : 'border-stone-300 text-stone-700 hover:bg-stone-100'
                            }`}
                          >
                            {st}
                          </button>
                        ),
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      {activeSection === 'entries' && (
        <div className="space-y-6">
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
              Register Athlete Entry
            </h3>
            <form
              onSubmit={handleCreateEntry}
              className="grid grid-cols-1 md:grid-cols-5 gap-3 items-end"
            >
              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  Display Name
                </label>
                <input
                  type="text"
                  required
                  minLength={2}
                  value={entryName}
                  onChange={(e) => setEntryName(e.target.value)}
                  placeholder="Athlete Name"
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
              <button
                type="submit"
                disabled={busy}
                className="px-4 py-2 text-sm font-semibold rounded-md bg-[#1B2A4A] text-white hover:bg-[#14203A] cursor-pointer"
              >
                Add Entry
              </button>
            </form>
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
