/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AuthModal } from './components/auth/AuthModal';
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
import { UI_COPY, tx } from './data/translations';
import { CloudXpCallback, useAppState } from './hooks/useAppState';
import { useAuth } from './hooks/useAuth';
import { LEVEL_XP_STEP_HUNDREDTHS, MainTab, SubView } from './types/app';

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

  const authState = useAuth(lang, showToast);
  useEffect(() => {
    cloudAwardRef.current = (actionType, actionKey) => {
      void authState.awardCloudXp(actionType, actionKey);
    };
  }, [authState.awardCloudXp]);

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
          onAddWorkout={app.addWorkout}
          onDeleteWorkout={app.deleteWorkout}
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
          onResetAllData={app.resetAllData}
          onOpenPrivacy={() => handleOpenSubView('privacy')}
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
            onToggleLanguage={app.toggleLanguage}
            onToggleCheckIn={app.toggleCheckIn}
            onTogglePlannerItem={app.togglePlannerItem}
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
    </>
  );
}
