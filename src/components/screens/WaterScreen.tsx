import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  BellOff,
  CalendarPlus,
  Check,
  Clock,
  Droplets,
  Flame,
  Info,
  Plus,
  Sparkles,
  Trash2,
  Undo2,
  X,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { getTodayISO } from '../../data/translations';
import {
  AppState,
  PLANNER_DAILY_CAP,
  PLANNER_XP_REWARD,
  WATER_GOAL_ACTION_KEY,
  WaterReminder,
  WaterState,
  formatUnits,
} from '../../types/app';
import { buildWaterScheduleIcs, downloadIcsFile } from '../../utils/icsExport';
import {
  buildLast7DaysWaterSeries,
  computeWaterGoalStreak,
  generateWaterSchedule,
  getMissedWaterReminders,
  getTodayWaterMl,
} from '../../utils/water';
import { ProgressRing } from '../ui/ProgressRing';

interface WaterScreenProps {
  state: AppState;
  water: WaterState;
  onAddWater: (amountMl: number) => void;
  onUndoLast: () => void;
  onDeleteLog: (id: string) => void;
  onUpdateSettings: (
    patch: Partial<
      Pick<
        WaterState,
        'goalMl' | 'glassSizeMl' | 'wakeTime' | 'sleepTime' | 'intervalMinutes' | 'notificationsEnabled'
      >
    >
  ) => void;
  onSetReminders: (reminders: WaterReminder[]) => void;
  onAddReminder: (time: string) => void;
  onRemoveReminder: (id: string) => void;
  onToggleReminder: (id: string) => void;
  onDismissMissed: (keys: string[]) => void;
  onNotify: (msg: string) => void;
}

export function WaterScreen({
  state,
  water,
  onAddWater,
  onUndoLast,
  onDeleteLog,
  onUpdateSettings,
  onSetReminders,
  onAddReminder,
  onRemoveReminder,
  onToggleReminder,
  onDismissMissed,
  onNotify,
}: WaterScreenProps) {
  const lang = state.settings.language;
  const isBn = lang === 'bn';
  const todayISO = getTodayISO();

  const [customAmount, setCustomAmount] = useState('');
  const [newReminderTime, setNewReminderTime] = useState('10:00');
  const [goalDraft, setGoalDraft] = useState(String(water.goalMl));
  const [glassDraft, setGlassDraft] = useState(String(water.glassSizeMl));
  const [editingTargets, setEditingTargets] = useState(false);

  const todayTotalMl = getTodayWaterMl(water);
  const progressPct = Math.min(100, Math.round((todayTotalMl / Math.max(1, water.goalMl)) * 100));
  const remainingMl = Math.max(0, water.goalMl - todayTotalMl);
  const glassesLogged = Math.round((todayTotalMl / Math.max(1, water.glassSizeMl)) * 10) / 10;
  const goalGlasses = Math.ceil(water.goalMl / Math.max(1, water.glassSizeMl));
  const streak = useMemo(() => computeWaterGoalStreak(water, todayISO), [water, todayISO]);
  const chartData = useMemo(
    () =>
      buildLast7DaysWaterSeries(water, todayISO).map((d) => ({
        label: isBn ? d.labelBn : d.labelEn,
        ml: d.ml,
        metGoal: d.metGoal,
        dateISO: d.dateISO,
      })),
    [water, todayISO, isBn]
  );
  const hasAnyChartData = chartData.some((d) => d.ml > 0);
  const missedReminders = useMemo(() => getMissedWaterReminders(water, todayISO), [water, todayISO]);

  const tracker = state.dailyRewards;
  const alreadyAwardedXpToday =
    tracker.date === todayISO &&
    (water.awardedDates.includes(todayISO) ||
      tracker.plannerItemIds.includes(WATER_GOAL_ACTION_KEY));
  const plannerSlotsUsed = tracker.date === todayISO ? tracker.plannerItemIds.length : 0;

  const notificationSupported = typeof window !== 'undefined' && 'Notification' in window;
  const notificationPermission = notificationSupported ? Notification.permission : 'unsupported';

  const handleSaveTargets = (e: React.FormEvent) => {
    e.preventDefault();
    const g = Math.max(250, Math.min(10000, Math.round(Number(goalDraft) || water.goalMl)));
    const s = Math.max(50, Math.min(2000, Math.round(Number(glassDraft) || water.glassSizeMl)));
    onUpdateSettings({ goalMl: g, glassSizeMl: s });
    setGoalDraft(String(g));
    setGlassDraft(String(s));
    setEditingTargets(false);
    onNotify(isBn ? 'পানির লক্ষ্য আপডেট হয়েছে' : 'Hydration targets updated');
  };

  const handleAddCustom = (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Math.round(Number(customAmount));
    if (!Number.isFinite(amt) || amt <= 0 || amt > 5000) {
      onNotify(
        isBn
          ? 'অনুগ্রহ করে ১ থেকে ৫০০০ মিলি এর মধ্যে একটি মান লিখুন।'
          : 'Enter a valid amount between 1 and 5000 ml.'
      );
      return;
    }
    onAddWater(amt);
    setCustomAmount('');
  };

  const handleGenerateSchedule = () => {
    const generated = generateWaterSchedule(water.wakeTime, water.sleepTime, water.intervalMinutes);
    onSetReminders(generated);
    onNotify(
      isBn
        ? `${generated.length}টি রিমাইন্ডার সময় তৈরি হয়েছে`
        : `Generated ${generated.length} reminder times`
    );
  };

  const handleAddSingleReminder = (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^\d{2}:\d{2}$/.test(newReminderTime)) return;
    if (water.reminders.some((r) => r.time === newReminderTime)) {
      onNotify(isBn ? 'এই সময়টি আগেই যোগ করা আছে' : 'That time is already in your schedule');
      return;
    }
    onAddReminder(newReminderTime);
    onNotify(
      isBn ? `${newReminderTime} রিমাইন্ডার যোগ হয়েছে` : `Added reminder for ${newReminderTime}`
    );
  };

  const handleToggleNotifications = async () => {
    if (!notificationSupported) {
      onNotify(
        isBn
          ? 'এই ব্রাউজারে নোটিফিকেশন সমর্থিত নয়।'
          : 'Browser notifications are not supported on this device.'
      );
      return;
    }
    if (water.notificationsEnabled) {
      onUpdateSettings({ notificationsEnabled: false });
      onNotify(isBn ? 'ব্রাউজার রিমাইন্ডার বন্ধ করা হয়েছে' : 'Browser reminders turned off');
      return;
    }
    if (Notification.permission === 'granted') {
      onUpdateSettings({ notificationsEnabled: true });
      onNotify(isBn ? 'ব্রাউজার রিমাইন্ডার চালু হয়েছে' : 'Browser reminders turned on');
      return;
    }
    if (Notification.permission === 'denied') {
      onNotify(
        isBn
          ? 'ব্রাউজার সেটিংস থেকে নোটিফিকেশন অনুমতি দিন।'
          : 'Please allow notifications in your browser settings.'
      );
      return;
    }
    const permission = await Notification.requestPermission();
    if (permission === 'granted') {
      onUpdateSettings({ notificationsEnabled: true });
      onNotify(isBn ? 'ব্রাউজার রিমাইন্ডার চালু হয়েছে' : 'Browser reminders turned on');
    } else {
      onUpdateSettings({ notificationsEnabled: false });
      onNotify(
        isBn
          ? 'নোটিফিকেশন অনুমতি দেওয়া হয়নি — অ্যাপের ভেতরের অ্যালার্ট চালু থাকবে।'
          : 'Notification permission denied — in-app alerts remain active.'
      );
    }
  };

  const handleExportIcs = () => {
    const enabledCount = water.reminders.filter((r) => r.enabled).length;
    if (enabledCount === 0) {
      onNotify(
        isBn
          ? 'এক্সপোর্ট করতে আগে অন্তত একটি সক্রিয় রিমাইন্ডার যোগ করুন।'
          : 'Add or enable at least one reminder time before exporting.'
      );
      return;
    }
    const ics = buildWaterScheduleIcs(
      water.reminders,
      water.goalMl,
      water.glassSizeMl,
      todayISO,
      lang
    );
    downloadIcsFile(ics, 'my-day-water-reminders.ics');
    onNotify(
      isBn
        ? 'পানি পানের সময়সূচি (.ics) ডাউনলোড হয়েছে'
        : 'Water schedule (.ics) downloaded'
    );
  };

  const enabledRemindersCount = water.reminders.filter((r) => r.enabled).length;

  return (
    <div className="space-y-5">
      {/* Missed reminders in-app alert banner */}
      {missedReminders.length > 0 && (
        <section
          role="alert"
          className="rounded-2xl bg-[#EFF6FF] border border-[#BFDBFE] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#2468C9] text-white flex items-center justify-center shrink-0">
              <AlertTriangle className="w-4.5 h-4.5" strokeWidth={2.2} />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-[#123B70]">
                {isBn
                  ? `${missedReminders.length}টি পানি পানের সময় মিস হয়েছে`
                  : `${missedReminders.length} missed water reminder${missedReminders.length > 1 ? 's' : ''}`}
              </h3>
              <p className="text-xs text-[#334E73] mt-0.5 tabular-nums">
                {missedReminders.map((r) => r.time).join(', ')}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                onAddWater(water.glassSizeMl);
                onDismissMissed(missedReminders.map((r) => `${todayISO}_${r.time}`));
              }}
              className="min-h-[38px] px-3.5 rounded-xl bg-[#2468C9] hover:bg-[#1D55A8] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" strokeWidth={2.5} />
              <span>{isBn ? '+১ গ্লাস' : '+1 glass'}</span>
            </button>
            <button
              type="button"
              onClick={() => onDismissMissed(missedReminders.map((r) => `${todayISO}_${r.time}`))}
              aria-label={isBn ? 'বন্ধ করুন' : 'Dismiss'}
              className="min-h-[38px] min-w-[38px] rounded-xl bg-white border border-[#BFDBFE] text-[#123B70] flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </section>
      )}

      {/* Main Progress Ring + Quick Actions */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        <section className="lg:col-span-6 surface-card rounded-3xl p-5 sm:p-6 flex flex-col justify-between gap-5">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-10 h-10 rounded-2xl bg-[#E0F2FE] text-[#0284C7] flex items-center justify-center shrink-0">
                <Droplets className="w-5 h-5" strokeWidth={2.2} />
              </div>
              <div className="min-w-0">
                <h2 className="text-base sm:text-lg font-bold text-[#172B4D] truncate">
                  {isBn ? 'আজকের পানি গ্রহণ' : "Today's Hydration"}
                </h2>
                <p className="text-xs text-[#718096]">
                  {isBn ? 'প্রতিদিন মধ্যরাতে রিসেট হয় · শুধু এই ডিভাইসে সংরক্ষিত' : 'Resets at local midnight · Saved on this device only'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                setGoalDraft(String(water.goalMl));
                setGlassDraft(String(water.glassSizeMl));
                setEditingTargets((v) => !v);
              }}
              className="min-h-[36px] px-3 rounded-xl bg-[#F5F8FC] hover:bg-[#EAF1FA] text-[#123B70] text-xs font-semibold shrink-0 cursor-pointer"
            >
              {editingTargets ? (isBn ? 'বন্ধ' : 'Close') : isBn ? 'লক্ষ্য এডিট' : 'Edit Goal'}
            </button>
          </div>

          <div className="flex flex-col sm:flex-row items-center gap-5 sm:gap-7">
            <ProgressRing
              value={progressPct}
              size={144}
              strokeWidth={12}
              color={todayTotalMl >= water.goalMl ? '#18A66A' : '#2468C9'}
              trackColor="#E6F0FA"
            >
              <div className="text-center">
                <div className="text-2xl font-extrabold text-[#123B70] tabular-nums">
                  {progressPct}%
                </div>
                <div className="text-[11px] font-semibold text-[#718096] tabular-nums">
                  {todayTotalMl} / {water.goalMl} ml
                </div>
              </div>
            </ProgressRing>

            <div className="flex-1 w-full space-y-2.5 text-center sm:text-left">
              <div className="grid grid-cols-2 gap-2.5">
                <div className="rounded-2xl bg-[#F5F8FC] p-3">
                  <div className="text-[11px] text-[#718096]">{isBn ? 'গ্লাস' : 'Glasses'}</div>
                  <div className="text-base font-bold text-[#172B4D] tabular-nums mt-0.5">
                    {glassesLogged} / {goalGlasses}
                  </div>
                </div>
                <div className="rounded-2xl bg-[#F5F8FC] p-3">
                  <div className="text-[11px] text-[#718096]">{isBn ? 'বাকি' : 'Remaining'}</div>
                  <div className="text-base font-bold text-[#2468C9] tabular-nums mt-0.5">
                    {remainingMl} ml
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2 pt-1">
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#FFF7ED] text-[#C2410C] text-xs font-bold tabular-nums">
                  <Flame className="w-3.5 h-3.5 fill-[#F97316] text-[#EA580C]" />
                  {isBn ? `স্ট্রিক: ${streak} দিন` : `Streak: ${streak} day${streak === 1 ? '' : 's'}`}
                </span>
                <span
                  className={`inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-bold tabular-nums ${
                    alreadyAwardedXpToday
                      ? 'bg-[#E5F7EE] text-[#0F764B]'
                      : 'bg-[#EEF2FF] text-[#123B70]'
                  }`}
                >
                  {alreadyAwardedXpToday ? (
                    <Check className="w-3.5 h-3.5" strokeWidth={2.5} />
                  ) : (
                    <Sparkles className="w-3.5 h-3.5" strokeWidth={2.2} />
                  )}
                  {alreadyAwardedXpToday
                    ? isBn
                      ? `+${formatUnits(PLANNER_XP_REWARD)} XP অর্জিত`
                      : `+${formatUnits(PLANNER_XP_REWARD)} XP earned`
                    : isBn
                      ? `লক্ষ্যে +${formatUnits(PLANNER_XP_REWARD)} XP (${plannerSlotsUsed}/${PLANNER_DAILY_CAP})`
                      : `+${formatUnits(PLANNER_XP_REWARD)} XP on goal (${plannerSlotsUsed}/${PLANNER_DAILY_CAP})`}
                </span>
              </div>
            </div>
          </div>

          {editingTargets && (
            <form
              onSubmit={handleSaveTargets}
              className="pt-4 border-t border-[#EEF2F7] grid grid-cols-1 sm:grid-cols-3 gap-3 items-end"
            >
              <div>
                <label className="block text-xs font-semibold text-[#172B4D] mb-1">
                  {isBn ? 'দৈনিক লক্ষ্য (ml)' : 'Daily goal (ml)'}
                </label>
                <input
                  type="number"
                  min={250}
                  max={10000}
                  step={50}
                  value={goalDraft}
                  onChange={(e) => setGoalDraft(e.target.value)}
                  className="w-full min-h-[42px] px-3 rounded-xl bg-[#F5F8FC] border border-[#E6EDF5] text-sm tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#172B4D] mb-1">
                  {isBn ? '১ গ্লাসের মাপ (ml)' : 'Glass size (ml)'}
                </label>
                <input
                  type="number"
                  min={50}
                  max={2000}
                  step={10}
                  value={glassDraft}
                  onChange={(e) => setGlassDraft(e.target.value)}
                  className="w-full min-h-[42px] px-3 rounded-xl bg-[#F5F8FC] border border-[#E6EDF5] text-sm tabular-nums"
                />
              </div>
              <button
                type="submit"
                className="min-h-[42px] px-4 rounded-xl bg-[#123B70] text-white text-sm font-semibold cursor-pointer"
              >
                {isBn ? 'আপডেট করুন' : 'Save Targets'}
              </button>
            </form>
          )}

          {/* One-tap +1 glass, custom amount, undo */}
          <div className="pt-4 border-t border-[#EEF2F7] space-y-3">
            <div className="flex flex-wrap gap-2.5">
              <button
                type="button"
                onClick={() => onAddWater(water.glassSizeMl)}
                className="flex-1 min-w-[160px] min-h-[48px] px-5 rounded-2xl bg-[#2468C9] hover:bg-[#1D55A8] text-white text-sm font-bold shadow-sm inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <Droplets className="w-4.5 h-4.5" strokeWidth={2.3} />
                <span>
                  {isBn
                    ? `+১ গ্লাস (${water.glassSizeMl} মিলি)`
                    : `+1 glass (${water.glassSizeMl} ml)`}
                </span>
              </button>
              <button
                type="button"
                disabled={water.logs.length === 0}
                onClick={onUndoLast}
                className="min-h-[48px] px-4 rounded-2xl bg-[#F5F8FC] hover:bg-[#EAF1FA] text-[#123B70] text-sm font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
              >
                <Undo2 className="w-4 h-4" strokeWidth={2.2} />
                <span>{isBn ? 'আগেরটি বাতিল' : 'Undo'}</span>
              </button>
            </div>

            <form onSubmit={handleAddCustom} className="flex gap-2">
              <input
                type="number"
                min={1}
                max={5000}
                placeholder={isBn ? 'কাস্টম পরিমাণ (মিলি)' : 'Custom amount (ml)'}
                value={customAmount}
                onChange={(e) => setCustomAmount(e.target.value)}
                className="flex-1 min-h-[44px] px-3.5 rounded-xl bg-[#F5F8FC] border border-[#E6EDF5] text-sm tabular-nums"
              />
              <button
                type="submit"
                className="min-h-[44px] px-4 rounded-xl bg-[#18A66A] hover:bg-[#148E5B] text-white text-sm font-bold inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
              >
                <Plus className="w-4 h-4" strokeWidth={2.4} />
                <span>{isBn ? 'যোগ' : 'Add'}</span>
              </button>
            </form>
          </div>
        </section>

        {/* 7-Day Hydration Chart */}
        <section className="lg:col-span-6 surface-card rounded-3xl p-5 sm:p-6 flex flex-col">
          <div className="flex items-start justify-between gap-2 mb-4">
            <div>
              <h3 className="text-base font-bold text-[#172B4D]">
                {isBn ? 'গত ৭ দিনের পানি গ্রহণ' : '7-Day Hydration Chart'}
              </h3>
              <p className="text-xs text-[#718096] mt-0.5 tabular-nums">
                {isBn
                  ? `দৈনিক লক্ষ্য: ${water.goalMl} মিলি`
                  : `Daily goal: ${water.goalMl} ml`}
              </p>
            </div>
            <span className="text-xs font-semibold text-[#18A66A] tabular-nums">
              {chartData.filter((d) => d.metGoal).length}/7 {isBn ? 'দিন পূর্ণ' : 'goals met'}
            </span>
          </div>

          <div className="flex-1 min-h-[220px] w-full">
            <ResponsiveContainer width="100%" height="100%" minWidth={0}>
              <BarChart data={chartData} margin={{ top: 10, right: 8, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E6EDF5" vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ fill: '#718096', fontSize: 12 }}
                  axisLine={{ stroke: '#E6EDF5' }}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fill: '#718096', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v) => `${v}`}
                />
                <ReferenceLine
                  y={water.goalMl}
                  stroke="#18A66A"
                  strokeDasharray="4 4"
                  strokeWidth={1.5}
                />
                <Tooltip
                  cursor={{ fill: '#F5F8FC' }}
                  contentStyle={{
                    borderRadius: '12px',
                    border: '1px solid #E6EDF5',
                    fontSize: '12px',
                    color: '#172B4D',
                  }}
                  formatter={(value) => [`${value} ml`, isBn ? 'পানি গ্রহণ' : 'Water']}
                />
                <Bar dataKey="ml" radius={[8, 8, 0, 0]} maxBarSize={38}>
                  {chartData.map((entry) => (
                    <Cell
                      key={entry.dateISO}
                      fill={entry.metGoal ? '#18A66A' : '#2468C9'}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>

          {!hasAnyChartData && (
            <p className="mt-2 text-xs text-center text-[#718096]">
              {isBn
                ? 'পানি পান যোগ করলে গত ৭ দিনের আসল চার্ট এখানে দেখা যাবে।'
                : 'Log your first glass of water to start building your 7-day chart.'}
            </p>
          )}
        </section>
      </div>

      {/* Today's Timeline + Reminder Schedule */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Today's Timeline */}
        <section className="lg:col-span-5 surface-card rounded-3xl overflow-hidden">
          <div className="px-5 py-4 border-b border-[#EEF2F7] flex items-center justify-between gap-2">
            <h3 className="text-base font-bold text-[#172B4D] flex items-center gap-2">
              <Clock className="w-4.5 h-4.5 text-[#2468C9]" strokeWidth={2.1} />
              <span>{isBn ? 'আজকের টাইমলাইন' : "Today's Timeline"}</span>
            </h3>
            <span className="text-xs font-semibold text-[#718096] tabular-nums">
              {water.logs.length} {isBn ? 'বার' : water.logs.length === 1 ? 'entry' : 'entries'}
            </span>
          </div>

          {water.logs.length === 0 ? (
            <div className="py-10 px-6 text-center text-sm text-[#718096]">
              {isBn
                ? 'আজ এখনো কোনো পানি লগ করা হয়নি। শুরু করতে "+১ গ্লাস" চাপুন।'
                : 'No water logged yet today. Tap "+1 glass" to get started.'}
            </div>
          ) : (
            <div className="divide-y divide-[#EEF2F7] max-h-[380px] overflow-y-auto">
              {water.logs
                .slice()
                .reverse()
                .map((log) => (
                  <div
                    key={log.id}
                    className="px-5 py-3 flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-8 h-8 rounded-xl bg-[#E0F2FE] text-[#0284C7] flex items-center justify-center shrink-0">
                        <Droplets className="w-4 h-4" strokeWidth={2.2} />
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm font-bold text-[#172B4D] tabular-nums">
                          {log.amountMl} ml
                        </div>
                        <div className="text-xs text-[#718096] tabular-nums">{log.time}</div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onDeleteLog(log.id)}
                      aria-label={isBn ? 'মুছুন' : 'Delete'}
                      className="min-h-[38px] min-w-[38px] rounded-xl flex items-center justify-center text-[#94A3B8] hover:text-[#DC2626] hover:bg-[#FEF2F2] cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
            </div>
          )}
        </section>

        {/* Reminder Schedule Generator & Export */}
        <section className="lg:col-span-7 surface-card rounded-3xl p-5 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h3 className="text-base font-bold text-[#172B4D] flex items-center gap-2">
                <Bell className="w-4.5 h-4.5 text-[#18A66A]" strokeWidth={2.1} />
                <span>{isBn ? 'পানি পানের রিমাইন্ডার শিডিউল' : 'Reminder Schedule'}</span>
              </h3>
              <p className="text-xs text-[#718096] mt-0.5">
                {isBn
                  ? 'অ্যাপ খোলা থাকলে ব্রাউজার নোটিফিকেশন পাবেন। অ্যাপ বন্ধ থাকলেও রিমাইন্ডার পেতে .ics এক্সপোর্ট করুন।'
                  : 'Browser notifications work while the app is open. Export as .ics so your phone calendar reminds you when the app is closed.'}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => void handleToggleNotifications()}
                className={`min-h-[38px] px-3 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer border transition-colors ${
                  water.notificationsEnabled && notificationPermission === 'granted'
                    ? 'bg-[#E5F7EE] border-[#18A66A]/30 text-[#0F764B]'
                    : 'bg-[#F5F8FC] border-[#E6EDF5] text-[#123B70]'
                }`}
              >
                {water.notificationsEnabled && notificationPermission === 'granted' ? (
                  <Bell className="w-3.5 h-3.5" />
                ) : (
                  <BellOff className="w-3.5 h-3.5" />
                )}
                <span>
                  {water.notificationsEnabled && notificationPermission === 'granted'
                    ? isBn
                      ? 'নোটিফিকেশন চালু'
                      : 'Alerts On'
                    : isBn
                      ? 'নোটিফিকেশন চালু করুন'
                      : 'Enable Alerts'}
                </span>
              </button>
              <button
                type="button"
                onClick={handleExportIcs}
                disabled={enabledRemindersCount === 0}
                className="min-h-[38px] px-3 rounded-xl bg-[#123B70] hover:bg-[#0D2E59] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
              >
                <CalendarPlus className="w-3.5 h-3.5" />
                <span>{isBn ? '.ics এক্সপোর্ট' : 'Export .ics'}</span>
              </button>
            </div>
          </div>

          {/* Wake / Sleep / Interval generator */}
          <div className="rounded-2xl bg-[#F5F8FC] border border-[#E6EDF5] p-3.5 grid grid-cols-2 sm:grid-cols-4 gap-3 items-end">
            <div>
              <label className="block text-[11px] font-semibold text-[#172B4D] mb-1">
                {isBn ? 'ঘুম থেকে ওঠা' : 'Wake time'}
              </label>
              <input
                type="time"
                value={water.wakeTime}
                onChange={(e) => onUpdateSettings({ wakeTime: e.target.value })}
                className="w-full min-h-[40px] px-2.5 rounded-xl bg-white border border-[#E6EDF5] text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-[#172B4D] mb-1">
                {isBn ? 'ঘুমানোর সময়' : 'Sleep time'}
              </label>
              <input
                type="time"
                value={water.sleepTime}
                onChange={(e) => onUpdateSettings({ sleepTime: e.target.value })}
                className="w-full min-h-[40px] px-2.5 rounded-xl bg-white border border-[#E6EDF5] text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-[#172B4D] mb-1">
                {isBn ? 'ব্যবধান (মিনিট)' : 'Interval (min)'}
              </label>
              <select
                value={water.intervalMinutes}
                onChange={(e) => onUpdateSettings({ intervalMinutes: Number(e.target.value) })}
                className="w-full min-h-[40px] px-2.5 rounded-xl bg-white border border-[#E6EDF5] text-sm tabular-nums"
              >
                {[60, 90, 120, 150, 180, 240].map((m) => (
                  <option key={m} value={m}>
                    {m} {isBn ? 'মিনিট' : 'min'}
                  </option>
                ))}
              </select>
            </div>
            <button
              type="button"
              onClick={handleGenerateSchedule}
              className="min-h-[40px] px-3 rounded-xl bg-[#18A66A] hover:bg-[#148E5B] text-white text-xs font-bold cursor-pointer"
            >
              {isBn ? 'শিডিউল তৈরি করুন' : 'Generate Schedule'}
            </button>
          </div>

          {/* Add single custom reminder time */}
          <form onSubmit={handleAddSingleReminder} className="flex gap-2">
            <input
              type="time"
              value={newReminderTime}
              onChange={(e) => setNewReminderTime(e.target.value)}
              className="flex-1 min-h-[40px] px-3 rounded-xl bg-[#F5F8FC] border border-[#E6EDF5] text-sm tabular-nums"
            />
            <button
              type="submit"
              className="min-h-[40px] px-4 rounded-xl bg-white border border-[#CBD5E1] hover:bg-[#F5F8FC] text-[#123B70] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>{isBn ? 'সময় যোগ করুন' : 'Add Time'}</span>
            </button>
          </form>

          {/* Editable Reminder List */}
          {water.reminders.length === 0 ? (
            <div className="py-8 text-center text-sm text-[#718096] border border-dashed border-[#CBD5E1] rounded-2xl">
              {isBn
                ? 'কোনো রিমাইন্ডার নেই। "শিডিউল তৈরি করুন" চাপুন অথবা নিজের মতো সময় যোগ করুন।'
                : 'No reminders yet. Tap "Generate Schedule" or add custom times above.'}
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-[260px] overflow-y-auto pr-0.5">
              {water.reminders.map((rem) => (
                <div
                  key={rem.id}
                  className={`px-3.5 py-2.5 rounded-2xl border flex items-center justify-between gap-2 transition-colors ${
                    rem.enabled
                      ? 'bg-white border-[#E6EDF5]'
                      : 'bg-[#F8FAFC] border-[#EEF2F7] opacity-65'
                  }`}
                >
                  <span className="text-sm font-bold text-[#172B4D] tabular-nums inline-flex items-center gap-2">
                    <Clock className="w-4 h-4 text-[#2468C9]" strokeWidth={2} />
                    {rem.time}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      role="switch"
                      aria-checked={rem.enabled}
                      onClick={() => onToggleReminder(rem.id)}
                      className={`w-10 h-6 rounded-full relative transition-colors cursor-pointer ${
                        rem.enabled ? 'bg-[#18A66A]' : 'bg-[#CBD5E1]'
                      }`}
                    >
                      <span
                        className={`block w-4.5 h-4.5 rounded-full bg-white shadow-xs transition-transform absolute top-[3px] ${
                          rem.enabled ? 'translate-x-[19px]' : 'translate-x-[3px]'
                        }`}
                      />
                    </button>
                    <button
                      type="button"
                      onClick={() => onRemoveReminder(rem.id)}
                      aria-label={isBn ? 'মুছুন' : 'Remove'}
                      className="min-h-[32px] min-w-[32px] rounded-lg flex items-center justify-center text-[#94A3B8] hover:text-[#DC2626] hover:bg-[#FEF2F2] cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Required Health Disclaimer */}
      <section className="rounded-2xl bg-[#FFFBEB] border border-[#FDE68A] p-4 flex items-start gap-3">
        <Info className="w-5 h-5 text-[#D97706] shrink-0 mt-0.5" strokeWidth={2.1} />
        <p className="text-xs sm:text-sm text-[#78350F] leading-relaxed">
          {isBn
            ? 'পানির চাহিদা ব্যক্তিভেদে ভিন্ন হতে পারে; কিডনি বা হৃদরোগ থাকলে চিকিৎসকের পরামর্শ অনুসরণ করুন।'
            : "Water needs differ; follow your doctor's advice if you have kidney or heart problems."}
        </p>
      </section>
    </div>
  );
}
