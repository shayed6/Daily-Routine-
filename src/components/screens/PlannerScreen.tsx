import React, { useMemo, useState } from 'react';
import {
  BellRing,
  Calendar as CalendarIcon,
  CalendarCheck,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  Lock,
  Pencil,
  Plus,
  Repeat,
  Trash2,
} from 'lucide-react';
import {
  UI_COPY,
  addDaysISO,
  formatDisplayDate,
  getCategoryLabel,
  getTodayISO,
  tx,
} from '../../data/translations';
import { ASSETS, AppState, PLANNER_XP_REWARD, PlannerItem, PlannerSection, formatUnits } from '../../types/app';
import {
  IcsExportScope,
  buildPlannerIcs,
  doesPlannerItemMatchDate,
  downloadIcsFile,
  isRoutinePlannerItem,
} from '../../utils/icsExport';
import { BottomSheet } from '../ui/BottomSheet';
import { SafeImage } from '../ui/SafeImage';

interface PlannerScreenProps {
  state: AppState;
  onToggleItem: (id: string) => void;
  onSaveItem: (item: Omit<PlannerItem, 'id'> & { id?: string }) => void;
  onDeleteItem: (id: string) => void;
}

const SECTION_META: {
  id: PlannerSection;
  icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
  iconBg: string;
}[] = [
  { id: 'schedule', icon: CalendarIcon, iconBg: 'bg-[#E0F2FE] text-[#0284C7]' },
  { id: 'tasks', icon: CalendarCheck, iconBg: 'bg-[#E5F7EE] text-[#18A66A]' },
  { id: 'routines', icon: Repeat, iconBg: 'bg-[#FEF3C7] text-[#D97706]' },
  { id: 'reminders', icon: BellRing, iconBg: 'bg-[#EEF2FF] text-[#4F46E5]' },
];

const doesItemAppearOnDate = doesPlannerItemMatchDate;

export function PlannerScreen({
  state,
  onToggleItem,
  onSaveItem,
  onDeleteItem,
}: PlannerScreenProps) {
  const lang = state.settings.language;
  const todayISO = getTodayISO();

  const [selectedDate, setSelectedDate] = useState(todayISO);
  const [monthPickerOpen, setMonthPickerOpen] = useState(false);
  const [activeFilter, setActiveFilter] = useState<PlannerSection | 'all'>('all');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [exportSheetOpen, setExportSheetOpen] = useState(false);
  const [exportScope, setExportScope] = useState<IcsExportScope>('routines');
  const [exportNotice, setExportNotice] = useState<string | null>(null);

  // Add / Edit bottom sheet state
  const [sheetOpen, setSheetOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [note, setNote] = useState('');
  const [date, setDate] = useState(selectedDate);
  const [time, setTime] = useState('09:30');
  const [section, setSection] = useState<PlannerSection>('tasks');
  const [repeatMode, setRepeatMode] = useState<'none' | 'daily' | 'weekly'>('none');
  const [reminder, setReminder] = useState(true);
  const [category, setCategory] = useState<PlannerItem['category']>('work');
  const [priority, setPriority] = useState<PlannerItem['priority']>('medium');

  // Week strip centered around selectedDate (Sun–Sat or 7 days containing selectedDate)
  const weekDates = useMemo(() => {
    const d = new Date(selectedDate + 'T12:00:00');
    const dayOfWeek = d.getDay();
    const startOffset = -dayOfWeek;
    return Array.from({ length: 7 }, (_, i) => addDaysISO(selectedDate, startOffset + i));
  }, [selectedDate]);

  // Month picker grid for current selected month
  const monthGrid = useMemo(() => {
    const base = new Date(selectedDate + 'T12:00:00');
    const year = base.getFullYear();
    const month = base.getMonth();
    const firstDay = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const cells: (string | null)[] = Array(firstDay).fill(null);
    for (let day = 1; day <= daysInMonth; day++) {
      cells.push(`${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`);
    }
    return {
      year,
      month,
      label: base.toLocaleDateString(lang === 'bn' ? 'bn-BD' : 'en-US', {
        month: 'long',
        year: 'numeric',
      }),
      cells,
    };
  }, [selectedDate, lang]);

  const shiftMonth = (delta: number) => {
    const base = new Date(selectedDate + 'T12:00:00');
    base.setMonth(base.getMonth() + delta);
    const y = base.getFullYear();
    const m = String(base.getMonth() + 1).padStart(2, '0');
    const day = String(Math.min(28, base.getDate())).padStart(2, '0');
    setSelectedDate(`${y}-${m}-${day}`);
  };

  // All items on the selected date
  const dateItems = useMemo(
    () =>
      state.plannerItems
        .filter((item) => doesItemAppearOnDate(item, selectedDate))
        .sort((a, b) => a.time.localeCompare(b.time)),
    [state.plannerItems, selectedDate]
  );

  // Live count per tile on the selected date
  const counts = useMemo(
    () => ({
      schedule: dateItems.filter((i) => i.section === 'schedule').length,
      tasks: dateItems.filter((i) => i.section === 'tasks').length,
      routines: dateItems.filter((i) => i.section === 'routines').length,
      reminders: dateItems.filter((i) => i.section === 'reminders').length,
    }),
    [dateItems]
  );

  const visibleItems = useMemo(
    () =>
      activeFilter === 'all'
        ? dateItems
        : dateItems.filter((item) => item.section === activeFilter),
    [dateItems, activeFilter]
  );

  // Today's Plan Progress Bar (always reflects TODAY's items)
  const todayItems = useMemo(
    () => state.plannerItems.filter((item) => doesItemAppearOnDate(item, todayISO)),
    [state.plannerItems, todayISO]
  );
  const todayDone = todayItems.filter((i) => i.completed).length;
  const todayTotal = todayItems.length;
  const todayPct = todayTotal > 0 ? Math.round((todayDone / todayTotal) * 100) : 0;

  const isFutureDate = selectedDate > todayISO;

  const openCreateSheet = () => {
    setEditingId(null);
    setTitle('');
    setNote('');
    setDate(selectedDate);
    setTime('09:30');
    const defaultSection = activeFilter === 'all' ? 'tasks' : activeFilter;
    setSection(defaultSection);
    setRepeatMode(defaultSection === 'routines' ? 'daily' : 'none');
    setReminder(defaultSection === 'reminders');
    setCategory('work');
    setPriority('medium');
    setSheetOpen(true);
  };

  const openEditSheet = (item: PlannerItem) => {
    setEditingId(item.id);
    setTitle(item.title);
    setNote(item.note ?? '');
    setDate(item.date);
    setTime(item.time);
    setSection(item.section);
    setRepeatMode(item.repeatMode ?? (item.section === 'routines' ? 'daily' : 'none'));
    setReminder(Boolean(item.reminder ?? item.section === 'reminders'));
    setCategory(item.category);
    setPriority(item.priority);
    setSheetOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    const existing = editingId ? state.plannerItems.find((i) => i.id === editingId) : undefined;
    onSaveItem({
      id: editingId ?? undefined,
      title: title.trim(),
      note: note.trim() || undefined,
      date,
      time,
      section,
      repeatMode,
      reminder,
      category,
      priority,
      completed: existing?.completed ?? false,
      xpAwardedDates: existing?.xpAwardedDates ?? [],
      xpReward: PLANNER_XP_REWARD,
    });
    setSelectedDate(date);
    setSheetOpen(false);
  };

  const hasItemsOnDate = (iso: string) =>
    state.plannerItems.some((item) => doesItemAppearOnDate(item, iso));

  const routineItems = useMemo(
    () => state.plannerItems.filter(isRoutinePlannerItem),
    [state.plannerItems]
  );

  const exportCandidates = useMemo(() => {
    if (exportScope === 'routines') return routineItems;
    if (exportScope === 'selectedDate') return dateItems;
    return state.plannerItems;
  }, [exportScope, routineItems, dateItems, state.plannerItems]);

  const handleExportIcs = () => {
    if (exportCandidates.length === 0) return;
    const calName =
      exportScope === 'routines'
        ? 'Daily Routine - Routines'
        : exportScope === 'selectedDate'
          ? `Daily Routine - ${selectedDate}`
          : 'Daily Routine Planner';
    const filename =
      exportScope === 'routines'
        ? `daily-routine-routines-${todayISO}.ics`
        : exportScope === 'selectedDate'
          ? `daily-routine-${selectedDate}.ics`
          : `daily-routine-planner-${todayISO}.ics`;

    const icsContent = buildPlannerIcs(exportCandidates, calName);
    downloadIcsFile(icsContent, filename);
    setExportSheetOpen(false);
    setExportNotice(
      lang === 'bn'
        ? `${exportCandidates.length}টি আইটেম .ics ক্যালেন্ডার ফাইল হিসেবে ডাউনলোড হয়েছে।`
        : `Downloaded ${exportCandidates.length} item${exportCandidates.length === 1 ? '' : 's'} as .ics calendar file.`
    );
    setTimeout(() => setExportNotice(null), 4000);
  };

  const weekdayLabels =
    lang === 'bn'
      ? ['রবি', 'সোম', 'মঙ্গল', 'বুধ', 'বৃহ', 'শুক্র', 'শনি']
      : ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

  const repeatLabel = (mode?: 'none' | 'daily' | 'weekly') => {
    if (mode === 'daily') return lang === 'bn' ? 'প্রতিদিন' : 'Daily';
    if (mode === 'weekly') return lang === 'bn' ? 'সাপ্তাহিক' : 'Weekly';
    return lang === 'bn' ? 'একবার' : 'None';
  };

  return (
    <div className="space-y-4 sm:space-y-5">
      {/* 1. Illustrated Header Banner matching Home */}
      <section className="relative overflow-hidden rounded-3xl shadow-sm min-h-[132px] sm:min-h-[148px] flex items-end bg-[#5EBDF6]">
        <SafeImage
          src={ASSETS.heroCottage}
          alt={tx(UI_COPY.planner.title, lang)}
          className="absolute inset-0 w-full h-full object-cover object-center"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-r from-[#0F3559]/80 via-[#0F3559]/45 to-transparent"
        />
        <div className="relative z-10 w-full p-5 sm:p-6 flex items-end justify-between gap-3 text-white">
          <div className="min-w-0">
            <h2 className="text-2xl sm:text-[28px] font-extrabold tracking-tight drop-shadow-sm">
              {tx(UI_COPY.planner.title, lang)}
            </h2>
            <p className="text-xs sm:text-sm text-white/90 mt-0.5 truncate">
              {formatDisplayDate(selectedDate, lang)}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setSelectedDate(todayISO)}
            className="min-h-[40px] px-3.5 rounded-full bg-white/90 hover:bg-white text-[#123B70] text-xs font-bold shadow-sm transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            {lang === 'bn' ? 'আজকে ফিরুন' : 'Today'}
          </button>
        </div>
      </section>

      {/* 2. Week Strip with Month Picker */}
      <section className="surface-card rounded-3xl p-3.5 sm:p-4 space-y-3">
        <div className="flex items-center justify-between gap-2 px-1">
          <button
            type="button"
            onClick={() => setMonthPickerOpen((open) => !open)}
            className="min-h-[40px] px-3 -ml-2 rounded-xl hover:bg-[#F5F8FC] text-[#172B4D] text-sm sm:text-base font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <span>{monthGrid.label}</span>
            <ChevronDown
              className={`w-4 h-4 text-[#718096] transition-transform ${
                monthPickerOpen ? 'rotate-180' : ''
              }`}
              strokeWidth={2.2}
            />
          </button>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => shiftMonth(-1)}
              aria-label="Previous month"
              className="min-h-[40px] min-w-[40px] rounded-xl hover:bg-[#F5F8FC] text-[#4A5568] flex items-center justify-center cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" strokeWidth={2.2} />
            </button>
            <button
              type="button"
              onClick={() => shiftMonth(1)}
              aria-label="Next month"
              className="min-h-[40px] min-w-[40px] rounded-xl hover:bg-[#F5F8FC] text-[#4A5568] flex items-center justify-center cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" strokeWidth={2.2} />
            </button>
          </div>
        </div>

        {/* Week Strip */}
        <div className="grid grid-cols-7 gap-1.5">
          {weekDates.map((iso) => {
            const d = new Date(iso + 'T12:00:00');
            const dayName = d.toLocaleDateString(lang === 'bn' ? 'bn-BD' : 'en-US', {
              weekday: 'short',
            });
            const dayNum = d.getDate();
            const isSelected = iso === selectedDate;
            const isToday = iso === todayISO;
            const hasDot = hasItemsOnDate(iso);

            return (
              <button
                key={iso}
                type="button"
                onClick={() => setSelectedDate(iso)}
                className={`min-h-[68px] rounded-2xl flex flex-col items-center justify-center gap-1 transition-all cursor-pointer ${
                  isSelected
                    ? 'bg-[#18A66A] text-white shadow-sm'
                    : isToday
                      ? 'bg-[#E5F7EE] text-[#123B70] ring-1 ring-[#18A66A]/45'
                      : 'hover:bg-[#F5F8FC] text-[#172B4D]'
                }`}
              >
                <span
                  className={`text-[11px] font-medium ${
                    isSelected ? 'text-white/85' : isToday ? 'text-[#18A66A]' : 'text-[#718096]'
                  }`}
                >
                  {dayName}
                </span>
                <span className="text-base font-bold tabular-nums leading-none">{dayNum}</span>
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    hasDot
                      ? isSelected
                        ? 'bg-white'
                        : 'bg-[#18A66A]'
                      : 'bg-transparent'
                  }`}
                />
              </button>
            );
          })}
        </div>

        {/* Collapsible Full Month Picker Grid */}
        {monthPickerOpen && (
          <div className="pt-3 border-t border-[#EEF2F7]">
            <div className="grid grid-cols-7 gap-1 mb-1">
              {weekdayLabels.map((lbl, idx) => (
                <div key={idx} className="text-center text-[11px] font-medium text-[#718096] py-1">
                  {lbl}
                </div>
              ))}
            </div>
            <div className="grid grid-cols-7 gap-1">
              {monthGrid.cells.map((iso, idx) => {
                if (!iso) return <div key={`empty-${idx}`} />;
                const dayNum = new Date(iso + 'T12:00:00').getDate();
                const isSelected = iso === selectedDate;
                const isToday = iso === todayISO;
                const hasDot = hasItemsOnDate(iso);
                return (
                  <button
                    key={iso}
                    type="button"
                    onClick={() => {
                      setSelectedDate(iso);
                      setMonthPickerOpen(false);
                    }}
                    className={`min-h-[42px] rounded-xl flex flex-col items-center justify-center gap-0.5 text-sm font-semibold tabular-nums transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-[#18A66A] text-white'
                        : isToday
                          ? 'bg-[#E5F7EE] text-[#18A66A] ring-1 ring-[#18A66A]/45'
                          : 'hover:bg-[#F5F8FC] text-[#172B4D]'
                    }`}
                  >
                    <span>{dayNum}</span>
                    <span
                      className={`w-1 h-1 rounded-full ${
                        hasDot ? (isSelected ? 'bg-white' : 'bg-[#2468C9]') : 'bg-transparent'
                      }`}
                    />
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </section>

      {/* 3. Today's Plan Progress Bar */}
      <section className="surface-card rounded-2xl px-4 sm:px-5 py-4">
        <div className="flex items-center justify-between gap-3 mb-2">
          <h3 className="text-sm font-bold text-[#172B4D]">
            {lang === 'bn' ? 'আজকের প্ল্যান অগ্রগতি' : "Today's Plan Progress"}
          </h3>
          <span className="text-xs font-bold text-[#18A66A] tabular-nums">
            {todayDone}/{todayTotal} ({todayPct}%)
          </span>
        </div>
        <div className="h-2.5 rounded-full bg-[#E6F4EC] overflow-hidden">
          <div
            className="h-full rounded-full bg-[#18A66A] transition-[width] duration-300"
            style={{ width: `${todayPct}%` }}
          />
        </div>
      </section>

      {/* 4. Four Interactive Filter Tiles with Live Counts */}
      <section className="grid grid-cols-4 gap-2.5 sm:gap-3">
        {SECTION_META.map(({ id, icon: Icon, iconBg }) => {
          const isActive = activeFilter === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setActiveFilter(isActive ? 'all' : id)}
              className={`rounded-2xl px-2 py-3.5 sm:py-4 flex flex-col items-center text-center transition-all cursor-pointer ${
                isActive
                  ? 'bg-[#E9F8F1] border-2 border-[#18A66A] shadow-xs'
                  : 'surface-card hover:border-[#18A66A]/35'
              }`}
            >
              <div className={`w-10 h-10 rounded-2xl flex items-center justify-center ${iconBg}`}>
                <Icon className="w-[18px] h-[18px]" strokeWidth={2.1} />
              </div>
              <div className="mt-2 text-[11px] sm:text-xs font-bold text-[#172B4D] truncate w-full">
                {tx(UI_COPY.planner[id], lang)}
              </div>
              <div className="text-xs font-bold text-[#18A66A] tabular-nums mt-0.5">
                {counts[id]}
              </div>
            </button>
          );
        })}
      </section>

      {/* Active Filter Caption, Export .ics & Desktop Add */}
      <div className="flex items-center justify-between gap-2 px-1">
        <div className="flex items-center gap-2 text-sm font-bold text-[#172B4D] min-w-0">
          <span className="truncate">
            {activeFilter === 'all'
              ? lang === 'bn'
                ? 'এই দিনের সব আইটেম'
                : 'All Items'
              : tx(UI_COPY.planner[activeFilter], lang)}
          </span>
          <span className="text-xs font-medium text-[#718096] tabular-nums shrink-0">
            ({visibleItems.length})
          </span>
          {activeFilter !== 'all' && (
            <button
              type="button"
              onClick={() => setActiveFilter('all')}
              className="text-xs font-semibold text-[#2468C9] hover:underline cursor-pointer ml-1 shrink-0"
            >
              {lang === 'bn' ? 'সব দেখুন' : 'Show all'}
            </button>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              setExportScope(routineItems.length > 0 ? 'routines' : 'all');
              setExportSheetOpen(true);
            }}
            className="inline-flex items-center gap-1.5 min-h-[40px] sm:min-h-[42px] px-3 sm:px-3.5 rounded-full bg-white hover:bg-[#F5F8FC] border border-[#E6EDF5] text-[#123B70] text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" strokeWidth={2.2} />
            <span>{lang === 'bn' ? '.ics এক্সপোর্ট' : 'Export .ics'}</span>
          </button>

          <button
            type="button"
            onClick={openCreateSheet}
            className="hidden sm:inline-flex items-center gap-1.5 min-h-[42px] px-4 rounded-full bg-[#18A66A] hover:bg-[#148E5B] text-white text-xs sm:text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-4 h-4" strokeWidth={2.3} />
            <span>{tx(UI_COPY.planner.addItem, lang)}</span>
          </button>
        </div>
      </div>

      {exportNotice && (
        <div className="rounded-2xl bg-[#E9F8F1] border border-[#18A66A]/25 px-4 py-3 flex items-center gap-2.5 text-xs sm:text-sm font-medium text-[#116944]">
          <CheckCircle2 className="w-4 h-4 text-[#18A66A] shrink-0" strokeWidth={2.2} />
          <span>{exportNotice}</span>
        </div>
      )}

      {/* Items List / Friendly Empty State */}
      <section className="surface-card rounded-3xl overflow-hidden">
        {visibleItems.length === 0 ? (
          <div className="py-12 px-6 text-center">
            <div className="w-14 h-14 rounded-2xl bg-[#E9F8F1] text-[#18A66A] flex items-center justify-center mx-auto mb-3">
              <CalendarCheck className="w-7 h-7" strokeWidth={1.8} />
            </div>
            <h3 className="text-base font-bold text-[#172B4D]">
              {activeFilter === 'all'
                ? lang === 'bn'
                  ? 'এই তারিখে এখনো কোনো প্ল্যান নেই'
                  : 'Nothing planned for this day'
                : lang === 'bn'
                  ? `এই বিভাগে কোনো ${tx(UI_COPY.planner[activeFilter], lang)} নেই`
                  : `No ${tx(UI_COPY.planner[activeFilter], lang).toLowerCase()} yet`}
            </h3>
            <p className="mt-1 text-sm text-[#718096] max-w-xs mx-auto">
              {tx(UI_COPY.planner.emptySub, lang)}
            </p>
            <button
              type="button"
              onClick={openCreateSheet}
              className="mt-4 min-h-[44px] px-5 rounded-full bg-[#18A66A] hover:bg-[#148E5B] text-white text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" strokeWidth={2.2} />
              <span>{tx(UI_COPY.planner.addItem, lang)}</span>
            </button>
          </div>
        ) : (
          <div className="divide-y divide-[#EEF2F7]">
            {visibleItems.map((item) => {
              const isItemRepeating =
                item.repeatMode === 'daily' ||
                item.repeatMode === 'weekly' ||
                item.section === 'routines';
              const isLockedFuture = isFutureDate && !isItemRepeating;
              const xpAlreadyAwardedToday = (item.xpAwardedDates ?? []).includes(todayISO);

              return (
                <div
                  key={item.id}
                  className="px-3.5 sm:px-5 py-3.5 hover:bg-[#FAFCFF] transition-colors"
                >
                  <div className="flex items-start gap-2.5">
                    <button
                      type="button"
                      disabled={isLockedFuture}
                      onClick={() => onToggleItem(item.id)}
                      aria-label={item.title}
                      className={`min-h-[44px] min-w-[44px] -ml-1.5 flex items-center justify-center rounded-xl shrink-0 ${
                        isLockedFuture ? 'cursor-not-allowed opacity-60' : 'cursor-pointer'
                      }`}
                    >
                      {isLockedFuture ? (
                        <span className="w-6 h-6 rounded-full bg-[#EEF2F7] text-[#94A3B8] flex items-center justify-center">
                          <Lock className="w-3.5 h-3.5" strokeWidth={2} />
                        </span>
                      ) : (
                        <span
                          className={`w-[22px] h-[22px] rounded-full border-2 flex items-center justify-center transition-colors ${
                            item.completed
                              ? 'bg-[#18A66A] border-[#18A66A] text-white'
                              : 'border-[#CBD5E1] bg-white hover:border-[#18A66A]'
                          }`}
                        >
                          {item.completed && <Check className="w-3.5 h-3.5" strokeWidth={3} />}
                        </span>
                      )}
                    </button>

                    <div className="flex-1 min-w-0 pt-1">
                      <div
                        className={`text-[15px] font-semibold ${
                          item.completed ? 'text-[#718096] line-through' : 'text-[#172B4D]'
                        }`}
                      >
                        {item.title}
                      </div>
                      {item.note && (
                        <p className="text-xs text-[#718096] mt-0.5 line-clamp-2">{item.note}</p>
                      )}
                      <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#718096] tabular-nums">
                        <span className="inline-flex items-center gap-1">
                          <Clock className="w-3.5 h-3.5" strokeWidth={1.8} />
                          {item.time}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{tx(UI_COPY.planner[item.section], lang)}</span>
                        <span aria-hidden="true">·</span>
                        {(() => {
                          const custom = state.customCategories.find((c) => c.id === item.category);
                          const builtinColorMap: Record<string, string> = {
                            health: '#18A66A',
                            work: '#2468C9',
                            personal: '#123B70',
                            learning: '#0D9488',
                            finance: '#D97706',
                          };
                          const dotColor = custom?.color ?? builtinColorMap[item.category] ?? '#718096';
                          const labelText = custom?.name ?? getCategoryLabel(item.category, lang);
                          return (
                            <span className="inline-flex items-center gap-1.5">
                              <span
                                className="w-2 h-2 rounded-full shrink-0"
                                style={{ backgroundColor: dotColor }}
                              />
                              <span>{labelText}</span>
                            </span>
                          );
                        })()}
                        {(item.repeatMode === 'daily' ||
                          item.repeatMode === 'weekly' ||
                          item.section === 'routines') && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="inline-flex items-center gap-1 text-[#18A66A] font-medium">
                              <Repeat className="w-3 h-3" strokeWidth={2} />
                              {repeatLabel(item.repeatMode ?? 'daily')}
                            </span>
                          </>
                        )}
                        {(item.reminder || item.section === 'reminders') && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="inline-flex items-center gap-1 text-[#2468C9] font-medium">
                              <BellRing className="w-3 h-3" strokeWidth={2} />
                              {lang === 'bn' ? 'রিমাইন্ডার' : 'Reminder'}
                            </span>
                          </>
                        )}
                        {isLockedFuture ? (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-[#94A3B8]">
                              {lang === 'bn' ? 'ভবিষ্যতের কাজ' : 'Upcoming'}
                            </span>
                          </>
                        ) : (
                          <>
                            <span aria-hidden="true">·</span>
                            <span
                              className={
                                xpAlreadyAwardedToday ? 'text-[#94A3B8]' : 'text-[#123B70] font-semibold'
                              }
                            >
                              {xpAlreadyAwardedToday
                                ? lang === 'bn'
                                  ? 'XP সংগৃহীত'
                                  : 'XP earned today'
                                : `+${formatUnits(item.xpReward)} XP`}
                            </span>
                          </>
                        )}
                      </div>
                    </div>

                    {/* Edit & Delete Actions */}
                    <div className="flex items-center shrink-0">
                      <button
                        type="button"
                        onClick={() => openEditSheet(item)}
                        aria-label={tx(UI_COPY.planner.edit, lang)}
                        className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#718096] hover:text-[#123B70] hover:bg-[#EAF1FA] transition-colors cursor-pointer"
                      >
                        <Pencil className="w-4 h-4" strokeWidth={1.9} />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setConfirmDeleteId(confirmDeleteId === item.id ? null : item.id)
                        }
                        aria-label={tx(UI_COPY.planner.delete, lang)}
                        className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#718096] hover:text-[#DC2626] hover:bg-[#FEE2E2]/60 transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" strokeWidth={1.9} />
                      </button>
                    </div>
                  </div>

                  {/* Inline Delete Confirmation */}
                  {confirmDeleteId === item.id && (
                    <div className="mt-2.5 ml-11 p-3 rounded-xl bg-[#FEF2F2] border border-[#FECACA] flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[#991B1B]">
                        {lang === 'bn'
                          ? 'এই আইটেমটি মুছে ফেলতে চান?'
                          : 'Delete this item permanently?'}
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="min-h-[34px] px-3 rounded-lg bg-white border border-[#E6EDF5] text-xs font-semibold text-[#4A5568] cursor-pointer"
                        >
                          {tx(UI_COPY.planner.cancel, lang)}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            onDeleteItem(item.id);
                            setConfirmDeleteId(null);
                          }}
                          className="min-h-[34px] px-3 rounded-lg bg-[#DC2626] text-white text-xs font-semibold cursor-pointer"
                        >
                          {tx(UI_COPY.planner.delete, lang)}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* 5. Floating + Button (Always accessible on mobile & tablet) */}
      <button
        type="button"
        onClick={openCreateSheet}
        aria-label={tx(UI_COPY.planner.addItem, lang)}
        className="sm:hidden fixed right-4 bottom-20 z-30 w-14 h-14 rounded-2xl bg-[#18A66A] hover:bg-[#148E5B] text-white flex items-center justify-center shadow-[0_8px_22px_rgba(24,166,106,0.38)] active:scale-95 transition-transform cursor-pointer"
      >
        <Plus className="w-6 h-6" strokeWidth={2.5} />
      </button>

      {/* Bottom Sheet: Type, Title, Date, Time, Repeat (none/daily/weekly), Reminder */}
      <BottomSheet
        open={sheetOpen}
        onClose={() => setSheetOpen(false)}
        title={editingId ? tx(UI_COPY.planner.editItem, lang) : tx(UI_COPY.planner.addItem, lang)}
        footer={
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setSheetOpen(false)}
              className="flex-1 min-h-[44px] rounded-xl bg-white border border-[#E6EDF5] text-[#4A5568] text-sm font-semibold cursor-pointer"
            >
              {tx(UI_COPY.planner.cancel, lang)}
            </button>
            <button
              type="submit"
              form="planner-item-form"
              className="flex-1 min-h-[44px] rounded-xl bg-[#18A66A] hover:bg-[#148E5B] text-white text-sm font-semibold cursor-pointer"
            >
              {tx(UI_COPY.planner.save, lang)}
            </button>
          </div>
        }
      >
        <form id="planner-item-form" onSubmit={handleSubmit} className="space-y-4">
          {/* Type selector */}
          <div>
            <label className="block text-xs font-semibold text-[#172B4D] mb-1.5">
              {tx(UI_COPY.planner.sectionLabel, lang)}
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {SECTION_META.map(({ id }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setSection(id)}
                  className={`min-h-[40px] px-2 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                    section === id
                      ? 'bg-[#18A66A] text-white border-[#18A66A]'
                      : 'bg-white text-[#4A5568] border-[#E6EDF5]'
                  }`}
                >
                  {tx(UI_COPY.planner[id], lang)}
                </button>
              ))}
            </div>
          </div>

          {/* Title */}
          <div>
            <label className="block text-xs font-semibold text-[#172B4D] mb-1.5">
              {tx(UI_COPY.planner.titleLabel, lang)}
            </label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={lang === 'bn' ? 'যেমন: সকালের হাঁটা' : 'e.g. Morning walk'}
              className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#F5F8FC] border border-[#E6EDF5] text-sm text-[#172B4D] focus:outline-none focus:border-[#18A66A]"
            />
          </div>

          {/* Date & Time */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#172B4D] mb-1.5">
                {tx(UI_COPY.planner.dateLabel, lang)}
              </label>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full min-h-[44px] px-3 rounded-xl bg-[#F5F8FC] border border-[#E6EDF5] text-sm text-[#172B4D] tabular-nums focus:outline-none focus:border-[#18A66A]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#172B4D] mb-1.5">
                {tx(UI_COPY.planner.timeLabel, lang)}
              </label>
              <input
                type="time"
                value={time}
                onChange={(e) => setTime(e.target.value)}
                className="w-full min-h-[44px] px-3 rounded-xl bg-[#F5F8FC] border border-[#E6EDF5] text-sm text-[#172B4D] tabular-nums focus:outline-none focus:border-[#18A66A]"
              />
            </div>
          </div>

          {/* Repeat (none / daily / weekly) */}
          <div>
            <label className="block text-xs font-semibold text-[#172B4D] mb-1.5">
              {tx(UI_COPY.planner.repeats, lang)}
            </label>
            <div className="grid grid-cols-3 gap-2">
              {(['none', 'daily', 'weekly'] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setRepeatMode(mode)}
                  className={`min-h-[42px] rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                    repeatMode === mode
                      ? 'bg-[#123B70] text-white border-[#123B70]'
                      : 'bg-white text-[#4A5568] border-[#E6EDF5]'
                  }`}
                >
                  {repeatLabel(mode)}
                </button>
              ))}
            </div>
          </div>

          {/* Reminder Toggle */}
          <div className="flex items-center justify-between p-3.5 rounded-xl bg-[#F5F8FC] border border-[#E6EDF5]">
            <span className="inline-flex items-center gap-2 text-sm font-semibold text-[#172B4D]">
              <BellRing className="w-4 h-4 text-[#2468C9]" strokeWidth={2} />
              {lang === 'bn' ? 'রিমাইন্ডার চালু রাখুন' : 'Enable Reminder'}
            </span>
            <button
              type="button"
              role="switch"
              aria-checked={reminder}
              onClick={() => setReminder((r) => !r)}
              className={`w-12 h-7 rounded-full p-0.5 transition-colors cursor-pointer ${
                reminder ? 'bg-[#18A66A]' : 'bg-[#CBD5E1]'
              }`}
            >
              <span
                className={`block w-6 h-6 rounded-full bg-white shadow-sm transition-transform ${
                  reminder ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>

          {/* Category & Priority */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#172B4D] mb-1.5">
                {tx(UI_COPY.planner.categoryLabel, lang)}
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full min-h-[44px] px-3 rounded-xl bg-[#F5F8FC] border border-[#E6EDF5] text-sm text-[#172B4D]"
              >
                {(['health', 'work', 'personal', 'learning', 'finance'] as const).map((c) => (
                  <option key={c} value={c}>
                    {getCategoryLabel(c, lang)}
                  </option>
                ))}
                {state.customCategories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#172B4D] mb-1.5">
                {tx(UI_COPY.planner.priorityLabel, lang)}
              </label>
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value as PlannerItem['priority'])}
                className="w-full min-h-[44px] px-3 rounded-xl bg-[#F5F8FC] border border-[#E6EDF5] text-sm text-[#172B4D]"
              >
                {(['low', 'medium', 'high'] as const).map((p) => (
                  <option key={p} value={p}>
                    {getCategoryLabel(p, lang)}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Optional Note */}
          <div>
            <label className="block text-xs font-semibold text-[#172B4D] mb-1.5">
              {tx(UI_COPY.planner.noteLabel, lang)}
            </label>
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#F5F8FC] border border-[#E6EDF5] text-sm text-[#172B4D]"
            />
          </div>
        </form>
      </BottomSheet>

      {/* Export Calendar (.ics) Bottom Sheet */}
      <BottomSheet
        open={exportSheetOpen}
        onClose={() => setExportSheetOpen(false)}
        title={lang === 'bn' ? 'ক্যালেন্ডার এক্সপোর্ট (.ics)' : 'Export Calendar (.ics)'}
        footer={
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setExportSheetOpen(false)}
              className="flex-1 min-h-[44px] rounded-xl bg-white border border-[#E6EDF5] text-[#4A5568] text-sm font-semibold cursor-pointer"
            >
              {tx(UI_COPY.planner.cancel, lang)}
            </button>
            <button
              type="button"
              disabled={exportCandidates.length === 0}
              onClick={handleExportIcs}
              className="flex-1 min-h-[44px] rounded-xl bg-[#18A66A] hover:bg-[#148E5B] disabled:opacity-45 disabled:cursor-not-allowed text-white text-sm font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Download className="w-4 h-4" strokeWidth={2.2} />
              <span>{lang === 'bn' ? '.ics ডাউনলোড করুন' : 'Download .ics'}</span>
            </button>
          </div>
        }
      >
        <div className="space-y-3">
          <p className="text-xs sm:text-sm text-[#718096]">
            {lang === 'bn'
              ? 'Google Calendar, Apple Calendar বা Outlook-এ ইমপোর্ট করার জন্য স্ট্যান্ডার্ড .ics ফাইল ডাউনলোড করুন।'
              : 'Download a standard .ics calendar file compatible with Google Calendar, Apple Calendar, and Outlook.'}
          </p>

          {(
            [
              {
                id: 'routines' as IcsExportScope,
                title: lang === 'bn' ? 'শুধু নিয়মিত রুটিন' : 'Scheduled routines only',
                desc:
                  lang === 'bn'
                    ? 'প্রতিদিন ও সাপ্তাহিক পুনরাবৃত্ত রুটিনগুলো (RRULE সহ)'
                    : 'Daily and weekly repeating routines (with RRULE)',
                count: routineItems.length,
              },
              {
                id: 'all' as IcsExportScope,
                title: lang === 'bn' ? 'সব শিডিউল করা আইটেম' : 'All scheduled items',
                desc:
                  lang === 'bn'
                    ? 'শিডিউল, টাস্ক, রুটিন ও রিমাইন্ডারসহ সম্পূর্ণ প্ল্যানার'
                    : 'Complete planner including schedule, tasks, routines & reminders',
                count: state.plannerItems.length,
              },
              {
                id: 'selectedDate' as IcsExportScope,
                title: lang === 'bn' ? 'শুধু নির্বাচিত দিনের প্ল্যান' : 'Selected day only',
                desc: formatDisplayDate(selectedDate, lang),
                count: dateItems.length,
              },
            ]
          ).map((option) => {
            const active = exportScope === option.id;
            return (
              <button
                key={option.id}
                type="button"
                onClick={() => setExportScope(option.id)}
                className={`w-full text-left p-3.5 rounded-2xl border transition-colors flex items-center justify-between gap-3 cursor-pointer ${
                  active
                    ? 'bg-[#E9F8F1] border-[#18A66A]'
                    : 'bg-[#F8FAFC] border-[#E6EDF5] hover:border-[#18A66A]/40'
                }`}
              >
                <div className="min-w-0">
                  <div className="text-sm font-bold text-[#172B4D]">{option.title}</div>
                  <div className="text-xs text-[#718096] mt-0.5">{option.desc}</div>
                </div>
                <span
                  className={`min-w-[32px] h-7 px-2 rounded-full text-xs font-bold tabular-nums flex items-center justify-center shrink-0 ${
                    active ? 'bg-[#18A66A] text-white' : 'bg-white border border-[#E6EDF5] text-[#4A5568]'
                  }`}
                >
                  {option.count}
                </span>
              </button>
            );
          })}

          {exportCandidates.length === 0 && (
            <div className="rounded-xl bg-[#FFFBEB] border border-[#FDE68A] px-3.5 py-2.5 text-xs text-[#92400E]">
              {lang === 'bn'
                ? 'এই অংশে এক্সপোর্ট করার মতো কোনো আইটেম নেই। আগে প্ল্যানারে একটি রুটিন বা টাস্ক যোগ করুন।'
                : 'No items to export in this selection yet. Add a routine or task to your planner first.'}
            </div>
          )}
        </div>
      </BottomSheet>
    </div>
  );
}
