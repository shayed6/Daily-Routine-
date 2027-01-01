import React, { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { UI_COPY, getCategoryLabel, getTodayISO, tx } from '../../data/translations';
import { AppState, JournalNote } from '../../types/app';
import { buildLastNDaysSeries, computeTodayCompletionPct } from '../../utils/stats';
import { BottomSheet } from '../ui/BottomSheet';

interface GrowthCenterScreenProps {
  state: AppState;
  onAddNote: (note: Omit<JournalNote, 'id' | 'date'>) => void;
  onDeleteNote: (id: string) => void;
}

export function GrowthCenterScreen({ state, onAddNote, onDeleteNote }: GrowthCenterScreenProps) {
  const lang = state.settings.language;
  const todayISO = getTodayISO();
  const [sheetOpen, setSheetOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [pillar, setPillar] = useState<JournalNote['pillar']>('discipline');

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
    setSheetOpen(false);
  };

  return (
    <div className="space-y-5">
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

      {/* Reflection Journal */}
      <section className="surface-card rounded-2xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#EEF2F7] flex items-center justify-between gap-3">
          <h3 className="text-base font-bold text-[#172B4D]">
            {tx(UI_COPY.growth.journal, lang)}
          </h3>
          <button
            type="button"
            onClick={() => setSheetOpen(true)}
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
        onClose={() => setSheetOpen(false)}
        title={tx(UI_COPY.growth.addNote, lang)}
        footer={
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setSheetOpen(false)}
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
