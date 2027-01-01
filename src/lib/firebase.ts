import { initializeApp } from 'firebase/app';
import {
  GoogleAuthProvider,
  createUserWithEmailAndPassword,
  getAuth,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getFirestore,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import {
  CollectedTree,
  GardenPlot,
  LAND_COST_POINTS,
  LEVEL_XP_STEP_HUNDREDTHS,
  MAX_GARDEN_PLOTS,
  MAX_WATERINGS_TO_GROW,
  WALLET_UNIT_VERSION,
} from '../types/app';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
const googleProvider = new GoogleAuthProvider();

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
  console.error('Firestore Error:', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

let connectionTested = false;
export async function testFirestoreConnection(): Promise<void> {
  if (connectionTested) return;
  connectionTested = true;
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

export interface SyncedProgressPayload {
  ownerId: string;
  walletUnitVersion: number;
  level: number;
  xp: number; // integer hundredths (0..9999)
  totalXpEarned: number; // integer hundredths
  points: number; // integer hundredths
  coins: number; // integer hundredths
  streakDays: number;
  activePlotId: string;
  plots: GardenPlot[];
  collectedTrees: CollectedTree[];
}

export interface LeaderboardEntry {
  ownerId: string;
  displayName: string;
  totalXpEarned: number; // integer hundredths
}

export async function signInWithGooglePopup() {
  return signInWithPopup(auth, googleProvider);
}

export async function signInWithEmail(email: string, password: string) {
  return signInWithEmailAndPassword(auth, email.trim(), password);
}

export async function signUpWithEmail(email: string, password: string) {
  return createUserWithEmailAndPassword(auth, email.trim(), password);
}

export async function signOutAccount() {
  return signOut(auth);
}

export async function pullProgressFromCloud(
  userId: string
): Promise<SyncedProgressPayload | null> {
  const path = `users/${userId}/sync/progress`;
  try {
    const snap = await getDoc(doc(db, 'users', userId, 'sync', 'progress'));
    if (!snap.exists()) return null;
    const data = snap.data();
    const isV2 = Number(data.walletUnitVersion) === WALLET_UNIT_VERSION;
    const scale = isV2 ? 1 : 100;
    const totalXpEarned = Math.max(0, Math.round((Number(data.totalXpEarned) || 0) * scale));
    const rawPlots = Array.isArray(data.plots) ? (data.plots as GardenPlot[]) : [];
    const normalizedPlots: GardenPlot[] = rawPlots.slice(0, MAX_GARDEN_PLOTS).map((p, idx) => ({
      id: String(p.id ?? `plot-${idx + 1}`),
      plotNumber: idx + 1,
      owned: Boolean(p.owned),
      landCostPoints: p.owned ? 0 : LAND_COST_POINTS,
      tree: p.tree
        ? {
            speciesId: String(p.tree.speciesId ?? 'tulsi'),
            waterLevel: Math.max(0, Math.min(100, Math.round(Number(p.tree.waterLevel) || 50))),
            wateringsCount: Math.max(
              0,
              Math.min(
                MAX_WATERINGS_TO_GROW,
                typeof p.tree.wateringsCount === 'number'
                  ? Math.round(p.tree.wateringsCount)
                  : Math.round(((Number(p.tree.growthPoints) || 0) / 100) * MAX_WATERINGS_TO_GROW)
              )
            ),
            growthPoints: Math.max(0, Math.min(100, Math.round(Number(p.tree.growthPoints) || 0))),
            lastWateredDate: p.tree.lastWateredDate ? String(p.tree.lastWateredDate) : undefined,
            stage: p.tree.stage ?? 'seed',
            plantedAt: String(p.tree.plantedAt ?? ''),
          }
        : null,
    }));

    return {
      ownerId: String(data.ownerId ?? userId),
      walletUnitVersion: WALLET_UNIT_VERSION,
      level: Math.floor(totalXpEarned / LEVEL_XP_STEP_HUNDREDTHS) + 1,
      xp: totalXpEarned % LEVEL_XP_STEP_HUNDREDTHS,
      totalXpEarned,
      points: Math.max(0, Math.round((Number(data.points) || 0) * scale)),
      coins: Math.max(0, Math.round((Number(data.coins) || 0) * scale)),
      streakDays: Math.max(0, Math.floor(Number(data.streakDays) || 0)),
      activePlotId: String(data.activePlotId ?? 'plot-1'),
      plots: normalizedPlots,
      collectedTrees: Array.isArray(data.collectedTrees)
        ? (data.collectedTrees as CollectedTree[]).slice(0, 200)
        : [],
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function pushProgressToCloud(
  userId: string,
  payload: Omit<SyncedProgressPayload, 'ownerId' | 'walletUnitVersion'>
): Promise<void> {
  const path = `users/${userId}/sync/progress`;
  const totalXp = Math.max(0, Math.min(100000000, Math.round(payload.totalXpEarned)));
  const sanitizedPlots = payload.plots.slice(0, MAX_GARDEN_PLOTS).map((p, idx) => ({
    id: String(p.id).slice(0, 64),
    plotNumber: idx + 1,
    owned: Boolean(p.owned),
    landCostPoints: p.owned ? 0 : LAND_COST_POINTS,
    tree: p.tree
      ? {
          speciesId: String(p.tree.speciesId).slice(0, 64),
          waterLevel: Math.max(0, Math.min(100, Math.round(p.tree.waterLevel))),
          growthPoints: Math.max(0, Math.min(100, Math.round(p.tree.growthPoints))),
          wateringsCount: Math.max(
            0,
            Math.min(MAX_WATERINGS_TO_GROW, Math.round(p.tree.wateringsCount ?? 0))
          ),
          ...(p.tree.lastWateredDate
            ? { lastWateredDate: String(p.tree.lastWateredDate).slice(0, 20) }
            : {}),
          stage: p.tree.stage,
          plantedAt: String(p.tree.plantedAt).slice(0, 20),
        }
      : null,
  }));

  const sanitizedCollected = payload.collectedTrees.slice(0, 200).map((t) => ({
    id: String(t.id).slice(0, 64),
    speciesId: String(t.speciesId).slice(0, 64),
    plantedAt: String(t.plantedAt).slice(0, 20),
    collectedAt: String(t.collectedAt).slice(0, 20),
  }));

  try {
    await setDoc(doc(db, 'users', userId, 'sync', 'progress'), {
      ownerId: userId,
      walletUnitVersion: WALLET_UNIT_VERSION,
      level: Math.max(1, Math.min(10000, Math.floor(totalXp / LEVEL_XP_STEP_HUNDREDTHS) + 1)),
      xp: Math.max(0, Math.min(9999, totalXp % LEVEL_XP_STEP_HUNDREDTHS)),
      totalXpEarned: totalXp,
      points: Math.max(0, Math.min(100000000, Math.round(payload.points))),
      coins: Math.max(0, Math.min(100000000, Math.round(payload.coins))),
      streakDays: Math.max(0, Math.min(10000, Math.floor(payload.streakDays))),
      activePlotId: String(payload.activePlotId).slice(0, 64),
      plots: sanitizedPlots,
      collectedTrees: sanitizedCollected,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function publishLeaderboardEntry(
  userId: string,
  displayName: string,
  totalXpEarned: number
): Promise<void> {
  const path = `leaderboard/${userId}`;
  const cleanName = (displayName || 'Player').trim().slice(0, 60) || 'Player';
  const safeXp = Math.max(0, Math.min(100000000, Math.round(totalXpEarned)));
  try {
    await setDoc(doc(db, 'leaderboard', userId), {
      ownerId: userId,
      displayName: cleanName,
      totalXpEarned: safeXp,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fetchLeaderboardTop(maxItems = 20): Promise<LeaderboardEntry[]> {
  const path = 'leaderboard';
  try {
    const q = query(
      collection(db, 'leaderboard'),
      orderBy('totalXpEarned', 'desc'),
      limit(Math.max(1, Math.min(50, maxItems)))
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        ownerId: String(data.ownerId ?? d.id),
        displayName: String(data.displayName ?? 'Player').slice(0, 60),
        totalXpEarned: Math.max(0, Math.round(Number(data.totalXpEarned) || 0)),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}
