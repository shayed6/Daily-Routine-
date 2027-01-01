import { useCallback, useEffect, useState } from 'react';
import { createInitialState } from '../data/initialState';
import { getCheckInWindowStatus, getTodayISO } from '../data/translations';
import { CloudEventRecord } from '../lib/firebase';
import {
  ActivityEntry,
  AppSettings,
  AppState,
  BadgeItem,
  CHALLENGE_DAILY_CAP,
  CHALLENGE_XP_REWARD,
  CHECKIN_DAILY_CAP,
  CHECKIN_XP_REWARD,
  CheckInSlotId,
  DEFAULT_WATER_GLASS_ML,
  DEFAULT_WATER_GOAL_ML,
  DailyRewardTracker,
  EXERCISE_DAILY_CAP,
  EXERCISE_XP_REWARD,
  ExpenseEntry,
  JournalNote,
  LEVEL_XP_STEP_HUNDREDTHS,
  Language,
  PLANNER_DAILY_CAP,
  PLANNER_XP_REWARD,
  PlannerItem,
  WALLET_UNIT_VERSION,
  WATER_GOAL_ACTION_KEY,
  WaterLogEntry,
  WaterReminder,
  WaterState,
  WorkoutEntry,
  formatUnits,
} from '../types/app';
import {
  DailyHistoryEntry,
  buildLastNDaysSeries,
  computeStreaks,
  computeTodayCompletionPct,
} from '../utils/stats';

const STORAGE_KEY = 'daily_routine_app_state_v2';
const DEMO_CLEANUP_FLAG = 'daily_routine_demo_cleaned_v1';

// Known seeded demo identifiers used ONLY by the one-time cleanup migration
const DEMO_PLANNER_IDS = new Set(['p-1', 'p-2', 'p-3', 'p-4', 'p-5', 'p-6', 'p-7', 'p-8', 'p-9', 'p-10']);
const DEMO_EXPENSE_IDS = new Set(['ex-1', 'ex-2', 'ex-3', 'ex-4', 'ex-5', 'ex-6', 'ex-7']);
const DEMO_WORKOUT_IDS = new Set(['w-1', 'w-2', 'w-3', 'w-4']);
const DEMO_ACTIVITY_IDS = new Set(['ac-1', 'ac-2', 'ac-3', 'ac-4', 'ac-5']);
const DEMO_JOURNAL_IDS = new Set(['jn-1', 'jn-2']);
const DEMO_NOTIFICATION_IDS = new Set(['n-1', 'n-2', 'n-3', 'n-4']);
const DEMO_CATEGORY_IDS = new Set(['cat-family', 'cat-creative']);
const DEMO_CHECKIN_MOOD_NOTES = new Set([
  'সতেজ সকাল, ২ গ্লাস পানি পান করা হয়েছে।',
  'গুরুত্বপূর্ণ প্রজেক্টের মূল কাজ শেষ।',
]);
const DEMO_PROFILE_NAME = 'শায়েদ আফ্রিদি';
const DEMO_PROFILE_HANDLE = '@shayedafride';
const DEMO_PROFILE_EMAIL = 'shayedafride@gmail.com';
const DEMO_BIO_BN = 'প্রতিদিনের ছোট ছোট অভ্যাসেই গড়ে উঠুক সুস্থ ও গোছানো জীবন।';
const DEMO_BIO_EN = 'Building a calm, focused, and healthy life through small daily habits.';

function ensureDailyTracker(tracker: DailyRewardTracker | undefined, todayISO: string): DailyRewardTracker {
  if (tracker && tracker.date === todayISO) {
    return {
      date: todayISO,
      checkInSlots: Array.isArray(tracker.checkInSlots) ? tracker.checkInSlots : [],
      plannerItemIds: Array.isArray(tracker.plannerItemIds) ? tracker.plannerItemIds : [],
      exerciseCount: Number(tracker.exerciseCount) || 0,
      challengeCount: Number(tracker.challengeCount) || 0,
    };
  }
  return {
    date: todayISO,
    checkInSlots: [],
    plannerItemIds: [],
    exerciseCount: 0,
    challengeCount: 0,
  };
}

export function normalizeWaterState(raw: WaterState | undefined, todayISO: string): WaterState {
  const goalMl = Math.max(250, Math.min(10000, Math.round(Number(raw?.goalMl) || DEFAULT_WATER_GOAL_ML)));
  const glassSizeMl = Math.max(50, Math.min(2000, Math.round(Number(raw?.glassSizeMl) || DEFAULT_WATER_GLASS_ML)));
  const wakeTime = raw?.wakeTime && /^\d{2}:\d{2}$/.test(raw.wakeTime) ? raw.wakeTime : '07:00';
  const sleepTime = raw?.sleepTime && /^\d{2}:\d{2}$/.test(raw.sleepTime) ? raw.sleepTime : '23:00';
  const intervalMinutes = Math.max(15, Math.min(480, Math.round(Number(raw?.intervalMinutes) || 120)));
  const reminders: WaterReminder[] = Array.isArray(raw?.reminders)
    ? raw.reminders
        .filter((r) => r && typeof r.time === 'string' && /^\d{2}:\d{2}$/.test(r.time))
        .map((r) => ({
          id: typeof r.id === 'string' && r.id ? r.id : `wr-${r.time.replace(':', '')}`,
          time: r.time,
          enabled: Boolean(r.enabled),
        }))
        .sort((a, b) => a.time.localeCompare(b.time))
    : [];

  const history: Record<string, number> = {};
  if (raw?.history && typeof raw.history === 'object') {
    for (const [k, v] of Object.entries(raw.history)) {
      if (/^\d{4}-\d{2}-\d{2}$/.test(k)) {
        const val = Math.max(0, Math.round(Number(v) || 0));
        if (val > 0) history[k] = val;
      }
    }
  }

  const prevDate = raw?.todayDate;
  const rawLogs: WaterLogEntry[] = Array.isArray(raw?.logs)
    ? raw.logs.filter((l) => l && Number.isFinite(l.amountMl) && l.amountMl > 0)
    : [];

  if (prevDate && prevDate !== todayISO) {
    const prevTotal = rawLogs.reduce((sum, l) => sum + Math.round(l.amountMl), 0);
    if (prevTotal > 0) {
      history[prevDate] = prevTotal;
    }
    return {
      todayDate: todayISO,
      goalMl,
      glassSizeMl,
      wakeTime,
      sleepTime,
      intervalMinutes,
      reminders,
      logs: [],
      history,
      awardedDates: Array.isArray(raw?.awardedDates) ? raw.awardedDates.slice(-60) : [],
      notificationsEnabled: Boolean(raw?.notificationsEnabled),
      alertedReminderKeys: [],
      dismissedMissedKeys: [],
    };
  }

  return {
    todayDate: todayISO,
    goalMl,
    glassSizeMl,
    wakeTime,
    sleepTime,
    intervalMinutes,
    reminders,
    logs: rawLogs,
    history,
    awardedDates: Array.isArray(raw?.awardedDates) ? raw.awardedDates.slice(-60) : [],
    notificationsEnabled: Boolean(raw?.notificationsEnabled),
    alertedReminderKeys: Array.isArray(raw?.alertedReminderKeys)
      ? raw.alertedReminderKeys.filter((k) => typeof k === 'string' && k.startsWith(`${todayISO}_`))
      : [],
    dismissedMissedKeys: Array.isArray(raw?.dismissedMissedKeys)
      ? raw.dismissedMissedKeys.filter((k) => typeof k === 'string' && k.startsWith(`${todayISO}_`))
      : [],
  };
}

function getTodayWaterTotal(logs: WaterLogEntry[]): number {
  return logs.reduce((sum, entry) => sum + Math.max(0, Math.round(entry.amountMl)), 0);
}

function earnXp(
  profile: AppState['profile'],
  xpGainHundredths: number
): AppState['profile'] {
  const prevTotal = Math.max(0, Math.round(profile.totalXpEarned));
  const safeGain = Math.max(0, Math.round(xpGainHundredths));
  const nextTotal = prevTotal + safeGain;

  return {
    ...profile,
    totalXpEarned: nextTotal,
    level: Math.floor(nextTotal / LEVEL_XP_STEP_HUNDREDTHS) + 1,
    xp: nextTotal % LEVEL_XP_STEP_HUNDREDTHS,
    xpToNextLevel: LEVEL_XP_STEP_HUNDREDTHS,
    todayXpEarned: Math.max(0, Math.round(profile.todayXpEarned) + safeGain),
  };
}

function updateBadgesFromState(state: {
  badges: BadgeItem[];
  checkIns: AppState['checkIns'];
  plannerItems: AppState['plannerItems'];
  workouts: AppState['workouts'];
  journalNotes: AppState['journalNotes'];
  profile: AppState['profile'];
}): BadgeItem[] {
  const todayISO = getTodayISO();
  const morningDone = state.checkIns.some((c) => c.id === 'morning' && c.completed);
  const anyTaskDone = state.plannerItems.some((p) => p.completed);
  const totalWorkoutMinutes = state.workouts.reduce((sum, w) => sum + w.durationMinutes, 0);
  const hasJournal = state.journalNotes.length > 0;

  return state.badges.map((badge) => {
    let unlocked = badge.unlocked;
    if (badge.id === 'b-1') unlocked = unlocked || state.profile.streakDays >= 7 || state.profile.bestStreak >= 7;
    if (badge.id === 'b-2') unlocked = unlocked || morningDone;
    if (badge.id === 'b-3') unlocked = unlocked || anyTaskDone;
    if (badge.id === 'b-4') unlocked = unlocked || totalWorkoutMinutes >= 150;
    if (badge.id === 'b-5') unlocked = unlocked || hasJournal;
    if (badge.id === 'b-6') unlocked = unlocked || state.profile.level >= 15;

    return {
      ...badge,
      unlocked,
      earnedDate: unlocked ? badge.earnedDate ?? todayISO : undefined,
    };
  });
}

function applyDerivedStats(
  next: AppState,
  todayISO: string,
  xpDeltaForToday = 0
): AppState {
  const prevHistory: Record<string, DailyHistoryEntry> = { ...(next.dailyHistory ?? {}) };
  const prevToday = prevHistory[todayISO] ?? { xp: 0, habits: 0 };
  const habitsPct = computeTodayCompletionPct(next.plannerItems, next.checkIns, todayISO);
  const nextTodayXp = Math.max(0, Math.round(prevToday.xp + xpDeltaForToday));

  if (nextTodayXp > 0 || habitsPct > 0 || prevHistory[todayISO]) {
    prevHistory[todayISO] = { xp: nextTodayXp, habits: habitsPct };
  }

  const streaks = computeStreaks(prevHistory, todayISO);
  const weeklyStats = buildLastNDaysSeries(prevHistory, 7, todayISO, {
    xp: nextTodayXp,
    habits: habitsPct,
  }).map(({ dateISO: _d, ...rest }) => rest);

  const profile: AppState['profile'] = {
    ...next.profile,
    todayXpEarned: nextTodayXp,
    streakDays: streaks.streakDays,
    bestStreak: streaks.bestStreak,
  };

  const badges = updateBadgesFromState({
    badges: next.badges,
    checkIns: next.checkIns,
    plannerItems: next.plannerItems,
    workouts: next.workouts,
    journalNotes: next.journalNotes,
    profile,
  });

  return {
    ...next,
    dailyHistory: prevHistory,
    weeklyStats,
    profile,
    badges,
  };
}

function stripDemoDataOnce(parsed: AppState, todayISO: string): AppState {
  const fresh = createInitialState(parsed.settings?.language === 'en' ? 'en' : 'bn');

  const plannerItems = (Array.isArray(parsed.plannerItems) ? parsed.plannerItems : []).filter(
    (item) => item && !DEMO_PLANNER_IDS.has(item.id)
  );
  const expenses = (Array.isArray(parsed.expenses) ? parsed.expenses : []).filter(
    (item) => item && !DEMO_EXPENSE_IDS.has(item.id)
  );
  const workouts = (Array.isArray(parsed.workouts) ? parsed.workouts : []).filter(
    (item) => item && !DEMO_WORKOUT_IDS.has(item.id)
  );
  const activities = (Array.isArray(parsed.activities) ? parsed.activities : []).filter(
    (item) => item && !DEMO_ACTIVITY_IDS.has(item.id)
  );
  const journalNotes = (Array.isArray(parsed.journalNotes) ? parsed.journalNotes : []).filter(
    (item) => item && !DEMO_JOURNAL_IDS.has(item.id)
  );
  const notifications = (Array.isArray(parsed.notifications) ? parsed.notifications : []).filter(
    (item) => item && !DEMO_NOTIFICATION_IDS.has(item.id)
  );
  const customCategories = (Array.isArray(parsed.customCategories) ? parsed.customCategories : []).filter(
    (item) => item && !DEMO_CATEGORY_IDS.has(item.id)
  );

  // Strip only seeded demo check-ins; preserve user check-ins
  const rawCheckIns = Array.isArray(parsed.checkIns) ? parsed.checkIns : fresh.checkIns;
  const checkIns = fresh.checkIns.map((slot) => {
    const existing = rawCheckIns.find((c) => c.id === slot.id);
    if (!existing) return slot;
    const isDemoCheckIn =
      (existing.moodNote && DEMO_CHECKIN_MOOD_NOTES.has(existing.moodNote)) ||
      (existing.id === 'morning' && existing.completedAt === '07:20') ||
      (existing.id === 'noon' && existing.completedAt === '12:45');
    if (isDemoCheckIn) return slot;
    return {
      ...slot,
      completed: Boolean(existing.completed),
      completedAt: existing.completed ? existing.completedAt : undefined,
      moodNote: existing.moodNote,
    };
  });

  // Reset fake event participation & counts back to 0 for seeded challenges
  const events = fresh.events.map((ev) => {
    const existing = (Array.isArray(parsed.events) ? parsed.events : []).find((e) => e.id === ev.id);
    if (!existing) return ev;
    const looksSeededDemo =
      (existing.participants ?? 0) >= 100 ||
      (ev.id === 'ev-1' && existing.progress === 12) ||
      (ev.id === 'ev-2' && existing.progress === 4);
    if (looksSeededDemo) return ev;
    return {
      ...ev,
      joined: Boolean(existing.joined),
      progress: Math.max(0, Math.min(ev.target, Number(existing.progress) || 0)),
      claimed: Boolean(existing.claimed),
      participants: existing.joined ? 1 : 0,
    };
  });

  // Recalculate real XP & history STRICTLY from preserved user-created records
  const dailyHistory: Record<string, DailyHistoryEntry> = {};
  let totalXpEarned = 0;

  const addHistoryXp = (dateISO: string, xp: number) => {
    const prev = dailyHistory[dateISO] ?? { xp: 0, habits: 0 };
    dailyHistory[dateISO] = { ...prev, xp: prev.xp + xp };
    totalXpEarned += xp;
  };

  // User planner completions
  const plannerAwardedToday: string[] = [];
  for (const item of plannerItems) {
    const dates = Array.isArray(item.xpAwardedDates) ? item.xpAwardedDates : [];
    for (const d of dates) {
      addHistoryXp(d, PLANNER_XP_REWARD);
      if (d === todayISO && plannerAwardedToday.length < PLANNER_DAILY_CAP) {
        plannerAwardedToday.push(item.id);
      }
    }
  }

  // User check-ins (only today's non-demo check-ins)
  const checkInSlotsToday: CheckInSlotId[] = [];
  for (const slot of checkIns) {
    if (slot.completed && checkInSlotsToday.length < CHECKIN_DAILY_CAP) {
      checkInSlotsToday.push(slot.id);
      addHistoryXp(todayISO, CHECKIN_XP_REWARD);
    }
  }

  // User workouts (capped 1/day for XP)
  const workoutDates = new Set<string>();
  for (const w of workouts) {
    if (w.date && !workoutDates.has(w.date)) {
      workoutDates.add(w.date);
      addHistoryXp(w.date, EXERCISE_XP_REWARD);
    }
  }

  // Clean demo profile fields if they match the original demo account
  const name = parsed.profile?.name === DEMO_PROFILE_NAME ? '' : parsed.profile?.name ?? '';
  const handle = parsed.profile?.handle === DEMO_PROFILE_HANDLE ? '' : parsed.profile?.handle ?? '';
  const email = parsed.profile?.email === DEMO_PROFILE_EMAIL ? '' : parsed.profile?.email ?? '';
  const bio =
    parsed.profile?.bio?.bn === DEMO_BIO_BN || parsed.profile?.bio?.en === DEMO_BIO_EN
      ? { bn: '', en: '' }
      : parsed.profile?.bio ?? { bn: '', en: '' };

  const cleaned: AppState = {
    ...fresh,
    profile: {
      ...fresh.profile,
      name,
      handle,
      email,
      bio,
      totalXpEarned,
      level: Math.floor(totalXpEarned / LEVEL_XP_STEP_HUNDREDTHS) + 1,
      xp: totalXpEarned % LEVEL_XP_STEP_HUNDREDTHS,
      xpToNextLevel: LEVEL_XP_STEP_HUNDREDTHS,
      dailyXpGoal:
        parsed.profile?.dailyXpGoal && parsed.profile.dailyXpGoal >= 50
          ? parsed.profile.dailyXpGoal
          : 500,
      todayXpEarned: dailyHistory[todayISO]?.xp ?? 0,
    },
    settings: {
      ...fresh.settings,
      ...parsed.settings,
      monthlyBudget:
        expenses.length > 0 && Number.isFinite(parsed.settings?.monthlyBudget)
          ? parsed.settings.monthlyBudget
          : parsed.settings?.monthlyBudget === 25000 && expenses.length === 0
            ? 0
            : Math.max(0, Number(parsed.settings?.monthlyBudget) || 0),
      lastSyncedAt: '',
    },
    dailyRewards: {
      date: todayISO,
      checkInSlots: checkInSlotsToday,
      plannerItemIds: plannerAwardedToday,
      exerciseCount: workoutDates.has(todayISO) ? 1 : 0,
      challengeCount: 0,
    },
    dailyHistory,
    checkIns,
    plannerItems,
    events,
    expenses,
    workouts,
    customCategories,
    activities,
    journalNotes,
    notifications,
    selectedFocusTaskId:
      parsed.selectedFocusTaskId && !DEMO_PLANNER_IDS.has(parsed.selectedFocusTaskId)
        ? parsed.selectedFocusTaskId
        : null,
  };

  return applyDerivedStats(cleaned, todayISO, 0);
}

function normalizeLoadedState(parsed: AppState): AppState {
  const todayISO = getTodayISO();
  const isV2 = parsed.walletUnitVersion === WALLET_UNIT_VERSION;
  const scale = isV2 ? 1 : 100;

  const rawTotal = Number(
    parsed.profile.totalXpEarned ?? (parsed.profile.level - 1) * 100 + parsed.profile.xp
  );
  const totalXpEarned = Math.max(0, Math.round((Number.isFinite(rawTotal) ? rawTotal : 0) * scale));

  const isNewDay = !parsed.dailyRewards || parsed.dailyRewards.date !== todayISO;
  const dailyRewards = ensureDailyTracker(parsed.dailyRewards, todayISO);
  const dailyHistory: Record<string, DailyHistoryEntry> =
    parsed.dailyHistory && typeof parsed.dailyHistory === 'object' ? { ...parsed.dailyHistory } : {};

  // Reset daily check-ins automatically when calendar date rolls over
  const rawCheckIns = Array.isArray(parsed.checkIns) ? parsed.checkIns : createInitialState().checkIns;
  const checkIns = rawCheckIns.map((c) => ({
    ...c,
    completed: isNewDay ? false : Boolean(c.completed),
    completedAt: isNewDay ? undefined : c.completedAt,
    xpReward: CHECKIN_XP_REWARD,
  }));

  const plannerItems = (Array.isArray(parsed.plannerItems) ? parsed.plannerItems : []).map((i) => ({
    ...i,
    xpReward: PLANNER_XP_REWARD,
  }));

  const events = (Array.isArray(parsed.events) ? parsed.events : createInitialState().events).map((e) => ({
    ...e,
    xpReward: e.isCloud ? Math.max(0, Math.round(Number(e.xpReward) || 0)) : CHALLENGE_XP_REWARD,
  }));

  const normalized: AppState = {
    ...parsed,
    walletUnitVersion: WALLET_UNIT_VERSION,
    profile: {
      ...parsed.profile,
      totalXpEarned,
      level: Math.floor(totalXpEarned / LEVEL_XP_STEP_HUNDREDTHS) + 1,
      xp: totalXpEarned % LEVEL_XP_STEP_HUNDREDTHS,
      xpToNextLevel: LEVEL_XP_STEP_HUNDREDTHS,
      todayXpEarned: isNewDay ? 0 : dailyHistory[todayISO]?.xp ?? Math.max(0, Math.round((Number(parsed.profile.todayXpEarned) || 0) * scale)),
      dailyXpGoal: Math.max(50, Math.round(Number(parsed.profile.dailyXpGoal) || 500)),
    },
    checkIns,
    plannerItems,
    events,
    expenses: Array.isArray(parsed.expenses) ? parsed.expenses : [],
    workouts: Array.isArray(parsed.workouts) ? parsed.workouts : [],
    dailyRewards,
    dailyHistory,
    weeklyStats: Array.isArray(parsed.weeklyStats) ? parsed.weeklyStats : [],
    badges: Array.isArray(parsed.badges) ? parsed.badges : createInitialState().badges,
    activities: Array.isArray(parsed.activities) ? parsed.activities : [],
    journalNotes: Array.isArray(parsed.journalNotes) ? parsed.journalNotes : [],
    notifications: Array.isArray(parsed.notifications) ? parsed.notifications : [],
    customCategories: Array.isArray(parsed.customCategories) ? parsed.customCategories : [],
    water: normalizeWaterState(parsed.water, todayISO),
  };

  return applyDerivedStats(normalized, todayISO, 0);
}

export type CloudXpCallback = (
  actionType: 'checkin' | 'planner' | 'exercise' | 'challenge',
  actionKey: string
) => void;

export function useAppState(
  onNotify?: (msg: string) => void,
  onCloudXpAward?: CloudXpCallback
) {
  const [state, setState] = useState<AppState>(() => {
    const todayISO = getTodayISO();
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      const alreadyCleaned = localStorage.getItem(DEMO_CLEANUP_FLAG) === '1';

      if (raw) {
        const parsed = JSON.parse(raw) as AppState;
        if (parsed && parsed.profile) {
          if (!alreadyCleaned) {
            const cleaned = stripDemoDataOnce(parsed, todayISO);
            localStorage.setItem(DEMO_CLEANUP_FLAG, '1');
            localStorage.setItem(STORAGE_KEY, JSON.stringify(cleaned));
            return cleaned;
          }
          return normalizeLoadedState(parsed);
        }
      }
      localStorage.setItem(DEMO_CLEANUP_FLAG, '1');
    } catch {
      // Fallback to clean empty state if storage is unreadable
    }
    return createInitialState();
  });

  // Immediate automatic local save on every state change (no save/sync button)
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      document.documentElement.lang = state.settings.language;
    } catch {
      // Ignore quota errors gracefully
    }
  }, [state]);

  // Automatic local-midnight rollover check for water intake & daily check-ins/rewards
  useEffect(() => {
    const timer = window.setInterval(() => {
      const todayISO = getTodayISO();
      setState((prev) => {
        const waterOutdated = prev.water && prev.water.todayDate !== todayISO;
        const dailyOutdated = prev.dailyRewards.date !== todayISO;
        if (!waterOutdated && !dailyOutdated) return prev;
        return normalizeLoadedState(prev);
      });
    }, 30000);
    return () => window.clearInterval(timer);
  }, []);

  const logActivity = (
    activities: ActivityEntry[],
    lang: Language,
    title: string,
    detail: string,
    type: ActivityEntry['type'],
    xpDelta?: number
  ): ActivityEntry[] => {
    const entry: ActivityEntry = {
      id: `ac-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      title,
      detail,
      timestamp: lang === 'bn' ? 'এইমাত্র' : 'Just now',
      type,
      xpDelta,
    };
    return [entry, ...activities].slice(0, 24);
  };

  const setLanguage = useCallback((language: Language) => {
    setState((prev) => ({
      ...prev,
      settings: { ...prev.settings, language },
    }));
  }, []);

  const toggleLanguage = useCallback(() => {
    setState((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        language: prev.settings.language === 'bn' ? 'en' : 'bn',
      },
    }));
  }, []);

  // ===== 1. CHECK-IN: 0.5 XP each, max 4/day =====
  const toggleCheckIn = useCallback(
    (slotId: CheckInSlotId, moodNote?: string) => {
      setState((prev) => {
        const target = prev.checkIns.find((s) => s.id === slotId);
        if (!target) return prev;
        const windowStatus = getCheckInWindowStatus(target);
        if (windowStatus !== 'active') {
          if (onNotify) {
            onNotify(
              prev.settings.language === 'bn'
                ? windowStatus === 'locked'
                  ? 'এই চেক-ইন এখনো লকড — নির্দিষ্ট সময়ে খুলবে।'
                  : 'এই চেক-ইনের সময় শেষ হয়ে গেছে।'
                : windowStatus === 'locked'
                  ? 'This check-in is locked until its time window.'
                  : 'This check-in window has ended.'
            );
          }
          return prev;
        }

        const todayISO = getTodayISO();
        const tracker = ensureDailyTracker(prev.dailyRewards, todayISO);
        const willComplete = !target.completed;
        const now = new Date();
        const timeStr = `${String(now.getHours()).padStart(2, '0')}:${String(
          now.getMinutes()
        ).padStart(2, '0')}`;

        const nextCheckIns = prev.checkIns.map((s) =>
          s.id === slotId
            ? {
                ...s,
                completed: willComplete,
                completedAt: willComplete ? timeStr : undefined,
                moodNote: moodNote ?? s.moodNote,
              }
            : s
        );

        const canAwardXp =
          willComplete &&
          !tracker.checkInSlots.includes(slotId) &&
          tracker.checkInSlots.length < CHECKIN_DAILY_CAP;

        const nextTracker = canAwardXp
          ? { ...tracker, checkInSlots: [...tracker.checkInSlots, slotId] }
          : tracker;

        const nextProfile = canAwardXp
          ? earnXp(prev.profile, CHECKIN_XP_REWARD)
          : prev.profile;

        if (canAwardXp && onCloudXpAward) {
          queueMicrotask(() => onCloudXpAward('checkin', slotId));
        }

        if (onNotify) {
          const msg =
            prev.settings.language === 'bn'
              ? canAwardXp
                ? `চেক-ইন সম্পন্ন! +${formatUnits(CHECKIN_XP_REWARD)} XP`
                : willComplete
                  ? 'চেক-ইন সম্পন্ন (আজকের XP আগেই নেওয়া হয়েছে)'
                  : 'চেক-ইন আপডেট হয়েছে'
              : canAwardXp
                ? `Checked in! +${formatUnits(CHECKIN_XP_REWARD)} XP`
                : willComplete
                  ? 'Checked in (XP already awarded today)'
                  : 'Check-in updated';
          queueMicrotask(() => onNotify(msg));
        }

        return applyDerivedStats(
          {
            ...prev,
            profile: nextProfile,
            dailyRewards: nextTracker,
            checkIns: nextCheckIns,
            activities: canAwardXp
              ? logActivity(
                  prev.activities,
                  prev.settings.language,
                  prev.settings.language === 'bn' ? 'দৈনিক চেক-ইন সম্পন্ন' : 'Daily check-in completed',
                  `${timeStr} · +${formatUnits(CHECKIN_XP_REWARD)} XP`,
                  'checkin',
                  CHECKIN_XP_REWARD
                )
              : prev.activities,
          },
          todayISO,
          canAwardXp ? CHECKIN_XP_REWARD : 0
        );
      });
    },
    [onNotify, onCloudXpAward]
  );

  // ===== 2. PLANNER: 0.25 XP, max 10/day total =====
  const togglePlannerItem = useCallback(
    (id: string) => {
      setState((prev) => {
        const item = prev.plannerItems.find((p) => p.id === id);
        if (!item) return prev;

        const todayISO = getTodayISO();
        const isRepeating =
          item.repeatMode === 'daily' || item.repeatMode === 'weekly' || item.section === 'routines';
        if (!isRepeating && item.date > todayISO) {
          if (onNotify) {
            onNotify(
              prev.settings.language === 'bn'
                ? 'ভবিষ্যতের তারিখের কাজ এখনই সম্পন্ন করা যাবে না।'
                : 'Future items cannot be completed yet.'
            );
          }
          return prev;
        }

        const tracker = ensureDailyTracker(prev.dailyRewards, todayISO);
        const nextCompleted = !item.completed;
        const awardedDates = item.xpAwardedDates ?? [];
        const alreadyAwardedToday =
          awardedDates.includes(todayISO) || tracker.plannerItemIds.includes(id);
        const capReached = tracker.plannerItemIds.length >= PLANNER_DAILY_CAP;
        const shouldAwardNow = nextCompleted && !alreadyAwardedToday && !capReached;

        const nextAwardedDates = shouldAwardNow
          ? [...awardedDates, todayISO].slice(-30)
          : awardedDates;

        const nextTracker = shouldAwardNow
          ? { ...tracker, plannerItemIds: [...tracker.plannerItemIds, id] }
          : tracker;

        const nextItems = prev.plannerItems.map((p) =>
          p.id === id
            ? {
                ...p,
                completed: nextCompleted,
                xpAwardedDates: nextAwardedDates,
              }
            : p
        );

        const nextProfile = shouldAwardNow
          ? earnXp(prev.profile, PLANNER_XP_REWARD)
          : prev.profile;

        if (shouldAwardNow && onCloudXpAward) {
          queueMicrotask(() => onCloudXpAward('planner', id));
        }

        if (onNotify && nextCompleted) {
          const msg =
            prev.settings.language === 'bn'
              ? shouldAwardNow
                ? `সম্পন্ন! +${formatUnits(PLANNER_XP_REWARD)} XP (${nextTracker.plannerItemIds.length}/${PLANNER_DAILY_CAP})`
                : capReached && !alreadyAwardedToday
                  ? `সম্পন্ন (আজকের ${PLANNER_DAILY_CAP}টি XP সীমা পূর্ণ)`
                  : 'সম্পন্ন (আজকের XP আগেই নেওয়া হয়েছে)'
              : shouldAwardNow
                ? `Completed! +${formatUnits(PLANNER_XP_REWARD)} XP (${nextTracker.plannerItemIds.length}/${PLANNER_DAILY_CAP})`
                : capReached && !alreadyAwardedToday
                  ? `Completed (daily limit of ${PLANNER_DAILY_CAP} reached)`
                  : 'Completed (today’s XP already awarded)';
          queueMicrotask(() => onNotify(msg));
        }

        return applyDerivedStats(
          {
            ...prev,
            profile: nextProfile,
            dailyRewards: nextTracker,
            plannerItems: nextItems,
            activities: shouldAwardNow
              ? logActivity(
                  prev.activities,
                  prev.settings.language,
                  item.title,
                  `${item.time} · +${formatUnits(PLANNER_XP_REWARD)} XP`,
                  'routine',
                  PLANNER_XP_REWARD
                )
              : prev.activities,
          },
          todayISO,
          shouldAwardNow ? PLANNER_XP_REWARD : 0
        );
      });
    },
    [onNotify, onCloudXpAward]
  );

  const savePlannerItem = useCallback(
    (item: Omit<PlannerItem, 'id'> & { id?: string }) => {
      const todayISO = getTodayISO();
      setState((prev) => {
        const normalized = {
          ...item,
          xpReward: PLANNER_XP_REWARD,
        };
        const nextItems = item.id
          ? prev.plannerItems.map((p) => (p.id === item.id ? { ...p, ...normalized, id: p.id } : p))
          : [{ ...normalized, id: `p-${Date.now()}` }, ...prev.plannerItems];
        return applyDerivedStats({ ...prev, plannerItems: nextItems }, todayISO, 0);
      });
      if (onNotify) {
        onNotify(
          state.settings.language === 'bn'
            ? item.id
              ? 'আইটেম আপডেট হয়েছে'
              : 'নতুন আইটেম যোগ হয়েছে'
            : item.id
              ? 'Item updated'
              : 'Item added'
        );
      }
    },
    [onNotify, state.settings.language]
  );

  const deletePlannerItem = useCallback(
    (id: string) => {
      const todayISO = getTodayISO();
      setState((prev) =>
        applyDerivedStats(
          {
            ...prev,
            plannerItems: prev.plannerItems.filter((p) => p.id !== id),
            selectedFocusTaskId: prev.selectedFocusTaskId === id ? null : prev.selectedFocusTaskId,
          },
          todayISO,
          0
        )
      );
      if (onNotify) {
        onNotify(state.settings.language === 'bn' ? 'আইটেম মুছে ফেলা হয়েছে' : 'Item deleted');
      }
    },
    [onNotify, state.settings.language]
  );

  const toggleJoinEvent = useCallback((eventId: string) => {
    setState((prev) => {
      const ev = prev.events.find((e) => e.id === eventId);
      if (!ev) return prev;
      const nextJoined = !ev.joined;
      return {
        ...prev,
        events: prev.events.map((e) =>
          e.id === eventId
            ? {
                ...e,
                joined: nextJoined,
                participants: nextJoined ? 1 : 0,
              }
            : e
        ),
        activities: nextJoined
          ? logActivity(
              prev.activities,
              prev.settings.language,
              ev.title[prev.settings.language],
              prev.settings.language === 'bn' ? 'চ্যালেঞ্জে যুক্ত হয়েছেন' : 'Joined challenge',
              'event'
            )
          : prev.activities,
      };
    });
  }, []);

  // ===== 3. CHALLENGE: 0.5 XP, max 1/day =====
  const logEventProgress = useCallback(
    (eventId: string) => {
      setState((prev) => {
        const ev = prev.events.find((e) => e.id === eventId);
        if (!ev || ev.progress >= ev.target) return prev;
        const nextProgress = Math.min(ev.target, ev.progress + 1);
        const todayISO = getTodayISO();
        const tracker = ensureDailyTracker(prev.dailyRewards, todayISO);
        const canAwardXp = tracker.challengeCount < CHALLENGE_DAILY_CAP;
        const nextProfile = canAwardXp
          ? earnXp(prev.profile, CHALLENGE_XP_REWARD)
          : prev.profile;

        if (canAwardXp && onCloudXpAward) {
          queueMicrotask(() => onCloudXpAward('challenge', 'daily'));
        }

        if (onNotify) {
          const msg =
            prev.settings.language === 'bn'
              ? canAwardXp
                ? `চ্যালেঞ্জ অগ্রগতি যোগ! +${formatUnits(CHALLENGE_XP_REWARD)} XP`
                : 'অগ্রগতি যোগ (আজকের চ্যালেঞ্জ XP নেওয়া হয়েছে)'
              : canAwardXp
                ? `Progress logged! +${formatUnits(CHALLENGE_XP_REWARD)} XP`
                : 'Progress logged (daily challenge XP reached)';
          queueMicrotask(() => onNotify(msg));
        }

        return applyDerivedStats(
          {
            ...prev,
            profile: nextProfile,
            dailyRewards: canAwardXp
              ? { ...tracker, challengeCount: tracker.challengeCount + 1 }
              : tracker,
            events: prev.events.map((e) =>
              e.id === eventId ? { ...e, progress: nextProgress } : e
            ),
            activities: logActivity(
              prev.activities,
              prev.settings.language,
              ev.title[prev.settings.language],
              canAwardXp
                ? `${nextProgress}/${ev.target} ${ev.unit[prev.settings.language]} · +${formatUnits(CHALLENGE_XP_REWARD)} XP`
                : `${nextProgress}/${ev.target} ${ev.unit[prev.settings.language]}`,
              'event',
              canAwardXp ? CHALLENGE_XP_REWARD : undefined
            ),
          },
          todayISO,
          canAwardXp ? CHALLENGE_XP_REWARD : 0
        );
      });
    },
    [onNotify, onCloudXpAward]
  );

  const claimEventReward = useCallback(
    (eventId: string) => {
      setState((prev) => {
        const ev = prev.events.find((e) => e.id === eventId);
        if (!ev || ev.claimed || ev.progress < ev.target) return prev;
        const todayISO = getTodayISO();
        const tracker = ensureDailyTracker(prev.dailyRewards, todayISO);
        const canAwardXp = tracker.challengeCount < CHALLENGE_DAILY_CAP;
        const nextProfile = canAwardXp
          ? earnXp(prev.profile, CHALLENGE_XP_REWARD)
          : prev.profile;

        if (canAwardXp && onCloudXpAward) {
          queueMicrotask(() => onCloudXpAward('challenge', 'daily'));
        }

        if (onNotify) {
          const msg =
            prev.settings.language === 'bn'
              ? canAwardXp
                ? `চ্যালেঞ্জ সম্পন্ন! +${formatUnits(CHALLENGE_XP_REWARD)} XP`
                : 'চ্যালেঞ্জ সম্পন্ন ব্যাজ সংগৃহীত!'
              : canAwardXp
                ? `Challenge complete! +${formatUnits(CHALLENGE_XP_REWARD)} XP`
                : 'Challenge badge collected!';
          queueMicrotask(() => onNotify(msg));
        }

        return applyDerivedStats(
          {
            ...prev,
            profile: nextProfile,
            dailyRewards: canAwardXp
              ? { ...tracker, challengeCount: tracker.challengeCount + 1 }
              : tracker,
            events: prev.events.map((e) =>
              e.id === eventId ? { ...e, claimed: true } : e
            ),
            activities: logActivity(
              prev.activities,
              prev.settings.language,
              ev.title[prev.settings.language],
              canAwardXp ? `+${formatUnits(CHALLENGE_XP_REWARD)} XP` : 'Badge claimed',
              'event',
              canAwardXp ? CHALLENGE_XP_REWARD : undefined
            ),
          },
          todayISO,
          canAwardXp ? CHALLENGE_XP_REWARD : 0
        );
      });
    },
    [onNotify, onCloudXpAward]
  );

  // NO XP for expenses
  const addExpense = useCallback(
    (entry: Omit<ExpenseEntry, 'id'>) => {
      setState((prev) => ({
        ...prev,
        expenses: [{ ...entry, id: `ex-${Date.now()}` }, ...prev.expenses],
        activities: logActivity(
          prev.activities,
          prev.settings.language,
          entry.title,
          `৳${entry.amount.toLocaleString()}`,
          'expense'
        ),
      }));
      if (onNotify) {
        onNotify(state.settings.language === 'bn' ? 'লেনদেন যোগ হয়েছে' : 'Transaction added');
      }
    },
    [onNotify, state.settings.language]
  );

  const deleteExpense = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      expenses: prev.expenses.filter((e) => e.id !== id),
    }));
  }, []);

  // ===== 4. EXERCISE: 0.5 XP, max 1/day =====
  const addWorkout = useCallback(
    (entry: Omit<WorkoutEntry, 'id'>) => {
      setState((prev) => {
        const todayISO = getTodayISO();
        const tracker = ensureDailyTracker(prev.dailyRewards, todayISO);
        const canAwardXp = tracker.exerciseCount < EXERCISE_DAILY_CAP;
        const nextProfile = canAwardXp
          ? earnXp(prev.profile, EXERCISE_XP_REWARD)
          : prev.profile;

        if (canAwardXp && onCloudXpAward) {
          queueMicrotask(() => onCloudXpAward('exercise', 'daily'));
        }

        if (onNotify) {
          const msg =
            prev.settings.language === 'bn'
              ? canAwardXp
                ? `ব্যায়াম লগ হয়েছে (+${formatUnits(EXERCISE_XP_REWARD)} XP)`
                : 'ব্যায়াম লগ হয়েছে (আজকের XP সীমা পূর্ণ)'
              : canAwardXp
                ? `Workout logged (+${formatUnits(EXERCISE_XP_REWARD)} XP)`
                : 'Workout logged (daily XP limit reached)';
          queueMicrotask(() => onNotify(msg));
        }

        return applyDerivedStats(
          {
            ...prev,
            profile: nextProfile,
            dailyRewards: canAwardXp
              ? { ...tracker, exerciseCount: tracker.exerciseCount + 1 }
              : tracker,
            workouts: [{ ...entry, id: `w-${Date.now()}` }, ...prev.workouts],
            activities: logActivity(
              prev.activities,
              prev.settings.language,
              entry.title,
              canAwardXp
                ? `${entry.durationMinutes} min · ${entry.calories} kcal · +${formatUnits(EXERCISE_XP_REWARD)} XP`
                : `${entry.durationMinutes} min · ${entry.calories} kcal`,
              'exercise',
              canAwardXp ? EXERCISE_XP_REWARD : undefined
            ),
          },
          todayISO,
          canAwardXp ? EXERCISE_XP_REWARD : 0
        );
      });
    },
    [onNotify, onCloudXpAward]
  );

  const deleteWorkout = useCallback((id: string) => {
    const todayISO = getTodayISO();
    setState((prev) =>
      applyDerivedStats(
        {
          ...prev,
          workouts: prev.workouts.filter((w) => w.id !== id),
        },
        todayISO,
        0
      )
    );
  }, []);

  // Journal notes do not grant XP
  const addJournalNote = useCallback(
    (note: Omit<JournalNote, 'id' | 'date'>) => {
      const todayISO = getTodayISO();
      setState((prev) =>
        applyDerivedStats(
          {
            ...prev,
            journalNotes: [
              { ...note, id: `jn-${Date.now()}`, date: todayISO },
              ...prev.journalNotes,
            ],
            activities: logActivity(
              prev.activities,
              prev.settings.language,
              note.title,
              prev.settings.language === 'bn' ? 'রিফ্লেকশন নোট যোগ' : 'Added reflection note',
              'growth'
            ),
          },
          todayISO,
          0
        )
      );
      if (onNotify) {
        onNotify(state.settings.language === 'bn' ? 'নোট যোগ হয়েছে' : 'Reflection added');
      }
    },
    [onNotify, state.settings.language]
  );

  const deleteJournalNote = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      journalNotes: prev.journalNotes.filter((n) => n.id !== id),
    }));
  }, []);

  const markNotificationRead = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      notifications: prev.notifications.map((n) =>
        n.id === id ? { ...n, read: true } : n
      ),
    }));
  }, []);

  const markAllNotificationsRead = useCallback(() => {
    setState((prev) => ({
      ...prev,
      notifications: prev.notifications.map((n) => ({ ...n, read: true })),
    }));
  }, []);

  const clearNotifications = useCallback(() => {
    setState((prev) => ({ ...prev, notifications: [] }));
  }, []);

  const updateSettings = useCallback((patch: Partial<AppSettings>) => {
    setState((prev) => ({
      ...prev,
      settings: { ...prev.settings, ...patch },
    }));
  }, []);

  const updateDailyXpGoal = useCallback((dailyXpGoal: number) => {
    setState((prev) => ({
      ...prev,
      profile: { ...prev.profile, dailyXpGoal: Math.max(50, Math.round(dailyXpGoal)) },
    }));
  }, []);

  const addCustomCategory = useCallback(
    (name: string, color: string) => {
      const trimmed = name.trim();
      if (!trimmed) return;
      setState((prev) => ({
        ...prev,
        customCategories: [
          ...prev.customCategories,
          { id: `cat-${Date.now()}`, name: trimmed, color },
        ],
      }));
      if (onNotify) {
        onNotify(
          state.settings.language === 'bn'
            ? `"${trimmed}" ক্যাটাগরি যোগ হয়েছে`
            : `Category "${trimmed}" added`
        );
      }
    },
    [onNotify, state.settings.language]
  );

  const deleteCustomCategory = useCallback(
    (id: string) => {
      setState((prev) => ({
        ...prev,
        customCategories: prev.customCategories.filter((c) => c.id !== id),
        plannerItems: prev.plannerItems.map((item) =>
          item.category === id ? { ...item, category: 'personal' } : item
        ),
      }));
      if (onNotify) {
        onNotify(
          state.settings.language === 'bn'
            ? 'ক্যাটাগরি মুছে ফেলা হয়েছে'
            : 'Category deleted'
        );
      }
    },
    [onNotify, state.settings.language]
  );

  // ===== 5. WATER INTAKE (device-only storage; 0.25 XP once/day on goal within planner limit) =====
  const addWaterLog = useCallback(
    (amountMl: number) => {
      const safeAmount = Math.round(Number(amountMl) || 0);
      if (safeAmount <= 0 || safeAmount > 5000) return;

      setState((prev) => {
        const todayISO = getTodayISO();
        const water = normalizeWaterState(prev.water, todayISO);
        const now = new Date();
        const time = `${String(now.getHours()).padStart(2, '0')}:${String(
          now.getMinutes()
        ).padStart(2, '0')}`;
        const newEntry: WaterLogEntry = {
          id: `wl-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          amountMl: safeAmount,
          time,
          timestamp: now.getTime(),
        };
        const nextLogs = [...water.logs, newEntry];
        const prevTotal = getTodayWaterTotal(water.logs);
        const nextTotal = prevTotal + safeAmount;
        const nextHistory = { ...water.history, [todayISO]: nextTotal };

        const tracker = ensureDailyTracker(prev.dailyRewards, todayISO);
        const reachedGoal = nextTotal >= water.goalMl;
        const alreadyAwarded =
          water.awardedDates.includes(todayISO) ||
          tracker.plannerItemIds.includes(WATER_GOAL_ACTION_KEY);
        const capReached = tracker.plannerItemIds.length >= PLANNER_DAILY_CAP;
        const shouldAwardXp = reachedGoal && !alreadyAwarded && !capReached;

        const nextTracker = shouldAwardXp
          ? { ...tracker, plannerItemIds: [...tracker.plannerItemIds, WATER_GOAL_ACTION_KEY] }
          : tracker;
        const nextAwardedDates = shouldAwardXp
          ? [...water.awardedDates, todayISO].slice(-60)
          : water.awardedDates;
        const nextProfile = shouldAwardXp
          ? earnXp(prev.profile, PLANNER_XP_REWARD)
          : prev.profile;

        if (shouldAwardXp && onCloudXpAward) {
          queueMicrotask(() => onCloudXpAward('planner', WATER_GOAL_ACTION_KEY));
        }

        if (onNotify) {
          const lang = prev.settings.language;
          const msg = shouldAwardXp
            ? lang === 'bn'
              ? `দৈনিক পানির লক্ষ্য পূর্ণ! +${formatUnits(PLANNER_XP_REWARD)} XP (${nextTracker.plannerItemIds.length}/${PLANNER_DAILY_CAP})`
              : `Daily water goal reached! +${formatUnits(PLANNER_XP_REWARD)} XP (${nextTracker.plannerItemIds.length}/${PLANNER_DAILY_CAP})`
            : reachedGoal && prevTotal < water.goalMl && capReached && !alreadyAwarded
              ? lang === 'bn'
                ? `পানির লক্ষ্য পূর্ণ! (আজকের ${PLANNER_DAILY_CAP}টি XP সীমা পূর্ণ)`
                : `Water goal reached! (Daily limit of ${PLANNER_DAILY_CAP} reached)`
              : lang === 'bn'
                ? `+${safeAmount} মিলি পানি যোগ হয়েছে`
                : `Added +${safeAmount} ml water`;
          queueMicrotask(() => onNotify(msg));
        }

        return applyDerivedStats(
          {
            ...prev,
            profile: nextProfile,
            dailyRewards: nextTracker,
            water: {
              ...water,
              logs: nextLogs,
              history: nextHistory,
              awardedDates: nextAwardedDates,
            },
            activities: shouldAwardXp
              ? logActivity(
                  prev.activities,
                  prev.settings.language,
                  prev.settings.language === 'bn'
                    ? 'দৈনিক পানির লক্ষ্য সম্পন্ন'
                    : 'Daily water goal reached',
                  `${nextTotal}/${water.goalMl} ml · +${formatUnits(PLANNER_XP_REWARD)} XP`,
                  'routine',
                  PLANNER_XP_REWARD
                )
              : prev.activities,
          },
          todayISO,
          shouldAwardXp ? PLANNER_XP_REWARD : 0
        );
      });
    },
    [onNotify, onCloudXpAward]
  );

  const undoLastWaterLog = useCallback(() => {
    setState((prev) => {
      const todayISO = getTodayISO();
      const water = normalizeWaterState(prev.water, todayISO);
      if (water.logs.length === 0) return prev;
      const nextLogs = water.logs.slice(0, -1);
      const nextTotal = getTodayWaterTotal(nextLogs);
      const nextHistory = { ...water.history };
      if (nextTotal > 0) nextHistory[todayISO] = nextTotal;
      else delete nextHistory[todayISO];
      if (onNotify) {
        const lang = prev.settings.language;
        queueMicrotask(() =>
          onNotify(lang === 'bn' ? 'সর্বশেষ এন্ট্রি বাতিল করা হয়েছে' : 'Last water entry undone')
        );
      }
      return {
        ...prev,
        water: { ...water, logs: nextLogs, history: nextHistory },
      };
    });
  }, [onNotify]);

  const deleteWaterLog = useCallback((id: string) => {
    setState((prev) => {
      const todayISO = getTodayISO();
      const water = normalizeWaterState(prev.water, todayISO);
      const nextLogs = water.logs.filter((l) => l.id !== id);
      const nextTotal = getTodayWaterTotal(nextLogs);
      const nextHistory = { ...water.history };
      if (nextTotal > 0) nextHistory[todayISO] = nextTotal;
      else delete nextHistory[todayISO];
      return {
        ...prev,
        water: { ...water, logs: nextLogs, history: nextHistory },
      };
    });
  }, []);

  const updateWaterSettings = useCallback(
    (
      patch: Partial<
        Pick<
          WaterState,
          'goalMl' | 'glassSizeMl' | 'wakeTime' | 'sleepTime' | 'intervalMinutes' | 'notificationsEnabled'
        >
      >
    ) => {
      setState((prev) => {
        const todayISO = getTodayISO();
        const water = normalizeWaterState(prev.water, todayISO);
        const nextGoal =
          patch.goalMl !== undefined
            ? Math.max(250, Math.min(10000, Math.round(Number(patch.goalMl) || DEFAULT_WATER_GOAL_ML)))
            : water.goalMl;
        const nextGlass =
          patch.glassSizeMl !== undefined
            ? Math.max(50, Math.min(2000, Math.round(Number(patch.glassSizeMl) || DEFAULT_WATER_GLASS_ML)))
            : water.glassSizeMl;
        const nextInterval =
          patch.intervalMinutes !== undefined
            ? Math.max(15, Math.min(480, Math.round(Number(patch.intervalMinutes) || 120)))
            : water.intervalMinutes;
        return {
          ...prev,
          water: {
            ...water,
            goalMl: nextGoal,
            glassSizeMl: nextGlass,
            wakeTime: patch.wakeTime && /^\d{2}:\d{2}$/.test(patch.wakeTime) ? patch.wakeTime : water.wakeTime,
            sleepTime: patch.sleepTime && /^\d{2}:\d{2}$/.test(patch.sleepTime) ? patch.sleepTime : water.sleepTime,
            intervalMinutes: nextInterval,
            notificationsEnabled:
              patch.notificationsEnabled !== undefined
                ? patch.notificationsEnabled
                : water.notificationsEnabled,
          },
        };
      });
    },
    []
  );

  const setWaterReminders = useCallback((reminders: WaterReminder[]) => {
    setState((prev) => {
      const todayISO = getTodayISO();
      const water = normalizeWaterState(prev.water, todayISO);
      const unique = new Map<string, WaterReminder>();
      for (const r of reminders) {
        if (/^\d{2}:\d{2}$/.test(r.time)) {
          unique.set(r.time, {
            id: r.id || `wr-${r.time.replace(':', '')}-${Math.random().toString(36).slice(2, 5)}`,
            time: r.time,
            enabled: Boolean(r.enabled),
          });
        }
      }
      const sorted = Array.from(unique.values()).sort((a, b) => a.time.localeCompare(b.time));
      return {
        ...prev,
        water: { ...water, reminders: sorted },
      };
    });
  }, []);

  const addWaterReminder = useCallback((time: string) => {
    if (!/^\d{2}:\d{2}$/.test(time)) return;
    setState((prev) => {
      const todayISO = getTodayISO();
      const water = normalizeWaterState(prev.water, todayISO);
      if (water.reminders.some((r) => r.time === time)) return prev;
      const nextReminders = [
        ...water.reminders,
        { id: `wr-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`, time, enabled: true },
      ].sort((a, b) => a.time.localeCompare(b.time));
      return {
        ...prev,
        water: { ...water, reminders: nextReminders },
      };
    });
  }, []);

  const removeWaterReminder = useCallback((id: string) => {
    setState((prev) => {
      const todayISO = getTodayISO();
      const water = normalizeWaterState(prev.water, todayISO);
      return {
        ...prev,
        water: { ...water, reminders: water.reminders.filter((r) => r.id !== id) },
      };
    });
  }, []);

  const toggleWaterReminder = useCallback((id: string) => {
    setState((prev) => {
      const todayISO = getTodayISO();
      const water = normalizeWaterState(prev.water, todayISO);
      return {
        ...prev,
        water: {
          ...water,
          reminders: water.reminders.map((r) =>
            r.id === id ? { ...r, enabled: !r.enabled } : r
          ),
        },
      };
    });
  }, []);

  const markWaterReminderAlerted = useCallback((key: string) => {
    setState((prev) => {
      const todayISO = getTodayISO();
      const water = normalizeWaterState(prev.water, todayISO);
      if (water.alertedReminderKeys.includes(key)) return prev;
      return {
        ...prev,
        water: {
          ...water,
          alertedReminderKeys: [...water.alertedReminderKeys, key].slice(-64),
        },
      };
    });
  }, []);

  const dismissMissedWaterReminders = useCallback((keys: string[]) => {
    if (keys.length === 0) return;
    setState((prev) => {
      const todayISO = getTodayISO();
      const water = normalizeWaterState(prev.water, todayISO);
      const merged = Array.from(new Set([...water.dismissedMissedKeys, ...keys])).slice(-64);
      return {
        ...prev,
        water: { ...water, dismissedMissedKeys: merged },
      };
    });
  }, []);

  const mergeCloudEvents = useCallback((cloudEvents: CloudEventRecord[]) => {
    setState((prev) => {
      const localMap = new Map(prev.events.map((e) => [e.id, e]));
      const cloudIds = new Set(cloudEvents.map((e) => e.id));

      const mappedCloud = cloudEvents.map((ce) => {
        const existing = localMap.get(ce.id);
        return {
          id: ce.id,
          title: ce.title,
          description: ce.description,
          category: ce.category,
          participants: existing?.joined ? 1 : 0,
          daysLeft: ce.daysLeft,
          durationLabel: ce.durationLabel,
          xpReward: ce.xpReward,
          badgeTitle: ce.badgeTitle,
          joined: Boolean(existing?.joined),
          progress: existing ? Math.min(ce.target, Math.max(0, existing.progress)) : 0,
          target: ce.target,
          unit: ce.unit,
          claimed: Boolean(existing?.claimed),
          featured: ce.featured,
          imageUrl: ce.imageUrl || undefined,
          isCloud: true,
        };
      });

      // Keep built-in local events that were not replaced/deleted from cloud
      const keptLocal = prev.events.filter((e) => !e.isCloud && !cloudIds.has(e.id));

      return {
        ...prev,
        events: [...mappedCloud, ...keptLocal],
      };
    });
  }, []);

  const resetAllData = useCallback(() => {
    const lang = state.settings.language;
    const fresh = createInitialState(lang);
    try {
      localStorage.setItem(DEMO_CLEANUP_FLAG, '1');
      localStorage.setItem(STORAGE_KEY, JSON.stringify(fresh));
    } catch {
      // Ignore storage errors
    }
    setState(fresh);
    if (onNotify) {
      onNotify(lang === 'bn' ? 'সব ডেটা মুছে ফেলা হয়েছে' : 'All data has been reset');
    }
  }, [onNotify, state.settings.language]);

  return {
    state,
    setLanguage,
    toggleLanguage,
    toggleCheckIn,
    togglePlannerItem,
    savePlannerItem,
    deletePlannerItem,
    toggleJoinEvent,
    logEventProgress,
    claimEventReward,
    mergeCloudEvents,
    addExpense,
    deleteExpense,
    addWorkout,
    deleteWorkout,
    addJournalNote,
    deleteJournalNote,
    markNotificationRead,
    markAllNotificationsRead,
    clearNotifications,
    updateSettings,
    updateDailyXpGoal,
    addCustomCategory,
    deleteCustomCategory,
    addWaterLog,
    undoLastWaterLog,
    deleteWaterLog,
    updateWaterSettings,
    setWaterReminders,
    addWaterReminder,
    removeWaterReminder,
    toggleWaterReminder,
    markWaterReminderAlerted,
    dismissMissedWaterReminders,
    resetAllData,
  };
}
