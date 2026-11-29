import { useState, type FormEvent } from 'react';
import { apiClient, type StaffWorkspacePayload } from '../services/apiClient';
import type {
  EventResult,
  House,
  HouseId,
  MedalAward,
  ResultStatus,
} from '../domain/types';

interface StaffResultsDeskProps {
  token: string;
  workspace: StaffWorkspacePayload;
  houses: House[];
  onRefresh: () => Promise<void>;
}

export function StaffResultsDesk({
  token,
  workspace,
  houses,
  onRefresh,
}: StaffResultsDeskProps) {
  const role = workspace.user.role;

  // Result entry form state
  const [eventId, setEventId] = useState(workspace.events[0]?.event_id ?? 'ath-boys-01');
  const [houseId, setHouseId] = useState<HouseId>('group-a');
  const [competitor, setCompetitor] = useState('');
  const [position, setPosition] = useState('1');
  const [performance, setPerformance] = useState('');
  const [resultType, setResultType] = useState<EventResult['result_type']>('time');
  const [resultStatus, setResultStatus] = useState<ResultStatus>('FINISHED');
  const [medalAward, setMedalAward] = useState<MedalAward>('gold');
  const [notes, setNotes] = useState('');
  const [isDemo, setIsDemo] = useState(false);

  // Workflow filters & correction modal state
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [rejectTargetId, setRejectTargetId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState('');

  const [correctTarget, setCorrectTarget] = useState<EventResult | null>(null);
  const [correctPos, setCorrectPos] = useState('1');
  const [correctPerf, setCorrectPerf] = useState('');
  const [correctStatus, setCorrectStatus] = useState<ResultStatus>('FINISHED');
  const [correctMedal, setCorrectMedal] = useState<MedalAward>('gold');
  const [correctReason, setCorrectReason] = useState('');

  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const getEventName = (id: string) => {
    const ev = workspace.events.find((e) => e.event_id === id);
    return ev ? `${ev.displayName ?? ev.event_name} (${ev.gender_group})` : id;
  };
  const getHouseName = (id: string) =>
    houses.find((h) => h.id === id)?.name ?? id;

  const handleCreateResult = async (submitImmediately: boolean) => {
    setNotice(null);
    setBusy(true);
    try {
      await apiClient.createResult(token, {
        event_id: eventId,
        house_id: houseId,
        competitor_or_team: competitor,
        position: resultStatus === 'FINISHED' ? Number(position) : null,
        performance,
        result_type: resultType,
        result_status: resultStatus,
        medal_award: resultStatus === 'FINISHED' ? medalAward : 'none',
        notes,
        isDemo,
        submit: submitImmediately,
      });
      setCompetitor('');
      setPerformance('');
      setNotes('');
      setNotice({
        type: 'ok',
        text: submitImmediately
          ? 'Result submitted for Organiser verification and Admin approval. Public standings remain unchanged until published.'
          : 'Result saved as Draft. Submit it when ready for verification.',
      });
      await onRefresh();
    } catch (err) {
      setNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to save result.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleTransition = async (
    resultId: string,
    targetStatus: EventResult['workflow_status'],
    reason?: string,
  ) => {
    setNotice(null);
    setBusy(true);
    try {
      await apiClient.transitionResultWorkflow(token, resultId, {
        targetStatus,
        reason,
      });
      setRejectTargetId(null);
      setRejectReason('');
      setNotice({
        type: 'ok',
        text: `Result ${resultId} moved to ${targetStatus}.`,
      });
      await onRefresh();
    } catch (err) {
      setNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Workflow transition denied.',
      });
    } finally {
      setBusy(false);
    }
  };

  const openCorrection = (res: EventResult) => {
    setCorrectTarget(res);
    setCorrectPos(res.position ? String(res.position) : '');
    setCorrectPerf(res.performance);
    setCorrectStatus(res.result_status);
    setCorrectMedal(res.medal_award);
    setCorrectReason('');
  };

  const handleSubmitCorrection = async (e: FormEvent) => {
    e.preventDefault();
    if (!correctTarget) return;
    setNotice(null);
    setBusy(true);
    try {
      await apiClient.correctResult(token, correctTarget.result_id, {
        position: correctStatus === 'FINISHED' ? Number(correctPos) : null,
        performance: correctPerf,
        result_status: correctStatus,
        medal_award: correctStatus === 'FINISHED' ? correctMedal : 'none',
        reason: correctReason,
      });
      setCorrectTarget(null);
      setNotice({
        type: 'ok',
        text: `Official correction recorded on ${correctTarget.result_id}. Revision incremented and public totals recalculated.`,
      });
      await onRefresh();
    } catch (err) {
      setNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Correction failed.',
      });
    } finally {
      setBusy(false);
    }
  };

  const filteredResults = workspace.results.filter((r) =>
    statusFilter === 'all' ? true : r.workflow_status === statusFilter,
  );

  return (
    <div className="space-y-8">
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

      {/* 1. Judge / Staff Score Entry Form */}
      <section className="bg-white border border-stone-200 rounded-xl p-6 space-y-5">
        <div className="border-b border-stone-200 pb-4">
          <h2 className="font-display text-2xl font-bold text-[#141413]">
            Record Event Result
          </h2>
          <p className="text-xs text-stone-600 mt-0.5">
            All new entries begin as <strong>Draft</strong> or{' '}
            <strong>Submitted</strong>.{' '}
            {role === 'judge'
              ? 'Judges cannot unilaterally verify or publish official results.'
              : 'Even organisers and administrators must advance results through the approval workflow.'}
          </p>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void handleCreateResult(true);
          }}
          className="space-y-4"
        >
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label
                htmlFor="res-event"
                className="block text-xs font-semibold text-stone-700 mb-1"
              >
                Official Event
              </label>
              <select
                id="res-event"
                value={eventId}
                onChange={(e) => setEventId(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-[#F8F7F4] border border-stone-300 rounded-md"
              >
                {workspace.events.map((ev) => (
                  <option key={ev.event_id} value={ev.event_id}>
                    {ev.displayName ?? ev.event_name} ({ev.gender_group} · {ev.scoring_category})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="res-house"
                className="block text-xs font-semibold text-stone-700 mb-1"
              >
                House
              </label>
              <select
                id="res-house"
                value={houseId}
                onChange={(e) => setHouseId(e.target.value as HouseId)}
                className="w-full px-3 py-2 text-sm bg-[#F8F7F4] border border-stone-300 rounded-md"
              >
                {houses.map((h) => (
                  <option key={h.id} value={h.id}>
                    {h.name} ({h.group})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="res-competitor"
                className="block text-xs font-semibold text-stone-700 mb-1"
              >
                Competitor or Team Name
              </label>
              <input
                id="res-competitor"
                type="text"
                required
                minLength={2}
                value={competitor}
                onChange={(e) => setCompetitor(e.target.value)}
                placeholder="e.g. Rohan M. or PATRIOT Relay A"
                className="w-full px-3 py-2 text-sm bg-[#F8F7F4] border border-stone-300 rounded-md"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
            <div>
              <label
                htmlFor="res-status"
                className="block text-xs font-semibold text-stone-700 mb-1"
              >
                Result Status
              </label>
              <select
                id="res-status"
                value={resultStatus}
                onChange={(e) => setResultStatus(e.target.value as ResultStatus)}
                className="w-full px-3 py-2 text-sm bg-[#F8F7F4] border border-stone-300 rounded-md"
              >
                <option value="FINISHED">FINISHED</option>
                <option value="DNS">DNS (0 pts)</option>
                <option value="DNF">DNF (0 pts)</option>
                <option value="DQ">DQ (0 pts)</option>
                <option value="WITHDRAWN">WITHDRAWN (0 pts)</option>
                <option value="UNRANKED">UNRANKED (0 pts)</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="res-position"
                className="block text-xs font-semibold text-stone-700 mb-1"
              >
                Position (Same # for ties)
              </label>
              <input
                id="res-position"
                type="number"
                min={1}
                max={50}
                disabled={resultStatus !== 'FINISHED'}
                required={resultStatus === 'FINISHED'}
                value={position}
                onChange={(e) => setPosition(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono bg-[#F8F7F4] border border-stone-300 rounded-md disabled:opacity-50"
              />
            </div>

            <div>
              <label
                htmlFor="res-performance"
                className="block text-xs font-semibold text-stone-700 mb-1"
              >
                Time / Distance / Score
              </label>
              <input
                id="res-performance"
                type="text"
                value={performance}
                onChange={(e) => setPerformance(e.target.value)}
                placeholder="e.g. 00:11.42 or 5.85 m"
                className="w-full px-3 py-2 text-sm font-mono bg-[#F8F7F4] border border-stone-300 rounded-md"
              />
            </div>

            <div>
              <label
                htmlFor="res-type"
                className="block text-xs font-semibold text-stone-700 mb-1"
              >
                Measurement Type
              </label>
              <select
                id="res-type"
                value={resultType}
                onChange={(e) =>
                  setResultType(e.target.value as EventResult['result_type'])
                }
                className="w-full px-3 py-2 text-sm bg-[#F8F7F4] border border-stone-300 rounded-md"
              >
                <option value="time">Time</option>
                <option value="distance">Distance</option>
                <option value="height">Height</option>
                <option value="score">Score</option>
                <option value="rank">Rank Only</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="res-medal"
                className="block text-xs font-semibold text-stone-700 mb-1"
              >
                Explicit Medal Award
              </label>
              <select
                id="res-medal"
                disabled={resultStatus !== 'FINISHED'}
                value={medalAward}
                onChange={(e) => setMedalAward(e.target.value as MedalAward)}
                className="w-full px-3 py-2 text-sm bg-[#F8F7F4] border border-stone-300 rounded-md disabled:opacity-50"
              >
                <option value="gold">Gold</option>
                <option value="silver">Silver</option>
                <option value="bronze">Bronze</option>
                <option value="none">None</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-center">
            <div>
              <label
                htmlFor="res-notes"
                className="block text-xs font-semibold text-stone-700 mb-1"
              >
                Judge Notes / Evidence Reference (Optional)
              </label>
              <input
                id="res-notes"
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="e.g. Photo-finish verified, lane 4"
                className="w-full px-3 py-2 text-sm bg-[#F8F7F4] border border-stone-300 rounded-md"
              />
            </div>

            <label className="inline-flex items-center gap-2 text-xs text-stone-700 pt-4 cursor-pointer">
              <input
                type="checkbox"
                checked={isDemo}
                onChange={(e) => setIsDemo(e.target.checked)}
                className="rounded border-stone-300"
              />
              Mark as Demonstration Sample (excluded from Official publication)
            </label>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-2">
            <button
              type="submit"
              disabled={busy}
              className="px-4 py-2 text-sm font-semibold rounded-md bg-[#1B2A4A] text-white hover:bg-[#14203A] disabled:opacity-50 cursor-pointer"
            >
              Submit for Verification
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleCreateResult(false)}
              className="px-4 py-2 text-sm font-medium rounded-md border border-stone-300 text-[#141413] hover:bg-stone-100 disabled:opacity-50 cursor-pointer"
            >
              Save as Draft
            </button>
          </div>
        </form>
      </section>

      {/* 2. Approval Pipeline Queue (Draft -> Submitted -> Verified -> Published) */}
      <section className="bg-white border border-stone-200 rounded-xl overflow-hidden">
        <div className="p-5 border-b border-stone-200 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-2xl font-bold text-[#141413]">
              Results Approval & Publication Pipeline ({filteredResults.length})
            </h2>
            <p className="text-xs text-stone-600 mt-0.5">
              Judge enters & submits → Organiser verifies or returns →
              Administrator approves, publishes, or issues attributable revisions.
            </p>
          </div>

          <div className="inline-flex items-center gap-1 p-1 bg-[#EFECE6] rounded-md overflow-x-auto">
            {(['all', 'draft', 'submitted', 'verified', 'published', 'rejected'] as const).map(
              (st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`px-2.5 py-1.5 text-xs font-medium rounded capitalize cursor-pointer ${
                    statusFilter === st
                      ? 'bg-white text-[#141413] shadow-xs'
                      : 'text-stone-600'
                  }`}
                >
                  {st}
                </button>
              ),
            )}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-[#EFECE6] text-stone-700 text-xs border-b border-stone-200">
              <tr>
                <th className="py-3 px-4 font-semibold">Event & Competitor</th>
                <th className="py-3 px-4 font-semibold">House</th>
                <th className="py-3 px-4 font-semibold text-right">Pos / Mark</th>
                <th className="py-3 px-4 font-semibold">Workflow State</th>
                <th className="py-3 px-4 font-semibold text-right">Role Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-200">
              {filteredResults.map((res) => (
                <tr key={res.result_id} className="align-top">
                  <td className="py-3.5 px-4">
                    <p className="font-semibold text-[#141413]">
                      {getEventName(res.event_id)}
                    </p>
                    <p className="text-xs text-stone-700 mt-0.5">
                      {res.competitor_or_team} ·{' '}
                      <span className="font-mono text-stone-500">
                        {res.result_id} · Rev {res.revision}
                      </span>
                      {res.isDemo ? ' · Demo Sample' : ''}
                    </p>
                    {res.rejection_reason && (
                      <p className="text-xs text-red-700 mt-1">
                        Returned reason: {res.rejection_reason}
                      </p>
                    )}
                  </td>
                  <td className="py-3.5 px-4 text-stone-700 whitespace-nowrap">
                    {getHouseName(res.house_id)}
                  </td>
                  <td className="py-3.5 px-4 text-right font-mono tabular-nums whitespace-nowrap">
                    <p className="font-semibold text-[#141413]">
                      {res.result_status === 'FINISHED'
                        ? `#${res.position}`
                        : res.result_status}{' '}
                      · {res.performance}
                    </p>
                    <p className="text-xs text-stone-500 capitalize">
                      Medal: {res.medal_award}
                    </p>
                  </td>
                  <td className="py-3.5 px-4 text-xs whitespace-nowrap">
                    <span
                      className={`font-semibold uppercase ${
                        res.workflow_status === 'published'
                          ? 'text-emerald-800'
                          : res.workflow_status === 'verified'
                            ? 'text-blue-800'
                            : res.workflow_status === 'rejected'
                              ? 'text-red-700'
                              : 'text-amber-800'
                      }`}
                    >
                      {res.workflow_status}
                    </span>
                    <p className="text-stone-500 mt-0.5">
                      {res.approved ? 'Counts publicly' : '0 public points'}
                    </p>
                  </td>
                  <td className="py-3.5 px-4 text-right">
                    <div className="inline-flex flex-wrap justify-end gap-2">
                      {(res.workflow_status === 'draft' ||
                        res.workflow_status === 'rejected') && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            void handleTransition(res.result_id, 'submitted')
                          }
                          className="px-2.5 py-1.5 text-xs font-semibold rounded bg-[#1B2A4A] text-white hover:bg-[#14203A] cursor-pointer"
                        >
                          Submit
                        </button>
                      )}

                      {res.workflow_status === 'submitted' &&
                        (role === 'organiser' || role === 'admin') && (
                          <>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() =>
                                void handleTransition(res.result_id, 'verified')
                              }
                              className="px-2.5 py-1.5 text-xs font-semibold rounded bg-blue-800 text-white hover:bg-blue-900 cursor-pointer"
                            >
                              Verify
                            </button>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => setRejectTargetId(res.result_id)}
                              className="px-2.5 py-1.5 text-xs font-medium rounded border border-red-300 text-red-800 hover:bg-red-50 cursor-pointer"
                            >
                              Return
                            </button>
                          </>
                        )}

                      {(res.workflow_status === 'verified' ||
                        res.workflow_status === 'submitted') &&
                        role === 'admin' &&
                        !res.isDemo && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() =>
                              void handleTransition(res.result_id, 'published')
                            }
                            className="px-2.5 py-1.5 text-xs font-semibold rounded bg-emerald-800 text-white hover:bg-emerald-900 cursor-pointer"
                          >
                            Approve & Publish
                          </button>
                        )}

                      {res.workflow_status === 'published' && role === 'admin' && (
                        <>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => openCorrection(res)}
                            className="px-2.5 py-1.5 text-xs font-semibold rounded border border-stone-400 text-[#141413] hover:bg-stone-100 cursor-pointer"
                          >
                            Correct (Rev {res.revision + 1})
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() =>
                              void handleTransition(res.result_id, 'verified')
                            }
                            className="px-2.5 py-1.5 text-xs font-medium rounded border border-stone-300 text-stone-700 hover:bg-stone-100 cursor-pointer"
                          >
                            Unpublish
                          </button>
                        </>
                      )}
                    </div>

                    {/* Inline rejection reason box */}
                    {rejectTargetId === res.result_id && (
                      <div className="mt-3 p-3 bg-[#F8F7F4] border border-stone-300 rounded-md text-left space-y-2">
                        <label
                          htmlFor={`reject-${res.result_id}`}
                          className="block text-xs font-semibold text-stone-700"
                        >
                          Reason for returning to Judge
                        </label>
                        <input
                          id={`reject-${res.result_id}`}
                          type="text"
                          value={rejectReason}
                          onChange={(e) => setRejectReason(e.target.value)}
                          placeholder="e.g. Confirm lane timing sheet"
                          className="w-full px-2.5 py-1.5 text-xs bg-white border border-stone-300 rounded"
                        />
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              void handleTransition(
                                res.result_id,
                                'rejected',
                                rejectReason,
                              )
                            }
                            className="px-2.5 py-1 text-xs font-semibold rounded bg-red-700 text-white cursor-pointer"
                          >
                            Confirm Return
                          </button>
                          <button
                            type="button"
                            onClick={() => setRejectTargetId(null)}
                            className="px-2.5 py-1 text-xs text-stone-600 cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Admin Attributable Correction Modal (A07) */}
      {correctTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="correct-result-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
        >
          <form
            onSubmit={handleSubmitCorrection}
            className="w-full max-w-lg bg-white border border-stone-200 rounded-xl p-6 space-y-4 shadow-xl"
          >
            <div>
              <p className="text-xs font-mono text-stone-500">
                Attributable Revision · Current Rev {correctTarget.revision} → Rev{' '}
                {correctTarget.revision + 1}
              </p>
              <h3
                id="correct-result-title"
                className="font-display text-2xl font-bold text-[#141413] mt-0.5"
              >
                Correct Published Result ({correctTarget.competitor_or_team})
              </h3>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="corr-status"
                  className="block text-xs font-semibold text-stone-700 mb-1"
                >
                  Result Status
                </label>
                <select
                  id="corr-status"
                  value={correctStatus}
                  onChange={(e) => setCorrectStatus(e.target.value as ResultStatus)}
                  className="w-full px-3 py-2 text-sm bg-[#F8F7F4] border border-stone-300 rounded-md"
                >
                  <option value="FINISHED">FINISHED</option>
                  <option value="DQ">DQ (0 pts)</option>
                  <option value="DNS">DNS (0 pts)</option>
                  <option value="DNF">DNF (0 pts)</option>
                  <option value="WITHDRAWN">WITHDRAWN (0 pts)</option>
                </select>
              </div>
              <div>
                <label
                  htmlFor="corr-pos"
                  className="block text-xs font-semibold text-stone-700 mb-1"
                >
                  Corrected Position
                </label>
                <input
                  id="corr-pos"
                  type="number"
                  min={1}
                  max={50}
                  disabled={correctStatus !== 'FINISHED'}
                  value={correctPos}
                  onChange={(e) => setCorrectPos(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono bg-[#F8F7F4] border border-stone-300 rounded-md"
                />
              </div>
              <div>
                <label
                  htmlFor="corr-perf"
                  className="block text-xs font-semibold text-stone-700 mb-1"
                >
                  Corrected Mark / Score
                </label>
                <input
                  id="corr-perf"
                  type="text"
                  value={correctPerf}
                  onChange={(e) => setCorrectPerf(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono bg-[#F8F7F4] border border-stone-300 rounded-md"
                />
              </div>
              <div>
                <label
                  htmlFor="corr-medal"
                  className="block text-xs font-semibold text-stone-700 mb-1"
                >
                  Corrected Medal
                </label>
                <select
                  id="corr-medal"
                  disabled={correctStatus !== 'FINISHED'}
                  value={correctMedal}
                  onChange={(e) => setCorrectMedal(e.target.value as MedalAward)}
                  className="w-full px-3 py-2 text-sm bg-[#F8F7F4] border border-stone-300 rounded-md"
                >
                  <option value="gold">Gold</option>
                  <option value="silver">Silver</option>
                  <option value="bronze">Bronze</option>
                  <option value="none">None</option>
                </select>
              </div>
            </div>

            <div>
              <label
                htmlFor="corr-reason"
                className="block text-xs font-semibold text-stone-700 mb-1"
              >
                Mandatory Audit Reason (Preserved Permanently)
              </label>
              <textarea
                id="corr-reason"
                required
                minLength={5}
                rows={3}
                value={correctReason}
                onChange={(e) => setCorrectReason(e.target.value)}
                placeholder="Explain why this revision is being issued (e.g. Photo-finish appeal upheld by Jury)."
                className="w-full px-3 py-2 text-sm bg-[#F8F7F4] border border-stone-300 rounded-md"
              />
            </div>

            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setCorrectTarget(null)}
                className="px-4 py-2 text-sm font-medium text-stone-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy}
                className="px-4 py-2 text-sm font-semibold rounded-md bg-[#1B2A4A] text-white hover:bg-[#14203A] cursor-pointer"
              >
                Save Revision & Recalculate
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
