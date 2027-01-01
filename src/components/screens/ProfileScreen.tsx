import React, { useRef, useState } from 'react';
import {
  Activity,
  Award,
  Bell,
  BookOpen,
  ChevronRight,
  Cloud,
  CloudUpload,
  Coins,
  Download,
  Flame,
  Heart,
  LogOut,
  RefreshCw,
  Settings,
  Sprout,
  Target,
  TrendingUp,
  Wallet,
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
import { User as FirebaseUser } from 'firebase/auth';
import { UI_COPY, getCategoryLabel, tx } from '../../data/translations';
import {
  ASSETS,
  AppState,
  BadgeItem,
  LEVEL_XP_STEP,
  LEVEL_XP_STEP_HUNDREDTHS,
  SubView,
  formatUnits,
  xpHundredthsToDisplay,
} from '../../types/app';
import { SafeImage } from '../ui/SafeImage';

interface ProfileScreenProps {
  state: AppState;
  authUser: FirebaseUser | null;
  authLoading: boolean;
  cloudSyncing: boolean;
  authError: string | null;
  onGoogleSignIn: () => void;
  onEmailSignIn: (email: string, password: string, mode: 'signin' | 'signup') => void;
  onSignOut: () => void;
  onPushCloud: () => void;
  onPullCloud: () => void;
  onOpenSubView: (view: SubView) => void;
  onSyncNow: () => void;
  onExportBackup: () => void;
  onImportBackup: (json: string) => void;
}

const BADGE_ICONS: Record<BadgeItem['icon'], React.ComponentType<{ className?: string; strokeWidth?: number }>> = {
  flame: Flame,
  award: Award,
  sprout: Sprout,
  target: Target,
  heart: Heart,
  book: BookOpen,
};

const MONTHLY_STATS = [
  { labelBn: 'সপ্তাহ ১', labelEn: 'W1', xp: 490, habits: 72 },
  { labelBn: 'সপ্তাহ ২', labelEn: 'W2', xp: 610, habits: 84 },
  { labelBn: 'সপ্তাহ ৩', labelEn: 'W3', xp: 560, habits: 79 },
  { labelBn: 'সপ্তাহ ৪', labelEn: 'W4', xp: 680, habits: 91 },
];

export function ProfileScreen({
  state,
  authUser,
  authLoading,
  cloudSyncing,
  authError,
  onGoogleSignIn,
  onEmailSignIn,
  onSignOut,
  onPushCloud,
  onPullCloud,
  onOpenSubView,
  onSyncNow,
  onExportBackup,
  onImportBackup,
}: ProfileScreenProps) {
  const lang = state.settings.language;
  const [reportRange, setReportRange] = useState<'week' | 'month'>('week');
  const [emailMode, setEmailMode] = useState<'signin' | 'signup'>('signin');
  const [showEmailForm, setShowEmailForm] = useState(false);
  const [emailInput, setEmailInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  const xpPercent = Math.min(
    100,
    Math.round((state.profile.xp / LEVEL_XP_STEP_HUNDREDTHS) * 100)
  );

  const chartData =
    reportRange === 'week'
      ? state.weeklyStats.map((item) => ({
          label: lang === 'bn' ? item.labelBn : item.labelEn,
          xp: xpHundredthsToDisplay(item.xp),
          habits: item.habits,
        }))
      : MONTHLY_STATS.map((item) => ({
          label: lang === 'bn' ? item.labelBn : item.labelEn,
          xp: Number((item.xp / 40).toFixed(2)),
          habits: item.habits,
        }));

  const avgCompletion = Math.round(
    chartData.reduce((acc, b) => acc + b.habits, 0) / Math.max(1, chartData.length)
  );
  const totalChartXp = formatUnits(
    Math.round(chartData.reduce((acc, b) => acc + b.xp, 0) * 100)
  );

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onImportBackup(reader.result);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const formattedSync = new Date(state.settings.lastSyncedAt).toLocaleString(
    lang === 'bn' ? 'bn-BD' : 'en-US',
    {
      hour: '2-digit',
      minute: '2-digit',
      day: 'numeric',
      month: 'short',
    }
  );

  const handleEmailSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!emailInput.trim() || passwordInput.length < 6) return;
    onEmailSignIn(emailInput, passwordInput, emailMode);
  };

  return (
    <div className="space-y-5">
      {/* User Profile Card */}
      <section className="surface-card rounded-2xl p-5 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-center gap-4">
          <SafeImage
            src={authUser?.photoURL || ASSETS.avatar}
            alt={authUser?.displayName || state.profile.name}
            className="w-20 h-20 rounded-2xl object-cover ring-1 ring-[#123B70]/10 shrink-0"
          />
          <div className="flex-1 min-w-0">
            <h2 className="text-xl font-bold text-[#172B4D] truncate">
              {authUser?.displayName || state.profile.name}
            </h2>
            <p className="text-xs text-[#718096] mt-0.5 truncate">
              {authUser ? authUser.email : `${state.profile.handle} · ${state.profile.email}`}
            </p>
            <p className="text-sm text-[#4A5568] mt-1.5 leading-relaxed">
              {state.profile.bio[lang]}
            </p>

            {/* Level Progress — always x/100 XP */}
            <div className="mt-3 max-w-md">
              <div className="flex items-center justify-between text-xs font-semibold mb-1.5 tabular-nums">
                <span className="text-[#123B70]">
                  {tx(UI_COPY.home.level, lang)} {state.profile.level}
                </span>
                <span className="text-[#718096]">
                  {formatUnits(state.profile.xp)}/{LEVEL_XP_STEP} XP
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
        </div>

        {/* Clean Summary Metrics */}
        <div className="mt-5 pt-4 border-t border-[#EEF2F7] grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div>
            <div className="text-xs text-[#718096]">{tx(UI_COPY.home.coins, lang)}</div>
            <div className="mt-0.5 text-lg font-bold text-[#172B4D] tabular-nums inline-flex items-center gap-1.5">
              <Coins className="w-4 h-4 text-[#D97706]" strokeWidth={2} />
              {formatUnits(state.profile.coins)}
            </div>
          </div>
          <div>
            <div className="text-xs text-[#718096]">{tx(UI_COPY.home.points, lang)}</div>
            <div className="mt-0.5 text-lg font-bold text-[#123B70] tabular-nums">
              {formatUnits(state.profile.points)}
            </div>
          </div>
          <div>
            <div className="text-xs text-[#718096]">{tx(UI_COPY.home.totalXp, lang)}</div>
            <div className="mt-0.5 text-lg font-bold text-[#18A66A] tabular-nums">
              {formatUnits(state.profile.totalXpEarned)} XP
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

        <div className="w-full h-56">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={[
                { key: 'health', color: '#18A66A' },
                { key: 'work', color: '#2468C9' },
                { key: 'personal', color: '#123B70' },
                { key: 'learning', color: '#0D9488' },
              ].map(({ key, color }) => {
                const items = state.plannerItems.filter((item) => item.category === key);
                const done = items.filter((item) => item.completed).length;
                const fallbackRate =
                  key === 'health' ? 78 : key === 'work' ? 68 : key === 'personal' ? 54 : 62;
                const rate = items.length > 0 ? Math.round((done / items.length) * 100) : fallbackRate;
                return {
                  name: getCategoryLabel(key, lang),
                  rate,
                  done,
                  total: items.length,
                  color,
                };
              })}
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
                {[
                  { key: 'health', color: '#18A66A' },
                  { key: 'work', color: '#2468C9' },
                  { key: 'personal', color: '#123B70' },
                  { key: 'learning', color: '#0D9488' },
                ].map((entry) => (
                  <Cell key={entry.key} fill={entry.color} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </section>

      {/* Optional Cloud Sync Account (Google or Email/Password) */}
      <section className="surface-card rounded-2xl p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
          <div className="min-w-0">
            <h3 className="text-base font-bold text-[#172B4D] flex items-center gap-2">
              <Cloud className="w-4 h-4 text-[#2468C9]" strokeWidth={2} />
              <span>{tx(UI_COPY.profile.cloudSyncTitle, lang)}</span>
            </h3>
            <p className="text-xs text-[#718096] mt-1 leading-relaxed">
              {tx(UI_COPY.profile.cloudSyncDesc, lang)}
            </p>
          </div>
          {authUser && (
            <button
              type="button"
              onClick={onSignOut}
              className="min-h-[40px] px-3.5 rounded-xl bg-[#F5F8FC] hover:bg-[#FEE2E2]/60 text-[#4A5568] hover:text-[#B91C1C] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer shrink-0"
            >
              <LogOut className="w-4 h-4" strokeWidth={2} />
              <span>{tx(UI_COPY.profile.signOut, lang)}</span>
            </button>
          )}
        </div>

        {authError && (
          <div className="p-3 rounded-xl bg-[#FEE2E2]/70 text-[#991B1B] text-xs font-medium">
            {authError}
          </div>
        )}

        {authUser ? (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={cloudSyncing}
              onClick={onPushCloud}
              className="min-h-[44px] px-4 rounded-xl bg-[#123B70] text-white text-sm font-semibold inline-flex items-center gap-1.5 disabled:opacity-60 cursor-pointer"
            >
              <RefreshCw className={`w-4 h-4 ${cloudSyncing ? 'animate-spin' : ''}`} strokeWidth={2} />
              <span>{tx(UI_COPY.profile.syncCloudNow, lang)}</span>
            </button>
            <button
              type="button"
              disabled={cloudSyncing}
              onClick={onPullCloud}
              className="min-h-[44px] px-4 rounded-xl bg-[#F5F8FC] hover:bg-[#EAF1FA] text-[#123B70] text-sm font-semibold disabled:opacity-60 cursor-pointer"
            >
              {tx(UI_COPY.profile.pullCloudNow, lang)}
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={authLoading}
                onClick={onGoogleSignIn}
                className="min-h-[44px] px-4 rounded-xl bg-[#123B70] hover:bg-[#1C54A2] text-white text-sm font-semibold disabled:opacity-60 cursor-pointer"
              >
                {tx(UI_COPY.profile.signInGoogle, lang)}
              </button>
              <button
                type="button"
                onClick={() => setShowEmailForm((v) => !v)}
                className="min-h-[44px] px-4 rounded-xl bg-[#F5F8FC] hover:bg-[#EAF1FA] text-[#123B70] text-sm font-semibold cursor-pointer"
              >
                {tx(UI_COPY.profile.signInEmail, lang)}
              </button>
            </div>

            {showEmailForm && (
              <form
                onSubmit={handleEmailSubmit}
                className="pt-3 border-t border-[#EEF2F7] space-y-3 max-w-md"
              >
                <div className="inline-flex p-1 bg-[#F5F8FC] rounded-xl">
                  <button
                    type="button"
                    onClick={() => setEmailMode('signin')}
                    className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold cursor-pointer ${
                      emailMode === 'signin' ? 'bg-white text-[#123B70] shadow-xs' : 'text-[#718096]'
                    }`}
                  >
                    {tx(UI_COPY.profile.signInEmail, lang)}
                  </button>
                  <button
                    type="button"
                    onClick={() => setEmailMode('signup')}
                    className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold cursor-pointer ${
                      emailMode === 'signup' ? 'bg-white text-[#123B70] shadow-xs' : 'text-[#718096]'
                    }`}
                  >
                    {tx(UI_COPY.profile.createAccount, lang)}
                  </button>
                </div>

                <input
                  type="email"
                  required
                  value={emailInput}
                  onChange={(e) => setEmailInput(e.target.value)}
                  placeholder="name@example.com"
                  className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#F5F8FC] border border-[#E6EDF5] text-sm"
                />
                <input
                  type="password"
                  required
                  minLength={6}
                  value={passwordInput}
                  onChange={(e) => setPasswordInput(e.target.value)}
                  placeholder={lang === 'bn' ? 'পাসওয়ার্ড (কমপক্ষে ৬ অক্ষর)' : 'Password (min 6 characters)'}
                  className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#F5F8FC] border border-[#E6EDF5] text-sm"
                />
                <button
                  type="submit"
                  disabled={authLoading}
                  className="min-h-[44px] px-5 rounded-xl bg-[#2468C9] text-white text-sm font-semibold disabled:opacity-60 cursor-pointer"
                >
                  {emailMode === 'signin'
                    ? tx(UI_COPY.profile.signInEmail, lang)
                    : tx(UI_COPY.profile.createAccount, lang)}
                </button>
              </form>
            )}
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
              { view: 'expenses' as SubView, icon: Wallet, title: UI_COPY.modules.expenses },
              { view: 'exercise' as SubView, icon: Activity, title: UI_COPY.modules.exercise },
              { view: 'garden' as SubView, icon: Sprout, title: UI_COPY.modules.garden },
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
        </section>
      </div>

      {/* Local Backup & Sync Section */}
      <section className="surface-card rounded-2xl p-5">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h3 className="text-base font-bold text-[#172B4D]">
              {tx(UI_COPY.profile.backupTitle, lang)}
            </h3>
            <p className="text-xs text-[#718096] mt-1 tabular-nums">
              {tx(UI_COPY.profile.lastSynced, lang)}: {formattedSync}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onSyncNow}
              className="min-h-[44px] px-4 rounded-xl bg-[#123B70] text-white text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <RefreshCw className="w-4 h-4" strokeWidth={2} />
              <span>{tx(UI_COPY.profile.syncNow, lang)}</span>
            </button>
            <button
              type="button"
              onClick={onExportBackup}
              className="min-h-[44px] px-4 rounded-xl bg-[#F5F8FC] hover:bg-[#EAF1FA] text-[#123B70] text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Download className="w-4 h-4" strokeWidth={2} />
              <span>{tx(UI_COPY.profile.exportBackup, lang)}</span>
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="min-h-[44px] px-4 rounded-xl bg-[#F5F8FC] hover:bg-[#EAF1FA] text-[#123B70] text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <CloudUpload className="w-4 h-4" strokeWidth={2} />
              <span>{tx(UI_COPY.profile.importBackup, lang)}</span>
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json"
              onChange={handleFileChange}
              className="hidden"
            />
          </div>
        </div>
      </section>
    </div>
  );
}
