import React, { useState } from 'react';
import {
  Activity,
  AlertCircle,
  Award,
  Bell,
  BookOpen,
  Check,
  ChevronRight,
  Droplets,
  Flame,
  Heart,
  Loader2,
  LogIn,
  LogOut,
  MailCheck,
  Pencil,
  Settings,
  ShieldCheck,
  Sprout,
  Target,
  Trash2,
  TrendingUp,
  Trophy,
  User as UserIcon,
  Wallet,
  X,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { UI_COPY, getCategoryLabel, getTodayISO, tx } from '../../data/translations';
import {
  AppState,
  BadgeItem,
  LEVEL_XP_STEP,
  LEVEL_XP_STEP_HUNDREDTHS,
  SubView,
  formatUnits,
  xpHundredthsToDisplay,
} from '../../types/app';
import {
  buildLastNDaysSeries,
  buildMonthlySeries,
  computeTodayCompletionPct,
} from '../../utils/stats';
import { CloudProfile, User } from '../../lib/firebase';
import { formatAuthError } from '../../hooks/useAuth';

interface ProfileScreenProps {
  state: AppState;
  onOpenSubView: (view: SubView) => void;
  user: User | null;
  cloudProfile: CloudProfile | null;
  isEmailVerified: boolean;
  isAdmin: boolean;
  needsPasswordForReauth: boolean;
  onOpenAuthModal: () => void;
  onEditDisplayName: (name: string) => Promise<string>;
  onLogout: () => Promise<void>;
  onDeleteAccount: (password?: string) => Promise<void>;
  onCheckVerification: () => Promise<boolean>;
  onResendVerification: () => Promise<void>;
  onNotify: (msg: string) => void;
}

const BADGE_ICONS: Record<BadgeItem['icon'], React.ComponentType<{ className?: string; strokeWidth?: number }>> = {
  flame: Flame,
  award: Award,
  sprout: Sprout,
  target: Target,
  heart: Heart,
  book: BookOpen,
};

const CATEGORY_COLORS = [
  { key: 'health', color: '#18A66A' },
  { key: 'work', color: '#2468C9' },
  { key: 'personal', color: '#123B70' },
  { key: 'learning', color: '#0D9488' },
] as const;

export function ProfileScreen({
  state,
  onOpenSubView,
  user,
  cloudProfile,
  isEmailVerified,
  isAdmin,
  needsPasswordForReauth,
  onOpenAuthModal,
  onEditDisplayName,
  onLogout,
  onDeleteAccount,
  onCheckVerification,
  onResendVerification,
  onNotify,
}: ProfileScreenProps) {
  const lang = state.settings.language;
  const isBn = lang === 'bn';
  const [reportRange, setReportRange] = useState<'week' | 'month'>('week');
  const [editingName, setEditingName] = useState(false);
  const [nameDraft, setNameDraft] = useState('');
  const [nameSaving, setNameSaving] = useState(false);
  const [verifyBusy, setVerifyBusy] = useState(false);
  const [verifyNotice, setVerifyNotice] = useState<string | null>(null);
  const [logoutBusy, setLogoutBusy] = useState(false);

  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deletePassword, setDeletePassword] = useState('');
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const todayISO = getTodayISO();

  const useCloudStats = Boolean(user && isEmailVerified && cloudProfile);
  const effectiveTotalXp = useCloudStats
    ? cloudProfile!.totalXpEarned
    : state.profile.totalXpEarned;
  const effectiveLevel = Math.floor(effectiveTotalXp / LEVEL_XP_STEP_HUNDREDTHS) + 1;
  const effectiveLevelXp = effectiveTotalXp % LEVEL_XP_STEP_HUNDREDTHS;

  const xpPercent = Math.min(
    100,
    Math.round((effectiveLevelXp / LEVEL_XP_STEP_HUNDREDTHS) * 100)
  );

  const todayHabitsPct = computeTodayCompletionPct(state.plannerItems, state.checkIns, todayISO);
  const todayLive = { xp: state.profile.todayXpEarned, habits: todayHabitsPct };

  const chartData =
    reportRange === 'week'
      ? buildLastNDaysSeries(state.dailyHistory, 7, todayISO, todayLive).map((item) => ({
          label: lang === 'bn' ? item.labelBn : item.labelEn,
          xp: xpHundredthsToDisplay(item.xp),
          habits: item.habits,
        }))
      : buildMonthlySeries(state.dailyHistory, lang, todayISO, todayLive);

  const activeChartPoints = chartData.filter((b) => b.habits > 0 || b.xp > 0);
  const avgCompletion =
    activeChartPoints.length > 0
      ? Math.round(chartData.reduce((acc, b) => acc + b.habits, 0) / chartData.length)
      : 0;
  const totalChartXp = formatUnits(
    Math.round(chartData.reduce((acc, b) => acc + b.xp, 0) * 100)
  );

  const categoryData = CATEGORY_COLORS.map(({ key, color }) => {
    const items = state.plannerItems.filter((item) => item.category === key);
    const done = items.filter((item) => item.completed).length;
    const rate = items.length > 0 ? Math.round((done / items.length) * 100) : 0;
    return {
      key,
      name: getCategoryLabel(key, lang),
      rate,
      done,
      total: items.length,
      color,
    };
  });
  const hasAnyCategoryItems = categoryData.some((c) => c.total > 0);

  const displayName = user
    ? cloudProfile?.displayName || user.displayName || tx(UI_COPY.profile.defaultUser, lang)
    : state.profile.name.trim() || tx(UI_COPY.profile.defaultUser, lang);

  const handleStartEditName = () => {
    setNameDraft(displayName);
    setEditingName(true);
  };

  const handleSaveName = async () => {
    const trimmed = nameDraft.trim();
    if (trimmed.length < 1) return;
    setNameSaving(true);
    try {
      await onEditDisplayName(trimmed);
      setEditingName(false);
      onNotify(isBn ? 'নাম আপডেট হয়েছে' : 'Display name updated');
    } catch (err) {
      onNotify(formatAuthError(err, lang));
    } finally {
      setNameSaving(false);
    }
  };

  const handleLogout = async () => {
    setLogoutBusy(true);
    try {
      await onLogout();
      onNotify(isBn ? 'লগআউট সম্পন্ন হয়েছে' : 'Signed out');
    } catch (err) {
      onNotify(formatAuthError(err, lang));
    } finally {
      setLogoutBusy(false);
    }
  };

  const handleDeleteConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    setDeleteError(null);
    if (deleteConfirmText.trim().toUpperCase() !== 'DELETE') {
      setDeleteError(
        isBn ? 'নিশ্চিত করতে বক্সে DELETE লিখুন।' : 'Type DELETE to confirm account deletion.'
      );
      return;
    }
    if (needsPasswordForReauth && !deletePassword) {
      setDeleteError(
        isBn ? 'পুনরায় যাচাই করতে আপনার পাসওয়ার্ড দিন।' : 'Enter your password to re-authenticate.'
      );
      return;
    }
    setDeleteBusy(true);
    try {
      await onDeleteAccount(needsPasswordForReauth ? deletePassword : undefined);
      setDeleteOpen(false);
      setDeletePassword('');
      setDeleteConfirmText('');
      onNotify(isBn ? 'অ্যাকাউন্ট স্থায়ীভাবে মুছে ফেলা হয়েছে' : 'Account permanently deleted');
    } catch (err) {
      setDeleteError(formatAuthError(err, lang));
    } finally {
      setDeleteBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* User Profile Card */}
      <section className="surface-card rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center gap-4">
          <div
            aria-hidden="true"
            className="w-16 h-16 rounded-2xl bg-[#EAF1FA] text-[#123B70] ring-1 ring-[#123B70]/10 flex items-center justify-center shrink-0"
          >
            <UserIcon className="w-8 h-8" strokeWidth={1.8} />
          </div>
          <div className="flex-1 min-w-0">
            {editingName && user ? (
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  value={nameDraft}
                  onChange={(e) => setNameDraft(e.target.value)}
                  maxLength={60}
                  autoFocus
                  className="min-h-[38px] px-3 rounded-xl border border-[#2468C9] text-sm font-semibold text-[#172B4D] focus:outline-none focus:ring-2 focus:ring-[#2468C9]/25"
                />
                <button
                  type="button"
                  disabled={nameSaving || !nameDraft.trim()}
                  onClick={() => void handleSaveName()}
                  className="min-h-[38px] px-3 rounded-xl bg-[#18A66A] text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-60"
                >
                  {nameSaving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                  <span>{isBn ? 'সেভ' : 'Save'}</span>
                </button>
                <button
                  type="button"
                  disabled={nameSaving}
                  onClick={() => setEditingName(false)}
                  className="min-h-[38px] px-2.5 rounded-xl bg-[#F5F8FC] text-[#4A5568] text-xs font-semibold inline-flex items-center cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-xl font-bold text-[#172B4D] truncate">
                  {displayName}
                </h2>
                {user && (
                  <button
                    type="button"
                    onClick={handleStartEditName}
                    aria-label={isBn ? 'নাম পরিবর্তন করুন' : 'Edit name'}
                    className="min-h-[30px] px-2.5 rounded-lg bg-[#F5F8FC] hover:bg-[#EAF1FA] text-[#123B70] text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Pencil className="w-3 h-3" />
                    <span>{isBn ? 'নাম এডিট' : 'Edit'}</span>
                  </button>
                )}
              </div>
            )}

            <p className="text-xs text-[#718096] mt-1 leading-relaxed">
              {user
                ? isBn
                  ? useCloudStats
                    ? 'ক্লাউড অ্যাকাউন্ট সংযুক্ত — শুধুমাত্র নাম ও XP ক্লাউডে সংরক্ষিত হয়।'
                    : 'লগইন করা আছে — ক্লাউড XP চালু করতে ইমেইল ভেরিফাই করুন।'
                  : useCloudStats
                    ? 'Signed in — only your display name and XP are stored in the cloud.'
                    : 'Signed in — verify your email to enable cloud XP and leaderboard ranking.'
                : isBn
                  ? 'গেস্ট মোড — আপনার সব ডেটা এই ডিভাইসে স্বয়ংক্রিয়ভাবে সংরক্ষিত হয়।'
                  : 'Guest mode — all data is saved automatically on this device.'}
            </p>

            {/* Level Progress — always x/100 XP */}
            <div className="mt-3 max-w-md">
              <div className="flex items-center justify-between text-xs font-semibold mb-1.5 tabular-nums">
                <span className="text-[#123B70]">
                  {tx(UI_COPY.home.level, lang)} {effectiveLevel}
                </span>
                <span className="text-[#718096]">
                  {formatUnits(effectiveLevelXp)}/{LEVEL_XP_STEP} XP
                </span>
              </div>
              <div className="h-2 rounded-full bg-[#EEF2F7] overflow-hidden">
                <div
                  className="h-full rounded-full bg-[#2468C9] transition-[width] duration-300"
                  style={{ width: `${xpPercent}%` }}
                />
              </div>
            </div>
          </div>

          {/* Account CTA / Actions */}
          <div className="flex sm:flex-col gap-2 shrink-0">
            {!user ? (
              <button
                type="button"
                onClick={onOpenAuthModal}
                className="min-h-[42px] px-4 rounded-xl bg-[#18A66A] hover:bg-[#148E5B] text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <LogIn className="w-4 h-4" />
                <span>{isBn ? 'লগইন / অ্যাকাউন্ট' : 'Sign In'}</span>
              </button>
            ) : (
              <>
                <button
                  type="button"
                  disabled={logoutBusy}
                  onClick={() => void handleLogout()}
                  className="min-h-[38px] px-3.5 rounded-xl bg-[#F5F8FC] hover:bg-[#EAF1FA] text-[#123B70] text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
                >
                  {logoutBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <LogOut className="w-3.5 h-3.5" />}
                  <span>{isBn ? 'লগআউট' : 'Logout'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setDeleteError(null);
                    setDeletePassword('');
                    setDeleteConfirmText('');
                    setDeleteOpen(true);
                  }}
                  className="min-h-[38px] px-3.5 rounded-xl bg-[#FEF2F2] hover:bg-[#FEE2E2] text-[#B91C1C] text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>{isBn ? 'অ্যাকাউন্ট মুছুন' : 'Delete Account'}</span>
                </button>
              </>
            )}
          </div>
        </div>

        {/* Email verification alert for signed-in unverified users */}
        {user && !isEmailVerified && (
          <div className="rounded-xl bg-[#FFFBEB] border border-[#FDE68A] p-3.5 space-y-2">
            <div className="flex items-start gap-2 text-xs text-[#92400E]">
              <MailCheck className="w-4 h-4 text-[#D97706] shrink-0 mt-0.5" />
              <div className="leading-relaxed">
                <span className="font-bold">
                  {isBn ? 'ইমেইল ভেরিফিকেশন বাকি: ' : 'Email verification required: '}
                </span>
                {isBn
                  ? 'ক্লাউডে XP ও লিডারবোর্ড চালু করতে আপনার ইমেইল ইনবক্সের লিংকে ক্লিক করুন।'
                  : 'Please click the verification link in your inbox to enable cloud XP and leaderboard updates.'}
              </div>
            </div>
            {verifyNotice && (
              <p className="text-xs font-semibold text-[#047857] pl-6">{verifyNotice}</p>
            )}
            <div className="flex flex-wrap gap-2 pl-6">
              <button
                type="button"
                disabled={verifyBusy}
                onClick={async () => {
                  setVerifyBusy(true);
                  try {
                    const ok = await onCheckVerification();
                    setVerifyNotice(
                      ok
                        ? isBn
                          ? 'ইমেইল সফলভাবে ভেরিফাই হয়েছে!'
                          : 'Email verified successfully!'
                        : isBn
                          ? 'এখনো ভেরিফাই হয়নি। ইনবক্স/স্প্যাম ফোল্ডার দেখুন।'
                          : 'Not verified yet. Check your inbox/spam folder.'
                    );
                  } catch (err) {
                    setVerifyNotice(formatAuthError(err, lang));
                  } finally {
                    setVerifyBusy(false);
                  }
                }}
                className="min-h-[34px] px-3 rounded-lg bg-[#D97706] text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
              >
                {isBn ? 'ভেরিফাই চেক করুন' : 'Check Verification'}
              </button>
              <button
                type="button"
                disabled={verifyBusy}
                onClick={async () => {
                  setVerifyBusy(true);
                  try {
                    await onResendVerification();
                    setVerifyNotice(
                      isBn ? 'নতুন ভেরিফিকেশন ইমেইল পাঠানো হয়েছে।' : 'Verification email resent.'
                    );
                  } catch (err) {
                    setVerifyNotice(formatAuthError(err, lang));
                  } finally {
                    setVerifyBusy(false);
                  }
                }}
                className="min-h-[34px] px-3 rounded-lg bg-white border border-[#FCD34D] text-[#92400E] text-xs font-semibold cursor-pointer disabled:opacity-60"
              >
                {isBn ? 'আবার পাঠান' : 'Resend Email'}
              </button>
            </div>
          </div>
        )}

        {/* Clean Summary Metrics */}
        <div className="pt-4 border-t border-[#EEF2F7] grid grid-cols-3 gap-3">
          <div>
            <div className="text-xs text-[#718096]">{tx(UI_COPY.home.level, lang)}</div>
            <div className="mt-0.5 text-lg font-bold text-[#123B70] tabular-nums">
              Lv.{effectiveLevel}
            </div>
          </div>
          <div>
            <div className="text-xs text-[#718096]">{tx(UI_COPY.home.totalXp, lang)}</div>
            <div className="mt-0.5 text-lg font-bold text-[#18A66A] tabular-nums">
              {formatUnits(effectiveTotalXp)} XP
            </div>
          </div>
          <div>
            <div className="text-xs text-[#718096]">{tx(UI_COPY.profile.bestStreak, lang)}</div>
            <div className="mt-0.5 text-lg font-bold text-[#172B4D] tabular-nums">
              {state.profile.bestStreak} {tx(UI_COPY.home.days, lang)}
            </div>
          </div>
        </div>
      </section>

      {/* Delete Account Re-Auth & Confirm Modal */}
      {deleteOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0F2442]/45 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleDeleteConfirm}
            className="w-full max-w-md bg-white rounded-3xl shadow-2xl border border-[#E6EDF5] p-6 space-y-4"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-lg font-bold text-[#B91C1C]">
                  {isBn ? 'অ্যাকাউন্ট স্থায়ীভাবে মুছে ফেলবেন?' : 'Permanently delete account?'}
                </h3>
                <p className="text-xs text-[#4A5568] mt-1 leading-relaxed">
                  {isBn
                    ? 'এটি আপনার Firebase অ্যাকাউন্ট এবং ক্লাউডের নাম, XP ও লিডারবোর্ড রেকর্ড স্থায়ীভাবে মুছে ফেলবে। এটি ফিরিয়ে আনা যাবে না।'
                    : 'This permanently deletes your Firebase account and all cloud leaderboard/XP records. This cannot be undone.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDeleteOpen(false)}
                className="p-1.5 rounded-xl text-[#718096] hover:bg-[#F5F8FC] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {needsPasswordForReauth ? (
              <div>
                <label className="block text-xs font-semibold text-[#172B4D] mb-1">
                  {isBn ? 'পুনরায় যাচাই করতে পাসওয়ার্ড দিন' : 'Enter your password to re-login'}
                </label>
                <input
                  type="password"
                  value={deletePassword}
                  onChange={(e) => setDeletePassword(e.target.value)}
                  placeholder="••••••"
                  className="w-full min-h-[42px] px-3 rounded-xl border border-[#CBD5E1] text-sm focus:outline-none focus:ring-2 focus:ring-[#DC2626]/25 focus:border-[#DC2626]"
                />
              </div>
            ) : (
              <div className="rounded-xl bg-[#F5F8FC] border border-[#E6EDF5] px-3.5 py-2.5 text-xs text-[#4A5568]">
                {isBn
                  ? 'মুছে ফেলার আগে নিরাপত্তার জন্য Google দিয়ে পুনরায় লগইন পপআপ খুলবে।'
                  : 'For security, a Google re-login popup will open before deletion completes.'}
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-[#172B4D] mb-1">
                {isBn ? 'নিশ্চিত করতে লিখুন: DELETE' : 'Type DELETE to confirm'}
              </label>
              <input
                type="text"
                value={deleteConfirmText}
                onChange={(e) => setDeleteConfirmText(e.target.value)}
                placeholder="DELETE"
                className="w-full min-h-[42px] px-3 rounded-xl border border-[#CBD5E1] text-sm focus:outline-none focus:ring-2 focus:ring-[#DC2626]/25 focus:border-[#DC2626]"
              />
            </div>

            {deleteError && (
              <div className="rounded-xl bg-[#FEF2F2] border border-[#FECACA] px-3 py-2 flex items-start gap-2 text-xs text-[#B91C1C]">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{deleteError}</span>
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                disabled={deleteBusy}
                onClick={() => setDeleteOpen(false)}
                className="min-h-[42px] px-4 rounded-xl bg-[#F5F8FC] text-[#4A5568] text-sm font-semibold cursor-pointer"
              >
                {isBn ? 'বাতিল' : 'Cancel'}
              </button>
              <button
                type="submit"
                disabled={deleteBusy}
                className="min-h-[42px] px-4 rounded-xl bg-[#DC2626] hover:bg-[#B91C1C] text-white text-sm font-bold inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
              >
                {deleteBusy && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>{isBn ? 'স্থায়ীভাবে মুছুন' : 'Delete Permanently'}</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Interactive Recharts Weekly/Monthly Progress Chart + Badges */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        <section className="lg:col-span-7 surface-card rounded-2xl p-5">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <div>
              <h3 className="text-base font-bold text-[#172B4D]">
                {tx(UI_COPY.profile.reports, lang)}
              </h3>
              <p className="text-xs text-[#718096] mt-0.5 tabular-nums">
                {tx(UI_COPY.profile.completionRate, lang)}: {avgCompletion}% · {totalChartXp} XP
              </p>
            </div>
            <div className="inline-flex p-1 bg-[#F5F8FC] rounded-xl">
              <button
                type="button"
                onClick={() => setReportRange('week')}
                className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  reportRange === 'week'
                    ? 'bg-white text-[#123B70] shadow-xs'
                    : 'text-[#718096]'
                }`}
              >
                {tx(UI_COPY.profile.weeklyReport, lang)}
              </button>
              <button
                type="button"
                onClick={() => setReportRange('month')}
                className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  reportRange === 'month'
                    ? 'bg-white text-[#123B70] shadow-xs'
                    : 'text-[#718096]'
                }`}
              >
                {tx(UI_COPY.profile.monthlyReport, lang)}
              </button>
            </div>
          </div>

          <div className="w-full h-56">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={chartData} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E6EDF5" vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ fill: '#718096', fontSize: 12 }}
                  axisLine={{ stroke: '#E6EDF5' }}
                  tickLine={false}
                />
                <YAxis
                  yAxisId="xp"
                  allowDecimals={false}
                  tick={{ fill: '#718096', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  yAxisId="habits"
                  orientation="right"
                  domain={[0, 100]}
                  hide
                />
                <Tooltip
                  contentStyle={{
                    borderRadius: '12px',
                    border: '1px solid #E6EDF5',
                    boxShadow: '0 8px 20px rgba(18, 59, 112, 0.08)',
                    fontSize: '12px',
                    color: '#172B4D',
                  }}
                  formatter={(value, name) => {
                    if (name === 'xp') return [`${value} XP`, tx(UI_COPY.profile.dailyXpSeries, lang)];
                    return [`${value}%`, tx(UI_COPY.profile.habitCompletionSeries, lang)];
                  }}
                />
                <Bar
                  yAxisId="xp"
                  dataKey="xp"
                  fill="#2468C9"
                  radius={[6, 6, 0, 0]}
                  maxBarSize={36}
                />
                <Line
                  yAxisId="habits"
                  type="monotone"
                  dataKey="habits"
                  stroke="#18A66A"
                  strokeWidth={2.5}
                  dot={{ r: 4, fill: '#18A66A', stroke: '#FFFFFF', strokeWidth: 2 }}
                  activeDot={{ r: 6, fill: '#123B70' }}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>

          {activeChartPoints.length === 0 && (
            <p className="mt-2 text-xs text-center text-[#718096]">
              {lang === 'bn'
                ? 'কাজ বা চেক-ইন সম্পন্ন করলে এখানে আপনার আসল অগ্রগতি দেখাবে।'
                : 'Complete tasks or check-ins to see your real progress here.'}
            </p>
          )}

          <div className="mt-3 flex items-center justify-center gap-5 text-xs text-[#718096]">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm bg-[#2468C9]" />
              {tx(UI_COPY.profile.dailyXpSeries, lang)}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-[#18A66A]" />
              {tx(UI_COPY.profile.habitCompletionSeries, lang)}
            </span>
          </div>
        </section>

        {/* Badges Showcase */}
        <section className="lg:col-span-5 surface-card rounded-2xl p-5">
          <h3 className="text-base font-bold text-[#172B4D] mb-3.5">
            {tx(UI_COPY.profile.badges, lang)}
          </h3>
          <div className="grid grid-cols-2 gap-2.5">
            {state.badges.map((badge) => {
              const Icon = BADGE_ICONS[badge.icon];
              return (
                <div
                  key={badge.id}
                  className={`p-3 rounded-xl border transition-colors ${
                    badge.unlocked
                      ? 'bg-[#FAFCFF] border-[#E6EDF5]'
                      : 'bg-[#F5F8FC]/60 border-dashed border-[#CBD5E1] opacity-60'
                  }`}
                >
                  <div
                    className={`w-8 h-8 rounded-lg flex items-center justify-center mb-2 ${
                      badge.unlocked
                        ? 'bg-[#123B70] text-white'
                        : 'bg-[#E2E8F0] text-[#718096]'
                    }`}
                  >
                    <Icon className="w-4 h-4" strokeWidth={2} />
                  </div>
                  <div className="text-xs font-bold text-[#172B4D] truncate">
                    {badge.title[lang]}
                  </div>
                  <div className="text-[11px] text-[#718096] leading-snug mt-0.5 line-clamp-2">
                    {badge.description[lang]}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </div>

      {/* Category Breakdown Card (Recharts): health, work, personal, learning */}
      <section className="surface-card rounded-2xl p-5">
        <div className="mb-4">
          <h3 className="text-base font-bold text-[#172B4D]">
            {lang === 'bn'
              ? 'ক্যাটাগরি অনুযায়ী অভ্যাস সম্পন্নের হার'
              : 'Habit Completion by Category'}
          </h3>
          <p className="text-xs text-[#718096] mt-0.5">
            {lang === 'bn'
              ? 'স্বাস্থ্য, কাজ, ব্যক্তিগত ও শিক্ষা বিভাগের তুলনামূলক অগ্রগতি'
              : 'Completion rates across health, work, personal, and learning'}
          </p>
        </div>

        {!hasAnyCategoryItems ? (
          <div className="py-8 text-center text-sm text-[#718096]">
            {lang === 'bn'
              ? 'প্ল্যানারে কাজ যোগ করলে ক্যাটাগরি অনুযায়ী অগ্রগতি এখানে দেখা যাবে।'
              : 'Add planner items to see completion rates by category.'}
          </div>
        ) : (
          <div className="w-full h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={categoryData}
                layout="vertical"
                margin={{ top: 4, right: 20, left: 10, bottom: 4 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#E6EDF5" horizontal={false} />
                <XAxis
                  type="number"
                  domain={[0, 100]}
                  tick={{ fill: '#718096', fontSize: 11 }}
                  axisLine={{ stroke: '#E6EDF5' }}
                  tickLine={false}
                  tickFormatter={(v) => `${v}%`}
                />
                <YAxis
                  type="category"
                  dataKey="name"
                  width={78}
                  tick={{ fill: '#172B4D', fontSize: 12, fontWeight: 600 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  cursor={{ fill: '#F5F8FC' }}
                  contentStyle={{
                    borderRadius: '12px',
                    border: '1px solid #E6EDF5',
                    boxShadow: '0 8px 20px rgba(18, 59, 112, 0.08)',
                    fontSize: '12px',
                    color: '#172B4D',
                  }}
                  formatter={(value) => [
                    `${value}%`,
                    tx(UI_COPY.profile.completionRate, lang),
                  ]}
                />
                <Bar dataKey="rate" radius={[0, 8, 8, 0]} barSize={24}>
                  {categoryData.map((entry) => (
                    <Cell key={entry.key} fill={entry.color} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </section>

      {/* Modules Management Rows & Activity Timeline */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        <section className="lg:col-span-6 surface-card rounded-2xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[#EEF2F7]">
            <h3 className="text-base font-bold text-[#172B4D]">
              {tx(UI_COPY.profile.toolsTitle, lang)}
            </h3>
          </div>
          <div className="divide-y divide-[#EEF2F7]">
            {[
              ...(isAdmin
                ? [{ view: 'admin' as SubView, icon: ShieldCheck, title: UI_COPY.modules.admin }]
                : []),
              { view: 'leaderboard' as SubView, icon: Trophy, title: UI_COPY.modules.leaderboard },
              { view: 'water' as SubView, icon: Droplets, title: UI_COPY.modules.water },
              { view: 'expenses' as SubView, icon: Wallet, title: UI_COPY.modules.expenses },
              { view: 'exercise' as SubView, icon: Activity, title: UI_COPY.modules.exercise },
              { view: 'growth' as SubView, icon: TrendingUp, title: UI_COPY.modules.growth },
              { view: 'notifications' as SubView, icon: Bell, title: UI_COPY.modules.notifications },
              { view: 'settings' as SubView, icon: Settings, title: UI_COPY.modules.settings },
            ].map(({ view, icon: Icon, title }) => (
              <button
                key={view}
                type="button"
                onClick={() => onOpenSubView(view)}
                className="w-full min-h-[56px] px-5 flex items-center justify-between hover:bg-[#FAFCFF] transition-colors cursor-pointer"
              >
                <span className="flex items-center gap-3 text-sm font-semibold text-[#172B4D]">
                  <Icon className="w-[18px] h-[18px] text-[#123B70]" strokeWidth={1.9} />
                  <span>{tx(title, lang)}</span>
                </span>
                <ChevronRight className="w-4 h-4 text-[#94A3B8]" strokeWidth={2} />
              </button>
            ))}
          </div>
        </section>

        <section className="lg:col-span-6 surface-card rounded-2xl p-5">
          <h3 className="text-base font-bold text-[#172B4D] mb-3.5">
            {tx(UI_COPY.profile.timeline, lang)}
          </h3>
          {state.activities.length === 0 ? (
            <p className="text-sm text-[#718096] py-8 text-center">
              {lang === 'bn'
                ? 'এখনো কোনো কার্যক্রম রেকর্ড হয়নি। আজকের প্রথম কাজ শুরু করুন!'
                : 'No activity recorded yet. Start your first routine today!'}
            </p>
          ) : (
            <div className="divide-y divide-[#EEF2F7]">
              {state.activities.slice(0, 6).map((act) => (
                <div key={act.id} className="py-3 first:pt-0 last:pb-0 flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-[#172B4D] truncate">
                      {act.title}
                    </div>
                    <div className="text-xs text-[#718096] mt-0.5 tabular-nums">
                      {act.detail}
                    </div>
                  </div>
                  <span className="text-xs text-[#94A3B8] whitespace-nowrap shrink-0">
                    {act.timestamp}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
