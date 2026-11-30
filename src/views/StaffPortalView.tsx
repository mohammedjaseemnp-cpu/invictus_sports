import { useCallback, useEffect, useState } from 'react';
import { LogOut, RefreshCw } from 'lucide-react';
import {
  apiClient,
  type AuthConfigStatus,
  type StaffWorkspacePayload,
} from '../services/apiClient';
import type { AuthSessionUser, House } from '../domain/types';
import { StaffAuthGate } from '../components/StaffAuthGate';
import { StaffResultsDesk } from '../components/StaffResultsDesk';
import { StaffOperationsDesk } from '../components/StaffOperationsDesk';
import { StaffMediaArchiveDesk } from '../components/StaffMediaArchiveDesk';
import { SupabaseBackendStatusCard } from '../components/SupabaseBackendStatusCard';

interface StaffPortalViewProps {
  token: string | null;
  staffUser: AuthSessionUser | null;
  houses: House[];
  onSignedIn: (token: string, user: AuthSessionUser) => void;
  onSignOut: () => void;
  onPublicDataChanged: () => Promise<void>;
}

type DeskTab =
  | 'results'
  | 'fixtures'
  | 'schedule'
  | 'entries'
  | 'content'
  | 'media'
  | 'settings'
  | 'audit';

export function StaffPortalView({
  token,
  staffUser,
  houses,
  onSignedIn,
  onSignOut,
  onPublicDataChanged,
}: StaffPortalViewProps) {
  const [authStatus, setAuthStatus] = useState<AuthConfigStatus | null>(null);
  const [workspace, setWorkspace] = useState<StaffWorkspacePayload | null>(null);
  const [activeTab, setActiveTab] = useState<DeskTab>('results');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [settingsMsg, setSettingsMsg] = useState<string | null>(null);
  const [collegeNameInput, setCollegeNameInput] = useState('');
  const [newAdminPasscode, setNewAdminPasscode] = useState('');
  const [newOrganiserPasscode, setNewOrganiserPasscode] = useState('');
  const [newJudgePasscode, setNewJudgePasscode] = useState('');
  const [passcodeMsg, setPasscodeMsg] = useState<string | null>(null);
  const [passcodeErr, setPasscodeErr] = useState<string | null>(null);
  const [savingPasscodes, setSavingPasscodes] = useState(false);

  const loadAuthStatus = useCallback(async () => {
    const status = await apiClient.fetchAuthStatus();
    setAuthStatus(status);
  }, []);

  const loadWorkspace = useCallback(async () => {
    if (!token) {
      setWorkspace(null);
      return;
    }
    const ws = await apiClient.fetchStaffWorkspace(token);
    setWorkspace(ws);
    setCollegeNameInput(ws.settings.collegeName ?? '');
  }, [token]);

  useEffect(() => {
    setActiveTab('results');
  }, [staffUser?.role]);

  useEffect(() => {
    let mounted = true;
    setLoading(true);
    setError(null);
    (async () => {
      try {
        await loadAuthStatus();
        if (token) {
          await loadWorkspace();
        }
      } catch (err) {
        if (mounted) {
          setError(err instanceof Error ? err.message : 'Unable to load portal.');
        }
      } finally {
        if (mounted) setLoading(false);
      }
    })();
    return () => {
      mounted = false;
    };
  }, [token, loadAuthStatus, loadWorkspace]);

  const handleRefreshAll = async () => {
    await Promise.all([loadWorkspace(), onPublicDataChanged()]);
  };

  if (loading && !authStatus) {
    return (
      <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-16 text-sm text-stone-600">
        Loading Staff Portal...
      </div>
    );
  }

  if (!token || !staffUser) {
    return authStatus ? (
      <StaffAuthGate
        authStatus={authStatus}
        onStatusRefresh={loadAuthStatus}
        onSignedIn={onSignedIn}
      />
    ) : (
      <div className="max-w-xl mx-auto my-12 px-4 text-sm text-red-700">
        {error ?? 'Unable to connect to authentication service.'}
      </div>
    );
  }

  if (!workspace) {
    return (
      <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-16 text-sm text-stone-600">
        Loading {staffUser.role} workspace...
      </div>
    );
  }

  const role = workspace.user.role;
  const availableTabs: Array<{ id: DeskTab; label: string }> =
    role === 'judge'
      ? [{ id: 'results', label: 'Judge Score Entry & Submissions' }]
      : role === 'organiser'
        ? [
            { id: 'results', label: 'Results Verification' },
            { id: 'fixtures', label: 'Fixtures & Brackets' },
            { id: 'schedule', label: 'Schedule & Live Status' },
            { id: 'entries', label: 'Entries & Eligibility' },
            { id: 'content', label: 'Notices & Moderation' },
            { id: 'media', label: 'Media & Archive' },
            { id: 'audit', label: 'Audit Trail' },
          ]
        : [
            { id: 'results', label: 'Approvals & Corrections' },
            { id: 'fixtures', label: 'Fixtures & Brackets' },
            { id: 'schedule', label: 'Schedule & Live Status' },
            { id: 'entries', label: 'Entries & Eligibility' },
            { id: 'content', label: 'Publishing & Moderation' },
            { id: 'media', label: 'Media & Archive' },
            { id: 'settings', label: 'Edition Settings' },
            { id: 'audit', label: `Audit Trail (${workspace.auditLog.length})` },
          ];

  const effectiveTab = availableTabs.some((t) => t.id === activeTab)
    ? activeTab
    : 'results';

  const pendingSubmissions = workspace.results.filter(
    (r) => r.workflow_status === 'submitted',
  ).length;
  const readyToPublish = workspace.results.filter(
    (r) => r.workflow_status === 'verified',
  ).length;
  const pendingCommunity = workspace.communityMessages.filter(
    (c) => c.status === 'pending',
  ).length;
  const draftMedia = workspace.mediaStories.filter(
    (m) => m.status === 'draft',
  ).length;

  return (
    <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8 pb-20">
      {/* Staff Workspace Header */}
      <div className="bg-white border border-stone-200 rounded-xl p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-mono text-stone-500 uppercase">
            Signed in as {role} · {workspace.user.displayName} · Server RBAC Active
          </p>
          <h1 className="font-display text-3xl sm:text-4xl font-bold text-[#141413] mt-0.5">
            {role === 'admin'
              ? 'Administrator Governance Dashboard'
              : role === 'organiser'
                ? 'Organiser Operations Workspace'
                : 'Judge Officiating Desk'}
          </h1>
          <p className="text-xs text-stone-600 mt-1">
            {pendingSubmissions} submitted awaiting verification ·{' '}
            {readyToPublish} verified awaiting publication
            {role !== 'judge'
              ? ` · ${pendingCommunity} pending community posts · ${draftMedia} draft media items`
              : ''}
          </p>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => void handleRefreshAll()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-md border border-stone-300 text-stone-700 hover:bg-stone-100 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Refresh
          </button>
          <button
            type="button"
            onClick={onSignOut}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-md bg-[#141413] text-white hover:bg-stone-800 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign Out
          </button>
        </div>
      </div>

      {/* Workspace Navigation Tabs */}
      <div
        role="tablist"
        aria-label="Staff workspace tabs"
        className="flex flex-wrap items-center gap-1.5 p-1.5 bg-[#EFECE6] rounded-lg"
      >
        {availableTabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={effectiveTab === tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={`px-3.5 py-2 text-xs sm:text-sm font-medium rounded-md whitespace-nowrap transition-colors cursor-pointer ${
              effectiveTab === tab.id
                ? 'bg-white text-[#141413] shadow-xs'
                : 'text-stone-600 hover:text-[#141413]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Tab Content */}
      {effectiveTab === 'results' && (
        <StaffResultsDesk
          token={token}
          workspace={workspace}
          houses={houses}
          onRefresh={handleRefreshAll}
        />
      )}

      {(effectiveTab === 'fixtures' ||
        effectiveTab === 'schedule' ||
        effectiveTab === 'entries' ||
        effectiveTab === 'content') && (
        <StaffOperationsDesk
          token={token}
          workspace={workspace}
          houses={houses}
          activeSection={effectiveTab}
          onRefresh={handleRefreshAll}
        />
      )}

      {effectiveTab === 'media' && role !== 'judge' && (
        <StaffMediaArchiveDesk
          token={token}
          workspace={workspace}
          houses={houses}
          onRefresh={handleRefreshAll}
        />
      )}

      {/* Admin Edition Settings (A01) */}
      {effectiveTab === 'settings' && role === 'admin' && (
        <div className="space-y-6">
          <SupabaseBackendStatusCard
            token={token}
            onSynced={handleRefreshAll}
          />
          <section className="bg-white border border-stone-200 rounded-xl p-6 space-y-6">
            <div>
              <h2 className="font-display text-2xl font-bold text-[#141413]">
                Edition Settings & Standings Finalisation
              </h2>
              <p className="text-xs text-stone-600 mt-0.5">
                Control public provisional status, host institution label, and
                demonstration data reset.
              </p>
            </div>

          {settingsMsg && (
            <p className="text-sm p-3 rounded-md bg-emerald-50 border border-emerald-200 text-emerald-900">
              {settingsMsg}
            </p>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="p-4 rounded-lg bg-[#F8F7F4] border border-stone-200 space-y-3">
              <p className="text-sm font-semibold text-[#141413]">
                Championship Standings Status
              </p>
              <p className="text-xs text-stone-600">
                Currently:{' '}
                <strong>
                  {workspace.settings.standingsFinalised
                    ? 'FINALISED (Official Final)'
                    : 'PROVISIONAL'}
                </strong>
              </p>
              <button
                type="button"
                onClick={async () => {
                  await apiClient.updateSettings(token, {
                    standingsFinalised: !workspace.settings.standingsFinalised,
                  });
                  setSettingsMsg(
                    `Standings status switched to ${
                      !workspace.settings.standingsFinalised
                        ? 'FINALISED'
                        : 'PROVISIONAL'
                    }.`,
                  );
                  await handleRefreshAll();
                }}
                className="px-4 py-2 text-xs font-semibold rounded-md bg-[#1B2A4A] text-white cursor-pointer"
              >
                {workspace.settings.standingsFinalised
                  ? 'Revert to Provisional Indicator'
                  : 'Mark Championship Standings Finalised'}
              </button>
            </div>

            <div className="p-4 rounded-lg bg-[#F8F7F4] border border-stone-200 space-y-3">
              <label
                htmlFor="college-name-input"
                className="block text-sm font-semibold text-[#141413]"
              >
                Host Institution Name (Optional)
              </label>
              <div className="flex gap-2">
                <input
                  id="college-name-input"
                  type="text"
                  value={collegeNameInput}
                  onChange={(e) => setCollegeNameInput(e.target.value)}
                  placeholder="Leave blank to display To be announced"
                  className="flex-1 px-3 py-2 text-sm bg-white border border-stone-300 rounded-md"
                />
                <button
                  type="button"
                  onClick={async () => {
                    await apiClient.updateSettings(token, {
                      collegeName: collegeNameInput || null,
                    });
                    setSettingsMsg('Host institution name updated.');
                    await handleRefreshAll();
                  }}
                  className="px-4 py-2 text-xs font-semibold rounded-md bg-[#1B2A4A] text-white cursor-pointer"
                >
                  Save
                </button>
              </div>
            </div>
          </div>

          <div className="pt-4 border-t border-stone-200 flex flex-wrap items-center justify-between gap-4">
            <div className="text-xs text-stone-600">
              <p className="font-semibold text-[#141413]">
                Reset Operational Data for Live Demo
              </p>
              <p>
                Restores pristine Official Resource Kit seed while keeping your
                claimed role passcodes intact.
              </p>
            </div>
            <button
              type="button"
              onClick={async () => {
                await apiClient.resetSeed(token);
                setSettingsMsg('Operational records reset to pristine Official Kit seed.');
                await handleRefreshAll();
              }}
              className="px-4 py-2 text-xs font-semibold rounded-md border border-red-300 text-red-800 hover:bg-red-50 cursor-pointer"
            >
              Reset Demo Records
            </button>
          </div>
          </section>

          <section className="bg-white border border-stone-200 rounded-xl p-6 space-y-5">
            <div>
              <h2 className="font-display text-2xl font-bold text-[#141413]">
                Staff Portal Role Passcode Management
              </h2>
              <p className="text-xs text-stone-600 mt-0.5">
                Update the sign-in passcodes for Administrator, Organiser, or
                Judge roles. Leave any field blank to keep its existing
                passcode. Changes sync automatically with your Supabase backend.
              </p>
            </div>

            {passcodeMsg && (
              <p className="text-sm p-3 rounded-md bg-emerald-50 border border-emerald-200 text-emerald-900">
                {passcodeMsg}
              </p>
            )}
            {passcodeErr && (
              <p className="text-sm p-3 rounded-md bg-red-50 border border-red-200 text-red-900">
                {passcodeErr}
              </p>
            )}

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label
                  htmlFor="new-admin-passcode"
                  className="block text-xs font-semibold text-stone-700 mb-1"
                >
                  New Administrator Passcode
                </label>
                <input
                  id="new-admin-passcode"
                  type="password"
                  value={newAdminPasscode}
                  onChange={(e) => setNewAdminPasscode(e.target.value)}
                  placeholder="Enter new admin passcode"
                  className="w-full px-3 py-2 text-sm bg-[#F8F7F4] border border-stone-300 rounded-md"
                />
              </div>

              <div>
                <label
                  htmlFor="new-organiser-passcode"
                  className="block text-xs font-semibold text-stone-700 mb-1"
                >
                  New Organiser Passcode
                </label>
                <input
                  id="new-organiser-passcode"
                  type="password"
                  value={newOrganiserPasscode}
                  onChange={(e) => setNewOrganiserPasscode(e.target.value)}
                  placeholder="Enter new organiser passcode"
                  className="w-full px-3 py-2 text-sm bg-[#F8F7F4] border border-stone-300 rounded-md"
                />
              </div>

              <div>
                <label
                  htmlFor="new-judge-passcode"
                  className="block text-xs font-semibold text-stone-700 mb-1"
                >
                  New Judge Passcode
                </label>
                <input
                  id="new-judge-passcode"
                  type="password"
                  value={newJudgePasscode}
                  onChange={(e) => setNewJudgePasscode(e.target.value)}
                  placeholder="Enter new judge passcode"
                  className="w-full px-3 py-2 text-sm bg-[#F8F7F4] border border-stone-300 rounded-md"
                />
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                disabled={savingPasscodes}
                onClick={async () => {
                  setPasscodeMsg(null);
                  setPasscodeErr(null);
                  setSavingPasscodes(true);
                  try {
                    const res = await apiClient.updateRolePasscodes(token, {
                      adminPasscode: newAdminPasscode.trim() || undefined,
                      organiserPasscode:
                        newOrganiserPasscode.trim() || undefined,
                      judgePasscode: newJudgePasscode.trim() || undefined,
                    });
                    setNewAdminPasscode('');
                    setNewOrganiserPasscode('');
                    setNewJudgePasscode('');
                    setPasscodeMsg(
                      `Updated passcodes for: ${res.updatedRoles.join(', ')}.`,
                    );
                    await handleRefreshAll();
                  } catch (err) {
                    setPasscodeErr(
                      err instanceof Error
                        ? err.message
                        : 'Failed to update passcodes.',
                    );
                  } finally {
                    setSavingPasscodes(false);
                  }
                }}
                className="px-4 py-2 text-xs font-semibold rounded-md bg-[#1B2A4A] text-white hover:bg-[#14203A] disabled:opacity-50 cursor-pointer"
              >
                {savingPasscodes ? 'Saving Passcodes...' : 'Save New Passcodes'}
              </button>
            </div>
          </section>
        </div>
      )}

      {/* Immutable Audit Trail (A01 & A07) */}
      {effectiveTab === 'audit' && role !== 'judge' && (
        <section className="bg-white border border-stone-200 rounded-xl overflow-x-auto">
          <div className="p-5 border-b border-stone-200">
            <h2 className="font-display text-2xl font-bold text-[#141413]">
              Immutable Operations & Corrections Audit Trail
            </h2>
            <p className="text-xs text-stone-600 mt-0.5">
              Every login, score entry, workflow transition, fixture update,
              moderation decision, and post-publication correction is recorded
              with timestamp and actor attribution.
            </p>
          </div>
          <table className="w-full text-xs sm:text-sm text-left">
            <thead className="bg-[#EFECE6] text-stone-700 text-xs">
              <tr>
                <th className="py-3 px-4 font-semibold">Timestamp</th>
                <th className="py-3 px-4 font-semibold">Actor</th>
                <th className="py-3 px-4 font-semibold">Action</th>
                <th className="py-3 px-4 font-semibold">Summary & Audit Reason</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-200">
              {workspace.auditLog.map((log) => (
                <tr key={log.id} className="align-top">
                  <td className="py-3 px-4 font-mono text-xs text-stone-500 whitespace-nowrap">
                    {new Date(log.timestamp).toLocaleString('en-IN', {
                      day: '2-digit',
                      month: 'short',
                      hour: '2-digit',
                      minute: '2-digit',
                      second: '2-digit',
                    })}
                  </td>
                  <td className="py-3 px-4 whitespace-nowrap">
                    <p className="font-semibold text-[#141413]">{log.actorName}</p>
                    <p className="text-[11px] uppercase font-mono text-stone-500">
                      {log.actorRole}
                    </p>
                  </td>
                  <td className="py-3 px-4 font-mono text-xs text-stone-700 whitespace-nowrap">
                    {log.action}
                  </td>
                  <td className="py-3 px-4 text-stone-700">
                    <p>{log.summary}</p>
                    {log.reason && (
                      <p className="text-xs text-stone-500 mt-1">
                        Reason: <em>{log.reason}</em>
                      </p>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
    </div>
  );
}
