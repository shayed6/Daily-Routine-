import React from 'react';

interface MyDayLogoProps {
  className?: string;
  size?: number;
}

/**
 * 1. Main Brand Logo — minimalist calendar + checkmark + green leaf growth emblem.
 * Designed to stay crisp and recognizable at 24px, 36px, and large sizes.
 */
export function MyDayBrandMark({ className = '', size = 36 }: MyDayLogoProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 120 120"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-label="My Day logo"
    >
      {/* Curved green growth swoosh behind/under calendar */}
      <path
        d="M16 79C14 96 36 106 64 103C88 100 106 87 104 71C100 79 84 91 61 94C38 97 22 89 16 79Z"
        fill="#18A66A"
      />
      {/* Back tilted deep navy calendar shell */}
      <g transform="rotate(-6 56 60)">
        <rect x="20" y="25" width="66" height="63" rx="15" fill="#123B70" />
        {/* Primary blue front calendar body */}
        <rect x="25" y="42" width="58" height="42" rx="10" fill="#2468C9" />
        {/* Calendar white inner face */}
        <rect x="29" y="46" width="50" height="34" rx="7" fill="#FFFFFF" />
        {/* Two small subtle schedule pills on left */}
        <rect x="34" y="52" width="10" height="9" rx="3" fill="#BFDBFE" />
        <rect x="34" y="65" width="10" height="9" rx="3" fill="#BFDBFE" />
        {/* Bold checkmark badge */}
        <circle cx="62" cy="63" r="14" fill="#123B70" />
        <path
          d="M55.5 63.2L59.8 67.6L68.8 58.2"
          stroke="#FFFFFF"
          strokeWidth="4.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {/* Top binding rings */}
        <rect x="33" y="16" width="9" height="19" rx="4.5" fill="#FFFFFF" stroke="#123B70" strokeWidth="3.5" />
        <rect x="61" y="16" width="9" height="19" rx="4.5" fill="#FFFFFF" stroke="#123B70" strokeWidth="3.5" />
      </g>
      {/* Sprouting green leaves (growth element) */}
      <path
        d="M84 49C84 31 94 20 107 19C106 34 97 46 84 49Z"
        fill="#18A66A"
      />
      <path
        d="M85 48C91 38 97 29 104 22"
        stroke="#FFFFFF"
        strokeOpacity="0.6"
        strokeWidth="2"
        strokeLinecap="round"
      />
      <path
        d="M84 55C93 45 103 42 114 45C108 55 97 59 84 55Z"
        fill="#22C55E"
      />
      <path
        d="M86 54C95 50 103 48 110 46"
        stroke="#FFFFFF"
        strokeOpacity="0.55"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
    </svg>
  );
}

/**
 * 3. Splash Screen Logo Variant — includes subtle animated leaf sway & crisp shadow lift.
 */
export function MyDaySplashLogo({ className = '', size = 128 }: MyDayLogoProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 140 132"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={`drop-shadow-[0_12px_24px_rgba(18,59,112,0.18)] ${className}`}
      aria-label="My Day brand mark"
    >
      <defs>
        <linearGradient id="mdNavyGrad" x1="22" y1="22" x2="96" y2="96" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#2468C9" />
          <stop offset="100%" stopColor="#123B70" />
        </linearGradient>
        <linearGradient id="mdGreenGrad" x1="16" y1="90" x2="118" y2="70" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#18A66A" />
          <stop offset="55%" stopColor="#22C55E" />
          <stop offset="100%" stopColor="#15803D" />
        </linearGradient>
        <linearGradient id="mdLeafTop" x1="88" y1="54" x2="122" y2="16" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#18A66A" />
          <stop offset="100%" stopColor="#4ADE80" />
        </linearGradient>
        <linearGradient id="mdLeafSide" x1="88" y1="62" x2="130" y2="45" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#16A34A" />
          <stop offset="100%" stopColor="#86EFAC" />
        </linearGradient>
      </defs>

      {/* Subtle growth swoosh ring */}
      <path
        d="M17 89C14 111 42 124 76 118C105 113 126 97 121 78C116 89 96 103 70 107C43 111 23 102 17 89Z"
        fill="url(#mdGreenGrad)"
      />

      {/* Calendar body */}
      <g transform="rotate(-7 64 66)">
        <rect x="24" y="27" width="76" height="72" rx="17" fill="url(#mdNavyGrad)" />
        <rect x="30" y="47" width="64" height="46" rx="11" fill="#FFFFFF" />
        {/* Left schedule indicator squares */}
        <rect x="37" y="54" width="12" height="11" rx="3.5" fill="#93C5FD" fillOpacity="0.65" />
        <rect x="37" y="70" width="12" height="11" rx="3.5" fill="#93C5FD" fillOpacity="0.48" />
        {/* Prominent checkmark circle */}
        <circle cx="70" cy="69" r="17" fill="#123B70" />
        <path
          d="M62 69.5L67.5 75L78.5 63.5"
          stroke="#FFFFFF"
          strokeWidth="5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {/* Binding rings */}
        <rect x="39" y="16" width="10.5" height="22" rx="5.25" fill="#FFFFFF" stroke="#123B70" strokeWidth="4" />
        <rect x="71" y="16" width="10.5" height="22" rx="5.25" fill="#FFFFFF" stroke="#123B70" strokeWidth="4" />
      </g>

      {/* Animated sprouting leaf pair */}
      <g className="animate-leaf-sway" style={{ transformOrigin: '94px 62px' }}>
        <path
          d="M95 57C95 36 106 21 124 19C123 39 112 54 95 57Z"
          fill="url(#mdLeafTop)"
        />
        <path
          d="M96 55C103 44 111 32 120 23"
          stroke="#FFFFFF"
          strokeOpacity="0.65"
          strokeWidth="2.2"
          strokeLinecap="round"
        />
        <path
          d="M95 63C105 51 118 47 132 50C125 63 111 68 95 63Z"
          fill="url(#mdLeafSide)"
        />
        <path
          d="M98 62C109 57 118 54 127 52"
          stroke="#FFFFFF"
          strokeOpacity="0.6"
          strokeWidth="1.8"
          strokeLinecap="round"
        />
      </g>
    </svg>
  );
}

/**
 * Brand Wordmark: "My" (Deep Navy) + "Day" (Fresh Green) with subtle emerald curve.
 */
export function MyDayWordmark({
  sizeClass = 'text-5xl sm:text-[54px]',
  className = '',
}: {
  sizeClass?: string;
  className?: string;
}) {
  return (
    <div className={`inline-flex flex-col items-center leading-none select-none ${className}`}>
      <span className={`font-extrabold tracking-tight ${sizeClass}`}>
        <span className="text-[#123B70]">My</span>{' '}
        <span className="text-[#18A66A]">Day</span>
      </span>
      <svg
        width="104"
        height="10"
        viewBox="0 0 104 10"
        fill="none"
        aria-hidden="true"
        className="mt-1 ml-12"
      >
        <path
          d="M2 8C34 1 70 1 102 6"
          stroke="#18A66A"
          strokeWidth="3.2"
          strokeLinecap="round"
        />
      </svg>
    </div>
  );
}

/**
 * 2. Android Launcher Icon component preview (uses generated crisp square launcher icon).
 */
export function MyDayLauncherIcon({
  size = 56,
  className = '',
}: {
  size?: number;
  className?: string;
}) {
  return (
    <img
      src="/assets/myday-launcher-icon.jpg"
      alt="My Day App Icon"
      width={size}
      height={size}
      className={`rounded-[22%] object-cover shadow-sm ring-1 ring-[#123B70]/10 shrink-0 ${className}`}
    />
  );
}
