import React, { useState } from 'react';
import {
  AlertCircle,
  ChevronRight,
  Droplets,
  Loader2,
  Plus,
  RefreshCw,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { UI_COPY, getCategoryLabel, getTodayISO, tx } from '../../data/translations';
import { AppState, JournalNote, SubView } from '../../types/app';
import { buildLastNDaysSeries, computeTodayCompletionPct } from '../../utils/stats';
import { getTodayWaterMl } from '../../utils/water';
import { BottomSheet } from '../ui/BottomSheet';

interface GrowthCenterScreenProps {
  state: AppState;
  onAddNote: (note: Omit<JournalNote, 'id' | 'date'>) => void;
  onDeleteNote: (id: string) => void;
  onOpenSubView?: (view: SubView) => void;
}

interface GeneratedPrompt {
  pillar: JournalNote['pillar'];
  title: string;
  question: string;
}

const MOOD_OPTIONS = [
  { id: 'energized', bn: 'উদ্যমী', en: 'Energized' },
  { id: 'calm', bn: 'শান্ত', en: 'Calm' },
  { id: 'focused', bn: 'মনোযোগী', en: 'Focused' },
  { id: 'grateful', bn: 'কৃতজ্ঞ', en: 'Grateful' },
  { id: 'tired', bn: 'ক্লান্ত', en: 'Tired' },
  { id: 'stressed', bn: 'চাপযুক্ত', en: 'Stressed' },
] as const;

export function GrowthCenterScreen({
  state,
  onAddNote,
  onDeleteNote,
  onOpenSubView,
}: GrowthCenterScreenProps) {
  const lang = state.settings.language;
  const isBn = lang === 'bn';
  const todayISO = getTodayISO();
  const [sheetOpen, setSheetOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [pillar, setPillar] = useState<JournalNote['pillar']>('discipline');
  const [promptHint, setPromptHint] = useState<string | null>(null);

  // AI Daily Journal Reflection Generator state
  const [selectedMood, setSelectedMood] = useState<string>('calm');
  const [moodNote, setMoodNote] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiInsight, setAiInsight] = useState<string | null>(null);
  const [aiPrompts, setAiPrompts] = useState<GeneratedPrompt[]>([]);

  // Compute all 5 growth pillars strictly from real user records
  const categoryPct = (cat: string) => {
    const items = state.plannerItems.filter((i) => i.category === cat);
    if (items.length === 0) return 0;
    return Math.round((items.filter((i) => i.completed).length / items.length) * 100);
  };

  const checkInPct =
    state.checkIns.length > 0
      ? Math.round((state.checkIns.filter((c) => c.completed).length / state.checkIns.length) * 100)
      : 0;
  const totalWorkoutMinutes = state.workouts.reduce((sum, w) => sum + w.durationMinutes, 0);
  const healthPlannerPct = categoryPct('health');
  const workoutPct = Math.min(100, Math.round((totalWorkoutMinutes / 150) * 100));
  const healthPct =
    state.plannerItems.some((i) => i.category === 'health') && state.workouts.length > 0
      ? Math.round((healthPlannerPct + workoutPct) / 2)
      : state.workouts.length > 0
        ? workoutPct
        : healthPlannerPct;

  const pillars = [
    { id: 'discipline', value: checkInPct, color: 'bg-[#123B70]' },
    { id: 'health', value: healthPct, color: 'bg-[#18A66A]' },
    { id: 'focus', value: categoryPct('work'), color: 'bg-[#2468C9]' },
    { id: 'learning', value: categoryPct('learning'), color: 'bg-[#0D9488]' },
    { id: 'finance', value: categoryPct('finance'), color: 'bg-[#D97706]' },
  ] as const;

  // Real 28-day consistency heatmap derived from dailyHistory + today live
  const todayHabitsPct = computeTodayCompletionPct(state.plannerItems, state.checkIns, todayISO);
  const heatmapDays = buildLastNDaysSeries(state.dailyHistory, 28, todayISO, {
    xp: state.profile.todayXpEarned,
    habits: todayHabitsPct,
  }).map((day) => {
    const score = day.habits;
    const level = score >= 80 ? 3 : score >= 40 ? 2 : score > 0 || day.xp > 0 ? 1 : 0;
    return { dateISO: day.dateISO, level, score };
  });

  const waterTodayMl = state.water ? getTodayWaterMl(state.water) : 0;
  const waterGoalMl = state.water?.goalMl ?? 2000;

  const handleGeneratePrompts = async () => {
    setAiLoading(true);
    setAiError(null);
    try {
      const todayItems = state.plannerItems.filter((i) => i.date === todayISO);
      const tasksDone = todayItems.filter((i) => i.completed).length;
      const tasksTotal = todayItems.length;
      const checkInsDone = state.checkIns.filter((c) => c.completed).length;
      const workoutMinutesToday = state.workouts
        .filter((w) => w.date === todayISO)
        .reduce((sum, w) => sum + w.durationMinutes, 0);
      const sortedPillars = [...pillars].sort((a, b) => b.value - a.value);
      const recentMoodNotes = state.checkIns
        .map((c) => c.moodNote?.trim())
        .filter((n): n is string => Boolean(n))
        .slice(0, 4);

      const response = await fetch('/api/journal-prompts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          lang,
          mood: selectedMood,
          note: moodNote.trim(),
          stats: {
            todayCompletionPct: todayHabitsPct,
            checkInsDone,
            checkInsTotal: state.checkIns.length,
            tasksDone,
            tasksTotal,
            workoutMinutesToday,
            workoutMinutesTotal: totalWorkoutMinutes,
            streakDays: state.profile.streakDays,
            waterMlToday: waterTodayMl,
            waterGoalMl,
            topPillar: sortedPillars[0]?.id ?? 'discipline',
            lowestPillar: sortedPillars[sortedPillars.length - 1]?.id ?? 'learning',
            recentMoodNotes,
          },
        }),
      });

      const data = (await response.json().catch(() => ({}))) as {
        insight?: string;
        prompts?: GeneratedPrompt[];
        error?: string;
        code?: string;
      };

      if (!response.ok) {
        if (data.code === 'MISSING_API_KEY') {
          throw new Error(
            isBn
              ? 'সার্ভারে GEMINI_API_KEY এখনো সেট করা হয়নি।'
              : 'GEMINI_API_KEY is not configured on the server yet.'
          );
        }
        throw new Error(
          data.error ||
            (isBn
              ? 'রিফ্লেকশন প্রম্পট তৈরি করা যায়নি। আবার চেষ্টা করুন।'
              : 'Could not generate reflection prompts. Please try again.')
        );
      }

      if (!data.insight || !Array.isArray(data.prompts) || data.prompts.length === 0) {
        throw new Error(
          isBn
            ? 'AI থেকে অপ্রত্যাশিত উত্তর এসেছে।'
            : 'Received an unexpected response from the AI service.'
        );
      }

      setAiInsight(data.insight);
      setAiPrompts(data.prompts);
    } catch (err) {
      setAiError(
        err instanceof Error
          ? err.message
          : isBn
            ? 'নেটওয়ার্ক সমস্যা হয়েছে। আবার চেষ্টা করুন।'
            : 'Network error. Please try again.'
      );
    } finally {
      setAiLoading(false);
    }
  };

  const handleUsePrompt = (p: GeneratedPrompt) => {
    setTitle(p.title);
    setPillar(p.pillar);
    setPromptHint(p.question);
    setContent('');
    setSheetOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !content.trim()) return;
    onAddNote({
      title: title.trim(),
      content: content.trim(),
      pillar,
    });
    setTitle('');
    setContent('');
    setPromptHint(null);
    setSheetOpen(false);
  };

  return (
    <div className="space-y-5">
      {/* Water Intake Quick Access Card (from More / Growth Center) */}
      {onOpenSubView && (
        <button
          type="button"
          onClick={() => onOpenSubView('water')}
          className="w-full surface-card rounded-2xl p-4 sm:p-5 flex items-center justify-between gap-3 hover:border-[#2468C9]/40 transition-colors cursor-pointer text-left"
        >
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-11 h-11 rounded-2xl bg-[#E0F2FE] text-[#0284C7] flex items-center justify-center shrink-0">
              <Droplets className="w-5.5 h-5.5" strokeWidth={2.2} />
            </div>
            <div className="min-w-0">
              <div className="text-[15px] font-bold text-[#172B4D] truncate">
                {tx(UI_COPY.modules.water, lang)}
              </div>
              <div className="text-xs text-[#718096] tabular-nums mt-0.5 truncate">
                {isBn
                  ? `আজ: ${waterTodayMl} / ${waterGoalMl} মিলি · রিমাইন্ডার ও ৭ দিনের চার্ট`
                  : `Today: ${waterTodayMl} / ${waterGoalMl} ml · Reminders & 7-day chart`}
              </div>
            </div>
          </div>
          <ChevronRight className="w-5 h-5 text-[#94A3B8] shrink-0" strokeWidth={2.2} />
        </button>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Growth Pillars */}
        <section className="lg:col-span-6 surface-card rounded-2xl p-5">
          <h3 className="text-base font-bold text-[#172B4D] mb-4">
            {tx(UI_COPY.growth.pillars, lang)}
          </h3>
          <div className="space-y-4">
            {pillars.map((p) => (
              <div key={p.id}>
                <div className="flex items-center justify-between text-sm mb-1.5">
                  <span className="font-semibold text-[#172B4D]">
                    {getCategoryLabel(p.id, lang)}
                  </span>
                  <span className="text-xs font-bold text-[#718096] tabular-nums">
                    {p.value}%
                  </span>
                </div>
                <div className="h-2.5 rounded-full bg-[#EEF2F7] overflow-hidden">
                  <div
                    className={`h-full rounded-full ${p.color} transition-[width] duration-300`}
                    style={{ width: `${p.value}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Consistency Heatmap */}
        <section className="lg:col-span-6 surface-card rounded-2xl p-5">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-base font-bold text-[#172B4D]">
              {tx(UI_COPY.growth.consistency, lang)}
            </h3>
            <span className="text-xs text-[#718096]">
              {lang === 'bn' ? 'গত ২৮ দিন' : 'Last 28 days'}
            </span>
          </div>
          <div className="grid grid-cols-7 gap-2">
            {heatmapDays.map((day) => (
              <div
                key={day.dateISO}
                title={`${day.dateISO}: ${day.score}%`}
                className={`aspect-square rounded-lg transition-colors ${
                  day.level === 3
                    ? 'bg-[#18A66A]'
                    : day.level === 2
                      ? 'bg-[#18A66A]/45'
                      : day.level === 1
                        ? 'bg-[#18A66A]/20'
                        : 'bg-[#E6EDF5]'
                }`}
                aria-label={`${day.dateISO}: ${day.score}%`}
              />
            ))}
          </div>
          <p className="mt-4 text-xs text-[#718096] tabular-nums">
            {tx(UI_COPY.home.streak, lang)}: {state.profile.streakDays}{' '}
            {tx(UI_COPY.home.days, lang)} · {tx(UI_COPY.profile.bestStreak, lang)}:{' '}
            {state.profile.bestStreak} {tx(UI_COPY.home.days, lang)}
          </p>
        </section>
      </div>

      {/* AI Daily Journal Reflection Generator */}
      <section className="surface-card rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-[#EEF2FF] text-[#2468C9] flex items-center justify-center shrink-0">
              <Sparkles className="w-5 h-5" strokeWidth={2.1} />
            </div>
            <div className="min-w-0">
              <h3 className="text-base font-bold text-[#172B4D]">
                {isBn
                  ? 'দৈনিক জার্নাল রিফ্লেকশন প্রম্পট (AI)'
                  : 'Daily Journal Reflection Generator'}
              </h3>
              <p className="text-xs text-[#718096] mt-0.5 leading-relaxed">
                {isBn
                  ? 'আপনার সাম্প্রতিক অগ্রগতি ও মুড অনুযায়ী চিন্তাশীল জার্নালিং প্রশ্ন তৈরি করুন।'
                  : 'Get thoughtful journaling prompts tailored to your recent productivity and mood.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={aiLoading}
            onClick={() => void handleGeneratePrompts()}
            className="min-h-[42px] px-4 rounded-xl bg-[#2468C9] hover:bg-[#1D55A8] text-white text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60 shrink-0"
          >
            {aiLoading ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : aiPrompts.length > 0 ? (
              <RefreshCw className="w-4 h-4" strokeWidth={2.2} />
            ) : (
              <Sparkles className="w-4 h-4" strokeWidth={2.2} />
            )}
            <span>
              {aiLoading
                ? isBn
                  ? 'তৈরি হচ্ছে...'
                  : 'Generating...'
                : aiPrompts.length > 0
                  ? isBn
                    ? 'নতুন প্রশ্ন'
                    : 'Regenerate'
                  : isBn
                    ? 'প্রম্পট তৈরি করুন'
                    : 'Generate Prompts'}
            </span>
          </button>
        </div>

        {/* Mood Selector */}
        <div className="space-y-2">
          <div className="text-xs font-semibold text-[#172B4D]">
            {isBn ? 'আজ আপনার মুড কেমন?' : 'How are you feeling today?'}
          </div>
          <div className="flex flex-wrap gap-2">
            {MOOD_OPTIONS.map((m) => {
              const active = selectedMood === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setSelectedMood(m.id)}
                  className={`min-h-[34px] px-3 rounded-full text-xs font-semibold border transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#123B70] border-[#123B70] text-white'
                      : 'bg-[#F5F8FC] border-[#E6EDF5] text-[#4A5568] hover:border-[#2468C9]/40'
                  }`}
                >
                  {isBn ? m.bn : m.en}
                </button>
              );
            })}
          </div>
        </div>

        <input
          type="text"
          maxLength={240}
          value={moodNote}
          onChange={(e) => setMoodNote(e.target.value)}
          placeholder={
            isBn
              ? 'ঐচ্ছিক: আজকের দিন নিয়ে এক লাইন লিখুন...'
              : 'Optional: share a quick note about your day...'
          }
          className="w-full min-h-[42px] px-3.5 rounded-xl bg-[#F5F8FC] border border-[#E6EDF5] text-sm"
        />

        {aiError && (
          <div
            role="alert"
            className="rounded-xl bg-[#FEF2F2] border border-[#FECACA] px-3.5 py-2.5 flex items-start gap-2 text-xs text-[#B91C1C]"
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{aiError}</span>
          </div>
        )}

        {aiInsight && aiPrompts.length > 0 && (
          <div className="space-y-3 pt-1">
            <div className="rounded-xl bg-[#EFF6FF] border border-[#DBEAFE] px-4 py-3 text-sm text-[#1E3A5F] leading-relaxed">
              {aiInsight}
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {aiPrompts.map((p, idx) => (
                <button
                  key={`${p.pillar}-${idx}`}
                  type="button"
                  onClick={() => handleUsePrompt(p)}
                  className="text-left rounded-2xl bg-[#F8FAFC] hover:bg-[#F0F7FF] border border-[#E6EDF5] hover:border-[#2468C9]/40 p-4 transition-colors flex flex-col justify-between gap-2.5 cursor-pointer"
                >
                  <div>
                    <div className="text-[11px] font-bold text-[#2468C9] uppercase tracking-wide">
                      {getCategoryLabel(p.pillar, lang)}
                    </div>
                    <h4 className="mt-1 text-sm font-bold text-[#172B4D]">{p.title}</h4>
                    <p className="mt-1.5 text-xs text-[#4A5568] leading-relaxed">{p.question}</p>
                  </div>
                  <div className="text-xs font-bold text-[#18A66A] inline-flex items-center gap-1 pt-1">
                    <span>{isBn ? 'এই প্রশ্ন নিয়ে লিখুন' : 'Write reflection'}</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Reflection Journal */}
      <section className="surface-card rounded-2xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#EEF2F7] flex items-center justify-between gap-3">
          <h3 className="text-base font-bold text-[#172B4D]">
            {tx(UI_COPY.growth.journal, lang)}
          </h3>
          <button
            type="button"
            onClick={() => {
              setPromptHint(null);
              setSheetOpen(true);
            }}
            className="min-h-[40px] px-3.5 rounded-xl bg-[#123B70] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4" strokeWidth={2.2} />
            <span>{tx(UI_COPY.growth.addNote, lang)}</span>
          </button>
        </div>

        {state.journalNotes.length === 0 ? (
          <div className="py-10 px-6 text-center text-sm text-[#718096]">
            {lang === 'bn'
              ? 'এখনো কোনো রিফ্লেকশন নোট নেই। আপনার প্রথম চিন্তা লিখে রাখুন!'
              : 'No reflection notes yet. Write your first note today!'}
          </div>
        ) : (
          <div className="divide-y divide-[#EEF2F7]">
            {state.journalNotes.map((note) => (
              <article key={note.id} className="p-5 flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-xs text-[#718096] tabular-nums">
                    {getCategoryLabel(note.pillar, lang)} · {note.date}
                  </div>
                  <h4 className="mt-1 text-[15px] font-bold text-[#172B4D]">{note.title}</h4>
                  <p className="mt-1 text-sm text-[#4A5568] leading-relaxed">{note.content}</p>
                </div>
                <button
                  type="button"
                  onClick={() => onDeleteNote(note.id)}
                  aria-label={tx(UI_COPY.planner.delete, lang)}
                  className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-xl text-[#94A3B8] hover:text-[#DC2626] cursor-pointer shrink-0"
                >
                  <Trash2 className="w-4 h-4" strokeWidth={1.9} />
                </button>
              </article>
            ))}
          </div>
        )}
      </section>

      <BottomSheet
        open={sheetOpen}
        onClose={() => {
          setSheetOpen(false);
          setPromptHint(null);
        }}
        title={tx(UI_COPY.growth.addNote, lang)}
        footer={
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => {
                setSheetOpen(false);
                setPromptHint(null);
              }}
              className="flex-1 min-h-[44px] rounded-xl bg-white border border-[#E6EDF5] text-sm font-semibold text-[#4A5568] cursor-pointer"
            >
              {tx(UI_COPY.planner.cancel, lang)}
            </button>
            <button
              type="submit"
              form="journal-form"
              className="flex-1 min-h-[44px] rounded-xl bg-[#123B70] text-white text-sm font-semibold cursor-pointer"
            >
              {tx(UI_COPY.planner.save, lang)}
            </button>
          </div>
        }
      >
        <form id="journal-form" onSubmit={handleSubmit} className="space-y-4">
          {promptHint && (
            <div className="rounded-xl bg-[#EFF6FF] border border-[#DBEAFE] px-3.5 py-2.5 text-xs text-[#1E3A5F] leading-relaxed">
              {promptHint}
            </div>
          )}
          <div>
            <label className="block text-xs font-semibold text-[#172B4D] mb-1.5">
              {tx(UI_COPY.planner.titleLabel, lang)}
            </label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#F5F8FC] border border-[#E6EDF5] text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#172B4D] mb-1.5">
              {lang === 'bn' ? 'ভিত্তি নির্বাচন করুন' : 'Select Pillar'}
            </label>
            <select
              value={pillar}
              onChange={(e) => setPillar(e.target.value as JournalNote['pillar'])}
              className="w-full min-h-[44px] px-3 rounded-xl bg-[#F5F8FC] border border-[#E6EDF5] text-sm"
            >
              {(['discipline', 'health', 'focus', 'learning', 'finance'] as const).map((p) => (
                <option key={p} value={p}>
                  {getCategoryLabel(p, lang)}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#172B4D] mb-1.5">
              {lang === 'bn' ? 'বিস্তারিত রিফ্লেকশন' : 'Reflection'}
            </label>
            <textarea
              required
              rows={4}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              className="w-full p-3.5 rounded-xl bg-[#F5F8FC] border border-[#E6EDF5] text-sm resize-none"
            />
          </div>
        </form>
      </BottomSheet>
    </div>
  );
}
