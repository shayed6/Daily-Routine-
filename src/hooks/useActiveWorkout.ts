import { useCallback, useEffect, useRef, useState } from 'react';
import { getTodayISO, tx } from '../data/translations';
import { Language, RoutePoint, WorkoutEntry } from '../types/app';
import {
  TrackableWorkoutType,
  estimateWorkoutCalories,
  evaluateRoutePoint,
} from '../utils/geo';

export type TrackerPhase = 'idle' | 'tracking' | 'paused';

interface WakeLockSentinelLike {
  release: () => Promise<void>;
  addEventListener?: (type: string, listener: () => void) => void;
}

interface PersistedWorkoutDraft {
  trackType: TrackableWorkoutType;
  phase: TrackerPhase;
  routePoints: RoutePoint[];
  distanceMeters: number;
  accumulatedSeconds: number;
  sessionStartMs: number; // 0 when paused
  ignoredPointsCount: number;
  startedDateISO: string;
  startedTime: string;
  updatedAt: number;
}

const ACTIVE_WORKOUT_STORAGE_KEY = 'myday_active_workout_v1';

function readDraft(): PersistedWorkoutDraft | null {
  try {
    const raw = localStorage.getItem(ACTIVE_WORKOUT_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PersistedWorkoutDraft>;
    if (
      !parsed ||
      (parsed.phase !== 'tracking' && parsed.phase !== 'paused') ||
      (parsed.trackType !== 'walk' && parsed.trackType !== 'run' && parsed.trackType !== 'cycle')
    ) {
      return null;
    }
    const routePoints = Array.isArray(parsed.routePoints)
      ? parsed.routePoints.filter(
          (p): p is RoutePoint =>
            Boolean(p) &&
            Number.isFinite(p.lat) &&
            Number.isFinite(p.lng) &&
            Number.isFinite(p.ts)
        )
      : [];
    const distanceMeters = Math.max(0, Number(parsed.distanceMeters) || 0);
    const accumulatedSeconds = Math.max(0, Math.floor(Number(parsed.accumulatedSeconds) || 0));
    const sessionStartMs =
      parsed.phase === 'tracking' && Number.isFinite(parsed.sessionStartMs) && (parsed.sessionStartMs ?? 0) > 0
        ? Number(parsed.sessionStartMs)
        : 0;

    return {
      trackType: parsed.trackType,
      phase: parsed.phase,
      routePoints,
      distanceMeters,
      accumulatedSeconds,
      sessionStartMs,
      ignoredPointsCount: Math.max(0, Math.floor(Number(parsed.ignoredPointsCount) || 0)),
      startedDateISO:
        typeof parsed.startedDateISO === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(parsed.startedDateISO)
          ? parsed.startedDateISO
          : getTodayISO(),
      startedTime:
        typeof parsed.startedTime === 'string' && /^\d{2}:\d{2}$/.test(parsed.startedTime)
          ? parsed.startedTime
          : '00:00',
      updatedAt: Number(parsed.updatedAt) || Date.now(),
    };
  } catch {
    return null;
  }
}

function writeDraft(draft: PersistedWorkoutDraft | null): void {
  try {
    if (!draft) {
      localStorage.removeItem(ACTIVE_WORKOUT_STORAGE_KEY);
    } else {
      localStorage.setItem(ACTIVE_WORKOUT_STORAGE_KEY, JSON.stringify(draft));
    }
  } catch {
    // Ignore storage quota errors gracefully
  }
}

function computeElapsed(accumulatedSeconds: number, sessionStartMs: number, phase: TrackerPhase): number {
  if (phase === 'tracking' && sessionStartMs > 0) {
    return accumulatedSeconds + Math.max(0, Math.floor((Date.now() - sessionStartMs) / 1000));
  }
  return accumulatedSeconds;
}

export interface ActiveWorkoutController {
  trackType: TrackableWorkoutType;
  setTrackType: (mode: TrackableWorkoutType) => void;
  trackerPhase: TrackerPhase;
  routePoints: RoutePoint[];
  distanceMeters: number;
  elapsedSeconds: number;
  currentSpeedKmh: number;
  gpsAccuracy: number | null;
  currentPos: { lat: number; lng: number; accuracy?: number } | null;
  gpsError: string | null;
  gpsStatusNote: string | null;
  ignoredPointsCount: number;
  wakeLockActive: boolean;
  mapPanelOpen: boolean;
  recoveredFromStorage: boolean;
  startTracking: () => void;
  pauseTracking: () => void;
  resumeTracking: () => void;
  finishTracking: () => void;
  discardTracking: () => void;
  clearRecoveredBanner: () => void;
}

export function useActiveWorkout(
  lang: Language,
  onAddWorkout: (entry: Omit<WorkoutEntry, 'id'>) => void,
  onNotify?: (msg: string) => void
): ActiveWorkoutController {
  const initialDraftRef = useRef<PersistedWorkoutDraft | null | undefined>(undefined);
  if (initialDraftRef.current === undefined) {
    initialDraftRef.current = readDraft();
  }
  const initialDraft = initialDraftRef.current;

  const [trackType, setTrackTypeState] = useState<TrackableWorkoutType>(
    initialDraft?.trackType ?? 'walk'
  );
  const [trackerPhase, setTrackerPhase] = useState<TrackerPhase>(
    initialDraft?.phase ?? 'idle'
  );
  const [routePoints, setRoutePoints] = useState<RoutePoint[]>(
    initialDraft?.routePoints ?? []
  );
  const [distanceMeters, setDistanceMeters] = useState<number>(
    initialDraft?.distanceMeters ?? 0
  );
  const [elapsedSeconds, setElapsedSeconds] = useState<number>(() =>
    initialDraft
      ? computeElapsed(initialDraft.accumulatedSeconds, initialDraft.sessionStartMs, initialDraft.phase)
      : 0
  );
  const [currentSpeedKmh, setCurrentSpeedKmh] = useState(0);
  const [gpsAccuracy, setGpsAccuracy] = useState<number | null>(
    initialDraft && initialDraft.routePoints.length > 0
      ? (initialDraft.routePoints[initialDraft.routePoints.length - 1].accuracy ?? null)
      : null
  );
  const [currentPos, setCurrentPos] = useState<{ lat: number; lng: number; accuracy?: number } | null>(
    initialDraft && initialDraft.routePoints.length > 0
      ? {
          lat: initialDraft.routePoints[initialDraft.routePoints.length - 1].lat,
          lng: initialDraft.routePoints[initialDraft.routePoints.length - 1].lng,
          accuracy: initialDraft.routePoints[initialDraft.routePoints.length - 1].accuracy,
        }
      : null
  );
  const [gpsError, setGpsError] = useState<string | null>(null);
  const [gpsStatusNote, setGpsStatusNote] = useState<string | null>(null);
  const [ignoredPointsCount, setIgnoredPointsCount] = useState<number>(
    initialDraft?.ignoredPointsCount ?? 0
  );
  const [wakeLockActive, setWakeLockActive] = useState(false);
  const [mapPanelOpen, setMapPanelOpen] = useState<boolean>(Boolean(initialDraft));
  const [recoveredFromStorage, setRecoveredFromStorage] = useState<boolean>(Boolean(initialDraft));

  // Authoritative refs so callbacks/timers/storage always stay consistent across routes
  const watchIdRef = useRef<number | null>(null);
  const wakeLockRef = useRef<WakeLockSentinelLike | null>(null);
  const lastAcceptedPointRef = useRef<RoutePoint | null>(
    initialDraft && initialDraft.routePoints.length > 0
      ? initialDraft.routePoints[initialDraft.routePoints.length - 1]
      : null
  );
  const trackerPhaseRef = useRef<TrackerPhase>(initialDraft?.phase ?? 'idle');
  const trackTypeRef = useRef<TrackableWorkoutType>(initialDraft?.trackType ?? 'walk');
  const routePointsRef = useRef<RoutePoint[]>(initialDraft?.routePoints ?? []);
  const distanceMetersRef = useRef<number>(initialDraft?.distanceMeters ?? 0);
  const ignoredCountRef = useRef<number>(initialDraft?.ignoredPointsCount ?? 0);
  const sessionStartRef = useRef<number>(initialDraft?.sessionStartMs ?? 0);
  const accumulatedSecRef = useRef<number>(initialDraft?.accumulatedSeconds ?? 0);
  const startedDateRef = useRef<string>(initialDraft?.startedDateISO ?? getTodayISO());
  const startedTimeRef = useRef<string>(initialDraft?.startedTime ?? '00:00');
  const langRef = useRef<Language>(lang);

  useEffect(() => {
    langRef.current = lang;
  }, [lang]);

  const persistSnapshot = useCallback(() => {
    const phase = trackerPhaseRef.current;
    if (phase === 'idle') {
      writeDraft(null);
      return;
    }
    writeDraft({
      trackType: trackTypeRef.current,
      phase,
      routePoints: routePointsRef.current,
      distanceMeters: distanceMetersRef.current,
      accumulatedSeconds: accumulatedSecRef.current,
      sessionStartMs: phase === 'tracking' ? sessionStartRef.current : 0,
      ignoredPointsCount: ignoredCountRef.current,
      startedDateISO: startedDateRef.current,
      startedTime: startedTimeRef.current,
      updatedAt: Date.now(),
    });
  }, []);

  const setTrackType = useCallback((mode: TrackableWorkoutType) => {
    if (trackerPhaseRef.current !== 'idle') return;
    trackTypeRef.current = mode;
    setTrackTypeState(mode);
  }, []);

  const stopGpsWatch = useCallback(() => {
    if (watchIdRef.current !== null && 'geolocation' in navigator) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
  }, []);

  const releaseWakeLock = useCallback(async () => {
    const sentinel = wakeLockRef.current;
    wakeLockRef.current = null;
    setWakeLockActive(false);
    if (sentinel) {
      try {
        await sentinel.release();
      } catch {
        // Ignore wake lock release errors
      }
    }
  }, []);

  const requestWakeLock = useCallback(async () => {
    const nav = navigator as Navigator & {
      wakeLock?: { request: (kind: 'screen') => Promise<WakeLockSentinelLike> };
    };
    if (!nav.wakeLock) return;
    try {
      const sentinel = await nav.wakeLock.request('screen');
      wakeLockRef.current = sentinel;
      setWakeLockActive(true);
      sentinel.addEventListener?.('release', () => {
        if (wakeLockRef.current === sentinel) {
          wakeLockRef.current = null;
          setWakeLockActive(false);
        }
      });
    } catch {
      setWakeLockActive(false);
    }
  }, []);

  const getGeoErrorText = useCallback((code?: number) => {
    const currentLang = langRef.current;
    if (code === 1) {
      return currentLang === 'bn'
        ? 'লোকেশন অনুমতি বন্ধ আছে। ব্রাউজার বা ফোনের সেটিংস থেকে এই সাইটের জন্য Location Allow করুন এবং আবার চেষ্টা করুন।'
        : 'Location permission was denied. Please allow location access for this site in your browser settings and try again.';
    }
    if (code === 2) {
      return currentLang === 'bn'
        ? 'GPS সিগন্যাল পাওয়া যাচ্ছে না। খোলা জায়গায় যান এবং ফোনের Location/GPS চালু আছে কি না যাচাই করুন।'
        : 'GPS signal is unavailable. Move to an open area and make sure device location services are turned on.';
    }
    if (code === 3) {
      return currentLang === 'bn'
        ? 'লোকেশন পেতে বেশি সময় লাগছে (Timeout)। GPS চালু রেখে আবার চেষ্টা করুন।'
        : 'Location request timed out. Please ensure GPS is enabled and try again.';
    }
    return currentLang === 'bn'
      ? 'লোকেশন পাওয়া যায়নি। অনুগ্রহ করে আবার চেষ্টা করুন।'
      : 'Unable to retrieve your location. Please try again.';
  }, []);

  const startGpsWatch = useCallback(() => {
    const currentLang = langRef.current;
    if (!('geolocation' in navigator)) {
      setGpsError(
        currentLang === 'bn'
          ? 'আপনার ব্রাউজার Geolocation / GPS ট্র্যাকিং সমর্থন করে না।'
          : 'Your browser does not support Geolocation / GPS tracking.'
      );
      return false;
    }

    stopGpsWatch();
    setGpsError(null);
    setGpsStatusNote(
      currentLang === 'bn' ? 'GPS সিগন্যাল খোঁজা হচ্ছে...' : 'Acquiring GPS signal...'
    );

    watchIdRef.current = navigator.geolocation.watchPosition(
      (pos) => {
        const activeLang = langRef.current;
        const { latitude, longitude, accuracy, speed } = pos.coords;
        const ts = pos.timestamp || Date.now();
        const safeAccuracy =
          typeof accuracy === 'number' && Number.isFinite(accuracy) ? accuracy : undefined;

        setGpsAccuracy(safeAccuracy ?? null);
        setCurrentPos({ lat: latitude, lng: longitude, accuracy: safeAccuracy });
        setGpsError(null);

        if (trackerPhaseRef.current !== 'tracking') return;

        const candidate: RoutePoint = {
          lat: latitude,
          lng: longitude,
          ts,
          accuracy: safeAccuracy,
        };

        const evaluation = evaluateRoutePoint(
          lastAcceptedPointRef.current,
          candidate,
          trackTypeRef.current
        );

        if (!evaluation.accept) {
          if (evaluation.reason === 'accuracy') {
            ignoredCountRef.current += 1;
            setIgnoredPointsCount(ignoredCountRef.current);
            setGpsStatusNote(
              activeLang === 'bn'
                ? `দুর্বল GPS সিগন্যাল (±${Math.round(safeAccuracy ?? 0)}m) — নির্ভুল পয়েন্টের অপেক্ষায়...`
                : `Low GPS accuracy (±${Math.round(safeAccuracy ?? 0)}m) — waiting for a clearer fix...`
            );
          } else if (evaluation.reason === 'jump') {
            ignoredCountRef.current += 1;
            setIgnoredPointsCount(ignoredCountRef.current);
            setGpsStatusNote(
              activeLang === 'bn'
                ? 'অস্বাভাবিক GPS জাম্প বাদ দেওয়া হয়েছে।'
                : 'Ignored an unrealistic GPS jump.'
            );
          }
          return;
        }

        setGpsStatusNote(null);
        lastAcceptedPointRef.current = candidate;
        const nextPoints = [...routePointsRef.current, candidate];
        routePointsRef.current = nextPoints;
        setRoutePoints(nextPoints);

        if (evaluation.distanceDeltaMeters > 0) {
          distanceMetersRef.current += evaluation.distanceDeltaMeters;
          setDistanceMeters(distanceMetersRef.current);
        }

        if (typeof speed === 'number' && Number.isFinite(speed) && speed >= 0) {
          setCurrentSpeedKmh(speed * 3.6);
        }

        // Persist immediately after every accepted GPS point so data is never lost
        persistSnapshot();
      },
      (err) => {
        setGpsStatusNote(null);
        setGpsError(getGeoErrorText(err.code));
        if (err.code === 1) {
          const running =
            sessionStartRef.current > 0
              ? Math.floor((Date.now() - sessionStartRef.current) / 1000)
              : 0;
          accumulatedSecRef.current += Math.max(0, running);
          sessionStartRef.current = 0;
          trackerPhaseRef.current = 'paused';
          setTrackerPhase('paused');
          setElapsedSeconds(accumulatedSecRef.current);
          stopGpsWatch();
          void releaseWakeLock();
          persistSnapshot();
        }
      },
      {
        enableHighAccuracy: true,
        maximumAge: 1000,
        timeout: 15000,
      }
    );

    return true;
  }, [getGeoErrorText, persistSnapshot, releaseWakeLock, stopGpsWatch]);

  // If a session was recovered as 'tracking' after reload, resume GPS watching & Wake Lock automatically
  useEffect(() => {
    if (initialDraft?.phase === 'tracking') {
      startGpsWatch();
      void requestWakeLock();
    }
    return () => {
      // Flush latest draft on full app unload
      persistSnapshot();
      stopGpsWatch();
      void releaseWakeLock();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Live timer ticker + periodic snapshot persistence while tracking
  useEffect(() => {
    if (trackerPhase !== 'tracking') return;
    let tickCount = 0;
    const id = window.setInterval(() => {
      setElapsedSeconds(
        computeElapsed(accumulatedSecRef.current, sessionStartRef.current, 'tracking')
      );
      tickCount += 1;
      if (tickCount % 6 === 0) {
        persistSnapshot();
      }
    }, 500);
    return () => window.clearInterval(id);
  }, [trackerPhase, persistSnapshot]);

  // Re-acquire Wake Lock and flush draft on visibility change / pagehide
  useEffect(() => {
    const handleVisibility = () => {
      if (document.visibilityState === 'hidden') {
        persistSnapshot();
      } else if (document.visibilityState === 'visible' && trackerPhaseRef.current === 'tracking') {
        void requestWakeLock();
      }
    };
    const handlePageHide = () => {
      persistSnapshot();
    };
    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('pagehide', handlePageHide);
    window.addEventListener('beforeunload', handlePageHide);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('pagehide', handlePageHide);
      window.removeEventListener('beforeunload', handlePageHide);
    };
  }, [persistSnapshot, requestWakeLock]);

  const startTracking = useCallback(() => {
    const now = new Date();
    setMapPanelOpen(true);
    setRecoveredFromStorage(false);
    setGpsError(null);
    ignoredCountRef.current = 0;
    routePointsRef.current = [];
    distanceMetersRef.current = 0;
    lastAcceptedPointRef.current = null;
    accumulatedSecRef.current = 0;
    sessionStartRef.current = Date.now();
    startedDateRef.current = getTodayISO();
    startedTimeRef.current = `${String(now.getHours()).padStart(2, '0')}:${String(
      now.getMinutes()
    ).padStart(2, '0')}`;
    trackerPhaseRef.current = 'tracking';

    setIgnoredPointsCount(0);
    setRoutePoints([]);
    setDistanceMeters(0);
    setElapsedSeconds(0);
    setCurrentSpeedKmh(0);
    setGpsAccuracy(null);
    setTrackerPhase('tracking');

    const started = startGpsWatch();
    if (!started) {
      trackerPhaseRef.current = 'idle';
      setTrackerPhase('idle');
      writeDraft(null);
      return;
    }
    persistSnapshot();
    void requestWakeLock();
  }, [persistSnapshot, requestWakeLock, startGpsWatch]);

  const pauseTracking = useCallback(() => {
    const running =
      sessionStartRef.current > 0 ? Math.floor((Date.now() - sessionStartRef.current) / 1000) : 0;
    accumulatedSecRef.current += Math.max(0, running);
    sessionStartRef.current = 0;
    trackerPhaseRef.current = 'paused';
    setElapsedSeconds(accumulatedSecRef.current);
    setCurrentSpeedKmh(0);
    setTrackerPhase('paused');
    setGpsStatusNote(null);
    stopGpsWatch();
    void releaseWakeLock();
    persistSnapshot();
  }, [persistSnapshot, releaseWakeLock, stopGpsWatch]);

  const resumeTracking = useCallback(() => {
    setGpsError(null);
    setMapPanelOpen(true);
    sessionStartRef.current = Date.now();
    trackerPhaseRef.current = 'tracking';
    setTrackerPhase('tracking');
    const started = startGpsWatch();
    if (!started) {
      sessionStartRef.current = 0;
      trackerPhaseRef.current = 'paused';
      setTrackerPhase('paused');
      persistSnapshot();
      return;
    }
    persistSnapshot();
    void requestWakeLock();
  }, [persistSnapshot, requestWakeLock, startGpsWatch]);

  const discardTracking = useCallback(() => {
    stopGpsWatch();
    void releaseWakeLock();
    sessionStartRef.current = 0;
    accumulatedSecRef.current = 0;
    lastAcceptedPointRef.current = null;
    routePointsRef.current = [];
    distanceMetersRef.current = 0;
    ignoredCountRef.current = 0;
    trackerPhaseRef.current = 'idle';
    writeDraft(null);

    setTrackerPhase('idle');
    setRoutePoints([]);
    setDistanceMeters(0);
    setElapsedSeconds(0);
    setCurrentSpeedKmh(0);
    setGpsAccuracy(null);
    setGpsError(null);
    setGpsStatusNote(null);
    setIgnoredPointsCount(0);
    setMapPanelOpen(false);
    setRecoveredFromStorage(false);
  }, [releaseWakeLock, stopGpsWatch]);

  const finishTracking = useCallback(() => {
    const running =
      trackerPhaseRef.current === 'tracking' && sessionStartRef.current > 0
        ? Math.floor((Date.now() - sessionStartRef.current) / 1000)
        : 0;
    const totalSeconds = Math.max(1, accumulatedSecRef.current + Math.max(0, running));
    const distM = distanceMetersRef.current;
    const distanceKmVal = Number((distM / 1000).toFixed(2));
    const avgSpeed =
      totalSeconds > 0 ? Number(((distM / 1000) / (totalSeconds / 3600)).toFixed(1)) : 0;
    const activeType = trackTypeRef.current;
    const estCalories = Math.max(1, estimateWorkoutCalories(activeType, totalSeconds, distanceKmVal));
    const durationMins = Math.max(1, Math.round(totalSeconds / 60));
    const currentLang = langRef.current;
    const labelMap: Record<TrackableWorkoutType, { bn: string; en: string }> = {
      walk: { bn: 'হাঁটা (GPS)', en: 'Outdoor Walk' },
      run: { bn: 'দৌড় (GPS)', en: 'Outdoor Run' },
      cycle: { bn: 'সাইক্লিং (GPS)', en: 'Outdoor Cycling' },
    };

    const pointsToSave = routePointsRef.current.length > 0 ? [...routePointsRef.current] : undefined;
    const saveDate = startedDateRef.current || getTodayISO();
    const saveTime =
      startedTimeRef.current ||
      (() => {
        const now = new Date();
        return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
      })();

    // Clear draft & stop sensors first
    discardTracking();

    onAddWorkout({
      title: tx(labelMap[activeType], currentLang),
      type: activeType,
      durationMinutes: durationMins,
      durationSeconds: totalSeconds,
      calories: estCalories,
      distanceKm: distanceKmVal,
      avgSpeedKmh: avgSpeed,
      route: pointsToSave,
      date: saveDate,
      time: saveTime,
    });

    if (onNotify) {
      onNotify(
        currentLang === 'bn'
          ? 'ব্যায়ামের রুট ও ডেটা সেভ হয়েছে!'
          : 'Workout route and stats saved!'
      );
    }
  }, [discardTracking, onAddWorkout, onNotify]);

  const clearRecoveredBanner = useCallback(() => {
    setRecoveredFromStorage(false);
  }, []);

  return {
    trackType,
    setTrackType,
    trackerPhase,
    routePoints,
    distanceMeters,
    elapsedSeconds,
    currentSpeedKmh,
    gpsAccuracy,
    currentPos,
    gpsError,
    gpsStatusNote,
    ignoredPointsCount,
    wakeLockActive,
    mapPanelOpen,
    recoveredFromStorage,
    startTracking,
    pauseTracking,
    resumeTracking,
    finishTracking,
    discardTracking,
    clearRecoveredBanner,
  };
}
