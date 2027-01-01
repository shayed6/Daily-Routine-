import { CheckInSlot, CheckInSlotId, CheckInWindowStatus, Language } from '../types/app';

export const SLOT_LABELS: Record<CheckInSlotId, { bn: string; en: string; descBn: string; descEn: string }> = {
  morning: {
    bn: 'সকাল',
    en: 'Morning',
    descBn: 'জাগরণ, পানি ও সকালের প্রস্তুতি',
    descEn: 'Wake up, hydrate & morning prep',
  },
  noon: {
    bn: 'দুপুর',
    en: 'Midday',
    descBn: 'কাজের ফোকাস ও দুপুরের খাবার',
    descEn: 'Focused work & midday recharge',
  },
  afternoon: {
    bn: 'বিকেল',
    en: 'Afternoon',
    descBn: 'ব্যায়াম, হাঁটা ও দিনের অগ্রগতি',
    descEn: 'Movement, walk & afternoon wrap',
  },
  night: {
    bn: 'রাত',
    en: 'Night',
    descBn: 'রিফ্লেকশন, পড়া ও ঘুমের প্রস্তুতি',
    descEn: 'Reflection, reading & wind down',
  },
};

export function getCheckInWindowStatus(slot: CheckInSlot, now: Date = new Date()): CheckInWindowStatus {
  const hour = now.getHours();
  if (hour >= slot.startHour && hour <= slot.endHour) return 'active';
  if (hour < slot.startHour) return 'locked';
  return 'past';
}

export function formatSlotOpenTime(slot: CheckInSlot): string {
  return `${String(slot.startHour).padStart(2, '0')}:00`;
}

export const UI_COPY = {
  appName: { bn: 'My Day', en: 'My Day' },
  tagline: { bn: 'Plan • Track • Grow', en: 'Plan • Track • Grow' },
  motto: {
    bn: 'A Better You, A Happier Life.',
    en: 'A Better You, A Happier Life.',
  },
  tabs: {
    home: { bn: 'হোম', en: 'Home' },
    planner: { bn: 'প্ল্যানার', en: 'Planner' },
    events: { bn: 'ইভেন্ট', en: 'Events' },
    profile: { bn: 'আমি', en: 'Profile' },
  },
  modules: {
    expenses: { bn: 'খরচ ট্র্যাকার', en: 'Expenses' },
    exercise: { bn: 'ব্যায়াম', en: 'Exercise' },
    growth: { bn: 'গ্রোথ সেন্টার', en: 'Growth Center' },
    water: { bn: 'পানি গ্রহণ', en: 'Water Intake' },
    leaderboard: { bn: 'লিডারবোর্ড', en: 'Leaderboard' },
    admin: { bn: 'এডমিন প্যানেল', en: 'Admin Panel' },
    notifications: { bn: 'বিজ্ঞপ্তি', en: 'Notifications' },
    settings: { bn: 'সেটিংস', en: 'Settings' },
    privacy: { bn: 'প্রাইভেসি পলিসি', en: 'Privacy Policy' },
  },
  home: {
    greetingMorning: { bn: 'সুপ্রভাত', en: 'Good morning' },
    greetingNoon: { bn: 'শুভ দুপুর', en: 'Good afternoon' },
    greetingAfternoon: { bn: 'শুভ বিকেল', en: 'Good afternoon' },
    greetingNight: { bn: 'শুভ সন্ধ্যা', en: 'Good evening' },
    level: { bn: 'লেভেল', en: 'Level' },
    xp: { bn: 'XP', en: 'XP' },
    spendableXp: { bn: 'মোট XP', en: 'Total XP' },
    totalXp: { bn: 'মোট XP', en: 'Total XP' },
    streak: { bn: 'স্ট্রিক', en: 'Streak' },
    days: { bn: 'দিন', en: 'days' },
    todayProgress: { bn: 'আজকের অগ্রগতি', en: "Today's Progress" },
    completedOf: { bn: 'সম্পন্ন', en: 'completed' },
    checkInsTitle: { bn: 'দৈনিক চেক-ইন', en: 'Daily Check-ins' },
    checkedIn: { bn: 'সম্পন্ন', en: 'Checked in' },
    tapCheckIn: { bn: 'চেক-ইন করুন', en: 'Tap to check in' },
    lockedPrefix: { bn: 'লকড · খুলবে', en: 'Locked · Opens' },
    windowEnded: { bn: 'সময় শেষ', en: 'Window ended' },
    dailyFocus: { bn: 'আজকের ফোকাস', en: 'Daily Focus' },
    startFocus: { bn: 'শুরু করুন', en: 'Start' },
    pauseFocus: { bn: 'বিরতি', en: 'Pause' },
    resetFocus: { bn: 'রিসেট', en: 'Reset' },
    focusMinutes: { bn: 'মিনিট ফোকাস সেশন', en: 'min focus session' },
    checklistTitle: { bn: 'আজকের রুটিন তালিকা', en: "Today's Routine" },
    seeAll: { bn: 'সব দেখুন', en: 'See all' },
    quickModules: { bn: 'দ্রুত মডিউল', en: 'More Modules' },
  },
  planner: {
    title: { bn: 'প্ল্যানার', en: 'Planner' },
    weekly: { bn: 'সাপ্তাহিক', en: 'Weekly' },
    monthly: { bn: 'মাসিক', en: 'Monthly' },
    schedule: { bn: 'শিডিউল', en: 'Schedule' },
    tasks: { bn: 'টাস্ক', en: 'Tasks' },
    routines: { bn: 'রুটিন', en: 'Routines' },
    reminders: { bn: 'রিমাইন্ডার', en: 'Reminders' },
    addItem: { bn: 'নতুন যোগ করুন', en: 'Add Item' },
    editItem: { bn: 'সম্পাদনা করুন', en: 'Edit Item' },
    emptyTitle: { bn: 'এই বিভাগে কোনো আইটেম নেই', en: 'Nothing planned here yet' },
    emptySub: { bn: 'নতুন টাস্ক বা রুটিন যোগ করতে নিচের বোতামে ট্যাপ করুন।', en: 'Tap the add button to create a task, schedule block, or routine.' },
    titleLabel: { bn: 'শিরোনাম', en: 'Title' },
    noteLabel: { bn: 'নোট (ঐচ্ছিক)', en: 'Note (optional)' },
    timeLabel: { bn: 'সময়', en: 'Time' },
    dateLabel: { bn: 'তারিখ', en: 'Date' },
    sectionLabel: { bn: 'বিভাগ', en: 'Section' },
    categoryLabel: { bn: 'ক্যাটাগরি', en: 'Category' },
    priorityLabel: { bn: 'গুরুত্ব', en: 'Priority' },
    save: { bn: 'সংরক্ষণ করুন', en: 'Save' },
    cancel: { bn: 'বাতিল', en: 'Cancel' },
    delete: { bn: 'মুছুন', en: 'Delete' },
    edit: { bn: 'সম্পাদনা', en: 'Edit' },
    repeats: { bn: 'পুনরাবৃত্তি', en: 'Repeats' },
  },
  events: {
    title: { bn: 'ইভেন্ট ও চ্যালেঞ্জ', en: 'Events & Challenges' },
    featured: { bn: 'ফিচার্ড ইভেন্ট', en: 'Featured Event' },
    myEvents: { bn: 'আমার ইভেন্টসমূহ', en: 'My Events' },
    discover: { bn: 'সকল চ্যালেঞ্জ', en: 'Explore Challenges' },
    join: { bn: 'অংশ নিন', en: 'Join' },
    joined: { bn: 'যুক্ত আছেন', en: 'Joined' },
    checkInProgress: { bn: 'অগ্রগতি যোগ করুন', en: 'Log Progress' },
    claimReward: { bn: 'রিওয়ার্ড নিন', en: 'Claim Reward' },
    claimed: { bn: 'সংগৃহীত', en: 'Claimed' },
    participants: { bn: 'অংশগ্রহণকারী', en: 'participants' },
    daysLeft: { bn: 'দিন বাকি', en: 'days left' },
    reward: { bn: 'রিওয়ার্ড', en: 'Reward' },
    categories: {
      all: { bn: 'সব', en: 'All' },
      health: { bn: 'স্বাস্থ্য', en: 'Health' },
      focus: { bn: 'ফোকাস', en: 'Focus' },
      learning: { bn: 'শিক্ষা', en: 'Learning' },
      community: { bn: 'কমিউনিটি', en: 'Community' },
    },
    emptyMyEvents: { bn: 'এখনো কোনো ইভেন্টে যুক্ত হননি।', en: 'You have not joined any events yet.' },
  },
  profile: {
    title: { bn: 'প্রোফাইল', en: 'Profile' },
    defaultUser: { bn: 'আমার প্রোফাইল', en: 'My Profile' },
    badges: { bn: 'ব্যাজসমূহ', en: 'Badges' },
    reports: { bn: 'রিপোর্ট ও পরিসংখ্যান', en: 'Reports & Insights' },
    weeklyReport: { bn: 'সাপ্তাহিক', en: 'Weekly' },
    monthlyReport: { bn: 'মাসিক', en: 'Monthly' },
    dailyXpSeries: { bn: 'দৈনিক XP', en: 'Daily XP' },
    habitCompletionSeries: { bn: 'অভ্যাস সম্পন্ন (%)', en: 'Habits (%)' },
    growthStats: { bn: 'গ্রোথ স্ট্যাটস', en: 'Growth Statistics' },
    timeline: { bn: 'অ্যাক্টিভিটি টাইমলাইন', en: 'Activity Timeline' },
    toolsTitle: { bn: 'মডিউল ও পরিচালনা', en: 'Modules & Management' },
    completionRate: { bn: 'সম্পন্নের হার', en: 'Completion Rate' },
    focusHours: { bn: 'ফোকাস সময়', en: 'Focus Time' },
    workoutsLogged: { bn: 'ব্যায়াম সেশন', en: 'Workouts' },
    bestStreak: { bn: 'সেরা স্ট্রিক', en: 'Best Streak' },
  },
  expenses: {
    title: { bn: 'খরচ ট্র্যাকার', en: 'Expense Tracker' },
    monthlySpend: { bn: 'মাসিক খরচ', en: 'Monthly Spending' },
    income: { bn: 'আয়', en: 'Income' },
    expense: { bn: 'ব্যয়', en: 'Expense' },
    balance: { bn: 'অবশিষ্ট', en: 'Remaining' },
    budget: { bn: 'বাজেট', en: 'Budget' },
    addEntry: { bn: 'লেনদেন যোগ করুন', en: 'Add Transaction' },
    recent: { bn: 'সাম্প্রতিক লেনদেন', en: 'Recent Transactions' },
  },
  exercise: {
    title: { bn: 'ব্যায়াম ট্র্যাকার', en: 'Exercise Tracker' },
    activeMinutes: { bn: 'সক্রিয় মিনিট', en: 'Active Minutes' },
    calories: { bn: 'ক্যালোরি', en: 'Calories' },
    distance: { bn: 'দূরত্ব', en: 'Distance' },
    logWorkout: { bn: 'ব্যায়াম লগ করুন', en: 'Log Workout' },
    history: { bn: 'ব্যায়ামের ইতিহাস', en: 'Workout History' },
  },
  growth: {
    title: { bn: 'গ্রোথ সেন্টার', en: 'Growth Center' },
    pillars: { bn: 'উন্নতির ভিত্তি', en: 'Growth Pillars' },
    journal: { bn: 'সাপ্তাহিক রিফ্লেকশন', en: 'Reflection Journal' },
    addNote: { bn: 'নতুন নোট', en: 'New Note' },
    consistency: { bn: 'অভ্যাসের ধারাবাহিকতা', en: 'Consistency Heatmap' },
  },
  notifications: {
    title: { bn: 'বিজ্ঞপ্তি', en: 'Notifications' },
    all: { bn: 'সব', en: 'All' },
    unread: { bn: 'অপঠিত', en: 'Unread' },
    markAllRead: { bn: 'সব পঠিত করুন', en: 'Mark all read' },
    clearAll: { bn: 'মুছে ফেলুন', en: 'Clear all' },
    empty: { bn: 'কোনো নতুন বিজ্ঞপ্তি নেই।', en: 'You are all caught up.' },
  },
  settings: {
    title: { bn: 'সেটিংস', en: 'Settings' },
    language: { bn: 'ভাষা', en: 'Language' },
    reminders: { bn: 'দৈনিক রিমাইন্ডার', en: 'Daily Reminders' },
    quietHours: { bn: 'নীরব সময়', en: 'Quiet Hours' },
    dailyGoal: { bn: 'দৈনিক XP লক্ষ্য', en: 'Daily XP Goal' },
    monthlyBudget: { bn: 'মাসিক বাজেট (৳)', en: 'Monthly Budget (৳)' },
    resetData: { bn: 'সব ডেটা রিসেট করুন', en: 'Reset all data' },
    resetConfirm: {
      bn: 'আপনি কি নিশ্চিত? এই ডিভাইসে সংরক্ষিত আপনার সব কাজ, XP, স্ট্রিক, খরচ ও ব্যায়ামের রেকর্ড স্থায়ীভাবে মুছে যাবে।',
      en: 'Are you sure? This will permanently clear all your tasks, XP, streak, expenses, and workout records on this device.',
    },
  },
  common: {
    back: { bn: 'ফিরে যান', en: 'Back' },
    close: { bn: 'বন্ধ করুন', en: 'Close' },
    min: { bn: 'মি.', en: 'min' },
    km: { bn: 'কিমি', en: 'km' },
    kcal: { bn: 'কিলোক্যালরি', en: 'kcal' },
  },
};

export function tx(entry: { bn: string; en: string }, lang: Language): string {
  return entry[lang];
}

export function formatDisplayDate(dateStr: string, lang: Language): string {
  const date = new Date(dateStr + 'T12:00:00');
  if (Number.isNaN(date.getTime())) return dateStr;
  return date.toLocaleDateString(lang === 'bn' ? 'bn-BD' : 'en-US', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });
}

export function getTodayISO(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function addDaysISO(baseISO: string, offset: number): string {
  const d = new Date(baseISO + 'T12:00:00');
  d.setDate(d.getDate() + offset);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function getCategoryLabel(cat: string, lang: Language): string {
  const map: Record<string, { bn: string; en: string }> = {
    health: { bn: 'স্বাস্থ্য', en: 'Health' },
    work: { bn: 'কাজ', en: 'Work' },
    personal: { bn: 'ব্যক্তিগত', en: 'Personal' },
    learning: { bn: 'শিক্ষা', en: 'Learning' },
    finance: { bn: 'অর্থনীতি', en: 'Finance' },
    food: { bn: 'খাবার', en: 'Food' },
    transport: { bn: 'যাতায়াত', en: 'Transport' },
    bills: { bn: 'বিল', en: 'Bills' },
    shopping: { bn: 'কেনাকাটা', en: 'Shopping' },
    salary: { bn: 'আয়', en: 'Salary' },
    other: { bn: 'অন্যান্য', en: 'Other' },
    discipline: { bn: 'শৃঙ্খলা', en: 'Discipline' },
    focus: { bn: 'ফোকাস', en: 'Focus' },
    low: { bn: 'সাধারণ', en: 'Low' },
    medium: { bn: 'মাঝারি', en: 'Medium' },
    high: { bn: 'জরুরি', en: 'High' },
    walk: { bn: 'হাঁটা', en: 'Walk' },
    run: { bn: 'দৌড়', en: 'Run' },
    cycle: { bn: 'সাইক্লিং', en: 'Cycle' },
    yoga: { bn: 'ইয়োগা', en: 'Yoga' },
    strength: { bn: 'স্ট্রেন্থ', en: 'Strength' },
  };
  return map[cat]?.[lang] ?? cat;
}
