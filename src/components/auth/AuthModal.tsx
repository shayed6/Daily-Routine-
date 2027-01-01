import React, { useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
  User as UserIcon,
  X,
} from 'lucide-react';
import { formatAuthError } from '../../hooks/useAuth';
import { Language } from '../../types/app';
import { MyDayBrandMark } from '../brand/MyDayLogo';

export type AuthModalMode = 'login' | 'signup' | 'forgot';

interface AuthModalProps {
  open: boolean;
  initialMode?: AuthModalMode;
  lang: Language;
  onClose: () => void;
  onGoogleSignIn: () => Promise<unknown>;
  onEmailSignIn: (email: string, password: string) => Promise<unknown>;
  onEmailSignUp: (name: string, email: string, password: string) => Promise<unknown>;
  onForgotPassword: (email: string) => Promise<void>;
  onSuccess?: (mode: AuthModalMode) => void;
}

export function AuthModal({
  open,
  initialMode = 'login',
  lang,
  onClose,
  onGoogleSignIn,
  onEmailSignIn,
  onEmailSignUp,
  onForgotPassword,
  onSuccess,
}: AuthModalProps) {
  const isBn = lang === 'bn';
  const [mode, setMode] = useState<AuthModalMode>(initialMode);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  if (!open) return null;

  const switchMode = (next: AuthModalMode) => {
    setMode(next);
    setError(null);
    setInfo(null);
  };

  const handleGoogle = async () => {
    setError(null);
    setInfo(null);
    setSubmitting(true);
    try {
      await onGoogleSignIn();
      onSuccess?.('login');
      onClose();
    } catch (err) {
      setError(formatAuthError(err, lang));
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfo(null);

    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      setError(isBn ? 'ইমেইল ঠিকানা লিখুন।' : 'Please enter your email address.');
      return;
    }

    if (mode === 'forgot') {
      setSubmitting(true);
      try {
        await onForgotPassword(trimmedEmail);
        setInfo(
          isBn
            ? 'পাসওয়ার্ড রিসেট লিংক আপনার ইমেইলে পাঠানো হয়েছে। ইনবক্স ও স্প্যাম ফোল্ডার চেক করুন।'
            : 'Password reset link sent. Please check your inbox and spam folder.'
        );
      } catch (err) {
        setError(formatAuthError(err, lang));
      } finally {
        setSubmitting(false);
      }
      return;
    }

    if (password.length < 6) {
      setError(isBn ? 'পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে।' : 'Password must be at least 6 characters.');
      return;
    }

    if (mode === 'signup' && name.trim().length < 2) {
      setError(isBn ? 'আপনার নাম লিখুন।' : 'Please enter your display name.');
      return;
    }

    setSubmitting(true);
    try {
      if (mode === 'login') {
        await onEmailSignIn(trimmedEmail, password);
        onSuccess?.('login');
        onClose();
      } else {
        await onEmailSignUp(name.trim(), trimmedEmail, password);
        setInfo(
          isBn
            ? 'অ্যাকাউন্ট তৈরি হয়েছে! ইমেইল যাচাইয়ের লিংক পাঠানো হয়েছে। লিংকে ক্লিক করে ভেরিফাই করুন।'
            : 'Account created! A verification link was sent to your email. Please verify your email.'
        );
        onSuccess?.('signup');
      }
    } catch (err) {
      setError(formatAuthError(err, lang));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0F2442]/45 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
    >
      <div className="w-full max-w-md bg-white rounded-3xl shadow-2xl border border-[#E6EDF5] overflow-hidden">
        {/* Header */}
        <div className="px-6 pt-5 pb-3 flex items-start justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <MyDayBrandMark size={42} className="shrink-0 mt-0.5" />
            <div className="min-w-0">
              <div className="text-[11px] font-bold tracking-wide text-[#718096]">
                <span className="text-[#123B70]">My</span>{' '}
                <span className="text-[#18A66A]">Day</span> · Plan • Track • Grow
              </div>
              <h2 id="auth-modal-title" className="text-xl font-bold text-[#123B70] leading-tight mt-0.5">
                {mode === 'login'
                  ? isBn
                    ? 'লগইন করুন'
                    : 'Sign In'
                  : mode === 'signup'
                    ? isBn
                      ? 'নতুন অ্যাকাউন্ট তৈরি করুন'
                      : 'Create Account'
                    : isBn
                      ? 'পাসওয়ার্ড রিসেট'
                      : 'Reset Password'}
              </h2>
              <p className="text-xs text-[#718096] mt-1">
                {isBn
                  ? 'লিডারবোর্ডে অংশ নিতে ও ক্লাউডে শুধু নাম ও XP রাখতে লগইন করুন।'
                  : 'Sign in to join the leaderboard and store only your name and XP.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={isBn ? 'বন্ধ করুন' : 'Close'}
            className="min-h-[36px] min-w-[36px] rounded-xl flex items-center justify-center text-[#718096] hover:bg-[#F5F8FC] hover:text-[#172B4D] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="px-6 pb-6 space-y-4">
          {/* Guest notice */}
          <div className="rounded-xl bg-[#F5F8FC] border border-[#E6EDF5] px-3.5 py-2.5 text-[11px] leading-relaxed text-[#4A5568]">
            {isBn
              ? 'লগইন ছাড়াও অ্যাপ সম্পূর্ণ ব্যবহার করা যায়। গেস্ট XP আপনার ডিভাইসেই থাকে এবং লগইন করলে ক্লাউডে যোগ হয় না।'
              : 'The app works fully without login. Guest XP stays on this device and is never added to your cloud account.'}
          </div>

          {/* Google Sign-In */}
          {mode !== 'forgot' && (
            <>
              <button
                type="button"
                disabled={submitting}
                onClick={handleGoogle}
                className="w-full min-h-[46px] px-4 rounded-xl border border-[#CBD5E1] bg-white hover:bg-[#F8FAFC] text-sm font-semibold text-[#172B4D] flex items-center justify-center gap-2.5 transition-colors cursor-pointer disabled:opacity-60"
              >
                <svg className="w-4.5 h-4.5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#4285F4"
                    d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                  />
                </svg>
                <span>{isBn ? 'Google দিয়ে চালিয়ে যান' : 'Continue with Google'}</span>
              </button>

              <div className="flex items-center gap-3 text-[11px] font-medium text-[#94A3B8]">
                <span className="flex-1 h-px bg-[#E6EDF5]" />
                <span>{isBn ? 'অথবা ইমেইল দিয়ে' : 'OR WITH EMAIL'}</span>
                <span className="flex-1 h-px bg-[#E6EDF5]" />
              </div>
            </>
          )}

          {/* Error / Info Alerts */}
          {error && (
            <div className="rounded-xl bg-[#FEF2F2] border border-[#FECACA] px-3.5 py-2.5 flex items-start gap-2 text-xs text-[#B91C1C]">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}
          {info && (
            <div className="rounded-xl bg-[#ECFDF5] border border-[#A7F3D0] px-3.5 py-2.5 flex items-start gap-2 text-xs text-[#047857]">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{info}</span>
            </div>
          )}

          {/* Email Form */}
          <form onSubmit={handleSubmit} className="space-y-3">
            {mode === 'signup' && (
              <div>
                <label className="block text-xs font-semibold text-[#172B4D] mb-1">
                  {isBn ? 'নাম (লিডারবোর্ডে দেখাবে)' : 'Display Name (shown on leaderboard)'}
                </label>
                <div className="relative">
                  <UserIcon className="w-4 h-4 text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    maxLength={60}
                    placeholder={isBn ? 'আপনার নাম' : 'Your name'}
                    className="w-full min-h-[44px] pl-9 pr-3 rounded-xl border border-[#CBD5E1] text-sm text-[#172B4D] focus:outline-none focus:ring-2 focus:ring-[#2468C9]/30 focus:border-[#2468C9]"
                  />
                </div>
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-[#172B4D] mb-1">
                {isBn ? 'ইমেইল' : 'Email'}
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full min-h-[44px] pl-9 pr-3 rounded-xl border border-[#CBD5E1] text-sm text-[#172B4D] focus:outline-none focus:ring-2 focus:ring-[#2468C9]/30 focus:border-[#2468C9]"
                />
              </div>
            </div>

            {mode !== 'forgot' && (
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-semibold text-[#172B4D]">
                    {isBn ? 'পাসওয়ার্ড' : 'Password'}
                  </label>
                  {mode === 'login' && (
                    <button
                      type="button"
                      onClick={() => switchMode('forgot')}
                      className="text-xs font-semibold text-[#2468C9] hover:underline cursor-pointer"
                    >
                      {isBn ? 'পাসওয়ার্ড ভুলে গেছেন?' : 'Forgot password?'}
                    </button>
                  )}
                </div>
                <div className="relative">
                  <Lock className="w-4 h-4 text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••"
                    className="w-full min-h-[44px] pl-9 pr-10 rounded-xl border border-[#CBD5E1] text-sm text-[#172B4D] focus:outline-none focus:ring-2 focus:ring-[#2468C9]/30 focus:border-[#2468C9]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#94A3B8] hover:text-[#4A5568] cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full min-h-[46px] rounded-xl bg-[#18A66A] hover:bg-[#148E5B] text-white text-sm font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
            >
              {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>
                {mode === 'login'
                  ? isBn
                    ? 'লগইন করুন'
                    : 'Sign In'
                  : mode === 'signup'
                    ? isBn
                      ? 'অ্যাকাউন্ট তৈরি করুন'
                      : 'Create Account'
                    : isBn
                      ? 'রিসেট লিংক পাঠান'
                      : 'Send Reset Link'}
              </span>
            </button>
          </form>

          {/* Footer links */}
          <div className="pt-1 text-center text-xs text-[#4A5568]">
            {mode === 'login' ? (
              <span>
                {isBn ? 'অ্যাকাউন্ট নেই? ' : "Don't have an account? "}
                <button
                  type="button"
                  onClick={() => switchMode('signup')}
                  className="font-bold text-[#123B70] hover:underline cursor-pointer"
                >
                  {isBn ? 'নতুন তৈরি করুন' : 'Create one'}
                </button>
              </span>
            ) : (
              <span>
                {mode === 'signup'
                  ? isBn
                    ? 'আগেই অ্যাকাউন্ট আছে? '
                    : 'Already have an account? '
                  : ''}
                <button
                  type="button"
                  onClick={() => switchMode('login')}
                  className="font-bold text-[#123B70] hover:underline cursor-pointer"
                >
                  {isBn ? 'লগইনে ফিরে যান' : 'Back to sign in'}
                </button>
              </span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
