import React, { useEffect, useState } from 'react';
import { MyDaySplashLogo, MyDayWordmark } from './MyDayLogo';

interface SplashScreenProps {
  visible: boolean;
  onFinish: () => void;
  durationMs?: number;
}

/**
 * Full-screen immersive edge-to-edge Android-ready Splash Screen for My Day.
 * Features:
 * - Clean sunrise landscape illustration with subtle zoom-settle transition
 * - Top: Centered animated My Day brand logo with gentle leaf sway
 * - Middle: My Day wordmark, "Plan • Track • Grow", and motivational message
 * - Bottom: Minimal animated loading ring with zero unnecessary buttons
 * - Correct mobile safe-area insets and zero layout overflow
 */
export function SplashScreen({
  visible,
  onFinish,
  durationMs = 2400,
}: SplashScreenProps) {
  const [exiting, setExiting] = useState(false);

  useEffect(() => {
    if (!visible) {
      setExiting(false);
      return;
    }

    const exitTimer = window.setTimeout(() => {
      setExiting(true);
    }, Math.max(800, durationMs - 450));

    const finishTimer = window.setTimeout(() => {
      onFinish();
    }, durationMs);

    return () => {
      window.clearTimeout(exitTimer);
      window.clearTimeout(finishTimer);
    };
  }, [visible, durationMs, onFinish]);

  if (!visible) return null;

  return (
    <div
      role="status"
      aria-label="Loading My Day"
      className={`fixed inset-0 z-[100] min-h-dvh w-full overflow-hidden flex flex-col items-center justify-between transition-opacity duration-500 ease-out ${
        exiting ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
      style={{
        paddingTop: 'max(2.25rem, env(safe-area-inset-top))',
        paddingBottom: 'max(2rem, env(safe-area-inset-bottom))',
        paddingLeft: 'max(1.25rem, env(safe-area-inset-left))',
        paddingRight: 'max(1.25rem, env(safe-area-inset-right))',
      }}
    >
      {/* Full-bleed sunrise illustration background with gentle scale transition */}
      <img
        src="/assets/myday-splash-bg.jpg"
        alt=""
        aria-hidden="true"
        className="absolute inset-0 w-full h-full object-cover object-center animate-splash-bg select-none pointer-events-none"
      />

      {/* Soft sky luminosity scrim ensuring crisp legibility across all screen sizes */}
      <div
        aria-hidden="true"
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            'linear-gradient(180deg, rgba(236,246,255,0.42) 0%, rgba(255,255,255,0.22) 38%, rgba(255,255,255,0) 64%, rgba(12,42,26,0.38) 100%)',
        }}
      />

      {/* TOP & MIDDLE: Brand Logo + Wordmark + Tagline + Motivational Message */}
      <div className="relative z-10 w-full max-w-md flex-1 flex flex-col items-center justify-start pt-[7vh] sm:pt-[8vh] text-center">
        {/* Top: Centered Brand Logo */}
        <div className="animate-splash-logo">
          <MyDaySplashLogo size={132} className="w-[116px] h-[110px] sm:w-[138px] sm:h-[130px]" />
        </div>

        {/* Middle: Wordmark, Tagline, and Motivational Quote */}
        <div className="mt-4 sm:mt-5 animate-splash-text">
          <MyDayWordmark sizeClass="text-[48px] sm:text-[56px]" />

          <p className="mt-2.5 text-[15px] sm:text-[17px] font-bold tracking-[0.04em] text-[#123B70]">
            Plan <span className="text-[#2468C9] mx-1">•</span> Track{' '}
            <span className="text-[#18A66A] mx-1">•</span> Grow
          </p>

          <div className="mt-5 inline-flex flex-col items-center">
            <p className="text-[20px] sm:text-[23px] font-bold italic text-[#123B70] leading-snug tracking-tight drop-shadow-[0_1px_10px_rgba(255,255,255,0.85)]">
              “A Better You,
              <br />
              A Happier Life.”
            </p>
            <svg
              width="126"
              height="8"
              viewBox="0 0 126 8"
              fill="none"
              aria-hidden="true"
              className="mt-1.5"
            >
              <path
                d="M2 6C42 1 84 1 124 4.5"
                stroke="#18A66A"
                strokeWidth="2.8"
                strokeLinecap="round"
              />
            </svg>
          </div>
        </div>
      </div>

      {/* BOTTOM: Minimal Animated Loading Indicator */}
      <div className="relative z-10 flex flex-col items-center gap-2.5 pb-2 animate-splash-loader">
        <div className="w-10 h-10 rounded-full border-[3.5px] border-white/45 border-t-[#18A66A] animate-splash-spin shadow-sm" />
        <span className="text-xs font-semibold tracking-wider text-white drop-shadow-[0_1px_4px_rgba(0,0,0,0.45)]">
          Loading...
        </span>
      </div>
    </div>
  );
}
