import { BilingualText, WorkoutEntry } from '../types/app';

export type ExerciseVideoCategory =
  | 'all'
  | 'fullbody'
  | 'yoga'
  | 'hiit'
  | 'core'
  | 'strength'
  | 'walk';

export type ExerciseLevel = 'beginner' | 'intermediate' | 'all';

export interface ExerciseVideo {
  id: string;
  youtubeId: string;
  title: BilingualText;
  channel: string;
  category: Exclude<ExerciseVideoCategory, 'all'>;
  workoutType: WorkoutEntry['type'];
  durationMinutes: number;
  estimatedCalories: number;
  level: ExerciseLevel;
  description: BilingualText;
}

export const EXERCISE_VIDEO_CATEGORIES: {
  id: ExerciseVideoCategory;
  label: BilingualText;
}[] = [
  { id: 'all', label: { bn: 'সব', en: 'All' } },
  { id: 'fullbody', label: { bn: 'ফুল বডি', en: 'Full Body' } },
  { id: 'yoga', label: { bn: 'ইয়োগা ও স্ট্রেচ', en: 'Yoga' } },
  { id: 'hiit', label: { bn: 'HIIT ও কার্ডিও', en: 'HIIT' } },
  { id: 'core', label: { bn: 'কোর ও অ্যাবস', en: 'Core' } },
  { id: 'strength', label: { bn: 'স্ট্রেন্থ', en: 'Strength' } },
  { id: 'walk', label: { bn: 'হাঁটা', en: 'Walk' } },
];

export const EXERCISE_LEVEL_LABELS: Record<ExerciseLevel, BilingualText> = {
  beginner: { bn: 'শুরু লেভেল', en: 'Beginner' },
  intermediate: { bn: 'মাঝারি', en: 'Intermediate' },
  all: { bn: 'সবার জন্য', en: 'All Levels' },
};

// Verified top-rated YouTube workout videos (direct YouTube watch IDs)
export const LEARN_EXERCISE_VIDEOS: ExerciseVideo[] = [
  {
    id: 'vid-pamela-fullbody',
    youtubeId: 'UItWltVZZmE',
    title: {
      bn: '২০ মিনিট ফুল বডি ওয়ার্কআউট (শুরুদের জন্য)',
      en: '20 Min Full Body Workout (Beginner Version)',
    },
    channel: 'Pamela Reif',
    category: 'fullbody',
    workoutType: 'strength',
    durationMinutes: 20,
    estimatedCalories: 150,
    level: 'beginner',
    description: {
      bn: 'কোনো যন্ত্রপাতি ছাড়াই সহজ মুভমেন্ট, ওয়ার্ম-আপ ও কুল-ডাউনসহ সম্পূর্ণ রুটিন।',
      en: 'Equipment-free beginner movements with built-in rest intervals, warm-up, and cool-down.',
    },
  },
  {
    id: 'vid-madfit-fullbody',
    youtubeId: 'LqW9gdpctKE',
    title: {
      bn: '২০ মিনিট টোটাল বিগিনার ফুল বডি ওয়ার্কআউট',
      en: '20 Min Full Body Workout for Total Beginners',
    },
    channel: 'MadFit',
    category: 'fullbody',
    workoutType: 'strength',
    durationMinutes: 20,
    estimatedCalories: 140,
    level: 'beginner',
    description: {
      bn: 'নতুনদের জন্য সহজ ও অনুসরণযোগ্য ফলো-অ্যালাং ফুল বডি সেশন।',
      en: 'Achievable, follow-along no-equipment session tailored for total beginners.',
    },
  },
  {
    id: 'vid-adriene-wakeup',
    youtubeId: 'g6DdOHaAmSQ',
    title: {
      bn: 'সকালের ১০ মিনিট হালকা মর্নিং ইয়োগা',
      en: 'Wake Up | Gentle 10 Minute Morning Yoga',
    },
    channel: 'Yoga With Adriene',
    category: 'yoga',
    workoutType: 'yoga',
    durationMinutes: 10,
    estimatedCalories: 45,
    level: 'beginner',
    description: {
      bn: 'শরীরের জড়তা কাটিয়ে জয়েন্টগুলো সচল করতে ও মন শান্ত করতে সকালের আদর্শ ইয়োগা।',
      en: 'A gentle morning reset to loosen stiffness, lubricate joints, and connect breath to movement.',
    },
  },
  {
    id: 'vid-adriene-morning',
    youtubeId: 'klmBssEYkdU',
    title: {
      bn: 'দিন শুরুর সেরা ১০ মিনিট ইয়োগা ফ্লো',
      en: 'The Best Way to Start Your Day | 10-Min Morning Yoga',
    },
    channel: 'Yoga With Adriene',
    category: 'yoga',
    workoutType: 'yoga',
    durationMinutes: 10,
    estimatedCalories: 50,
    level: 'beginner',
    description: {
      bn: 'টেনশন কমিয়ে শরীরে নতুন শক্তি আনতে দ্রুত সকালের স্ট্রেচিং ফ্লো।',
      en: 'An energizing 10-minute morning flow to release tension and clear the mind.',
    },
  },
  {
    id: 'vid-adriene-focus',
    youtubeId: 'Nnd5Slo02us',
    title: {
      bn: 'ফোকাস ও প্রোডাক্টিভিটির জন্য ইয়োগা (১০ মি.)',
      en: 'Yoga For Focus & Productivity (10 Min)',
    },
    channel: 'Yoga With Adriene',
    category: 'yoga',
    workoutType: 'yoga',
    durationMinutes: 10,
    estimatedCalories: 40,
    level: 'all',
    description: {
      bn: 'কাজ বা পড়াশোনার মাঝে মনোযোগ বাড়াতে ও স্নায়ু শান্ত করতে উপকারী।',
      en: 'A quick seated and standing sequence to reboot focus and calm the nervous system.',
    },
  },
  {
    id: 'vid-nml-hiit',
    youtubeId: '51DsoflK0Io',
    title: {
      bn: '১৫ মিনিট স্ট্যান্ডিং ফুল বডি HIIT (নো রিপিট)',
      en: '15-Min Full Body HIIT | All Standing, No Repeats',
    },
    channel: 'Nourish Move Love',
    category: 'hiit',
    workoutType: 'run',
    durationMinutes: 15,
    estimatedCalories: 165,
    level: 'all',
    description: {
      bn: 'দাঁড়িয়ে করার মতো ১৪টি ভিন্ন ব্যায়াম — যন্ত্রপাতি ছাড়াই দ্রুত ক্যালোরি বার্ন।',
      en: 'Fast-paced 14-move standing cardio routine with zero repeated exercises.',
    },
  },
  {
    id: 'vid-improved-hiit',
    youtubeId: 'gjSz8M4ZtRw',
    title: {
      bn: '২০ মিনিট ফুল বডি কার্ডিও HIIT ওয়ার্কআউট',
      en: '20 Min Full Body Cardio HIIT (No Repeat)',
    },
    channel: 'Improved Health',
    category: 'hiit',
    workoutType: 'run',
    durationMinutes: 20,
    estimatedCalories: 210,
    level: 'intermediate',
    description: {
      bn: 'লো-ইমপ্যাক্ট বিকল্পসহ ২০-১০ সেকেন্ডের টাইমড ইন্টারভাল কার্ডিও।',
      en: 'Timed 20-10 intervals with low-impact modifications included throughout.',
    },
  },
  {
    id: 'vid-heather-hiit',
    youtubeId: 'zBTz636KeMA',
    title: {
      bn: '৩০ মিনিট ফুল বডি HIIT (নো ইকুইপমেন্ট)',
      en: '30 Min Full Body HIIT Workout (No Equipment)',
    },
    channel: 'Heather Robertson',
    category: 'hiit',
    workoutType: 'run',
    durationMinutes: 30,
    estimatedCalories: 310,
    level: 'intermediate',
    description: {
      bn: 'কম জায়গায় ঘরোয়া বডিওয়েট সেশনে সম্পূর্ণ শরীরের স্ট্যামিনা বৃদ্ধি করুন।',
      en: 'A head-to-toe bodyweight sweat session requiring minimal space with modifications.',
    },
  },
  {
    id: 'vid-madfit-core',
    youtubeId: 'eQdX2_k8FIM',
    title: {
      bn: '১০ মিনিট বিগিনার টোটাল কোর ওয়ার্কআউট',
      en: '10 Min Beginner Total Core Workout',
    },
    channel: 'MadFit',
    category: 'core',
    workoutType: 'strength',
    durationMinutes: 10,
    estimatedCalories: 70,
    level: 'beginner',
    description: {
      bn: 'নতুনদের জন্য নিরাপদ ও কার্যকর কোর স্ট্রেংথেনিং ফলো-অ্যালাং রুটিন।',
      en: 'Gentle yet effective equipment-free core routine designed for beginners.',
    },
  },
  {
    id: 'vid-nml-abs',
    youtubeId: 'xsvLYAplbXw',
    title: {
      bn: '১০ মিনিট বিগিনার অ্যাবস ওয়ার্কআউট',
      en: '10 Min Beginner Ab Workout',
    },
    channel: 'Nourish Move Love',
    category: 'core',
    workoutType: 'strength',
    durationMinutes: 10,
    estimatedCalories: 65,
    level: 'beginner',
    description: {
      bn: 'ডেড বাগ, মডিফাইড প্ল্যাঙ্ক ও গ্লুট ব্রিজসহ ১০টি সহজ অ্যাবস ব্যায়াম।',
      en: '10 beginner-friendly core exercises including dead bugs, modified planks, and bridges.',
    },
  },
  {
    id: 'vid-madfit-daily-abs',
    youtubeId: 'PZrYZfe5WbY',
    title: {
      bn: '১০ মিনিট ডেইলি অ্যাবস ওয়ার্কআউট',
      en: '10 Min Daily Abs Workout',
    },
    channel: 'MadFit',
    category: 'core',
    workoutType: 'strength',
    durationMinutes: 10,
    estimatedCalories: 75,
    level: 'all',
    description: {
      bn: 'প্রতিদিনের রুটিনে সহজে যুক্ত করার মতো কার্যকর পেটের ও কোরের ব্যায়াম।',
      en: 'A follow-along daily routine to build steady core stability and strength at home.',
    },
  },
  {
    id: 'vid-hybrid-pushups',
    youtubeId: 'zkU6Ok44_CI',
    title: {
      bn: 'পুশ-আপ শেখার সম্পূর্ণ বিগিনার গাইড',
      en: 'You CAN Do Pushups! (Beginner Progression)',
    },
    channel: 'Hybrid Calisthenics',
    category: 'strength',
    workoutType: 'strength',
    durationMinutes: 10,
    estimatedCalories: 65,
    level: 'beginner',
    description: {
      bn: 'ওয়াল পুশ-আপ ও নি-পুশ-আপ থেকে ধাপে ধাপে আসল পুশ-আপ শেখার টিউটোরিয়াল।',
      en: 'Step-by-step progressions starting from wall, incline, and knee push-ups.',
    },
  },
  {
    id: 'vid-hybrid-day1',
    youtubeId: 'yMrJA1sYCvA',
    title: {
      bn: 'ডে ১: পুশ-আপ ও কোর হোম ওয়ার্কআউট',
      en: "Day 1: Pushups & Core | Beginner's Home Workout",
    },
    channel: 'Hybrid Calisthenics',
    category: 'strength',
    workoutType: 'strength',
    durationMinutes: 15,
    estimatedCalories: 110,
    level: 'beginner',
    description: {
      bn: 'ঘরে বসে শক্তি বাড়াতে বিগিনারদের জন্য প্রথম দিনের স্ট্রেন্থ রুটিন।',
      en: 'Entry-level push-up and core variations to build foundational upper-body strength.',
    },
  },
  {
    id: 'vid-jo-walk30',
    youtubeId: 'yV4jyj8Hr1g',
    title: {
      bn: '৩০ মিনিট লো-ইমপ্যাক্ট ওয়াকিং ওয়ার্কআউট',
      en: 'Low Impact 30 Min Walking Workout',
    },
    channel: 'growwithjo',
    category: 'walk',
    workoutType: 'walk',
    durationMinutes: 30,
    estimatedCalories: 190,
    level: 'beginner',
    description: {
      bn: 'হাঁটুর জন্য আরামদায়ক ও আনন্দদায়ক ঘরোয়া হাঁটার ওয়ার্কআউট।',
      en: 'A steady, joint-friendly indoor walking session ideal for beginners.',
    },
  },
  {
    id: 'vid-jo-walk20',
    youtubeId: 'ZGCQfwg5jao',
    title: {
      bn: '২০ মিনিট বিগিনার কার্ডিও ওয়াকিং ওয়ার্কআউট',
      en: '20 Min Beginner HIIT Cardio Walking Workout',
    },
    channel: 'growwithjo',
    category: 'walk',
    workoutType: 'walk',
    durationMinutes: 20,
    estimatedCalories: 145,
    level: 'beginner',
    description: {
      bn: 'কম সময়ে ঘরে হাঁটতে হাঁটতে কার্ডিও ও ফ্যাট বার্ন করার সহজ সেশন।',
      en: 'A quick, low-impact walking cardio session for busy days.',
    },
  },
];

export function getYoutubeThumbUrl(youtubeId: string): string {
  return `https://img.youtube.com/vi/${youtubeId}/hqdefault.jpg`;
}

export function getYoutubeWatchUrl(youtubeId: string): string {
  return `https://www.youtube.com/watch?v=${youtubeId}`;
}

export function getYoutubeEmbedUrl(youtubeId: string): string {
  return `https://www.youtube-nocookie.com/embed/${youtubeId}?autoplay=1&rel=0`;
}
