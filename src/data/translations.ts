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
  appName: { bn: 'ডেইলি রুটিন', en: 'Daily Routine' },
  tabs: {
    home: { bn: 'হোম', en: 'Home' },
    planner: { bn: 'প্ল্যানার', en: 'Planner' },
    events: { bn: 'ইভেন্ট', en: 'Events' },
    profile: { bn: 'আমি', en: 'Profile' },
  },
  modules: {
    expenses: { bn: 'খরচ ট্র্যাকার', en: 'Expenses' },
    exercise: { bn: 'ব্যায়াম', en: 'Exercise' },
    garden: { bn: 'আমার বাগান', en: 'My Garden' },
    growth: { bn: 'গ্রোথ সেন্টার', en: 'Growth Center' },
    notifications: { bn: 'বিজ্ঞপ্তি', en: 'Notifications' },
    settings: { bn: 'সেটিংস', en: 'Settings' },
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
    points: { bn: 'পয়েন্ট', en: 'Points' },
    coins: { bn: 'কয়েন', en: 'Coins' },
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
    myGarden: { bn: 'আমার বাগান', en: 'My Garden' },
    waterPlant: { bn: 'পানি দিন', en: 'Water' },
    openGarden: { bn: 'বাগান খুলুন', en: 'Manage' },
    quickModules: { bn: 'দ্রুত মডিউল', en: 'More Modules' },
    hydration: { bn: 'আর্দ্রতা', en: 'Hydration' },
    sunlight: { bn: 'রোদ', en: 'Sunlight' },
    stage: { bn: 'ধাপ', en: 'Stage' },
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
    badges: { bn: 'ব্যাজসমূহ', en: 'Badges' },
    reports: { bn: 'রিপোর্ট ও পরিসংখ্যান', en: 'Reports & Insights' },
    weeklyReport: { bn: 'সাপ্তাহিক', en: 'Weekly' },
    monthlyReport: { bn: 'মাসিক', en: 'Monthly' },
    dailyXpSeries: { bn: 'দৈনিক XP', en: 'Daily XP' },
    habitCompletionSeries: { bn: 'অভ্যাস সম্পন্ন (%)', en: 'Habits (%)' },
    growthStats: { bn: 'গ্রোথ স্ট্যাটস', en: 'Growth Statistics' },
    timeline: { bn: 'অ্যাক্টিভিটি টাইমলাইন', en: 'Activity Timeline' },
    toolsTitle: { bn: 'মডিউল ও পরিচালনা', en: 'Modules & Management' },
    backupTitle: { bn: 'ব্যাকআপ ও সিঙ্ক', en: 'Backup & Sync' },
    cloudSyncTitle: { bn: 'ক্লাউড সিঙ্ক (ঐচ্ছিক)', en: 'Cloud Sync (Optional)' },
    cloudSyncDesc: {
      bn: 'লগইন ছাড়াই অ্যাপটি সম্পূর্ণ ব্যবহার করতে পারবেন। শুধু বাগান, কয়েন ও XP সিঙ্ক করতে লগইন করুন।',
      en: 'Works fully without login. Sign in only if you want to sync garden, coins, and XP.',
    },
    signInGoogle: { bn: 'Google দিয়ে লগইন', en: 'Continue with Google' },
    signInEmail: { bn: 'ইমেইল দিয়ে লগইন', en: 'Sign in with Email' },
    createAccount: { bn: 'অ্যাকাউন্ট তৈরি', en: 'Create Account' },
    signOut: { bn: 'লগআউট', en: 'Sign out' },
    syncCloudNow: { bn: 'ক্লাউডে সিঙ্ক করুন', en: 'Sync to Cloud' },
    pullCloudNow: { bn: 'ক্লাউড থেকে আনুন', en: 'Load from Cloud' },
    exportBackup: { bn: 'ব্যাকআপ ডাউনলোড', en: 'Export JSON' },
    importBackup: { bn: 'রিস্টোর করুন', en: 'Restore JSON' },
    syncNow: { bn: 'সিঙ্ক করুন', en: 'Sync Now' },
    lastSynced: { bn: 'সর্বশেষ সিঙ্ক', en: 'Last synced' },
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
  garden: {
    title: { bn: 'আমার বাগান', en: 'My Garden' },
    water: { bn: 'পানি দিন', en: 'Water' },
    sunlight: { bn: 'রোদ দিন', en: 'Sunlight' },
    fertilize: { bn: 'সার দিন', en: 'Fertilize' },
    plotsTitle: { bn: 'জমি ও বাগান প্লট (সর্বোচ্চ ৪)', en: 'Land Plots (Max 4)' },
    buyLand: { bn: 'জমি কিনুন', en: 'Buy Land' },
    plantTree: { bn: 'গাছ লাগান', en: 'Plant Tree' },
    moveToCollection: { bn: 'সংগ্রহে রাখুন', en: 'Move to Collection' },
    wateredToday: { bn: 'আজ পানি দেওয়া হয়েছে', en: 'Watered today' },
    emptyPlot: { bn: 'খালি জমি — গাছ লাগানোর জন্য প্রস্তুত', en: 'Empty plot — ready to plant' },
    lockedPlot: { bn: 'অক্রীত জমি', en: 'Locked land plot' },
    readyToCollect: { bn: 'সংগ্রহের জন্য প্রস্তুত', en: 'Ready to collect' },
    spendableXpNote: {
      bn: '১ XP = ০.২৫ পয়েন্ট। XP কখনো খরচ হয় না — এটি লিডারবোর্ড র‍্যাঙ্কের জন্য।',
      en: '1 XP = 0.25 point. XP is never spent; it drives the leaderboard.',
    },
    collection: { bn: 'গাছের তালিকা', en: 'Tree Catalog' },
    myCollection: { bn: 'সংগৃহীত গাছের সংগ্রহ', en: 'Tree Collection' },
    leaderboard: { bn: 'XP লিডারবোর্ড', en: 'XP Leaderboard' },
    unlock: { bn: 'আনলক করুন', en: 'Unlock' },
    active: { bn: 'নির্বাচিত', en: 'Selected' },
    select: { bn: 'নির্বাচন করুন', en: 'Select' },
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
    gardenAlerts: { bn: 'বাগান পরিচর্যা অ্যালার্ট', en: 'Garden Care Alerts' },
    quietHours: { bn: 'নীরব সময়', en: 'Quiet Hours' },
    dailyGoal: { bn: 'দৈনিক XP লক্ষ্য', en: 'Daily XP Goal' },
    monthlyBudget: { bn: 'মাসিক বাজেট (৳)', en: 'Monthly Budget (৳)' },
    resetData: { bn: 'ডিফল্ট ডেটা রিস্টোর করুন', en: 'Reset Sample Data' },
    resetConfirm: { bn: 'সব পরিবর্তন মুছে প্রাথমিক ডেটা ফিরিয়ে আনতে চান?', en: 'Restore default sample data and clear local changes?' },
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
    seed: { bn: 'বীজ', en: 'Seed' },
    sprout: { bn: 'অঙ্কুর', en: 'Sprout' },
    sapling: { bn: 'চারা', en: 'Sapling' },
    blooming: { bn: 'মুকুলিত', en: 'Blooming' },
    grown: { bn: 'পরিণত গাছ', en: 'Grown Tree' },
    lush: { bn: 'পূর্ণাঙ্গ গাছ', en: 'Lush Tree' },
  };
  return map[cat]?.[lang] ?? cat;
}
