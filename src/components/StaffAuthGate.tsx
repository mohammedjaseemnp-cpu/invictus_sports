import { useState, type FormEvent } from 'react';
import { Lock, ShieldCheck } from 'lucide-react';
import { apiClient, type AuthConfigStatus } from '../services/apiClient';
import type { AuthSessionUser, StaffRole } from '../domain/types';

interface StaffAuthGateProps {
  authStatus: AuthConfigStatus;
  onStatusRefresh: () => Promise<void>;
  onSignedIn: (token: string, user: AuthSessionUser) => void;
}

export function StaffAuthGate({
  authStatus,
  onStatusRefresh,
  onSignedIn,
}: StaffAuthGateProps) {
  // First-run setup form state
  const [adminPasscode, setAdminPasscode] = useState('');
  const [organiserPasscode, setOrganiserPasscode] = useState('');
  const [judgePasscode, setJudgePasscode] = useState('');

  // Login form state
  const [selectedRole, setSelectedRole] = useState<StaffRole>('judge');
  const [displayName, setDisplayName] = useState('');
  const [passcode, setPasscode] = useState('');

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [setupMessage, setSetupMessage] = useState<string | null>(null);

  const handleSetup = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSetupMessage(null);
    setBusy(true);
    try {
      await apiClient.setupRolePasscodes({
        adminPasscode,
        organiserPasscode,
        judgePasscode,
      });
      await onStatusRefresh();
      setAdminPasscode('');
      setOrganiserPasscode('');
      setJudgePasscode('');
      setSetupMessage(
        'Role passcodes saved securely with salted scrypt hashes. Sign in below using any of the three roles.',
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Setup failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleLogin = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const res = await apiClient.login({
        role: selectedRole,
        passcode,
        displayName,
      });
      setPasscode('');
      onSignedIn(res.token, res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign-in failed.');
    } finally {
      setBusy(false);
    }
  };

  if (!authStatus.initialized) {
    return (
      <div className="max-w-xl mx-auto my-12 px-4">
        <section className="bg-white border border-stone-200 rounded-xl p-6 sm:p-8 space-y-6">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#1B2A4A]">
              <ShieldCheck className="w-4 h-4" />
              <span>First-Run Staff Security Setup</span>
            </div>
            <h1 className="font-display text-3xl sm:text-4xl font-bold text-[#141413]">
              Initialize Back-Office Role Passcodes
            </h1>
            <p className="text-sm text-stone-600 leading-relaxed">
              No hardcoded credentials are shipped in this portal. Set three
              distinct passcodes (minimum 6 characters each) for Administrator,
              Organiser, and Judge. Passcodes are hashed server-side using
              salted <span className="font-mono">scrypt</span> and can also be
              overridden via environment secrets.
            </p>
          </div>

          <form onSubmit={handleSetup} className="space-y-4">
            {!authStatus.roles.admin.configured && (
              <div>
                <label
                  htmlFor="setup-admin-passcode"
                  className="block text-xs font-semibold text-stone-700 mb-1"
                >
                  Administrator Passcode (Approvals, Publication, Corrections, Audit)
                </label>
                <input
                  id="setup-admin-passcode"
                  type="password"
                  required
                  minLength={6}
                  autoComplete="new-password"
                  value={adminPasscode}
                  onChange={(e) => setAdminPasscode(e.target.value)}
                  placeholder="Minimum 6 characters"
                  className="w-full px-3 py-2 text-sm bg-[#F8F7F4] border border-stone-300 rounded-md focus:outline-none focus:border-[#1B2A4A]"
                />
              </div>
            )}

            {!authStatus.roles.organiser.configured && (
              <div>
                <label
                  htmlFor="setup-organiser-passcode"
                  className="block text-xs font-semibold text-stone-700 mb-1"
                >
                  Organiser Passcode (Schedules, Fixtures, Entries, Verification)
                </label>
                <input
                  id="setup-organiser-passcode"
                  type="password"
                  required
                  minLength={6}
                  autoComplete="new-password"
                  value={organiserPasscode}
                  onChange={(e) => setOrganiserPasscode(e.target.value)}
                  placeholder="Distinct from Administrator passcode"
                  className="w-full px-3 py-2 text-sm bg-[#F8F7F4] border border-stone-300 rounded-md focus:outline-none focus:border-[#1B2A4A]"
                />
              </div>
            )}

            {!authStatus.roles.judge.configured && (
              <div>
                <label
                  htmlFor="setup-judge-passcode"
                  className="block text-xs font-semibold text-stone-700 mb-1"
                >
                  Judge Passcode (Assigned Event Score Entry & Submission)
                </label>
                <input
                  id="setup-judge-passcode"
                  type="password"
                  required
                  minLength={6}
                  autoComplete="new-password"
                  value={judgePasscode}
                  onChange={(e) => setJudgePasscode(e.target.value)}
                  placeholder="Distinct from Organiser & Admin passcodes"
                  className="w-full px-3 py-2 text-sm bg-[#F8F7F4] border border-stone-300 rounded-md focus:outline-none focus:border-[#1B2A4A]"
                />
              </div>
            )}

            {error && (
              <p
                role="alert"
                className="text-sm p-3 rounded-md bg-red-50 border border-red-200 text-red-900"
              >
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={busy}
              className="w-full py-2.5 px-4 text-sm font-semibold rounded-md bg-[#1B2A4A] text-white hover:bg-[#14203A] disabled:opacity-50 cursor-pointer"
            >
              {busy ? 'Saving Passcodes...' : 'Save Role Passcodes & Continue'}
            </button>
          </form>
        </section>
      </div>
    );
  }

  return (
    <div className="max-w-xl mx-auto my-12 px-4">
      <section className="bg-white border border-stone-200 rounded-xl p-6 sm:p-8 space-y-6">
        <div className="space-y-2">
          <div className="inline-flex items-center gap-2 text-xs font-semibold text-stone-600">
            <Lock className="w-4 h-4" />
            <span>Role-Based Access Control · Server Verified</span>
          </div>
          <h1 className="font-display text-3xl sm:text-4xl font-bold text-[#141413]">
            Invictus 2.0 Staff Portal Sign-In
          </h1>
          <p className="text-sm text-stone-600 leading-relaxed">
            Choose your official role and enter your role passcode. Sessions are
            verified server-side and held strictly in browser memory.
          </p>
        </div>

        {setupMessage && (
          <p
            role="status"
            className="text-sm p-3 rounded-md bg-emerald-50 border border-emerald-200 text-emerald-900"
          >
            {setupMessage}
          </p>
        )}

        <form onSubmit={handleLogin} className="space-y-5">
          <div>
            <span className="block text-xs font-semibold text-stone-700 mb-2">
              Select Staff Role
            </span>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { id: 'judge', label: 'Judge', sub: 'Enter & submit' },
                  { id: 'organiser', label: 'Organiser', sub: 'Verify & schedule' },
                  { id: 'admin', label: 'Administrator', sub: 'Approve & publish' },
                ] as const
              ).map((r) => (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => setSelectedRole(r.id)}
                  className={`p-3 rounded-lg border text-left transition-colors cursor-pointer ${
                    selectedRole === r.id
                      ? 'bg-[#1B2A4A] text-white border-[#1B2A4A]'
                      : 'bg-[#F8F7F4] text-[#141413] border-stone-300 hover:bg-stone-100'
                  }`}
                >
                  <p className="text-sm font-semibold">{r.label}</p>
                  <p
                    className={`text-[11px] mt-0.5 ${
                      selectedRole === r.id ? 'text-stone-200' : 'text-stone-500'
                    }`}
                  >
                    {r.sub}
                  </p>
                </button>
              ))}
            </div>
          </div>

          <div>
            <label
              htmlFor="staff-display-name"
              className="block text-xs font-semibold text-stone-700 mb-1"
            >
              Official Name (Recorded in Audit Trail)
            </label>
            <input
              id="staff-display-name"
              type="text"
              maxLength={60}
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder={
                selectedRole === 'admin'
                  ? 'e.g. Chief Sports Coordinator'
                  : selectedRole === 'organiser'
                    ? 'e.g. Track Organiser'
                    : 'e.g. Track Judge 01'
              }
              className="w-full px-3 py-2 text-sm bg-[#F8F7F4] border border-stone-300 rounded-md focus:outline-none focus:border-[#1B2A4A]"
            />
          </div>

          <div>
            <label
              htmlFor="staff-passcode"
              className="block text-xs font-semibold text-stone-700 mb-1"
            >
              {selectedRole === 'admin'
                ? 'Administrator'
                : selectedRole === 'organiser'
                  ? 'Organiser'
                  : 'Judge'}{' '}
              Passcode
            </label>
            <input
              id="staff-passcode"
              type="password"
              required
              autoComplete="current-password"
              value={passcode}
              onChange={(e) => setPasscode(e.target.value)}
              placeholder="Enter role passcode"
              className="w-full px-3 py-2 text-sm bg-[#F8F7F4] border border-stone-300 rounded-md focus:outline-none focus:border-[#1B2A4A]"
            />
          </div>

          {error && (
            <p
              role="alert"
              className="text-sm p-3 rounded-md bg-red-50 border border-red-200 text-red-900"
            >
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={busy}
            className="w-full py-2.5 px-4 text-sm font-semibold rounded-md bg-[#1B2A4A] text-white hover:bg-[#14203A] disabled:opacity-50 cursor-pointer"
          >
            {busy
              ? 'Verifying Credentials...'
              : `Sign In as ${
                  selectedRole === 'admin'
                    ? 'Administrator'
                    : selectedRole === 'organiser'
                      ? 'Organiser'
                      : 'Judge'
                }`}
          </button>
        </form>
      </section>
    </div>
  );
}
