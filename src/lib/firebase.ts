import { initializeApp } from 'firebase/app';
import {
  EmailAuthProvider,
  GoogleAuthProvider,
  User,
  createUserWithEmailAndPassword,
  deleteUser,
  getAuth,
  onAuthStateChanged,
  reauthenticateWithCredential,
  reauthenticateWithPopup,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getCountFromServer,
  getDoc,
  getDocFromServer,
  getDocs,
  getFirestore,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import {
  CHALLENGE_DAILY_CAP,
  CHALLENGE_XP_REWARD,
  CHECKIN_DAILY_CAP,
  CHECKIN_XP_REWARD,
  EXERCISE_DAILY_CAP,
  EXERCISE_XP_REWARD,
  PLANNER_DAILY_CAP,
  PLANNER_XP_REWARD,
} from '../types/app';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

// Startup connection check (no retries/spam)
export async function testConnection(): Promise<void> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

export function sanitizeDisplayName(raw: string | null | undefined, fallback = 'Member'): string {
  const cleaned = (raw ?? '').trim().replace(/\s+/g, ' ').slice(0, 60);
  return cleaned.length > 0 ? cleaned : fallback.slice(0, 60);
}

export function getDhakaDateISO(date: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Dhaka',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const y = parts.find((p) => p.type === 'year')?.value ?? '2027';
  const m = parts.find((p) => p.type === 'month')?.value ?? '01';
  const d = parts.find((p) => p.type === 'day')?.value ?? '01';
  return `${y}-${m}-${d}`;
}

function sanitizeActionKey(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 80);
  return cleaned || 'item';
}

export interface CloudProfile {
  ownerId: string;
  displayName: string;
  totalXpEarned: number; // integer hundredths
}

export interface LeaderboardRow {
  uid: string;
  displayName: string;
  totalXpEarned: number; // integer hundredths
  rank: number;
}

export type CloudXpActionType = 'checkin' | 'planner' | 'exercise' | 'challenge';

export interface AwardCloudXpResult {
  awarded: boolean;
  reason?: 'unverified' | 'duplicate' | 'daily_limit' | 'error';
  newTotalXpEarned?: number;
  xpDelta?: number;
}

// ===== AUTH HELPERS =====
export { onAuthStateChanged };
export type { User };

export async function signInWithGooglePopup(): Promise<User> {
  const cred = await signInWithPopup(auth, googleProvider);
  return cred.user;
}

export async function signInWithEmail(email: string, password: string): Promise<User> {
  const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
  return cred.user;
}

export async function createAccountWithEmail(
  displayName: string,
  email: string,
  password: string
): Promise<User> {
  const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
  const safeName = sanitizeDisplayName(displayName, 'Member');
  await updateProfile(cred.user, { displayName: safeName });
  await sendEmailVerification(cred.user);
  return cred.user;
}

export async function resendVerificationEmail(user: User): Promise<void> {
  await sendEmailVerification(user);
}

export async function requestPasswordReset(email: string): Promise<void> {
  await sendPasswordResetEmail(auth, email.trim());
}

export async function signOutUser(): Promise<void> {
  await signOut(auth);
}

export async function refreshAuthUser(user: User): Promise<User> {
  await user.reload();
  await user.getIdToken(true);
  return auth.currentUser ?? user;
}

export function isPasswordProvider(user: User): boolean {
  return user.providerData.some((p) => p.providerId === 'password');
}

export function isGoogleProvider(user: User): boolean {
  return user.providerData.some((p) => p.providerId === 'google.com');
}

// ===== CLOUD PROFILE (ONLY displayName & totalXpEarned) =====
export async function ensureCloudProfile(user: User): Promise<CloudProfile | null> {
  if (!user.emailVerified) return null;
  const path = `leaderboard/${user.uid}`;
  const ref = doc(db, 'leaderboard', user.uid);
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      const data = snap.data();
      return {
        ownerId: String(data.ownerId ?? user.uid),
        displayName: sanitizeDisplayName(data.displayName, user.displayName || 'Member'),
        totalXpEarned: Math.max(0, Math.round(Number(data.totalXpEarned) || 0)),
      };
    }

    // New cloud account ALWAYS starts at 0 XP (guest XP is never added on login)
    const displayName = sanitizeDisplayName(user.displayName, 'Member');
    await setDoc(ref, {
      ownerId: user.uid,
      displayName,
      totalXpEarned: 0,
      updatedAt: serverTimestamp(),
    });
    return {
      ownerId: user.uid,
      displayName,
      totalXpEarned: 0,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateCloudDisplayName(user: User, newName: string): Promise<string> {
  const safeName = sanitizeDisplayName(newName, 'Member');
  await updateProfile(user, { displayName: safeName });

  if (user.emailVerified) {
    const path = `leaderboard/${user.uid}`;
    const ref = doc(db, 'leaderboard', user.uid);
    try {
      const snap = await getDoc(ref);
      if (snap.exists()) {
        await updateDoc(ref, {
          displayName: safeName,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(ref, {
          ownerId: user.uid,
          displayName: safeName,
          totalXpEarned: 0,
          updatedAt: serverTimestamp(),
        });
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  }
  return safeName;
}

// ===== ATOMIC XP AWARD (STRICT RULES: xpEvent + xpDay + leaderboard in ONE batch) =====
const ACTION_XP_MAP: Record<CloudXpActionType, number> = {
  checkin: CHECKIN_XP_REWARD, // 50 = 0.5 XP
  planner: PLANNER_XP_REWARD, // 25 = 0.25 XP
  exercise: EXERCISE_XP_REWARD, // 50 = 0.5 XP
  challenge: CHALLENGE_XP_REWARD, // 50 = 0.5 XP
};

const ACTION_CAP_MAP: Record<CloudXpActionType, number> = {
  checkin: CHECKIN_DAILY_CAP, // 4/day
  planner: PLANNER_DAILY_CAP, // 10/day
  exercise: EXERCISE_DAILY_CAP, // 1/day
  challenge: CHALLENGE_DAILY_CAP, // 1/day
};

export async function awardCloudXpAtomic(
  user: User,
  actionType: CloudXpActionType,
  rawActionKey: string
): Promise<AwardCloudXpResult> {
  if (!user.emailVerified) {
    return { awarded: false, reason: 'unverified' };
  }

  const uid = user.uid;
  const dhakaDate = getDhakaDateISO();
  const actionKey =
    actionType === 'exercise' || actionType === 'challenge'
      ? 'daily'
      : sanitizeActionKey(rawActionKey);
  const eventId = `${actionType}_${dhakaDate}_${actionKey}`;
  const xpDelta = ACTION_XP_MAP[actionType];
  const dailyCap = ACTION_CAP_MAP[actionType];

  const leaderboardRef = doc(db, 'leaderboard', uid);
  const xpDayRef = doc(db, 'users', uid, 'xpDays', dhakaDate);
  const xpEventRef = doc(db, 'users', uid, 'xpEvents', eventId);

  try {
    // Ensure leaderboard profile exists first (outside XP award batch)
    let lbSnap = await getDoc(leaderboardRef);
    if (!lbSnap.exists()) {
      await ensureCloudProfile(user);
      lbSnap = await getDoc(leaderboardRef);
    }
    if (!lbSnap.exists()) {
      return { awarded: false, reason: 'error' };
    }

    const [eventSnap, daySnap] = await Promise.all([getDoc(xpEventRef), getDoc(xpDayRef)]);
    if (eventSnap.exists()) {
      return { awarded: false, reason: 'duplicate' };
    }

    const prevTotalXp = Math.max(0, Math.round(Number(lbSnap.data().totalXpEarned) || 0));
    const dayExists = daySnap.exists();
    const prevCounts = dayExists
      ? {
          checkInCount: Math.max(0, Math.round(Number(daySnap.data().checkInCount) || 0)),
          plannerCount: Math.max(0, Math.round(Number(daySnap.data().plannerCount) || 0)),
          exerciseCount: Math.max(0, Math.round(Number(daySnap.data().exerciseCount) || 0)),
          challengeCount: Math.max(0, Math.round(Number(daySnap.data().challengeCount) || 0)),
        }
      : {
          checkInCount: 0,
          plannerCount: 0,
          exerciseCount: 0,
          challengeCount: 0,
        };

    const currentForType =
      actionType === 'checkin'
        ? prevCounts.checkInCount
        : actionType === 'planner'
          ? prevCounts.plannerCount
          : actionType === 'exercise'
            ? prevCounts.exerciseCount
            : prevCounts.challengeCount;

    if (currentForType >= dailyCap) {
      return { awarded: false, reason: 'daily_limit' };
    }

    const nextCounts = {
      checkInCount: prevCounts.checkInCount + (actionType === 'checkin' ? 1 : 0),
      plannerCount: prevCounts.plannerCount + (actionType === 'planner' ? 1 : 0),
      exerciseCount: prevCounts.exerciseCount + (actionType === 'exercise' ? 1 : 0),
      challengeCount: prevCounts.challengeCount + (actionType === 'challenge' ? 1 : 0),
    };
    const nextTotalXp = prevTotalXp + xpDelta;

    const batch = writeBatch(db);

    batch.set(xpEventRef, {
      ownerId: uid,
      actionType,
      actionKey,
      dhakaDate,
      xpAmount: xpDelta,
      createdAt: serverTimestamp(),
    });

    const dayPayload = {
      ownerId: uid,
      dhakaDate,
      ...nextCounts,
      lastEventId: eventId,
      lastXpDelta: xpDelta,
      updatedAt: serverTimestamp(),
    };

    if (dayExists) {
      batch.update(xpDayRef, dayPayload);
    } else {
      batch.set(xpDayRef, dayPayload);
    }

    batch.update(leaderboardRef, {
      totalXpEarned: nextTotalXp,
      updatedAt: serverTimestamp(),
    });

    await batch.commit();

    return {
      awarded: true,
      newTotalXpEarned: nextTotalXp,
      xpDelta,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${uid}/xpEvents/${eventId}`);
  }
}

// ===== LEADERBOARD (TOP 50 BY XP, SIGNED-IN ONLY, NO EMAIL) =====
export async function fetchLeaderboardTop50(
  currentUser: User,
  myTotalXpEarned: number | null
): Promise<{ rows: LeaderboardRow[]; myRank: number | null }> {
  const path = 'leaderboard';
  try {
    const q = query(
      collection(db, path),
      where('totalXpEarned', '>=', 0),
      orderBy('totalXpEarned', 'desc'),
      limit(50)
    );
    const snap = await getDocs(q);
    const rows: LeaderboardRow[] = snap.docs.map((d, index) => {
      const data = d.data();
      return {
        uid: d.id,
        displayName: sanitizeDisplayName(data.displayName, 'Member'),
        totalXpEarned: Math.max(0, Math.round(Number(data.totalXpEarned) || 0)),
        rank: index + 1,
      };
    });

    const inTop = rows.find((r) => r.uid === currentUser.uid);
    if (inTop) {
      return { rows, myRank: inTop.rank };
    }

    if (myTotalXpEarned !== null) {
      const higherQuery = query(
        collection(db, path),
        where('totalXpEarned', '>', myTotalXpEarned)
      );
      const higherSnap = await getCountFromServer(higherQuery);
      return { rows, myRank: higherSnap.data().count + 1 };
    }

    return { rows, myRank: null };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

// ===== DELETE ACCOUNT (RE-LOGIN + DELETE CLOUD DATA + DELETE AUTH USER) =====
export async function reauthenticateUser(user: User, password?: string): Promise<void> {
  if (isGoogleProvider(user) && !password) {
    await reauthenticateWithPopup(user, googleProvider);
    return;
  }
  if (isPasswordProvider(user)) {
    if (!user.email || !password) {
      throw new Error('PASSWORD_REQUIRED');
    }
    const credential = EmailAuthProvider.credential(user.email, password);
    await reauthenticateWithCredential(user, credential);
    return;
  }
  await reauthenticateWithPopup(user, googleProvider);
}

export async function deleteAccountAndCloudData(user: User): Promise<void> {
  const uid = user.uid;

  // 1. Delete leaderboard doc FIRST so rules allow deleting xpEvents & xpDays
  const lbRef = doc(db, 'leaderboard', uid);
  try {
    const lbSnap = await getDoc(lbRef);
    if (lbSnap.exists()) {
      await deleteDoc(lbRef);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `leaderboard/${uid}`);
  }

  // 2. Delete all xpEvents and xpDays in batches (bounded at 400 per commit)
  const cleanupSubcollection = async (sub: 'xpEvents' | 'xpDays') => {
    const colPath = `users/${uid}/${sub}`;
    try {
      let hasMore = true;
      while (hasMore) {
        const snap = await getDocs(
          query(collection(db, colPath), where('ownerId', '==', uid), limit(200))
        );
        if (snap.empty) {
          hasMore = false;
          break;
        }
        const batch = writeBatch(db);
        snap.docs.forEach((d) => batch.delete(d.ref));
        await batch.commit();
        if (snap.size < 200) hasMore = false;
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, colPath);
    }
  };

  await cleanupSubcollection('xpEvents');
  await cleanupSubcollection('xpDays');

  // 3. Delete Firebase Auth account
  await deleteUser(user);
}

// ===== ADMIN PANEL (VERIFIED shayedafride@gmail.com ONLY — ENFORCED BY FIRESTORE RULES) =====
export const ADMIN_EMAIL = 'shayedafride@gmail.com';

export function isAdminUser(user: User | null): boolean {
  return Boolean(
    user &&
      user.emailVerified &&
      user.email &&
      user.email.toLowerCase() === ADMIN_EMAIL
  );
}

export interface AdminUserRow {
  uid: string;
  displayName: string;
  totalXpEarned: number; // integer hundredths
  updatedAtMs: number | null;
  rank: number;
}

export interface AdminXpDayRow {
  dateKey: string;
  checkInCount: number;
  plannerCount: number;
  exerciseCount: number;
  challengeCount: number;
  lastXpDelta: number;
  updatedAtMs: number | null;
}

export interface AdminXpEventRow {
  eventId: string;
  actionType: string;
  actionKey: string;
  dhakaDate: string;
  xpAmount: number;
  createdAtMs: number | null;
}

function timestampToMs(val: unknown): number | null {
  if (val && typeof val === 'object' && 'toMillis' in val && typeof (val as { toMillis: unknown }).toMillis === 'function') {
    try {
      return (val as { toMillis: () => number }).toMillis();
    } catch {
      return null;
    }
  }
  return null;
}

export async function fetchAllLeaderboardUsers(): Promise<AdminUserRow[]> {
  const path = 'leaderboard';
  try {
    const q = query(
      collection(db, path),
      where('totalXpEarned', '>=', 0),
      orderBy('totalXpEarned', 'desc'),
      limit(200)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d, index) => {
      const data = d.data();
      return {
        uid: d.id,
        displayName: sanitizeDisplayName(data.displayName, 'Member'),
        totalXpEarned: Math.max(0, Math.round(Number(data.totalXpEarned) || 0)),
        updatedAtMs: timestampToMs(data.updatedAt),
        rank: index + 1,
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function adminUpdateLeaderboardEntry(
  uid: string,
  displayName: string,
  totalXpEarnedHundredths: number
): Promise<{ displayName: string; totalXpEarned: number }> {
  const safeName = sanitizeDisplayName(displayName, 'Member');
  const safeXp = Math.min(100000000, Math.max(0, Math.round(totalXpEarnedHundredths)));
  const path = `leaderboard/${uid}`;
  try {
    await updateDoc(doc(db, 'leaderboard', uid), {
      displayName: safeName,
      totalXpEarned: safeXp,
      updatedAt: serverTimestamp(),
    });
    return { displayName: safeName, totalXpEarned: safeXp };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function adminDeleteUserCloudRecords(uid: string): Promise<void> {
  const lbRef = doc(db, 'leaderboard', uid);
  try {
    const lbSnap = await getDoc(lbRef);
    if (lbSnap.exists()) {
      await deleteDoc(lbRef);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `leaderboard/${uid}`);
  }

  const cleanupSub = async (sub: 'xpEvents' | 'xpDays') => {
    const colPath = `users/${uid}/${sub}`;
    try {
      let hasMore = true;
      while (hasMore) {
        const snap = await getDocs(query(collection(db, colPath), limit(200)));
        if (snap.empty) {
          hasMore = false;
          break;
        }
        const batch = writeBatch(db);
        snap.docs.forEach((d) => batch.delete(d.ref));
        await batch.commit();
        if (snap.size < 200) hasMore = false;
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, colPath);
    }
  };

  await cleanupSub('xpEvents');
  await cleanupSub('xpDays');
}

export async function fetchUserXpAudit(
  uid: string
): Promise<{ days: AdminXpDayRow[]; events: AdminXpEventRow[] }> {
  const daysPath = `users/${uid}/xpDays`;
  const eventsPath = `users/${uid}/xpEvents`;
  try {
    const [daysSnap, eventsSnap] = await Promise.all([
      getDocs(query(collection(db, daysPath), orderBy('dhakaDate', 'desc'), limit(30))),
      getDocs(query(collection(db, eventsPath), orderBy('createdAt', 'desc'), limit(50))),
    ]);

    const days: AdminXpDayRow[] = daysSnap.docs.map((d) => {
      const data = d.data();
      return {
        dateKey: String(data.dhakaDate ?? d.id),
        checkInCount: Math.max(0, Math.round(Number(data.checkInCount) || 0)),
        plannerCount: Math.max(0, Math.round(Number(data.plannerCount) || 0)),
        exerciseCount: Math.max(0, Math.round(Number(data.exerciseCount) || 0)),
        challengeCount: Math.max(0, Math.round(Number(data.challengeCount) || 0)),
        lastXpDelta: Math.max(0, Math.round(Number(data.lastXpDelta) || 0)),
        updatedAtMs: timestampToMs(data.updatedAt),
      };
    });

    const events: AdminXpEventRow[] = eventsSnap.docs.map((d) => {
      const data = d.data();
      return {
        eventId: d.id,
        actionType: String(data.actionType ?? ''),
        actionKey: String(data.actionKey ?? ''),
        dhakaDate: String(data.dhakaDate ?? ''),
        xpAmount: Math.max(0, Math.round(Number(data.xpAmount) || 0)),
        createdAtMs: timestampToMs(data.createdAt),
      };
    });

    return { days, events };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, daysPath);
  }
}

// ===== CLOUD EVENTS CATALOG (PUBLIC READ, ADMIN-ONLY CREATE/UPDATE/DELETE) =====
export interface CloudEventRecord {
  id: string;
  title: { bn: string; en: string };
  description: { bn: string; en: string };
  category: 'health' | 'focus' | 'learning' | 'community';
  xpReward: number; // integer hundredths
  target: number;
  daysLeft: number;
  durationLabel: { bn: string; en: string };
  unit: { bn: string; en: string };
  badgeTitle: { bn: string; en: string };
  featured: boolean;
  imageUrl: string;
  createdAtMs: number | null;
  updatedAtMs: number | null;
}

export interface SaveCloudEventInput {
  id?: string;
  title: { bn: string; en: string };
  description: { bn: string; en: string };
  category: 'health' | 'focus' | 'learning' | 'community';
  xpReward: number; // integer hundredths
  target: number;
  daysLeft: number;
  durationLabel: { bn: string; en: string };
  unit: { bn: string; en: string };
  badgeTitle: { bn: string; en: string };
  featured: boolean;
  imageUrl: string;
}

export function sanitizeBannerUrl(raw: string): string {
  const trimmed = raw.trim().slice(0, 500);
  if (!trimmed) return '';
  if (/^\/src\/assets\/images\/[a-zA-Z0-9_\-.]+$/.test(trimmed)) return trimmed;
  if (/^https:\/\/[^\s]+$/.test(trimmed)) return trimmed;
  return '';
}

function clampText(raw: string, maxLen: number): string {
  return raw.trim().slice(0, maxLen);
}

export async function fetchCloudEvents(): Promise<CloudEventRecord[]> {
  const path = 'events';
  try {
    const q = query(collection(db, path), orderBy('updatedAt', 'desc'), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      const cat = String(data.category ?? 'health');
      const validCat: CloudEventRecord['category'] =
        cat === 'focus' || cat === 'learning' || cat === 'community' ? cat : 'health';
      return {
        id: d.id,
        title: {
          bn: String(data.title?.bn ?? ''),
          en: String(data.title?.en ?? ''),
        },
        description: {
          bn: String(data.description?.bn ?? ''),
          en: String(data.description?.en ?? ''),
        },
        category: validCat,
        xpReward: Math.min(100000, Math.max(0, Math.round(Number(data.xpReward) || 0))),
        target: Math.min(3650, Math.max(1, Math.round(Number(data.target) || 1))),
        daysLeft: Math.min(3650, Math.max(0, Math.round(Number(data.daysLeft) || 0))),
        durationLabel: {
          bn: String(data.durationLabel?.bn ?? ''),
          en: String(data.durationLabel?.en ?? ''),
        },
        unit: {
          bn: String(data.unit?.bn ?? ''),
          en: String(data.unit?.en ?? ''),
        },
        badgeTitle: {
          bn: String(data.badgeTitle?.bn ?? ''),
          en: String(data.badgeTitle?.en ?? ''),
        },
        featured: Boolean(data.featured),
        imageUrl: sanitizeBannerUrl(String(data.imageUrl ?? '')),
        createdAtMs: timestampToMs(data.createdAt),
        updatedAtMs: timestampToMs(data.updatedAt),
      };
    });
  } catch (error) {
    console.warn('Could not load cloud events:', error);
    return [];
  }
}

export async function adminSaveEvent(input: SaveCloudEventInput): Promise<CloudEventRecord> {
  const isUpdate = Boolean(input.id && /^[a-zA-Z0-9_-]{1,128}$/.test(input.id));
  const eventId = isUpdate
    ? input.id!
    : `evt_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const path = `events/${eventId}`;
  const ref = doc(db, 'events', eventId);

  const safeTitleBn = clampText(input.title.bn || input.title.en, 120) || 'ইভেন্ট';
  const safeTitleEn = clampText(input.title.en || input.title.bn, 120) || 'Event';
  const safeDescBn = clampText(input.description.bn || input.description.en, 500);
  const safeDescEn = clampText(input.description.en || input.description.bn, 500);
  const safeDurationBn = clampText(input.durationLabel.bn || input.durationLabel.en, 40) || '৭ দিন';
  const safeDurationEn = clampText(input.durationLabel.en || input.durationLabel.bn, 40) || '7 days';
  const safeUnitBn = clampText(input.unit.bn || input.unit.en, 30) || 'দিন';
  const safeUnitEn = clampText(input.unit.en || input.unit.bn, 30) || 'days';
  const safeBadgeBn = clampText(input.badgeTitle.bn || input.badgeTitle.en, 60);
  const safeBadgeEn = clampText(input.badgeTitle.en || input.badgeTitle.bn, 60);
  const safeXp = Math.min(100000, Math.max(0, Math.round(input.xpReward)));
  const safeTarget = Math.min(3650, Math.max(1, Math.round(input.target)));
  const safeDaysLeft = Math.min(3650, Math.max(0, Math.round(input.daysLeft)));
  const safeImageUrl = sanitizeBannerUrl(input.imageUrl);

  const basePayload = {
    title: { bn: safeTitleBn, en: safeTitleEn },
    description: { bn: safeDescBn, en: safeDescEn },
    category: input.category,
    xpReward: safeXp,
    target: safeTarget,
    daysLeft: safeDaysLeft,
    durationLabel: { bn: safeDurationBn, en: safeDurationEn },
    unit: { bn: safeUnitBn, en: safeUnitEn },
    badgeTitle: { bn: safeBadgeBn, en: safeBadgeEn },
    featured: Boolean(input.featured),
    imageUrl: safeImageUrl,
    updatedAt: serverTimestamp(),
  };

  try {
    let createdAtMs: number | null = Date.now();
    if (isUpdate) {
      const existing = await getDoc(ref);
      if (existing.exists()) {
        createdAtMs = timestampToMs(existing.data().createdAt);
        await updateDoc(ref, basePayload);
      } else {
        await setDoc(ref, { ...basePayload, createdAt: serverTimestamp() });
      }
    } else {
      await setDoc(ref, { ...basePayload, createdAt: serverTimestamp() });
    }
    return {
      id: eventId,
      title: basePayload.title,
      description: basePayload.description,
      category: basePayload.category,
      xpReward: basePayload.xpReward,
      target: basePayload.target,
      daysLeft: basePayload.daysLeft,
      durationLabel: basePayload.durationLabel,
      unit: basePayload.unit,
      badgeTitle: basePayload.badgeTitle,
      featured: basePayload.featured,
      imageUrl: basePayload.imageUrl,
      createdAtMs,
      updatedAtMs: Date.now(),
    };
  } catch (error) {
    handleFirestoreError(error, isUpdate ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function adminDeleteEvent(eventId: string): Promise<void> {
  const path = `events/${eventId}`;
  try {
    await deleteDoc(doc(db, 'events', eventId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}


