import React, { useState } from 'react';
import { Github, Loader2, ShieldCheck, UserPlus } from 'lucide-react';
import {
  getFirebaseAuthErrorMessage,
  signInWithProvider,
  type LoginProvider,
} from '../services/firebaseAuthService';

export type LocalAccountInput = {
  uid: string;
  email: string;
  displayName: string;
};

interface SignInScreenProps {
  isConfigured: boolean;
  authError: string | null;
  onContinueLocalWorkspace: (account?: LocalAccountInput) => void;
}

export const SignInScreen: React.FC<SignInScreenProps> = ({
  isConfigured,
  authError,
  onContinueLocalWorkspace,
}) => {
  const [pendingProvider, setPendingProvider] = useState<LoginProvider | null>(null);
  const [signInError, setSignInError] = useState<string | null>(null);
  const [accountInput, setAccountInput] = useState('');

  const handleSignIn = async (provider: LoginProvider) => {
    setPendingProvider(provider);
    setSignInError(null);
    try {
      await signInWithProvider(provider);
    } catch (error) {
      setSignInError(getFirebaseAuthErrorMessage(error));
    } finally {
      setPendingProvider(null);
    }
  };

  const handleCreateAccount = (e: React.FormEvent) => {
    e.preventDefault();
    const raw = accountInput.trim();
    if (!raw) return;
    const slug =
      raw
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '') || 'operator';
    const email = raw.includes('@') ? raw.toLowerCase() : `${slug}@omniflow.local`;
    onContinueLocalWorkspace({
      uid: `acct-${slug}`,
      email,
      displayName: raw,
    });
  };

  return (
    <main className="min-h-screen flex items-center justify-center bg-slate-950 px-4 py-10 text-slate-100">
      <div className="w-full max-w-md rounded-3xl border border-slate-800 bg-slate-900/90 p-8 shadow-2xl shadow-indigo-950/40">
        <div className="mx-auto mb-6 flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-500/15 text-indigo-300">
          <ShieldCheck className="h-6 w-6" />
        </div>
        <h1 className="text-center text-2xl font-bold tracking-tight">Sign in to OmniFlow</h1>
        <p className="mt-2 text-center text-sm leading-6 text-slate-400">
          Use GitHub/Google OAuth or launch an isolated operator account locally.
        </p>

        {!isConfigured && (
          <p role="status" className="mt-6 rounded-xl border border-indigo-700/50 bg-indigo-950/40 p-3 text-sm text-indigo-200">
            Firebase OAuth isn&apos;t configured for this environment yet. You can create an isolated new operator account or enter Local Workspace below.
          </p>
        )}
        {(signInError || authError) && (
          <p role="alert" className="mt-6 rounded-xl border border-rose-800 bg-rose-950/50 p-3 text-sm text-rose-200">
            {signInError || authError}
          </p>
        )}

        <form onSubmit={handleCreateAccount} className="mt-6 space-y-2.5 rounded-2xl border border-slate-800 bg-slate-950/60 p-4">
          <label htmlFor="new-account-input" className="block text-xs font-semibold text-slate-300">
            Sign in with New Operator Account
          </label>
          <div className="flex gap-2">
            <input
              id="new-account-input"
              type="text"
              value={accountInput}
              onChange={(e) => setAccountInput(e.target.value)}
              placeholder="Name or email (e.g. alex@team.dev)"
              className="min-w-0 flex-1 rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-slate-100 placeholder-slate-500 focus:border-indigo-500 focus:outline-none"
            />
            <button
              type="submit"
              disabled={!accountInput.trim()}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 px-3.5 py-2 text-xs font-semibold text-white hover:from-indigo-500 hover:to-violet-500 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <UserPlus className="h-3.5 w-3.5" />
              <span>Enter</span>
            </button>
          </div>
        </form>

        <div className="mt-5 space-y-3">
          <button
            type="button"
            disabled={!isConfigured || pendingProvider !== null}
            onClick={() => handleSignIn('github')}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-700 bg-slate-800 px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {pendingProvider === 'github' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Github className="h-4 w-4" />}
            Continue with GitHub
          </button>
          <button
            type="button"
            disabled={!isConfigured || pendingProvider !== null}
            onClick={() => handleSignIn('google')}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-700 bg-white px-4 py-3 text-sm font-semibold text-slate-900 transition-colors hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {pendingProvider === 'google' ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <span aria-hidden="true" className="text-base font-bold text-blue-600">G</span>
            )}
            Continue with Google
          </button>
          <button
            type="button"
            onClick={() => onContinueLocalWorkspace()}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-indigo-500/40 bg-indigo-500/15 px-4 py-3 text-sm font-semibold text-indigo-200 transition-all hover:bg-indigo-500/25"
          >
            Continue in Default Local Workspace
          </button>
        </div>
        <p className="mt-6 text-center text-xs text-slate-500">
          Each operator account stores isolated projects, task plans, and approvals in your browser.
        </p>
      </div>
    </main>
  );
};
