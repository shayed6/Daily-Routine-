import React, { useState } from 'react';
import { Award, Check, Users } from 'lucide-react';
import { UI_COPY, tx } from '../../data/translations';
import { ASSETS, AppState, EventCategory, HERO_SCENES, formatUnits } from '../../types/app';
import { SafeImage } from '../ui/SafeImage';

function shouldCropBannerBorder(url?: string): boolean {
  if (!url) return false;
  return HERO_SCENES.some((s) => s.src === url && s.cropBorder);
}

interface EventsScreenProps {
  state: AppState;
  onToggleJoin: (eventId: string) => void;
  onLogProgress: (eventId: string) => void;
  onClaimReward: (eventId: string) => void;
}

const CATEGORIES: EventCategory[] = ['all', 'health', 'focus', 'learning', 'community'];

export function EventsScreen({
  state,
  onToggleJoin,
  onLogProgress,
  onClaimReward,
}: EventsScreenProps) {
  const lang = state.settings.language;
  const [category, setCategory] = useState<EventCategory>('all');

  const featured = state.events.find((e) => e.featured) ?? state.events[0];
  const myEvents = state.events.filter((e) => e.joined);
  const filteredEvents = state.events.filter(
    (e) => category === 'all' || e.category === category
  );

  return (
    <div className="space-y-6">
      {/* Featured Event Banner */}
      {featured && (
        <section className="relative rounded-2xl overflow-hidden shadow-md min-h-[240px] sm:min-h-[270px] flex items-end bg-[#123B70]">
          <SafeImage
            src={featured.imageUrl ?? ASSETS.featuredBanner}
            alt={featured.title[lang]}
            className={`absolute inset-0 w-full h-full object-cover ${
              shouldCropBannerBorder(featured.imageUrl) ? 'scale-[1.08]' : ''
            }`}
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-t from-[#0D2545]/92 via-[#0D2545]/45 to-transparent"
          />

          <div className="relative z-10 w-full p-5 sm:p-6 text-white">
            <div className="text-xs font-medium text-white/85 flex items-center gap-2">
              <span>{tx(UI_COPY.events.featured, lang)}</span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">
                {featured.participants.toLocaleString()} {tx(UI_COPY.events.participants, lang)}
              </span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">
                {featured.daysLeft} {tx(UI_COPY.events.daysLeft, lang)}
              </span>
            </div>

            <h2 className="mt-1.5 text-xl sm:text-2xl font-bold tracking-tight max-w-xl">
              {featured.title[lang]}
            </h2>
            <p className="mt-1 text-sm text-white/85 max-w-xl leading-relaxed">
              {featured.description[lang]}
            </p>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3 text-xs font-semibold text-white/90 tabular-nums">
                <span className="inline-flex items-center gap-1">
                  <Award className="w-4 h-4 text-[#6EE7B7]" strokeWidth={2} />
                  +{formatUnits(featured.xpReward)} XP
                </span>
              </div>

              <div className="flex items-center gap-2">
                {featured.joined && featured.progress < featured.target && (
                  <button
                    type="button"
                    onClick={() => onLogProgress(featured.id)}
                    className="min-h-[44px] px-4 rounded-xl bg-[#18A66A] hover:bg-[#148E5B] text-white text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap"
                  >
                    {tx(UI_COPY.events.checkInProgress, lang)}
                  </button>
                )}
                {featured.joined && featured.progress >= featured.target && !featured.claimed && (
                  <button
                    type="button"
                    onClick={() => onClaimReward(featured.id)}
                    className="min-h-[44px] px-4 rounded-xl bg-[#F59E0B] text-[#172B4D] text-sm font-bold cursor-pointer whitespace-nowrap"
                  >
                    {tx(UI_COPY.events.claimReward, lang)}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onToggleJoin(featured.id)}
                  className="min-h-[44px] px-4 rounded-xl bg-white text-[#123B70] hover:bg-[#EAF1FA] text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap"
                >
                  {featured.joined
                    ? tx(UI_COPY.events.joined, lang)
                    : tx(UI_COPY.events.join, lang)}
                </button>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* My Events Section */}
      <section>
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-base font-bold text-[#172B4D]">
            {tx(UI_COPY.events.myEvents, lang)}
          </h3>
          <span className="text-xs text-[#718096] tabular-nums">{myEvents.length}</span>
        </div>

        {myEvents.length === 0 ? (
          <div className="surface-card rounded-2xl p-6 text-center text-sm text-[#718096]">
            {tx(UI_COPY.events.emptyMyEvents, lang)}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {myEvents.map((ev) => {
              const pct = Math.min(100, Math.round((ev.progress / ev.target) * 100));
              const canClaim = ev.progress >= ev.target && !ev.claimed;
              return (
                <div key={ev.id} className="surface-card rounded-2xl p-4 flex flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between gap-2 text-xs text-[#718096]">
                      <span>{tx(UI_COPY.events.categories[ev.category], lang)}</span>
                      <span className="tabular-nums">
                        {ev.progress}/{ev.target} {ev.unit[lang]}
                      </span>
                    </div>
                    <h4 className="mt-1 text-[15px] font-bold text-[#172B4D]">
                      {ev.title[lang]}
                    </h4>
                    <div className="mt-3 h-2 rounded-full bg-[#EEF2F7] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[#18A66A] transition-[width] duration-300"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>

                  <div className="mt-4 flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-[#718096] tabular-nums">
                      +{formatUnits(ev.xpReward)} XP
                    </span>
                    {ev.claimed ? (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#18A66A]">
                        <Check className="w-4 h-4" strokeWidth={2.3} />
                        {tx(UI_COPY.events.claimed, lang)}
                      </span>
                    ) : canClaim ? (
                      <button
                        type="button"
                        onClick={() => onClaimReward(ev.id)}
                        className="min-h-[40px] px-3.5 rounded-xl bg-[#18A66A] text-white text-xs font-semibold cursor-pointer"
                      >
                        {tx(UI_COPY.events.claimReward, lang)}
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onLogProgress(ev.id)}
                        className="min-h-[40px] px-3.5 rounded-xl bg-[#123B70] hover:bg-[#1C54A2] text-white text-xs font-semibold transition-colors cursor-pointer"
                      >
                        {tx(UI_COPY.events.checkInProgress, lang)}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Category Filter & Explore Challenges */}
      <section className="space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <h3 className="text-base font-bold text-[#172B4D]">
            {tx(UI_COPY.events.discover, lang)}
          </h3>
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
            {CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategory(cat)}
                className={`min-h-[40px] px-3.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  category === cat
                    ? 'bg-[#2468C9] text-white'
                    : 'bg-white border border-[#E6EDF5] text-[#4A5568] hover:text-[#123B70]'
                }`}
              >
                {tx(UI_COPY.events.categories[cat], lang)}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {filteredEvents.map((ev) => (
            <div key={ev.id} className="surface-card rounded-2xl overflow-hidden flex flex-col">
              {ev.imageUrl && (
                <div className="h-32 overflow-hidden bg-[#EAF1FA]">
                  <SafeImage
                    src={ev.imageUrl}
                    alt={ev.title[lang]}
                    className={`w-full h-full object-cover ${
                      shouldCropBannerBorder(ev.imageUrl) ? 'scale-[1.08]' : ''
                    }`}
                  />
                </div>
              )}
              <div className="p-4 flex-1 flex flex-col justify-between">
                <div>
                  <div className="flex items-center gap-2 text-xs text-[#718096]">
                    <span>{tx(UI_COPY.events.categories[ev.category], lang)}</span>
                    <span aria-hidden="true">·</span>
                    <span>{ev.durationLabel[lang]}</span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">
                      {ev.daysLeft} {tx(UI_COPY.events.daysLeft, lang)}
                    </span>
                  </div>
                  <h4 className="mt-1 text-base font-bold text-[#172B4D]">
                    {ev.title[lang]}
                  </h4>
                  <p className="mt-1 text-sm text-[#718096] leading-relaxed">
                    {ev.description[lang]}
                  </p>
                </div>

                <div className="mt-4 pt-3 border-t border-[#EEF2F7] flex items-center justify-between gap-2">
                  <div className="text-xs text-[#718096] space-y-0.5">
                    <div className="inline-flex items-center gap-1 tabular-nums">
                      <Users className="w-3.5 h-3.5" strokeWidth={1.8} />
                      <span>
                        {ev.participants.toLocaleString()} {tx(UI_COPY.events.participants, lang)}
                      </span>
                    </div>
                    <div className="font-semibold text-[#123B70] tabular-nums">
                      {ev.badgeTitle[lang]} · +{formatUnits(ev.xpReward)} XP
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => onToggleJoin(ev.id)}
                    className={`min-h-[44px] px-4 rounded-xl text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      ev.joined
                        ? 'bg-[#EAF1FA] text-[#123B70]'
                        : 'bg-[#123B70] hover:bg-[#1C54A2] text-white'
                    }`}
                  >
                    {ev.joined
                      ? tx(UI_COPY.events.joined, lang)
                      : tx(UI_COPY.events.join, lang)}
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
