import { useState, type FormEvent } from 'react';
import { Navigate } from 'react-router-dom';
import { Coffee, ShieldCheck, Loader2 } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';

const QUICK_USERS: Record<string, { email: string; pin: string; realPassword: string }> = {
  admin: {
    email: 'NINGALUDE_EMAIL@gmail.com',
    pin: '4321',
    realPassword: 'NINGALUDE_PASSWORD',
  },
};

export function LoginPage() {
  const { user, profile, loading } = useAuth();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!loading && user && profile) {
    return <Navigate to="/" replace />;
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    const key = username.trim().toLowerCase();
    const matched = QUICK_USERS[key];

    let loginEmail = username.trim();
    let loginPassword = password;

    if (matched) {
      if (password !== matched.pin) {
        setError('Invalid username or password');
        setSubmitting(false);
        return;
      }
      loginEmail = matched.email;
      loginPassword = matched.realPassword;
    }

    const { error: signInError } = await supabase.auth.signInWithPassword({
      email: loginEmail,
      password: loginPassword,
    });

    if (signInError) {
      setError('Invalid username or password');
    }
    setSubmitting(false);
  };

  return (
    <div className="min-h-screen bg-gradient-to-b from-[#dcf1fc] via-[#f0f9ff] to-[#e4f3fc] flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-white rounded-[28px] shadow-xl shadow-sky-200/70 border border-sky-100 p-7 sm:p-8 space-y-6">
        <div className="text-center space-y-2">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-gradient-to-br from-[#1e2952] to-[#0284c7] text-white flex items-center justify-center shadow-md">
            <Coffee className="w-7 h-7" />
          </div>
          <h1 className="text-2xl font-black tracking-tight text-[#1e2952]">TCMS</h1>
          <p className="text-xs font-medium text-slate-500">
            Tea Challenge Management System
          </p>
        </div>

        {error && (
          <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-medium">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">
              Username
            </label>
            <input
              type="text"
              required
              autoComplete="username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="Admin"
              className="w-full px-4 py-3 rounded-2xl border border-sky-200 bg-sky-50/30 text-sm focus:outline-none focus:ring-2 focus:ring-sky-500"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">
              Password
            </label>
            <input
              type="password"
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••"
              className="w-full px-4 py-3 rounded-2xl border border-sky-200 bg-sky-50/30 text-sm focus:outline-none focus:ring-2 focus:ring-sky-500"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-3.5 rounded-full bg-gradient-to-r from-[#262254] via-[#1c4b82] to-[#0284c7] hover:brightness-110 text-white font-bold text-sm shadow-lg shadow-sky-900/20 flex items-center justify-center gap-2 transition disabled:opacity-60 cursor-pointer"
          >
            {submitting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Signing In...
              </>
            ) : (
              'Sign In'
            )}
          </button>
        </form>

        <div className="pt-3 border-t border-slate-100 flex items-center justify-center gap-1.5 text-xs text-sky-700 font-medium">
          <ShieldCheck className="w-4 h-4" />
          <span>Private Access Only — Authorized Personnel</span>
        </div>
      </div>
    </div>
  );
}