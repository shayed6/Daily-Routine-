import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertCircle,
  Award,
  BarChart3,
  CalendarPlus,
  Check,
  Clock,
  Download,
  History,
  Image as ImageIcon,
  Loader2,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Star,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ADMIN_EMAIL,
  AdminUserRow,
  AdminXpDayRow,
  AdminXpEventRow,
  CloudEventRecord,
  User,
  adminDeleteEvent,
  adminDeleteUserCloudRecords,
  adminSaveEvent,
  adminUpdateLeaderboardEntry,
  fetchAllLeaderboardUsers,
  fetchCloudEvents,
  fetchUserXpAudit,
  sanitizeBannerUrl,
} from '../../lib/firebase';
import {
  ASSETS,
  EVENT_BANNER_PRESETS,
  LEVEL_XP_STEP_HUNDREDTHS,
  Language,
  XP_SCALE,
  formatUnits,
  xpHundredthsToDisplay,
} from '../../types/app';
import { SafeImage } from '../ui/SafeImage';

interface AdminScreenProps {
  lang: Language;
  user: User | null;
  isAdmin: boolean;
  onOpenAuthModal: () => void;
  onNotify: (msg: string) => void;
  onEventsChanged?: () => void;
}

type AdminTab = 'overview' | 'users' | 'events';
type EventCategoryValue = 'health' | 'focus' | 'learning' | 'community';
type UserSort = 'xp_desc' | 'recent' | 'name_asc';
type UserFilter = 'all' | 'active_7d' | 'zero_xp';

const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

function formatDhakaTime(ms: number | null, lang: Language): string {
  if (!ms) return '—';
  try {
    return new Date(ms).toLocaleString(lang === 'bn' ? 'bn-BD' : 'en-US', {
      timeZone: 'Asia/Dhaka',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '—';
  }
}

function escapeCsvCell(value: string | number): string {
  const str = String(value);
  // Neutralize CSV formula injection if display name starts with =, +, -, or @
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  if (safe.includes(',') || safe.includes('"') || safe.includes('\n')) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

export function AdminScreen({
  lang,
  user,
  isAdmin,
  onOpenAuthModal,
  onNotify,
  onEventsChanged,
}: AdminScreenProps) {
  const isBn = lang === 'bn';
  const [activeTab, setActiveTab] = useState<AdminTab>('overview');
  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<UserSort>('xp_desc');
  const [filterBy, setFilterBy] = useState<UserFilter>('all');

  // Edit modal
  const [editingUser, setEditingUser] = useState<AdminUserRow | null>(null);
  const [editName, setEditName] = useState('');
  const [editXp, setEditXp] = useState('');
  const [editBusy, setEditBusy] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);

  // Reset XP confirm modal
  const [resettingUser, setResettingUser] = useState<AdminUserRow | null>(null);
  const [resetBusy, setResetBusy] = useState(false);

  // Delete confirm modal
  const [deletingUser, setDeletingUser] = useState<AdminUserRow | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);

  // Audit drawer/modal
  const [auditUser, setAuditUser] = useState<AdminUserRow | null>(null);
  const [auditLoading, setAuditLoading] = useState(false);
  const [auditDays, setAuditDays] = useState<AdminXpDayRow[]>([]);
  const [auditEvents, setAuditEvents] = useState<AdminXpEventRow[]>([]);
  const [auditError, setAuditError] = useState<string | null>(null);

  // Events manager state
  const [cloudEvents, setCloudEvents] = useState<CloudEventRecord[]>([]);
  const [eventsLoading, setEventsLoading] = useState(false);
  const [eventModalOpen, setEventModalOpen] = useState(false);
  const [editingEventId, setEditingEventId] = useState<string | null>(null);
  const [evTitleBn, setEvTitleBn] = useState('');
  const [evTitleEn, setEvTitleEn] = useState('');
  const [evDescBn, setEvDescBn] = useState('');
  const [evDescEn, setEvDescEn] = useState('');
  const [evCategory, setEvCategory] = useState<EventCategoryValue>('health');
  const [evXp, setEvXp] = useState('0.5');
  const [evTarget, setEvTarget] = useState('7');
  const [evDaysLeft, setEvDaysLeft] = useState('7');
  const [evDurationBn, setEvDurationBn] = useState('৭ দিন');
  const [evDurationEn, setEvDurationEn] = useState('7 days');
  const [evUnitBn, setEvUnitBn] = useState('দিন');
  const [evUnitEn, setEvUnitEn] = useState('days');
  const [evBadgeBn, setEvBadgeBn] = useState('');
  const [evBadgeEn, setEvBadgeEn] = useState('');
  const [evFeatured, setEvFeatured] = useState(false);
  const [evImageUrl, setEvImageUrl] = useState<string>(ASSETS.featuredBanner);
  const [evBusy, setEvBusy] = useState(false);
  const [evError, setEvError] = useState<string | null>(null);
  const [deletingEvent, setDeletingEvent] = useState<CloudEventRecord | null>(null);
  const [deleteEvBusy, setDeleteEvBusy] = useState(false);

  const loadUsers = useCallback(async () => {
    if (!isAdmin) return;
    setLoading(true);
    setError(null);
    try {
      const list = await fetchAllLeaderboardUsers();
      setUsers(list);
    } catch (err) {
      console.error('Admin load users failed:', err);
      setError(
        isBn
          ? 'সদস্যদের তালিকা লোড করা যায়নি। আপনি ভেরিফায়েড এডমিন ইমেইলে লগইন আছেন কিনা নিশ্চিত করুন।'
          : 'Could not load cloud members. Please verify you are signed in with the verified admin email.'
      );
    } finally {
      setLoading(false);
    }
  }, [isAdmin, isBn]);

  const loadEvents = useCallback(async () => {
    if (!isAdmin) return;
    setEventsLoading(true);
    try {
      const list = await fetchCloudEvents();
      setCloudEvents(list);
    } catch (err) {
      console.error('Admin load events failed:', err);
    } finally {
      setEventsLoading(false);
    }
  }, [isAdmin]);

  useEffect(() => {
    if (isAdmin) {
      void loadUsers();
      void loadEvents();
    } else {
      setUsers([]);
      setCloudEvents([]);
    }
  }, [isAdmin, loadUsers, loadEvents]);

  const openCreateEvent = () => {
    setEditingEventId(null);
    setEvTitleBn('');
    setEvTitleEn('');
    setEvDescBn('');
    setEvDescEn('');
    setEvCategory('health');
    setEvXp('0.5');
    setEvTarget('7');
    setEvDaysLeft('7');
    setEvDurationBn('৭ দিন');
    setEvDurationEn('7 days');
    setEvUnitBn('দিন');
    setEvUnitEn('days');
    setEvBadgeBn('');
    setEvBadgeEn('');
    setEvFeatured(false);
    setEvImageUrl(ASSETS.featuredBanner);
    setEvError(null);
    setEventModalOpen(true);
  };

  const openEditEvent = (ev: CloudEventRecord) => {
    setEditingEventId(ev.id);
    setEvTitleBn(ev.title.bn);
    setEvTitleEn(ev.title.en);
    setEvDescBn(ev.description.bn);
    setEvDescEn(ev.description.en);
    setEvCategory(ev.category);
    setEvXp(formatUnits(ev.xpReward));
    setEvTarget(String(ev.target));
    setEvDaysLeft(String(ev.daysLeft));
    setEvDurationBn(ev.durationLabel.bn);
    setEvDurationEn(ev.durationLabel.en);
    setEvUnitBn(ev.unit.bn);
    setEvUnitEn(ev.unit.en);
    setEvBadgeBn(ev.badgeTitle.bn);
    setEvBadgeEn(ev.badgeTitle.en);
    setEvFeatured(ev.featured);
    setEvImageUrl(ev.imageUrl || ASSETS.featuredBanner);
    setEvError(null);
    setEventModalOpen(true);
  };

  const handleSaveEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    setEvError(null);
    const titleBn = evTitleBn.trim() || evTitleEn.trim();
    const titleEn = evTitleEn.trim() || evTitleBn.trim();
    if (!titleBn || !titleEn) {
      setEvError(isBn ? 'ইভেন্টের শিরোনাম লিখুন।' : 'Please enter an event title.');
      return;
    }
    const parsedXp = Number(evXp);
    if (!Number.isFinite(parsedXp) || parsedXp < 0 || parsedXp > 1000) {
      setEvError(
        isBn ? 'সঠিক XP মান দিন (০ থেকে ১০০০)।' : 'Enter a valid XP reward between 0 and 1000.'
      );
      return;
    }
    const parsedTarget = Math.max(1, Math.min(3650, Math.round(Number(evTarget) || 1)));
    const parsedDays = Math.max(0, Math.min(3650, Math.round(Number(evDaysLeft) || 0)));
    const rawUrl = evImageUrl.trim();
    const safeUrl = sanitizeBannerUrl(rawUrl);
    if (rawUrl && !safeUrl) {
      setEvError(
        isBn
          ? 'ব্যানার লিংক অবশ্যই https:// দিয়ে শুরু হতে হবে অথবা নিচের প্রিসেট থেকে বাছুন।'
          : 'Banner URL must start with https:// or be selected from the presets below.'
      );
      return;
    }

    setEvBusy(true);
    try {
      const saved = await adminSaveEvent({
        id: editingEventId ?? undefined,
        title: { bn: titleBn, en: titleEn },
        description: { bn: evDescBn.trim(), en: evDescEn.trim() },
        category: evCategory,
        xpReward: Math.round(parsedXp * XP_SCALE),
        target: parsedTarget,
        daysLeft: parsedDays,
        durationLabel: {
          bn: evDurationBn.trim() || `${parsedDays} দিন`,
          en: evDurationEn.trim() || `${parsedDays} days`,
        },
        unit: {
          bn: evUnitBn.trim() || 'দিন',
          en: evUnitEn.trim() || 'days',
        },
        badgeTitle: {
          bn: evBadgeBn.trim(),
          en: evBadgeEn.trim(),
        },
        featured: evFeatured,
        imageUrl: safeUrl,
      });
      setCloudEvents((prev) => {
        const filtered = prev.filter((item) => item.id !== saved.id);
        return [saved, ...filtered];
      });
      setEventModalOpen(false);
      onEventsChanged?.();
      onNotify(
        isBn
          ? editingEventId
            ? 'ইভেন্ট আপডেট হয়েছে'
            : 'নতুন ইভেন্ট যুক্ত হয়েছে'
          : editingEventId
            ? 'Event updated'
            : 'Event published'
      );
    } catch (err) {
      console.error('Admin save event failed:', err);
      setEvError(
        isBn
          ? 'ইভেন্ট সেভ করা যায়নি। Firestore Rules ডিপ্লয় করা আছে কিনা ও আপনার এডমিন অনুমতি যাচাই করুন।'
          : 'Could not save event. Confirm Firestore rules are deployed and admin account is verified.'
      );
    } finally {
      setEvBusy(false);
    }
  };

  const handleConfirmDeleteEvent = async () => {
    if (!deletingEvent) return;
    setDeleteEvBusy(true);
    try {
      await adminDeleteEvent(deletingEvent.id);
      setCloudEvents((prev) => prev.filter((ev) => ev.id !== deletingEvent.id));
      setDeletingEvent(null);
      onEventsChanged?.();
      onNotify(isBn ? 'ইভেন্ট মুছে ফেলা হয়েছে' : 'Event deleted');
    } catch (err) {
      console.error('Admin delete event failed:', err);
      onNotify(isBn ? 'ইভেন্ট মুছে ফেলা যায়নি।' : 'Could not delete event.');
    } finally {
      setDeleteEvBusy(false);
    }
  };

  const metrics = useMemo(() => {
    const now = Date.now();
    const totalUsers = users.length;
    const totalXpHundredths = users.reduce((sum, u) => sum + u.totalXpEarned, 0);
    const avgXpHundredths = totalUsers > 0 ? Math.round(totalXpHundredths / totalUsers) : 0;
    const topXpHundredths = totalUsers > 0 ? users[0].totalXpEarned : 0;
    const active7d = users.filter(
      (u) => u.updatedAtMs !== null && now - u.updatedAtMs <= SEVEN_DAYS_MS
    ).length;
    const zeroXpCount = users.filter((u) => u.totalXpEarned === 0).length;
    return {
      totalUsers,
      totalXpHundredths,
      avgXpHundredths,
      topXpHundredths,
      active7d,
      zeroXpCount,
    };
  }, [users]);

  const tierChartData = useMemo(() => {
    const counts = { beginner: 0, achiever: 0, expert: 0, master: 0 };
    for (const u of users) {
      const lvl = Math.floor(u.totalXpEarned / LEVEL_XP_STEP_HUNDREDTHS) + 1;
      if (lvl >= 15) counts.master += 1;
      else if (lvl >= 10) counts.expert += 1;
      else if (lvl >= 5) counts.achiever += 1;
      else counts.beginner += 1;
    }
    return [
      { name: isBn ? 'Lv.1-4' : 'Lv.1–4', users: counts.beginner, color: '#2468C9' },
      { name: isBn ? 'Lv.5-9' : 'Lv.5–9', users: counts.achiever, color: '#18A66A' },
      { name: isBn ? 'Lv.10-14' : 'Lv.10–14', users: counts.expert, color: '#D97706' },
      { name: isBn ? 'Lv.15+' : 'Lv.15+', users: counts.master, color: '#123B70' },
    ];
  }, [users, isBn]);

  const topMembersChartData = useMemo(() => {
    return users.slice(0, 10).map((u) => ({
      name: u.displayName.length > 14 ? `${u.displayName.slice(0, 13)}…` : u.displayName,
      xp: xpHundredthsToDisplay(u.totalXpEarned),
    }));
  }, [users]);

  const filteredUsers = useMemo(() => {
    const now = Date.now();
    const q = searchQuery.trim().toLowerCase();
    const matched = users.filter((u) => {
      if (filterBy === 'active_7d') {
        if (!u.updatedAtMs || now - u.updatedAtMs > SEVEN_DAYS_MS) return false;
      } else if (filterBy === 'zero_xp') {
        if (u.totalXpEarned !== 0) return false;
      }
      if (!q) return true;
      return u.displayName.toLowerCase().includes(q) || u.uid.toLowerCase().includes(q);
    });

    if (sortBy === 'recent') {
      return [...matched].sort((a, b) => (b.updatedAtMs ?? 0) - (a.updatedAtMs ?? 0));
    }
    if (sortBy === 'name_asc') {
      return [...matched].sort((a, b) => a.displayName.localeCompare(b.displayName));
    }
    return [...matched].sort((a, b) => b.totalXpEarned - a.totalXpEarned);
  }, [users, searchQuery, filterBy, sortBy]);

  const reRank = (list: AdminUserRow[]): AdminUserRow[] =>
    [...list]
      .sort((a, b) => b.totalXpEarned - a.totalXpEarned)
      .map((u, i) => ({ ...u, rank: i + 1 }));

  const openEdit = (row: AdminUserRow) => {
    setEditingUser(row);
    setEditName(row.displayName);
    setEditXp(formatUnits(row.totalXpEarned));
    setEditError(null);
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingUser) return;
    setEditError(null);

    const trimmedName = editName.trim();
    if (trimmedName.length < 1 || trimmedName.length > 60) {
      setEditError(isBn ? 'নাম ১ থেকে ৬০ অক্ষরের মধ্যে হতে হবে।' : 'Name must be 1–60 characters.');
      return;
    }

    const parsedXp = Number(editXp);
    if (!Number.isFinite(parsedXp) || parsedXp < 0 || parsedXp > 1000000) {
      setEditError(isBn ? 'সঠিক XP মান দিন (০ বা বেশি)।' : 'Enter a valid XP value (0 or greater).');
      return;
    }

    const xpHundredths = Math.round(parsedXp * XP_SCALE);
    setEditBusy(true);
    try {
      const updated = await adminUpdateLeaderboardEntry(editingUser.uid, trimmedName, xpHundredths);
      setUsers((prev) =>
        reRank(
          prev.map((u) =>
            u.uid === editingUser.uid
              ? {
                  ...u,
                  displayName: updated.displayName,
                  totalXpEarned: updated.totalXpEarned,
                  updatedAtMs: Date.now(),
                }
              : u
          )
        )
      );
      setEditingUser(null);
      onNotify(isBn ? 'সদস্যের তথ্য আপডেট হয়েছে' : 'Member updated');
    } catch (err) {
      console.error('Admin update failed:', err);
      setEditError(
        isBn ? 'আপডেট করা যায়নি। অনুমতি যাচাই করুন।' : 'Update failed. Check admin permissions.'
      );
    } finally {
      setEditBusy(false);
    }
  };

  const handleConfirmResetXp = async () => {
    if (!resettingUser) return;
    setResetBusy(true);
    try {
      const updated = await adminUpdateLeaderboardEntry(
        resettingUser.uid,
        resettingUser.displayName,
        0
      );
      setUsers((prev) =>
        reRank(
          prev.map((u) =>
            u.uid === resettingUser.uid
              ? {
                  ...u,
                  totalXpEarned: updated.totalXpEarned,
                  updatedAtMs: Date.now(),
                }
              : u
          )
        )
      );
      setResettingUser(null);
      onNotify(isBn ? 'XP রিসেট করে ০ করা হয়েছে' : 'Member XP reset to 0');
    } catch (err) {
      console.error('Admin reset XP failed:', err);
      onNotify(isBn ? 'XP রিসেট করা যায়নি।' : 'Could not reset XP.');
    } finally {
      setResetBusy(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deletingUser) return;
    setDeleteBusy(true);
    try {
      await adminDeleteUserCloudRecords(deletingUser.uid);
      setUsers((prev) => reRank(prev.filter((u) => u.uid !== deletingUser.uid)));
      setDeletingUser(null);
      onNotify(isBn ? 'সদস্যের ক্লাউড রেকর্ড মুছে ফেলা হয়েছে' : 'Member cloud records removed');
    } catch (err) {
      console.error('Admin delete failed:', err);
      onNotify(isBn ? 'মুছে ফেলা যায়নি। আবার চেষ্টা করুন।' : 'Could not delete records.');
    } finally {
      setDeleteBusy(false);
    }
  };

  const handleExportCsv = () => {
    const header = ['Rank', 'DisplayName', 'Level', 'TotalXP', 'UpdatedAtAsiaDhaka'].join(',');
    const lines = users.map((u) => {
      const lvl = Math.floor(u.totalXpEarned / LEVEL_XP_STEP_HUNDREDTHS) + 1;
      const updated = u.updatedAtMs
        ? new Date(u.updatedAtMs).toLocaleString('en-CA', { timeZone: 'Asia/Dhaka' })
        : '';
      return [
        escapeCsvCell(u.rank),
        escapeCsvCell(u.displayName),
        escapeCsvCell(lvl),
        escapeCsvCell(formatUnits(u.totalXpEarned)),
        escapeCsvCell(updated),
      ].join(',');
    });
    const csv = [header, ...lines].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `leaderboard-report-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    onNotify(isBn ? 'CSV রিপোর্ট ডাউনলোড হয়েছে' : 'CSV report exported');
  };

  const openAudit = async (row: AdminUserRow) => {
    setAuditUser(row);
    setAuditLoading(true);
    setAuditDays([]);
    setAuditEvents([]);
    setAuditError(null);
    try {
      const result = await fetchUserXpAudit(row.uid);
      setAuditDays(result.days);
      setAuditEvents(result.events);
    } catch (err) {
      console.error('Admin audit fetch failed:', err);
      setAuditError(isBn ? 'XP লগ লোড করা যায়নি।' : 'Could not load XP audit logs.');
    } finally {
      setAuditLoading(false);
    }
  };

  if (!user || !isAdmin) {
    return (
      <section className="surface-card rounded-3xl p-8 text-center space-y-4 max-w-lg mx-auto">
        <div className="w-16 h-16 rounded-2xl bg-[#FEF2F2] text-[#B91C1C] mx-auto flex items-center justify-center">
          <ShieldAlert className="w-8 h-8" strokeWidth={1.9} />
        </div>
        <h2 className="text-xl font-bold text-[#172B4D]">
          {isBn ? 'এডমিন প্রবেশাধিকার সংরক্ষিত' : 'Admin Access Restricted'}
        </h2>
        <p className="text-sm text-[#4A5568] leading-relaxed">
          {!user
            ? isBn
              ? `এডমিন প্যানেল খুলতে ভেরিফায়েড এডমিন ইমেইল (${ADMIN_EMAIL}) দিয়ে লগইন করুন।`
              : `Sign in with the verified admin email (${ADMIN_EMAIL}) to access the Admin Panel.`
            : !user.emailVerified && user.email?.toLowerCase() === ADMIN_EMAIL
              ? isBn
                ? 'এডমিন প্যানেল ব্যবহার করতে আগে আপনার ইমেইল ভেরিফাই করুন।'
                : 'Please verify your email address before accessing the Admin Panel.'
              : isBn
                ? 'এই অ্যাকাউন্টের এডমিন প্যানেলে প্রবেশের অনুমতি নেই। সব অনুমতি সার্ভার-সাইড Firestore Rules দ্বারা যাচাই করা হয়।'
                : 'This account does not have admin permission. Access is enforced server-side by Firestore Security Rules.'}
        </p>
        {!user && (
          <button
            type="button"
            onClick={onOpenAuthModal}
            className="min-h-[44px] px-6 rounded-xl bg-[#123B70] hover:bg-[#0E2E57] text-white text-sm font-bold transition-colors cursor-pointer"
          >
            {isBn ? 'লগইন করুন' : 'Sign In'}
          </button>
        )}
      </section>
    );
  }

  return (
    <div className="space-y-5">
      {/* Header Banner */}
      <section className="hero-navy-surface rounded-3xl p-5 sm:p-6 text-white flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3.5 min-w-0">
          <div className="w-12 h-12 rounded-2xl bg-white/15 flex items-center justify-center shrink-0">
            <ShieldCheck className="w-6 h-6 text-[#6EE7B7]" strokeWidth={2.1} />
          </div>
          <div className="min-w-0">
            <h2 className="text-lg sm:text-xl font-extrabold truncate">
              {isBn ? 'এডমিন কন্ট্রোল প্যানেল' : 'Admin Control Panel'}
            </h2>
            <p className="text-xs text-white/75 truncate mt-0.5">
              {user.email} · {isBn ? 'সার্ভার-ভেরিফায়েড এডমিন' : 'Verified Admin'}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={users.length === 0}
            onClick={handleExportCsv}
            className="min-h-[40px] px-3.5 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
          >
            <Download className="w-4 h-4" />
            <span>{isBn ? 'CSV রিপোর্ট' : 'Export CSV'}</span>
          </button>
          <button
            type="button"
            disabled={loading}
            onClick={() => void loadUsers()}
            className="min-h-[40px] px-3.5 rounded-xl bg-[#18A66A] hover:bg-[#148E5B] text-white text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            <span>{isBn ? 'রিফ্রেশ' : 'Refresh'}</span>
          </button>
        </div>
      </section>

      {/* Section Switcher Tabs */}
      <div className="flex flex-wrap gap-1 p-1 bg-white border border-[#E6EDF5] rounded-2xl shadow-xs w-fit max-w-full">
        <button
          type="button"
          onClick={() => setActiveTab('overview')}
          className={`min-h-[40px] px-3.5 sm:px-4 rounded-xl text-xs sm:text-sm font-bold inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap ${
            activeTab === 'overview'
              ? 'bg-[#123B70] text-white'
              : 'text-[#4A5568] hover:text-[#123B70]'
          }`}
        >
          <BarChart3 className="w-4 h-4" />
          <span>{isBn ? 'পরিসংখ্যান' : 'Platform Stats'}</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('users')}
          className={`min-h-[40px] px-3.5 sm:px-4 rounded-xl text-xs sm:text-sm font-bold inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap ${
            activeTab === 'users'
              ? 'bg-[#123B70] text-white'
              : 'text-[#4A5568] hover:text-[#123B70]'
          }`}
        >
          <Users className="w-4 h-4" />
          <span>
            {isBn ? `সদস্য ও মডারেশন (${metrics.totalUsers})` : `Users (${metrics.totalUsers})`}
          </span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('events')}
          className={`min-h-[40px] px-3.5 sm:px-4 rounded-xl text-xs sm:text-sm font-bold inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap ${
            activeTab === 'events'
              ? 'bg-[#18A66A] text-white'
              : 'text-[#4A5568] hover:text-[#123B70]'
          }`}
        >
          <CalendarPlus className="w-4 h-4" />
          <span>{isBn ? `ইভেন্ট (${cloudEvents.length})` : `Events (${cloudEvents.length})`}</span>
        </button>
      </div>

      {/* Summary KPIs */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          {
            label: isBn ? 'মোট ক্লাউড সদস্য' : 'Cloud Members',
            value: String(metrics.totalUsers),
            sub: isBn ? `${metrics.zeroXpCount} জন ০ XP` : `${metrics.zeroXpCount} at 0 XP`,
            color: 'text-[#123B70]',
          },
          {
            label: isBn ? 'সক্রিয় (গত ৭ দিন)' : 'Active (7 Days)',
            value: String(metrics.active7d),
            sub:
              metrics.totalUsers > 0
                ? `${Math.round((metrics.active7d / metrics.totalUsers) * 100)}%`
                : '0%',
            color: 'text-[#0D9488]',
          },
          {
            label: isBn ? 'মোট অর্জিত XP' : 'Combined XP',
            value: formatUnits(metrics.totalXpHundredths),
            sub: `${isBn ? 'গড়' : 'Avg'}: ${formatUnits(metrics.avgXpHundredths)}`,
            color: 'text-[#18A66A]',
          },
          {
            label: isBn ? 'সর্বোচ্চ XP' : 'Top Score XP',
            value: formatUnits(metrics.topXpHundredths),
            sub: users[0] ? users[0].displayName : '—',
            color: 'text-[#D97706]',
          },
        ].map((card) => (
          <div key={card.label} className="surface-card rounded-2xl p-4 min-w-0">
            <div className="text-xs text-[#718096] truncate">{card.label}</div>
            <div className={`mt-1 text-2xl font-extrabold tabular-nums ${card.color}`}>
              {card.value}
            </div>
            <div className="mt-0.5 text-[11px] text-[#718096] truncate tabular-nums">
              {card.sub}
            </div>
          </div>
        ))}
      </section>

      {error && (
        <div className="rounded-2xl bg-[#FEF2F2] border border-[#FECACA] px-4 py-3 flex items-center gap-2 text-sm text-[#B91C1C]">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* TAB 1: Platform Statistics */}
      {activeTab === 'overview' && (
        <div className="space-y-4">
          {loading && users.length === 0 ? (
            <div className="surface-card rounded-3xl py-14 flex items-center justify-center gap-2 text-sm text-[#718096]">
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>{isBn ? 'পরিসংখ্যান লোড হচ্ছে...' : 'Loading statistics...'}</span>
            </div>
          ) : users.length === 0 ? (
            <div className="surface-card rounded-3xl py-14 px-5 text-center text-sm text-[#718096]">
              {isBn
                ? 'এখনো কোনো ভেরিফায়েড ক্লাউড সদস্য নেই। সদস্য যুক্ত হলে এখানে চার্ট দেখা যাবে।'
                : 'No verified cloud members yet. Charts will appear once users sign in and earn XP.'}
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
              {/* Top 10 XP Bar Chart */}
              <section className="lg:col-span-7 surface-card rounded-3xl p-5">
                <div className="mb-4">
                  <h3 className="text-base font-bold text-[#172B4D]">
                    {isBn ? 'শীর্ষ ১০ সদস্যের XP' : 'Top 10 Leaderboard XP'}
                  </h3>
                  <p className="text-xs text-[#718096] mt-0.5">
                    {isBn
                      ? 'রিয়েল-টাইম লিডারবোর্ড ডেটা থেকে তৈরি'
                      : 'Calculated directly from live Firestore leaderboard records'}
                  </p>
                </div>
                <div className="w-full h-64">
                  <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                    <BarChart
                      data={topMembersChartData}
                      margin={{ top: 8, right: 12, left: -12, bottom: 20 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#E6EDF5" vertical={false} />
                      <XAxis
                        dataKey="name"
                        tick={{ fill: '#4A5568', fontSize: 11 }}
                        axisLine={{ stroke: '#E6EDF5' }}
                        tickLine={false}
                        interval={0}
                        angle={-20}
                        textAnchor="end"
                        height={48}
                      />
                      <YAxis
                        tick={{ fill: '#718096', fontSize: 11 }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <Tooltip
                        cursor={{ fill: '#F5F8FC' }}
                        contentStyle={{
                          borderRadius: '12px',
                          border: '1px solid #E6EDF5',
                          boxShadow: '0 8px 20px rgba(18, 59, 112, 0.08)',
                          fontSize: '12px',
                        }}
                        formatter={(value) => [`${value} XP`, 'XP']}
                      />
                      <Bar dataKey="xp" fill="#2468C9" radius={[6, 6, 0, 0]} maxBarSize={36} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </section>

              {/* Level Tier Distribution */}
              <section className="lg:col-span-5 surface-card rounded-3xl p-5">
                <div className="mb-4">
                  <h3 className="text-base font-bold text-[#172B4D]">
                    {isBn ? 'লেভেল অনুযায়ী সদস্য' : 'Members by Level Tier'}
                  </h3>
                  <p className="text-xs text-[#718096] mt-0.5">
                    {isBn ? 'প্রতি ১০০ XP = ১ লেভেল' : '100 XP per level'}
                  </p>
                </div>
                <div className="w-full h-64">
                  <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                    <BarChart
                      data={tierChartData}
                      layout="vertical"
                      margin={{ top: 6, right: 20, left: 6, bottom: 6 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#E6EDF5" horizontal={false} />
                      <XAxis
                        type="number"
                        allowDecimals={false}
                        tick={{ fill: '#718096', fontSize: 11 }}
                        axisLine={{ stroke: '#E6EDF5' }}
                        tickLine={false}
                      />
                      <YAxis
                        type="category"
                        dataKey="name"
                        width={68}
                        tick={{ fill: '#172B4D', fontSize: 12, fontWeight: 600 }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <Tooltip
                        cursor={{ fill: '#F5F8FC' }}
                        contentStyle={{
                          borderRadius: '12px',
                          border: '1px solid #E6EDF5',
                          boxShadow: '0 8px 20px rgba(18, 59, 112, 0.08)',
                          fontSize: '12px',
                        }}
                        formatter={(value) => [
                          value,
                          isBn ? 'সদস্য' : 'Members',
                        ]}
                      />
                      <Bar dataKey="users" radius={[0, 8, 8, 0]} barSize={26}>
                        {tierChartData.map((entry) => (
                          <Cell key={entry.name} fill={entry.color} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </section>
            </div>
          )}

          {/* Privacy & Scope note */}
          <div className="rounded-2xl bg-[#F5F8FC] border border-[#E6EDF5] px-4 py-3 text-xs text-[#4A5568] leading-relaxed flex items-start gap-2">
            <Clock className="w-4 h-4 text-[#2468C9] shrink-0 mt-0.5" />
            <span>
              {isBn
                ? 'গোপনীয়তা সুরক্ষা: ক্লাউডে কেবল সদস্যদের নাম, মোট XP এবং দৈনিক XP লগ সংরক্ষিত থাকে। ব্যক্তিগত টাস্ক, খরচ, নোট, ইমেইল ও GPS রুট কখনো ক্লাউডে আসে না।'
                : 'Privacy boundary: only member display names, total XP, and daily XP audit logs are stored in Cloud Firestore. Personal tasks, expenses, notes, user emails, and GPS routes never leave the user’s device.'}
            </span>
          </div>
        </div>
      )}

      {/* TAB 2: Users & Leaderboard Moderation */}
      {activeTab === 'users' && (
        <section className="surface-card rounded-3xl overflow-hidden">
          <div className="p-4 sm:p-5 border-b border-[#EEF2F7] flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="relative w-full lg:w-72">
              <Search className="w-4 h-4 text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={isBn ? 'নাম বা UID খুঁজুন...' : 'Search display name or UID...'}
                className="w-full min-h-[38px] pl-9 pr-3 rounded-xl border border-[#CBD5E1] text-xs text-[#172B4D] focus:outline-none focus:ring-2 focus:ring-[#2468C9]/25 focus:border-[#2468C9]"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                value={filterBy}
                onChange={(e) => setFilterBy(e.target.value as UserFilter)}
                aria-label={isBn ? 'ফিল্টার' : 'Filter'}
                className="min-h-[38px] px-3 rounded-xl border border-[#CBD5E1] bg-white text-xs font-semibold text-[#172B4D] cursor-pointer"
              >
                <option value="all">{isBn ? 'সব সদস্য' : 'All members'}</option>
                <option value="active_7d">{isBn ? 'সক্রিয় (৭ দিন)' : 'Active (7d)'}</option>
                <option value="zero_xp">{isBn ? '০ XP সদস্য' : '0 XP only'}</option>
              </select>

              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as UserSort)}
                aria-label={isBn ? 'সাজান' : 'Sort'}
                className="min-h-[38px] px-3 rounded-xl border border-[#CBD5E1] bg-white text-xs font-semibold text-[#172B4D] cursor-pointer"
              >
                <option value="xp_desc">{isBn ? 'সর্বোচ্চ XP' : 'Highest XP'}</option>
                <option value="recent">{isBn ? 'সাম্প্রতিক সক্রিয়' : 'Recently updated'}</option>
                <option value="name_asc">{isBn ? 'নাম (A-Z)' : 'Name (A–Z)'}</option>
              </select>
            </div>
          </div>

          {loading && users.length === 0 ? (
            <div className="py-12 flex items-center justify-center gap-2 text-sm text-[#718096]">
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>{isBn ? 'লোড হচ্ছে...' : 'Loading members...'}</span>
            </div>
          ) : filteredUsers.length === 0 ? (
            <div className="py-12 text-center text-sm text-[#718096]">
              {isBn ? 'কোনো সদস্য পাওয়া যায়নি।' : 'No matching members found.'}
            </div>
          ) : (
            <div className="divide-y divide-[#EEF2F7]">
              {filteredUsers.map((row) => {
                const lvl = Math.floor(row.totalXpEarned / LEVEL_XP_STEP_HUNDREDTHS) + 1;
                return (
                  <div
                    key={row.uid}
                    className="px-4 sm:px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-[#FAFCFF]"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-8 h-8 rounded-xl bg-[#EAF1FA] text-[#123B70] text-xs font-extrabold tabular-nums flex items-center justify-center shrink-0">
                        #{row.rank}
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm font-bold text-[#172B4D] truncate">
                          {row.displayName}
                        </div>
                        <div className="text-[11px] text-[#718096] tabular-nums truncate">
                          Lv.{lvl} · {formatUnits(row.totalXpEarned)} XP ·{' '}
                          {formatDhakaTime(row.updatedAtMs, lang)}
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 shrink-0 pl-11 sm:pl-0">
                      <button
                        type="button"
                        onClick={() => void openAudit(row)}
                        className="min-h-[34px] px-2.5 rounded-lg bg-[#F5F8FC] hover:bg-[#EAF1FA] text-[#123B70] text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <History className="w-3.5 h-3.5" />
                        <span>{isBn ? 'লগ' : 'Logs'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => openEdit(row)}
                        className="min-h-[34px] px-2.5 rounded-lg bg-[#E9F8F1] hover:bg-[#D1F2E3] text-[#0F764B] text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                        <span>{isBn ? 'এডিট' : 'Edit'}</span>
                      </button>
                      <button
                        type="button"
                        disabled={row.totalXpEarned === 0}
                        onClick={() => setResettingUser(row)}
                        className="min-h-[34px] px-2.5 rounded-lg bg-[#FFFBEB] hover:bg-[#FEF3C7] text-[#B45309] text-xs font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-45"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>{isBn ? 'XP রিসেট' : 'Reset XP'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeletingUser(row)}
                        className="min-h-[34px] px-2.5 rounded-lg bg-[#FEF2F2] hover:bg-[#FEE2E2] text-[#B91C1C] text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>{isBn ? 'মুছুন' : 'Remove'}</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* TAB 3: Events Manager (Add / Edit / Delete with XP & Banner) */}
      {activeTab === 'events' && (
        <section className="space-y-4">
          <div className="surface-card rounded-3xl p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-bold text-[#172B4D]">
                {isBn ? 'ইভেন্ট ও চ্যালেঞ্জ ব্যবস্থাপনা' : 'Events & Challenges Manager'}
              </h3>
              <p className="text-xs text-[#718096] mt-0.5">
                {isBn
                  ? 'XP, ব্যানার ছবি, শিরোনাম ও সময়সীমাসহ নতুন ইভেন্ট যোগ করুন — সব ব্যবহারকারীর Events ট্যাবে দেখা যাবে।'
                  : 'Create events with custom XP, banner images, titles, and duration — synced live to everyone’s Events tab.'}
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={eventsLoading}
                onClick={() => void loadEvents()}
                className="min-h-[40px] px-3 rounded-xl bg-[#F5F8FC] hover:bg-[#EAF1FA] text-[#123B70] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${eventsLoading ? 'animate-spin' : ''}`} />
                <span>{isBn ? 'রিফ্রেশ' : 'Refresh'}</span>
              </button>
              <button
                type="button"
                onClick={openCreateEvent}
                className="min-h-[40px] px-4 rounded-xl bg-[#18A66A] hover:bg-[#148E5B] text-white text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 shadow-sm cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>{isBn ? 'নতুন ইভেন্ট' : 'Add Event'}</span>
              </button>
            </div>
          </div>

          {eventsLoading && cloudEvents.length === 0 ? (
            <div className="surface-card rounded-3xl py-12 flex items-center justify-center gap-2 text-sm text-[#718096]">
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>{isBn ? 'ইভেন্ট লোড হচ্ছে...' : 'Loading events...'}</span>
            </div>
          ) : cloudEvents.length === 0 ? (
            <div className="surface-card rounded-3xl py-12 px-5 text-center space-y-3">
              <div className="w-12 h-12 rounded-2xl bg-[#E9F8F1] text-[#18A66A] mx-auto flex items-center justify-center">
                <CalendarPlus className="w-6 h-6" />
              </div>
              <div className="text-sm font-bold text-[#172B4D]">
                {isBn ? 'এখনো কোনো ক্লাউড ইভেন্ট যোগ করা হয়নি' : 'No cloud events created yet'}
              </div>
              <p className="text-xs text-[#718096] max-w-sm mx-auto">
                {isBn
                  ? 'নতুন ইভেন্ট বাটনে ক্লিক করে ব্যানার ও XP সহ প্রথম ইভেন্ট প্রকাশ করুন।'
                  : 'Click Add Event to publish your first event with XP reward and banner image.'}
              </p>
              <button
                type="button"
                onClick={openCreateEvent}
                className="min-h-[42px] px-5 rounded-xl bg-[#18A66A] hover:bg-[#148E5B] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>{isBn ? 'নতুন ইভেন্ট যোগ করুন' : 'Create First Event'}</span>
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {cloudEvents.map((ev) => {
                const preset = EVENT_BANNER_PRESETS.find((p) => p.src === ev.imageUrl);
                return (
                  <div
                    key={ev.id}
                    className="surface-card rounded-3xl overflow-hidden flex flex-col justify-between"
                  >
                    <div className="relative h-36 bg-[#123B70] overflow-hidden">
                      <SafeImage
                        src={ev.imageUrl || ASSETS.featuredBanner}
                        alt={ev.title[lang]}
                        className={`w-full h-full object-cover ${
                          preset?.cropBorder ? 'scale-[1.08]' : ''
                        }`}
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-[#0F2442]/80 via-transparent to-transparent" />
                      <div className="absolute top-2.5 left-3 right-3 flex items-center justify-between gap-2">
                        <span className="px-2.5 py-1 rounded-full bg-white/90 text-[#123B70] text-[10px] font-bold uppercase tracking-wide">
                          {ev.category}
                        </span>
                        {ev.featured && (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#F59E0B] text-[#172B4D] text-[10px] font-extrabold">
                            <Star className="w-3 h-3 fill-current" />
                            <span>{isBn ? 'ফিচার্ড' : 'Featured'}</span>
                          </span>
                        )}
                      </div>
                      <div className="absolute bottom-2.5 left-3 right-3 flex items-center justify-between gap-2 text-white">
                        <span className="inline-flex items-center gap-1 text-xs font-extrabold bg-[#18A66A] px-2.5 py-1 rounded-full tabular-nums">
                          <Award className="w-3.5 h-3.5" />
                          +{formatUnits(ev.xpReward)} XP
                        </span>
                        <span className="text-[11px] font-semibold text-white/90 tabular-nums">
                          {ev.target} {ev.unit[lang]} · {ev.daysLeft}{' '}
                          {isBn ? 'দিন বাকি' : 'days left'}
                        </span>
                      </div>
                    </div>

                    <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                      <div className="min-w-0">
                        <h4 className="text-sm sm:text-base font-bold text-[#172B4D] truncate">
                          {ev.title[lang]}
                        </h4>
                        <p className="text-xs text-[#718096] mt-1 line-clamp-2 leading-relaxed">
                          {ev.description[lang] || '—'}
                        </p>
                      </div>

                      <div className="pt-3 border-t border-[#EEF2F7] flex items-center justify-between gap-2">
                        <span className="text-[11px] font-semibold text-[#123B70] truncate">
                          {ev.badgeTitle[lang] || ev.durationLabel[lang]}
                        </span>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => openEditEvent(ev)}
                            className="min-h-[34px] px-3 rounded-lg bg-[#E9F8F1] hover:bg-[#D1F2E3] text-[#0F764B] text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                            <span>{isBn ? 'এডিট' : 'Edit'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeletingEvent(ev)}
                            className="min-h-[34px] px-3 rounded-lg bg-[#FEF2F2] hover:bg-[#FEE2E2] text-[#B91C1C] text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>{isBn ? 'মুছুন' : 'Delete'}</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* Edit Member Modal */}
      {editingUser && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0F2442]/45 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleSaveEdit}
            className="w-full max-w-md bg-white rounded-3xl shadow-2xl border border-[#E6EDF5] p-6 space-y-4"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-lg font-bold text-[#123B70]">
                  {isBn ? 'সদস্যের তথ্য সম্পাদনা' : 'Edit Member Entry'}
                </h3>
                <p className="text-[11px] text-[#718096] mt-0.5 truncate max-w-[260px]">
                  UID: {editingUser.uid}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingUser(null)}
                className="p-1.5 rounded-xl text-[#718096] hover:bg-[#F5F8FC] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#172B4D] mb-1">
                {isBn ? 'নাম' : 'Display Name'}
              </label>
              <input
                type="text"
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                maxLength={60}
                className="w-full min-h-[42px] px-3 rounded-xl border border-[#CBD5E1] text-sm focus:outline-none focus:ring-2 focus:ring-[#2468C9]/25 focus:border-[#2468C9]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#172B4D] mb-1">
                {isBn ? 'মোট XP (দশমিক সমর্থিত, যেমন 12.5)' : 'Total XP (decimals allowed, e.g. 12.5)'}
              </label>
              <input
                type="number"
                step="0.25"
                min="0"
                max="1000000"
                value={editXp}
                onChange={(e) => setEditXp(e.target.value)}
                className="w-full min-h-[42px] px-3 rounded-xl border border-[#CBD5E1] text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-[#2468C9]/25 focus:border-[#2468C9]"
              />
            </div>

            {editError && (
              <div className="rounded-xl bg-[#FEF2F2] border border-[#FECACA] px-3 py-2 flex items-start gap-2 text-xs text-[#B91C1C]">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{editError}</span>
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                disabled={editBusy}
                onClick={() => setEditingUser(null)}
                className="min-h-[40px] px-4 rounded-xl bg-[#F5F8FC] text-[#4A5568] text-sm font-semibold cursor-pointer"
              >
                {isBn ? 'বাতিল' : 'Cancel'}
              </button>
              <button
                type="submit"
                disabled={editBusy}
                className="min-h-[40px] px-4 rounded-xl bg-[#18A66A] hover:bg-[#148E5B] text-white text-sm font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                {editBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
                <span>{isBn ? 'সংরক্ষণ' : 'Save'}</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Reset XP Confirm Modal */}
      {resettingUser && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0F2442]/45 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md bg-white rounded-3xl shadow-2xl border border-[#E6EDF5] p-6 space-y-4">
            <h3 className="text-lg font-bold text-[#B45309]">
              {isBn ? 'XP রিসেট করে ০ করবেন?' : 'Reset member XP to 0?'}
            </h3>
            <p className="text-sm text-[#4A5568] leading-relaxed">
              {isBn
                ? `"${resettingUser.displayName}"-এর বর্তমান ${formatUnits(resettingUser.totalXpEarned)} XP কমিয়ে ০ করা হবে। নামটি লিডারবোর্ডে থাকবে।`
                : `This resets "${resettingUser.displayName}" from ${formatUnits(resettingUser.totalXpEarned)} XP to 0 XP while keeping their profile on the leaderboard.`}
            </p>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={resetBusy}
                onClick={() => setResettingUser(null)}
                className="min-h-[40px] px-4 rounded-xl bg-[#F5F8FC] text-[#4A5568] text-sm font-semibold cursor-pointer"
              >
                {isBn ? 'বাতিল' : 'Cancel'}
              </button>
              <button
                type="button"
                disabled={resetBusy}
                onClick={() => void handleConfirmResetXp()}
                className="min-h-[40px] px-4 rounded-xl bg-[#D97706] hover:bg-[#B45309] text-white text-sm font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                {resetBusy && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>{isBn ? 'রিসেট করুন' : 'Reset XP'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Member Confirm Modal */}
      {deletingUser && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0F2442]/45 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md bg-white rounded-3xl shadow-2xl border border-[#E6EDF5] p-6 space-y-4">
            <h3 className="text-lg font-bold text-[#B91C1C]">
              {isBn ? 'লিডারবোর্ড রেকর্ড মুছে ফেলবেন?' : 'Remove cloud records?'}
            </h3>
            <p className="text-sm text-[#4A5568] leading-relaxed">
              {isBn
                ? `"${deletingUser.displayName}"-এর লিডারবোর্ড এন্ট্রি এবং সব ক্লাউড XP রেকর্ড স্থায়ীভাবে মুছে যাবে।`
                : `This permanently deletes "${deletingUser.displayName}" from the leaderboard along with their cloud XP event records.`}
            </p>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={deleteBusy}
                onClick={() => setDeletingUser(null)}
                className="min-h-[40px] px-4 rounded-xl bg-[#F5F8FC] text-[#4A5568] text-sm font-semibold cursor-pointer"
              >
                {isBn ? 'বাতিল' : 'Cancel'}
              </button>
              <button
                type="button"
                disabled={deleteBusy}
                onClick={() => void handleConfirmDelete()}
                className="min-h-[40px] px-4 rounded-xl bg-[#DC2626] hover:bg-[#B91C1C] text-white text-sm font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                {deleteBusy && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>{isBn ? 'মুছে ফেলুন' : 'Remove'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* User XP Audit Modal */}
      {auditUser && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0F2442]/45 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-2xl max-h-[85vh] bg-white rounded-3xl shadow-2xl border border-[#E6EDF5] flex flex-col overflow-hidden">
            <div className="px-6 py-4 border-b border-[#EEF2F7] flex items-center justify-between gap-3">
              <div className="min-w-0">
                <h3 className="text-base font-bold text-[#123B70] flex items-center gap-2 truncate">
                  <Activity className="w-4.5 h-4.5 shrink-0" />
                  <span className="truncate">
                    {auditUser.displayName} — {isBn ? 'XP অডিট লগ' : 'XP Audit Logs'}
                  </span>
                </h3>
                <p className="text-xs text-[#718096] tabular-nums mt-0.5">
                  {formatUnits(auditUser.totalXpEarned)} XP · UID: {auditUser.uid}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAuditUser(null)}
                className="p-1.5 rounded-xl text-[#718096] hover:bg-[#F5F8FC] cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-5">
              {auditLoading ? (
                <div className="py-10 flex items-center justify-center gap-2 text-sm text-[#718096]">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>{isBn ? 'লগ লোড হচ্ছে...' : 'Loading logs...'}</span>
                </div>
              ) : auditError ? (
                <div className="py-6 flex items-center justify-center gap-2 text-sm text-[#B91C1C]">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{auditError}</span>
                </div>
              ) : (
                <>
                  {/* Daily Counters */}
                  <div>
                    <h4 className="text-xs font-bold text-[#172B4D] uppercase tracking-wider mb-2">
                      {isBn ? 'দৈনিক কাউন্টার (Asia/Dhaka)' : 'Daily Counters (Asia/Dhaka)'}
                    </h4>
                    {auditDays.length === 0 ? (
                      <p className="text-xs text-[#718096]">
                        {isBn ? 'এখনো কোনো দৈনিক রেকর্ড নেই।' : 'No daily records yet.'}
                      </p>
                    ) : (
                      <div className="space-y-1.5">
                        {auditDays.map((day) => (
                          <div
                            key={day.dateKey}
                            className="rounded-xl bg-[#F5F8FC] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs tabular-nums"
                          >
                            <span className="font-bold text-[#123B70]">{day.dateKey}</span>
                            <span className="text-[#4A5568]">
                              {isBn ? 'চেক-ইন' : 'Check-in'}: {day.checkInCount}/4 ·{' '}
                              {isBn ? 'প্ল্যানার' : 'Planner'}: {day.plannerCount}/10 ·{' '}
                              {isBn ? 'ব্যায়াম' : 'Exercise'}: {day.exerciseCount}/1 ·{' '}
                              {isBn ? 'চ্যালেঞ্জ' : 'Challenge'}: {day.challengeCount}/1
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Recent Events */}
                  <div>
                    <h4 className="text-xs font-bold text-[#172B4D] uppercase tracking-wider mb-2">
                      {isBn ? 'সাম্প্রতিক XP ইভেন্ট' : 'Recent XP Events'}
                    </h4>
                    {auditEvents.length === 0 ? (
                      <p className="text-xs text-[#718096]">
                        {isBn ? 'এখনো কোনো XP ইভেন্ট নেই।' : 'No XP events yet.'}
                      </p>
                    ) : (
                      <div className="divide-y divide-[#EEF2F7] border border-[#EEF2F7] rounded-xl overflow-hidden">
                        {auditEvents.map((ev) => (
                          <div
                            key={ev.eventId}
                            className="px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs"
                          >
                            <div className="min-w-0">
                              <div className="font-semibold text-[#172B4D] truncate">
                                {ev.actionType} · {ev.actionKey}
                              </div>
                              <div className="text-[11px] text-[#718096] tabular-nums">
                                {ev.dhakaDate} · {formatDhakaTime(ev.createdAtMs, lang)}
                              </div>
                            </div>
                            <span className="font-bold text-[#18A66A] tabular-nums shrink-0">
                              +{formatUnits(ev.xpAmount)} XP
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Add / Edit Event Modal */}
      {eventModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0F2442]/45 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleSaveEvent}
            className="w-full max-w-2xl max-h-[90vh] bg-white rounded-3xl shadow-2xl border border-[#E6EDF5] flex flex-col overflow-hidden"
          >
            <div className="px-6 py-4 border-b border-[#EEF2F7] flex items-center justify-between gap-3">
              <div className="min-w-0">
                <h3 className="text-lg font-bold text-[#123B70]">
                  {editingEventId
                    ? isBn
                      ? 'ইভেন্ট সম্পাদনা করুন'
                      : 'Edit Event'
                    : isBn
                      ? 'নতুন ইভেন্ট যোগ করুন'
                      : 'Add New Event'}
                </h3>
                <p className="text-xs text-[#718096] mt-0.5">
                  {isBn
                    ? 'XP, ব্যানার, শিরোনাম ও সময়সীমা নির্ধারণ করুন'
                    : 'Configure XP reward, banner image, titles, and duration'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEventModalOpen(false)}
                className="p-1.5 rounded-xl text-[#718096] hover:bg-[#F5F8FC] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 sm:p-6 overflow-y-auto space-y-4">
              {/* Live Banner Preview */}
              <div className="relative h-36 sm:h-40 rounded-2xl overflow-hidden bg-[#123B70] border border-[#E6EDF5]">
                {sanitizeBannerUrl(evImageUrl) ? (
                  <SafeImage
                    src={sanitizeBannerUrl(evImageUrl)}
                    alt="Event banner preview"
                    className={`w-full h-full object-cover ${
                      EVENT_BANNER_PRESETS.some(
                        (p) => p.src === evImageUrl && p.cropBorder
                      )
                        ? 'scale-[1.08]'
                        : ''
                    }`}
                  />
                ) : (
                  <div className="w-full h-full flex flex-col items-center justify-center text-white/70 gap-1">
                    <ImageIcon className="w-6 h-6" />
                    <span className="text-xs">{isBn ? 'ব্যানার প্রিভিউ' : 'Banner preview'}</span>
                  </div>
                )}
                <div className="absolute inset-0 bg-gradient-to-t from-[#0D2545]/85 via-[#0D2545]/25 to-transparent" />
                <div className="absolute bottom-3 left-4 right-4 text-white">
                  <div className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#18A66A] text-[11px] font-bold tabular-nums mb-1">
                    <Award className="w-3 h-3" />+{evXp || '0'} XP
                  </div>
                  <div className="text-base font-extrabold truncate">
                    {(isBn ? evTitleBn || evTitleEn : evTitleEn || evTitleBn) ||
                      (isBn ? 'ইভেন্টের শিরোনাম' : 'Event Title')}
                  </div>
                </div>
              </div>

              {/* Banner Preset Picker */}
              <div>
                <label className="block text-xs font-bold text-[#172B4D] mb-2">
                  {isBn ? 'ব্যানার ছবি নির্বাচন করুন' : 'Choose Event Banner'}
                </label>
                <div className="grid grid-cols-4 sm:grid-cols-7 gap-2">
                  {EVENT_BANNER_PRESETS.map((preset) => {
                    const active = evImageUrl === preset.src;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => setEvImageUrl(preset.src)}
                        className={`relative aspect-video rounded-xl overflow-hidden border-2 transition-all cursor-pointer ${
                          active
                            ? 'border-[#18A66A] ring-2 ring-[#18A66A]/25'
                            : 'border-[#E6EDF5] hover:border-[#2468C9]/50'
                        }`}
                        title={preset.label[lang]}
                      >
                        <SafeImage
                          src={preset.src}
                          alt={preset.label[lang]}
                          className={`w-full h-full object-cover ${
                            preset.cropBorder ? 'scale-[1.1]' : ''
                          }`}
                        />
                        {active && (
                          <span className="absolute top-1 right-1 w-4 h-4 rounded-full bg-[#18A66A] text-white flex items-center justify-center">
                            <Check className="w-2.5 h-2.5" strokeWidth={3} />
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
                <input
                  type="url"
                  value={evImageUrl}
                  onChange={(e) => setEvImageUrl(e.target.value)}
                  placeholder={
                    isBn
                      ? 'অথবা কাস্টম ব্যানার লিংক (https://...)'
                      : 'Or paste a custom banner URL (https://...)'
                  }
                  className="mt-2 w-full min-h-[40px] px-3 rounded-xl border border-[#CBD5E1] text-xs text-[#172B4D] focus:outline-none focus:ring-2 focus:ring-[#2468C9]/25 focus:border-[#2468C9]"
                />
              </div>

              {/* Titles */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#172B4D] mb-1">
                    {isBn ? 'শিরোনাম (বাংলা) *' : 'Title (Bangla) *'}
                  </label>
                  <input
                    type="text"
                    maxLength={120}
                    value={evTitleBn}
                    onChange={(e) => setEvTitleBn(e.target.value)}
                    placeholder={isBn ? 'যেমন: ৭ দিনের সকালের দৌড়' : 'e.g. ৭ দিনের সকালের দৌড়'}
                    className="w-full min-h-[40px] px-3 rounded-xl border border-[#CBD5E1] text-sm focus:outline-none focus:border-[#2468C9]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#172B4D] mb-1">
                    {isBn ? 'শিরোনাম (English)' : 'Title (English) *'}
                  </label>
                  <input
                    type="text"
                    maxLength={120}
                    value={evTitleEn}
                    onChange={(e) => setEvTitleEn(e.target.value)}
                    placeholder="e.g. 7-Day Morning Run"
                    className="w-full min-h-[40px] px-3 rounded-xl border border-[#CBD5E1] text-sm focus:outline-none focus:border-[#2468C9]"
                  />
                </div>
              </div>

              {/* Descriptions */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#172B4D] mb-1">
                    {isBn ? 'বিবরণ (বাংলা)' : 'Description (Bangla)'}
                  </label>
                  <textarea
                    rows={2}
                    maxLength={500}
                    value={evDescBn}
                    onChange={(e) => setEvDescBn(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-[#CBD5E1] text-xs sm:text-sm focus:outline-none focus:border-[#2468C9]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#172B4D] mb-1">
                    {isBn ? 'বিবরণ (English)' : 'Description (English)'}
                  </label>
                  <textarea
                    rows={2}
                    maxLength={500}
                    value={evDescEn}
                    onChange={(e) => setEvDescEn(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-[#CBD5E1] text-xs sm:text-sm focus:outline-none focus:border-[#2468C9]"
                  />
                </div>
              </div>

              {/* Category, XP Reward, Target, Days Left */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#172B4D] mb-1">
                    {isBn ? 'ক্যাটাগরি' : 'Category'}
                  </label>
                  <select
                    value={evCategory}
                    onChange={(e) => setEvCategory(e.target.value as EventCategoryValue)}
                    className="w-full min-h-[40px] px-2.5 rounded-xl border border-[#CBD5E1] bg-white text-xs sm:text-sm"
                  >
                    <option value="health">{isBn ? 'স্বাস্থ্য' : 'Health'}</option>
                    <option value="focus">{isBn ? 'ফোকাস' : 'Focus'}</option>
                    <option value="learning">{isBn ? 'শেখা' : 'Learning'}</option>
                    <option value="community">{isBn ? 'কমিউনিটি' : 'Community'}</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#172B4D] mb-1">
                    {isBn ? 'XP রিওয়ার্ড' : 'XP Reward'}
                  </label>
                  <input
                    type="number"
                    step="0.25"
                    min="0"
                    max="1000"
                    value={evXp}
                    onChange={(e) => setEvXp(e.target.value)}
                    className="w-full min-h-[40px] px-3 rounded-xl border border-[#CBD5E1] text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#172B4D] mb-1">
                    {isBn ? 'টার্গেট সংখ্যা' : 'Target Count'}
                  </label>
                  <input
                    type="number"
                    min="1"
                    max="3650"
                    value={evTarget}
                    onChange={(e) => setEvTarget(e.target.value)}
                    className="w-full min-h-[40px] px-3 rounded-xl border border-[#CBD5E1] text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#172B4D] mb-1">
                    {isBn ? 'দিন বাকি' : 'Days Left'}
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="3650"
                    value={evDaysLeft}
                    onChange={(e) => setEvDaysLeft(e.target.value)}
                    className="w-full min-h-[40px] px-3 rounded-xl border border-[#CBD5E1] text-sm tabular-nums"
                  />
                </div>
              </div>

              {/* Duration & Unit */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#172B4D] mb-1">
                    {isBn ? 'সময়কাল (বাংলা)' : 'Duration (BN)'}
                  </label>
                  <input
                    type="text"
                    maxLength={40}
                    value={evDurationBn}
                    onChange={(e) => setEvDurationBn(e.target.value)}
                    className="w-full min-h-[40px] px-3 rounded-xl border border-[#CBD5E1] text-xs sm:text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#172B4D] mb-1">
                    {isBn ? 'সময়কাল (EN)' : 'Duration (EN)'}
                  </label>
                  <input
                    type="text"
                    maxLength={40}
                    value={evDurationEn}
                    onChange={(e) => setEvDurationEn(e.target.value)}
                    className="w-full min-h-[40px] px-3 rounded-xl border border-[#CBD5E1] text-xs sm:text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#172B4D] mb-1">
                    {isBn ? 'একক (বাংলা)' : 'Unit (BN)'}
                  </label>
                  <input
                    type="text"
                    maxLength={30}
                    value={evUnitBn}
                    onChange={(e) => setEvUnitBn(e.target.value)}
                    className="w-full min-h-[40px] px-3 rounded-xl border border-[#CBD5E1] text-xs sm:text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#172B4D] mb-1">
                    {isBn ? 'একক (EN)' : 'Unit (EN)'}
                  </label>
                  <input
                    type="text"
                    maxLength={30}
                    value={evUnitEn}
                    onChange={(e) => setEvUnitEn(e.target.value)}
                    className="w-full min-h-[40px] px-3 rounded-xl border border-[#CBD5E1] text-xs sm:text-sm"
                  />
                </div>
              </div>

              {/* Badge Title & Featured Toggle */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#172B4D] mb-1">
                    {isBn ? 'ব্যাজের নাম (বাংলা)' : 'Badge Title (BN)'}
                  </label>
                  <input
                    type="text"
                    maxLength={60}
                    value={evBadgeBn}
                    onChange={(e) => setEvBadgeBn(e.target.value)}
                    placeholder={isBn ? 'যেমন: ভোরের পথিক' : 'e.g. ভোরের পথিক'}
                    className="w-full min-h-[40px] px-3 rounded-xl border border-[#CBD5E1] text-xs sm:text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#172B4D] mb-1">
                    {isBn ? 'ব্যাজের নাম (EN)' : 'Badge Title (EN)'}
                  </label>
                  <input
                    type="text"
                    maxLength={60}
                    value={evBadgeEn}
                    onChange={(e) => setEvBadgeEn(e.target.value)}
                    placeholder="e.g. Dawn Runner"
                    className="w-full min-h-[40px] px-3 rounded-xl border border-[#CBD5E1] text-xs sm:text-sm"
                  />
                </div>
              </div>

              <label className="flex items-center gap-2.5 p-3 rounded-xl bg-[#FFFBEB] border border-[#FDE68A] cursor-pointer">
                <input
                  type="checkbox"
                  checked={evFeatured}
                  onChange={(e) => setEvFeatured(e.target.checked)}
                  className="w-4 h-4 accent-[#D97706]"
                />
                <span className="text-xs sm:text-sm font-semibold text-[#92400E]">
                  {isBn
                    ? 'ফিচার্ড ব্যানার হিসেবে Events পেজের সবার উপরে দেখান'
                    : 'Show as the featured hero banner at the top of Events'}
                </span>
              </label>

              {evError && (
                <div className="rounded-xl bg-[#FEF2F2] border border-[#FECACA] px-3 py-2 flex items-start gap-2 text-xs text-[#B91C1C]">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{evError}</span>
                </div>
              )}
            </div>

            <div className="px-6 py-4 border-t border-[#EEF2F7] flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={evBusy}
                onClick={() => setEventModalOpen(false)}
                className="min-h-[42px] px-4 rounded-xl bg-[#F5F8FC] text-[#4A5568] text-sm font-semibold cursor-pointer"
              >
                {isBn ? 'বাতিল' : 'Cancel'}
              </button>
              <button
                type="submit"
                disabled={evBusy}
                className="min-h-[42px] px-5 rounded-xl bg-[#18A66A] hover:bg-[#148E5B] text-white text-sm font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                {evBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
                <span>
                  {editingEventId
                    ? isBn
                      ? 'আপডেট করুন'
                      : 'Save Changes'
                    : isBn
                      ? 'প্রকাশ করুন'
                      : 'Publish Event'}
                </span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Delete Event Confirm Modal */}
      {deletingEvent && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0F2442]/45 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md bg-white rounded-3xl shadow-2xl border border-[#E6EDF5] p-6 space-y-4">
            <h3 className="text-lg font-bold text-[#B91C1C]">
              {isBn ? 'ইভেন্ট মুছে ফেলবেন?' : 'Delete this event?'}
            </h3>
            <p className="text-sm text-[#4A5568] leading-relaxed">
              {isBn
                ? `"${deletingEvent.title.bn}" ক্লাউড থেকে স্থায়ীভাবে মুছে যাবে।`
                : `"${deletingEvent.title.en}" will be permanently removed from Firestore.`}
            </p>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={deleteEvBusy}
                onClick={() => setDeletingEvent(null)}
                className="min-h-[40px] px-4 rounded-xl bg-[#F5F8FC] text-[#4A5568] text-sm font-semibold cursor-pointer"
              >
                {isBn ? 'বাতিল' : 'Cancel'}
              </button>
              <button
                type="button"
                disabled={deleteEvBusy}
                onClick={() => void handleConfirmDeleteEvent()}
                className="min-h-[40px] px-4 rounded-xl bg-[#DC2626] hover:bg-[#B91C1C] text-white text-sm font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                {deleteEvBusy && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>{isBn ? 'মুছে ফেলুন' : 'Delete'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
