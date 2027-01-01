export type Language = 'bn' | 'en';

export type MainTab = 'home' | 'planner' | 'events' | 'profile';

export type SubView =
  | null
  | 'expenses'
  | 'exercise'
  | 'growth'
  | 'water'
  | 'leaderboard'
  | 'admin'
  | 'notifications'
  | 'settings'
  | 'privacy';

export type CheckInSlotId = 'morning' | 'noon' | 'afternoon' | 'night';

export type CheckInWindowStatus = 'active' | 'locked' | 'past';

export type PlannerSection = 'schedule' | 'tasks' | 'routines' | 'reminders';

export type EventCategory = 'all' | 'health' | 'focus' | 'learning' | 'community';

export interface BilingualText {
  bn: string;
  en: string;
}

export interface CheckInSlot {
  id: CheckInSlotId;
  timeRange: string;
  startHour: number;
  endHour: number;
  completed: boolean;
  moodNote?: string;
  completedAt?: string;
  xpReward: number;
}

export interface PlannerItem {
  id: string;
  title: string;
  note?: string;
  section: PlannerSection;
  date: string; // YYYY-MM-DD
  time: string; // HH:mm
  durationMinutes?: number;
  category: string;
  priority: 'low' | 'medium' | 'high';
  completed: boolean;
  repeatMode?: 'none' | 'daily' | 'weekly';
  reminder?: boolean;
  repeatDays?: string[];
  xpAwardedDates?: string[];
  xpReward: number;
  slot?: CheckInSlotId;
}

export interface EventItem {
  id: string;
  title: BilingualText;
  description: BilingualText;
  category: Exclude<EventCategory, 'all'>;
  participants: number;
  daysLeft: number;
  durationLabel: BilingualText;
  xpReward: number;
  badgeTitle: BilingualText;
  joined: boolean;
  progress: number;
  target: number;
  unit: BilingualText;
  claimed: boolean;
  featured?: boolean;
  imageUrl?: string;
  isCloud?: boolean;
}

export interface ExpenseEntry {
  id: string;
  title: string;
  amount: number;
  type: 'expense' | 'income';
  category: 'food' | 'transport' | 'bills' | 'health' | 'shopping' | 'salary' | 'other';
  date: string;
  note?: string;
}

export interface RoutePoint {
  lat: number;
  lng: number;
  ts: number; // ms epoch
  accuracy?: number;
}

export interface WorkoutEntry {
  id: string;
  title: string;
  type: 'walk' | 'run' | 'cycle' | 'yoga' | 'strength';
  durationMinutes: number;
  calories: number;
  distanceKm?: number;
  avgSpeedKmh?: number;
  durationSeconds?: number;
  route?: RoutePoint[];
  date: string;
  time: string;
}

export interface WaterReminder {
  id: string;
  time: string; // HH:mm
  enabled: boolean;
}

export interface WaterLogEntry {
  id: string;
  amountMl: number;
  time: string; // HH:mm
  timestamp: number; // ms epoch
}

export interface WaterState {
  todayDate: string; // YYYY-MM-DD (local date for midnight reset)
  goalMl: number; // default 2000
  glassSizeMl: number; // default 250
  wakeTime: string; // HH:mm default 07:00
  sleepTime: string; // HH:mm default 23:00
  intervalMinutes: number; // default 120
  reminders: WaterReminder[];
  logs: WaterLogEntry[];
  history: Record<string, number>; // YYYY-MM-DD -> total ml consumed
  awardedDates: string[]; // dates when 0.25 XP goal reward was awarded
  notificationsEnabled: boolean;
  alertedReminderKeys: string[]; // `${date}_${time}` already notified today
  dismissedMissedKeys: string[]; // `${date}_${time}` dismissed from in-app alert banner
}

export interface DailyRewardTracker {
  date: string; // YYYY-MM-DD
  checkInSlots: CheckInSlotId[]; // max 4/day (0.5 XP each)
  plannerItemIds: string[]; // max 10/day total (0.25 XP each)
  exerciseCount: number; // max 1/day (0.5 XP)
  challengeCount: number; // max 1/day (0.5 XP)
}

export interface BadgeItem {
  id: string;
  title: BilingualText;
  description: BilingualText;
  unlocked: boolean;
  earnedDate?: string;
  icon: 'flame' | 'award' | 'sprout' | 'target' | 'heart' | 'book';
}

export interface ActivityEntry {
  id: string;
  title: string;
  detail: string;
  timestamp: string;
  type: 'routine' | 'checkin' | 'event' | 'expense' | 'exercise' | 'growth';
  xpDelta?: number;
}

export interface JournalNote {
  id: string;
  title: string;
  content: string;
  pillar: 'discipline' | 'health' | 'focus' | 'learning' | 'finance';
  date: string;
}

export interface NotificationItem {
  id: string;
  title: BilingualText;
  body: BilingualText;
  time: BilingualText;
  read: boolean;
  type: 'reminder' | 'reward' | 'event';
}

export interface UserProfile {
  name: string;
  handle: string;
  email: string;
  bio: BilingualText;
  level: number;
  xp: number; // Integer hundredths within the current 100-XP level (0..9999)
  xpToNextLevel: number; // Integer hundredths (10000 = 100 XP)
  totalXpEarned: number; // Lifetime XP in integer hundredths (monotonic; 100 XP = 1 level)
  streakDays: number;
  bestStreak: number;
  dailyXpGoal: number; // Integer hundredths
  todayXpEarned: number; // Integer hundredths
}

export interface DailyProgressPoint {
  dayKey: string;
  labelBn: string;
  labelEn: string;
  xp: number; // Integer hundredths
  habits: number; // completion percentage 0..100
}

export interface AppSettings {
  language: Language;
  morningReminder: boolean;
  noonReminder: boolean;
  afternoonReminder: boolean;
  nightReminder: boolean;
  quietHours: string;
  monthlyBudget: number;
  lastSyncedAt: string;
}

export interface AppState {
  walletUnitVersion: number; // 2 = integer hundredths economy
  profile: UserProfile;
  settings: AppSettings;
  checkIns: CheckInSlot[];
  plannerItems: PlannerItem[];
  events: EventItem[];
  expenses: ExpenseEntry[];
  workouts: WorkoutEntry[];
  dailyRewards: DailyRewardTracker;
  dailyHistory?: Record<string, { xp: number; habits: number }>;
  weeklyStats: DailyProgressPoint[];
  badges: BadgeItem[];
  activities: ActivityEntry[];
  journalNotes: JournalNote[];
  notifications: NotificationItem[];
  customCategories: CustomCategory[];
  selectedFocusTaskId: string | null;
  water?: WaterState;
}

export interface CustomCategory {
  id: string;
  name: string;
  color: string;
}

export const CATEGORY_COLOR_SWATCHES = [
  '#18A66A',
  '#2468C9',
  '#123B70',
  '#0D9488',
  '#D97706',
  '#DC2626',
  '#7C3AED',
  '#DB2777',
] as const;

// XP stored strictly as integers in hundredths (1.00 = 100 units; 100 XP = 1 level)
export const XP_SCALE = 100;
export const WALLET_UNIT_VERSION = 2;
export const LEVEL_XP_STEP = 100; // display units (100 XP per level)
export const LEVEL_XP_STEP_HUNDREDTHS = LEVEL_XP_STEP * XP_SCALE; // 10000

// Fixed XP rewards (integer hundredths) and daily limits
export const CHECKIN_XP_REWARD = 50; // 0.5 XP
export const CHECKIN_DAILY_CAP = 4;
export const PLANNER_XP_REWARD = 25; // 0.25 XP
export const PLANNER_DAILY_CAP = 10; // across task, routine, schedule, reminder total
export const EXERCISE_XP_REWARD = 50; // 0.5 XP
export const EXERCISE_DAILY_CAP = 1;
export const CHALLENGE_XP_REWARD = 50; // 0.5 XP
export const CHALLENGE_DAILY_CAP = 1;
export const WATER_GOAL_ACTION_KEY = 'water_goal';
export const DEFAULT_WATER_GOAL_ML = 2000;
export const DEFAULT_WATER_GLASS_ML = 250;

export function formatUnits(hundredths: number): string {
  const safe = Math.round(Number.isFinite(hundredths) ? hundredths : 0);
  const sign = safe < 0 ? '-' : '';
  const abs = Math.abs(safe);
  const whole = Math.floor(abs / XP_SCALE);
  const frac = abs % XP_SCALE;
  if (frac === 0) return `${sign}${whole}`;
  const fracStr = String(frac).padStart(2, '0').replace(/0+$/, '');
  return `${sign}${whole}.${fracStr}`;
}

export function xpHundredthsToDisplay(hundredths: number): number {
  return Math.round(Number.isFinite(hundredths) ? hundredths : 0) / XP_SCALE;
}

export const ASSETS = {
  featuredBanner: '/src/assets/images/featured_event_banner_1798785264953.jpg',
  focusBanner: '/src/assets/images/challenge_focus_banner_1798785264300.jpg',
  heroCottage: '/src/assets/images/hero_garden_cottage_1798786299417.jpg',
  companionCat: '/src/assets/images/cute_companion_cat_1798786299798.jpg',
} as const;

export const COMPANION_PETS = [
  { id: 'cat', src: '/src/assets/images/cute_companion_cat_1798786299798.jpg', name: { bn: 'বিড়াল', en: 'Cat' } },
  { id: 'rabbit', src: '/src/assets/images/companion_rabbit_1798810904925.jpg', name: { bn: 'খরগোশ', en: 'Rabbit' } },
  { id: 'dog', src: '/src/assets/images/companion_dog_1798810905477.jpg', name: { bn: 'কুকুর', en: 'Dog' } },
  { id: 'cow', src: '/src/assets/images/companion_cow_1798810905923.jpg', name: { bn: 'গরু', en: 'Cow' } },
  { id: 'goat', src: '/src/assets/images/companion_goat_1798810906797.jpg', name: { bn: 'ছাগল', en: 'Goat' } },
  { id: 'turtle', src: '/src/assets/images/companion_turtle_1798810907100.jpg', name: { bn: 'কচ্ছপ', en: 'Turtle' } },
  { id: 'fish', src: '/src/assets/images/companion_fish_1798810908419.jpg', name: { bn: 'মাছ', en: 'Fish' } },
] as const;

export const HERO_SCENES = [
  {
    id: 'garden_cottage',
    src: '/src/assets/images/hero_garden_cottage_1798786299417.jpg',
    label: { bn: 'বাগানের কুটির', en: 'Garden Cottage' },
    cropBorder: false,
  },
  {
    id: 'sunrise_meadow',
    src: '/src/assets/images/hero_sunrise_meadow_1798814359981.jpg',
    label: { bn: 'ভোরের প্রান্তর', en: 'Sunrise Meadow' },
    cropBorder: true,
  },
  {
    id: 'lakeside_sunset',
    src: '/src/assets/images/hero_lakeside_sunset_1798814361408.jpg',
    label: { bn: 'হ্রদের গোধূলি', en: 'Lakeside Sunset' },
    cropBorder: true,
  },
  {
    id: 'river_garden',
    src: '/src/assets/images/hero_river_garden_1798814361509.jpg',
    label: { bn: 'নদীপাড়ের বাগান', en: 'River Garden' },
    cropBorder: false,
  },
  {
    id: 'evening_lantern',
    src: '/src/assets/images/hero_evening_lantern_1798814361415.jpg',
    label: { bn: 'সন্ধ্যার লণ্ঠন', en: 'Evening Lantern' },
    cropBorder: true,
  },
] as const;

export const EVENT_BANNER_PRESETS = [
  { id: 'featured', src: ASSETS.featuredBanner, label: { bn: 'সকালের হাঁটা', en: 'Morning Walk' }, cropBorder: false },
  { id: 'focus', src: ASSETS.focusBanner, label: { bn: 'ডিপ ফোকাস', en: 'Deep Focus' }, cropBorder: false },
  ...HERO_SCENES,
] as const;

