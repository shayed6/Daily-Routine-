import React from 'react';
import {
  Activity,
  Bell,
  CalendarDays,
  ChevronLeft,
  Droplets,
  Home,
  Languages,
  Settings,
  ShieldCheck,
  TrendingUp,
  Trophy,
  User,
  Wallet,
} from 'lucide-react';
import { UI_COPY, tx } from '../../data/translations';
import { Language, MainTab, SubView } from '../../types/app';
import { MyDayBrandMark } from '../brand/MyDayLogo';

interface AppShellProps {
  activeTab: MainTab;
  subView: SubView;
  lang: Language;
  unreadCount: number;
  userName: string;
  userLevel: number;
  isAdmin?: boolean;
  pageTitle?: string;
  onSelectTab: (tab: MainTab) => void;
  onSelectSubView: (view: SubView) => void;
  onBackFromSubView: () => void;
  onToggleLanguage: () => void;
  toastMessage: string | null;
  children: React.ReactNode;
}

const NAV_TABS: { id: MainTab; icon: React.ComponentType<{ className?: string; strokeWidth?: number }> }[] = [
  { id: 'home', icon: Home },
  { id: 'planner', icon: CalendarDays },
  { id: 'events', icon: Trophy },
  { id: 'profile', icon: User },
];

const MODULE_LINKS: { id: Exclude<SubView, null | 'privacy' | 'admin'>; icon: React.ComponentType<{ className?: string; strokeWidth?: number }> }[] = [
  { id: 'leaderboard', icon: Trophy },
  { id: 'water', icon: Droplets },
  { id: 'expenses', icon: Wallet },
  { id: 'exercise', icon: Activity },
  { id: 'growth', icon: TrendingUp },
];

export function AppShell({
  activeTab,
  subView,
  lang,
  unreadCount,
  userName,
  userLevel,
  isAdmin,
  pageTitle,
  onSelectTab,
  onSelectSubView,
  onBackFromSubView,
  onToggleLanguage,
  toastMessage,
  children,
}: AppShellProps) {
  const activeHeaderTitle = subView
    ? tx(UI_COPY.modules[subView], lang)
    : pageTitle ?? tx(UI_COPY.appName, lang);

  return (
    <div className="min-h-screen bg-[#F5F8FC] text-[#172B4D] flex">
      {/* Desktop Navigation Rail */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 lg:left-0 bg-white border-r border-[#E6EDF5] z-30">
        {/* Brand */}
        <div className="px-5 h-16 flex items-center gap-2.5 border-b border-[#E6EDF5]">
          <MyDayBrandMark size={36} className="shrink-0" />
          <div className="min-w-0 leading-tight">
            <div className="text-[17px] font-extrabold tracking-tight whitespace-nowrap">
              <span className="text-[#123B70]">My</span>{' '}
              <span className="text-[#18A66A]">Day</span>
            </div>
            <div className="text-[10px] font-semibold tracking-wide text-[#718096] whitespace-nowrap">
              Plan • Track • Grow
            </div>
          </div>
        </div>

        {/* Primary 4 Tabs */}
        <nav className="px-3 py-5 flex-1 overflow-y-auto" aria-label="Main navigation">
          <div className="space-y-1">
            {NAV_TABS.map(({ id, icon: Icon }) => {
              const isActive = !subView && activeTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => {
                    onBackFromSubView();
                    onSelectTab(id);
                  }}
                  className={`w-full min-h-[44px] px-3.5 rounded-xl flex items-center gap-3 text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    isActive
                      ? 'bg-[#123B70] text-white shadow-sm'
                      : 'text-[#4A5568] hover:bg-[#F5F8FC] hover:text-[#123B70]'
                  }`}
                >
                  <Icon className="w-[18px] h-[18px] shrink-0" strokeWidth={isActive ? 2.1 : 1.75} />
                  <span>{tx(UI_COPY.tabs[id], lang)}</span>
                </button>
              );
            })}
          </div>

          <div className="mt-7 mb-2 px-3.5 text-[12px] font-medium text-[#718096]">
            {tx(UI_COPY.home.quickModules, lang)}
          </div>
          <div className="space-y-1">
            {MODULE_LINKS.map(({ id, icon: Icon }) => {
              const isActive = subView === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => onSelectSubView(id)}
                  className={`w-full min-h-[44px] px-3.5 rounded-xl flex items-center gap-3 text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    isActive
                      ? 'bg-[#EAF1FA] text-[#123B70]'
                      : 'text-[#4A5568] hover:bg-[#F5F8FC] hover:text-[#123B70]'
                  }`}
                >
                  <Icon className="w-[18px] h-[18px] shrink-0" strokeWidth={1.75} />
                  <span>{tx(UI_COPY.modules[id], lang)}</span>
                </button>
              );
            })}
          </div>

          <div className="mt-7 pt-4 border-t border-[#E6EDF5] space-y-1">
            <button
              type="button"
              onClick={() => onSelectSubView('notifications')}
              className={`w-full min-h-[44px] px-3.5 rounded-xl flex items-center justify-between text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                subView === 'notifications'
                  ? 'bg-[#EAF1FA] text-[#123B70]'
                  : 'text-[#4A5568] hover:bg-[#F5F8FC] hover:text-[#123B70]'
              }`}
            >
              <span className="flex items-center gap-3">
                <Bell className="w-[18px] h-[18px] shrink-0" strokeWidth={1.75} />
                <span>{tx(UI_COPY.modules.notifications, lang)}</span>
              </span>
              {unreadCount > 0 && (
                <span className="text-xs font-semibold tabular-nums text-[#2468C9]">
                  {unreadCount}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => onSelectSubView('settings')}
              className={`w-full min-h-[44px] px-3.5 rounded-xl flex items-center gap-3 text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                subView === 'settings'
                  ? 'bg-[#EAF1FA] text-[#123B70]'
                  : 'text-[#4A5568] hover:bg-[#F5F8FC] hover:text-[#123B70]'
              }`}
            >
              <Settings className="w-[18px] h-[18px] shrink-0" strokeWidth={1.75} />
              <span>{tx(UI_COPY.modules.settings, lang)}</span>
            </button>
            {isAdmin && (
              <button
                type="button"
                onClick={() => onSelectSubView('admin')}
                className={`w-full min-h-[44px] px-3.5 rounded-xl flex items-center gap-3 text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  subView === 'admin'
                    ? 'bg-[#123B70] text-white shadow-sm'
                    : 'text-[#0F764B] bg-[#ECFDF5] hover:bg-[#D1F2E3]'
                }`}
              >
                <ShieldCheck className="w-[18px] h-[18px] shrink-0" strokeWidth={2} />
                <span>{tx(UI_COPY.modules.admin, lang)}</span>
              </button>
            )}
          </div>
        </nav>

        {/* Bottom User Summary & Language Toggle */}
        <div className="p-4 border-t border-[#E6EDF5] space-y-3">
          <button
            type="button"
            onClick={onToggleLanguage}
            className="w-full min-h-[40px] px-3 rounded-xl bg-[#F5F8FC] hover:bg-[#EAF1FA] text-[#123B70] text-xs font-semibold flex items-center justify-between transition-colors cursor-pointer"
          >
            <span className="flex items-center gap-2">
              <Languages className="w-4 h-4" strokeWidth={1.8} />
              <span>{lang === 'bn' ? 'ভাষা: বাংলা' : 'Language: English'}</span>
            </span>
            <span className="text-[#2468C9]">{lang === 'bn' ? 'EN' : 'বাং'}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              onBackFromSubView();
              onSelectTab('profile');
            }}
            className="w-full flex items-center gap-3 text-left rounded-xl p-1.5 hover:bg-[#F5F8FC] transition-colors cursor-pointer"
          >
            <div className="w-9 h-9 rounded-full bg-[#EAF1FA] text-[#123B70] ring-1 ring-[#123B70]/10 flex items-center justify-center shrink-0">
              <User className="w-4.5 h-4.5" strokeWidth={2} />
            </div>
            <div className="min-w-0">
              <div className="text-sm font-semibold text-[#172B4D] truncate">{userName}</div>
              <div className="text-xs text-[#718096] tabular-nums">
                {tx(UI_COPY.home.level, lang)} {userLevel}
              </div>
            </div>
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-64 flex flex-col min-h-screen w-full min-w-0">
        {/* Compact Sticky Top App Bar (hidden on mobile Home so illustrated hero sits at top) */}
        <header
          className={`sticky top-0 z-30 h-14 bg-[#F5F8FC]/90 backdrop-blur-md border-b border-[#E6EDF5]/80 ${
            !subView && activeTab === 'home' ? 'hidden lg:block' : 'block'
          }`}
        >
          <div className="max-w-6xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 min-w-0">
              {subView ? (
                <button
                  type="button"
                  onClick={onBackFromSubView}
                  aria-label={tx(UI_COPY.common.back, lang)}
                  className="min-h-[44px] min-w-[44px] -ml-2 flex items-center justify-center rounded-xl text-[#123B70] hover:bg-white transition-colors cursor-pointer shrink-0"
                >
                  <ChevronLeft className="w-5 h-5" strokeWidth={2.2} />
                </button>
              ) : (
                <div className="lg:hidden flex items-center justify-center shrink-0">
                  <MyDayBrandMark size={30} />
                </div>
              )}
              <h1 className="text-[17px] font-bold tracking-tight text-[#172B4D] truncate">
                {activeHeaderTitle}
              </h1>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={onToggleLanguage}
                aria-label="Switch language"
                className="min-h-[44px] px-2.5 rounded-xl text-xs font-semibold text-[#123B70] hover:bg-white transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Languages className="w-4 h-4" strokeWidth={1.8} />
                <span>{lang === 'bn' ? 'EN' : 'বাং'}</span>
              </button>

              <button
                type="button"
                onClick={() => onSelectSubView('notifications')}
                aria-label={tx(UI_COPY.modules.notifications, lang)}
                className="relative min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center text-[#172B4D] hover:bg-white transition-colors cursor-pointer"
              >
                <Bell className="w-[20px] h-[20px]" strokeWidth={1.8} />
                {unreadCount > 0 && (
                  <span className="absolute top-2.5 right-2.5 min-w-[16px] h-4 px-1 rounded-full bg-[#2468C9] text-white text-[10px] font-bold leading-4 text-center tabular-nums">
                    {unreadCount}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => {
                  onBackFromSubView();
                  onSelectTab('profile');
                }}
                aria-label={tx(UI_COPY.profile.title, lang)}
                className="lg:hidden min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center cursor-pointer"
              >
                <div className="w-8 h-8 rounded-full bg-[#EAF1FA] text-[#123B70] ring-1 ring-[#123B70]/15 flex items-center justify-center">
                  <User className="w-4 h-4" strokeWidth={2} />
                </div>
              </button>
            </div>
          </div>
        </header>

        {/* Scrollable Screen Container */}
        <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 pt-4 pb-24 lg:pb-10">
          {children}
        </main>
      </div>

      {/* Fixed 4-Tab Bottom Navigation (Mobile & Tablet) */}
      <nav
        aria-label="Bottom navigation"
        className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-white/95 backdrop-blur-md border-t border-[#E6EDF5] pb-safe"
      >
        <div className="grid grid-cols-4 h-16 max-w-xl mx-auto">
          {NAV_TABS.map(({ id, icon: Icon }) => {
            const isActive = !subView && activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => {
                  onBackFromSubView();
                  onSelectTab(id);
                }}
                className={`relative flex flex-col items-center justify-center min-h-[44px] py-1.5 transition-colors cursor-pointer ${
                  isActive ? 'text-[#18A66A]' : 'text-[#718096] hover:text-[#172B4D]'
                }`}
              >
                <span
                  className={`flex flex-col items-center justify-center gap-0.5 px-4 py-1.5 rounded-2xl transition-colors ${
                    isActive ? 'bg-[#E5F6EE]' : 'bg-transparent'
                  }`}
                >
                  <Icon className="w-[20px] h-[20px]" strokeWidth={isActive ? 2.25 : 1.75} />
                  <span className={`text-[11px] leading-none whitespace-nowrap ${isActive ? 'font-semibold' : 'font-medium'}`}>
                    {tx(UI_COPY.tabs[id], lang)}
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Subtle Transient Toast Feedback */}
      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-20 lg:bottom-6 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-xl bg-[#123B70] text-white text-sm font-medium shadow-lg whitespace-nowrap animate-toast-in"
        >
          {toastMessage}
        </div>
      )}
    </div>
  );
}
