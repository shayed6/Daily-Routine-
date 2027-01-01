import React from 'react';
import { HERO_SCENES, Language } from '../../types/app';
import { SafeImage } from './SafeImage';

interface RotatingHeroBannerProps {
  sceneIndex: number;
  lang: Language;
  title: string;
  subtitle?: string;
  onCycle?: () => void;
  rightSlot?: React.ReactNode;
  className?: string;
  compact?: boolean;
}

export function RotatingHeroBanner({
  sceneIndex,
  lang,
  title,
  subtitle,
  onCycle,
  rightSlot,
  className = '',
  compact = false,
}: RotatingHeroBannerProps) {
  const safeIdx = ((sceneIndex % HERO_SCENES.length) + HERO_SCENES.length) % HERO_SCENES.length;
  const activeScene = HERO_SCENES[safeIdx] ?? HERO_SCENES[0];

  return (
    <section
      className={`relative overflow-hidden rounded-3xl shadow-sm flex items-end bg-[#5EBDF6] ${
        compact ? 'min-h-[112px] sm:min-h-[126px]' : 'min-h-[132px] sm:min-h-[148px]'
      } ${className}`}
    >
      {HERO_SCENES.map((scene, idx) => {
        const isActive = idx === safeIdx;
        return (
          <SafeImage
            key={scene.id}
            src={scene.src}
            alt={scene.label[lang]}
            className={`absolute inset-0 w-full h-full object-cover object-center transition-opacity duration-1000 ease-in-out select-none pointer-events-none ${
              scene.cropBorder ? 'scale-[1.08]' : 'scale-[1.02]'
            } ${isActive ? 'opacity-100' : 'opacity-0'}`}
          />
        );
      })}

      {/* Contrast scrim so white typography stays crisp on every sky/landscape */}
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-gradient-to-r from-[#0F3559]/80 via-[#0F3559]/45 to-[#0F3559]/15 pointer-events-none"
      />

      {/* Scene label pill & tap-to-cycle indicator */}
      {onCycle && (
        <button
          type="button"
          onClick={onCycle}
          title={lang === 'bn' ? 'দৃশ্য বদলাতে ট্যাপ করুন' : 'Tap to change scene'}
          aria-label={lang === 'bn' ? 'দৃশ্য বদলান' : 'Change scene'}
          className="absolute top-2.5 right-3 z-20 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-black/25 hover:bg-black/35 backdrop-blur-xs text-[10px] font-semibold text-white/95 transition-colors cursor-pointer"
        >
          <span className="hidden sm:inline">{activeScene.label[lang]}</span>
          <span className="inline-flex items-center gap-1">
            {HERO_SCENES.map((scene, idx) => (
              <span
                key={scene.id}
                className={`block h-1.5 rounded-full transition-all duration-300 ${
                  idx === safeIdx ? 'w-3.5 bg-white' : 'w-1.5 bg-white/50'
                }`}
              />
            ))}
          </span>
        </button>
      )}

      <div className="relative z-10 w-full px-5 py-4 sm:px-6 sm:py-5 flex items-end justify-between gap-3 text-white">
        <div className="min-w-0">
          <h2
            className={`${
              compact ? 'text-xl sm:text-2xl' : 'text-2xl sm:text-[28px]'
            } font-extrabold tracking-tight drop-shadow-sm truncate`}
          >
            {title}
          </h2>
          {subtitle && (
            <p className="text-xs sm:text-sm text-white/90 mt-0.5 truncate drop-shadow-xs">
              {subtitle}
            </p>
          )}
        </div>
        {rightSlot && <div className="shrink-0">{rightSlot}</div>}
      </div>
    </section>
  );
}
