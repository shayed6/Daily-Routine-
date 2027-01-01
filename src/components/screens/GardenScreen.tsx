import React, { useCallback, useEffect, useState } from 'react';
import {
  Archive,
  Award,
  Check,
  Coins,
  Droplets,
  Lock,
  Plus,
  RefreshCw,
  ShieldCheck,
  Sprout,
  Trophy,
  Zap,
} from 'lucide-react';
import { User as FirebaseUser } from 'firebase/auth';
import { UI_COPY, getCategoryLabel, getTodayISO, tx } from '../../data/translations';
import { LeaderboardEntry, fetchLeaderboardTop } from '../../lib/firebase';
import { isWalletApiConfigured } from '../../lib/walletApi';
import {
  ASSETS,
  AppState,
  LAND_COST_POINTS,
  LEVEL_XP_STEP,
  MAX_GARDEN_PLOTS,
  MAX_WATERINGS_TO_GROW,
  TREE_CATALOG,
  WATER_COIN_REWARD,
  WATER_COST_POINTS,
  formatUnits,
} from '../../types/app';
import { BottomSheet } from '../ui/BottomSheet';
import { SafeImage } from '../ui/SafeImage';

interface GardenScreenProps {
  state: AppState;
  authUser: FirebaseUser | null;
  authLoading: boolean;
  onGoogleSignIn: () => void;
  onSelectPlot: (plotId: string) => void;
  onBuyLand: (plotId: string) => void;
  onPlantTree: (plotId: string, speciesId: string) => void;
  onWaterPlot: (plotId: string) => void;
  onCollectTree: (plotId: string) => void;
}

export function GardenScreen({
  state,
  authUser,
  authLoading,
  onGoogleSignIn,
  onSelectPlot,
  onBuyLand,
  onPlantTree,
  onWaterPlot,
  onCollectTree,
}: GardenScreenProps) {
  const lang = state.settings.language;
  const todayISO = getTodayISO();
  const [plantSheetPlotId, setPlantSheetPlotId] = useState<string | null>(null);

  // Leaderboard state (strictly signed-in users only; display name + total XP only)
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [leaderboardLoading, setLeaderboardLoading] = useState(false);
  const [leaderboardError, setLeaderboardError] = useState<string | null>(null);

  const loadLeaderboard = useCallback(async () => {
    if (!authUser) {
      setLeaderboard([]);
      return;
    }
    setLeaderboardLoading(true);
    setLeaderboardError(null);
    try {
      const rows = await fetchLeaderboardTop(20);
      setLeaderboard(rows);
    } catch {
      setLeaderboardError(
        lang === 'bn'
          ? 'লিডারবোর্ড লোড করা যায়নি। একটু পরে আবার চেষ্টা করুন।'
          : 'Could not load the leaderboard right now. Please try again.'
      );
    } finally {
      setLeaderboardLoading(false);
    }
  }, [authUser, lang]);

  useEffect(() => {
    if (!authUser) {
      setLeaderboard([]);
      setLeaderboardError(null);
      return;
    }
    void loadLeaderboard();
  }, [authUser, loadLeaderboard]);

  const activePlot =
    state.plots.find((p) => p.id === state.activePlotId) ?? state.plots[0];
  const activeSpecies = activePlot?.tree
    ? TREE_CATALOG.find((s) => s.id === activePlot.tree!.speciesId) ?? TREE_CATALOG[0]
    : null;
  const activeWaterings = activePlot?.tree?.wateringsCount ?? 0;
  const activeIsGrown = activeWaterings >= MAX_WATERINGS_TO_GROW;
  const activeWateredToday = activePlot?.tree?.lastWateredDate === todayISO;
  const ownedPlotsCount = state.plots.filter((p) => p.owned).length;

  return (
    <div className="space-y-5">
      {/* Economy Summary Strip: Points, Total XP (never spent), Coins */}
      <section className="surface-card rounded-2xl p-4 sm:p-5">
        <div className="grid grid-cols-3 gap-3">
          <div>
            <div className="text-[11px] font-medium text-[#718096]">
              {tx(UI_COPY.home.points, lang)}
            </div>
            <div className="mt-0.5 text-lg font-bold text-[#123B70] tabular-nums inline-flex items-center gap-1.5">
              <Award className="w-4 h-4 text-[#2468C9]" strokeWidth={2} />
              {formatUnits(state.profile.points)}
            </div>
          </div>

          <div>
            <div className="text-[11px] font-medium text-[#718096]">
              {tx(UI_COPY.home.totalXp, lang)}
            </div>
            <div className="mt-0.5 text-lg font-bold text-[#18A66A] tabular-nums inline-flex items-center gap-1.5">
              <Zap className="w-4 h-4 text-[#18A66A]" strokeWidth={2} />
              {formatUnits(state.profile.totalXpEarned)}
            </div>
          </div>

          <div>
            <div className="text-[11px] font-medium text-[#718096]">
              {tx(UI_COPY.home.coins, lang)}
            </div>
            <div className="mt-0.5 text-lg font-bold text-[#172B4D] tabular-nums inline-flex items-center gap-1.5">
              <Coins className="w-4 h-4 text-[#D97706]" strokeWidth={2} />
              {formatUnits(state.profile.coins)}
            </div>
          </div>
        </div>
        <p className="mt-3 pt-3 border-t border-[#EEF2F7] text-xs text-[#718096] tabular-nums">
          {tx(UI_COPY.garden.spendableXpNote, lang)} ({tx(UI_COPY.home.level, lang)}{' '}
          {state.profile.level}: {formatUnits(state.profile.xp)}/{LEVEL_XP_STEP} XP)
        </p>
        <div className="mt-2.5 flex items-start gap-2 rounded-xl bg-[#F5F8FC] border border-[#E6EDF5] px-3 py-2 text-[11px] text-[#4A5568]">
          <ShieldCheck className="w-4 h-4 text-[#123B70] shrink-0 mt-0.5" strokeWidth={2} />
          <span>
            {authUser
              ? isWalletApiConfigured()
                ? lang === 'bn'
                  ? 'ওয়ালেট সার্ভার-যাচাইকৃত (Asia/Dhaka)। উত্তোলন (Withdrawal) স্থায়ীভাবে বন্ধ।'
                  : 'Wallet verified by server (Asia/Dhaka). Withdrawals are permanently disabled.'
                : lang === 'bn'
                  ? 'ক্লায়েন্ট সরাসরি ডেটা লিখতে পারে না। সার্ভার সিঙ্ক চালু করতে Cloudflare Worker URL সেট করুন। উত্তোলন বন্ধ।'
                  : 'Client writes are locked in Firestore. Set VITE_WALLET_API_URL to activate the Worker. Withdrawals are disabled.'
              : lang === 'bn'
                ? 'গেস্ট ব্যালেন্স শুধুমাত্র আপনার ডিভাইসে থাকে এবং কখনো ক্যাশ করা যাবে না। উত্তোলন (Withdrawal) বন্ধ।'
                : 'Guest balances stay local on this device and are never cashable. Withdrawals are disabled.'}
          </span>
        </div>
      </section>

      {/* Active Plot Focus Card */}
      <section className="surface-card rounded-2xl overflow-hidden">
        <div className="grid grid-cols-1 md:grid-cols-12 items-stretch">
          <div className="md:col-span-5 h-56 md:h-auto bg-[#EAF1FA]">
            <SafeImage
              src={ASSETS.gardenHero}
              alt={activeSpecies ? activeSpecies.name[lang] : tx(UI_COPY.garden.emptyPlot, lang)}
              className="w-full h-full object-cover"
              fallbackLabel={activeSpecies?.name[lang]}
            />
          </div>

          <div className="md:col-span-7 p-5 sm:p-6 flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between gap-2 text-xs font-medium text-[#718096]">
                <span>
                  {lang === 'bn'
                    ? `প্লট #${activePlot.plotNumber}`
                    : `Plot #${activePlot.plotNumber}`}
                  {activePlot.tree ? ` · ${getCategoryLabel(activePlot.tree.stage, lang)}` : ''}
                </span>
                {activePlot.tree && (
                  <span className="tabular-nums text-[#123B70] font-semibold">
                    {activeIsGrown
                      ? tx(UI_COPY.garden.readyToCollect, lang)
                      : lang === 'bn'
                        ? `পানি: ${activeWaterings}/${MAX_WATERINGS_TO_GROW} বার`
                        : `Waterings: ${activeWaterings}/${MAX_WATERINGS_TO_GROW}`}
                  </span>
                )}
              </div>

              <h2 className="mt-1.5 text-2xl font-bold text-[#172B4D]">
                {!activePlot.owned
                  ? tx(UI_COPY.garden.lockedPlot, lang)
                  : activeSpecies
                    ? activeSpecies.name[lang]
                    : tx(UI_COPY.garden.emptyPlot, lang)}
              </h2>
              <p className="mt-1 text-sm text-[#718096] leading-relaxed">
                {!activePlot.owned
                  ? lang === 'bn'
                    ? `${formatUnits(LAND_COST_POINTS)} পয়েন্ট দিয়ে এই জমিটি কিনুন (সর্বোচ্চ ${MAX_GARDEN_PLOTS}টি প্লট)।`
                    : `Buy this land plot for ${formatUnits(LAND_COST_POINTS)} points (max ${MAX_GARDEN_PLOTS} plots).`
                  : activeSpecies
                    ? activeIsGrown
                      ? lang === 'bn'
                        ? 'গাছটি সম্পূর্ণ বড় হয়েছে! জমি খালি করতে এটি সংগ্রহে রাখুন (কোনো কয়েন দেওয়া হয় না)।'
                        : 'This tree is fully grown! Move it to your collection to free this land plot.'
                      : activeSpecies.description[lang]
                    : lang === 'bn'
                      ? '২০ পয়েন্ট থেকে শুরু করে পছন্দের গাছ লাগান।'
                      : 'Plant a new tree starting from 20 points on this plot.'}
              </p>

              {activePlot.tree && activeSpecies && (
                <div className="mt-5 space-y-3">
                  <div>
                    <div className="flex items-center justify-between text-xs font-semibold mb-1">
                      <span className="text-[#172B4D]">
                        {lang === 'bn' ? 'বৃদ্ধির অগ্রগতি (৭ বার পানি)' : 'Growth (7 Waterings)'}
                      </span>
                      <span className="text-[#18A66A] tabular-nums">
                        {activeWaterings}/{MAX_WATERINGS_TO_GROW} ({activePlot.tree.growthPoints}%)
                      </span>
                    </div>
                    <div className="h-2.5 rounded-full bg-[#EEF2F7] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[#18A66A] transition-[width] duration-300"
                        style={{ width: `${activePlot.tree.growthPoints}%` }}
                      />
                    </div>
                  </div>
                  <div className="flex items-center justify-between text-xs text-[#718096] tabular-nums">
                    <span>
                      {lang === 'bn'
                        ? `পানি খরচ: ${formatUnits(WATER_COST_POINTS)} পয়েন্ট/দিন`
                        : `Water cost: ${formatUnits(WATER_COST_POINTS)} pts/day`}
                    </span>
                    <span className="font-semibold text-[#D97706]">
                      {lang === 'bn'
                        ? `+${formatUnits(WATER_COIN_REWARD)} কয়েন/বার`
                        : `+${formatUnits(WATER_COIN_REWARD)} coins/water`}
                    </span>
                  </div>
                </div>
              )}
            </div>

            <div className="mt-5 flex flex-wrap gap-2">
              {!activePlot.owned ? (
                <button
                  type="button"
                  disabled={
                    state.profile.points < LAND_COST_POINTS ||
                    ownedPlotsCount >= MAX_GARDEN_PLOTS
                  }
                  onClick={() => onBuyLand(activePlot.id)}
                  className="flex-1 min-h-[44px] px-4 rounded-xl bg-[#123B70] hover:bg-[#1C54A2] disabled:opacity-50 disabled:cursor-not-allowed text-white text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Plus className="w-4 h-4" strokeWidth={2.2} />
                  <span>
                    {tx(UI_COPY.garden.buyLand, lang)} ({formatUnits(LAND_COST_POINTS)}{' '}
                    {tx(UI_COPY.home.points, lang)})
                  </span>
                </button>
              ) : !activePlot.tree ? (
                <button
                  type="button"
                  onClick={() => setPlantSheetPlotId(activePlot.id)}
                  className="flex-1 min-h-[44px] px-4 rounded-xl bg-[#18A66A] hover:bg-[#148E5B] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Sprout className="w-4 h-4" strokeWidth={2} />
                  <span>{tx(UI_COPY.garden.plantTree, lang)}</span>
                </button>
              ) : activeIsGrown && activeSpecies ? (
                <button
                  type="button"
                  onClick={() => onCollectTree(activePlot.id)}
                  className="flex-1 min-h-[44px] px-4 rounded-xl bg-[#18A66A] hover:bg-[#148E5B] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Archive className="w-4 h-4" strokeWidth={2} />
                  <span>{tx(UI_COPY.garden.moveToCollection, lang)}</span>
                </button>
              ) : activeSpecies ? (
                <button
                  type="button"
                  disabled={activeWateredToday || state.profile.points < WATER_COST_POINTS}
                  onClick={() => onWaterPlot(activePlot.id)}
                  className="flex-1 min-h-[44px] px-4 rounded-xl bg-[#2468C9] hover:bg-[#1C54A2] disabled:opacity-50 disabled:cursor-not-allowed text-white text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  {activeWateredToday ? (
                    <>
                      <Check className="w-4 h-4" strokeWidth={2.2} />
                      <span>{tx(UI_COPY.garden.wateredToday, lang)}</span>
                    </>
                  ) : (
                    <>
                      <Droplets className="w-4 h-4" strokeWidth={2} />
                      <span>
                        {tx(UI_COPY.garden.water, lang)} (-{formatUnits(WATER_COST_POINTS)}{' '}
                        {tx(UI_COPY.home.points, lang)} · +{formatUnits(WATER_COIN_REWARD)}{' '}
                        {tx(UI_COPY.home.coins, lang)})
                      </span>
                    </>
                  )}
                </button>
              ) : null}
            </div>
          </div>
        </div>
      </section>

      {/* Land Plots Grid (Max 4 plots) */}
      <section>
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-base font-bold text-[#172B4D]">
            {tx(UI_COPY.garden.plotsTitle, lang)}
          </h3>
          <span className="text-xs font-semibold text-[#718096] tabular-nums">
            {ownedPlotsCount}/{MAX_GARDEN_PLOTS}
          </span>
        </div>
        <div className="grid grid-cols-2 gap-3">
          {state.plots.slice(0, MAX_GARDEN_PLOTS).map((plot) => {
            const isSelected = plot.id === state.activePlotId;
            const species = plot.tree
              ? TREE_CATALOG.find((s) => s.id === plot.tree!.speciesId) ?? TREE_CATALOG[0]
              : null;
            const waterings = plot.tree?.wateringsCount ?? 0;
            const isGrown = waterings >= MAX_WATERINGS_TO_GROW;
            const wateredToday = plot.tree?.lastWateredDate === todayISO;

            return (
              <div
                key={plot.id}
                onClick={() => onSelectPlot(plot.id)}
                className={`surface-card rounded-2xl p-4 flex flex-col justify-between cursor-pointer transition-all ${
                  isSelected ? 'ring-2 ring-[#18A66A]' : 'hover:border-[#2468C9]/30'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <div
                      className={`w-10 h-10 rounded-xl flex items-center justify-center ${
                        !plot.owned
                          ? 'bg-[#F5F8FC] text-[#94A3B8]'
                          : plot.tree
                            ? isGrown
                              ? 'bg-[#E5F7EE] text-[#18A66A]'
                              : 'bg-[#18A66A]/12 text-[#18A66A]'
                            : 'bg-[#EAF1FA] text-[#2468C9]'
                      }`}
                    >
                      {!plot.owned ? (
                        <Lock className="w-5 h-5" strokeWidth={2} />
                      ) : plot.tree ? (
                        <Sprout className="w-5 h-5" strokeWidth={2} />
                      ) : (
                        <Plus className="w-5 h-5" strokeWidth={2} />
                      )}
                    </div>
                    <span className="text-xs font-semibold text-[#718096] tabular-nums">
                      #{plot.plotNumber}
                    </span>
                  </div>

                  <h4 className="mt-3 text-[15px] font-bold text-[#172B4D] truncate">
                    {!plot.owned
                      ? tx(UI_COPY.garden.lockedPlot, lang)
                      : species
                        ? species.name[lang]
                        : tx(UI_COPY.garden.emptyPlot, lang)}
                  </h4>
                  <p className="text-xs text-[#718096] tabular-nums mt-0.5">
                    {!plot.owned
                      ? `${formatUnits(LAND_COST_POINTS)} ${tx(UI_COPY.home.points, lang)}`
                      : plot.tree
                        ? isGrown
                          ? tx(UI_COPY.garden.readyToCollect, lang)
                          : `${getCategoryLabel(plot.tree.stage, lang)} · ${waterings}/${MAX_WATERINGS_TO_GROW}`
                        : lang === 'bn'
                          ? 'চারা লাগাতে ট্যাপ করুন'
                          : 'Tap to plant a tree'}
                  </p>
                </div>

                <div className="mt-3.5">
                  {!plot.owned ? (
                    <button
                      type="button"
                      disabled={state.profile.points < LAND_COST_POINTS}
                      onClick={(e) => {
                        e.stopPropagation();
                        onBuyLand(plot.id);
                      }}
                      className="w-full min-h-[40px] rounded-xl bg-[#123B70] disabled:opacity-50 disabled:cursor-not-allowed text-white text-xs font-semibold cursor-pointer"
                    >
                      {tx(UI_COPY.garden.buyLand, lang)} ({formatUnits(LAND_COST_POINTS)})
                    </button>
                  ) : !plot.tree ? (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setPlantSheetPlotId(plot.id);
                      }}
                      className="w-full min-h-[40px] rounded-xl bg-[#18A66A] text-white text-xs font-semibold cursor-pointer"
                    >
                      {tx(UI_COPY.garden.plantTree, lang)}
                    </button>
                  ) : isGrown && species ? (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onCollectTree(plot.id);
                      }}
                      className="w-full min-h-[40px] rounded-xl bg-[#18A66A] hover:bg-[#148E5B] text-white text-xs font-semibold cursor-pointer inline-flex items-center justify-center gap-1"
                    >
                      <Archive className="w-3.5 h-3.5" strokeWidth={2} />
                      <span>{tx(UI_COPY.garden.moveToCollection, lang)}</span>
                    </button>
                  ) : species ? (
                    <button
                      type="button"
                      disabled={wateredToday || state.profile.points < WATER_COST_POINTS}
                      onClick={(e) => {
                        e.stopPropagation();
                        onWaterPlot(plot.id);
                      }}
                      className="w-full min-h-[40px] rounded-xl bg-[#2468C9] disabled:opacity-50 disabled:cursor-not-allowed text-white text-xs font-semibold cursor-pointer"
                    >
                      {wateredToday
                        ? tx(UI_COPY.garden.wateredToday, lang)
                        : `${tx(UI_COPY.garden.water, lang)} (-${formatUnits(WATER_COST_POINTS)} pts)`}
                    </button>
                  ) : null}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Tree Collection (Grown trees moved to free land plots) */}
      <section className="surface-card rounded-2xl p-5">
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-base font-bold text-[#172B4D] inline-flex items-center gap-2">
            <Archive className="w-4 h-4 text-[#18A66A]" strokeWidth={2} />
            <span>{tx(UI_COPY.garden.myCollection, lang)}</span>
          </h3>
          <span className="text-xs font-semibold text-[#718096] tabular-nums">
            {state.collectedTrees.length}
          </span>
        </div>

        {state.collectedTrees.length === 0 ? (
          <p className="text-xs text-[#718096] py-4 text-center">
            {lang === 'bn'
              ? 'কোনো গাছ এখনো সংগ্রহে রাখা হয়নি। ৭ বার পানি দিয়ে বড় গাছ সংগ্রহে রাখুন।'
              : 'No trees collected yet. Water a tree 7 times and move it here to free the plot.'}
          </p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {state.collectedTrees.map((item) => {
              const species =
                TREE_CATALOG.find((s) => s.id === item.speciesId) ?? TREE_CATALOG[0];
              return (
                <div
                  key={item.id}
                  className="p-3.5 rounded-xl bg-[#FAFCFF] border border-[#E6EDF5] flex items-center gap-3"
                >
                  <div className="w-10 h-10 rounded-xl bg-[#E5F7EE] text-[#18A66A] flex items-center justify-center shrink-0">
                    <Sprout className="w-5 h-5" strokeWidth={2} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-bold text-[#172B4D] truncate">
                      {species.name[lang]}
                    </div>
                    <div className="text-[11px] text-[#718096] tabular-nums mt-0.5">
                      {lang === 'bn'
                        ? `সংগ্রহ: ${item.collectedAt}`
                        : `Collected: ${item.collectedAt}`}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* XP Leaderboard (Signed-in users only; display name + total XP ONLY) */}
      <section className="surface-card rounded-2xl p-5">
        <div className="flex items-center justify-between gap-2 mb-3">
          <div className="min-w-0">
            <h3 className="text-base font-bold text-[#172B4D] inline-flex items-center gap-2">
              <Trophy className="w-4 h-4 text-[#D97706]" strokeWidth={2} />
              <span>{tx(UI_COPY.garden.leaderboard, lang)}</span>
            </h3>
            <p className="text-xs text-[#718096] mt-0.5">
              {lang === 'bn'
                ? 'লগইন করা ব্যবহারকারীদের নাম ও মোট XP তালিকা'
                : 'Display name and total XP for signed-in users only'}
            </p>
          </div>
          {authUser && (
            <button
              type="button"
              disabled={leaderboardLoading}
              onClick={() => void loadLeaderboard()}
              aria-label={lang === 'bn' ? 'রিফ্রেশ' : 'Refresh'}
              className="min-h-[40px] min-w-[40px] rounded-xl bg-[#F5F8FC] hover:bg-[#EAF1FA] text-[#123B70] flex items-center justify-center cursor-pointer disabled:opacity-50"
            >
              <RefreshCw
                className={`w-4 h-4 ${leaderboardLoading ? 'animate-spin' : ''}`}
                strokeWidth={2}
              />
            </button>
          )}
        </div>

        {!authUser ? (
          <div className="rounded-xl bg-[#F5F8FC] border border-[#E6EDF5] p-4 text-center space-y-3">
            <p className="text-xs text-[#4A5568]">
              {lang === 'bn'
                ? 'লিডারবোর্ড দেখতে ও আপনার মোট XP যুক্ত করতে Google দিয়ে লগইন করুন।'
                : 'Sign in with Google to view the leaderboard and appear with your total XP.'}
            </p>
            <button
              type="button"
              disabled={authLoading}
              onClick={onGoogleSignIn}
              className="min-h-[44px] px-5 rounded-xl bg-[#123B70] hover:bg-[#1C54A2] disabled:opacity-60 text-white text-sm font-semibold cursor-pointer"
            >
              {tx(UI_COPY.profile.signInGoogle, lang)}
            </button>
          </div>
        ) : leaderboardError ? (
          <p className="text-xs text-[#B91C1C] bg-[#FEE2E2]/60 rounded-xl p-3">
            {leaderboardError}
          </p>
        ) : leaderboardLoading && leaderboard.length === 0 ? (
          <p className="text-xs text-[#718096] py-4 text-center">
            {lang === 'bn' ? 'লোড হচ্ছে...' : 'Loading leaderboard...'}
          </p>
        ) : leaderboard.length === 0 ? (
          <p className="text-xs text-[#718096] py-4 text-center">
            {lang === 'bn' ? 'এখনো কোনো স্কোর পাওয়া যায়নি।' : 'No leaderboard entries yet.'}
          </p>
        ) : (
          <div className="divide-y divide-[#EEF2F7]">
            {leaderboard.map((entry, idx) => {
              const isMe = entry.ownerId === authUser.uid;
              return (
                <div
                  key={entry.ownerId}
                  className={`py-2.5 flex items-center justify-between gap-3 ${
                    isMe ? 'bg-[#E5F7EE]/55 -mx-2 px-2 rounded-lg' : ''
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className={`w-6 text-xs font-bold tabular-nums text-center shrink-0 ${
                        idx === 0
                          ? 'text-[#D97706]'
                          : idx === 1
                            ? 'text-[#475569]'
                            : idx === 2
                              ? 'text-[#B45309]'
                              : 'text-[#94A3B8]'
                      }`}
                    >
                      #{idx + 1}
                    </span>
                    <span className="text-sm font-semibold text-[#172B4D] truncate">
                      {entry.displayName}
                    </span>
                  </div>
                  <span className="text-sm font-bold text-[#18A66A] tabular-nums whitespace-nowrap shrink-0">
                    {formatUnits(entry.totalXpEarned)} XP
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Plant Tree Picker Sheet */}
      <BottomSheet
        open={Boolean(plantSheetPlotId)}
        onClose={() => setPlantSheetPlotId(null)}
        title={tx(UI_COPY.garden.collection, lang)}
      >
        <div className="space-y-3">
          <p className="text-xs text-[#718096] tabular-nums">
            {tx(UI_COPY.home.points, lang)}: {formatUnits(state.profile.points)} ·{' '}
            {lang === 'bn'
              ? `পানি ${formatUnits(WATER_COST_POINTS)} পয়েন্ট/দিন → +${formatUnits(WATER_COIN_REWARD)} কয়েন`
              : `Water ${formatUnits(WATER_COST_POINTS)} pts/day → +${formatUnits(WATER_COIN_REWARD)} coins`}
          </p>
          {TREE_CATALOG.map((species) => {
            const affordable = state.profile.points >= species.plantCostPoints;
            return (
              <div
                key={species.id}
                className="p-4 rounded-xl border border-[#E6EDF5] bg-[#FAFCFF] flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="text-sm font-bold text-[#172B4D]">
                    {species.name[lang]}
                  </div>
                  <div className="text-xs text-[#718096] mt-0.5 tabular-nums">
                    {lang === 'bn'
                      ? `${MAX_WATERINGS_TO_GROW} বার পানি দিলে পরিণত`
                      : `Grown after ${MAX_WATERINGS_TO_GROW} waterings`}
                  </div>
                </div>
                <button
                  type="button"
                  disabled={!affordable}
                  onClick={() => {
                    if (plantSheetPlotId) {
                      onPlantTree(plantSheetPlotId, species.id);
                    }
                    setPlantSheetPlotId(null);
                  }}
                  className="min-h-[40px] px-3.5 rounded-xl bg-[#18A66A] disabled:opacity-50 disabled:cursor-not-allowed text-white text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
                >
                  {formatUnits(species.plantCostPoints)} {tx(UI_COPY.home.points, lang)}
                </button>
              </div>
            );
          })}
        </div>
      </BottomSheet>
    </div>
  );
}
