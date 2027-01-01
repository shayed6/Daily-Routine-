import { addDaysISO } from '../data/translations';
import { WaterReminder, WaterState } from '../types/app';

function timeToMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map((v) => Number(v));
  if (!Number.isFinite(h) || !Number.isFinite(m)) return 0;
  return h * 60 + m;
}

function minutesToTime(totalMinutes: number): string {
  const normalized = ((Math.round(totalMinutes) % 1440) + 1440) % 1440;
  const h = Math.floor(normalized / 60);
  const m = normalized % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

/**
 * Generates an evenly spaced list of reminder times between wakeTime and sleepTime.
 * If sleepTime is earlier than wakeTime (e.g., night shift), treats sleep as next day.
 */
export function generateWaterSchedule(
  wakeTime: string,
  sleepTime: string,
  intervalMinutes: number
): WaterReminder[] {
  const step = Math.max(15, Math.min(480, Math.round(intervalMinutes || 120)));
  const start = timeToMinutes(wakeTime);
  let end = timeToMinutes(sleepTime);
  if (end <= start) {
    end += 1440;
  }

  const seen = new Set<string>();
  const reminders: WaterReminder[] = [];
  for (let t = start; t <= end && reminders.length < 32; t += step) {
    const label = minutesToTime(t);
    if (!seen.has(label)) {
      seen.add(label);
      reminders.push({
        id: `wr-${label.replace(':', '')}-${reminders.length}`,
        time: label,
        enabled: true,
      });
    }
  }
  return reminders.sort((a, b) => a.time.localeCompare(b.time));
}

export function getTodayWaterMl(water: WaterState): number {
  return water.logs.reduce((sum, entry) => sum + Math.max(0, Math.round(entry.amountMl)), 0);
}

/**
 * Calculates consecutive days (ending today if met today, else yesterday) where real intake >= goalMl.
 */
export function computeWaterGoalStreak(water: WaterState, todayISO: string): number {
  const goal = Math.max(1, water.goalMl);
  const todayTotal = getTodayWaterMl(water);
  const combinedHistory: Record<string, number> = {
    ...water.history,
    [todayISO]: todayTotal,
  };

  let streak = 0;
  const startOffset = todayTotal >= goal ? 0 : -1;
  for (let i = 0; i < 365; i += 1) {
    const dayISO = addDaysISO(todayISO, startOffset - i);
    const val = combinedHistory[dayISO] ?? 0;
    if (val >= goal) {
      streak += 1;
    } else {
      break;
    }
  }
  return streak;
}

export interface WaterDayPoint {
  dateISO: string;
  labelBn: string;
  labelEn: string;
  ml: number;
  metGoal: boolean;
}

export function buildLast7DaysWaterSeries(water: WaterState, todayISO: string): WaterDayPoint[] {
  const todayTotal = getTodayWaterMl(water);
  const goal = Math.max(1, water.goalMl);
  const points: WaterDayPoint[] = [];

  for (let i = 6; i >= 0; i -= 1) {
    const dateISO = addDaysISO(todayISO, -i);
    const d = new Date(`${dateISO}T12:00:00`);
    const ml = dateISO === todayISO ? todayTotal : Math.max(0, water.history[dateISO] ?? 0);
    points.push({
      dateISO,
      labelBn: d.toLocaleDateString('bn-BD', { weekday: 'short' }),
      labelEn: d.toLocaleDateString('en-US', { weekday: 'short' }),
      ml,
      metGoal: ml >= goal,
    });
  }
  return points;
}

/**
 * Returns enabled reminders scheduled earlier today that have not yet been covered
 * by a water log or dismissed by the user.
 */
export function getMissedWaterReminders(
  water: WaterState,
  todayISO: string,
  now: Date = new Date()
): WaterReminder[] {
  const nowMinutes = now.getHours() * 60 + now.getMinutes();
  const todayTotal = getTodayWaterMl(water);
  if (todayTotal >= water.goalMl) return [];

  const dismissed = new Set(water.dismissedMissedKeys ?? []);
  return water.reminders.filter((r) => {
    if (!r.enabled) return false;
    const key = `${todayISO}_${r.time}`;
    if (dismissed.has(key)) return false;
    const reminderMinutes = timeToMinutes(r.time);
    // Considered missed once at least 5 minutes have passed since the scheduled time
    if (nowMinutes < reminderMinutes + 5) return false;
    // If the user logged water within 45 minutes before or any time after this reminder, count it satisfied
    const coveredByLog = water.logs.some((log) => timeToMinutes(log.time) >= reminderMinutes - 45);
    return !coveredByLog;
  });
}
