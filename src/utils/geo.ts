import { RoutePoint } from '../types/app';

export type TrackableWorkoutType = 'walk' | 'run' | 'cycle';

const EARTH_RADIUS_M = 6371000;
export const MAX_ACCEPTED_ACCURACY_M = 35;
const MIN_MOVEMENT_M = 4;

// Maximum realistic speed caps (m/s) to reject GPS jumps/spikes
const MAX_SPEED_MS: Record<TrackableWorkoutType, number> = {
  walk: 4.8, // ~17.3 km/h
  run: 8.5, // ~30.6 km/h
  cycle: 18.0, // ~64.8 km/h
};

// MET approximations for estimated calories (assuming ~65 kg body weight)
const MET_VALUES: Record<TrackableWorkoutType, number> = {
  walk: 3.5,
  run: 9.5,
  cycle: 7.5,
};

const ASSUMED_WEIGHT_KG = 65;

function toRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

export function haversineDistanceMeters(
  a: { lat: number; lng: number },
  b: { lat: number; lng: number }
): number {
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);

  const sinDLat = Math.sin(dLat / 2);
  const sinDLng = Math.sin(dLng / 2);
  const h = sinDLat * sinDLat + Math.cos(lat1) * Math.cos(lat2) * sinDLng * sinDLng;
  return 2 * EARTH_RADIUS_M * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

export function isValidCoordinate(lat: number, lng: number): boolean {
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180
  );
}

/**
 * Filters out inaccurate fixes and impossible GPS jumps.
 * Returns { accept, distanceDeltaMeters }.
 */
export function evaluateRoutePoint(
  prev: RoutePoint | null,
  candidate: RoutePoint,
  activityType: TrackableWorkoutType
): { accept: boolean; distanceDeltaMeters: number; reason?: 'invalid' | 'accuracy' | 'jitter' | 'jump' } {
  if (!isValidCoordinate(candidate.lat, candidate.lng)) {
    return { accept: false, distanceDeltaMeters: 0, reason: 'invalid' };
  }

  if (
    typeof candidate.accuracy === 'number' &&
    (!Number.isFinite(candidate.accuracy) || candidate.accuracy > MAX_ACCEPTED_ACCURACY_M)
  ) {
    return { accept: false, distanceDeltaMeters: 0, reason: 'accuracy' };
  }

  if (!prev) {
    return { accept: true, distanceDeltaMeters: 0 };
  }

  const dist = haversineDistanceMeters(prev, candidate);
  const dtSec = Math.max(0.5, (candidate.ts - prev.ts) / 1000);

  // Ignore tiny stationary GPS drift
  const minThreshold =
    typeof candidate.accuracy === 'number'
      ? Math.max(MIN_MOVEMENT_M, candidate.accuracy * 0.35)
      : MIN_MOVEMENT_M;

  if (dist < minThreshold) {
    return { accept: false, distanceDeltaMeters: 0, reason: 'jitter' };
  }

  // Reject impossible teleport/spike jumps
  const speedMs = dist / dtSec;
  if (speedMs > MAX_SPEED_MS[activityType]) {
    return { accept: false, distanceDeltaMeters: 0, reason: 'jump' };
  }

  return { accept: true, distanceDeltaMeters: dist };
}

export function computeRouteDistanceKm(points: RoutePoint[]): number {
  if (points.length < 2) return 0;
  let total = 0;
  for (let i = 1; i < points.length; i++) {
    total += haversineDistanceMeters(points[i - 1], points[i]);
  }
  return total / 1000;
}

export function estimateWorkoutCalories(
  type: TrackableWorkoutType,
  durationSeconds: number,
  distanceKm: number
): number {
  const hours = Math.max(0, durationSeconds) / 3600;
  const timeBased = MET_VALUES[type] * ASSUMED_WEIGHT_KG * hours;
  const kcalPerKm = type === 'run' ? 68 : type === 'cycle' ? 32 : 52;
  const distanceBased = Math.max(0, distanceKm) * kcalPerKm;
  // Blend distance and duration gently when moving; otherwise use duration estimate
  if (distanceKm > 0.05) {
    return Math.round(timeBased * 0.4 + distanceBased * 0.6);
  }
  return Math.round(timeBased);
}

export function formatDurationHMS(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = safe % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  if (h > 0) return `${pad(h)}:${pad(m)}:${pad(s)}`;
  return `${pad(m)}:${pad(s)}`;
}
