import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  Crown,
  Loader2,
  Lock,
  MailCheck,
  Medal,
  RefreshCw,
  Trophy,
} from 'lucide-react';
import { CloudProfile, LeaderboardRow, User, fetchLeaderboardTop50 } from '../../lib/firebase';
import { LEVEL_XP_STEP_HUNDREDTHS, Language, formatUnits } from '../../types/app';

interface LeaderboardScreenProps {
  lang: Language;
  user: User | null;
  cloudProfile: CloudProfile | null;
  isEmailVerified: boolean;
  onOpenAuthModal: () => void;
  onCheckVerification: () => Promise<boolean>;
  onResendVerification: () => Promise<void>;
}

const SAMPLE_LEADERBOARD_ENTRIES: Array<{
  id: string;
  name: { bn: string; en: string };
  totalXpEarned: number;
}> = [
  { id: 'sample-1', name: { bn: 'তানভীর আহমেদ', en: 'Tanvir Ahmed' }, totalXpEarned: 18550 },
  { id: 'sample-2', name: { bn: 'নুসরাত জাহান', en: 'Nusrat Jahan' }, totalXpEarned: 14225 },
  { id: 'sample-3', name: { bn: 'রাফি হাসান', en: 'Rafi Hasan' }, totalXpEarned: 9850 },
  { id: 'sample-4', name: { bn: 'সাদিয়া ইসলাম', en: 'Sadia Islam' }, totalXpEarned: 6400 },
  { id: 'sample-5', name: { bn: 'আরিফ রহমান', en: 'Arif Rahman' }, totalXpEarned: 3275 },
];

type DisplayLeaderboardRow = LeaderboardRow & { isSample?: boolean };

export function LeaderboardScreen({
  lang,
  user,
  cloudProfile,
  isEmailVerified,
  onOpenAuthModal,
  onCheckVerification,
  onResendVerification,
}: LeaderboardScreenProps) {
  const isBn = lang === 'bn';
  const [rows, setRows] = useState<LeaderboardRow[]>([]);
  const [myRank, setMyRank] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [verifyMsg, setVerifyMsg] = useState<string | null>(null);

  const loadLeaderboard = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    setError(null);
    try {
      const result = await fetchLeaderboardTop50(user, cloudProfile?.totalXpEarned ?? null);
      setRows(result.rows);
      setMyRank(result.myRank);
    } catch (err) {
      console.error('Leaderboard load error:', err);
      setError(
        isBn
          ? 'লিডারবোর্ড লোড করা যায়নি। একটু পরে আবার চেষ্টা করুন।'
          : 'Could not load the leaderboard. Please try again.'
      );
    } finally {
      setLoading(false);
    }
  }, [user, cloudProfile?.totalXpEarned, isBn]);

  useEffect(() => {
    if (user) {
      void loadLeaderboard();
    } else {
      setRows([]);
      setMyRank(null);
    }
  }, [user, loadLeaderboard]);

  const sampleNeeded = Math.max(0, 5 - rows.length);
  const hasSampleRows = sampleNeeded > 0;
  const displayRows: DisplayLeaderboardRow[] = hasSampleRows
    ? [
        ...rows.map((r) => ({ ...r, isSample: false })),
        ...SAMPLE_LEADERBOARD_ENTRIES.slice(0, sampleNeeded).map((s) => ({
          uid: s.id,
          displayName: s.name[lang],
          totalXpEarned: s.totalXpEarned,
          rank: 0,
          isSample: true,
        })),
      ]
        .sort((a, b) => b.totalXpEarned - a.totalXpEarned)
        .map((r, idx) => ({ ...r, rank: idx + 1 }))
    : rows.map((r) => ({ ...r, isSample: false }));

  if (!user) {
    return (
      <section className="surface-card rounded-3xl p-8 text-center space-y-4 max-w-lg mx-auto">
        <div className="w-16 h-16 rounded-2xl bg-[#EAF1FA] text-[#123B70] mx-auto flex items-center justify-center">
          <Lock className="w-8 h-8" strokeWidth={1.9} />
        </div>
        <h2 className="text-xl font-bold text-[#172B4D]">
          {isBn ? 'লিডারবোর্ড দেখতে লগইন করুন' : 'Sign in to view the Leaderboard'}
        </h2>
        <p className="text-sm text-[#4A5568] leading-relaxed">
          {isBn
            ? 'সেরা ৫০ জন সদস্যের র‍্যাংকিং শুধুমাত্র লগইন করা ব্যবহারকারীরা দেখতে পারেন। এখানে শুধু নাম ও XP দেখানো হয় — কখনো ইমেইল দেখানো হয় না।'
            : 'The Top 50 XP leaderboard is available only to signed-in users. Only display names and XP are shown — never email addresses.'}
        </p>
        <button
          type="button"
          onClick={onOpenAuthModal}
          className="min-h-[46px] px-6 rounded-xl bg-[#18A66A] hover:bg-[#148E5B] text-white text-sm font-bold transition-colors cursor-pointer"
        >
          {isBn ? 'লগইন / অ্যাকাউন্ট তৈরি করুন' : 'Sign In / Create Account'}
        </button>
      </section>
    );
  }

  const myLevel = cloudProfile
    ? Math.floor(cloudProfile.totalXpEarned / LEVEL_XP_STEP_HUNDREDTHS) + 1
    : 1;

  return (
    <div className="space-y-4">
      {/* Unverified email banner */}
      {!isEmailVerified && (
        <section className="rounded-2xl bg-[#FFFBEB] border border-[#FDE68A] p-4 space-y-2.5">
          <div className="flex items-start gap-2.5">
            <MailCheck className="w-5 h-5 text-[#D97706] shrink-0 mt-0.5" />
            <div className="text-xs sm:text-sm text-[#92400E] leading-relaxed">
              <div className="font-bold">
                {isBn ? 'ইমেইল এখনো যাচাই করা হয়নি' : 'Verify your email to join the ranking'}
              </div>
              <p className="mt-0.5">
                {isBn
                  ? 'আপনার XP লিডারবোর্ডে যুক্ত করতে ইমেইল ইনবক্সের ভেরিফিকেশন লিংকে ক্লিক করুন।'
                  : 'Click the verification link sent to your email to start recording XP on the leaderboard.'}
              </p>
            </div>
          </div>
          {verifyMsg && <div className="text-xs font-semibold text-[#047857] pl-7">{verifyMsg}</div>}
          <div className="flex flex-wrap gap-2 pl-7">
            <button
              type="button"
              onClick={async () => {
                const ok = await onCheckVerification();
                setVerifyMsg(
                  ok
                    ? isBn
                      ? 'ইমেইল যাচাই সম্পন্ন হয়েছে!'
                      : 'Email verified!'
                    : isBn
                      ? 'এখনো যাচাই হয়নি। ইনবক্স চেক করুন।'
                      : 'Not verified yet. Please check your inbox.'
                );
              }}
              className="min-h-[36px] px-3.5 rounded-lg bg-[#D97706] text-white text-xs font-semibold cursor-pointer"
            >
              {isBn ? 'আমি ভেরিফাই করেছি' : "I've Verified"}
            </button>
            <button
              type="button"
              onClick={async () => {
                await onResendVerification();
                setVerifyMsg(
                  isBn ? 'নতুন যাচাই লিংক পাঠানো হয়েছে।' : 'Verification link resent.'
                );
              }}
              className="min-h-[36px] px-3.5 rounded-lg bg-white border border-[#FCD34D] text-[#92400E] text-xs font-semibold cursor-pointer"
            >
              {isBn ? 'আবার লিংক পাঠান' : 'Resend Link'}
            </button>
          </div>
        </section>
      )}

      {/* My Rank Summary Card */}
      <section className="hero-navy-surface rounded-3xl p-5 text-white flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3.5 min-w-0">
          <div className="w-12 h-12 rounded-2xl bg-white/15 flex items-center justify-center shrink-0">
            <Trophy className="w-6 h-6 text-[#FDE68A]" strokeWidth={2} />
          </div>
          <div className="min-w-0">
            <div className="text-xs text-white/75">
              {isBn ? 'আমার র‍্যাংক' : 'My Rank'}
            </div>
            <div className="text-2xl font-extrabold tabular-nums">
              {myRank ? `#${myRank}` : '—'}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-5 tabular-nums">
          <div className="text-right">
            <div className="text-xs text-white/75">{isBn ? 'নাম' : 'Name'}</div>
            <div className="text-sm font-bold truncate max-w-[140px]">
              {cloudProfile?.displayName || user.displayName || (isBn ? 'সদস্য' : 'Member')}
            </div>
          </div>
          <div className="text-right">
            <div className="text-xs text-white/75">XP</div>
            <div className="text-base font-extrabold text-[#6EE7B7]">
              {cloudProfile ? formatUnits(cloudProfile.totalXpEarned) : '0'}
            </div>
          </div>
          <div className="text-right hidden sm:block">
            <div className="text-xs text-white/75">{isBn ? 'লেভেল' : 'Level'}</div>
            <div className="text-base font-extrabold">Lv.{myLevel}</div>
          </div>
        </div>
      </section>

      {/* Top 50 Table */}
      <section className="surface-card rounded-3xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#EEF2F7] flex items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-[#172B4D]">
              {isBn ? 'শীর্ষ ৫০ লিডারবোর্ড' : 'Top 50 Leaderboard'}
            </h2>
            <p className="text-xs text-[#718096] mt-0.5">
              {isBn
                ? 'শুধুমাত্র নাম ও মোট XP দেখানো হয় (ইমেইল কখনো প্রকাশিত হয় না)'
                : 'Displays only name and total XP (emails are never shown)'}
            </p>
          </div>
          <button
            type="button"
            disabled={loading}
            onClick={() => void loadLeaderboard()}
            aria-label={isBn ? 'রিফ্রেশ' : 'Refresh'}
            className="min-h-[38px] px-3 rounded-xl bg-[#F5F8FC] hover:bg-[#EAF1FA] text-[#123B70] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>{isBn ? 'রিফ্রেশ' : 'Refresh'}</span>
          </button>
        </div>

        {hasSampleRows && !loading && !error && (
          <div className="px-5 py-2.5 bg-[#EFF6FF] border-b border-[#DBEAFE] text-[11px] sm:text-xs text-[#1E40AF] leading-relaxed">
            {isBn
              ? `প্রিভিউ মোড: রিয়েল সদস্য সংখ্যা ৫ জন না হওয়া পর্যন্ত ${sampleNeeded}টি নমুনা এন্ট্রি দেখানো হচ্ছে। আসল সদস্যদের ডেটা এলে নমুনাগুলো স্বয়ংক্রিয়ভাবে বাদ হয়ে যাবে।`
              : `Preview mode: showing ${sampleNeeded} sample ${sampleNeeded === 1 ? 'entry' : 'entries'} until 5 real members join. Sample entries are automatically replaced as real data arrives.`}
          </div>
        )}

        {loading && rows.length === 0 ? (
          <div className="py-12 flex items-center justify-center gap-2 text-sm text-[#718096]">
            <Loader2 className="w-4 h-4 animate-spin" />
            <span>{isBn ? 'লোড হচ্ছে...' : 'Loading...'}</span>
          </div>
        ) : error ? (
          <div className="p-6 flex items-center justify-center gap-2 text-sm text-[#B91C1C]">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        ) : (
          <div className="divide-y divide-[#EEF2F7]">
            {displayRows.map((row) => {
              const isMe = !row.isSample && row.uid === user.uid;
              const rowLevel = Math.floor(row.totalXpEarned / LEVEL_XP_STEP_HUNDREDTHS) + 1;
              return (
                <div
                  key={row.uid}
                  className={`px-5 py-3.5 flex items-center justify-between gap-3 transition-colors ${
                    isMe
                      ? 'bg-[#ECFDF5]'
                      : row.isSample
                        ? 'bg-[#FAFCFF]/70'
                        : 'hover:bg-[#FAFCFF]'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`w-8 h-8 rounded-xl flex items-center justify-center text-xs font-extrabold tabular-nums shrink-0 ${
                        row.rank === 1
                          ? 'bg-[#FEF3C7] text-[#B45309]'
                          : row.rank === 2
                            ? 'bg-[#E2E8F0] text-[#334155]'
                            : row.rank === 3
                              ? 'bg-[#FFEDD5] text-[#C2410C]'
                              : 'bg-[#F5F8FC] text-[#4A5568]'
                      }`}
                    >
                      {row.rank === 1 ? (
                        <Crown className="w-4 h-4" />
                      ) : row.rank <= 3 ? (
                        <Medal className="w-4 h-4" />
                      ) : (
                        row.rank
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-[#172B4D] truncate flex items-center gap-1.5">
                        <span className="truncate">{row.displayName}</span>
                        {isMe && (
                          <span className="text-[11px] font-bold text-[#18A66A] shrink-0">
                            ({isBn ? 'আপনি' : 'You'})
                          </span>
                        )}
                        {row.isSample && (
                          <span className="px-1.5 py-0.5 rounded bg-[#E2E8F0] text-[#475569] text-[10px] font-semibold shrink-0">
                            {isBn ? 'নমুনা' : 'Sample'}
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-[#718096] tabular-nums">
                        Lv.{rowLevel}
                      </div>
                    </div>
                  </div>
                  <div className="text-sm font-extrabold text-[#123B70] tabular-nums shrink-0">
                    {formatUnits(row.totalXpEarned)} XP
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
