import { addDaysISO, getTodayISO } from '../data/translations';
import { AppState, DailyProgressPoint, Language } from '../types/app';

const DAY_KEYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'] as const;
const DAY_LABELS_BN = ['রবি', 'সোম', 'মঙ্গল', 'বুধ', 'বৃহ', 'শুক্র', 'শনি'] as const;
const DAY_LABELS_EN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

export interface DailyHistoryEntry {
  xp: number; // integer hundredths
  habits: number; // 0..100 completion %
}

export function computeTodayCompletionPct(
  plannerItems: AppState['plannerItems'],
  checkIns: AppState['checkIns'],
  todayISO: string = getTodayISO()
): number {
  const todayItems = plannerItems.filter((i) => i.date === todayISO);
  const donePlanner = todayItems.filter((i) => i.completed).length;
  const doneCheckIns = checkIns.filter((c) => c.completed).length;
  const totalUnits = todayItems.length + checkIns.length;
  if (totalUnits === 0) return 0;
  if (donePlanner === 0 && doneCheckIns === 0) return 0;
  return Math.round(((donePlanner + doneCheckIns) / totalUnits) * 100);
}

export function buildLastNDaysSeries(
  dailyHistory: Record<string, DailyHistoryEntry> | undefined,
  days: number,
  todayISO: string = getTodayISO(),
  todayLive?: DailyHistoryEntry
): (DailyProgressPoint & { dateISO: string })[] {
  const history = dailyHistory ?? {};
  const result: (DailyProgressPoint & { dateISO: string })[] = [];

  for (let offset = -(days - 1); offset <= 0; offset++) {
    const dateISO = addDaysISO(todayISO, offset);
    const d = new Date(dateISO + 'T12:00:00');
    const dow = d.getDay();
    const stored = history[dateISO];
    const isToday = offset === 0;
    const xp = isToday && todayLive ? Math.max(stored?.xp ?? 0, todayLive.xp) : stored?.xp ?? 0;
    const habits =
      isToday && todayLive
        ? todayLive.habits
        : stored?.habits ?? 0;

    result.push({
      dateISO,
      dayKey: DAY_KEYS[dow],
      labelBn: DAY_LABELS_BN[dow],
      labelEn: DAY_LABELS_EN[dow],
      xp: Math.max(0, Math.round(xp)),
      habits: Math.max(0, Math.min(100, Math.round(habits))),
    });
  }

  return result;
}

export function buildMonthlySeries(
  dailyHistory: Record<string, DailyHistoryEntry> | undefined,
  lang: Language,
  todayISO: string = getTodayISO(),
  todayLive?: DailyHistoryEntry
): { label: string; xp: number; habits: number }[] {
  const days = buildLastNDaysSeries(dailyHistory, 28, todayISO, todayLive);
  const weeks: { label: string; xp: number; habits: number }[] = [];

  for (let w = 0; w < 4; w++) {
    const slice = days.slice(w * 7, (w + 1) * 7);
    const xpSumHundredths = slice.reduce((sum, d) => sum + d.xp, 0);
    const activeDays = slice.filter((d) => d.habits > 0 || d.xp > 0);
    const avgHabits =
      activeDays.length > 0
        ? Math.round(slice.reduce((sum, d) => sum + d.habits, 0) / 7)
        : 0;
    weeks.push({
      label: lang === 'bn' ? `সপ্তাহ ${w + 1}` : `W${w + 1}`,
      xp: Math.round(xpSumHundredths) / 100,
      habits: avgHabits,
    });
  }

  return weeks;
}

export function computeStreaks(
  dailyHistory: Record<string, DailyHistoryEntry> | undefined,
  todayISO: string = getTodayISO()
): { streakDays: number; bestStreak: number } {
  const history = dailyHistory ?? {};
  const isActive = (iso: string) => {
    const e = history[iso];
    return Boolean(e && (e.xp > 0 || e.habits > 0));
  };

  // Current streak: count backwards from today, or from yesterday if today has no activity yet
  let streakDays = 0;
  let cursor = isActive(todayISO) ? todayISO : addDaysISO(todayISO, -1);
  while (isActive(cursor)) {
    streakDays += 1;
    cursor = addDaysISO(cursor, -1);
  }

  // Best streak across all recorded active days
  const activeDates = Object.keys(history)
    .filter((iso) => isActive(iso))
    .sort();
  let bestStreak = 0;
  let run = 0;
  let prevISO: string | null = null;

  for (const iso of activeDates) {
    if (prevISO && addDaysISO(prevISO, 1) === iso) {
      run += 1;
    } else {
      run = 1;
    }
    if (run > bestStreak) bestStreak = run;
    prevISO = iso;
  }

  return { streakDays, bestStreak: Math.max(bestStreak, streakDays) };
}
