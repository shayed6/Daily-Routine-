import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Bike,
  CheckCircle2,
  ExternalLink,
  Flame,
  Footprints,
  MapPin,
  Navigation,
  Pause,
  Play,
  PlayCircle,
  Plus,
  Route,
  Square,
  Timer,
  Trash2,
  Zap,
} from 'lucide-react';
import {
  EXERCISE_LEVEL_LABELS,
  EXERCISE_VIDEO_CATEGORIES,
  ExerciseVideo,
  ExerciseVideoCategory,
  LEARN_EXERCISE_VIDEOS,
  getYoutubeEmbedUrl,
  getYoutubeThumbUrl,
  getYoutubeWatchUrl,
} from '../../data/exerciseVideos';
import { UI_COPY, getCategoryLabel, getTodayISO, tx } from '../../data/translations';
import { AppState, RoutePoint, WorkoutEntry } from '../../types/app';
import {
  MAX_ACCEPTED_ACCURACY_M,
  TrackableWorkoutType,
  estimateWorkoutCalories,
  evaluateRoutePoint,
  formatDurationHMS,
} from '../../utils/geo';
import { WorkoutMap } from '../exercise/WorkoutMap';
import { BottomSheet } from '../ui/BottomSheet';
import { ProgressRing } from '../ui/ProgressRing';

interface ExerciseScreenProps {
  state: AppState;
  onAddWorkout: (entry: Omit<WorkoutEntry, 'id'>) => void;
  onDeleteWorkout: (id: string) => void;
}

type TrackerPhase = 'idle' | 'tracking' | 'paused';

interface WakeLockSentinelLike {
  release: () => Promise<void>;
  addEventListener?: (type: string, listener: () => void) => void;
}

export function ExerciseScreen({ state, onAddWorkout, onDeleteWorkout }: ExerciseScreenProps) {
  const lang = state.settings.language;
  const [sheetOpen, setSheetOpen] = useState(false);

  // Manual workout sheet state
  const [title, setTitle] = useState('');
  const [type, setType] = useState<WorkoutEntry['type']>('walk');
  const [durationMinutes, setDurationMinutes] = useState('30');
  const [calories, setCalories] = useState('160');
  const [distanceKm, setDistanceKm] = useState('2.5');

  // Live GPS tracker state
  const [trackType, setTrackType] = useState<TrackableWorkoutType>('walk');
  const [trackerPhase, setTrackerPhase] = useState<TrackerPhase>('idle');
  const [routePoints, setRoutePoints] = useState<RoutePoint[]>([]);
  const [distanceMeters, setDistanceMeters] = useState(0);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [currentSpeedKmh, setCurrentSpeedKmh] = useState(0);
  const [gpsAccuracy, setGpsAccuracy] = useState<number | null>(null);
  const [currentPos, setCurrentPos] = useState<{ lat: number; lng: number; accuracy?: number } | null>(null);
  const [gpsError, setGpsError] = useState<string | null>(null);
  const [gpsStatusNote, setGpsStatusNote] = useState<string | null>(null);
  const [ignoredPointsCount, setIgnoredPointsCount] = useState(0);
  const [wakeLockActive, setWakeLockActive] = useState(false);
  const [mapPanelOpen, setMapPanelOpen] = useState(false);

  // Refs for clean Geolocation & WakeLock lifecycle
  const watchIdRef = useRef<number | null>(null);
  const wakeLockRef = useRef<WakeLockSentinelLike | null>(null);
  const lastAcceptedPointRef = useRef<RoutePoint | null>(null);
  const trackerPhaseRef = useRef<TrackerPhase>('idle');
  const trackTypeRef = useRef<TrackableWorkoutType>('walk');
  const sessionStartRef = useRef<number>(0);
  const accumulatedSecRef = useRef<number>(0);

  // Saved route viewer modal
  const [viewingWorkout, setViewingWorkout] = useState<WorkoutEntry | null>(null);

  // Learn Exercise state
  const [videoCategory, setVideoCategory] = useState<ExerciseVideoCategory>('all');
  const [activeVideo, setActiveVideo] = useState<ExerciseVideo | null>(null);
  const [loggedVideoId, setLoggedVideoId] = useState<string | null>(null);
  const [failedThumbs, setFailedThumbs] = useState<Record<string, boolean>>({});

  useEffect(() => {
    trackerPhaseRef.current = trackerPhase;
  }, [trackerPhase]);

  useEffect(() => {
    trackTypeRef.current = trackType;
  }, [trackType]);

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

  const getGeoErrorText = useCallback(
    (code?: number) => {
      if (code === 1) {
        return lang === 'bn'
          ? 'লোকেশন অনুমতি বন্ধ আছে। ব্রাউজার বা ফোনের সেটিংস থেকে এই সাইটের জন্য Location Allow করুন এবং আবার চেষ্টা করুন।'
          : 'Location permission was denied. Please allow location access for this site in your browser settings and try again.';
      }
      if (code === 2) {
        return lang === 'bn'
          ? 'GPS সিগন্যাল পাওয়া যাচ্ছে না। খোলা জায়গায় যান এবং ফোনের Location/GPS চালু আছে কি না যাচাই করুন।'
          : 'GPS signal is unavailable. Move to an open area and make sure device location services are turned on.';
      }
      if (code === 3) {
        return lang === 'bn'
          ? 'লোকেশন পেতে বেশি সময় লাগছে (Timeout)। GPS চালু রেখে আবার চেষ্টা করুন।'
          : 'Location request timed out. Please ensure GPS is enabled and try again.';
      }
      return lang === 'bn'
        ? 'লোকেশন পাওয়া যায়নি। অনুগ্রহ করে আবার চেষ্টা করুন।'
        : 'Unable to retrieve your location. Please try again.';
    },
    [lang]
  );

  const startGpsWatch = useCallback(() => {
    if (!('geolocation' in navigator)) {
      setGpsError(
        lang === 'bn'
          ? 'আপনার ব্রাউজার Geolocation / GPS ট্র্যাকিং সমর্থন করে না।'
          : 'Your browser does not support Geolocation / GPS tracking.'
      );
      return false;
    }

    stopGpsWatch();
    setGpsError(null);
    setGpsStatusNote(
      lang === 'bn' ? 'GPS সিগন্যাল খোঁজা হচ্ছে...' : 'Acquiring GPS signal...'
    );

    watchIdRef.current = navigator.geolocation.watchPosition(
      (pos) => {
        const { latitude, longitude, accuracy, speed } = pos.coords;
        const ts = pos.timestamp || Date.now();
        const safeAccuracy = typeof accuracy === 'number' && Number.isFinite(accuracy) ? accuracy : undefined;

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
            setIgnoredPointsCount((c) => c + 1);
            setGpsStatusNote(
              lang === 'bn'
                ? `দুর্বল GPS সিগন্যাল (±${Math.round(safeAccuracy ?? 0)}m) — নির্ভুল পয়েন্টের অপেক্ষায়...`
                : `Low GPS accuracy (±${Math.round(safeAccuracy ?? 0)}m) — waiting for a clearer fix...`
            );
          } else if (evaluation.reason === 'jump') {
            setIgnoredPointsCount((c) => c + 1);
            setGpsStatusNote(
              lang === 'bn'
                ? 'অস্বাভাবিক GPS জাম্প বাদ দেওয়া হয়েছে।'
                : 'Ignored an unrealistic GPS jump.'
            );
          }
          return;
        }

        setGpsStatusNote(null);
        lastAcceptedPointRef.current = candidate;
        setRoutePoints((prev) => [...prev, candidate]);

        if (evaluation.distanceDeltaMeters > 0) {
          setDistanceMeters((prev) => prev + evaluation.distanceDeltaMeters);
        }

        if (typeof speed === 'number' && Number.isFinite(speed) && speed >= 0) {
          setCurrentSpeedKmh(speed * 3.6);
        }
      },
      (err) => {
        setGpsStatusNote(null);
        setGpsError(getGeoErrorText(err.code));
        if (err.code === 1) {
          // Permission denied — pause tracking cleanly
          setTrackerPhase('paused');
          accumulatedSecRef.current =
            accumulatedSecRef.current + Math.max(0, Math.floor((Date.now() - sessionStartRef.current) / 1000));
          sessionStartRef.current = 0;
          stopGpsWatch();
          void releaseWakeLock();
        }
      },
      {
        enableHighAccuracy: true,
        maximumAge: 1000,
        timeout: 15000,
      }
    );

    return true;
  }, [getGeoErrorText, lang, releaseWakeLock, stopGpsWatch]);

  // Live timer ticker while tracking
  useEffect(() => {
    if (trackerPhase !== 'tracking') return;
    const id = window.setInterval(() => {
      const running = sessionStartRef.current > 0 ? Math.floor((Date.now() - sessionStartRef.current) / 1000) : 0;
      setElapsedSeconds(accumulatedSecRef.current + Math.max(0, running));
    }, 500);
    return () => window.clearInterval(id);
  }, [trackerPhase]);

  // Re-acquire Wake Lock if the user returns to the tab while tracking
  useEffect(() => {
    const handleVisibility = () => {
      if (document.visibilityState === 'visible' && trackerPhaseRef.current === 'tracking') {
        void requestWakeLock();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      stopGpsWatch();
      void releaseWakeLock();
    };
  }, [releaseWakeLock, requestWakeLock, stopGpsWatch]);

  const handleStartTracking = () => {
    setMapPanelOpen(true);
    setGpsError(null);
    setIgnoredPointsCount(0);
    setRoutePoints([]);
    setDistanceMeters(0);
    setElapsedSeconds(0);
    setCurrentSpeedKmh(0);
    setGpsAccuracy(null);
    lastAcceptedPointRef.current = null;
    accumulatedSecRef.current = 0;
    sessionStartRef.current = Date.now();
    trackerPhaseRef.current = 'tracking';
    setTrackerPhase('tracking');

    const started = startGpsWatch();
    if (!started) {
      setTrackerPhase('idle');
      trackerPhaseRef.current = 'idle';
      return;
    }
    void requestWakeLock();
  };

  const handlePauseTracking = () => {
    const running = sessionStartRef.current > 0 ? Math.floor((Date.now() - sessionStartRef.current) / 1000) : 0;
    accumulatedSecRef.current += Math.max(0, running);
    sessionStartRef.current = 0;
    setElapsedSeconds(accumulatedSecRef.current);
    setCurrentSpeedKmh(0);
    trackerPhaseRef.current = 'paused';
    setTrackerPhase('paused');
    setGpsStatusNote(null);
    stopGpsWatch();
    void releaseWakeLock();
  };

  const handleResumeTracking = () => {
    setGpsError(null);
    sessionStartRef.current = Date.now();
    trackerPhaseRef.current = 'tracking';
    setTrackerPhase('tracking');
    const started = startGpsWatch();
    if (!started) {
      setTrackerPhase('paused');
      trackerPhaseRef.current = 'paused';
      return;
    }
    void requestWakeLock();
  };

  const handleDiscardTracking = () => {
    stopGpsWatch();
    void releaseWakeLock();
    sessionStartRef.current = 0;
    accumulatedSecRef.current = 0;
    lastAcceptedPointRef.current = null;
    trackerPhaseRef.current = 'idle';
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
  };

  const handleFinishTracking = () => {
    const running =
      trackerPhase === 'tracking' && sessionStartRef.current > 0
        ? Math.floor((Date.now() - sessionStartRef.current) / 1000)
        : 0;
    const totalSeconds = Math.max(1, accumulatedSecRef.current + Math.max(0, running));
    const distanceKmVal = Number((distanceMeters / 1000).toFixed(2));
    const avgSpeed = totalSeconds > 0 ? Number(((distanceMeters / 1000) / (totalSeconds / 3600)).toFixed(1)) : 0;
    const estCalories = Math.max(1, estimateWorkoutCalories(trackType, totalSeconds, distanceKmVal));
    const durationMins = Math.max(1, Math.round(totalSeconds / 60));
    const now = new Date();
    const labelMap: Record<TrackableWorkoutType, { bn: string; en: string }> = {
      walk: { bn: 'হাঁটা (GPS)', en: 'Outdoor Walk' },
      run: { bn: 'দৌড় (GPS)', en: 'Outdoor Run' },
      cycle: { bn: 'সাইক্লিং (GPS)', en: 'Outdoor Cycling' },
    };

    stopGpsWatch();
    void releaseWakeLock();

    onAddWorkout({
      title: tx(labelMap[trackType], lang),
      type: trackType,
      durationMinutes: durationMins,
      durationSeconds: totalSeconds,
      calories: estCalories,
      distanceKm: distanceKmVal,
      avgSpeedKmh: avgSpeed,
      route: routePoints.length > 0 ? routePoints : undefined,
      date: getTodayISO(),
      time: `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`,
    });

    handleDiscardTracking();
  };

  const liveDistanceKm = distanceMeters / 1000;
  const avgSpeedKmh = elapsedSeconds > 0 ? liveDistanceKm / (elapsedSeconds / 3600) : 0;
  const displaySpeedKmh = currentSpeedKmh > 0.3 ? currentSpeedKmh : avgSpeedKmh;
  const liveCalories = estimateWorkoutCalories(trackType, elapsedSeconds, liveDistanceKm);

  const totalMinutes = state.workouts.reduce((a, b) => a + b.durationMinutes, 0);
  const totalCalories = state.workouts.reduce((a, b) => a + b.calories, 0);
  const totalDistance = state.workouts.reduce((a, b) => a + (b.distanceKm ?? 0), 0);
  const goalMinutes = 150;
  const ringPct = Math.min(100, Math.round((totalMinutes / goalMinutes) * 100));

  const filteredVideos = useMemo(
    () =>
      videoCategory === 'all'
        ? LEARN_EXERCISE_VIDEOS
        : LEARN_EXERCISE_VIDEOS.filter((v) => v.category === videoCategory),
    [videoCategory]
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const mins = Number(durationMinutes);
    const kcal = Number(calories);
    if (!title.trim() || !mins || mins <= 0) return;
    const now = new Date();
    onAddWorkout({
      title: title.trim(),
      type,
      durationMinutes: mins,
      calories: kcal || mins * 6,
      distanceKm: distanceKm ? Number(distanceKm) : undefined,
      date: getTodayISO(),
      time: `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`,
    });
    setTitle('');
    setSheetOpen(false);
  };

  const handleLogFromVideo = (video: ExerciseVideo) => {
    const now = new Date();
    onAddWorkout({
      title: tx(video.title, lang),
      type: video.workoutType,
      durationMinutes: video.durationMinutes,
      calories: video.estimatedCalories,
      date: getTodayISO(),
      time: `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`,
    });
    setLoggedVideoId(video.id);
    setTimeout(() => setLoggedVideoId(null), 3000);
  };

  const trackModes: {
    id: TrackableWorkoutType;
    icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
    label: { bn: string; en: string };
  }[] = [
    { id: 'walk', icon: Footprints, label: { bn: 'হাঁটা', en: 'Walking' } },
    { id: 'run', icon: Zap, label: { bn: 'দৌড়', en: 'Running' } },
    { id: 'cycle', icon: Bike, label: { bn: 'সাইক্লিং', en: 'Cycling' } },
  ];

  return (
    <div className="space-y-5">
      {/* Apple Health / Google Fit inspired summary card */}
      <section className="surface-card rounded-2xl p-5 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-5">
          <div className="flex items-center gap-5">
            <ProgressRing
              value={ringPct}
              size={104}
              strokeWidth={10}
              color="#18A66A"
              trackColor="#E6F5EE"
            >
              <div className="text-center">
                <div className="text-xl font-bold text-[#172B4D] tabular-nums leading-none">
                  {ringPct}%
                </div>
                <div className="text-[10px] text-[#718096] mt-0.5">
                  {totalMinutes}/{goalMinutes}
                </div>
              </div>
            </ProgressRing>

            <div className="space-y-1">
              <p className="text-xs font-medium text-[#718096]">
                {lang === 'bn' ? 'সাপ্তাহিক সক্রিয় লক্ষ্য' : 'Weekly Active Goal'}
              </p>
              <h2 className="text-2xl font-bold text-[#172B4D] tabular-nums">
                {totalMinutes} {tx(UI_COPY.common.min, lang)}
              </h2>
              <p className="text-xs text-[#18A66A] font-semibold">
                {state.workouts.length}{' '}
                {lang === 'bn' ? 'টি সেশন সম্পন্ন' : 'sessions completed'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setSheetOpen(true)}
            className="min-h-[44px] px-4 rounded-xl bg-[#18A66A] hover:bg-[#148E5B] text-white text-sm font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
          >
            <Plus className="w-4 h-4" strokeWidth={2.3} />
            <span>{tx(UI_COPY.exercise.logWorkout, lang)}</span>
          </button>
        </div>

        <div className="mt-5 pt-4 border-t border-[#EEF2F7] grid grid-cols-3 gap-3">
          <div className="flex items-center gap-2.5">
            <Timer className="w-4 h-4 text-[#2468C9] shrink-0" strokeWidth={2} />
            <div>
              <div className="text-[11px] text-[#718096]">{tx(UI_COPY.exercise.activeMinutes, lang)}</div>
              <div className="text-sm font-bold tabular-nums">{totalMinutes}m</div>
            </div>
          </div>
          <div className="flex items-center gap-2.5">
            <Flame className="w-4 h-4 text-[#D97706] shrink-0" strokeWidth={2} />
            <div>
              <div className="text-[11px] text-[#718096]">{tx(UI_COPY.exercise.calories, lang)}</div>
              <div className="text-sm font-bold tabular-nums">{totalCalories}</div>
            </div>
          </div>
          <div className="flex items-center gap-2.5">
            <Route className="w-4 h-4 text-[#18A66A] shrink-0" strokeWidth={2} />
            <div>
              <div className="text-[11px] text-[#718096]">{tx(UI_COPY.exercise.distance, lang)}</div>
              <div className="text-sm font-bold tabular-nums">{totalDistance.toFixed(1)} km</div>
            </div>
          </div>
        </div>
      </section>

      {/* Live GPS Route Tracker (Leaflet + OpenStreetMap + Browser Geolocation — Free, No API Key) */}
      <section className="surface-card rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="text-base font-bold text-[#172B4D] flex items-center gap-2">
              <Navigation className="w-4.5 h-4.5 text-[#2468C9]" strokeWidth={2.2} />
              <span>
                {lang === 'bn' ? 'লাইভ GPS রুট ট্র্যাকার' : 'Live GPS Route Tracker'}
              </span>
            </h3>
            <p className="text-xs text-[#718096] mt-0.5">
              {lang === 'bn'
                ? 'হাঁটা, দৌড় বা সাইক্লিং শুরু করে ফ্রি OpenStreetMap-এ লাইভ রুট ট্র্যাক করুন।'
                : 'Track Walking, Running, or Cycling live on OpenStreetMap with no API key.'}
            </p>
          </div>
          {trackerPhase !== 'idle' && (
            <span
              className={`px-2.5 py-1 rounded-full text-[11px] font-bold shrink-0 ${
                trackerPhase === 'tracking'
                  ? 'bg-[#E9F8F1] text-[#18A66A]'
                  : 'bg-[#FEF3C7] text-[#B45309]'
              }`}
            >
              {trackerPhase === 'tracking'
                ? lang === 'bn'
                  ? 'চলছে'
                  : 'Live'
                : lang === 'bn'
                  ? 'বিরতি'
                  : 'Paused'}
            </span>
          )}
        </div>

        {/* Mode selector (Walking / Running / Cycling) */}
        <div className="grid grid-cols-3 gap-2">
          {trackModes.map(({ id, icon: Icon, label }) => {
            const active = trackType === id;
            const disabled = trackerPhase !== 'idle';
            return (
              <button
                key={id}
                type="button"
                disabled={disabled}
                onClick={() => setTrackType(id)}
                className={`min-h-[44px] px-2 rounded-xl border text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 transition-colors ${
                  active
                    ? 'bg-[#123B70] text-white border-[#123B70]'
                    : 'bg-[#F8FAFC] text-[#4A5568] border-[#E6EDF5] hover:border-[#2468C9]/45'
                } ${disabled ? 'opacity-70 cursor-not-allowed' : 'cursor-pointer'}`}
              >
                <Icon className="w-4 h-4 shrink-0" strokeWidth={2.1} />
                <span>{tx(label, lang)}</span>
              </button>
            );
          })}
        </div>

        {/* Wake Lock / Keep Open Notice */}
        {trackerPhase !== 'idle' && (
          <div className="rounded-xl bg-[#F0F6FE] border border-[#2468C9]/20 px-3.5 py-2.5 text-xs text-[#123B70] flex items-center gap-2">
            <MapPin className="w-4 h-4 text-[#2468C9] shrink-0" strokeWidth={2} />
            <span>
              {lang === 'bn'
                ? `সঠিক GPS ট্র্যাকিংয়ের জন্য অ্যাপটি খোলা ও স্ক্রিন চালু রাখুন${wakeLockActive ? ' (Wake Lock চালু আছে)' : ''}।`
                : `Keep this app open and your screen on for continuous GPS tracking${wakeLockActive ? ' (Wake Lock active)' : ''}.`}
            </span>
          </div>
        )}

        {/* Clear GPS / Permission Errors */}
        {gpsError && (
          <div
            role="alert"
            className="rounded-xl bg-[#FEF2F2] border border-[#FECACA] px-3.5 py-3 text-xs sm:text-sm text-[#991B1B] flex items-start gap-2.5"
          >
            <AlertTriangle className="w-4 h-4 text-[#DC2626] shrink-0 mt-0.5" strokeWidth={2.2} />
            <span>{gpsError}</span>
          </div>
        )}

        {/* Accuracy / Status Hint */}
        {!gpsError && gpsStatusNote && (
          <div className="rounded-xl bg-[#FFFBEB] border border-[#FDE68A] px-3.5 py-2 text-xs text-[#92400E]">
            {gpsStatusNote}
          </div>
        )}

        {/* Live Map Panel */}
        {mapPanelOpen && (
          <div className="space-y-3">
            <WorkoutMap
              points={routePoints}
              currentPosition={currentPos}
              mode="live"
              lang={lang}
              className="h-[300px] sm:h-[340px] w-full"
            />

            {/* 4 Live Metrics */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <div className="rounded-xl bg-[#F5F8FC] border border-[#E6EDF5] p-3">
                <div className="text-[11px] text-[#718096]">
                  {lang === 'bn' ? 'সময়' : 'Time'}
                </div>
                <div className="text-lg font-bold text-[#172B4D] tabular-nums mt-0.5">
                  {formatDurationHMS(elapsedSeconds)}
                </div>
              </div>
              <div className="rounded-xl bg-[#F5F8FC] border border-[#E6EDF5] p-3">
                <div className="text-[11px] text-[#718096]">
                  {tx(UI_COPY.exercise.distance, lang)}
                </div>
                <div className="text-lg font-bold text-[#18A66A] tabular-nums mt-0.5">
                  {liveDistanceKm.toFixed(2)} km
                </div>
              </div>
              <div className="rounded-xl bg-[#F5F8FC] border border-[#E6EDF5] p-3">
                <div className="text-[11px] text-[#718096]">
                  {lang === 'bn' ? 'গতি' : 'Speed'}
                </div>
                <div className="text-lg font-bold text-[#2468C9] tabular-nums mt-0.5">
                  {displaySpeedKmh.toFixed(1)} km/h
                </div>
              </div>
              <div className="rounded-xl bg-[#F5F8FC] border border-[#E6EDF5] p-3">
                <div className="text-[11px] text-[#718096]">
                  {lang === 'bn' ? 'আনুমানিক ক্যালোরি' : 'Est. Calories'}
                </div>
                <div className="text-lg font-bold text-[#D97706] tabular-nums mt-0.5">
                  {liveCalories} kcal
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#718096] tabular-nums px-0.5">
              <span>
                {lang === 'bn' ? 'সংরক্ষিত পয়েন্ট:' : 'Points:'} {routePoints.length}
                {ignoredPointsCount > 0
                  ? ` · ${lang === 'bn' ? 'বাদ দেওয়া ভুল পয়েন্ট:' : 'Filtered:'} ${ignoredPointsCount}`
                  : ''}
              </span>
              {gpsAccuracy !== null && (
                <span>
                  {lang === 'bn' ? 'GPS নির্ভুলতা:' : 'GPS accuracy:'} ±{Math.round(gpsAccuracy)}m
                  {gpsAccuracy > MAX_ACCEPTED_ACCURACY_M
                    ? lang === 'bn'
                      ? ' (দুর্বল)'
                      : ' (weak)'
                    : ''}
                </span>
              )}
            </div>
          </div>
        )}

        {/* Controls */}
        {trackerPhase === 'idle' ? (
          <button
            type="button"
            onClick={handleStartTracking}
            className="w-full min-h-[48px] rounded-xl bg-[#18A66A] hover:bg-[#148E5B] text-white text-sm font-bold inline-flex items-center justify-center gap-2 shadow-sm cursor-pointer"
          >
            <Play className="w-4 h-4 fill-white" />
            <span>
              {lang === 'bn'
                ? `${tx(trackModes.find((m) => m.id === trackType)!.label, lang)} শুরু করুন`
                : `Start ${tx(trackModes.find((m) => m.id === trackType)!.label, lang)}`}
            </span>
          </button>
        ) : (
          <div className="flex flex-wrap items-center gap-2">
            {trackerPhase === 'tracking' ? (
              <button
                type="button"
                onClick={handlePauseTracking}
                className="flex-1 min-h-[46px] px-4 rounded-xl bg-[#F59E0B] hover:bg-[#D97706] text-white text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <Pause className="w-4 h-4 fill-white" />
                <span>{lang === 'bn' ? 'বিরতি' : 'Pause'}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={handleResumeTracking}
                className="flex-1 min-h-[46px] px-4 rounded-xl bg-[#2468C9] hover:bg-[#1D56A8] text-white text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <Play className="w-4 h-4 fill-white" />
                <span>{lang === 'bn' ? 'চালু রাখুন' : 'Resume'}</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleFinishTracking}
              className="flex-1 min-h-[46px] px-4 rounded-xl bg-[#18A66A] hover:bg-[#148E5B] text-white text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <Square className="w-4 h-4 fill-white" />
              <span>{lang === 'bn' ? 'শেষ ও সেভ করুন' : 'Finish'}</span>
            </button>

            <button
              type="button"
              onClick={handleDiscardTracking}
              className="min-h-[46px] px-3.5 rounded-xl bg-[#F5F8FC] hover:bg-[#FEE2E2] text-[#4A5568] hover:text-[#DC2626] text-xs font-semibold cursor-pointer"
            >
              {tx(UI_COPY.planner.cancel, lang)}
            </button>
          </div>
        )}
      </section>

      {/* Workout History List */}
      <section className="surface-card rounded-2xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#EEF2F7]">
          <h3 className="text-base font-bold text-[#172B4D]">
            {tx(UI_COPY.exercise.history, lang)}
          </h3>
        </div>
        {state.workouts.length === 0 ? (
          <div className="py-8 px-6 text-center text-sm text-[#718096]">
            {lang === 'bn'
              ? 'এখনো কোনো ব্যায়াম লগ করা হয়নি। আজকের প্রথম সেশন যোগ করুন!'
              : 'No workouts logged yet. Log your first session today!'}
          </div>
        ) : (
          <div className="divide-y divide-[#EEF2F7]">
            {state.workouts.map((w) => {
              const hasRoute = Array.isArray(w.route) && w.route.length > 0;
              return (
                <div key={w.id} className="px-5 py-3.5 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-xl bg-[#18A66A]/10 text-[#18A66A] flex items-center justify-center shrink-0">
                      <Activity className="w-[18px] h-[18px]" strokeWidth={2} />
                    </div>
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-[#172B4D] truncate">{w.title}</div>
                      <div className="text-xs text-[#718096] tabular-nums mt-0.5">
                        {getCategoryLabel(w.type, lang)} ·{' '}
                        {w.durationSeconds
                          ? formatDurationHMS(w.durationSeconds)
                          : `${w.durationMinutes} ${tx(UI_COPY.common.min, lang)}`}{' '}
                        · {w.calories} {tx(UI_COPY.common.kcal, lang)}
                        {typeof w.distanceKm === 'number' && w.distanceKm > 0
                          ? ` · ${w.distanceKm.toFixed(2)} ${tx(UI_COPY.common.km, lang)}`
                          : ''}
                        {typeof w.avgSpeedKmh === 'number' && w.avgSpeedKmh > 0
                          ? ` · ${w.avgSpeedKmh} km/h`
                          : ''}
                      </div>
                      {hasRoute && (
                        <button
                          type="button"
                          onClick={() => setViewingWorkout(w)}
                          className="mt-1.5 inline-flex items-center gap-1 text-xs font-semibold text-[#2468C9] hover:underline cursor-pointer"
                        >
                          <MapPin className="w-3.5 h-3.5" strokeWidth={2} />
                          <span>
                            {lang === 'bn'
                              ? `রুট ম্যাপ দেখুন (${w.route!.length} পয়েন্ট)`
                              : `View Route Map (${w.route!.length} pts)`}
                          </span>
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <span className="text-xs text-[#94A3B8] tabular-nums hidden sm:inline">
                      {w.date}
                    </span>
                    <button
                      type="button"
                      onClick={() => onDeleteWorkout(w.id)}
                      aria-label={tx(UI_COPY.planner.delete, lang)}
                      className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-xl text-[#94A3B8] hover:text-[#DC2626] cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" strokeWidth={1.9} />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Learn Exercise Section (Top-Rated YouTube Videos) */}
      <section className="surface-card rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <PlayCircle className="w-5 h-5 text-[#18A66A]" strokeWidth={2.2} />
              <h3 className="text-base sm:text-lg font-bold text-[#172B4D]">
                {lang === 'bn' ? 'Learn Exercise · ব্যায়াম শিখুন' : 'Learn Exercise'}
              </h3>
            </div>
            <p className="text-xs text-[#718096] mt-0.5">
              {lang === 'bn'
                ? 'YouTube-এর টপ রেটেড ও জনপ্রিয় গাইডেড ব্যায়ামের ভিডিও দেখে সহজে অনুশীলন করুন।'
                : 'Follow top-rated guided workout videos curated from YouTube.'}
            </p>
          </div>
          <span className="text-xs font-semibold text-[#18A66A] bg-[#E9F8F1] px-2.5 py-1 rounded-full shrink-0 tabular-nums">
            {filteredVideos.length} {lang === 'bn' ? 'টি ভিডিও' : 'videos'}
          </span>
        </div>

        {/* Category Filter Tabs */}
        <div className="flex items-center gap-2 overflow-x-auto pb-1 -mx-1 px-1">
          {EXERCISE_VIDEO_CATEGORIES.map((cat) => {
            const active = videoCategory === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => setVideoCategory(cat.id)}
                className={`min-h-[36px] px-3.5 rounded-full text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer shrink-0 ${
                  active
                    ? 'bg-[#123B70] text-white'
                    : 'bg-[#F5F8FC] hover:bg-[#EAF1FA] text-[#4A5568]'
                }`}
              >
                {tx(cat.label, lang)}
              </button>
            );
          })}
        </div>

        {/* Curated Video Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          {filteredVideos.map((video) => {
            const thumbFailed = failedThumbs[video.id];
            return (
              <button
                key={video.id}
                type="button"
                onClick={() => {
                  setLoggedVideoId(null);
                  setActiveVideo(video);
                }}
                className="group text-left rounded-2xl border border-[#E6EDF5] hover:border-[#18A66A]/60 bg-white overflow-hidden transition-all hover:shadow-sm cursor-pointer flex flex-col"
              >
                <div className="relative aspect-video w-full bg-[#123B70]/10 overflow-hidden">
                  {thumbFailed ? (
                    <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-[#123B70] to-[#18A66A] text-white gap-1.5">
                      <PlayCircle className="w-10 h-10 opacity-90" strokeWidth={1.8} />
                      <span className="text-xs font-semibold opacity-90">{video.channel}</span>
                    </div>
                  ) : (
                    <img
                      src={getYoutubeThumbUrl(video.youtubeId)}
                      alt={tx(video.title, lang)}
                      loading="lazy"
                      onError={() =>
                        setFailedThumbs((prev) => ({ ...prev, [video.id]: true }))
                      }
                      className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                    />
                  )}
                  <div
                    aria-hidden="true"
                    className="absolute inset-0 bg-gradient-to-t from-black/55 via-black/10 to-transparent"
                  />
                  <div className="absolute inset-0 flex items-center justify-center">
                    <span className="w-11 h-11 rounded-full bg-white/92 text-[#123B70] flex items-center justify-center shadow-md group-hover:scale-110 transition-transform">
                      <Play className="w-5 h-5 fill-[#18A66A] text-[#18A66A] ml-0.5" />
                    </span>
                  </div>
                  <span className="absolute bottom-2 right-2 px-2 py-0.5 rounded-md bg-black/75 text-white text-[11px] font-semibold tabular-nums">
                    {video.durationMinutes} {tx(UI_COPY.common.min, lang)}
                  </span>
                  <span className="absolute top-2 left-2 px-2 py-0.5 rounded-md bg-white/92 text-[#123B70] text-[10px] font-bold">
                    {tx(EXERCISE_LEVEL_LABELS[video.level], lang)}
                  </span>
                </div>

                <div className="p-3.5 flex-1 flex flex-col justify-between gap-2">
                  <div>
                    <h4 className="text-sm font-bold text-[#172B4D] line-clamp-2 leading-snug">
                      {tx(video.title, lang)}
                    </h4>
                    <p className="text-xs text-[#718096] mt-1 line-clamp-2">
                      {tx(video.description, lang)}
                    </p>
                  </div>
                  <div className="flex items-center justify-between gap-2 text-[11px] font-medium text-[#718096] pt-1 border-t border-[#F1F5F9]">
                    <span className="text-[#123B70] font-semibold truncate">{video.channel}</span>
                    <span className="tabular-nums shrink-0">
                      ~{video.estimatedCalories} {tx(UI_COPY.common.kcal, lang)}
                    </span>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Saved Route Map Bottom Sheet */}
      <BottomSheet
        open={Boolean(viewingWorkout)}
        onClose={() => setViewingWorkout(null)}
        title={viewingWorkout ? viewingWorkout.title : ''}
        footer={
          <button
            type="button"
            onClick={() => setViewingWorkout(null)}
            className="w-full min-h-[44px] rounded-xl bg-[#123B70] text-white text-sm font-semibold cursor-pointer"
          >
            {tx(UI_COPY.common.close, lang)}
          </button>
        }
      >
        {viewingWorkout && viewingWorkout.route && (
          <div className="space-y-4">
            <WorkoutMap
              points={viewingWorkout.route}
              mode="view"
              lang={lang}
              className="h-[300px] sm:h-[340px] w-full"
            />
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-center">
              <div className="rounded-xl bg-[#F5F8FC] border border-[#E6EDF5] p-2.5">
                <div className="text-[11px] text-[#718096]">
                  {lang === 'bn' ? 'সময়' : 'Time'}
                </div>
                <div className="text-sm font-bold text-[#172B4D] tabular-nums mt-0.5">
                  {viewingWorkout.durationSeconds
                    ? formatDurationHMS(viewingWorkout.durationSeconds)
                    : `${viewingWorkout.durationMinutes}m`}
                </div>
              </div>
              <div className="rounded-xl bg-[#F5F8FC] border border-[#E6EDF5] p-2.5">
                <div className="text-[11px] text-[#718096]">
                  {tx(UI_COPY.exercise.distance, lang)}
                </div>
                <div className="text-sm font-bold text-[#18A66A] tabular-nums mt-0.5">
                  {(viewingWorkout.distanceKm ?? 0).toFixed(2)} km
                </div>
              </div>
              <div className="rounded-xl bg-[#F5F8FC] border border-[#E6EDF5] p-2.5">
                <div className="text-[11px] text-[#718096]">
                  {lang === 'bn' ? 'গড় গতি' : 'Avg Speed'}
                </div>
                <div className="text-sm font-bold text-[#2468C9] tabular-nums mt-0.5">
                  {(viewingWorkout.avgSpeedKmh ?? 0).toFixed(1)} km/h
                </div>
              </div>
              <div className="rounded-xl bg-[#F5F8FC] border border-[#E6EDF5] p-2.5">
                <div className="text-[11px] text-[#718096]">
                  {tx(UI_COPY.exercise.calories, lang)}
                </div>
                <div className="text-sm font-bold text-[#D97706] tabular-nums mt-0.5">
                  {viewingWorkout.calories} kcal
                </div>
              </div>
            </div>
            <p className="text-xs text-[#718096] text-center">
              {viewingWorkout.date} · {viewingWorkout.time} ·{' '}
              {viewingWorkout.route.length} {lang === 'bn' ? 'টি GPS পয়েন্ট' : 'GPS points'}
            </p>
          </div>
        )}
      </BottomSheet>

      {/* In-App YouTube Player Bottom Sheet */}
      <BottomSheet
        open={Boolean(activeVideo)}
        onClose={() => setActiveVideo(null)}
        title={activeVideo ? tx(activeVideo.title, lang) : ''}
        footer={
          activeVideo ? (
            <div className="flex flex-col sm:flex-row gap-2">
              <a
                href={getYoutubeWatchUrl(activeVideo.youtubeId)}
                target="_blank"
                rel="noopener noreferrer"
                className="flex-1 min-h-[44px] rounded-xl bg-white border border-[#E6EDF5] hover:bg-[#F5F8FC] text-[#123B70] text-sm font-semibold inline-flex items-center justify-center gap-1.5"
              >
                <ExternalLink className="w-4 h-4" strokeWidth={2} />
                <span>{lang === 'bn' ? 'YouTube-এ দেখুন' : 'Watch on YouTube'}</span>
              </a>
              <button
                type="button"
                disabled={loggedVideoId === activeVideo.id}
                onClick={() => handleLogFromVideo(activeVideo)}
                className="flex-1 min-h-[44px] rounded-xl bg-[#18A66A] hover:bg-[#148E5B] disabled:bg-[#116944] text-white text-sm font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                {loggedVideoId === activeVideo.id ? (
                  <>
                    <CheckCircle2 className="w-4 h-4" strokeWidth={2.2} />
                    <span>{lang === 'bn' ? 'লগ করা হয়েছে!' : 'Workout logged!'}</span>
                  </>
                ) : (
                  <>
                    <Plus className="w-4 h-4" strokeWidth={2.3} />
                    <span>{lang === 'bn' ? 'এই ব্যায়াম লগ করুন' : 'Log this workout'}</span>
                  </>
                )}
              </button>
            </div>
          ) : null
        }
      >
        {activeVideo && (
          <div className="space-y-4">
            <div className="relative aspect-video w-full rounded-2xl overflow-hidden bg-black">
              <iframe
                key={activeVideo.youtubeId}
                src={getYoutubeEmbedUrl(activeVideo.youtubeId)}
                title={tx(activeVideo.title, lang)}
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                allowFullScreen
                className="w-full h-full border-0"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="px-2.5 py-1 rounded-full bg-[#EAF1FA] text-[#123B70] font-bold">
                {activeVideo.channel}
              </span>
              <span className="px-2.5 py-1 rounded-full bg-[#E9F8F1] text-[#18A66A] font-semibold">
                {tx(EXERCISE_LEVEL_LABELS[activeVideo.level], lang)}
              </span>
              <span className="px-2.5 py-1 rounded-full bg-[#F5F8FC] text-[#4A5568] font-semibold tabular-nums">
                {activeVideo.durationMinutes} {tx(UI_COPY.common.min, lang)}
              </span>
              <span className="px-2.5 py-1 rounded-full bg-[#FEF3C7] text-[#B45309] font-semibold tabular-nums">
                ~{activeVideo.estimatedCalories} {tx(UI_COPY.common.kcal, lang)}
              </span>
            </div>

            <p className="text-sm text-[#4A5568] leading-relaxed">
              {tx(activeVideo.description, lang)}
            </p>
          </div>
        )}
      </BottomSheet>

      {/* Manual Log Workout Bottom Sheet */}
      <BottomSheet
        open={sheetOpen}
        onClose={() => setSheetOpen(false)}
        title={tx(UI_COPY.exercise.logWorkout, lang)}
        footer={
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setSheetOpen(false)}
              className="flex-1 min-h-[44px] rounded-xl bg-white border border-[#E6EDF5] text-sm font-semibold text-[#4A5568] cursor-pointer"
            >
              {tx(UI_COPY.planner.cancel, lang)}
            </button>
            <button
              type="submit"
              form="workout-form"
              className="flex-1 min-h-[44px] rounded-xl bg-[#18A66A] text-white text-sm font-semibold cursor-pointer"
            >
              {tx(UI_COPY.planner.save, lang)}
            </button>
          </div>
        }
      >
        <form id="workout-form" onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-[#172B4D] mb-1.5">
              {tx(UI_COPY.planner.titleLabel, lang)}
            </label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={lang === 'bn' ? 'যেমন: বিকেলের দৌড়' : 'e.g. Evening jog'}
              className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#F5F8FC] border border-[#E6EDF5] text-sm focus:outline-none focus:border-[#2468C9]"
            />
          </div>

          <div className="grid grid-cols-3 gap-2">
            {(['walk', 'run', 'cycle', 'yoga', 'strength'] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setType(t)}
                className={`min-h-[40px] rounded-xl text-xs font-semibold border cursor-pointer ${
                  type === t
                    ? 'bg-[#123B70] text-white border-[#123B70]'
                    : 'bg-white text-[#4A5568] border-[#E6EDF5]'
                }`}
              >
                {getCategoryLabel(t, lang)}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#172B4D] mb-1.5">
                {tx(UI_COPY.common.min, lang)}
              </label>
              <input
                type="number"
                required
                min="1"
                value={durationMinutes}
                onChange={(e) => setDurationMinutes(e.target.value)}
                className="w-full min-h-[44px] px-3 rounded-xl bg-[#F5F8FC] border border-[#E6EDF5] text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#172B4D] mb-1.5">
                {tx(UI_COPY.exercise.calories, lang)}
              </label>
              <input
                type="number"
                min="1"
                value={calories}
                onChange={(e) => setCalories(e.target.value)}
                className="w-full min-h-[44px] px-3 rounded-xl bg-[#F5F8FC] border border-[#E6EDF5] text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#172B4D] mb-1.5">
                {tx(UI_COPY.common.km, lang)}
              </label>
              <input
                type="number"
                step="0.1"
                min="0"
                value={distanceKm}
                onChange={(e) => setDistanceKm(e.target.value)}
                className="w-full min-h-[44px] px-3 rounded-xl bg-[#F5F8FC] border border-[#E6EDF5] text-sm tabular-nums"
              />
            </div>
          </div>
        </form>
      </BottomSheet>
    </div>
  );
}
