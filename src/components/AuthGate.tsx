import React, { useCallback, useEffect, useRef, useState } from 'react';
import { KeyRound, Lock, ShieldCheck, UserCheck, AlertTriangle } from 'lucide-react';
import { offlineDb } from '../lib/offlineDb';
import { allowLocalFallback, isSupabaseConfigured, supabase } from '../lib/supabase';
import type { AuthSession, UILanguage } from '../types/studio';

interface AuthGateProps {
  uiLang: UILanguage;
  onToggleUiLang: () => void;
  onAuthenticated: (session: AuthSession) => void;
}

export const AuthGate: React.FC<AuthGateProps> = ({
  uiLang,
  onToggleUiLang,
  onAuthenticated,
}) => {
  const [loading, setLoading] = useState(true);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('Studio Admin');
  const [isSignUp, setIsSignUp] = useState(false);
  const [hasLocalCred, setHasLocalCred] = useState(false);
  const [localCredEmail, setLocalCredEmail] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [pendingRoleUserId, setPendingRoleUserId] = useState<string | null>(null);
  const onAuthenticatedRef = useRef(onAuthenticated);
  useEffect(() => {
    onAuthenticatedRef.current = onAuthenticated;
  }, [onAuthenticated]);

  const verifySupabaseAdmin = useCallback(async (userId: string, userEmail: string) => {
    if (!supabase) return;
    const { data: profile, error: profErr } = await supabase
      .from('profiles')
      .select('role, is_active, full_name')
      .eq('id', userId)
      .single();

    if (profErr || !profile) {
      setPendingRoleUserId(userId);
      setError('Profile record not found or database schema not yet applied.');
      return;
    }

    if (profile.role !== 'admin' || !profile.is_active) {
      setPendingRoleUserId(userId);
      setError(
        `Signed in as ${userEmail}, but role is "${profile.role}". Admin approval is required before accessing studio controls.`,
      );
      return;
    }

    onAuthenticatedRef.current({
      mode: 'supabase',
      email: userEmail,
      fullName: profile.full_name || 'Studio Admin',
      role: 'admin',
      userId,
    });
  }, []);

  useEffect(() => {
    let cancelled = false;
    async function checkExistingSession() {
      try {
        if (isSupabaseConfigured && supabase) {
          const { data } = await supabase.auth.getSession();
          if (data.session?.user && !cancelled) {
            await verifySupabaseAdmin(data.session.user.id, data.session.user.email ?? '');
            return;
          }
        } else if (allowLocalFallback) {
          const cred = await offlineDb.getLocalAdmin();
          const unlocked = await offlineDb.getActiveLocalSession();
          if (!cancelled) {
            setHasLocalCred(Boolean(cred));
            setLocalCredEmail(cred?.email ?? '');
            if (cred && unlocked) {
              onAuthenticatedRef.current({
                mode: 'local',
                email: cred.email,
                fullName: cred.fullName,
                role: 'admin',
                userId: 'local-admin',
              });
              return;
            }
          }
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    checkExistingSession();
    return () => {
      cancelled = true;
    };
  }, [verifySupabaseAdmin]);

  async function handleSupabaseSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!supabase) return;
    setError(null);
    setInfo(null);
    setLoading(true);
    try {
      if (isSignUp) {
        const { data, error: signUpErr } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: { data: { full_name: fullName.trim() } },
        });
        if (signUpErr) throw signUpErr;
        if (data.user) {
          setInfo(
            'Account created. If email confirmation is enabled, verify your email and then promote this user to role = "admin" in Supabase SQL Editor.',
          );
          setIsSignUp(false);
        }
      } else {
        const { data, error: signInErr } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (signInErr) throw signInErr;
        if (data.user) {
          await verifySupabaseAdmin(data.user.id, data.user.email ?? email.trim());
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed');
    } finally {
      setLoading(false);
    }
  }

  async function handleLocalSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (password.length < 6) {
      setError(
        uiLang === 'ta'
          ? 'கடவுச்சொல் குறைந்தது 6 எழுத்துகள் இருக்க வேண்டும்.'
          : 'Passphrase must be at least 6 characters.',
      );
      return;
    }
    setLoading(true);
    try {
      if (!hasLocalCred) {
        const cred = await offlineDb.setupLocalAdmin(
          email.trim() || 'admin@aathiconnect.local',
          fullName.trim() || 'Studio Admin',
          password,
        );
        await offlineDb.setActiveLocalSession(true);
        onAuthenticated({
          mode: 'local',
          email: cred.email,
          fullName: cred.fullName,
          role: 'admin',
          userId: 'local-admin',
        });
      } else {
        const verified = await offlineDb.verifyLocalAdmin(password);
        if (!verified) {
          setError(
            uiLang === 'ta'
              ? 'தவறான நிர்வாகி கடவுச்சொல்.'
              : 'Incorrect admin passphrase.',
          );
          return;
        }
        await offlineDb.setActiveLocalSession(true);
        onAuthenticated({
          mode: 'local',
          email: verified.email,
          fullName: verified.fullName,
          role: 'admin',
          userId: 'local-admin',
        });
      }
    } finally {
      setLoading(false);
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 p-6">
        <div className="text-center space-y-2">
          <div className="w-10 h-10 border-4 border-teal-700 border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-sm text-slate-600">Checking admin session…</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-teal-950 via-teal-900 to-slate-900 flex flex-col justify-center p-4 sm:p-6">
      <div className="max-w-md w-full mx-auto bg-white rounded-2xl shadow-2xl border border-teal-100 overflow-hidden">
        <div className="bg-teal-700 text-white px-6 py-5 flex items-center justify-between">
          <div>
            <p className="text-xs uppercase tracking-wider text-teal-100 font-semibold">
              Aathi Connect Studio
            </p>
            <h1 className="text-xl font-bold mt-0.5">
              {uiLang === 'ta' ? 'நிர்வாகி உள்நுழைவு' : 'Admin Studio Access'}
            </h1>
          </div>
          <button
            type="button"
            onClick={onToggleUiLang}
            className="text-xs font-semibold bg-white/15 hover:bg-white/25 px-3 py-1.5 rounded-lg transition"
          >
            {uiLang === 'en' ? 'தமிழ்' : 'English'}
          </button>
        </div>

        <div className="p-6 space-y-5">
          {isSupabaseConfigured ? (
            <div className="flex items-start gap-2.5 text-xs bg-emerald-50 border border-emerald-200 text-emerald-900 rounded-xl p-3">
              <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
              <span>
                Connected to <strong>Supabase Auth</strong>. Only approved admin profiles can access this workspace.
              </span>
            </div>
          ) : (
            <div className="flex items-start gap-2.5 text-xs bg-amber-50 border border-amber-200 text-amber-950 rounded-xl p-3">
              <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
              <div>
                <strong>Local Offline Studio Mode</strong>: Supabase keys are not set in <code>.env.local</code>.
                Data is saved securely in this browser&apos;s IndexedDB. Configure Supabase for multi-device cloud auth.
              </div>
            </div>
          )}

          {error && (
            <div className="text-xs bg-rose-50 border border-rose-200 text-rose-800 rounded-xl p-3 space-y-2">
              <p className="font-medium">{error}</p>
              {pendingRoleUserId && (
                <pre className="bg-rose-950 text-rose-100 p-2 rounded-lg overflow-x-auto text-[11px]">
                  {`UPDATE public.profiles\nSET role = 'admin', is_active = true\nWHERE id = '${pendingRoleUserId}';`}
                </pre>
              )}
            </div>
          )}

          {info && (
            <div className="text-xs bg-sky-50 border border-sky-200 text-sky-900 rounded-xl p-3">
              {info}
            </div>
          )}

          {isSupabaseConfigured ? (
            <form onSubmit={handleSupabaseSubmit} className="space-y-4">
              {isSignUp && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Full Name</label>
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-teal-600"
                  />
                </div>
              )}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Admin Email</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="admin@example.org"
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-teal-600"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Password</label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-teal-600"
                />
              </div>
              <button
                type="submit"
                className="w-full flex items-center justify-center gap-2 bg-teal-700 hover:bg-teal-800 text-white font-semibold py-2.5 rounded-xl text-sm transition cursor-pointer"
              >
                <Lock className="w-4 h-4" />
                {isSignUp ? 'Register Admin Candidate' : 'Sign In to Studio'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsSignUp(!isSignUp);
                  setError(null);
                }}
                className="w-full text-xs text-teal-700 hover:underline font-medium"
              >
                {isSignUp ? 'Already registered? Sign In' : 'First time? Register account for admin promotion'}
              </button>
            </form>
          ) : allowLocalFallback ? (
            <form onSubmit={handleLocalSubmit} className="space-y-4">
              {!hasLocalCred ? (
                <>
                  <p className="text-xs text-slate-600">
                    {uiLang === 'ta'
                      ? 'முதல் முறை அமைப்பு: உள்ளூர் நிர்வாகி கடவுச்சொல்லை உருவாக்கவும்.'
                      : 'First-time setup: create a local admin passphrase to lock this studio on this device.'}
                  </p>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      {uiLang === 'ta' ? 'நிர்வாகி பெயர்' : 'Admin Name'}
                    </label>
                    <input
                      type="text"
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-teal-600"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      {uiLang === 'ta' ? 'நிர்வாகி மின்னஞ்சல்' : 'Admin Email (for audit logs)'}
                    </label>
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="admin@aathiconnect.org"
                      className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-teal-600"
                    />
                  </div>
                </>
              ) : (
                <div className="flex items-center gap-2 text-xs text-slate-700 bg-slate-100 rounded-xl px-3.5 py-2.5">
                  <UserCheck className="w-4 h-4 text-teal-700 shrink-0" />
                  <span>
                    {uiLang === 'ta' ? 'அடையாளம்:' : 'Admin:'} <strong>{localCredEmail}</strong>
                  </span>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {hasLocalCred
                    ? uiLang === 'ta'
                      ? 'நிர்வாகி கடவுச்சொல்'
                      : 'Enter Admin Passphrase'
                    : uiLang === 'ta'
                      ? 'புதிய கடவுச்சொல் (குறைந்தது 6 எழுத்து)'
                      : 'Create Passphrase (min 6 characters)'}
                </label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••"
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-teal-600"
                />
              </div>

              <button
                type="submit"
                className="w-full flex items-center justify-center gap-2 bg-teal-700 hover:bg-teal-800 text-white font-semibold py-2.5 rounded-xl text-sm transition cursor-pointer"
              >
                <KeyRound className="w-4 h-4" />
                {hasLocalCred
                  ? uiLang === 'ta'
                    ? 'ஸ்டுடியோவை திறக்கவும்'
                    : 'Unlock Local Studio'
                  : uiLang === 'ta'
                    ? 'நிர்வாகி கணக்கை அமைக்கவும்'
                    : 'Set Passphrase & Enter Studio'}
              </button>
            </form>
          ) : (
            <p className="text-sm text-rose-700">
              Supabase environment variables are missing and local fallback is disabled.
            </p>
          )}
        </div>
      </div>
    </div>
  );
};
