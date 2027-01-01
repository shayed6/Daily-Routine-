import React, { useMemo, useState } from 'react';
import { ArrowDownLeft, ArrowUpRight, Plus, Trash2 } from 'lucide-react';
import { UI_COPY, getCategoryLabel, getTodayISO, tx } from '../../data/translations';
import { AppState, ExpenseEntry } from '../../types/app';
import { BottomSheet } from '../ui/BottomSheet';

interface ExpenseScreenProps {
  state: AppState;
  onAddExpense: (entry: Omit<ExpenseEntry, 'id'>) => void;
  onDeleteExpense: (id: string) => void;
}

export function ExpenseScreen({ state, onAddExpense, onDeleteExpense }: ExpenseScreenProps) {
  const lang = state.settings.language;
  const [filter, setFilter] = useState<'all' | 'expense' | 'income'>('all');
  const [sheetOpen, setSheetOpen] = useState(false);

  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState('');
  const [type, setType] = useState<'expense' | 'income'>('expense');
  const [category, setCategory] = useState<ExpenseEntry['category']>('food');
  const [date, setDate] = useState(getTodayISO());

  const totalIncome = useMemo(
    () => state.expenses.filter((e) => e.type === 'income').reduce((a, b) => a + b.amount, 0),
    [state.expenses]
  );
  const totalExpense = useMemo(
    () => state.expenses.filter((e) => e.type === 'expense').reduce((a, b) => a + b.amount, 0),
    [state.expenses]
  );
  const remaining = state.settings.monthlyBudget - totalExpense;
  const budgetPct =
    state.settings.monthlyBudget > 0
      ? Math.min(100, Math.round((totalExpense / state.settings.monthlyBudget) * 100))
      : 0;

  const categoryBreakdown = useMemo(() => {
    const map: Record<string, number> = {};
    state.expenses
      .filter((e) => e.type === 'expense')
      .forEach((e) => {
        map[e.category] = (map[e.category] ?? 0) + e.amount;
      });
    return Object.entries(map)
      .map(([cat, value]) => ({ cat, value, pct: Math.round((value / Math.max(1, totalExpense)) * 100) }))
      .sort((a, b) => b.value - a.value);
  }, [state.expenses, totalExpense]);

  const visibleEntries = state.expenses.filter((e) => filter === 'all' || e.type === filter);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const numeric = Number(amount);
    if (!title.trim() || !numeric || numeric <= 0) return;
    onAddExpense({
      title: title.trim(),
      amount: numeric,
      type,
      category,
      date,
    });
    setTitle('');
    setAmount('');
    setSheetOpen(false);
  };

  return (
    <div className="space-y-5">
      {/* Budget Hero Card */}
      <section className="hero-navy-surface rounded-2xl p-5 sm:p-6 text-white">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-xs text-white/80">{tx(UI_COPY.expenses.monthlySpend, lang)}</p>
            <h2 className="mt-1 text-3xl font-bold tabular-nums">
              ৳{totalExpense.toLocaleString()}
            </h2>
            <p className="mt-1 text-xs text-white/80 tabular-nums">
              {tx(UI_COPY.expenses.budget, lang)}: ৳{state.settings.monthlyBudget.toLocaleString()} ·{' '}
              {tx(UI_COPY.expenses.balance, lang)}: ৳{remaining.toLocaleString()}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setSheetOpen(true)}
            className="min-h-[44px] px-4 rounded-xl bg-white text-[#123B70] text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer shrink-0"
          >
            <Plus className="w-4 h-4" strokeWidth={2.3} />
            <span>{tx(UI_COPY.expenses.addEntry, lang)}</span>
          </button>
        </div>

        <div className="mt-4 h-2 rounded-full bg-white/20 overflow-hidden">
          <div
            className={`h-full rounded-full transition-[width] duration-300 ${
              budgetPct > 85 ? 'bg-[#FBBF24]' : 'bg-[#3DD598]'
            }`}
            style={{ width: `${budgetPct}%` }}
          />
        </div>

        <div className="mt-4 pt-4 border-t border-white/15 grid grid-cols-2 gap-4">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-white/12 flex items-center justify-center">
              <ArrowDownLeft className="w-4 h-4 text-[#6EE7B7]" strokeWidth={2.2} />
            </div>
            <div>
              <div className="text-[11px] text-white/75">{tx(UI_COPY.expenses.income, lang)}</div>
              <div className="text-sm font-bold tabular-nums">৳{totalIncome.toLocaleString()}</div>
            </div>
          </div>
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-white/12 flex items-center justify-center">
              <ArrowUpRight className="w-4 h-4 text-[#FCA5A5]" strokeWidth={2.2} />
            </div>
            <div>
              <div className="text-[11px] text-white/75">{tx(UI_COPY.expenses.expense, lang)}</div>
              <div className="text-sm font-bold tabular-nums">৳{totalExpense.toLocaleString()}</div>
            </div>
          </div>
        </div>
      </section>

      {/* Breakdown & Transaction List */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        <section className="lg:col-span-5 surface-card rounded-2xl p-5">
          <h3 className="text-base font-bold text-[#172B4D] mb-3.5">
            {lang === 'bn' ? 'ক্যাটাগরি অনুযায়ী ব্যয়' : 'Spending by Category'}
          </h3>
          {categoryBreakdown.length === 0 ? (
            <p className="text-sm text-[#718096] py-6 text-center">
              {lang === 'bn'
                ? 'খরচ যোগ করলে ক্যাটাগরি অনুযায়ী হিসাব এখানে দেখাবে।'
                : 'Add an expense to see your spending breakdown.'}
            </p>
          ) : (
            <div className="space-y-3.5">
              {categoryBreakdown.map((item) => (
                <div key={item.cat}>
                  <div className="flex items-center justify-between text-xs mb-1">
                    <span className="font-semibold text-[#172B4D]">{getCategoryLabel(item.cat, lang)}</span>
                    <span className="text-[#718096] tabular-nums">
                      ৳{item.value.toLocaleString()} · {item.pct}%
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-[#EEF2F7] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[#2468C9]"
                      style={{ width: `${item.pct}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="lg:col-span-7 surface-card rounded-2xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[#EEF2F7] flex items-center justify-between gap-2">
            <h3 className="text-base font-bold text-[#172B4D]">
              {tx(UI_COPY.expenses.recent, lang)}
            </h3>
            <div className="inline-flex p-1 bg-[#F5F8FC] rounded-xl">
              {(['all', 'expense', 'income'] as const).map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setFilter(f)}
                  className={`min-h-[34px] px-2.5 rounded-lg text-xs font-semibold cursor-pointer ${
                    filter === f ? 'bg-white text-[#123B70] shadow-xs' : 'text-[#718096]'
                  }`}
                >
                  {f === 'all'
                    ? tx(UI_COPY.events.categories.all, lang)
                    : tx(UI_COPY.expenses[f], lang)}
                </button>
              ))}
            </div>
          </div>

          {visibleEntries.length === 0 ? (
            <div className="py-10 px-6 text-center text-sm text-[#718096]">
              {lang === 'bn'
                ? 'এখনো কোনো লেনদেন যোগ করা হয়নি।'
                : 'No transactions recorded yet.'}
            </div>
          ) : (
            <div className="divide-y divide-[#EEF2F7]">
              {visibleEntries.map((entry) => (
                <div key={entry.id} className="px-5 py-3.5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-[#172B4D] truncate">
                      {entry.title}
                    </div>
                    <div className="text-xs text-[#718096] tabular-nums mt-0.5">
                      {getCategoryLabel(entry.category, lang)} · {entry.date}
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <span
                      className={`text-sm font-bold tabular-nums ${
                        entry.type === 'income' ? 'text-[#18A66A]' : 'text-[#172B4D]'
                      }`}
                    >
                      {entry.type === 'income' ? '+' : '-'}৳{entry.amount.toLocaleString()}
                    </span>
                    <button
                      type="button"
                      onClick={() => onDeleteExpense(entry.id)}
                      aria-label={tx(UI_COPY.planner.delete, lang)}
                      className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-xl text-[#94A3B8] hover:text-[#DC2626] cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" strokeWidth={1.9} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      <BottomSheet
        open={sheetOpen}
        onClose={() => setSheetOpen(false)}
        title={tx(UI_COPY.expenses.addEntry, lang)}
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
              form="expense-form"
              className="flex-1 min-h-[44px] rounded-xl bg-[#123B70] text-white text-sm font-semibold cursor-pointer"
            >
              {tx(UI_COPY.planner.save, lang)}
            </button>
          </div>
        }
      >
        <form id="expense-form" onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-2 gap-2">
            {(['expense', 'income'] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setType(t)}
                className={`min-h-[44px] rounded-xl text-sm font-semibold border cursor-pointer ${
                  type === t
                    ? 'bg-[#123B70] text-white border-[#123B70]'
                    : 'bg-white text-[#4A5568] border-[#E6EDF5]'
                }`}
              >
                {tx(UI_COPY.expenses[t], lang)}
              </button>
            ))}
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#172B4D] mb-1.5">
              {tx(UI_COPY.planner.titleLabel, lang)}
            </label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#F5F8FC] border border-[#E6EDF5] text-sm focus:outline-none focus:border-[#2468C9]"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#172B4D] mb-1.5">
                {lang === 'bn' ? 'পরিমাণ (৳)' : 'Amount (৳)'}
              </label>
              <input
                type="number"
                required
                min="1"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#F5F8FC] border border-[#E6EDF5] text-sm tabular-nums focus:outline-none focus:border-[#2468C9]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#172B4D] mb-1.5">
                {tx(UI_COPY.planner.categoryLabel, lang)}
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as ExpenseEntry['category'])}
                className="w-full min-h-[44px] px-3 rounded-xl bg-[#F5F8FC] border border-[#E6EDF5] text-sm focus:outline-none focus:border-[#2468C9]"
              >
                {(['food', 'transport', 'bills', 'health', 'shopping', 'salary', 'other'] as const).map(
                  (c) => (
                    <option key={c} value={c}>
                      {getCategoryLabel(c, lang)}
                    </option>
                  )
                )}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#172B4D] mb-1.5">
              {tx(UI_COPY.planner.dateLabel, lang)}
            </label>
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#F5F8FC] border border-[#E6EDF5] text-sm tabular-nums focus:outline-none focus:border-[#2468C9]"
            />
          </div>
        </form>
      </BottomSheet>
    </div>
  );
}
