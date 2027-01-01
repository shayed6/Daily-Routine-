/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Navigation, Pause, Play, Square } from 'lucide-react';
import { AuthModal } from './components/auth/AuthModal';
import { SplashScreen } from './components/brand/SplashScreen';
import { AppShell } from './components/layout/AppShell';
import { AdminScreen } from './components/screens/AdminScreen';
import { EventsScreen } from './components/screens/EventsScreen';
import { ExerciseScreen } from './components/screens/ExerciseScreen';
import { ExpenseScreen } from './components/screens/ExpenseScreen';
import { GrowthCenterScreen } from './components/screens/GrowthCenterScreen';
import { HomeScreen } from './components/screens/HomeScreen';
import { LeaderboardScreen } from './components/screens/LeaderboardScreen';
import {
  NotificationsScreen,
  SettingsScreen,
} from './components/screens/NotificationsSettingsScreen';
import { PlannerScreen } from './components/screens/PlannerScreen';
import { PrivacyPolicyScreen } from './components/screens/PrivacyPolicyScreen';
import { ProfileScreen } from './components/screens/ProfileScreen';
import { WaterScreen } from './components/screens/WaterScreen';
import { RotatingHeroBanner } from './components/ui/RotatingHeroBanner';
import { UI_COPY, getTodayISO, tx } from './data/translations';
import { useActiveWorkout } from './hooks/useActiveWorkout';
import { CloudXpCallback, normalizeWaterState, useAppState } from './hooks/useAppState';
import { useAuth } from './hooks/useAuth';
import { useRotatingHero } from './hooks/useRotatingHero';
import { fetchCloudEvents } from './lib/firebase';
import { LEVEL_XP_STEP_HUNDREDTHS, MainTab, SubView } from './types/app';
import { formatDurationHMS } from './utils/geo';
import { getTodayWaterMl } from './utils/water';

function isPrivacyPath(): boolean {
  return window.location.pathname.replace(/\/+$/, '') === '/privacy';
}

function isAdminPath(): boolean {
  return window.location.pathname.replace(/\/+$/, '') === '/admin';
}

export default function App() {
  const [activeTab, setActiveTab] = useState<MainTab>('home');
  const [subView, setSubView] = useState<SubView>(() =>
    isPrivacyPath() ? 'privacy' : isAdminPath() ? 'admin' : null
  );
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [showSplash, setShowSplash] = useState<boolean>(() => !isPrivacyPath());

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
  }, []);

  useEffect(() => {
    if (!toastMessage) return;
    const timer = window.setTimeout(() => setToastMessage(null), 2600);
    return () => window.clearTimeout(timer);
  }, [toastMessage]);

  useEffect(() => {
    const handlePopState = () => {
      if (isPrivacyPath()) {
        setSubView('privacy');
      } else if (isAdminPath()) {
        setSubView('admin');
      } else {
        setSubView((prev) => (prev === 'privacy' || prev === 'admin' ? null : prev));
      }
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const cloudAwardRef = useRef<CloudXpCallback>(() => {});
  const dispatchCloudXp = useCallback<CloudXpCallback>((actionType, actionKey) => {
    cloudAwardRef.current(actionType, actionKey);
  }, []);

  const app = useAppState(showToast, dispatchCloudXp);
  const { state } = app;
  const lang = state.settings.language;

  // Shared auto-rotating scenic cottage hero banner index across all sections
  const rotatingHero = useRotatingHero();

  // Persistent GPS workout tracker kept mounted across all tabs/screens
  const activeWorkout = useActiveWorkout(lang, app.addWorkout, showToast);

  const authState = useAuth(lang, showToast);
  useEffect(() => {
    cloudAwardRef.current = (actionType, actionKey) => {
      void authState.awardCloudXp(actionType, actionKey);
    };
  }, [authState.awardCloudXp]);

  const syncCloudEvents = useCallback(async () => {
    const cloudEvents = await fetchCloudEvents();
    app.mergeCloudEvents(cloudEvents);
  }, [app.mergeCloudEvents]);

  useEffect(() => {
    void syncCloudEvents();
  }, [syncCloudEvents]);

  // Open-app Water Intake reminder monitor (triggers browser notification & toast)
  const waterState = normalizeWaterState(state.water, getTodayISO());
  useEffect(() => {
    const checkReminders = () => {
      const now = new Date();
      const todayISO = getTodayISO();
      const hhmm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
      const water = normalizeWaterState(state.water, todayISO);
      if (getTodayWaterMl(water) >= water.goalMl) return;

      for (const rem of water.reminders) {
        if (!rem.enabled || rem.time !== hhmm) continue;
        const key = `${todayISO}_${rem.time}`;
        if (water.alertedReminderKeys.includes(key)) continue;

        app.markWaterReminderAlerted(key);
        const title = lang === 'bn' ? 'পানি পানের সময় হয়েছে' : 'Time to drink water';
        const body =
          lang === 'bn'
            ? `১ গ্লাস (${water.glassSizeMl} মিলি) পানি পান করুন।`
            : `Have 1 glass (${water.glassSizeMl} ml) of water.`;

        if (
          water.notificationsEnabled &&
          typeof window !== 'undefined' &&
          'Notification' in window &&
          Notification.permission === 'granted'
        ) {
          try {
            new Notification(title, { body });
          } catch {
            showToast(`${title} — ${body}`);
          }
        } else {
          showToast(`${title} — ${body}`);
        }
      }
    };

    checkReminders();
    const id = window.setInterval(checkReminders, 20000);
    return () => window.clearInterval(id);
  }, [state.water, lang, app.markWaterReminderAlerted, showToast]);

  const unreadCount = state.notifications.filter((n) => !n.read).length;

  const useCloudStats = Boolean(
    authState.user && authState.isEmailVerified && authState.cloudProfile
  );
  const displayUserName = authState.user
    ? authState.cloudProfile?.displayName ||
      authState.user.displayName ||
      tx(UI_COPY.profile.defaultUser, lang)
    : state.profile.name.trim() || tx(UI_COPY.profile.defaultUser, lang);
  const displayTotalXp = useCloudStats
    ? authState.cloudProfile!.totalXpEarned
    : undefined;
  const displayLevel = useCloudStats
    ? Math.floor(authState.cloudProfile!.totalXpEarned / LEVEL_XP_STEP_HUNDREDTHS) + 1
    : state.profile.level;

  const pageTitle = tx(UI_COPY.tabs[activeTab], lang);

  const handleOpenSubView = useCallback((view: SubView) => {
    if (view === 'privacy') {
      if (!isPrivacyPath()) {
        window.history.pushState({ view: 'privacy' }, '', '/privacy');
      }
    } else if (view === 'admin') {
      if (!isAdminPath()) {
        window.history.pushState({ view: 'admin' }, '', '/admin');
      }
    } else if (isPrivacyPath() || isAdminPath()) {
      window.history.pushState({ view }, '', '/');
    }
    setSubView(view);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handleBackFromPrivacy = useCallback(() => {
    if (isPrivacyPath()) {
      window.history.pushState({ view: 'settings' }, '', '/');
    }
    setSubView('settings');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handleSelectTab = useCallback((tab: MainTab) => {
    if (isPrivacyPath() || isAdminPath()) {
      window.history.pushState({ tab }, '', '/');
    }
    setActiveTab(tab);
    setSubView(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  // Standalone Privacy Policy route at /privacy
  if (subView === 'privacy') {
    return (
      <PrivacyPolicyScreen
        lang={lang}
        onToggleLanguage={app.toggleLanguage}
        onBack={handleBackFromPrivacy}
      />
    );
  }

  const renderScreen = () => {
    if (subView === 'admin') {
      return (
        <AdminScreen
          lang={lang}
          user={authState.user}
          isAdmin={authState.isAdmin}
          onOpenAuthModal={() => setAuthModalOpen(true)}
          onNotify={showToast}
          onEventsChanged={() => {
            void syncCloudEvents();
          }}
        />
      );
    }
    if (subView === 'leaderboard') {
      return (
        <LeaderboardScreen
          lang={lang}
          user={authState.user}
          cloudProfile={authState.cloudProfile}
          isEmailVerified={authState.isEmailVerified}
          onOpenAuthModal={() => setAuthModalOpen(true)}
          onCheckVerification={authState.checkVerificationStatus}
          onResendVerification={authState.resendVerification}
        />
      );
    }
    if (subView === 'expenses') {
      return (
        <ExpenseScreen
          state={state}
          onAddExpense={app.addExpense}
          onDeleteExpense={app.deleteExpense}
        />
      );
    }
    if (subView === 'exercise') {
      return (
        <ExerciseScreen
          state={state}
          activeWorkout={activeWorkout}
          onAddWorkout={app.addWorkout}
          onDeleteWorkout={app.deleteWorkout}
        />
      );
    }
    if (subView === 'water') {
      return (
        <WaterScreen
          state={state}
          water={waterState}
          onAddWater={app.addWaterLog}
          onUndoLast={app.undoLastWaterLog}
          onDeleteLog={app.deleteWaterLog}
          onUpdateSettings={app.updateWaterSettings}
          onSetReminders={app.setWaterReminders}
          onAddReminder={app.addWaterReminder}
          onRemoveReminder={app.removeWaterReminder}
          onToggleReminder={app.toggleWaterReminder}
          onDismissMissed={app.dismissMissedWaterReminders}
          onNotify={showToast}
        />
      );
    }
    if (subView === 'growth') {
      return (
        <GrowthCenterScreen
          state={state}
          onAddNote={app.addJournalNote}
          onDeleteNote={app.deleteJournalNote}
          onOpenSubView={handleOpenSubView}
        />
      );
    }
    if (subView === 'notifications') {
      return (
        <NotificationsScreen
          state={state}
          onMarkRead={app.markNotificationRead}
          onMarkAllRead={app.markAllNotificationsRead}
          onClearAll={app.clearNotifications}
        />
      );
    }
    if (subView === 'settings') {
      return (
        <SettingsScreen
          state={state}
          onSetLanguage={app.setLanguage}
          onUpdateSettings={app.updateSettings}
          onUpdateDailyXpGoal={app.updateDailyXpGoal}
          onAddCustomCategory={app.addCustomCategory}
          onDeleteCustomCategory={app.deleteCustomCategory}
          onResetAllData={app.resetAllData}
          onOpenPrivacy={() => handleOpenSubView('privacy')}
          onPreviewSplash={() => setShowSplash(true)}
        />
      );
    }

    switch (activeTab) {
      case 'home':
        return (
          <HomeScreen
            state={state}
            unreadCount={unreadCount}
            displayTotalXpEarned={displayTotalXp}
            heroSceneIndex={rotatingHero.sceneIndex}
            onCycleHeroScene={rotatingHero.nextScene}
            onToggleLanguage={app.toggleLanguage}
            onToggleCheckIn={app.toggleCheckIn}
            onTogglePlannerItem={app.togglePlannerItem}
            onAddWater={app.addWaterLog}
            onNavigateTab={handleSelectTab}
            onOpenSubView={handleOpenSubView}
          />
        );
      case 'planner':
        return (
          <PlannerScreen
            state={state}
            heroSceneIndex={rotatingHero.sceneIndex}
            onCycleHeroScene={rotatingHero.nextScene}
            onToggleItem={app.togglePlannerItem}
            onSaveItem={app.savePlannerItem}
            onDeleteItem={app.deletePlannerItem}
          />
        );
      case 'events':
        return (
          <EventsScreen
            state={state}
            onToggleJoin={app.toggleJoinEvent}
            onLogProgress={app.logEventProgress}
            onClaimReward={app.claimEventReward}
          />
        );
      case 'profile':
        return (
          <ProfileScreen
            state={state}
            onOpenSubView={handleOpenSubView}
            user={authState.user}
            cloudProfile={authState.cloudProfile}
            isEmailVerified={authState.isEmailVerified}
            isAdmin={authState.isAdmin}
            needsPasswordForReauth={authState.needsPasswordForReauth}
            onOpenAuthModal={() => setAuthModalOpen(true)}
            onEditDisplayName={authState.editDisplayName}
            onLogout={authState.logout}
            onDeleteAccount={authState.deleteAccount}
            onCheckVerification={authState.checkVerificationStatus}
            onResendVerification={authState.resendVerification}
            onNotify={showToast}
          />
        );
    }
  };

  return (
    <>
      <AppShell
        activeTab={activeTab}
        subView={subView}
        lang={lang}
        unreadCount={unreadCount}
        userName={displayUserName}
        userLevel={displayLevel}
        isAdmin={authState.isAdmin}
        pageTitle={pageTitle}
        onSelectTab={handleSelectTab}
        onSelectSubView={handleOpenSubView}
        onBackFromSubView={() => {
          if (isAdminPath()) {
            window.history.pushState({ tab: activeTab }, '', '/');
          }
          setSubView(null);
        }}
        onToggleLanguage={app.toggleLanguage}
        toastMessage={toastMessage}
      >
        {activeWorkout.trackerPhase !== 'idle' && subView !== 'exercise' && (
          <div className="mb-4 rounded-2xl bg-[#123B70] text-white px-4 py-3 shadow-md flex flex-wrap items-center justify-between gap-2.5">
            <button
              type="button"
              onClick={() => handleOpenSubView('exercise')}
              className="flex items-center gap-2.5 min-w-0 text-left cursor-pointer"
            >
              <span
                className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                  activeWorkout.trackerPhase === 'tracking'
                    ? 'bg-[#2EE59D] animate-pulse'
                    : 'bg-[#FBBF24]'
                }`}
              />
              <div className="min-w-0">
                <div className="text-xs font-bold truncate flex items-center gap-1.5">
                  <Navigation className="w-3.5 h-3.5 text-[#7DD3FC] shrink-0" />
                  <span>
                    {activeWorkout.trackType === 'walk'
                      ? lang === 'bn'
                        ? 'হাঁটা চলছে'
                        : 'Walk active'
                      : activeWorkout.trackType === 'run'
                        ? lang === 'bn'
                          ? 'দৌড় চলছে'
                          : 'Run active'
                        : lang === 'bn'
                          ? 'সাইক্লিং চলছে'
                          : 'Cycling active'}
                    {activeWorkout.trackerPhase === 'paused'
                      ? lang === 'bn'
                        ? ' (বিরতি)'
                        : ' (Paused)'
                      : ''}
                  </span>
                </div>
                <div className="text-[11px] text-white/85 tabular-nums">
                  {formatDurationHMS(activeWorkout.elapsedSeconds)} ·{' '}
                  {(activeWorkout.distanceMeters / 1000).toFixed(2)} km ·{' '}
                  {activeWorkout.routePoints.length} {lang === 'bn' ? 'পয়েন্ট' : 'pts'}
                </div>
              </div>
            </button>
            <div className="flex items-center gap-1.5 shrink-0">
              {activeWorkout.trackerPhase === 'tracking' ? (
                <button
                  type="button"
                  onClick={activeWorkout.pauseTracking}
                  aria-label={lang === 'bn' ? 'বিরতি' : 'Pause'}
                  className="min-h-[34px] px-2.5 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                >
                  <Pause className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">{lang === 'bn' ? 'বিরতি' : 'Pause'}</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={activeWorkout.resumeTracking}
                  aria-label={lang === 'bn' ? 'চালু রাখুন' : 'Resume'}
                  className="min-h-[34px] px-2.5 rounded-xl bg-[#2468C9] hover:bg-[#1D56A8] text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">{lang === 'bn' ? 'চালু' : 'Resume'}</span>
                </button>
              )}
              <button
                type="button"
                onClick={activeWorkout.finishTracking}
                className="min-h-[34px] px-2.5 rounded-xl bg-[#18A66A] hover:bg-[#148E5B] text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
              >
                <Square className="w-3 h-3 fill-white" />
                <span>{lang === 'bn' ? 'সেভ' : 'Save'}</span>
              </button>
              <button
                type="button"
                onClick={() => handleOpenSubView('exercise')}
                className="min-h-[34px] px-2.5 rounded-xl bg-white text-[#123B70] text-xs font-bold cursor-pointer"
              >
                {lang === 'bn' ? 'ম্যাপ' : 'Map'}
              </button>
            </div>
          </div>
        )}
        {(subView !== null || (activeTab !== 'home' && activeTab !== 'planner')) && (
          <div className="mb-4 sm:mb-5">
            <RotatingHeroBanner
              compact
              sceneIndex={rotatingHero.sceneIndex}
              lang={lang}
              onCycle={rotatingHero.nextScene}
              title={
                subView
                  ? tx(UI_COPY.modules[subView], lang)
                  : tx(UI_COPY.tabs[activeTab], lang)
              }
              subtitle={
                !subView && activeTab === 'events'
                  ? lang === 'bn'
                    ? 'চ্যালেঞ্জে যুক্ত হয়ে XP ও ব্যাজ অর্জন করুন'
                    : 'Join challenges and earn XP & badges'
                  : subView === 'water'
                    ? lang === 'bn'
                      ? 'প্রতিদিন পর্যাপ্ত পানি পান করুন ও সুস্থ থাকুন'
                      : 'Stay hydrated and reach your daily water goal'
                    : subView === 'exercise'
                      ? lang === 'bn'
                        ? 'হাঁটা, দৌড় ও সাইক্লিং লাইভ GPS ট্র্যাকিং'
                        : 'Live GPS tracking for walk, run & cycle'
                      : subView === 'expenses'
                        ? lang === 'bn'
                          ? 'আয়-ব্যয় ও বাজেটের সহজ হিসাব রাখুন'
                          : 'Track your daily income, expenses & budget'
                        : subView === 'growth'
                          ? lang === 'bn'
                            ? 'অগ্রগতি বিশ্লেষণ ও দৈনিক রিফ্লেকশন'
                            : 'Habit insights & daily AI reflection'
                          : subView === 'leaderboard'
                            ? lang === 'bn'
                              ? 'শীর্ষ ৫০ সদস্যের XP র‍্যাংকিং'
                              : 'Top 50 community XP rankings'
                            : subView === 'admin'
                              ? lang === 'bn'
                                ? 'সদস্য, পরিসংখ্যান ও ইভেন্ট ব্যবস্থাপনা'
                                : 'Manage users, stats & events'
                              : subView === 'notifications'
                                ? lang === 'bn'
                                  ? 'আপনার সব রিমাইন্ডার ও আপডেট'
                                  : 'Your reminders and activity updates'
                                : subView === 'settings'
                                  ? lang === 'bn'
                                    ? 'ভাষা, রিমাইন্ডার ও ডেটা পছন্দ'
                                    : 'Language, reminders & data preferences'
                                  : activeTab === 'profile'
                                    ? lang === 'bn'
                                      ? 'আপনার প্রোফাইল, লেভেল ও XP অগ্রগতি'
                                      : 'Your profile, level & XP progress'
                                    : 'Plan • Track • Grow'
              }
            />
          </div>
        )}
        {renderScreen()}
      </AppShell>

      <AuthModal
        open={authModalOpen}
        lang={lang}
        onClose={() => setAuthModalOpen(false)}
        onGoogleSignIn={authState.signInGoogle}
        onEmailSignIn={authState.signInEmailPassword}
        onEmailSignUp={authState.signUpEmailPassword}
        onForgotPassword={authState.sendResetEmail}
        onSuccess={(mode) => {
          if (mode === 'login') {
            showToast(lang === 'bn' ? 'সফলভাবে লগইন হয়েছে' : 'Signed in successfully');
          }
        }}
      />

      <SplashScreen
        visible={showSplash}
        onFinish={() => setShowSplash(false)}
      />
    </>
  );
}
