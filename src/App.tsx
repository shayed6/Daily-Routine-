/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useState } from 'react';
import { User as FirebaseUser, onAuthStateChanged } from 'firebase/auth';
import { AppShell } from './components/layout/AppShell';
import { EventsScreen } from './components/screens/EventsScreen';
import { ExerciseScreen } from './components/screens/ExerciseScreen';
import { ExpenseScreen } from './components/screens/ExpenseScreen';
import { GardenScreen } from './components/screens/GardenScreen';
import { GrowthCenterScreen } from './components/screens/GrowthCenterScreen';
import { HomeScreen } from './components/screens/HomeScreen';
import {
  NotificationsScreen,
  SettingsScreen,
} from './components/screens/NotificationsSettingsScreen';
import { PlannerScreen } from './components/screens/PlannerScreen';
import { ProfileScreen } from './components/screens/ProfileScreen';
import { UI_COPY, tx } from './data/translations';
import { useAppState } from './hooks/useAppState';
import {
  auth,
  publishLeaderboardEntry,
  pullProgressFromCloud,
  pushProgressToCloud,
  signInWithEmail,
  signInWithGooglePopup,
  signOutAccount,
  signUpWithEmail,
  testFirestoreConnection,
} from './lib/firebase';
import { MainTab, SubView } from './types/app';

export default function App() {
  const [activeTab, setActiveTab] = useState<MainTab>('home');
  const [subView, setSubView] = useState<SubView>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Optional Firebase Auth state (app works 100% without login)
  const [authUser, setAuthUser] = useState<FirebaseUser | null>(null);
  const [authLoading, setAuthLoading] = useState(false);
  const [cloudSyncing, setCloudSyncing] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
  }, []);

  useEffect(() => {
    if (!toastMessage) return;
    const timer = window.setTimeout(() => setToastMessage(null), 2600);
    return () => window.clearTimeout(timer);
  }, [toastMessage]);

  useEffect(() => {
    testFirestoreConnection();
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      setAuthUser(user);
    });
    return unsubscribe;
  }, []);

  const app = useAppState(showToast);
  const { state } = app;
  const lang = state.settings.language;
  const unreadCount = state.notifications.filter((n) => !n.read).length;

  const pageTitle = tx(UI_COPY.tabs[activeTab], lang);

  const handleOpenSubView = useCallback((view: SubView) => {
    setSubView(view);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handleSelectTab = useCallback((tab: MainTab) => {
    setActiveTab(tab);
    setSubView(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handleGoogleSignIn = useCallback(async () => {
    setAuthError(null);
    setAuthLoading(true);
    try {
      const cred = await signInWithGooglePopup();
      showToast(lang === 'bn' ? 'Google লগইন সম্পন্ন!' : 'Signed in with Google');
      // Pull existing synced progress if available
      const cloud = await pullProgressFromCloud(cred.user.uid);
      if (cloud) {
        app.applyCloudSync(cloud);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Login failed';
      setAuthError(msg);
    } finally {
      setAuthLoading(false);
    }
  }, [app, lang, showToast]);

  const handleEmailSignIn = useCallback(
    async (email: string, password: string, mode: 'signin' | 'signup') => {
      setAuthError(null);
      setAuthLoading(true);
      try {
        const cred =
          mode === 'signin'
            ? await signInWithEmail(email, password)
            : await signUpWithEmail(email, password);
        showToast(lang === 'bn' ? 'অ্যাকাউন্টে লগইন সম্পন্ন!' : 'Signed in successfully');
        const cloud = await pullProgressFromCloud(cred.user.uid);
        if (cloud) {
          app.applyCloudSync(cloud);
        }
      } catch (err) {
        const raw = err instanceof Error ? err.message : 'Authentication failed';
        if (raw.includes('auth/operation-not-allowed')) {
          setAuthError(
            lang === 'bn'
              ? 'Email/Password লগইন চালু করতে Firebase Console > Authentication > Sign-in method থেকে এটি Enable করুন।'
              : 'Enable Email/Password sign-in in Firebase Console > Authentication > Sign-in method to use email login.'
          );
        } else {
          setAuthError(raw);
        }
      } finally {
        setAuthLoading(false);
      }
    },
    [app, lang, showToast]
  );

  const handleSignOut = useCallback(async () => {
    await signOutAccount();
    setAuthError(null);
    showToast(lang === 'bn' ? 'লগআউট সম্পন্ন — অফলাইনে ব্যবহার চালু।' : 'Signed out — continuing locally.');
  }, [lang, showToast]);

  const handlePushCloud = useCallback(async () => {
    if (!authUser) return;
    setCloudSyncing(true);
    setAuthError(null);
    try {
      await pushProgressToCloud(authUser.uid, {
        level: state.profile.level,
        xp: state.profile.xp,
        totalXpEarned: state.profile.totalXpEarned,
        points: state.profile.points,
        coins: state.profile.coins,
        streakDays: state.profile.streakDays,
        activePlotId: state.activePlotId,
        plots: state.plots,
        collectedTrees: state.collectedTrees,
      });
      await publishLeaderboardEntry(
        authUser.uid,
        authUser.displayName || state.profile.name,
        state.profile.totalXpEarned
      );
      app.syncBackupTimestamp();
      showToast(
        lang === 'bn'
          ? 'বাগান, কয়েন ও XP ক্লাউডে সিঙ্ক হয়েছে!'
          : 'Garden, coins, and XP synced to cloud!'
      );
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Sync failed');
    } finally {
      setCloudSyncing(false);
    }
  }, [app, authUser, lang, showToast, state.activePlotId, state.collectedTrees, state.plots, state.profile]);

  const handlePullCloud = useCallback(async () => {
    if (!authUser) return;
    setCloudSyncing(true);
    setAuthError(null);
    try {
      const cloud = await pullProgressFromCloud(authUser.uid);
      if (cloud) {
        app.applyCloudSync(cloud);
        showToast(lang === 'bn' ? 'ক্লাউড ডেটা লোড হয়েছে!' : 'Cloud progress loaded!');
      } else {
        showToast(lang === 'bn' ? 'এখনো কোনো ক্লাউড ব্যাকআপ নেই।' : 'No cloud save found yet.');
      }
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Load failed');
    } finally {
      setCloudSyncing(false);
    }
  }, [app, authUser, lang, showToast]);

  const renderScreen = () => {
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
          onAddWorkout={app.addWorkout}
          onDeleteWorkout={app.deleteWorkout}
        />
      );
    }
    if (subView === 'garden') {
      return (
        <GardenScreen
          state={state}
          authUser={authUser}
          authLoading={authLoading}
          onGoogleSignIn={handleGoogleSignIn}
          onSelectPlot={app.selectPlot}
          onBuyLand={app.buyLandPlot}
          onPlantTree={app.plantTreeOnPlot}
          onWaterPlot={app.waterPlot}
          onCollectTree={app.collectGrownTree}
        />
      );
    }
    if (subView === 'growth') {
      return (
        <GrowthCenterScreen
          state={state}
          onAddNote={app.addJournalNote}
          onDeleteNote={app.deleteJournalNote}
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
          onResetDemoData={app.resetDemoData}
        />
      );
    }

    switch (activeTab) {
      case 'home':
        return (
          <HomeScreen
            state={state}
            unreadCount={unreadCount}
            onToggleLanguage={app.toggleLanguage}
            onToggleCheckIn={app.toggleCheckIn}
            onTogglePlannerItem={app.togglePlannerItem}
            onWaterPlot={app.waterPlot}
            onCollectTree={app.collectGrownTree}
            onNavigateTab={handleSelectTab}
            onOpenSubView={handleOpenSubView}
          />
        );
      case 'planner':
        return (
          <PlannerScreen
            state={state}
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
            authUser={authUser}
            authLoading={authLoading}
            cloudSyncing={cloudSyncing}
            authError={authError}
            onGoogleSignIn={handleGoogleSignIn}
            onEmailSignIn={handleEmailSignIn}
            onSignOut={handleSignOut}
            onPushCloud={handlePushCloud}
            onPullCloud={handlePullCloud}
            onOpenSubView={handleOpenSubView}
            onSyncNow={app.syncBackupTimestamp}
            onExportBackup={app.exportBackupJSON}
            onImportBackup={app.importBackupJSON}
          />
        );
    }
  };

  return (
    <AppShell
      activeTab={activeTab}
      subView={subView}
      lang={lang}
      unreadCount={unreadCount}
      userName={authUser?.displayName || state.profile.name}
      userLevel={state.profile.level}
      pageTitle={pageTitle}
      onSelectTab={handleSelectTab}
      onSelectSubView={handleOpenSubView}
      onBackFromSubView={() => setSubView(null)}
      onToggleLanguage={app.toggleLanguage}
      toastMessage={toastMessage}
    >
      {renderScreen()}
    </AppShell>
  );
}
