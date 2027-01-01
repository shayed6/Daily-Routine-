import React, { useState } from 'react';
import { Activity, Flame, Plus, Route, Timer, Trash2 } from 'lucide-react';
import { UI_COPY, getCategoryLabel, getTodayISO, tx } from '../../data/translations';
import { AppState, WorkoutEntry } from '../../types/app';
import { BottomSheet } from '../ui/BottomSheet';
import { ProgressRing } from '../ui/ProgressRing';

interface ExerciseScreenProps {
  state: AppState;
  onAddWorkout: (entry: Omit<WorkoutEntry, 'id'>) => void;
  onDeleteWorkout: (id: string) => void;
}

export function ExerciseScreen({ state, onAddWorkout, onDeleteWorkout }: ExerciseScreenProps) {
  const lang = state.settings.language;
  const [sheetOpen, setSheetOpen] = useState(false);

  const [title, setTitle] = useState('');
  const [type, setType] = useState<WorkoutEntry['type']>('walk');
  const [durationMinutes, setDurationMinutes] = useState('30');
  const [calories, setCalories] = useState('160');
  const [distanceKm, setDistanceKm] = useState('2.5');

  const totalMinutes = state.workouts.reduce((a, b) => a + b.durationMinutes, 0);
  const totalCalories = state.workouts.reduce((a, b) => a + b.calories, 0);
  const totalDistance = state.workouts.reduce((a, b) => a + (b.distanceKm ?? 0), 0);
  const goalMinutes = 150;
  const ringPct = Math.min(100, Math.round((totalMinutes / goalMinutes) * 100));

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const mins = Number(durationMinutes);
    const kcal = Number(calories);
    if (!title.trim() || !mins || mins <= 0) return;
    const now = new Date();
    onAddWorkout({
      title: title.trim(),
      type,
      durationMinutes: mins,
      calories: kcal || mins * 6,
      distanceKm: distanceKm ? Number(distanceKm) : undefined,
      date: getTodayISO(),
      time: `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`,
    });
    setTitle('');
    setSheetOpen(false);
  };

  return (
    <div className="space-y-5">
      {/* Apple Health / Google Fit inspired summary card */}
      <section className="surface-card rounded-2xl p-5 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-5">
          <div className="flex items-center gap-5">
            <ProgressRing
              value={ringPct}
              size={104}
              strokeWidth={10}
              color="#18A66A"
              trackColor="#E6F5EE"
            >
              <div className="text-center">
                <div className="text-xl font-bold text-[#172B4D] tabular-nums leading-none">
                  {ringPct}%
                </div>
                <div className="text-[10px] text-[#718096] mt-0.5">
                  {totalMinutes}/{goalMinutes}
                </div>
              </div>
            </ProgressRing>

            <div className="space-y-1">
              <p className="text-xs font-medium text-[#718096]">
                {lang === 'bn' ? 'সাপ্তাহিক সক্রিয় লক্ষ্য' : 'Weekly Active Goal'}
              </p>
              <h2 className="text-2xl font-bold text-[#172B4D] tabular-nums">
                {totalMinutes} {tx(UI_COPY.common.min, lang)}
              </h2>
              <p className="text-xs text-[#18A66A] font-semibold">
                {state.workouts.length}{' '}
                {lang === 'bn' ? 'টি সেশন সম্পন্ন' : 'sessions completed'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setSheetOpen(true)}
            className="min-h-[44px] px-4 rounded-xl bg-[#18A66A] hover:bg-[#148E5B] text-white text-sm font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
          >
            <Plus className="w-4 h-4" strokeWidth={2.3} />
            <span>{tx(UI_COPY.exercise.logWorkout, lang)}</span>
          </button>
        </div>

        <div className="mt-5 pt-4 border-t border-[#EEF2F7] grid grid-cols-3 gap-3">
          <div className="flex items-center gap-2.5">
            <Timer className="w-4 h-4 text-[#2468C9] shrink-0" strokeWidth={2} />
            <div>
              <div className="text-[11px] text-[#718096]">{tx(UI_COPY.exercise.activeMinutes, lang)}</div>
              <div className="text-sm font-bold tabular-nums">{totalMinutes}m</div>
            </div>
          </div>
          <div className="flex items-center gap-2.5">
            <Flame className="w-4 h-4 text-[#D97706] shrink-0" strokeWidth={2} />
            <div>
              <div className="text-[11px] text-[#718096]">{tx(UI_COPY.exercise.calories, lang)}</div>
              <div className="text-sm font-bold tabular-nums">{totalCalories}</div>
            </div>
          </div>
          <div className="flex items-center gap-2.5">
            <Route className="w-4 h-4 text-[#18A66A] shrink-0" strokeWidth={2} />
            <div>
              <div className="text-[11px] text-[#718096]">{tx(UI_COPY.exercise.distance, lang)}</div>
              <div className="text-sm font-bold tabular-nums">{totalDistance.toFixed(1)} km</div>
            </div>
          </div>
        </div>
      </section>

      {/* Workout History List */}
      <section className="surface-card rounded-2xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#EEF2F7]">
          <h3 className="text-base font-bold text-[#172B4D]">
            {tx(UI_COPY.exercise.history, lang)}
          </h3>
        </div>
        <div className="divide-y divide-[#EEF2F7]">
          {state.workouts.map((w) => (
            <div key={w.id} className="px-5 py-3.5 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-[#18A66A]/10 text-[#18A66A] flex items-center justify-center shrink-0">
                  <Activity className="w-[18px] h-[18px]" strokeWidth={2} />
                </div>
                <div className="min-w-0">
                  <div className="text-sm font-bold text-[#172B4D] truncate">{w.title}</div>
                  <div className="text-xs text-[#718096] tabular-nums mt-0.5">
                    {getCategoryLabel(w.type, lang)} · {w.durationMinutes} {tx(UI_COPY.common.min, lang)} ·{' '}
                    {w.calories} {tx(UI_COPY.common.kcal, lang)}
                    {w.distanceKm ? ` · ${w.distanceKm} ${tx(UI_COPY.common.km, lang)}` : ''}
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <span className="text-xs text-[#94A3B8] tabular-nums hidden sm:inline">
                  {w.date}
                </span>
                <button
                  type="button"
                  onClick={() => onDeleteWorkout(w.id)}
                  aria-label={tx(UI_COPY.planner.delete, lang)}
                  className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-xl text-[#94A3B8] hover:text-[#DC2626] cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" strokeWidth={1.9} />
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>

      <BottomSheet
        open={sheetOpen}
        onClose={() => setSheetOpen(false)}
        title={tx(UI_COPY.exercise.logWorkout, lang)}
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
              form="workout-form"
              className="flex-1 min-h-[44px] rounded-xl bg-[#18A66A] text-white text-sm font-semibold cursor-pointer"
            >
              {tx(UI_COPY.planner.save, lang)}
            </button>
          </div>
        }
      >
        <form id="workout-form" onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-[#172B4D] mb-1.5">
              {tx(UI_COPY.planner.titleLabel, lang)}
            </label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={lang === 'bn' ? 'যেমন: বিকেলের দৌড়' : 'e.g. Evening jog'}
              className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#F5F8FC] border border-[#E6EDF5] text-sm focus:outline-none focus:border-[#2468C9]"
            />
          </div>

          <div className="grid grid-cols-3 gap-2">
            {(['walk', 'run', 'cycle', 'yoga', 'strength'] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setType(t)}
                className={`min-h-[40px] rounded-xl text-xs font-semibold border cursor-pointer ${
                  type === t
                    ? 'bg-[#123B70] text-white border-[#123B70]'
                    : 'bg-white text-[#4A5568] border-[#E6EDF5]'
                }`}
              >
                {getCategoryLabel(t, lang)}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#172B4D] mb-1.5">
                {tx(UI_COPY.common.min, lang)}
              </label>
              <input
                type="number"
                required
                min="1"
                value={durationMinutes}
                onChange={(e) => setDurationMinutes(e.target.value)}
                className="w-full min-h-[44px] px-3 rounded-xl bg-[#F5F8FC] border border-[#E6EDF5] text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#172B4D] mb-1.5">
                {tx(UI_COPY.exercise.calories, lang)}
              </label>
              <input
                type="number"
                min="1"
                value={calories}
                onChange={(e) => setCalories(e.target.value)}
                className="w-full min-h-[44px] px-3 rounded-xl bg-[#F5F8FC] border border-[#E6EDF5] text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#172B4D] mb-1.5">
                {tx(UI_COPY.common.km, lang)}
              </label>
              <input
                type="number"
                step="0.1"
                min="0"
                value={distanceKm}
                onChange={(e) => setDistanceKm(e.target.value)}
                className="w-full min-h-[44px] px-3 rounded-xl bg-[#F5F8FC] border border-[#E6EDF5] text-sm tabular-nums"
              />
            </div>
          </div>
        </form>
      </BottomSheet>
    </div>
  );
}
