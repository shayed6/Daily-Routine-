import React, { useState } from 'react';
import { MyDayBrandMark, MyDayLauncherIcon } from '../brand/MyDayLogo';
import {
  Bell,
  CheckCheck,
  ChevronRight,
  Languages,
  Plus,
  RotateCcw,
  ShieldCheck,
  Tag,
  Trash2,
} from 'lucide-react';
import { SLOT_LABELS, UI_COPY, tx } from '../../data/translations';
import { AppSettings, AppState, CATEGORY_COLOR_SWATCHES, Language, formatUnits } from '../../types/app';

interface NotificationsScreenProps {
  state: AppState;
  onMarkRead: (id: string) => void;
  onMarkAllRead: () => void;
  onClearAll: () => void;
}

export function NotificationsScreen({
  state,
  onMarkRead,
  onMarkAllRead,
  onClearAll,
}: NotificationsScreenProps) {
  const lang = state.settings.language;
  const [filter, setFilter] = useState<'all' | 'unread'>('all');
  const items = state.notifications.filter((n) => filter === 'all' || !n.read);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex p-1 bg-white border border-[#E6EDF5] rounded-xl">
          <button
            type="button"
            onClick={() => setFilter('all')}
            className={`min-h-[36px] px-3.5 rounded-lg text-xs font-semibold cursor-pointer ${
              filter === 'all' ? 'bg-[#123B70] text-white' : 'text-[#718096]'
            }`}
          >
            {tx(UI_COPY.notifications.all, lang)}
          </button>
          <button
            type="button"
            onClick={() => setFilter('unread')}
            className={`min-h-[36px] px-3.5 rounded-lg text-xs font-semibold cursor-pointer ${
              filter === 'unread' ? 'bg-[#123B70] text-white' : 'text-[#718096]'
            }`}
          >
            {tx(UI_COPY.notifications.unread, lang)}
          </button>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onMarkAllRead}
            className="min-h-[40px] px-3 rounded-xl bg-white border border-[#E6EDF5] text-xs font-semibold text-[#123B70] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <CheckCheck className="w-4 h-4" strokeWidth={2} />
            <span>{tx(UI_COPY.notifications.markAllRead, lang)}</span>
          </button>
          <button
            type="button"
            onClick={onClearAll}
            className="min-h-[40px] px-3 rounded-xl bg-white border border-[#E6EDF5] text-xs font-semibold text-[#DC2626] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Trash2 className="w-4 h-4" strokeWidth={1.9} />
            <span>{tx(UI_COPY.notifications.clearAll, lang)}</span>
          </button>
        </div>
      </div>

      <section className="surface-card rounded-2xl overflow-hidden">
        {items.length === 0 ? (
          <div className="py-14 px-6 text-center">
            <Bell className="w-8 h-8 text-[#94A3B8] mx-auto mb-2.5" strokeWidth={1.6} />
            <p className="text-sm font-medium text-[#718096]">
              {tx(UI_COPY.notifications.empty, lang)}
            </p>
          </div>
        ) : (
          <div className="divide-y divide-[#EEF2F7]">
            {items.map((n) => (
              <button
                key={n.id}
                type="button"
                onClick={() => onMarkRead(n.id)}
                className={`w-full text-left p-4 sm:p-5 flex items-start justify-between gap-3 transition-colors cursor-pointer ${
                  n.read ? 'bg-white' : 'bg-[#F0F6FE]'
                }`}
              >
                <div className="min-w-0">
                  <div className="text-sm font-bold text-[#172B4D]">{n.title[lang]}</div>
                  <p className="text-sm text-[#4A5568] mt-0.5 leading-relaxed">{n.body[lang]}</p>
                </div>
                <span className="text-xs text-[#718096] whitespace-nowrap shrink-0">
                  {n.time[lang]}
                </span>
              </button>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

interface SettingsScreenProps {
  state: AppState;
  onSetLanguage: (lang: Language) => void;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onUpdateDailyXpGoal: (goal: number) => void;
  onAddCustomCategory: (name: string, color: string) => void;
  onDeleteCustomCategory: (id: string) => void;
  onResetAllData: () => void;
  onOpenPrivacy: () => void;
  onPreviewSplash?: () => void;
}

export function SettingsScreen({
  state,
  onSetLanguage,
  onUpdateSettings,
  onUpdateDailyXpGoal,
  onAddCustomCategory,
  onDeleteCustomCategory,
  onResetAllData,
  onOpenPrivacy,
  onPreviewSplash,
}: SettingsScreenProps) {
  const lang = state.settings.language;
  const [confirmReset, setConfirmReset] = useState(false);
  const [newCatName, setNewCatName] = useState('');
  const [newCatColor, setNewCatColor] = useState<string>(CATEGORY_COLOR_SWATCHES[0]);

  const handleAddCategory = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCatName.trim()) return;
    onAddCustomCategory(newCatName, newCatColor);
    setNewCatName('');
  };

  const toggleRow = (label: string, checked: boolean, onChange: (v: boolean) => void) => (
    <div className="px-5 py-3.5 flex items-center justify-between gap-4">
      <span className="text-sm font-medium text-[#172B4D]">{label}</span>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={`w-12 h-7 rounded-full p-0.5 transition-colors cursor-pointer shrink-0 ${
          checked ? 'bg-[#18A66A]' : 'bg-[#CBD5E1]'
        }`}
      >
        <span
          className={`block w-6 h-6 rounded-full bg-white shadow-sm transition-transform ${
            checked ? 'translate-x-5' : 'translate-x-0'
          }`}
        />
      </button>
    </div>
  );

  return (
    <div className="space-y-5 max-w-3xl">
      {/* My Day Official Brand Card */}
      <section className="surface-card rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5 min-w-0">
          <MyDayLauncherIcon size={54} />
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <MyDayBrandMark size={20} />
              <h3 className="text-base font-extrabold tracking-tight">
                <span className="text-[#123B70]">My</span>{' '}
                <span className="text-[#18A66A]">Day</span>
              </h3>
            </div>
            <p className="text-xs font-semibold text-[#2468C9] mt-0.5">
              Plan • Track • Grow
            </p>
            <p className="text-[11px] text-[#718096] italic mt-0.5 truncate">
              A Better You, A Happier Life.
            </p>
          </div>
        </div>
        {onPreviewSplash && (
          <button
            type="button"
            onClick={onPreviewSplash}
            className="min-h-[40px] px-4 rounded-xl bg-[#EAF1FA] hover:bg-[#DCE8F7] text-[#123B70] text-xs font-bold transition-colors cursor-pointer shrink-0"
          >
            {lang === 'bn' ? 'স্প্ল্যাশ স্ক্রিন দেখুন' : 'Preview Splash Screen'}
          </button>
        )}
      </section>

      {/* Language */}
      <section className="surface-card rounded-2xl p-5">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Languages className="w-5 h-5 text-[#123B70]" strokeWidth={1.9} />
            <span className="text-sm font-bold text-[#172B4D]">
              {tx(UI_COPY.settings.language, lang)}
            </span>
          </div>
          <div className="inline-flex p-1 bg-[#F5F8FC] rounded-xl">
            <button
              type="button"
              onClick={() => onSetLanguage('bn')}
              className={`min-h-[38px] px-4 rounded-lg text-xs font-semibold cursor-pointer ${
                lang === 'bn' ? 'bg-[#123B70] text-white' : 'text-[#4A5568]'
              }`}
            >
              বাংলা
            </button>
            <button
              type="button"
              onClick={() => onSetLanguage('en')}
              className={`min-h-[38px] px-4 rounded-lg text-xs font-semibold cursor-pointer ${
                lang === 'en' ? 'bg-[#123B70] text-white' : 'text-[#4A5568]'
              }`}
            >
              English
            </button>
          </div>
        </div>
      </section>

      {/* Reminders */}
      <section className="surface-card rounded-2xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#EEF2F7]">
          <h3 className="text-sm font-bold text-[#172B4D]">
            {tx(UI_COPY.settings.reminders, lang)}
          </h3>
        </div>
        <div className="divide-y divide-[#EEF2F7]">
          {toggleRow(
            tx({ bn: SLOT_LABELS.morning.bn, en: SLOT_LABELS.morning.en }, lang),
            state.settings.morningReminder,
            (v) => onUpdateSettings({ morningReminder: v })
          )}
          {toggleRow(
            tx({ bn: SLOT_LABELS.noon.bn, en: SLOT_LABELS.noon.en }, lang),
            state.settings.noonReminder,
            (v) => onUpdateSettings({ noonReminder: v })
          )}
          {toggleRow(
            tx({ bn: SLOT_LABELS.afternoon.bn, en: SLOT_LABELS.afternoon.en }, lang),
            state.settings.afternoonReminder,
            (v) => onUpdateSettings({ afternoonReminder: v })
          )}
          {toggleRow(
            tx({ bn: SLOT_LABELS.night.bn, en: SLOT_LABELS.night.en }, lang),
            state.settings.nightReminder,
            (v) => onUpdateSettings({ nightReminder: v })
          )}
        </div>
      </section>

      {/* Goals & Budget */}
      <section className="surface-card rounded-2xl p-5 space-y-4">
        <div>
          <div className="flex items-center justify-between text-sm mb-2">
            <span className="font-semibold text-[#172B4D]">
              {tx(UI_COPY.settings.dailyGoal, lang)}
            </span>
            <span className="font-bold text-[#2468C9] tabular-nums">
              {formatUnits(state.profile.dailyXpGoal)} XP
            </span>
          </div>
          <input
            type="range"
            min={100}
            max={550}
            step={25}
            value={Math.max(100, Math.min(550, state.profile.dailyXpGoal))}
            onChange={(e) => onUpdateDailyXpGoal(Number(e.target.value))}
            className="w-full accent-[#2468C9]"
          />
        </div>

        <div>
          <label className="block text-sm font-semibold text-[#172B4D] mb-1.5">
            {tx(UI_COPY.settings.monthlyBudget, lang)}
          </label>
          <input
            type="number"
            min={0}
            step={500}
            value={state.settings.monthlyBudget}
            onChange={(e) =>
              onUpdateSettings({ monthlyBudget: Math.max(0, Number(e.target.value) || 0) })
            }
            className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#F5F8FC] border border-[#E6EDF5] text-sm tabular-nums"
          />
        </div>
      </section>

      {/* Custom Categories & Color Tags */}
      <section className="surface-card rounded-2xl p-5 space-y-4">
        <div>
          <h3 className="text-sm font-bold text-[#172B4D] flex items-center gap-2">
            <Tag className="w-4 h-4 text-[#123B70]" strokeWidth={2} />
            <span>
              {lang === 'bn' ? 'কাস্টম ক্যাটাগরি ও কালার ট্যাগ' : 'Custom Categories & Color Tags'}
            </span>
          </h3>
          <p className="text-xs text-[#718096] mt-0.5">
            {lang === 'bn'
              ? 'প্ল্যানারের টাস্ক ও অভ্যাসের জন্য নিজের ক্যাটাগরি এবং রঙ যোগ করুন।'
              : 'Create custom categories and color tags for planner tasks and habits.'}
          </p>
        </div>

        <form onSubmit={handleAddCategory} className="space-y-3">
          <div className="flex gap-2">
            <input
              type="text"
              maxLength={24}
              value={newCatName}
              onChange={(e) => setNewCatName(e.target.value)}
              placeholder={lang === 'bn' ? 'যেমন: পরিবার, গবেষণা' : 'e.g. Family, Reading'}
              className="flex-1 min-h-[44px] px-3.5 rounded-xl bg-[#F5F8FC] border border-[#E6EDF5] text-sm text-[#172B4D] focus:outline-none focus:border-[#2468C9]"
            />
            <button
              type="submit"
              disabled={!newCatName.trim()}
              className="min-h-[44px] px-4 rounded-xl bg-[#18A66A] hover:bg-[#148E5B] disabled:opacity-50 text-white text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" strokeWidth={2.2} />
              <span>{lang === 'bn' ? 'যোগ করুন' : 'Add'}</span>
            </button>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {CATEGORY_COLOR_SWATCHES.map((swatch) => {
              const selected = newCatColor === swatch;
              return (
                <button
                  key={swatch}
                  type="button"
                  onClick={() => setNewCatColor(swatch)}
                  aria-label={`Color ${swatch}`}
                  style={{ backgroundColor: swatch }}
                  className={`w-8 h-8 rounded-full transition-transform cursor-pointer ${
                    selected ? 'ring-2 ring-offset-2 ring-[#123B70] scale-105' : 'hover:scale-105'
                  }`}
                />
              );
            })}
          </div>
        </form>

        <div className="pt-2 border-t border-[#EEF2F7]">
          {state.customCategories.length === 0 ? (
            <p className="text-xs text-[#718096] py-2">
              {lang === 'bn'
                ? 'এখনো কোনো কাস্টম ক্যাটাগরি যোগ করা হয়নি।'
                : 'No custom categories added yet.'}
            </p>
          ) : (
            <div className="divide-y divide-[#EEF2F7]">
              {state.customCategories.map((cat) => (
                <div key={cat.id} className="py-2.5 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className="w-3.5 h-3.5 rounded-full shrink-0"
                      style={{ backgroundColor: cat.color }}
                    />
                    <span className="text-sm font-semibold text-[#172B4D] truncate">
                      {cat.name}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => onDeleteCustomCategory(cat.id)}
                    aria-label={tx(UI_COPY.planner.delete, lang)}
                    className="min-h-[40px] min-w-[40px] -mr-2 flex items-center justify-center rounded-xl text-[#94A3B8] hover:text-[#DC2626] cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" strokeWidth={1.9} />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Settings > Data: Auto-save notice + Reset all data with confirm dialog */}
      <section className="surface-card rounded-2xl p-5 space-y-3">
        <div>
          <h3 className="text-sm font-bold text-[#172B4D]">
            {lang === 'bn' ? 'ডেটা' : 'Data'}
          </h3>
          <p className="text-xs text-[#718096] mt-0.5 leading-relaxed">
            {lang === 'bn'
              ? 'প্রতিটি পরিবর্তন এই ডিভাইসে তাৎক্ষণিকভাবে সংরক্ষিত হয় — কোনো সেভ বা সিঙ্ক বোতামের প্রয়োজন নেই।'
              : 'Every change is saved automatically on this device right away — no save or sync button needed.'}
          </p>
        </div>

        <button
          type="button"
          onClick={() => setConfirmReset(true)}
          className="min-h-[44px] px-4 rounded-xl bg-[#FEE2E2]/70 hover:bg-[#FEE2E2] text-[#B91C1C] text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
        >
          <RotateCcw className="w-4 h-4" strokeWidth={2} />
          <span>{tx(UI_COPY.settings.resetData, lang)}</span>
        </button>

        {confirmReset && (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="reset-data-title"
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0D2545]/45 backdrop-blur-[2px]"
          >
            <div className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-xl border border-[#E6EDF5] space-y-4">
              <div>
                <h4 id="reset-data-title" className="text-base font-bold text-[#172B4D]">
                  {tx(UI_COPY.settings.resetData, lang)}
                </h4>
                <p className="mt-1.5 text-sm text-[#4A5568] leading-relaxed">
                  {tx(UI_COPY.settings.resetConfirm, lang)}
                </p>
              </div>
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmReset(false)}
                  className="min-h-[44px] px-4 rounded-xl bg-[#F5F8FC] hover:bg-[#EAF1FA] text-sm font-semibold text-[#4A5568] cursor-pointer"
                >
                  {tx(UI_COPY.planner.cancel, lang)}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onResetAllData();
                    setConfirmReset(false);
                  }}
                  className="min-h-[44px] px-4 rounded-xl bg-[#DC2626] hover:bg-[#B91C1C] text-white text-sm font-semibold cursor-pointer"
                >
                  {tx(UI_COPY.settings.resetData, lang)}
                </button>
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Privacy & Legal */}
      <section className="surface-card rounded-2xl overflow-hidden">
        <a
          href="/privacy"
          onClick={(e) => {
            e.preventDefault();
            onOpenPrivacy();
          }}
          className="w-full min-h-[60px] px-5 py-3.5 flex items-center justify-between gap-3 hover:bg-[#FAFCFF] transition-colors"
        >
          <div className="flex items-center gap-3 min-w-0">
            <span className="w-9 h-9 rounded-xl bg-[#E9F8F1] text-[#18A66A] flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5" strokeWidth={2} />
            </span>
            <div className="min-w-0">
              <div className="text-sm font-bold text-[#172B4D]">
                {tx(UI_COPY.modules.privacy, lang)}
              </div>
              <div className="text-xs text-[#718096] truncate">
                {lang === 'bn'
                  ? 'ডেটা স্টোরেজ, লোকেশন ও থার্ড-পার্টি নীতি (/privacy)'
                  : 'Local data, location & third-party policy (/privacy)'}
              </div>
            </div>
          </div>
          <ChevronRight className="w-4 h-4 text-[#94A3B8] shrink-0" strokeWidth={2} />
        </a>
      </section>
    </div>
  );
}
