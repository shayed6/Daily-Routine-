export type Language = 'bn' | 'en';

export type MainTab = 'home' | 'planner' | 'events' | 'profile';

export type SubView =
  | null
  | 'expenses'
  | 'exercise'
  | 'garden'
  | 'growth'
  | 'notifications'
  | 'settings';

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
  pointsReward: number;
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
  coinReward: number;
  pointsReward?: number;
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
  coinReward: number;
  badgeTitle: BilingualText;
  joined: boolean;
  progress: number;
  target: number;
  unit: BilingualText;
  claimed: boolean;
  featured?: boolean;
  imageUrl?: string;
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

export interface WorkoutEntry {
  id: string;
  title: string;
  type: 'walk' | 'run' | 'cycle' | 'yoga' | 'strength';
  durationMinutes: number;
  calories: number;
  distanceKm?: number;
  date: string;
  time: string;
}

export type TreeStage = 'seed' | 'sprout' | 'sapling' | 'blooming' | 'grown';

export interface TreeSpecies {
  id: string;
  name: BilingualText;
  species: string;
  plantCostPoints: number; // integer hundredths (min 2000 = 20 pts)
  description: BilingualText;
}

export interface PlantedTree {
  speciesId: string;
  waterLevel: number; // 0..100 visual hydration
  growthPoints: number; // 0..100 derived from wateringsCount/7
  wateringsCount: number; // 0..7 (grown at 7)
  lastWateredDate?: string; // YYYY-MM-DD (once a day per tree)
  stage: TreeStage;
  plantedAt: string;
}

export interface CollectedTree {
  id: string;
  speciesId: string;
  plantedAt: string;
  collectedAt: string;
}

export interface GardenPlot {
  id: string;
  plotNumber: number;
  owned: boolean;
  landCostPoints: number; // integer hundredths (5000 = 50 pts)
  tree: PlantedTree | null;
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
  type: 'routine' | 'checkin' | 'event' | 'garden' | 'expense' | 'exercise' | 'growth';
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
  type: 'reminder' | 'reward' | 'event' | 'garden';
}

export interface UserProfile {
  name: string;
  handle: string;
  email: string;
  bio: BilingualText;
  level: number;
  xp: number; // Integer hundredths within the current 100-XP level (0..9999)
  xpToNextLevel: number; // Integer hundredths (10000 = 100 XP)
  totalXpEarned: number; // Lifetime XP in integer hundredths (monotonic; NEVER spent)
  points: number; // Integer hundredths (1 XP = 0.25 pt; used for land, trees, watering)
  coins: number; // Integer hundredths (earned from watering = 50% of points spent)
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
  gardenAlerts: boolean;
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
  plots: GardenPlot[]; // max 4 plots
  collectedTrees: CollectedTree[];
  activePlotId: string;
  dailyRewards: DailyRewardTracker;
  weeklyStats: DailyProgressPoint[];
  badges: BadgeItem[];
  activities: ActivityEntry[];
  journalNotes: JournalNote[];
  notifications: NotificationItem[];
  customCategories: CustomCategory[];
  selectedFocusTaskId: string | null;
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

// Economy stored strictly as integers in hundredths (1.00 = 100 units)
export const ECONOMY_SCALE = 100;
export const WALLET_UNIT_VERSION = 2;
export const LEVEL_XP_STEP = 100; // display units (100 XP per level)
export const LEVEL_XP_STEP_HUNDREDTHS = LEVEL_XP_STEP * ECONOMY_SCALE; // 10000

// Conversion: 1 XP = 0.25 point (4 XP hundredths = 1 point hundredth)
export const CHECKIN_XP_REWARD = 50; // 0.5 XP
export const CHECKIN_DAILY_CAP = 4;
export const PLANNER_XP_REWARD = 25; // 0.25 XP
export const PLANNER_DAILY_CAP = 10; // across task, routine, schedule, reminder total
export const EXERCISE_XP_REWARD = 50; // 0.5 XP
export const EXERCISE_DAILY_CAP = 1;
export const CHALLENGE_XP_REWARD = 50; // 0.5 XP
export const CHALLENGE_DAILY_CAP = 1;

// Garden rules
export const MAX_GARDEN_PLOTS = 4;
export const LAND_COST_POINTS = 5000; // 50 points
export const MIN_TREE_COST_POINTS = 2000; // 20 points
export const WATER_COST_POINTS = 500; // 5 points
export const WATER_COIN_REWARD = Math.floor(WATER_COST_POINTS / 2); // 250 = 2.5 coins (50% of points spent)
export const MAX_WATERINGS_TO_GROW = 7;

export function formatUnits(hundredths: number): string {
  const safe = Math.round(Number.isFinite(hundredths) ? hundredths : 0);
  const sign = safe < 0 ? '-' : '';
  const abs = Math.abs(safe);
  const whole = Math.floor(abs / ECONOMY_SCALE);
  const frac = abs % ECONOMY_SCALE;
  if (frac === 0) return `${sign}${whole}`;
  const fracStr = String(frac).padStart(2, '0').replace(/0+$/, '');
  return `${sign}${whole}.${fracStr}`;
}

export function xpHundredthsToDisplay(hundredths: number): number {
  return Math.round(Number.isFinite(hundredths) ? hundredths : 0) / ECONOMY_SCALE;
}

export const TREE_CATALOG: TreeSpecies[] = [
  {
    id: 'tulsi',
    name: { bn: 'তুলসী গাছ', en: 'Holy Basil' },
    species: 'Ocimum tenuiflorum',
    plantCostPoints: 2000, // 20 points
    description: {
      bn: 'সাশ্রয়ী ও উপকারী সকালের গাছ — ৭ বার পানি দিলেই পরিণত হবে।',
      en: 'Affordable morning herb — fully grown after 7 daily waterings.',
    },
  },
  {
    id: 'ficus',
    name: { bn: 'ফাইকাস চারা', en: 'Fiddle Leaf Ficus' },
    species: 'Ficus lyrata',
    plantCostPoints: 3000, // 30 points
    description: {
      bn: 'ঘরোয়া সবুজ সাজের চমৎকার গাছ — ৭ দিনের যত্নে সংগ্রহে রাখার যোগ্য।',
      en: 'Lush indoor sapling ready for your tree collection after 7 waterings.',
    },
  },
  {
    id: 'olive',
    name: { bn: 'অলিভ বনসাই', en: 'Olive Bonsai' },
    species: 'Olea europaea',
    plantCostPoints: 4500, // 45 points
    description: {
      bn: 'ধৈর্য ও নিয়মিত অভ্যাসের প্রতীক সুন্দর বনসাই গাছ।',
      en: 'A prized bonsai tree symbolizing steady daily consistency.',
    },
  },
  {
    id: 'jasmine',
    name: { bn: 'বেলি ফুলের চারা', en: 'Arabian Jasmine' },
    species: 'Jasminum sambac',
    plantCostPoints: 6000, // 60 points
    description: {
      bn: 'সুবাসিত ফুলের বিরল গাছ, আপনার বাগান সংগ্রহের সেরা সংযোজন।',
      en: 'Fragrant blooming specimen tree to crown your collection.',
    },
  },
];

export const ASSETS = {
  avatar: '/src/assets/images/user_avatar_1798785263695.jpg',
  featuredBanner: '/src/assets/images/featured_event_banner_1798785264953.jpg',
  gardenHero: '/src/assets/images/garden_plant_hero_1798785264290.jpg',
  focusBanner: '/src/assets/images/challenge_focus_banner_1798785264300.jpg',
  heroCottage: '/src/assets/images/hero_garden_cottage_1798786299417.jpg',
  companionCat: '/src/assets/images/cute_companion_cat_1798786299798.jpg',
  blossomTree: '/src/assets/images/blossom_garden_tree_1798786299353.jpg',
} as const;
