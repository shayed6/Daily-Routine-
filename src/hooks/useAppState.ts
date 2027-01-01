import { useCallback, useEffect, useState } from 'react';
import { createInitialState } from '../data/initialState';
import { getCheckInWindowStatus, getTodayISO } from '../data/translations';
import { SyncedProgressPayload } from '../lib/firebase';
import {
  ActivityEntry,
  AppSettings,
  AppState,
  CHALLENGE_DAILY_CAP,
  CHALLENGE_XP_REWARD,
  CHECKIN_DAILY_CAP,
  CHECKIN_XP_REWARD,
  CheckInSlotId,
  CollectedTree,
  DailyRewardTracker,
  EXERCISE_DAILY_CAP,
  EXERCISE_XP_REWARD,
  ExpenseEntry,
  GardenPlot,
  JournalNote,
  LAND_COST_POINTS,
  LEVEL_XP_STEP_HUNDREDTHS,
  Language,
  MAX_GARDEN_PLOTS,
  MAX_WATERINGS_TO_GROW,
  PLANNER_DAILY_CAP,
  PLANNER_XP_REWARD,
  PlannerItem,
  TREE_CATALOG,
  TreeStage,
  WALLET_UNIT_VERSION,
  WATER_COIN_REWARD,
  WATER_COST_POINTS,
  WorkoutEntry,
  formatUnits,
} from '../types/app';

const STORAGE_KEY = 'daily_routine_app_state_v2';

function computeTreeStageFromWaterings(wateringsCount: number): TreeStage {
  if (wateringsCount >= MAX_WATERINGS_TO_GROW) return 'grown';
  if (wateringsCount >= 5) return 'blooming';
  if (wateringsCount >= 3) return 'sapling';
  if (wateringsCount >= 1) return 'sprout';
  return 'seed';
}

function getTreeSpecies(speciesId: string) {
  return TREE_CATALOG.find((t) => t.id === speciesId) ?? TREE_CATALOG[0];
}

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

// All XP, points, and coins are strictly integers in hundredths (1.00 = 100).
// Conversion: 1 XP = 0.25 point (4 XP hundredths = 1 point hundredth).
// XP is monotonic and NEVER spent.
function earnXpWithPoints(
  profile: AppState['profile'],
  xpGainHundredths: number
): { profile: AppState['profile']; pointsGained: number } {
  const prevTotal = Math.max(0, Math.round(profile.totalXpEarned));
  const safeGain = Math.max(0, Math.round(xpGainHundredths));
  const nextTotal = prevTotal + safeGain;
  // Carrying across totalXpEarned ensures 4 × 0.25 XP (25) = EXACTLY 0.25 pt (25)
  const pointsGained = Math.floor(nextTotal / 4) - Math.floor(prevTotal / 4);

  return {
    pointsGained,
    profile: {
      ...profile,
      totalXpEarned: nextTotal,
      level: Math.floor(nextTotal / LEVEL_XP_STEP_HUNDREDTHS) + 1,
      xp: nextTotal % LEVEL_XP_STEP_HUNDREDTHS,
      xpToNextLevel: LEVEL_XP_STEP_HUNDREDTHS,
      points: Math.max(0, Math.round(profile.points) + pointsGained),
      todayXpEarned: Math.max(0, Math.round(profile.todayXpEarned) + safeGain),
    },
  };
}

function updateTodayWeeklyStat(
  weeklyStats: AppState['weeklyStats'],
  xpDeltaHundredths: number,
  habitsPct?: number
): AppState['weeklyStats'] {
  if (!weeklyStats.length) return weeklyStats;
  const lastIdx = weeklyStats.length - 1;
  return weeklyStats.map((point, idx) =>
    idx === lastIdx
      ? {
          ...point,
          xp: Math.max(0, Math.round(point.xp) + Math.round(xpDeltaHundredths)),
          habits: habitsPct !== undefined ? Math.max(0, Math.min(100, habitsPct)) : point.habits,
        }
      : point
  );
}

function normalizeLoadedState(parsed: AppState): AppState {
  const todayISO = getTodayISO();
  const isV2 = parsed.walletUnitVersion === WALLET_UNIT_VERSION;
  const scale = isV2 ? 1 : 100;

  const rawTotal = Number(
    parsed.profile.totalXpEarned ?? (parsed.profile.level - 1) * 100 + parsed.profile.xp
  );
  const totalXpEarned = Math.max(0, Math.round((Number.isFinite(rawTotal) ? rawTotal : 0) * scale));
  const points = Math.max(0, Math.round((Number(parsed.profile.points) || 0) * scale));
  const coins = Math.max(0, Math.round((Number(parsed.profile.coins) || 0) * scale));
  const todayXpEarned = Math.max(0, Math.round((Number(parsed.profile.todayXpEarned) || 0) * scale));
  const dailyXpGoal = Math.max(100, Math.round((Number(parsed.profile.dailyXpGoal) || 500) * (isV2 ? 1 : 1)));

  // Enforce max 4 plots, fixed 50-point (5000 hundredths) land cost, and 7-watering trees
  const basePlots: GardenPlot[] = Array.isArray(parsed.plots) ? parsed.plots.slice(0, MAX_GARDEN_PLOTS) : [];
  while (basePlots.length < MAX_GARDEN_PLOTS) {
    const nextNum = basePlots.length + 1;
    basePlots.push({
      id: `plot-${nextNum}`,
      plotNumber: nextNum,
      owned: nextNum <= 2,
      landCostPoints: nextNum <= 2 ? 0 : LAND_COST_POINTS,
      tree: null,
    });
  }

  const normalizedPlots: GardenPlot[] = basePlots.map((p, idx) => ({
    id: p.id || `plot-${idx + 1}`,
    plotNumber: idx + 1,
    owned: Boolean(p.owned),
    landCostPoints: p.owned ? 0 : LAND_COST_POINTS,
    tree: p.tree
      ? (() => {
          const wateringsCount = Math.max(
            0,
            Math.min(
              MAX_WATERINGS_TO_GROW,
              typeof p.tree.wateringsCount === 'number'
                ? Math.round(p.tree.wateringsCount)
                : Math.round(((Number(p.tree.growthPoints) || 0) / 100) * MAX_WATERINGS_TO_GROW)
            )
          );
          return {
            speciesId: p.tree.speciesId,
            waterLevel: Math.max(0, Math.min(100, Math.round(p.tree.waterLevel || 50))),
            wateringsCount,
            growthPoints: Math.min(100, Math.round((wateringsCount / MAX_WATERINGS_TO_GROW) * 100)),
            lastWateredDate: p.tree.lastWateredDate,
            stage: computeTreeStageFromWaterings(wateringsCount),
            plantedAt: p.tree.plantedAt || todayISO,
          };
        })()
      : null,
  }));

  const activePlotValid = normalizedPlots.some((p) => p.id === parsed.activePlotId);

  return {
    ...parsed,
    walletUnitVersion: WALLET_UNIT_VERSION,
    profile: {
      ...parsed.profile,
      totalXpEarned,
      level: Math.floor(totalXpEarned / LEVEL_XP_STEP_HUNDREDTHS) + 1,
      xp: totalXpEarned % LEVEL_XP_STEP_HUNDREDTHS,
      xpToNextLevel: LEVEL_XP_STEP_HUNDREDTHS,
      points,
      coins,
      todayXpEarned,
      dailyXpGoal: isV2 ? dailyXpGoal : 500,
    },
    checkIns: parsed.checkIns.map((c) => ({
      ...c,
      xpReward: CHECKIN_XP_REWARD,
      pointsReward: 0,
    })),
    plannerItems: parsed.plannerItems.map((i) => ({
      ...i,
      xpReward: PLANNER_XP_REWARD,
      coinReward: 0,
      pointsReward: 0,
    })),
    events: parsed.events.map((e) => ({
      ...e,
      xpReward: CHALLENGE_XP_REWARD,
      coinReward: 0,
    })),
    plots: normalizedPlots,
    collectedTrees: Array.isArray(parsed.collectedTrees) ? parsed.collectedTrees : [],
    activePlotId: activePlotValid ? parsed.activePlotId : normalizedPlots[0].id,
    dailyRewards: ensureDailyTracker(parsed.dailyRewards, todayISO),
    weeklyStats: Array.isArray(parsed.weeklyStats)
      ? parsed.weeklyStats.map((w) => ({
          ...w,
          xp: Math.max(0, Math.round((Number(w.xp) || 0) * (isV2 ? 1 : 4))),
        }))
      : [],
    customCategories: Array.isArray(parsed.customCategories) ? parsed.customCategories : [],
  };
}

export function useAppState(onNotify?: (msg: string) => void) {
  const [state, setState] = useState<AppState>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as AppState;
        if (parsed && parsed.profile && Array.isArray(parsed.plots) && parsed.plots.length > 0) {
          return normalizeLoadedState(parsed);
        }
      }
    } catch {
      // Fallback to initial state if storage is unreadable
    }
    return createInitialState();
  });

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      document.documentElement.lang = state.settings.language;
    } catch {
      // Ignore quota errors gracefully
    }
  }, [state]);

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

  // ===== 1. CHECK-IN: 0.5 XP each, max 4/day (1 XP = 0.25 pt) =====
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

        const rewardResult = canAwardXp
          ? earnXpWithPoints(prev.profile, CHECKIN_XP_REWARD)
          : { profile: prev.profile, pointsGained: 0 };

        const todayItems = prev.plannerItems.filter((i) => i.date === todayISO);
        const doneCount =
          todayItems.filter((i) => i.completed).length +
          nextCheckIns.filter((c) => c.completed).length;
        const habitPct = Math.round(
          (doneCount / Math.max(1, todayItems.length + nextCheckIns.length)) * 100
        );

        if (onNotify) {
          onNotify(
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
                  : 'Check-in updated'
          );
        }

        return {
          ...prev,
          profile: rewardResult.profile,
          dailyRewards: nextTracker,
          checkIns: nextCheckIns,
          weeklyStats: updateTodayWeeklyStat(
            prev.weeklyStats,
            canAwardXp ? CHECKIN_XP_REWARD : 0,
            habitPct
          ),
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
        };
      });
    },
    [onNotify]
  );

  // ===== 2. PLANNER (task, routine, schedule, reminder): 0.25 XP, max 10/day total =====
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

        const rewardResult = shouldAwardNow
          ? earnXpWithPoints(prev.profile, PLANNER_XP_REWARD)
          : { profile: prev.profile, pointsGained: 0 };

        const todayItems = nextItems.filter((i) => i.date === todayISO);
        const doneCount =
          todayItems.filter((i) => i.completed).length +
          prev.checkIns.filter((c) => c.completed).length;
        const habitPct = Math.round(
          (doneCount / Math.max(1, todayItems.length + prev.checkIns.length)) * 100
        );

        if (onNotify && nextCompleted) {
          onNotify(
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
                  : 'Completed (today’s XP already awarded)'
          );
        }

        return {
          ...prev,
          profile: rewardResult.profile,
          dailyRewards: nextTracker,
          plannerItems: nextItems,
          weeklyStats: updateTodayWeeklyStat(
            prev.weeklyStats,
            shouldAwardNow ? PLANNER_XP_REWARD : 0,
            habitPct
          ),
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
        };
      });
    },
    [onNotify]
  );

  const savePlannerItem = useCallback(
    (item: Omit<PlannerItem, 'id'> & { id?: string }) => {
      setState((prev) => {
        const normalized = {
          ...item,
          xpReward: PLANNER_XP_REWARD,
          coinReward: 0,
          pointsReward: 0,
        };
        if (item.id) {
          return {
            ...prev,
            plannerItems: prev.plannerItems.map((p) =>
              p.id === item.id ? { ...p, ...normalized, id: p.id } : p
            ),
          };
        }
        const created: PlannerItem = {
          ...normalized,
          id: `p-${Date.now()}`,
        };
        return {
          ...prev,
          plannerItems: [created, ...prev.plannerItems],
        };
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
      setState((prev) => ({
        ...prev,
        plannerItems: prev.plannerItems.filter((p) => p.id !== id),
        selectedFocusTaskId: prev.selectedFocusTaskId === id ? null : prev.selectedFocusTaskId,
      }));
      if (onNotify) {
        onNotify(state.settings.language === 'bn' ? 'আইটেম মুছে ফেলা হয়েছে' : 'Item deleted');
      }
    },
    [onNotify, state.settings.language]
  );

  const setFocusTask = useCallback((id: string | null) => {
    setState((prev) => ({ ...prev, selectedFocusTaskId: id }));
  }, []);

  // Focus sessions & journals do not grant XP (strictly per XP rules)
  const completeFocusSession = useCallback(
    (minutes: number) => {
      setState((prev) => ({
        ...prev,
        activities: logActivity(
          prev.activities,
          prev.settings.language,
          prev.settings.language === 'bn' ? 'ফোকাস সেশন সম্পন্ন' : 'Focus session completed',
          `${minutes} ${prev.settings.language === 'bn' ? 'মিনিট' : 'min'}`,
          'growth'
        ),
      }));
      if (onNotify) {
        onNotify(
          state.settings.language === 'bn'
            ? 'ফোকাস সেশন সম্পন্ন!'
            : 'Focus session complete!'
        );
      }
    },
    [onNotify]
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
                participants: e.participants + (nextJoined ? 1 : -1),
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
        const rewardResult = canAwardXp
          ? earnXpWithPoints(prev.profile, CHALLENGE_XP_REWARD)
          : { profile: prev.profile, pointsGained: 0 };

        if (onNotify) {
          onNotify(
            prev.settings.language === 'bn'
              ? canAwardXp
                ? `চ্যালেঞ্জ অগ্রগতি যোগ! +${formatUnits(CHALLENGE_XP_REWARD)} XP`
                : 'অগ্রগতি যোগ (আজকের চ্যালেঞ্জ XP নেওয়া হয়েছে)'
              : canAwardXp
                ? `Progress logged! +${formatUnits(CHALLENGE_XP_REWARD)} XP`
                : 'Progress logged (daily challenge XP reached)'
          );
        }

        return {
          ...prev,
          profile: rewardResult.profile,
          dailyRewards: canAwardXp
            ? { ...tracker, challengeCount: tracker.challengeCount + 1 }
            : tracker,
          weeklyStats: updateTodayWeeklyStat(
            prev.weeklyStats,
            canAwardXp ? CHALLENGE_XP_REWARD : 0
          ),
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
        };
      });
    },
    [onNotify]
  );

  const claimEventReward = useCallback(
    (eventId: string) => {
      setState((prev) => {
        const ev = prev.events.find((e) => e.id === eventId);
        if (!ev || ev.claimed || ev.progress < ev.target) return prev;
        const todayISO = getTodayISO();
        const tracker = ensureDailyTracker(prev.dailyRewards, todayISO);
        const canAwardXp = tracker.challengeCount < CHALLENGE_DAILY_CAP;
        const rewardResult = canAwardXp
          ? earnXpWithPoints(prev.profile, CHALLENGE_XP_REWARD)
          : { profile: prev.profile, pointsGained: 0 };

        if (onNotify) {
          onNotify(
            prev.settings.language === 'bn'
              ? canAwardXp
                ? `চ্যালেঞ্জ সম্পন্ন! +${formatUnits(CHALLENGE_XP_REWARD)} XP`
                : 'চ্যালেঞ্জ সম্পন্ন ব্যাজ সংগৃহীত!'
              : canAwardXp
                ? `Challenge complete! +${formatUnits(CHALLENGE_XP_REWARD)} XP`
                : 'Challenge badge collected!'
          );
        }

        return {
          ...prev,
          profile: rewardResult.profile,
          dailyRewards: canAwardXp
            ? { ...tracker, challengeCount: tracker.challengeCount + 1 }
            : tracker,
          weeklyStats: updateTodayWeeklyStat(
            prev.weeklyStats,
            canAwardXp ? CHALLENGE_XP_REWARD : 0
          ),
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
        };
      });
    },
    [onNotify]
  );

  // ===== GARDEN ECONOMY (NO XP for any garden action) =====
  // Land: 50 points (max 4 plots)
  // Trees: from 20 points
  // Watering: 5 points, once/day/tree, grown after 7 waterings, gives coins = 50% of points spent (2.5)
  // Grown tree: Move to collection to free the land (NO selling / NO coins from selling)
  const selectPlot = useCallback((plotId: string) => {
    setState((prev) => ({ ...prev, activePlotId: plotId }));
  }, []);

  const buyLandPlot = useCallback(
    (plotId: string) => {
      setState((prev) => {
        const plot = prev.plots.find((p) => p.id === plotId);
        if (!plot || plot.owned) return prev;
        const ownedCount = prev.plots.filter((p) => p.owned).length;
        if (ownedCount >= MAX_GARDEN_PLOTS) return prev;

        if (prev.profile.points < LAND_COST_POINTS) {
          if (onNotify) {
            onNotify(
              prev.settings.language === 'bn'
                ? `জমি কিনতে ${formatUnits(LAND_COST_POINTS)} পয়েন্ট প্রয়োজন।`
                : `You need ${formatUnits(LAND_COST_POINTS)} points to buy this land.`
            );
          }
          return prev;
        }

        if (onNotify) {
          onNotify(
            prev.settings.language === 'bn'
              ? `প্লট #${plot.plotNumber} কেনা হয়েছে (-${formatUnits(LAND_COST_POINTS)} পয়েন্ট)!`
              : `Plot #${plot.plotNumber} purchased (-${formatUnits(LAND_COST_POINTS)} pts)!`
          );
        }

        return {
          ...prev,
          activePlotId: plotId,
          profile: {
            ...prev.profile,
            points: prev.profile.points - LAND_COST_POINTS,
          },
          plots: prev.plots.map((p) =>
            p.id === plotId ? { ...p, owned: true, landCostPoints: 0 } : p
          ),
          activities: logActivity(
            prev.activities,
            prev.settings.language,
            prev.settings.language === 'bn' ? 'নতুন জমি কেনা হয়েছে' : 'Purchased land plot',
            `#${plot.plotNumber} · -${formatUnits(LAND_COST_POINTS)} pts`,
            'garden'
          ),
        };
      });
    },
    [onNotify]
  );

  const plantTreeOnPlot = useCallback(
    (plotId: string, speciesId: string) => {
      setState((prev) => {
        const plot = prev.plots.find((p) => p.id === plotId);
        const species = getTreeSpecies(speciesId);
        if (!plot || !plot.owned || plot.tree) return prev;
        if (prev.profile.points < species.plantCostPoints) {
          if (onNotify) {
            onNotify(
              prev.settings.language === 'bn'
                ? `এই গাছ লাগাতে ${formatUnits(species.plantCostPoints)} পয়েন্ট প্রয়োজন।`
                : `Need ${formatUnits(species.plantCostPoints)} points to plant this tree.`
            );
          }
          return prev;
        }

        if (onNotify) {
          onNotify(
            prev.settings.language === 'bn'
              ? `${species.name.bn} লাগানো হয়েছে (-${formatUnits(species.plantCostPoints)} পয়েন্ট)!`
              : `Planted ${species.name.en} (-${formatUnits(species.plantCostPoints)} pts)!`
          );
        }

        return {
          ...prev,
          activePlotId: plotId,
          profile: {
            ...prev.profile,
            points: prev.profile.points - species.plantCostPoints,
          },
          plots: prev.plots.map((p) =>
            p.id === plotId
              ? {
                  ...p,
                  tree: {
                    speciesId: species.id,
                    waterLevel: 25,
                    wateringsCount: 0,
                    growthPoints: 0,
                    stage: 'seed',
                    plantedAt: getTodayISO(),
                  },
                }
              : p
          ),
          activities: logActivity(
            prev.activities,
            prev.settings.language,
            species.name[prev.settings.language],
            `Plot #${plot.plotNumber} · -${formatUnits(species.plantCostPoints)} pts`,
            'garden'
          ),
        };
      });
    },
    [onNotify]
  );

  const waterPlot = useCallback(
    (plotId: string) => {
      setState((prev) => {
        const todayISO = getTodayISO();
        const plot = prev.plots.find((p) => p.id === plotId);
        if (!plot || !plot.owned || !plot.tree) return prev;

        if (plot.tree.wateringsCount >= MAX_WATERINGS_TO_GROW) {
          if (onNotify) {
            onNotify(
              prev.settings.language === 'bn'
                ? 'গাছটি সম্পূর্ণ বড় হয়েছে — সংগ্রহে রাখুন!'
                : 'This tree is fully grown — move it to your collection!'
            );
          }
          return prev;
        }

        if (plot.tree.lastWateredDate === todayISO) {
          if (onNotify) {
            onNotify(
              prev.settings.language === 'bn'
                ? 'এই গাছে আজ ইতিমধ্যেই পানি দেওয়া হয়েছে। আগামীকাল আবার দিন।'
                : 'Already watered today. Water again tomorrow!'
            );
          }
          return prev;
        }

        if (prev.profile.points < WATER_COST_POINTS) {
          if (onNotify) {
            onNotify(
              prev.settings.language === 'bn'
                ? `পানি দিতে ${formatUnits(WATER_COST_POINTS)} পয়েন্ট প্রয়োজন।`
                : `Need ${formatUnits(WATER_COST_POINTS)} points to water.`
            );
          }
          return prev;
        }

        const species = getTreeSpecies(plot.tree.speciesId);
        const nextWaterings = Math.min(MAX_WATERINGS_TO_GROW, plot.tree.wateringsCount + 1);
        const nextGrowth = Math.min(100, Math.round((nextWaterings / MAX_WATERINGS_TO_GROW) * 100));
        const nextWaterLevel = Math.min(100, Math.round(25 + (nextWaterings / MAX_WATERINGS_TO_GROW) * 75));
        const nextStage = computeTreeStageFromWaterings(nextWaterings);

        if (onNotify) {
          onNotify(
            prev.settings.language === 'bn'
              ? `পানি দেওয়া হয়েছে (-${formatUnits(WATER_COST_POINTS)} পয়েন্ট · +${formatUnits(WATER_COIN_REWARD)} কয়েন) · ${nextWaterings}/${MAX_WATERINGS_TO_GROW}`
              : `Watered (-${formatUnits(WATER_COST_POINTS)} pts · +${formatUnits(WATER_COIN_REWARD)} coins) · ${nextWaterings}/${MAX_WATERINGS_TO_GROW}`
          );
        }

        return {
          ...prev,
          profile: {
            ...prev.profile,
            points: prev.profile.points - WATER_COST_POINTS,
            coins: prev.profile.coins + WATER_COIN_REWARD,
          },
          plots: prev.plots.map((p) =>
            p.id === plotId && p.tree
              ? {
                  ...p,
                  tree: {
                    ...p.tree,
                    waterLevel: nextWaterLevel,
                    wateringsCount: nextWaterings,
                    growthPoints: nextGrowth,
                    lastWateredDate: todayISO,
                    stage: nextStage,
                  },
                }
              : p
          ),
          activities: logActivity(
            prev.activities,
            prev.settings.language,
            prev.settings.language === 'bn' ? 'গাছে পানি দেওয়া হয়েছে' : 'Watered tree',
            `${species.name[prev.settings.language]} · -${formatUnits(WATER_COST_POINTS)} pts · +${formatUnits(WATER_COIN_REWARD)} coins (${nextWaterings}/${MAX_WATERINGS_TO_GROW})`,
            'garden'
          ),
        };
      });
    },
    [onNotify]
  );

  const collectGrownTree = useCallback(
    (plotId: string) => {
      setState((prev) => {
        const plot = prev.plots.find((p) => p.id === plotId);
        if (!plot || !plot.owned || !plot.tree || plot.tree.wateringsCount < MAX_WATERINGS_TO_GROW) {
          return prev;
        }
        const species = getTreeSpecies(plot.tree.speciesId);
        const collected: CollectedTree = {
          id: `col-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          speciesId: species.id,
          plantedAt: plot.tree.plantedAt,
          collectedAt: getTodayISO(),
        };

        if (onNotify) {
          onNotify(
            prev.settings.language === 'bn'
              ? `${species.name.bn} সংগ্রহে রাখা হয়েছে — জমিটি এখন খালি!`
              : `Moved ${species.name.en} to your collection — plot is now free!`
          );
        }

        return {
          ...prev,
          collectedTrees: [collected, ...prev.collectedTrees].slice(0, 200),
          plots: prev.plots.map((p) => (p.id === plotId ? { ...p, tree: null } : p)),
          activities: logActivity(
            prev.activities,
            prev.settings.language,
            prev.settings.language === 'bn' ? 'গাছ সংগ্রহে রাখা হয়েছে' : 'Moved tree to collection',
            `${species.name[prev.settings.language]} · Plot #${plot.plotNumber}`,
            'garden'
          ),
        };
      });
    },
    [onNotify]
  );

  // Apply cloud-synced progress (ONLY garden, collected trees, coins, points, XP, level, streak)
  const applyCloudSync = useCallback((payload: SyncedProgressPayload) => {
    setState((prev) => {
      const total = Math.max(0, Math.round(payload.totalXpEarned));
      return {
        ...prev,
        walletUnitVersion: WALLET_UNIT_VERSION,
        profile: {
          ...prev.profile,
          totalXpEarned: total,
          level: Math.floor(total / LEVEL_XP_STEP_HUNDREDTHS) + 1,
          xp: total % LEVEL_XP_STEP_HUNDREDTHS,
          xpToNextLevel: LEVEL_XP_STEP_HUNDREDTHS,
          points: Math.max(0, Math.round(payload.points)),
          coins: Math.max(0, Math.round(payload.coins)),
          streakDays: Math.max(0, Math.floor(payload.streakDays)),
        },
        plots: payload.plots.length > 0 ? payload.plots.slice(0, MAX_GARDEN_PLOTS) : prev.plots,
        collectedTrees: Array.isArray(payload.collectedTrees)
          ? payload.collectedTrees
          : prev.collectedTrees,
        activePlotId: payload.activePlotId || prev.activePlotId,
        settings: { ...prev.settings, lastSyncedAt: new Date().toISOString() },
      };
    });
  }, []);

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
        onNotify(state.settings.language === 'bn' ? 'লেনদেন সংরক্ষিত হয়েছে' : 'Transaction saved');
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
        const rewardResult = canAwardXp
          ? earnXpWithPoints(prev.profile, EXERCISE_XP_REWARD)
          : { profile: prev.profile, pointsGained: 0 };

        if (onNotify) {
          onNotify(
            prev.settings.language === 'bn'
              ? canAwardXp
                ? `ব্যায়াম লগ হয়েছে (+${formatUnits(EXERCISE_XP_REWARD)} XP)`
                : 'ব্যায়াম লগ হয়েছে (আজকের XP সীমা পূর্ণ)'
              : canAwardXp
                ? `Workout logged (+${formatUnits(EXERCISE_XP_REWARD)} XP)`
                : 'Workout logged (daily XP limit reached)'
          );
        }

        return {
          ...prev,
          profile: rewardResult.profile,
          dailyRewards: canAwardXp
            ? { ...tracker, exerciseCount: tracker.exerciseCount + 1 }
            : tracker,
          weeklyStats: updateTodayWeeklyStat(
            prev.weeklyStats,
            canAwardXp ? EXERCISE_XP_REWARD : 0
          ),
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
        };
      });
    },
    [onNotify]
  );

  const deleteWorkout = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      workouts: prev.workouts.filter((w) => w.id !== id),
    }));
  }, []);

  // Journal notes do not grant XP (strictly per XP rules)
  const addJournalNote = useCallback(
    (note: Omit<JournalNote, 'id' | 'date'>) => {
      setState((prev) => ({
        ...prev,
        journalNotes: [
          { ...note, id: `jn-${Date.now()}`, date: getTodayISO() },
          ...prev.journalNotes,
        ],
        activities: logActivity(
          prev.activities,
          prev.settings.language,
          note.title,
          prev.settings.language === 'bn' ? 'রিফ্লেকশন নোট যোগ' : 'Added reflection note',
          'growth'
        ),
      }));
      if (onNotify) {
        onNotify(state.settings.language === 'bn' ? 'নোট সংরক্ষিত হয়েছে' : 'Reflection saved');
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

  const syncBackupTimestamp = useCallback(() => {
    setState((prev) => ({
      ...prev,
      settings: { ...prev.settings, lastSyncedAt: new Date().toISOString() },
    }));
    if (onNotify) {
      onNotify(state.settings.language === 'bn' ? 'ডেটা লোকাল সিঙ্ক সম্পন্ন' : 'Local backup synced');
    }
  }, [onNotify, state.settings.language]);

  const exportBackupJSON = useCallback(() => {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `daily-routine-backup-${getTodayISO()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    if (onNotify) {
      onNotify(state.settings.language === 'bn' ? 'ব্যাকআপ ফাইল ডাউনলোড হয়েছে' : 'Backup file downloaded');
    }
  }, [onNotify, state]);

  const importBackupJSON = useCallback(
    (jsonText: string) => {
      try {
        const parsed = JSON.parse(jsonText) as AppState;
        if (parsed && parsed.profile && Array.isArray(parsed.plannerItems)) {
          setState(normalizeLoadedState(parsed));
          if (onNotify) {
            onNotify(state.settings.language === 'bn' ? 'ব্যাকআপ সফলভাবে রিস্টোর হয়েছে' : 'Backup restored successfully');
          }
          return true;
        }
      } catch {
        // invalid json
      }
      if (onNotify) {
        onNotify(state.settings.language === 'bn' ? 'অবৈধ ব্যাকআপ ফাইল' : 'Invalid backup file');
      }
      return false;
    },
    [onNotify, state.settings.language]
  );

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

  const resetDemoData = useCallback(() => {
    const fresh = createInitialState();
    setState(fresh);
    if (onNotify) {
      onNotify(fresh.settings.language === 'bn' ? 'প্রাথমিক ডেটা ফিরিয়ে আনা হয়েছে' : 'Default data restored');
    }
  }, [onNotify]);

  return {
    state,
    setLanguage,
    toggleLanguage,
    toggleCheckIn,
    togglePlannerItem,
    savePlannerItem,
    deletePlannerItem,
    setFocusTask,
    completeFocusSession,
    toggleJoinEvent,
    logEventProgress,
    claimEventReward,
    selectPlot,
    buyLandPlot,
    plantTreeOnPlot,
    waterPlot,
    collectGrownTree,
    applyCloudSync,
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
    syncBackupTimestamp,
    exportBackupJSON,
    importBackupJSON,
    addCustomCategory,
    deleteCustomCategory,
    resetDemoData,
  };
}
