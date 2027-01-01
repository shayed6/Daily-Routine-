/**
 * Daily Routine — Server-Authoritative Wallet & Garden Cloudflare Worker
 *
 * Sole writer to Firestore wallet, garden, ledger, and leaderboard collections.
 * - Verifies Firebase ID tokens (RS256) using Google's public JWKs via Web Crypto.
 * - Authenticates to Firestore REST API using a service account kept in Worker Secret
 *   (`FIREBASE_SERVICE_ACCOUNT_JSON`).
 * - Accepts ONLY actions and item IDs — NEVER amounts or personal text.
 * - Enforces Asia/Dhaka server time, daily caps, duplicate rejection, and atomic transactions.
 * - Stores XP, points, and coins as integers in hundredths (1.00 = 100).
 * - Withdrawals are permanently disabled.
 */

export interface Env {
  FIREBASE_PROJECT_ID: string;
  FIRESTORE_DATABASE_ID: string;
  ALLOWED_ORIGINS: string;
  FIREBASE_SERVICE_ACCOUNT_JSON: string; // Cloudflare Worker Secret
  ADMIN_EMAIL: string; // Cloudflare Worker Secret (never hardcode)
}

// ===== ECONOMY CONSTANTS (integer hundredths: 1.00 = 100) =====
const WALLET_UNIT_VERSION = 2;
const LEVEL_XP_STEP_HUNDREDTHS = 10000; // 100 XP per level

const CHECKIN_XP_REWARD = 50; // 0.5 XP
const CHECKIN_DAILY_CAP = 4;
const PLANNER_XP_REWARD = 25; // 0.25 XP
const PLANNER_DAILY_CAP = 10; // task + routine + schedule + reminder total
const EXERCISE_XP_REWARD = 50; // 0.5 XP
const EXERCISE_DAILY_CAP = 1;
const CHALLENGE_XP_REWARD = 50; // 0.5 XP
const CHALLENGE_DAILY_CAP = 1;

const MAX_GARDEN_PLOTS = 4;
const LAND_COST_POINTS = 5000; // 50 points
const WATER_COST_POINTS = 500; // 5 points
const WATER_COIN_REWARD = 250; // 2.5 coins = 50% of points spent
const MAX_WATERINGS_TO_GROW = 7;

const TREE_PRICES_POINTS: Record<string, number> = {
  tulsi: 2000, // 20 points
  ficus: 3000, // 30 points
  olive: 4500, // 45 points
  jasmine: 6000, // 60 points
};

const CHECKIN_WINDOWS: Record<string, { startHour: number; endHour: number }> = {
  morning: { startHour: 5, endHour: 10 },
  noon: { startHour: 11, endHour: 13 },
  afternoon: { startHour: 14, endHour: 18 },
  night: { startHour: 19, endHour: 23 },
};

const VALID_PLOT_IDS = new Set(['plot-1', 'plot-2', 'plot-3', 'plot-4']);
const VALID_ID_RE = /^[a-zA-Z0-9_-]{1,64}$/;
const VALID_UID_RE = /^[a-zA-Z0-9_-]{1,128}$/;

// ===== IN-MEMORY CACHES =====
interface JwkKey {
  kid: string;
  kty: string;
  alg?: string;
  n: string;
  e: string;
}

let cachedJwks: { keys: Map<string, CryptoKey>; expiresAt: number } | null = null;
let cachedAccessToken: { token: string; expiresAt: number; clientEmail: string } | null = null;

// ===== HELPERS: BASE64URL & TIME =====
function base64UrlToBytes(input: string): Uint8Array<ArrayBuffer> {
  const unpadded = input.replace(/-/g, '+').replace(/_/g, '/').replace(/=+$/, '');
  const padded = unpadded.padEnd(Math.ceil(unpadded.length / 4) * 4, '=');
  const binary = atob(padded);
  const buffer = new ArrayBuffer(binary.length);
  const out = new Uint8Array(buffer);
  for (let i = 0; i < binary.length; i++) out[i] = binary.charCodeAt(i);
  return out;
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function jsonToBase64Url(obj: unknown): string {
  return bytesToBase64Url(new TextEncoder().encode(JSON.stringify(obj)));
}

function pemToArrayBuffer(pem: string): ArrayBuffer {
  const cleaned = pem
    .replace(/-----BEGIN PRIVATE KEY-----/g, '')
    .replace(/-----END PRIVATE KEY-----/g, '')
    .replace(/\\n/g, '')
    .replace(/\s+/g, '');
  const bytes = base64UrlToBytes(cleaned.replace(/\+/g, '-').replace(/\//g, '_'));
  return bytes.buffer;
}

function getDhakaNow(): { dateISO: string; hour: number; isoTimestamp: string } {
  const now = new Date();
  const dateParts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Dhaka',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);
  const y = dateParts.find((p) => p.type === 'year')?.value ?? '1970';
  const m = dateParts.find((p) => p.type === 'month')?.value ?? '01';
  const d = dateParts.find((p) => p.type === 'day')?.value ?? '01';

  const hourStr = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Dhaka',
    hour: '2-digit',
    hour12: false,
  }).format(now);
  const hour = parseInt(hourStr, 10) % 24;

  return {
    dateISO: `${y}-${m}-${d}`,
    hour,
    isoTimestamp: now.toISOString(),
  };
}

// ===== CORS =====
function getAllowedOrigin(request: Request, env: Env): string | null {
  const origin = request.headers.get('Origin');
  if (!origin) return null;
  const allowlist = (env.ALLOWED_ORIGINS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  return allowlist.includes(origin) ? origin : null;
}

function jsonResponse(
  body: unknown,
  status: number,
  allowedOrigin: string | null
): Response {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'Cache-Control': 'no-store',
    Vary: 'Origin',
  };
  if (allowedOrigin) {
    headers['Access-Control-Allow-Origin'] = allowedOrigin;
    headers['Access-Control-Allow-Headers'] = 'Authorization, Content-Type';
    headers['Access-Control-Allow-Methods'] = 'GET, POST, OPTIONS';
  }
  return new Response(JSON.stringify(body), { status, headers });
}

// ===== FIREBASE ID TOKEN VERIFICATION (RS256) =====
async function getFirebasePublicKey(kid: string): Promise<CryptoKey | null> {
  const now = Date.now();
  if (!cachedJwks || now >= cachedJwks.expiresAt) {
    const res = await fetch(
      'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com'
    );
    if (!res.ok) throw new Error('failed_to_fetch_jwks');
    const cacheControl = res.headers.get('Cache-Control') || '';
    const maxAgeMatch = cacheControl.match(/max-age=(\d+)/);
    const ttlMs = maxAgeMatch ? Math.min(3600, parseInt(maxAgeMatch[1], 10)) * 1000 : 1800 * 1000;
    const data = (await res.json()) as { keys: JwkKey[] };
    const keyMap = new Map<string, CryptoKey>();
    for (const jwk of data.keys || []) {
      if (jwk.kid && jwk.kty === 'RSA') {
        const cryptoKey = await crypto.subtle.importKey(
          'jwk',
          { kty: 'RSA', n: jwk.n, e: jwk.e, alg: 'RS256', ext: true },
          { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
          false,
          ['verify']
        );
        keyMap.set(jwk.kid, cryptoKey);
      }
    }
    cachedJwks = { keys: keyMap, expiresAt: now + ttlMs };
  }
  return cachedJwks.keys.get(kid) ?? null;
}

interface VerifiedAuthUser {
  uid: string;
  displayName: string;
  email: string;
  emailVerified: boolean;
}

function timingSafeEqualStr(a: string, b: string): boolean {
  const enc = new TextEncoder();
  const aBytes = enc.encode(a);
  const bBytes = enc.encode(b);
  const maxLen = Math.max(aBytes.length, bBytes.length);
  let diff = aBytes.length ^ bBytes.length;
  for (let i = 0; i < maxLen; i++) {
    diff |= (aBytes[i] ?? 0) ^ (bBytes[i] ?? 0);
  }
  return diff === 0;
}

function assertAdmin(user: VerifiedAuthUser, env: Env): void {
  const configuredEmail =
    typeof env.ADMIN_EMAIL === 'string' ? env.ADMIN_EMAIL.trim().toLowerCase() : '';
  if (!configuredEmail) {
    throw new Error('admin_forbidden');
  }
  if (user.emailVerified !== true || !user.email) {
    throw new Error('admin_forbidden');
  }
  if (!timingSafeEqualStr(user.email, configuredEmail)) {
    throw new Error('admin_forbidden');
  }
}

async function verifyFirebaseIdToken(
  request: Request,
  projectId: string
): Promise<VerifiedAuthUser> {
  const authHeader = request.headers.get('Authorization') || '';
  if (!authHeader.startsWith('Bearer ')) throw new Error('missing_auth_token');
  const token = authHeader.slice(7).trim();
  const parts = token.split('.');
  if (parts.length !== 3) throw new Error('invalid_token_format');

  const [headerB64, payloadB64, sigB64] = parts;
  const header = JSON.parse(new TextDecoder().decode(base64UrlToBytes(headerB64))) as {
    alg?: string;
    kid?: string;
  };
  if (header.alg !== 'RS256' || !header.kid) throw new Error('invalid_token_header');

  const key = await getFirebasePublicKey(header.kid);
  if (!key) throw new Error('unknown_signing_key');

  const signingInput = new TextEncoder().encode(`${headerB64}.${payloadB64}`);
  const signature = base64UrlToBytes(sigB64);
  const validSig = await crypto.subtle.verify(
    'RSASSA-PKCS1-v1_5',
    key,
    signature,
    signingInput
  );
  if (!validSig) throw new Error('invalid_token_signature');

  const payload = JSON.parse(new TextDecoder().decode(base64UrlToBytes(payloadB64))) as {
    aud?: string;
    iss?: string;
    sub?: string;
    exp?: number;
    iat?: number;
    auth_time?: number;
    name?: string;
    email?: string;
    email_verified?: boolean;
  };

  const nowSec = Math.floor(Date.now() / 1000);
  if (payload.aud !== projectId) throw new Error('invalid_audience');
  if (payload.iss !== `https://securetoken.google.com/${projectId}`) {
    throw new Error('invalid_issuer');
  }
  if (!payload.exp || payload.exp <= nowSec) throw new Error('token_expired');
  if (!payload.iat || payload.iat > nowSec + 60) throw new Error('invalid_iat');
  if (!payload.auth_time || payload.auth_time > nowSec + 60) throw new Error('invalid_auth_time');
  if (!payload.sub || !VALID_UID_RE.test(payload.sub)) throw new Error('invalid_uid');

  const rawName = typeof payload.name === 'string' ? payload.name.trim() : '';
  const displayName = rawName.slice(0, 60) || 'Player';
  const email = typeof payload.email === 'string' ? payload.email.trim().toLowerCase() : '';
  const emailVerified = payload.email_verified === true;

  return { uid: payload.sub, displayName, email, emailVerified };
}

// ===== SERVICE ACCOUNT OAUTH2 ACCESS TOKEN =====
interface ServiceAccountCreds {
  client_email: string;
  private_key: string;
  token_uri?: string;
}

async function getServiceAccountAccessToken(env: Env): Promise<string> {
  if (!env.FIREBASE_SERVICE_ACCOUNT_JSON) {
    throw new Error('missing_service_account_secret');
  }
  const sa = JSON.parse(env.FIREBASE_SERVICE_ACCOUNT_JSON) as ServiceAccountCreds;
  const now = Date.now();
  if (
    cachedAccessToken &&
    cachedAccessToken.clientEmail === sa.client_email &&
    now < cachedAccessToken.expiresAt
  ) {
    return cachedAccessToken.token;
  }

  const nowSec = Math.floor(now / 1000);
  const tokenUri = sa.token_uri || 'https://oauth2.googleapis.com/token';
  const headerB64 = jsonToBase64Url({ alg: 'RS256', typ: 'JWT' });
  const claimB64 = jsonToBase64Url({
    iss: sa.client_email,
    scope: 'https://www.googleapis.com/auth/datastore',
    aud: tokenUri,
    iat: nowSec,
    exp: nowSec + 3600,
  });

  const key = await crypto.subtle.importKey(
    'pkcs8',
    pemToArrayBuffer(sa.private_key),
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sigBuf = await crypto.subtle.sign(
    'RSASSA-PKCS1-v1_5',
    key,
    new TextEncoder().encode(`${headerB64}.${claimB64}`)
  );
  const jwt = `${headerB64}.${claimB64}.${bytesToBase64Url(new Uint8Array(sigBuf))}`;

  const tokenRes = await fetch(tokenUri, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion: jwt,
    }),
  });
  if (!tokenRes.ok) throw new Error('service_account_oauth_failed');
  const tokenData = (await tokenRes.json()) as { access_token: string; expires_in?: number };
  const ttlMs = Math.max(60, (tokenData.expires_in ?? 3600) - 300) * 1000;
  cachedAccessToken = {
    token: tokenData.access_token,
    expiresAt: now + ttlMs,
    clientEmail: sa.client_email,
  };
  return tokenData.access_token;
}

// ===== FIRESTORE REST VALUE CODEC =====
type FsValue =
  | { nullValue: null }
  | { booleanValue: boolean }
  | { integerValue: string }
  | { doubleValue: number }
  | { stringValue: string }
  | { timestampValue: string }
  | { arrayValue: { values?: FsValue[] } }
  | { mapValue: { fields?: Record<string, FsValue> } };

function toFsValue(val: unknown): FsValue {
  if (val === null || val === undefined) return { nullValue: null };
  if (typeof val === 'boolean') return { booleanValue: val };
  if (typeof val === 'number') return { integerValue: String(Math.round(val)) };
  if (typeof val === 'string') return { stringValue: val };
  if (Array.isArray(val)) return { arrayValue: { values: val.map(toFsValue) } };
  if (typeof val === 'object') {
    const fields: Record<string, FsValue> = {};
    for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
      if (v !== undefined) fields[k] = toFsValue(v);
    }
    return { mapValue: { fields } };
  }
  return { nullValue: null };
}

function fromFsValue(v?: FsValue): unknown {
  if (!v) return undefined;
  if ('nullValue' in v) return null;
  if ('booleanValue' in v) return v.booleanValue;
  if ('integerValue' in v) return parseInt(v.integerValue, 10);
  if ('doubleValue' in v) return v.doubleValue;
  if ('stringValue' in v) return v.stringValue;
  if ('timestampValue' in v) return v.timestampValue;
  if ('arrayValue' in v) return (v.arrayValue.values || []).map(fromFsValue);
  if ('mapValue' in v) {
    const out: Record<string, unknown> = {};
    for (const [k, inner] of Object.entries(v.mapValue.fields || {})) {
      out[k] = fromFsValue(inner);
    }
    return out;
  }
  return undefined;
}

function fromFsDoc(fields?: Record<string, FsValue>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  if (!fields) return out;
  for (const [k, v] of Object.entries(fields)) {
    out[k] = fromFsValue(v);
  }
  return out;
}

function toFsFields(obj: Record<string, unknown>): Record<string, FsValue> {
  const fields: Record<string, FsValue> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) fields[k] = toFsValue(v);
  }
  return fields;
}

// ===== WALLET STATE TYPES =====
type TreeStage = 'seed' | 'sprout' | 'sapling' | 'blooming' | 'grown';

interface PlotState {
  id: string;
  plotNumber: number;
  owned: boolean;
  landCostPoints: number;
  tree: {
    speciesId: string;
    waterLevel: number;
    growthPoints: number;
    wateringsCount: number;
    lastWateredDate?: string;
    stage: TreeStage;
    plantedAt: string;
  } | null;
}

interface CollectedTreeState {
  id: string;
  speciesId: string;
  plantedAt: string;
  collectedAt: string;
}

interface DailyRewardState {
  date: string;
  checkInSlots: string[];
  plannerItemIds: string[];
  exerciseCount: number;
  challengeCount: number;
}

interface WalletDoc {
  ownerId: string;
  walletUnitVersion: number;
  level: number;
  xp: number;
  totalXpEarned: number;
  points: number;
  coins: number;
  streakDays: number;
  activePlotId: string;
  plots: PlotState[];
  collectedTrees: CollectedTreeState[];
  dailyRewards: DailyRewardState;
  withdrawalsEnabled: false;
}

function computeTreeStage(waterings: number): TreeStage {
  if (waterings >= MAX_WATERINGS_TO_GROW) return 'grown';
  if (waterings >= 5) return 'blooming';
  if (waterings >= 3) return 'sapling';
  if (waterings >= 1) return 'sprout';
  return 'seed';
}

function createDefaultWallet(uid: string, dateISO: string): WalletDoc {
  return {
    ownerId: uid,
    walletUnitVersion: WALLET_UNIT_VERSION,
    level: 1,
    xp: 0,
    totalXpEarned: 0,
    points: 0,
    coins: 0,
    streakDays: 0,
    activePlotId: 'plot-1',
    plots: [
      { id: 'plot-1', plotNumber: 1, owned: true, landCostPoints: 0, tree: null },
      { id: 'plot-2', plotNumber: 2, owned: true, landCostPoints: 0, tree: null },
      { id: 'plot-3', plotNumber: 3, owned: false, landCostPoints: LAND_COST_POINTS, tree: null },
      { id: 'plot-4', plotNumber: 4, owned: false, landCostPoints: LAND_COST_POINTS, tree: null },
    ],
    collectedTrees: [],
    dailyRewards: {
      date: dateISO,
      checkInSlots: [],
      plannerItemIds: [],
      exerciseCount: 0,
      challengeCount: 0,
    },
    withdrawalsEnabled: false,
  };
}

function normalizeWallet(raw: Record<string, unknown> | null, uid: string, dateISO: string): WalletDoc {
  if (!raw) return createDefaultWallet(uid, dateISO);
  const totalXpEarned = Math.max(0, Math.round(Number(raw.totalXpEarned) || 0));
  const points = Math.max(0, Math.round(Number(raw.points) || 0));
  const coins = Math.max(0, Math.round(Number(raw.coins) || 0));
  const rawPlots = Array.isArray(raw.plots) ? (raw.plots as PlotState[]) : [];
  const plots: PlotState[] = [1, 2, 3, 4].map((num) => {
    const found = rawPlots.find((p) => p.id === `plot-${num}` || p.plotNumber === num);
    const owned = found ? Boolean(found.owned) : num <= 2;
    const rawTree = found?.tree;
    const wateringsCount = rawTree
      ? Math.max(0, Math.min(MAX_WATERINGS_TO_GROW, Math.round(Number(rawTree.wateringsCount) || 0)))
      : 0;
    return {
      id: `plot-${num}`,
      plotNumber: num,
      owned,
      landCostPoints: owned ? 0 : LAND_COST_POINTS,
      tree: rawTree
        ? {
            speciesId: String(rawTree.speciesId || 'tulsi'),
            waterLevel: Math.max(0, Math.min(100, Math.round(Number(rawTree.waterLevel) || 25))),
            growthPoints: Math.min(100, Math.round((wateringsCount / MAX_WATERINGS_TO_GROW) * 100)),
            wateringsCount,
            ...(rawTree.lastWateredDate ? { lastWateredDate: String(rawTree.lastWateredDate) } : {}),
            stage: computeTreeStage(wateringsCount),
            plantedAt: String(rawTree.plantedAt || dateISO),
          }
        : null,
    };
  });

  const rawDaily = (raw.dailyRewards as Partial<DailyRewardState> | undefined) ?? {};
  const dailyRewards: DailyRewardState =
    rawDaily.date === dateISO
      ? {
          date: dateISO,
          checkInSlots: Array.isArray(rawDaily.checkInSlots) ? rawDaily.checkInSlots.map(String) : [],
          plannerItemIds: Array.isArray(rawDaily.plannerItemIds)
            ? rawDaily.plannerItemIds.map(String)
            : [],
          exerciseCount: Math.max(0, Math.round(Number(rawDaily.exerciseCount) || 0)),
          challengeCount: Math.max(0, Math.round(Number(rawDaily.challengeCount) || 0)),
        }
      : {
          date: dateISO,
          checkInSlots: [],
          plannerItemIds: [],
          exerciseCount: 0,
          challengeCount: 0,
        };

  return {
    ownerId: uid,
    walletUnitVersion: WALLET_UNIT_VERSION,
    level: Math.floor(totalXpEarned / LEVEL_XP_STEP_HUNDREDTHS) + 1,
    xp: totalXpEarned % LEVEL_XP_STEP_HUNDREDTHS,
    totalXpEarned,
    points,
    coins,
    streakDays: Math.max(0, Math.round(Number(raw.streakDays) || 0)),
    activePlotId: VALID_PLOT_IDS.has(String(raw.activePlotId)) ? String(raw.activePlotId) : 'plot-1',
    plots,
    collectedTrees: Array.isArray(raw.collectedTrees)
      ? (raw.collectedTrees as CollectedTreeState[]).slice(0, 200)
      : [],
    dailyRewards,
    withdrawalsEnabled: false,
  };
}

// ===== STRICT ACTION PARSER (rejects amounts, personal text, unknown keys) =====
type ParsedAction =
  | { action: 'checkin'; slotId: string }
  | { action: 'planner_complete'; itemId: string }
  | { action: 'exercise'; entryId: string }
  | { action: 'challenge'; challengeId: string }
  | { action: 'buy_land'; plotId: string }
  | { action: 'plant_tree'; plotId: string; speciesId: string }
  | { action: 'water_tree'; plotId: string }
  | { action: 'collect_tree'; plotId: string };

function hasOnlyKeys(obj: Record<string, unknown>, allowed: string[]): boolean {
  const keys = Object.keys(obj);
  return keys.every((k) => allowed.includes(k));
}

function parseActionPayload(body: unknown): ParsedAction {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new Error('invalid_payload');
  }
  const rec = body as Record<string, unknown>;
  const action = rec.action;

  if (action === 'checkin') {
    if (!hasOnlyKeys(rec, ['action', 'slotId'])) throw new Error('unexpected_fields');
    if (typeof rec.slotId !== 'string' || !CHECKIN_WINDOWS[rec.slotId]) {
      throw new Error('invalid_slot_id');
    }
    return { action, slotId: rec.slotId };
  }

  if (action === 'planner_complete') {
    if (!hasOnlyKeys(rec, ['action', 'itemId'])) throw new Error('unexpected_fields');
    if (typeof rec.itemId !== 'string' || !VALID_ID_RE.test(rec.itemId)) {
      throw new Error('invalid_item_id');
    }
    return { action, itemId: rec.itemId };
  }

  if (action === 'exercise') {
    if (!hasOnlyKeys(rec, ['action', 'entryId'])) throw new Error('unexpected_fields');
    if (typeof rec.entryId !== 'string' || !VALID_ID_RE.test(rec.entryId)) {
      throw new Error('invalid_entry_id');
    }
    return { action, entryId: rec.entryId };
  }

  if (action === 'challenge') {
    if (!hasOnlyKeys(rec, ['action', 'challengeId'])) throw new Error('unexpected_fields');
    if (typeof rec.challengeId !== 'string' || !VALID_ID_RE.test(rec.challengeId)) {
      throw new Error('invalid_challenge_id');
    }
    return { action, challengeId: rec.challengeId };
  }

  if (action === 'buy_land' || action === 'water_tree' || action === 'collect_tree') {
    if (!hasOnlyKeys(rec, ['action', 'plotId'])) throw new Error('unexpected_fields');
    if (typeof rec.plotId !== 'string' || !VALID_PLOT_IDS.has(rec.plotId)) {
      throw new Error('invalid_plot_id');
    }
    return { action, plotId: rec.plotId };
  }

  if (action === 'plant_tree') {
    if (!hasOnlyKeys(rec, ['action', 'plotId', 'speciesId'])) throw new Error('unexpected_fields');
    if (typeof rec.plotId !== 'string' || !VALID_PLOT_IDS.has(rec.plotId)) {
      throw new Error('invalid_plot_id');
    }
    if (typeof rec.speciesId !== 'string' || TREE_PRICES_POINTS[rec.speciesId] === undefined) {
      throw new Error('invalid_species_id');
    }
    return { action, plotId: rec.plotId, speciesId: rec.speciesId };
  }

  throw new Error('unsupported_action');
}

// ===== ATOMIC FIRESTORE TRANSACTION EXECUTION =====
function dbRoot(env: Env): string {
  return `projects/${env.FIREBASE_PROJECT_ID}/databases/${env.FIRESTORE_DATABASE_ID}/documents`;
}

function apiBase(env: Env): string {
  return `https://firestore.googleapis.com/v1/${dbRoot(env)}`;
}

async function runWalletActionTransaction(
  env: Env,
  user: VerifiedAuthUser,
  cmd: ParsedAction,
  attempt = 0
): Promise<{ wallet: WalletDoc; ledgerId: string; xpDelta: number; pointsDelta: number; coinsDelta: number }> {
  const accessToken = await getServiceAccountAccessToken(env);
  const base = apiBase(env);
  const root = dbRoot(env);
  const dhaka = getDhakaNow();

  // 1. Begin Firestore transaction
  const beginRes = await fetch(`${base}:beginTransaction`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ options: { readWrite: {} } }),
  });
  if (!beginRes.ok) throw new Error('begin_transaction_failed');
  const { transaction } = (await beginRes.json()) as { transaction: string };

  // Deterministic idempotency ledger ID for duplicate rejection
  let refId = '';
  let ledgerId = '';
  if (cmd.action === 'checkin') {
    refId = cmd.slotId;
    ledgerId = `checkin_${dhaka.dateISO}_${cmd.slotId}`;
  } else if (cmd.action === 'planner_complete') {
    refId = cmd.itemId;
    ledgerId = `planner_${dhaka.dateISO}_${cmd.itemId}`;
  } else if (cmd.action === 'exercise') {
    refId = cmd.entryId;
    ledgerId = `exercise_${dhaka.dateISO}_${cmd.entryId}`;
  } else if (cmd.action === 'challenge') {
    refId = cmd.challengeId;
    ledgerId = `challenge_${dhaka.dateISO}_${cmd.challengeId}`;
  } else if (cmd.action === 'buy_land') {
    refId = cmd.plotId;
    ledgerId = `buyland_${cmd.plotId}`;
  } else if (cmd.action === 'plant_tree') {
    refId = `${cmd.plotId}_${cmd.speciesId}`;
    ledgerId = `plant_${cmd.plotId}_${crypto.randomUUID().slice(0, 12)}`;
  } else if (cmd.action === 'water_tree') {
    refId = cmd.plotId;
    ledgerId = `water_${dhaka.dateISO}_${cmd.plotId}`;
  } else if (cmd.action === 'collect_tree') {
    refId = cmd.plotId;
    ledgerId = `collect_${cmd.plotId}_${crypto.randomUUID().slice(0, 12)}`;
  }

  const walletPath = `${root}/users/${user.uid}/sync/progress`;
  const ledgerPath = `${root}/users/${user.uid}/ledger/${ledgerId}`;
  const leaderboardPath = `${root}/leaderboard/${user.uid}`;

  // 2. Read wallet + idempotency ledger doc inside transaction
  const getRes = await fetch(`${base}:batchGet`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      documents: [walletPath, ledgerPath],
      transaction,
    }),
  });
  if (!getRes.ok) throw new Error('batch_get_failed');
  const getResults = (await getRes.json()) as Array<{
    found?: { name: string; fields?: Record<string, FsValue> };
    missing?: string;
  }>;

  const walletDocRes = getResults.find((r) => r.found?.name === walletPath)?.found;
  const ledgerExists = getResults.some((r) => r.found?.name === ledgerPath);

  if (ledgerExists) {
    // Release transaction cleanly by rolling back
    await fetch(`${base}:rollback`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ transaction }),
    });
    throw new Error('duplicate_action');
  }

  const wallet = normalizeWallet(walletDocRes ? fromFsDoc(walletDocRes.fields) : null, user.uid, dhaka.dateISO);

  let xpDelta = 0;
  let pointsDelta = 0;
  let coinsDelta = 0;
  let updateLeaderboard = false;

  const applyXpGain = (gain: number) => {
    const prevTotal = wallet.totalXpEarned;
    const nextTotal = prevTotal + gain;
    const ptsGained = Math.floor(nextTotal / 4) - Math.floor(prevTotal / 4);
    wallet.totalXpEarned = nextTotal;
    wallet.level = Math.floor(nextTotal / LEVEL_XP_STEP_HUNDREDTHS) + 1;
    wallet.xp = nextTotal % LEVEL_XP_STEP_HUNDREDTHS;
    wallet.points += ptsGained;
    xpDelta += gain;
    pointsDelta += ptsGained;
    updateLeaderboard = true;
  };

  // 3. Apply strictly server-validated rules
  try {
    if (cmd.action === 'checkin') {
      const win = CHECKIN_WINDOWS[cmd.slotId];
      if (dhaka.hour < win.startHour || dhaka.hour > win.endHour) {
        throw new Error('outside_checkin_window');
      }
      if (
        wallet.dailyRewards.checkInSlots.includes(cmd.slotId) ||
        wallet.dailyRewards.checkInSlots.length >= CHECKIN_DAILY_CAP
      ) {
        throw new Error('duplicate_or_daily_cap_reached');
      }
      wallet.dailyRewards.checkInSlots.push(cmd.slotId);
      applyXpGain(CHECKIN_XP_REWARD);
    } else if (cmd.action === 'planner_complete') {
      if (wallet.dailyRewards.plannerItemIds.includes(cmd.itemId)) {
        throw new Error('duplicate_action');
      }
      if (wallet.dailyRewards.plannerItemIds.length >= PLANNER_DAILY_CAP) {
        throw new Error('daily_cap_reached');
      }
      wallet.dailyRewards.plannerItemIds.push(cmd.itemId);
      applyXpGain(PLANNER_XP_REWARD);
    } else if (cmd.action === 'exercise') {
      if (wallet.dailyRewards.exerciseCount >= EXERCISE_DAILY_CAP) {
        throw new Error('daily_cap_reached');
      }
      wallet.dailyRewards.exerciseCount += 1;
      applyXpGain(EXERCISE_XP_REWARD);
    } else if (cmd.action === 'challenge') {
      if (wallet.dailyRewards.challengeCount >= CHALLENGE_DAILY_CAP) {
        throw new Error('daily_cap_reached');
      }
      wallet.dailyRewards.challengeCount += 1;
      applyXpGain(CHALLENGE_XP_REWARD);
    } else if (cmd.action === 'buy_land') {
      const plot = wallet.plots.find((p) => p.id === cmd.plotId);
      if (!plot || plot.owned) throw new Error('land_already_owned');
      if (wallet.plots.filter((p) => p.owned).length >= MAX_GARDEN_PLOTS) {
        throw new Error('max_land_reached');
      }
      if (wallet.points < LAND_COST_POINTS) throw new Error('insufficient_points');
      wallet.points -= LAND_COST_POINTS;
      pointsDelta = -LAND_COST_POINTS;
      plot.owned = true;
      plot.landCostPoints = 0;
      wallet.activePlotId = plot.id;
    } else if (cmd.action === 'plant_tree') {
      const plot = wallet.plots.find((p) => p.id === cmd.plotId);
      if (!plot || !plot.owned || plot.tree) throw new Error('plot_unavailable');
      const cost = TREE_PRICES_POINTS[cmd.speciesId];
      if (wallet.points < cost) throw new Error('insufficient_points');
      wallet.points -= cost;
      pointsDelta = -cost;
      plot.tree = {
        speciesId: cmd.speciesId,
        waterLevel: 25,
        growthPoints: 0,
        wateringsCount: 0,
        stage: 'seed',
        plantedAt: dhaka.dateISO,
      };
      wallet.activePlotId = plot.id;
    } else if (cmd.action === 'water_tree') {
      const plot = wallet.plots.find((p) => p.id === cmd.plotId);
      if (!plot || !plot.owned || !plot.tree) throw new Error('no_tree_on_plot');
      if (plot.tree.wateringsCount >= MAX_WATERINGS_TO_GROW) throw new Error('tree_already_grown');
      if (plot.tree.lastWateredDate === dhaka.dateISO) throw new Error('already_watered_today');
      if (wallet.points < WATER_COST_POINTS) throw new Error('insufficient_points');

      wallet.points -= WATER_COST_POINTS;
      pointsDelta = -WATER_COST_POINTS;
      wallet.coins += WATER_COIN_REWARD;
      coinsDelta = WATER_COIN_REWARD;

      const nextWaterings = plot.tree.wateringsCount + 1;
      plot.tree.wateringsCount = nextWaterings;
      plot.tree.growthPoints = Math.min(100, Math.round((nextWaterings / MAX_WATERINGS_TO_GROW) * 100));
      plot.tree.waterLevel = Math.min(100, Math.round(25 + (nextWaterings / MAX_WATERINGS_TO_GROW) * 75));
      plot.tree.lastWateredDate = dhaka.dateISO;
      plot.tree.stage = computeTreeStage(nextWaterings);
    } else if (cmd.action === 'collect_tree') {
      const plot = wallet.plots.find((p) => p.id === cmd.plotId);
      if (!plot || !plot.owned || !plot.tree) throw new Error('no_tree_on_plot');
      if (plot.tree.wateringsCount < MAX_WATERINGS_TO_GROW) throw new Error('tree_not_grown');

      wallet.collectedTrees = [
        {
          id: `col_${Date.now()}_${plot.id}`,
          speciesId: plot.tree.speciesId,
          plantedAt: plot.tree.plantedAt,
          collectedAt: dhaka.dateISO,
        },
        ...wallet.collectedTrees,
      ].slice(0, 200);
      plot.tree = null;
      // Explicitly 0 coins and 0 XP from moving grown trees
    }
  } catch (ruleError) {
    await fetch(`${base}:rollback`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ transaction }),
    });
    throw ruleError;
  }

  // 4. Atomic commit: wallet + immutable ledger (+ leaderboard when XP changed)
  const writes: Array<Record<string, unknown>> = [
    {
      update: {
        name: walletPath,
        fields: {
          ...toFsFields({
            ownerId: wallet.ownerId,
            walletUnitVersion: wallet.walletUnitVersion,
            level: wallet.level,
            xp: wallet.xp,
            totalXpEarned: wallet.totalXpEarned,
            points: wallet.points,
            coins: wallet.coins,
            streakDays: wallet.streakDays,
            activePlotId: wallet.activePlotId,
            plots: wallet.plots,
            collectedTrees: wallet.collectedTrees,
            dailyRewards: wallet.dailyRewards,
            withdrawalsEnabled: false,
          }),
          updatedAt: { timestampValue: dhaka.isoTimestamp },
        },
      },
    },
    {
      currentDocument: { exists: false },
      update: {
        name: ledgerPath,
        fields: {
          ...toFsFields({
            ownerId: user.uid,
            action: cmd.action,
            refId,
            dhakaDate: dhaka.dateISO,
            xpDelta,
            pointsDelta,
            coinsDelta,
            balanceAfterXp: wallet.totalXpEarned,
            balanceAfterPoints: wallet.points,
            balanceAfterCoins: wallet.coins,
          }),
          createdAt: { timestampValue: dhaka.isoTimestamp },
        },
      },
    },
  ];

  if (updateLeaderboard) {
    writes.push({
      update: {
        name: leaderboardPath,
        fields: {
          ...toFsFields({
            ownerId: user.uid,
            displayName: user.displayName,
            totalXpEarned: wallet.totalXpEarned,
          }),
          updatedAt: { timestampValue: dhaka.isoTimestamp },
        },
      },
    });
  }

  const commitRes = await fetch(`${base}:commit`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ transaction, writes }),
  });

  if (commitRes.status === 409 && attempt < 2) {
    return runWalletActionTransaction(env, user, cmd, attempt + 1);
  }
  if (!commitRes.ok) {
    throw new Error('commit_failed');
  }

  return { wallet, ledgerId, xpDelta, pointsDelta, coinsDelta };
}

async function handleGetWallet(env: Env, user: VerifiedAuthUser): Promise<WalletDoc> {
  const accessToken = await getServiceAccountAccessToken(env);
  const dhaka = getDhakaNow();
  const res = await fetch(`${apiBase(env)}/users/${user.uid}/sync/progress`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (res.status === 404) return createDefaultWallet(user.uid, dhaka.dateISO);
  if (!res.ok) throw new Error('wallet_read_failed');
  const docData = (await res.json()) as { fields?: Record<string, FsValue> };
  return normalizeWallet(fromFsDoc(docData.fields), user.uid, dhaka.dateISO);
}

async function handleGetLeaderboard(env: Env): Promise<Array<{ ownerId: string; displayName: string; totalXpEarned: number }>> {
  const accessToken = await getServiceAccountAccessToken(env);
  const res = await fetch(`${apiBase(env)}:runQuery`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      structuredQuery: {
        from: [{ collectionId: 'leaderboard' }],
        orderBy: [{ field: { fieldPath: 'totalXpEarned' }, direction: 'DESCENDING' }],
        limit: 20,
      },
    }),
  });
  if (!res.ok) throw new Error('leaderboard_read_failed');
  const rows = (await res.json()) as Array<{ document?: { fields?: Record<string, FsValue> } }>;
  return rows
    .filter((r) => r.document?.fields)
    .map((r) => {
      const data = fromFsDoc(r.document!.fields);
      return {
        ownerId: String(data.ownerId ?? ''),
        displayName: String(data.displayName ?? 'Player').slice(0, 60),
        totalXpEarned: Math.max(0, Math.round(Number(data.totalXpEarned) || 0)),
      };
    });
}

// ===== MAIN WORKER HANDLER =====
export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const allowedOrigin = getAllowedOrigin(request, env);
    const url = new URL(request.url);

    if (request.method === 'OPTIONS') {
      return new Response(null, {
        status: allowedOrigin ? 204 : 403,
        headers: allowedOrigin
          ? {
              'Access-Control-Allow-Origin': allowedOrigin,
              'Access-Control-Allow-Headers': 'Authorization, Content-Type',
              'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
              Vary: 'Origin',
            }
          : undefined,
      });
    }

    if (url.pathname === '/v1/health' && request.method === 'GET') {
      return jsonResponse({ ok: true, timezone: 'Asia/Dhaka', withdrawalsEnabled: false }, 200, allowedOrigin);
    }

    if (url.pathname === '/v1/withdraw') {
      return jsonResponse({ error: 'withdrawals_disabled' }, 403, allowedOrigin);
    }

    // Require verified Firebase ID token for all wallet & leaderboard routes
    let user: VerifiedAuthUser;
    try {
      user = await verifyFirebaseIdToken(request, env.FIREBASE_PROJECT_ID);
    } catch (err) {
      return jsonResponse(
        { error: err instanceof Error ? err.message : 'unauthorized' },
        401,
        allowedOrigin
      );
    }

    try {
      // Strictly gate all /v1/admin/* routes server-side using verified email + ADMIN_EMAIL secret
      if (url.pathname === '/v1/admin' || url.pathname.startsWith('/v1/admin/')) {
        assertAdmin(user, env);
        if (url.pathname === '/v1/admin/status' && request.method === 'GET') {
          return jsonResponse(
            { ok: true, admin: true, timezone: 'Asia/Dhaka', withdrawalsEnabled: false },
            200,
            allowedOrigin
          );
        }
        return jsonResponse({ error: 'not_found' }, 404, allowedOrigin);
      }

      if (url.pathname === '/v1/wallet' && request.method === 'GET') {
        const wallet = await handleGetWallet(env, user);
        return jsonResponse({ wallet }, 200, allowedOrigin);
      }

      if (url.pathname === '/v1/leaderboard' && request.method === 'GET') {
        const entries = await handleGetLeaderboard(env);
        return jsonResponse({ entries }, 200, allowedOrigin);
      }

      if (url.pathname === '/v1/action' && request.method === 'POST') {
        const body = await request.json().catch(() => null);
        const cmd = parseActionPayload(body);
        const result = await runWalletActionTransaction(env, user, cmd);
        return jsonResponse(result, 200, allowedOrigin);
      }

      return jsonResponse({ error: 'not_found' }, 404, allowedOrigin);
    } catch (err) {
      const code = err instanceof Error ? err.message : 'server_error';
      if (code === 'admin_forbidden') {
        return jsonResponse({ error: 'admin_forbidden' }, 403, allowedOrigin);
      }
      const conflictCodes = new Set([
        'duplicate_action',
        'duplicate_or_daily_cap_reached',
        'daily_cap_reached',
        'already_watered_today',
        'land_already_owned',
        'plot_unavailable',
        'tree_already_grown',
        'tree_not_grown',
      ]);
      const badReqCodes = new Set([
        'invalid_payload',
        'unexpected_fields',
        'invalid_slot_id',
        'invalid_item_id',
        'invalid_entry_id',
        'invalid_challenge_id',
        'invalid_plot_id',
        'invalid_species_id',
        'unsupported_action',
        'outside_checkin_window',
        'insufficient_points',
        'max_land_reached',
        'no_tree_on_plot',
      ]);
      const status = conflictCodes.has(code) ? 409 : badReqCodes.has(code) ? 400 : 500;
      return jsonResponse({ error: code }, status, allowedOrigin);
    }
  },
};
