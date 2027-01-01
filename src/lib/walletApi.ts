import { auth, SyncedProgressPayload } from './firebase';
import {
  LAND_COST_POINTS,
  LEVEL_XP_STEP_HUNDREDTHS,
  MAX_GARDEN_PLOTS,
  MAX_WATERINGS_TO_GROW,
  WALLET_UNIT_VERSION,
} from '../types/app';

// Actions-only client payload: NEVER includes amounts, XP, points, coins, or personal text.
export type WalletActionPayload =
  | { action: 'checkin'; slotId: 'morning' | 'noon' | 'afternoon' | 'night' }
  | { action: 'planner_complete'; itemId: string }
  | { action: 'exercise'; entryId: string }
  | { action: 'challenge'; challengeId: string }
  | { action: 'buy_land'; plotId: string }
  | { action: 'plant_tree'; plotId: string; speciesId: string }
  | { action: 'water_tree'; plotId: string }
  | { action: 'collect_tree'; plotId: string };

export interface WalletActionResponse {
  wallet: SyncedProgressPayload;
  ledgerId: string;
  xpDelta: number;
  pointsDelta: number;
  coinsDelta: number;
}

const WORKER_BASE_URL = (
  (import.meta.env.VITE_WALLET_API_URL as string | undefined) || ''
)
  .trim()
  .replace(/\/+$/, '');

export function isWalletApiConfigured(): boolean {
  return WORKER_BASE_URL.startsWith('https://') || WORKER_BASE_URL.startsWith('http://localhost');
}

function normalizeServerWallet(raw: Record<string, unknown>, uid: string): SyncedProgressPayload {
  const totalXpEarned = Math.max(0, Math.round(Number(raw.totalXpEarned) || 0));
  const rawPlots = Array.isArray(raw.plots) ? (raw.plots as SyncedProgressPayload['plots']) : [];
  const plots = rawPlots.slice(0, MAX_GARDEN_PLOTS).map((p, idx) => ({
    id: String(p.id ?? `plot-${idx + 1}`),
    plotNumber: idx + 1,
    owned: Boolean(p.owned),
    landCostPoints: p.owned ? 0 : LAND_COST_POINTS,
    tree: p.tree
      ? {
          speciesId: String(p.tree.speciesId ?? 'tulsi'),
          waterLevel: Math.max(0, Math.min(100, Math.round(Number(p.tree.waterLevel) || 25))),
          wateringsCount: Math.max(
            0,
            Math.min(MAX_WATERINGS_TO_GROW, Math.round(Number(p.tree.wateringsCount) || 0))
          ),
          growthPoints: Math.max(0, Math.min(100, Math.round(Number(p.tree.growthPoints) || 0))),
          lastWateredDate: p.tree.lastWateredDate ? String(p.tree.lastWateredDate) : undefined,
          stage: p.tree.stage ?? 'seed',
          plantedAt: String(p.tree.plantedAt ?? ''),
        }
      : null,
  }));

  return {
    ownerId: String(raw.ownerId ?? uid),
    walletUnitVersion: WALLET_UNIT_VERSION,
    level: Math.floor(totalXpEarned / LEVEL_XP_STEP_HUNDREDTHS) + 1,
    xp: totalXpEarned % LEVEL_XP_STEP_HUNDREDTHS,
    totalXpEarned,
    points: Math.max(0, Math.round(Number(raw.points) || 0)),
    coins: Math.max(0, Math.round(Number(raw.coins) || 0)),
    streakDays: Math.max(0, Math.floor(Number(raw.streakDays) || 0)),
    activePlotId: String(raw.activePlotId ?? 'plot-1'),
    plots,
    collectedTrees: Array.isArray(raw.collectedTrees)
      ? (raw.collectedTrees as SyncedProgressPayload['collectedTrees']).slice(0, 200)
      : [],
  };
}

export async function sendWalletAction(
  payload: WalletActionPayload
): Promise<WalletActionResponse> {
  if (!isWalletApiConfigured()) {
    throw new Error('wallet_api_not_configured');
  }
  const user = auth.currentUser;
  if (!user) {
    throw new Error('not_signed_in');
  }
  const idToken = await user.getIdToken();
  const res = await fetch(`${WORKER_BASE_URL}/v1/action`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${idToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });

  const data = (await res.json().catch(() => ({}))) as {
    error?: string;
    wallet?: Record<string, unknown>;
    ledgerId?: string;
    xpDelta?: number;
    pointsDelta?: number;
    coinsDelta?: number;
  };

  if (!res.ok || !data.wallet) {
    throw new Error(data.error || `wallet_action_failed_${res.status}`);
  }

  return {
    wallet: normalizeServerWallet(data.wallet, user.uid),
    ledgerId: String(data.ledgerId ?? ''),
    xpDelta: Math.round(Number(data.xpDelta) || 0),
    pointsDelta: Math.round(Number(data.pointsDelta) || 0),
    coinsDelta: Math.round(Number(data.coinsDelta) || 0),
  };
}
