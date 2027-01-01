import React, { useEffect, useState } from 'react';
import {
  Activity,
  Bell,
  CalendarCheck,
  Check,
  ChevronRight,
  CloudSun,
  Droplets,
  Flame,
  Footprints,
  Languages,
  LayoutGrid,
  Leaf,
  Lock,
  MoonStar,
  Plus,
  RefreshCw,
  Settings,
  Sprout,
  Star,
  Sun,
  Sunrise,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  SLOT_LABELS,
  UI_COPY,
  formatSlotOpenTime,
  getCheckInWindowStatus,
  getTodayISO,
  tx,
} from '../../data/translations';
import {
  AppState,
  COMPANION_PETS,
  CheckInSlotId,
  HERO_SCENES,
  LEVEL_XP_STEP,
  MainTab,
  SubView,
  formatUnits,
  xpHundredthsToDisplay,
} from '../../types/app';
import { BottomSheet } from '../ui/BottomSheet';
import { ProgressRing } from '../ui/ProgressRing';
import { SafeImage } from '../ui/SafeImage';
import { buildLastNDaysSeries, computeTodayCompletionPct } from '../../utils/stats';
import { getTodayWaterMl } from '../../utils/water';

interface HomeScreenProps {
  state: AppState;
  unreadCount: number;
  displayTotalXpEarned?: number;
  heroSceneIndex: number;
  onCycleHeroScene: () => void;
  onToggleLanguage: () => void;
  onToggleCheckIn: (slotId: CheckInSlotId) => void;
  onTogglePlannerItem: (id: string) => void;
  onAddWater: (amountMl: number) => void;
  onNavigateTab: (tab: MainTab) => void;
  onOpenSubView: (view: SubView) => void;
}

const SLOT_VISUALS: Record<
  CheckInSlotId,
  {
    icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
    iconColor: string;
    bgColor: string;
  }
> = {
  morning: { icon: Sunrise, iconColor: 'text-[#F59E0B]', bgColor: 'bg-[#FEF3C7]/70' },
  noon: { icon: Sun, iconColor: 'text-[#F59E0B]', bgColor: 'bg-[#FEF3C7]/85' },
  afternoon: { icon: CloudSun, iconColor: 'text-[#38BDF8]', bgColor: 'bg-[#E0F2FE]/80' },
  night: { icon: MoonStar, iconColor: 'text-[#4F46E5]', bgColor: 'bg-[#EEF2FF]' },
};

function getLevelTierTitle(level: number, lang: 'bn' | 'en'): string {
  if (level >= 15) return lang === 'bn' ? 'মাস্টার' : 'Master';
  if (level >= 10) return lang === 'bn' ? 'এক্সপার্ট' : 'Expert';
  if (level >= 5) return lang === 'bn' ? 'অগ্রসর' : 'Achiever';
  return lang === 'bn' ? 'শুরুয়াতি' : 'Beginner';
}

export function HomeScreen({
  state,
  unreadCount,
  displayTotalXpEarned,
  heroSceneIndex,
  onCycleHeroScene,
  onToggleLanguage,
  onToggleCheckIn,
  onTogglePlannerItem,
  onAddWater,
  onNavigateTab,
  onOpenSubView,
}: HomeScreenProps) {
  const lang = state.settings.language;
  const shownTotalXp =
    typeof displayTotalXpEarned === 'number'
      ? displayTotalXpEarned
      : state.profile.totalXpEarned;
  const shownLevel = Math.floor(shownTotalXp / (LEVEL_XP_STEP * 100)) + 1;
  const shownLevelXp = shownTotalXp % (LEVEL_XP_STEP * 100);
  const todayISO = getTodayISO();
  const todayItems = state.plannerItems.filter((item) => item.date === todayISO);
  const completedToday = todayItems.filter((item) => item.completed).length;
  const totalToday = todayItems.length;
  const pendingToday = todayItems.filter((item) => !item.completed);
  const checkInCompleted = state.checkIns.filter((c) => c.completed).length;

  const totalUnits = totalToday + state.checkIns.length;
  const doneUnits = completedToday + checkInCompleted;
  const progressPercent = Math.round((doneUnits / Math.max(1, totalUnits)) * 100);

  // Live clock tick so check-in windows unlock automatically
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 60000);
    return () => window.clearInterval(id);
  }, []);

  // Companion pet selector state (auto-rotate or user-pinned favorite pet)
  const PET_PREF_KEY = 'myday_companion_pet_pref_v1';
  const [petAutoRotate, setPetAutoRotate] = useState<boolean>(() => {
    try {
      const raw = localStorage.getItem(PET_PREF_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as { auto?: boolean };
        if (typeof parsed.auto === 'boolean') return parsed.auto;
      }
    } catch {
      // Ignore storage errors
    }
    return true;
  });
  const [petIndex, setPetIndex] = useState<number>(() => {
    try {
      const raw = localStorage.getItem(PET_PREF_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as { auto?: boolean; petId?: string };
        const foundIdx = COMPANION_PETS.findIndex((p) => p.id === parsed.petId);
        if (parsed.auto === false && foundIdx >= 0) return foundIdx;
      }
      const saved = Number(localStorage.getItem('myday_last_pet_idx'));
      const next = Number.isFinite(saved)
        ? (saved + 1) % COMPANION_PETS.length
        : Math.floor(Math.random() * COMPANION_PETS.length);
      localStorage.setItem('myday_last_pet_idx', String(next));
      return next;
    } catch {
      return Math.floor(Math.random() * COMPANION_PETS.length);
    }
  });
  const [petVisible, setPetVisible] = useState(true);
  const [petPickerOpen, setPetPickerOpen] = useState(false);

  const savePetPref = (auto: boolean, petId: string) => {
    try {
      localStorage.setItem(PET_PREF_KEY, JSON.stringify({ auto, petId }));
    } catch {
      // Ignore storage errors
    }
  };

  const selectPet = (index: number) => {
    const safeIdx = ((index % COMPANION_PETS.length) + COMPANION_PETS.length) % COMPANION_PETS.length;
    setPetAutoRotate(false);
    savePetPref(false, COMPANION_PETS[safeIdx].id);
    setPetVisible(false);
    window.setTimeout(() => {
      setPetIndex(safeIdx);
      setPetVisible(true);
    }, 150);
  };

  const toggleAutoRotate = () => {
    const nextAuto = !petAutoRotate;
    setPetAutoRotate(nextAuto);
    savePetPref(nextAuto, COMPANION_PETS[petIndex].id);
  };

  const cyclePet = () => {
    setPetVisible(false);
    window.setTimeout(() => {
      setPetIndex((prev) => {
        const next = (prev + 1) % COMPANION_PETS.length;
        try {
          localStorage.setItem('myday_last_pet_idx', String(next));
          if (!petAutoRotate) {
            savePetPref(false, COMPANION_PETS[next].id);
          }
        } catch {
          // Ignore storage errors
        }
        return next;
      });
      setPetVisible(true);
    }, 180);
  };

  useEffect(() => {
    if (!petAutoRotate) return;
    const timer = window.setInterval(() => {
      setPetVisible(false);
      window.setTimeout(() => {
        setPetIndex((prev) => {
          const next = (prev + 1) % COMPANION_PETS.length;
          try {
            localStorage.setItem('myday_last_pet_idx', String(next));
          } catch {
            // Ignore storage errors
          }
          return next;
        });
        setPetVisible(true);
      }, 220);
    }, 8000);
    return () => window.clearInterval(timer);
  }, [petAutoRotate]);

  const currentPet = COMPANION_PETS[petIndex] ?? COMPANION_PETS[0];

  const hour = now.getHours();
  const greeting =
    hour < 11
      ? UI_COPY.home.greetingMorning
      : hour < 14
        ? UI_COPY.home.greetingNoon
        : hour < 18
          ? UI_COPY.home.greetingAfternoon
          : UI_COPY.home.greetingNight;

  const shortDate = now.toLocaleDateString(lang === 'bn' ? 'bn-BD' : 'en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });

  const todaySpent = state.expenses
    .filter((e) => e.type === 'expense' && e.date === todayISO)
    .reduce((acc, e) => acc + e.amount, 0);
  const todayMinutes = state.workouts
    .filter((w) => w.date === todayISO)
    .reduce((acc, w) => acc + w.durationMinutes, 0);

  const waterTodayMl = state.water ? getTodayWaterMl(state.water) : 0;
  const waterGoalMl = state.water?.goalMl ?? 2000;
  const waterGlassMl = state.water?.glassSizeMl ?? 250;
  const waterPct = Math.min(100, Math.round((waterTodayMl / Math.max(1, waterGoalMl)) * 100));

  const nextTask = pendingToday[0] ?? null;

  const todayHabitsPct = computeTodayCompletionPct(state.plannerItems, state.checkIns, todayISO);
  const consistencyData = buildLastNDaysSeries(state.dailyHistory, 7, todayISO, {
    xp: state.profile.todayXpEarned,
    habits: todayHabitsPct,
  }).map((point) => ({
    dayKey: point.dateISO,
    label: lang === 'bn' ? point.labelBn : point.labelEn,
    habits: point.habits,
    xp: xpHundredthsToDisplay(point.xp),
    isToday: point.dateISO === todayISO,
  }));
  const hasConsistencyData = consistencyData.some((d) => d.habits > 0 || d.xp > 0);
  const consistencyAvg = hasConsistencyData
    ? Math.round(
        consistencyData.reduce((sum, d) => sum + d.habits, 0) / Math.max(1, consistencyData.length)
      )
    : 0;
  const strongDays = consistencyData.filter((d) => d.habits >= 80).length;
  const bestDay = hasConsistencyData
    ? consistencyData.reduce(
        (best, d) => (d.habits > best.habits ? d : best),
        consistencyData[0]
      )
    : { label: '—', habits: 0 };

  return (
    <div className="space-y-4 sm:space-y-5 -mx-4 sm:mx-0 -mt-4 sm:mt-0">
      {/* 1. Auto-Rotating Illustrated Garden Cottage Hero Banner */}
      <section className="relative overflow-hidden sm:rounded-3xl shadow-sm min-h-[218px] sm:min-h-[250px] flex flex-col justify-between bg-[#5EBDF6]">
        {HERO_SCENES.map((scene, idx) => {
          const safeIdx = ((heroSceneIndex % HERO_SCENES.length) + HERO_SCENES.length) % HERO_SCENES.length;
          return (
            <SafeImage
              key={scene.id}
              src={scene.src}
              alt={scene.label[lang]}
              className={`absolute inset-0 w-full h-full object-cover object-center transition-opacity duration-1000 ease-in-out select-none pointer-events-none ${
                scene.cropBorder ? 'scale-[1.08]' : 'scale-[1.02]'
              } ${idx === safeIdx ? 'opacity-100' : 'opacity-0'}`}
            />
          );
        })}
        {/* Gentle contrast scrim only behind top bar text & bottom overlap area */}
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-b from-[#0E3A5F]/45 via-transparent to-[#0D2E1D]/25 pointer-events-none"
        />

        {/* Scene dots tap-to-cycle pill */}
        <button
          type="button"
          onClick={onCycleHeroScene}
          title={lang === 'bn' ? 'দৃশ্য বদলাতে ট্যাপ করুন' : 'Tap to change scene'}
          aria-label={lang === 'bn' ? 'দৃশ্য বদলান' : 'Change scene'}
          className="absolute top-[58px] right-4 sm:right-6 z-10 inline-flex items-center gap-1 px-2 py-1 rounded-full bg-black/25 hover:bg-black/35 backdrop-blur-xs transition-colors cursor-pointer"
        >
          {HERO_SCENES.map((scene, idx) => {
            const safeIdx = ((heroSceneIndex % HERO_SCENES.length) + HERO_SCENES.length) % HERO_SCENES.length;
            return (
              <span
                key={scene.id}
                className={`block h-1.5 rounded-full transition-all duration-300 ${
                  idx === safeIdx ? 'w-3.5 bg-white' : 'w-1.5 bg-white/55'
                }`}
              />
            );
          })}
        </button>

        {/* Top Row: Brand Title + Bell / Settings / Lang */}
        <div className="relative z-10 px-4 sm:px-6 pt-4 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-[28px] sm:text-3xl font-extrabold tracking-tight text-white drop-shadow-[0_2px_6px_rgba(0,0,0,0.28)] leading-tight">
              {tx(UI_COPY.appName, lang)}
            </h2>
            <p className="text-[12px] sm:text-[13px] font-semibold text-white/95 drop-shadow-[0_1px_4px_rgba(0,0,0,0.38)] mt-0.5 tracking-wide">
              Plan • Track • Grow
            </p>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={onToggleLanguage}
              aria-label="Switch language"
              className="min-h-[40px] px-2.5 rounded-full bg-white/85 backdrop-blur-sm text-[#123B70] text-xs font-bold shadow-sm hover:bg-white transition-colors flex items-center gap-1 cursor-pointer"
            >
              <Languages className="w-3.5 h-3.5" strokeWidth={2.2} />
              <span>{lang === 'bn' ? 'EN' : 'বাং'}</span>
            </button>
            <button
              type="button"
              onClick={() => onOpenSubView('notifications')}
              aria-label={tx(UI_COPY.modules.notifications, lang)}
              className="relative min-h-[40px] min-w-[40px] rounded-full bg-white/85 backdrop-blur-sm text-[#172B4D] shadow-sm hover:bg-white transition-colors flex items-center justify-center cursor-pointer"
            >
              <Bell className="w-[18px] h-[18px]" strokeWidth={2} />
              {unreadCount > 0 && (
                <span className="absolute top-2 right-2 w-2.5 h-2.5 rounded-full bg-[#EF4444] ring-2 ring-white" />
              )}
            </button>
            <button
              type="button"
              onClick={() => onOpenSubView('settings')}
              aria-label={tx(UI_COPY.modules.settings, lang)}
              className="min-h-[40px] min-w-[40px] rounded-full bg-white/85 backdrop-blur-sm text-[#172B4D] shadow-sm hover:bg-white transition-colors flex items-center justify-center cursor-pointer"
            >
              <Settings className="w-[18px] h-[18px]" strokeWidth={2} />
            </button>
          </div>
        </div>

        {/* Bottom Dual Floating Cards (Level Card + Greeting Cat Card) */}
        <div className="relative z-10 px-3 sm:px-6 pb-3.5 pt-10 grid grid-cols-12 gap-2.5 sm:gap-4 items-stretch">
          {/* Left: Level & x/100 XP */}
          <button
            type="button"
            onClick={() => onNavigateTab('profile')}
            className="col-span-5 sm:col-span-5 bg-white/95 backdrop-blur-md rounded-[22px] p-2.5 sm:p-3.5 shadow-[0_6px_20px_rgba(18,59,112,0.12)] border border-white flex items-center gap-2.5 text-left hover:bg-white transition-colors cursor-pointer min-w-0"
          >
            <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-full bg-[#E5F7EE] border-[3px] border-[#18A66A] flex items-center justify-center shrink-0">
              <Sprout className="w-5 h-5 sm:w-6 sm:h-6 text-[#18A66A]" strokeWidth={2.2} />
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-[12px] sm:text-sm font-bold text-[#172B4D] truncate flex items-center gap-0.5">
                <span className="truncate">
                  Lv.{shownLevel} {getLevelTierTitle(shownLevel, lang)}
                </span>
                <ChevronRight className="w-3.5 h-3.5 text-[#718096] shrink-0" strokeWidth={2.2} />
              </div>
              <div className="text-[11px] sm:text-xs font-medium text-[#718096] tabular-nums mt-0.5">
                {formatUnits(shownLevelXp)}/{LEVEL_XP_STEP} XP
              </div>
            </div>
          </button>

          {/* Right: Greeting + Date + Companion Pet Selector */}
          <div className="col-span-7 sm:col-span-7 relative bg-[#FFFDF5]/95 backdrop-blur-md rounded-[22px] pl-3.5 pr-16 sm:pr-24 py-2.5 sm:py-3.5 shadow-[0_6px_20px_rgba(18,59,112,0.12)] border border-white flex flex-col justify-center overflow-hidden min-w-0">
            <button
              type="button"
              onClick={() => setPetPickerOpen(true)}
              aria-label={
                lang === 'bn'
                  ? `পোষা প্রাণী নির্বাচন করুন (বর্তমানে ${currentPet.name.bn})`
                  : `Choose companion pet (current: ${currentPet.name.en})`
              }
              className="text-left min-w-0 cursor-pointer"
            >
              <div className="text-[13px] sm:text-[15px] font-bold text-[#172B4D] truncate">
                {tx(greeting, lang)}
              </div>
              <div className="text-[11px] sm:text-xs text-[#4A5568] leading-snug mt-0.5 line-clamp-1 tabular-nums">
                {shortDate} ·{' '}
                {pendingToday.length === 0
                  ? lang === 'bn'
                    ? 'সব শেষ'
                    : 'All caught up'
                  : lang === 'bn'
                    ? `${pendingToday.length}টি বাকি`
                    : `${pendingToday.length} left`}
              </div>
              <div className="mt-1.5 inline-flex items-center gap-1 text-[10px] font-semibold text-[#18A66A]">
                <span>{currentPet.name[lang]}</span>
                <span className="text-[#94A3B8]">·</span>
                <span className="text-[#2468C9]">
                  {lang === 'bn' ? 'বদলান' : 'Switch'}
                </span>
              </div>
            </button>

            <button
              type="button"
              onClick={cyclePet}
              title={
                lang === 'bn'
                  ? 'পরের প্রাণী দেখতে ট্যাপ করুন'
                  : 'Tap to cycle to next pet'
              }
              aria-label={
                lang === 'bn' ? 'পরের প্রাণী দেখুন' : 'Cycle to next pet'
              }
              className="absolute right-0 bottom-0 w-[68px] h-[68px] sm:w-[82px] sm:h-[82px] flex items-end justify-end cursor-pointer"
            >
              <SafeImage
                src={currentPet.src}
                alt={currentPet.name[lang]}
                className={`w-full h-full object-contain mix-blend-multiply select-none transition-all duration-300 ease-out ${
                  petVisible ? 'opacity-100 scale-100' : 'opacity-0 scale-90'
                }`}
              />
            </button>
          </div>
        </div>
      </section>

      {/* Main Content Body (padded properly on mobile) */}
      <div className="px-4 sm:px-0 space-y-4 sm:space-y-5">
        {/* 2. Today's Progress Summary Card */}
        <section
          onClick={() => onNavigateTab('profile')}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => e.key === 'Enter' && onNavigateTab('profile')}
          className="surface-card rounded-3xl px-4 sm:px-6 py-4 flex items-center justify-between gap-3 cursor-pointer hover:border-[#18A66A]/35 transition-colors"
        >
          <div className="min-w-0 flex-1">
            <h3 className="text-[16px] sm:text-lg font-bold text-[#172B4D] truncate">
              {tx(UI_COPY.home.todayProgress, lang)}
            </h3>
            <p className="text-xs sm:text-sm text-[#718096] tabular-nums mt-0.5 truncate">
              {totalToday === 0
                ? lang === 'bn'
                  ? 'আজ কোনো প্ল্যান নেই'
                  : 'No plans to complete today'
                : `${completedToday}/${totalToday} ${tx(UI_COPY.home.completedOf, lang)}`}
            </p>
          </div>

          <ProgressRing
            value={progressPercent}
            size={64}
            strokeWidth={6}
            color="#18A66A"
            trackColor="#E3F4EC"
          >
            <span className="text-[13px] font-bold text-[#18A66A] tabular-nums">
              {progressPercent}%
            </span>
          </ProgressRing>

          <div className="pl-3 sm:pl-4 border-l border-[#E6EDF5] flex items-center gap-2 shrink-0">
            <div className="space-y-1 text-xs sm:text-sm font-bold text-[#172B4D] tabular-nums">
              <div className="flex items-center gap-1.5">
                <Star className="w-4 h-4 text-[#F59E0B] fill-[#FBBF24]" strokeWidth={1.8} />
                <span>{formatUnits(shownTotalXp)} XP</span>
              </div>
              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#18A66A]">
                <Sprout className="w-3.5 h-3.5 text-[#18A66A]" strokeWidth={2.2} />
                <span>Lv.{shownLevel}</span>
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-[#94A3B8]" strokeWidth={2.2} />
          </div>
        </section>

        {/* 3. Next Plan / Create a Plan Soft Mint Banner */}
        <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#F2FBF6] via-[#E9F7EF] to-[#DDF2E7] border border-[#18A66A]/15 px-5 py-5 flex items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-[#18A66A] text-white shadow-sm flex items-center justify-center shrink-0">
            <CalendarCheck className="w-6 h-6" strokeWidth={2} />
          </div>
          <div className="min-w-0 flex-1 relative z-10">
            <h3 className="text-[16px] sm:text-lg font-bold text-[#172B4D] truncate">
              {nextTask
                ? nextTask.title
                : lang === 'bn'
                  ? 'আজ কোনো প্ল্যান বাকি নেই'
                  : 'Nothing planned for today'}
            </h3>
            <p className="text-xs text-[#4A6B5D] mt-0.5 tabular-nums truncate">
              {nextTask
                ? `${nextTask.time} · +${formatUnits(nextTask.xpReward)} XP`
                : lang === 'bn'
                  ? 'নতুন রুটিন বা কাজ যোগ করে দিনটি সাজান।'
                  : 'Add a routine or goal to make today count.'}
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              {nextTask ? (
                <button
                  type="button"
                  onClick={() => onTogglePlannerItem(nextTask.id)}
                  className="min-h-[40px] px-5 rounded-full bg-[#18A66A] hover:bg-[#148E5B] text-white text-xs sm:text-sm font-semibold shadow-sm transition-colors cursor-pointer"
                >
                  {lang === 'bn' ? 'সম্পন্ন করুন' : 'Complete Now'}
                </button>
              ) : null}
              <button
                type="button"
                onClick={() => onNavigateTab('planner')}
                className={`min-h-[40px] px-5 rounded-full text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
                  nextTask
                    ? 'bg-white/90 text-[#123B70] hover:bg-white border border-[#18A66A]/20'
                    : 'bg-[#18A66A] hover:bg-[#148E5B] text-white shadow-sm'
                }`}
              >
                {nextTask
                  ? lang === 'bn'
                    ? 'প্ল্যানার খুলুন'
                    : 'Open Planner'
                  : lang === 'bn'
                    ? 'প্ল্যান তৈরি করুন'
                    : 'Create a Plan'}
              </button>
            </div>
          </div>
          <Leaf
            aria-hidden="true"
            className="hidden sm:block absolute -right-4 -bottom-4 w-28 h-28 text-[#18A66A]/15 rotate-12 pointer-events-none"
            strokeWidth={1.5}
          />
        </section>

        {/* 4. Today's Moments (4 Window-Locked Daily Check-in Cards in Soft Mint Container) */}
        <section className="rounded-3xl bg-[#EAF8F1] border border-[#18A66A]/12 p-4 sm:p-5">
          <div className="flex items-start justify-between gap-3 mb-4">
            <div className="flex items-start gap-2.5 min-w-0">
              <Leaf className="w-5 h-5 text-[#18A66A] mt-0.5 shrink-0" strokeWidth={2.2} />
              <div className="min-w-0">
                <h3 className="text-[16px] sm:text-lg font-bold text-[#172B4D]">
                  {lang === 'bn' ? 'আজকের মুহূর্ত' : "Today's Moments"}
                </h3>
                <p className="text-xs text-[#4A6B5D] mt-0.5">
                  {lang === 'bn'
                    ? 'নির্ধারিত সময়ে চেক-ইন করে XP সংগ্রহ করুন।'
                    : 'Check in during each window to earn XP.'}
                </p>
              </div>
            </div>
            <span className="px-3 py-1.5 rounded-full bg-[#18A66A] text-white text-[11px] sm:text-xs font-semibold tabular-nums whitespace-nowrap shrink-0">
              {checkInCompleted}/4 {tx(UI_COPY.home.completedOf, lang)}
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-3">
            {state.checkIns.map((slot) => {
              const visual = SLOT_VISUALS[slot.id];
              const Icon = visual.icon;
              const meta = SLOT_LABELS[slot.id];
              const windowStatus = getCheckInWindowStatus(slot, now);
              const isActiveWindow = windowStatus === 'active';
              const isLocked = windowStatus === 'locked';

              return (
                <div
                  key={slot.id}
                  className={`rounded-2xl bg-white px-2.5 py-3.5 sm:py-4 flex flex-col items-center text-center justify-between min-h-[146px] transition-all ${
                    isActiveWindow && !slot.completed
                      ? 'border-2 border-[#18A66A] shadow-[0_6px_16px_rgba(24,166,106,0.14)]'
                      : 'border border-white shadow-[0_2px_10px_rgba(18,59,112,0.04)]'
                  }`}
                >
                  <div className={`w-10 h-10 rounded-2xl flex items-center justify-center ${visual.bgColor}`}>
                    <Icon className={`w-5 h-5 ${visual.iconColor}`} strokeWidth={2} />
                  </div>

                  <div className="mt-2">
                    <div className="text-[13px] sm:text-sm font-bold text-[#172B4D]">
                      {tx({ bn: meta.bn, en: meta.en }, lang)}
                    </div>
                    <div className="text-[11px] text-[#718096] tabular-nums mt-0.5">
                      {slot.timeRange}
                    </div>
                  </div>

                  <div className="mt-3 w-full flex justify-center">
                    {slot.completed ? (
                      <button
                        type="button"
                        disabled={!isActiveWindow}
                        onClick={() => onToggleCheckIn(slot.id)}
                        className="w-8 h-8 rounded-full bg-[#18A66A] text-white flex items-center justify-center cursor-pointer disabled:cursor-default"
                        aria-label={tx(UI_COPY.home.checkedIn, lang)}
                      >
                        <Check className="w-4 h-4" strokeWidth={2.8} />
                      </button>
                    ) : isActiveWindow ? (
                      <button
                        type="button"
                        onClick={() => onToggleCheckIn(slot.id)}
                        className="w-full min-h-[34px] rounded-full bg-[#18A66A] hover:bg-[#148E5B] text-white text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap px-2"
                      >
                        {lang === 'bn' ? 'চেক-ইন' : 'Check In'}
                      </button>
                    ) : isLocked ? (
                      <div
                        className="inline-flex items-center gap-1 text-[10px] font-medium text-[#94A3B8]"
                        title={`${tx(UI_COPY.home.lockedPrefix, lang)} ${formatSlotOpenTime(slot)}`}
                      >
                        <Lock className="w-3.5 h-3.5" strokeWidth={2} />
                        <span className="tabular-nums">{formatSlotOpenTime(slot)}</span>
                      </div>
                    ) : (
                      <span className="w-7 h-7 rounded-full border-2 border-[#CBD5E1] bg-[#F8FAFC] flex items-center justify-center" />
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* 5. Today's Routine (4 Quick Feature Tile Cards + Streak Counter) */}
        <section>
          <div className="flex items-center justify-between gap-2 mb-3">
            <h3 className="text-[16px] sm:text-lg font-bold text-[#172B4D] flex items-center gap-2">
              <CalendarCheck className="w-5 h-5 text-[#18A66A]" strokeWidth={2.2} />
              <span>{tx(UI_COPY.home.checklistTitle, lang)}</span>
            </h3>
            <span className="inline-flex items-center gap-1 text-xs sm:text-sm font-bold text-[#EA580C] tabular-nums whitespace-nowrap">
              <Flame className="w-4 h-4 fill-[#F97316] text-[#EA580C]" strokeWidth={1.8} />
              {tx(UI_COPY.home.streak, lang)}: {state.profile.streakDays} {tx(UI_COPY.home.days, lang)}
            </span>
          </div>

          <div className="grid grid-cols-4 gap-2.5 sm:gap-3.5">
            {[
              {
                key: 'exercise',
                icon: todayMinutes > 0 ? Footprints : Activity,
                iconBg: 'bg-[#E5F7EE] text-[#18A66A]',
                title: lang === 'bn' ? 'ব্যায়াম' : 'Exercise',
                meta: todayMinutes > 0 ? `${todayMinutes} ${tx(UI_COPY.common.min, lang)}` : lang === 'bn' ? 'শুরু করুন' : '0 min',
                onClick: () => onOpenSubView('exercise'),
              },
              {
                key: 'expense',
                icon: Wallet,
                iconBg: 'bg-[#FEF3C7] text-[#D97706]',
                title: lang === 'bn' ? 'খরচ' : 'Expense',
                meta: todaySpent > 0 ? `৳${todaySpent.toLocaleString()}` : lang === 'bn' ? 'খরচ নেই' : 'No spend',
                onClick: () => onOpenSubView('expenses'),
              },
              {
                key: 'plan',
                icon: CalendarCheck,
                iconBg: 'bg-[#E0F2FE] text-[#0284C7]',
                title: lang === 'bn' ? 'প্ল্যান' : 'Plan',
                meta: lang === 'bn' ? `${pendingToday.length} বাকি` : `${pendingToday.length} left`,
                onClick: () => onNavigateTab('planner'),
              },
              {
                key: 'more',
                icon: LayoutGrid,
                iconBg: 'bg-[#E5F7EE] text-[#18A66A]',
                title: lang === 'bn' ? 'আরও' : 'More',
                meta: lang === 'bn' ? 'গ্রোথ সেন্টার' : 'All features',
                onClick: () => onOpenSubView('growth'),
              },
            ].map((tile) => {
              const TileIcon = tile.icon;
              return (
                <button
                  key={tile.key}
                  type="button"
                  onClick={tile.onClick}
                  className="surface-card rounded-2xl px-2 py-3.5 sm:py-4 flex flex-col items-center text-center hover:border-[#18A66A]/35 transition-colors cursor-pointer min-w-0"
                >
                  <div className={`w-10 h-10 sm:w-11 sm:h-11 rounded-2xl flex items-center justify-center ${tile.iconBg}`}>
                    <TileIcon className="w-5 h-5" strokeWidth={2.1} />
                  </div>
                  <div className="mt-2 text-[12px] sm:text-sm font-bold text-[#172B4D] truncate w-full">
                    {tile.title}
                  </div>
                  <div className="text-[10px] sm:text-xs text-[#718096] tabular-nums truncate w-full mt-0.5">
                    {tile.meta}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Water Intake quick card */}
          <div className="mt-3 surface-card rounded-2xl p-3.5 sm:p-4 flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => onOpenSubView('water')}
              className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer"
            >
              <div className="w-10 h-10 rounded-2xl bg-[#E0F2FE] text-[#0284C7] flex items-center justify-center shrink-0">
                <Droplets className="w-5 h-5" strokeWidth={2.2} />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[13px] sm:text-sm font-bold text-[#172B4D] truncate">
                    {tx(UI_COPY.modules.water, lang)}
                  </span>
                  <span className="text-[11px] font-bold text-[#2468C9] tabular-nums shrink-0">
                    {waterTodayMl}/{waterGoalMl} ml ({waterPct}%)
                  </span>
                </div>
                <div className="mt-1.5 h-2 rounded-full bg-[#E6F0FA] overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-[width] duration-300 ${
                      waterTodayMl >= waterGoalMl ? 'bg-[#18A66A]' : 'bg-[#2468C9]'
                    }`}
                    style={{ width: `${waterPct}%` }}
                  />
                </div>
              </div>
            </button>
            <button
              type="button"
              onClick={() => onAddWater(waterGlassMl)}
              aria-label={lang === 'bn' ? '+১ গ্লাস পানি যোগ করুন' : 'Add 1 glass of water'}
              className="min-h-[38px] px-3 rounded-xl bg-[#2468C9] hover:bg-[#1D55A8] text-white text-xs font-bold inline-flex items-center gap-1 shrink-0 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" strokeWidth={2.5} />
              <span>{lang === 'bn' ? '১ গ্লাস' : '1 glass'}</span>
            </button>
          </div>
        </section>

        {/* 6. Today's Focus Interactive Checklist Card */}
        <section className="surface-card rounded-3xl p-4 sm:p-5">
          <button
            type="button"
            onClick={() => onNavigateTab('planner')}
            className="w-full flex items-center justify-between gap-2 text-left mb-3 cursor-pointer"
          >
            <h3 className="text-[14px] sm:text-base font-bold text-[#172B4D] flex items-center gap-1.5 truncate">
              <CalendarCheck className="w-4 h-4 text-[#18A66A] shrink-0" strokeWidth={2.2} />
              <span className="truncate">
                {tx(UI_COPY.home.dailyFocus, lang)} ({completedToday}/{totalToday})
              </span>
            </h3>
            <ChevronRight className="w-4 h-4 text-[#94A3B8] shrink-0" strokeWidth={2.2} />
          </button>

          {todayItems.length === 0 ? (
            <p className="text-xs text-[#718096] py-5 text-center">
              {lang === 'bn' ? 'আজ কোনো কাজ নেই' : 'Nothing planned'}
            </p>
          ) : (
            <div className="divide-y divide-[#EEF2F7]">
              {todayItems.slice(0, 5).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onTogglePlannerItem(item.id)}
                  className="w-full py-2.5 flex items-center gap-2.5 text-left cursor-pointer"
                >
                  <span
                    className={`w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 transition-colors ${
                      item.completed
                        ? 'bg-[#18A66A] border-[#18A66A] text-white'
                        : 'border-[#CBD5E1] bg-white'
                    }`}
                  >
                    {item.completed && <Check className="w-3 h-3" strokeWidth={3} />}
                  </span>
                  <span
                    className={`text-xs sm:text-sm font-medium truncate ${
                      item.completed ? 'text-[#718096] line-through' : 'text-[#172B4D]'
                    }`}
                  >
                    {item.title}
                  </span>
                </button>
              ))}
            </div>
          )}
        </section>

        {/* 7. Daily Habit Consistency Breakdown Card (Recharts 7-Day Trend) */}
        <section className="surface-card rounded-3xl p-4 sm:p-5 pb-5">
          <div className="flex items-start justify-between gap-3 mb-3.5">
            <div className="min-w-0">
              <h3 className="text-[15px] sm:text-base font-bold text-[#172B4D] flex items-center gap-2">
                <span className="w-8 h-8 rounded-xl bg-[#E5F7EE] text-[#18A66A] flex items-center justify-center shrink-0">
                  <TrendingUp className="w-4 h-4" strokeWidth={2.2} />
                </span>
                <span className="truncate">
                  {lang === 'bn' ? 'দৈনিক অভ্যাসের ধারাবাহিকতা' : 'Daily Habit Consistency'}
                </span>
              </h3>
              <p className="text-xs text-[#718096] mt-1 pl-10">
                {lang === 'bn'
                  ? 'গত ৭ দিনের অভ্যাস সম্পন্নের হার'
                  : 'Completion trend over the last 7 days'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigateTab('profile')}
              className="min-h-[36px] px-2.5 rounded-xl hover:bg-[#F5F8FC] text-[#123B70] text-xs font-semibold inline-flex items-center gap-1 shrink-0 transition-colors cursor-pointer"
            >
              <span>{tx(UI_COPY.home.seeAll, lang)}</span>
              <ChevronRight className="w-3.5 h-3.5" strokeWidth={2.2} />
            </button>
          </div>

          <div className="w-full h-48 sm:h-52">
            <ResponsiveContainer width="100%" height="100%" minWidth={0}>
              <AreaChart data={consistencyData} margin={{ top: 10, right: 8, left: -20, bottom: 0 }}>
                <defs>
                  <linearGradient id="habitConsistencyFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#18A66A" stopOpacity={0.28} />
                    <stop offset="95%" stopColor="#18A66A" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#E6EDF5" vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ fill: '#718096', fontSize: 12 }}
                  axisLine={{ stroke: '#E6EDF5' }}
                  tickLine={false}
                />
                <YAxis
                  domain={[0, 100]}
                  ticks={[0, 25, 50, 75, 100]}
                  tick={{ fill: '#718096', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v) => `${v}%`}
                />
                <ReferenceLine
                  y={consistencyAvg}
                  stroke="#2468C9"
                  strokeDasharray="4 4"
                  strokeOpacity={0.65}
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
                    if (name === 'habits') {
                      return [
                        `${value}%`,
                        lang === 'bn' ? 'সম্পন্নের হার' : 'Completion',
                      ];
                    }
                    return [`${value} XP`, 'XP'];
                  }}
                  labelFormatter={(label, payload) => {
                    const row = payload?.[0]?.payload as { isToday?: boolean; xp?: number } | undefined;
                    const suffix = row?.isToday
                      ? lang === 'bn'
                        ? ' (আজ)'
                        : ' (Today)'
                      : '';
                    const xpText = row?.xp !== undefined ? ` · ${row.xp} XP` : '';
                    return `${label}${suffix}${xpText}`;
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="habits"
                  stroke="#18A66A"
                  strokeWidth={2.5}
                  fill="url(#habitConsistencyFill)"
                  dot={(props) => {
                    const { cx, cy, payload } = props as {
                      cx?: number;
                      cy?: number;
                      payload?: { isToday?: boolean; dayKey?: string };
                    };
                    if (cx === undefined || cy === undefined) return <g key={payload?.dayKey} />;
                    const isToday = Boolean(payload?.isToday);
                    return (
                      <circle
                        key={payload?.dayKey}
                        cx={cx}
                        cy={cy}
                        r={isToday ? 5.5 : 3.5}
                        fill={isToday ? '#123B70' : '#18A66A'}
                        stroke="#FFFFFF"
                        strokeWidth={2}
                      />
                    );
                  }}
                  activeDot={{ r: 6, fill: '#123B70', stroke: '#FFFFFF', strokeWidth: 2 }}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>

          {!hasConsistencyData && (
            <p className="mt-2 text-xs text-center text-[#718096]">
              {lang === 'bn'
                ? 'চেক-ইন বা প্ল্যান সম্পন্ন করলে গত ৭ দিনের ধারাবাহিকতা এখানে তৈরি হবে।'
                : 'Complete check-ins or plans to build your 7-day trend.'}
            </p>
          )}

          <div className="mt-3.5 pt-3.5 border-t border-[#EEF2F7] grid grid-cols-3 gap-2 sm:gap-4 text-center">
            <div className="min-w-0">
              <div className="text-[11px] text-[#718096] truncate">
                {lang === 'bn' ? 'সাপ্তাহিক গড়' : '7-Day Avg'}
              </div>
              <div className="text-sm sm:text-base font-bold text-[#18A66A] tabular-nums mt-0.5">
                {consistencyAvg}%
              </div>
            </div>
            <div className="min-w-0 border-x border-[#EEF2F7] px-2">
              <div className="text-[11px] text-[#718096] truncate">
                {lang === 'bn' ? 'সেরা দিন' : 'Best Day'}
              </div>
              <div className="text-sm sm:text-base font-bold text-[#123B70] tabular-nums mt-0.5 truncate">
                {bestDay.label} · {bestDay.habits}%
              </div>
            </div>
            <div className="min-w-0">
              <div className="text-[11px] text-[#718096] truncate">
                {lang === 'bn' ? 'দৃঢ় দিন (≥৮০%)' : 'Strong (≥80%)'}
              </div>
              <div className="text-sm sm:text-base font-bold text-[#172B4D] tabular-nums mt-0.5">
                {strongDays}/7
              </div>
            </div>
          </div>

          <div className="mt-2.5 flex items-center justify-center gap-4 text-[11px] text-[#718096]">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-[#18A66A]" />
              {lang === 'bn' ? 'সম্পন্নের হার' : 'Completion %'}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-4 border-t-2 border-dashed border-[#2468C9]" />
              {lang === 'bn' ? 'গড় রেখা' : 'Average'}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-[#123B70]" />
              {lang === 'bn' ? 'আজ' : 'Today'}
            </span>
          </div>
        </section>
      </div>

      {/* Companion Pet Selector Bottom Sheet */}
      <BottomSheet
        open={petPickerOpen}
        onClose={() => setPetPickerOpen(false)}
        title={lang === 'bn' ? 'পছন্দের পোষা প্রাণী বেছে নিন' : 'Choose Your Companion Pet'}
        footer={
          <button
            type="button"
            onClick={() => setPetPickerOpen(false)}
            className="w-full min-h-[44px] rounded-xl bg-[#123B70] text-white text-sm font-semibold cursor-pointer"
          >
            {tx(UI_COPY.common.close, lang)}
          </button>
        }
      >
        <div className="space-y-4">
          {/* Auto-rotate toggle row */}
          <div className="rounded-2xl bg-[#F5F8FC] border border-[#E6EDF5] p-3.5 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-[#E5F7EE] text-[#18A66A] flex items-center justify-center shrink-0">
                <RefreshCw className="w-4 h-4" strokeWidth={2.2} />
              </div>
              <div className="min-w-0">
                <div className="text-sm font-bold text-[#172B4D]">
                  {lang === 'bn' ? 'স্বয়ংক্রিয় পরিবর্তন' : 'Auto-rotate pets'}
                </div>
                <div className="text-xs text-[#718096]">
                  {lang === 'bn'
                    ? 'প্রতি ৮ সেকেন্ড পর পর নতুন প্রাণী দেখাবে'
                    : 'Cycles through all 7 cute pets every 8 seconds'}
                </div>
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={petAutoRotate}
              onClick={toggleAutoRotate}
              className={`w-11 h-6 rounded-full relative transition-colors shrink-0 cursor-pointer ${
                petAutoRotate ? 'bg-[#18A66A]' : 'bg-[#CBD5E1]'
              }`}
            >
              <span
                className={`block w-4.5 h-4.5 rounded-full bg-white shadow-xs transition-transform absolute top-[3px] ${
                  petAutoRotate ? 'translate-x-[23px]' : 'translate-x-[3px]'
                }`}
              />
            </button>
          </div>

          {/* 7 Cute Pets Grid */}
          <div className="grid grid-cols-3 sm:grid-cols-4 gap-2.5">
            {COMPANION_PETS.map((pet, idx) => {
              const isSelected = petIndex === idx && !petAutoRotate;
              const isCurrent = petIndex === idx;
              return (
                <button
                  key={pet.id}
                  type="button"
                  onClick={() => {
                    selectPet(idx);
                    setPetPickerOpen(false);
                  }}
                  className={`relative rounded-2xl p-2.5 flex flex-col items-center gap-1.5 border transition-all cursor-pointer ${
                    isSelected
                      ? 'bg-[#E5F7EE] border-[#18A66A] ring-2 ring-[#18A66A]/20'
                      : isCurrent
                        ? 'bg-[#EFF6FF] border-[#2468C9]/50'
                        : 'bg-[#FFFDF5] border-[#E6EDF5] hover:border-[#2468C9]/40'
                  }`}
                >
                  {isSelected && (
                    <span className="absolute top-1.5 right-1.5 w-5 h-5 rounded-full bg-[#18A66A] text-white flex items-center justify-center">
                      <Check className="w-3 h-3" strokeWidth={3} />
                    </span>
                  )}
                  <div className="w-16 h-16 flex items-center justify-center">
                    <SafeImage
                      src={pet.src}
                      alt={pet.name[lang]}
                      className="w-full h-full object-contain mix-blend-multiply"
                    />
                  </div>
                  <span className="text-xs font-bold text-[#172B4D] truncate w-full text-center">
                    {pet.name[lang]}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </BottomSheet>
    </div>
  );
}
