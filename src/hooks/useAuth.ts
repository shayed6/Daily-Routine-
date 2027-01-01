import { useCallback, useEffect, useRef, useState } from 'react';
import {
  CloudProfile,
  CloudXpActionType,
  User,
  auth,
  awardCloudXpAtomic,
  createAccountWithEmail,
  deleteAccountAndCloudData,
  ensureCloudProfile,
  isAdminUser,
  isGoogleProvider,
  isPasswordProvider,
  onAuthStateChanged,
  reauthenticateUser,
  refreshAuthUser,
  requestPasswordReset,
  resendVerificationEmail,
  signInWithEmail,
  signInWithGooglePopup,
  signOutUser,
  testConnection,
  updateCloudDisplayName,
} from '../lib/firebase';
import { Language } from '../types/app';

export function formatAuthError(error: unknown, lang: Language): string {
  const isBn = lang === 'bn';
  const raw = error instanceof Error ? error.message : String(error);
  const code = (error as { code?: string })?.code ?? '';

  if (raw === 'PASSWORD_REQUIRED') {
    return isBn ? 'পুনরায় যাচাই করতে আপনার পাসওয়ার্ড দিন।' : 'Please enter your password to re-verify.';
  }
  if (code === 'auth/invalid-credential' || code === 'auth/wrong-password' || code === 'auth/user-not-found') {
    return isBn ? 'ইমেইল বা পাসওয়ার্ড সঠিক নয়।' : 'Incorrect email or password.';
  }
  if (code === 'auth/email-already-in-use') {
    return isBn ? 'এই ইমেইল দিয়ে আগেই অ্যাকাউন্ট তৈরি করা হয়েছে।' : 'An account already exists with this email.';
  }
  if (code === 'auth/weak-password') {
    return isBn ? 'পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে।' : 'Password must be at least 6 characters.';
  }
  if (code === 'auth/invalid-email') {
    return isBn ? 'সঠিক ইমেইল ঠিকানা লিখুন।' : 'Please enter a valid email address.';
  }
  if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
    return isBn ? 'লগইন পপআপ বন্ধ করা হয়েছে।' : 'Sign-in popup was closed.';
  }
  if (code === 'auth/popup-blocked') {
    return isBn
      ? 'ব্রাউজার পপআপ ব্লক করেছে। পপআপ অনুমতি দিয়ে আবার চেষ্টা করুন।'
      : 'Your browser blocked the sign-in popup. Please allow popups and try again.';
  }
  if (code === 'auth/too-many-requests') {
    return isBn
      ? 'অনেকবার চেষ্টা করা হয়েছে। কিছুক্ষণ পর আবার চেষ্টা করুন।'
      : 'Too many attempts. Please wait a moment and try again.';
  }
  if (code === 'auth/requires-recent-login') {
    return isBn
      ? 'নিরাপত্তার জন্য আবার লগইন করে তারপর চেষ্টা করুন।'
      : 'For security, please sign in again before deleting your account.';
  }
  if (code === 'auth/operation-not-allowed') {
    return isBn
      ? 'এই লগইন পদ্ধতিটি Firebase Console-এ এখনো চালু করা হয়নি।'
      : 'This sign-in method is not enabled in the Firebase Console yet.';
  }
  if (code === 'auth/unauthorized-domain') {
    return isBn
      ? 'এই ডোমেইনটি Firebase Authentication-এ অনুমোদিত নয়।'
      : 'This domain is not authorized in Firebase Authentication.';
  }
  if (code === 'auth/network-request-failed') {
    return isBn
      ? 'ইন্টারনেট সংযোগ পরীক্ষা করে আবার চেষ্টা করুন।'
      : 'Network error. Please check your connection and try again.';
  }
  return isBn ? 'কিছু একটা সমস্যা হয়েছে। আবার চেষ্টা করুন।' : 'Something went wrong. Please try again.';
}

export function useAuth(lang: Language, onNotify?: (msg: string) => void) {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [cloudProfile, setCloudProfile] = useState<CloudProfile | null>(null);
  const [cloudLoading, setCloudLoading] = useState(false);
  const [cloudError, setCloudError] = useState<string | null>(null);

  const userRef = useRef<User | null>(null);
  userRef.current = user;

  // One-time Firestore connection check on mount
  useEffect(() => {
    void testConnection();
  }, []);

  const syncCloudProfile = useCallback(async (nextUser: User | null) => {
    if (!nextUser) {
      setCloudProfile(null);
      setCloudError(null);
      return;
    }
    if (!nextUser.emailVerified) {
      setCloudProfile(null);
      setCloudError(null);
      return;
    }
    setCloudLoading(true);
    setCloudError(null);
    try {
      const profile = await ensureCloudProfile(nextUser);
      setCloudProfile(profile);
    } catch (error) {
      console.error('Failed to load cloud profile:', error);
      setCloudError('cloud_sync_failed');
    } finally {
      setCloudLoading(false);
    }
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setAuthReady(true);
      void syncCloudProfile(firebaseUser);
    });
    return () => unsubscribe();
  }, [syncCloudProfile]);

  const signInGoogle = useCallback(async () => {
    const signedIn = await signInWithGooglePopup();
    setUser(signedIn);
    await syncCloudProfile(signedIn);
    return signedIn;
  }, [syncCloudProfile]);

  const signInEmailPassword = useCallback(
    async (email: string, password: string) => {
      const signedIn = await signInWithEmail(email, password);
      setUser(signedIn);
      await syncCloudProfile(signedIn);
      return signedIn;
    },
    [syncCloudProfile]
  );

  const signUpEmailPassword = useCallback(
    async (displayName: string, email: string, password: string) => {
      const created = await createAccountWithEmail(displayName, email, password);
      setUser(created);
      setCloudProfile(null);
      return created;
    },
    []
  );

  const sendResetEmail = useCallback(async (email: string) => {
    await requestPasswordReset(email);
  }, []);

  const resendVerification = useCallback(async () => {
    const current = userRef.current ?? auth.currentUser;
    if (!current) return;
    await resendVerificationEmail(current);
  }, []);

  const checkVerificationStatus = useCallback(async () => {
    const current = userRef.current ?? auth.currentUser;
    if (!current) return false;
    const refreshed = await refreshAuthUser(current);
    setUser(refreshed);
    if (refreshed.emailVerified) {
      await syncCloudProfile(refreshed);
      return true;
    }
    return false;
  }, [syncCloudProfile]);

  const editDisplayName = useCallback(
    async (newName: string) => {
      const current = userRef.current ?? auth.currentUser;
      if (!current) throw new Error('NOT_SIGNED_IN');
      const savedName = await updateCloudDisplayName(current, newName);
      setCloudProfile((prev) =>
        prev
          ? { ...prev, displayName: savedName }
          : current.emailVerified
            ? { ownerId: current.uid, displayName: savedName, totalXpEarned: 0 }
            : null
      );
      setUser(auth.currentUser ?? current);
      return savedName;
    },
    []
  );

  const logout = useCallback(async () => {
    await signOutUser();
    setUser(null);
    setCloudProfile(null);
    setCloudError(null);
  }, []);

  const deleteAccount = useCallback(async (password?: string) => {
    const current = userRef.current ?? auth.currentUser;
    if (!current) throw new Error('NOT_SIGNED_IN');
    await reauthenticateUser(current, password);
    await deleteAccountAndCloudData(current);
    setUser(null);
    setCloudProfile(null);
    setCloudError(null);
  }, []);

  const awardCloudXp = useCallback(
    async (actionType: CloudXpActionType, actionKey: string) => {
      const current = userRef.current ?? auth.currentUser;
      if (!current || !current.emailVerified) return;
      try {
        const result = await awardCloudXpAtomic(current, actionType, actionKey);
        if (result.awarded && typeof result.newTotalXpEarned === 'number') {
          setCloudProfile((prev) =>
            prev
              ? { ...prev, totalXpEarned: result.newTotalXpEarned! }
              : {
                  ownerId: current.uid,
                  displayName: current.displayName || 'Member',
                  totalXpEarned: result.newTotalXpEarned!,
                }
          );
        }
      } catch (error) {
        console.error('Cloud XP update failed:', error);
        if (onNotify) {
          onNotify(
            lang === 'bn'
              ? 'ক্লাউড XP আপডেট হয়নি (লোকাল ডেটা সেভ আছে)'
              : 'Could not sync XP to cloud (saved locally)'
          );
        }
      }
    },
    [lang, onNotify]
  );

  return {
    user,
    authReady,
    cloudProfile,
    cloudLoading,
    cloudError,
    isEmailVerified: Boolean(user?.emailVerified),
    isAdmin: isAdminUser(user),
    needsPasswordForReauth: Boolean(user && isPasswordProvider(user) && !isGoogleProvider(user)),
    signInGoogle,
    signInEmailPassword,
    signUpEmailPassword,
    sendResetEmail,
    resendVerification,
    checkVerificationStatus,
    editDisplayName,
    logout,
    deleteAccount,
    awardCloudXp,
  };
}
