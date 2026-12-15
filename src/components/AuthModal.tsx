import React, { useState } from 'react';
import { socialApi } from '../client/api';
import { AuthenticatedUser, MetaProgress } from '../shared/types';

interface AuthModalProps {
  guestMeta: MetaProgress;
  initialMode?: 'login' | 'register' | 'forgot';
  onAuthenticated: (token: string, user: AuthenticatedUser) => void;
  onClose: () => void;
}

export const AuthModal: React.FC<AuthModalProps> = ({
  guestMeta,
  initialMode = 'login',
  onAuthenticated,
  onClose,
}) => {
  const [tab, setTab] = useState<'login' | 'register' | 'forgot'>(initialMode);
  const [email, setEmail] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [transferGuest, setTransferGuest] = useState(true);

  const [resetCode, setResetCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [codeSentMsg, setCodeSentMsg] = useState<string | null>(null);
  const [previewCode, setPreviewCode] = useState<string | null>(null);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const hasGuestProgress =
    guestMeta.reputation > 0 || guestMeta.runsAttempted > 0 || guestMeta.bestWave > 0;

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const res = await socialApi.login({ email, password });
      onAuthenticated(res.token, res.user);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const res = await socialApi.register({
        email,
        username,
        password,
        guestMeta: transferGuest && hasGuestProgress ? guestMeta : undefined,
      });
      onAuthenticated(res.token, res.user);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const handleRequestReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const res = await socialApi.forgotPassword(email);
      setCodeSentMsg(res.message);
      setPreviewCode(res.previewResetCode ?? null);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await socialApi.resetPassword({ email, code: resetCode, newPassword });
      setTab('login');
      setPassword('');
      setCodeSentMsg('Password updated. Sign in with your new password.');
      setPreviewCode(null);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/85 flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-[#101520] border border-slate-700 rounded-lg p-6 space-y-5 shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-800 pb-3">
          <div>
            <p className="text-[11px] font-semibold text-amber-400 uppercase tracking-wider">
              Syndicate Account
            </p>
            <h2 className="font-display text-2xl font-bold text-white">
              {tab === 'login' ? 'SIGN IN' : tab === 'register' ? 'CREATE ACCOUNT' : 'RESET PASSWORD'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1 bg-slate-800 hover:bg-slate-700 rounded text-xs text-slate-200 cursor-pointer"
          >
            Close
          </button>
        </div>

        <div className="flex gap-1 bg-[#0b0e14] p-1 rounded border border-slate-800 text-xs">
          <button
            type="button"
            onClick={() => {
              setTab('login');
              setError(null);
            }}
            className={`flex-1 py-2 rounded font-semibold cursor-pointer ${
              tab === 'login' ? 'bg-amber-500 text-slate-950' : 'text-slate-300 hover:text-white'
            }`}
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('register');
              setError(null);
            }}
            className={`flex-1 py-2 rounded font-semibold cursor-pointer ${
              tab === 'register' ? 'bg-amber-500 text-slate-950' : 'text-slate-300 hover:text-white'
            }`}
          >
            Create Account
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('forgot');
              setError(null);
            }}
            className={`flex-1 py-2 rounded font-semibold cursor-pointer ${
              tab === 'forgot' ? 'bg-amber-500 text-slate-950' : 'text-slate-300 hover:text-white'
            }`}
          >
            Forgot
          </button>
        </div>

        {error && (
          <div role="alert" className="bg-red-950 border border-red-500/70 text-red-200 px-3 py-2 rounded text-xs">
            {error}
          </div>
        )}
        {codeSentMsg && (
          <div className="bg-emerald-950 border border-emerald-500/60 text-emerald-200 px-3 py-2 rounded text-xs space-y-1">
            <div>{codeSentMsg}</div>
            {previewCode && (
              <div className="font-mono-num font-bold text-amber-300">
                Reset Code: {previewCode}
              </div>
            )}
          </div>
        )}

        {tab === 'login' && (
          <form onSubmit={handleLogin} className="space-y-3">
            <div>
              <label className="block text-xs text-slate-300 mb-1">Email or Username</label>
              <input
                type="text"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="operative@city.net or callsign"
                className="w-full px-3 py-2 bg-[#0b0e14] border border-slate-700 rounded text-sm text-white focus:outline-none focus:border-amber-500"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-300 mb-1">Password</label>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full px-3 py-2 bg-[#0b0e14] border border-slate-700 rounded text-sm text-white focus:outline-none focus:border-amber-500"
              />
            </div>
            <button
              type="submit"
              disabled={busy}
              className="w-full py-2.5 bg-amber-500 hover:bg-amber-400 disabled:bg-slate-700 text-slate-950 font-display text-lg font-bold rounded cursor-pointer"
            >
              {busy ? 'Authenticating...' : 'Sign In'}
            </button>
          </form>
        )}

        {tab === 'register' && (
          <form onSubmit={handleRegister} className="space-y-3">
            <div>
              <label className="block text-xs text-slate-300 mb-1">Email</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full px-3 py-2 bg-[#0b0e14] border border-slate-700 rounded text-sm text-white focus:outline-none focus:border-amber-500"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-300 mb-1">Username (3–18 chars)</label>
              <input
                type="text"
                required
                minLength={3}
                maxLength={18}
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="LuckyVance"
                className="w-full px-3 py-2 bg-[#0b0e14] border border-slate-700 rounded text-sm text-white focus:outline-none focus:border-amber-500"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-300 mb-1">Password (6+ chars)</label>
              <input
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full px-3 py-2 bg-[#0b0e14] border border-slate-700 rounded text-sm text-white focus:outline-none focus:border-amber-500"
              />
            </div>
            {hasGuestProgress && (
              <label className="flex items-center gap-2 text-xs text-emerald-300 bg-emerald-950/40 border border-emerald-700/50 rounded p-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={transferGuest}
                  onChange={(e) => setTransferGuest(e.target.checked)}
                />
                <span>
                  Transfer guest progress ({guestMeta.reputation} REP, Best Wave {guestMeta.bestWave})
                </span>
              </label>
            )}
            <button
              type="submit"
              disabled={busy}
              className="w-full py-2.5 bg-amber-500 hover:bg-amber-400 disabled:bg-slate-700 text-slate-950 font-display text-lg font-bold rounded cursor-pointer"
            >
              {busy ? 'Creating Account...' : 'Create Syndicate Account'}
            </button>
          </form>
        )}

        {tab === 'forgot' && (
          <div className="space-y-4">
            <form onSubmit={handleRequestReset} className="space-y-2.5">
              <div>
                <label className="block text-xs text-slate-300 mb-1">Account Email</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full px-3 py-2 bg-[#0b0e14] border border-slate-700 rounded text-sm text-white focus:outline-none focus:border-amber-500"
                />
              </div>
              <button
                type="submit"
                disabled={busy}
                className="w-full py-2 bg-slate-800 hover:bg-slate-700 text-white text-xs font-semibold rounded cursor-pointer"
              >
                Request Reset Code
              </button>
            </form>

            <form onSubmit={handleConfirmReset} className="space-y-2.5 pt-3 border-t border-slate-800">
              <div>
                <label className="block text-xs text-slate-300 mb-1">Reset Code</label>
                <input
                  type="text"
                  required
                  value={resetCode}
                  onChange={(e) => setResetCode(e.target.value.toUpperCase())}
                  placeholder="6-character code"
                  className="w-full px-3 py-2 bg-[#0b0e14] border border-slate-700 rounded text-sm font-mono-num uppercase text-white focus:outline-none focus:border-amber-500"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-300 mb-1">New Password</label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="w-full px-3 py-2 bg-[#0b0e14] border border-slate-700 rounded text-sm text-white focus:outline-none focus:border-amber-500"
                />
              </div>
              <button
                type="submit"
                disabled={busy}
                className="w-full py-2.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-sm rounded cursor-pointer"
              >
                Confirm Password Reset
              </button>
            </form>
          </div>
        )}
      </div>
    </div>
  );
};
