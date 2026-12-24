import React, { useEffect, useMemo, useRef, useState } from 'react';
import QRCode from 'qrcode';
import { motion } from 'motion/react';
import {
  AlertTriangle,
  Award,
  BookMarked,
  BookOpen,
  CalendarCheck,
  CalendarDays,
  Camera,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Edit3,
  Eye,
  ExternalLink,
  Flame,
  GraduationCap,
  Heart,
  HeartHandshake,
  Home,
  Mail,
  MapPin,
  Megaphone,
  MessageSquare,
  QrCode,
  Send,
  Share2,
  Sparkles,
  Upload,
  User,
  Users,
  Wallet,
} from 'lucide-react';
import {
  AmbianceTheme,
  CHURCH_OFFICIAL_NAME,
  CHURCH_SOCIAL_CHANNELS,
  ChurchEvent,
  Department,
  DepartmentMessage,
  DeptId,
  DirectMessage,
  Member,
  NameCorrectionRequest,
  PastorPost,
  PrayerRequest,
  SPIRITUAL_STAGES,
  TitheReceipt,
  VALIDATION_LIMITS,
  WorshipSong,
  formatTimestamp,
} from '../types';
import { compressSquarePhoto } from '../utils/photoCompress';
import { toMillis, useSeenTimestamp } from '../hooks/useAppNotifications';
import {
  RETENTION_MS,
  formatRemainingTime,
  isExpired,
  useNowTick,
} from '../utils/retention';
import { AnimatedCounter } from './AnimatedCounter';
import {
  BrightnessSliderPill,
  MorningScenePill,
  ReadingPlanToggleCard,
  SanctuaryCameraTile,
  SanctuaryLightsCard,
  SpatialPillTabs,
  WorshipMusicPlayer,
} from './spatial/SpatialWidgets';

interface MemberPortalProps {
  currentMember: Member | null;
  isStaffPreview: boolean;
  allMembers?: Member[];
  previewMemberId?: string | null;
  onSelectPreviewMember?: (memberId: string | null) => void;
  ambiance: AmbianceTheme;
  darkMode: boolean;
  brightness: number;
  lightsOn: boolean;
  musicPlaying: boolean;
  worshipVideoUrl?: string;
  onChangeBrightness: (val: number) => void;
  onToggleLights: () => void;
  onToggleMusic: (next: boolean) => void;
  onChangeAmbiance: (theme: AmbianceTheme) => void;
  pastorPost: PastorPost;
  events: ChurchEvent[];
  worshipSongs?: WorshipSong[];
  departments: Department[];
  deptMessages: Record<DeptId, DepartmentMessage[]>;
  directMessages: DirectMessage[];
  myReceipts: TitheReceipt[];
  publicPrayers: PrayerRequest[];
  myPrivatePrayers?: PrayerRequest[];
  myAmenPrayerIds?: Record<string, boolean>;
  prayerUnreadCount?: number;
  onMarkPrayersSeen?: () => void;
  myNameRequests?: NameCorrectionRequest[];
  onRequestJoinDept: (deptId: DeptId) => Promise<boolean | void>;
  onPrayDailyTopic: () => Promise<void>;
  onRsvpEvent: (event: ChurchEvent, response: 'attending' | 'declined') => Promise<void>;
  onSubmitTithe: (payload: {
    type: TitheReceipt['type'];
    amount: number;
    ref: string;
  }) => Promise<void>;
  onSubmitPrayer: (payload: {
    text: string;
    visibility: 'public' | 'pastor';
    isAnonymous: boolean;
  }) => Promise<void>;
  onJoinPrayer: (prayer: PrayerRequest) => Promise<void>;
  onMarkDirectMessageRead: (msgId: string) => Promise<void>;
  onUpdateMyPhoto?: (photoUrl: string) => Promise<boolean>;
  onRequestNameCorrection?: (requestedFullName: string, reason: string) => Promise<boolean>;
  onOpenBadge: (member: Member) => void;
  onNotify: (msg: string, isError?: boolean) => void;
}

const EASE_OUT = [0.16, 1, 0.3, 1] as const;

export const MemberPortal: React.FC<MemberPortalProps> = ({
  currentMember,
  isStaffPreview,
  allMembers = [],
  previewMemberId = null,
  onSelectPreviewMember,
  ambiance,
  darkMode,
  brightness,
  lightsOn,
  musicPlaying,
  worshipVideoUrl,
  onChangeBrightness,
  onToggleLights,
  onToggleMusic,
  onChangeAmbiance,
  pastorPost,
  events,
  worshipSongs = [],
  departments,
  deptMessages,
  directMessages,
  myReceipts,
  publicPrayers,
  myPrivatePrayers = [],
  myAmenPrayerIds = {},
  prayerUnreadCount = 0,
  onMarkPrayersSeen,
  myNameRequests = [],
  onRequestJoinDept,
  onPrayDailyTopic,
  onRsvpEvent,
  onSubmitTithe,
  onSubmitPrayer,
  onJoinPrayer,
  onMarkDirectMessageRead,
  onUpdateMyPhoto,
  onRequestNameCorrection,
  onOpenBadge,
  onNotify,
}) => {
  type MemberTab = 'home' | 'word' | 'ministries' | 'giving' | 'prayer' | 'messages';
  const [activeTab, setActiveTab] = useState<MemberTab>('home');
  const [profileEditOpen, setProfileEditOpen] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [requestedName, setRequestedName] = useState('');
  const [nameReason, setNameReason] = useState('');
  const [sendingNameReq, setSendingNameReq] = useState(false);
  const nowTick = useNowTick(60000);
  const seenScope = currentMember?.id || 'guest';
  const [wordSeenAt, markWordSeen] = useSeenTimestamp(`bole_seen_word_${seenScope}`);
  const [deptSeenAt, markDeptSeen] = useSeenTimestamp(`bole_seen_dept_${seenScope}`);
  const [ministryTab, setMinistryTab] = useState<'fellowship' | 'education'>('fellowship');
  const [joiningDeptId, setJoiningDeptId] = useState<DeptId | null>(null);
  const [cameraFeed, setCameraFeed] = useState<'sanctuary' | 'fellowship'>('sanctuary');
  const [spatialPanelOpen, setSpatialPanelOpen] = useState(true);

  const isEvening = ambiance === 'evening' && !darkMode;

  // Daily Bible Reading + Streak + Daily Prayer
  const todayKey = new Date().toISOString().slice(0, 10);
  const [bibleReadToday, setBibleReadToday] = useState<boolean>(() => {
    try {
      return localStorage.getItem(`bole_bible_read_${todayKey}`) === '1';
    } catch {
      return false;
    }
  });
  const [readingStreak, setReadingStreak] = useState<number>(() => {
    try {
      const n = Number(localStorage.getItem('bole_bible_streak') || '0');
      return Number.isFinite(n) && n >= 0 ? n : 0;
    } catch {
      return 0;
    }
  });
  const [prayedToday, setPrayedToday] = useState<boolean>(() => {
    try {
      return localStorage.getItem(`bole_daily_prayed_${todayKey}`) === '1';
    } catch {
      return false;
    }
  });
  const [prayingDaily, setPrayingDaily] = useState(false);

  // Event RSVP state
  const [rsvpedIds, setRsvpedIds] = useState<Record<string, 'attending' | 'declined' | boolean>>(() => {
    try {
      const raw = localStorage.getItem('bole_rsvp_events');
      return raw ? (JSON.parse(raw) as Record<string, 'attending' | 'declined' | boolean>) : {};
    } catch {
      return {};
    }
  });

  // Pastoral Visit / Counseling request form
  const [visitOpen, setVisitOpen] = useState(false);
  const [visitReason, setVisitReason] = useState('የቤት የጸሎት ጉብኝት');
  const [visitNote, setVisitNote] = useState('');
  const [sendingVisit, setSendingVisit] = useState(false);

  // Tithe form state
  const [titheType, setTitheType] = useState<TitheReceipt['type']>('አስራት (Tithe)');
  const [titheAmount, setTitheAmount] = useState('');
  const [titheRef, setTitheRef] = useState('');
  const [submittingTithe, setSubmittingTithe] = useState(false);

  // Prayer form state
  const [prayerText, setPrayerText] = useState('');
  const [prayerVisibility, setPrayerVisibility] = useState<'public' | 'pastor'>('public');
  const [prayerAnon, setPrayerAnon] = useState(true);
  const [submittingPrayer, setSubmittingPrayer] = useState(false);

  const miniQrRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (!currentMember || !miniQrRef.current) return;
    const baseUrl = `${window.location.origin}${window.location.pathname}`;
    const directBadgeUrl = `${baseUrl}#/badge/${encodeURIComponent(currentMember.id)}`;
    QRCode.toCanvas(miniQrRef.current, directBadgeUrl, {
      width: 56,
      margin: 1,
      color: { dark: '#0B1220', light: '#FFFFFF' },
      errorCorrectionLevel: 'M',
    }).catch(() => {});
  }, [currentMember, activeTab]);

  const handleToggleBibleRead = () => {
    const next = !bibleReadToday;
    setBibleReadToday(next);
    const nextStreak = next ? Math.max(1, readingStreak + 1) : Math.max(0, readingStreak - 1);
    setReadingStreak(nextStreak);
    try {
      localStorage.setItem(`bole_bible_read_${todayKey}`, next ? '1' : '0');
      localStorage.setItem('bole_bible_streak', String(nextStreak));
    } catch {
      // ignore storage quota errors
    }
    if (next) {
      onNotify(`የዕለቱን የመጽሐፍ ቅዱስ ንባብ አንብበዋል (${nextStreak} ቀን ተከታታይ) — እግዚአብሔር ይባርክዎ!`);
    }
  };

  const handleShareDevotional = () => {
    const shareText = `${CHURCH_OFFICIAL_NAME} · የዕለቱ ቃል\n«${pastorPost.title}»\n${pastorPost.verse}\n\nንባብ፡ ${pastorPost.bibleReading || 'መዝ 91'}\n\n${pastorPost.body}`;
    if (navigator.share) {
      navigator
        .share({ title: pastorPost.title, text: shareText })
        .catch(() => {
          navigator.clipboard?.writeText(shareText);
          onNotify('የዕለቱ ቃል ለማጋራት ተቀድቷል!');
        });
    } else {
      navigator.clipboard?.writeText(shareText);
      onNotify('የዕለቱ ቃል እና ጥቅስ ለማጋራት ተቀድቷል!');
    }
  };

  const handleDailyPrayClick = async () => {
    if (prayedToday || prayingDaily) return;
    setPrayingDaily(true);
    try {
      await onPrayDailyTopic();
      setPrayedToday(true);
      try {
        localStorage.setItem(`bole_daily_prayed_${todayKey}`, '1');
      } catch {
        // ignore
      }
    } finally {
      setPrayingDaily(false);
    }
  };

  const handleEventRsvp = async (evt: ChurchEvent, response: 'attending' | 'declined' = 'attending') => {
    if (rsvpedIds[evt.id]) return;
    await onRsvpEvent(evt, response);
    const next = { ...rsvpedIds, [evt.id]: response };
    setRsvpedIds(next);
    try {
      localStorage.setItem('bole_rsvp_events', JSON.stringify(next));
    } catch {
      // ignore
    }
  };

  const handleMyPhotoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !onUpdateMyPhoto) return;
    if (!file.type.startsWith('image/')) {
      onNotify('እባክዎ ትክክለኛ የምስል ፋይል (JPG/PNG) ይምረጡ።', true);
      return;
    }
    setUploadingPhoto(true);
    try {
      const compressed = await compressSquarePhoto(file, 320, 0.82);
      await onUpdateMyPhoto(compressed);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'ፎቶውን ማዘመን አልተቻለም።', true);
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleNameReqSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onRequestNameCorrection || !currentMember) return;
    const clean = requestedName.trim();
    if (clean.length < 2) {
      onNotify('እባክዎ ትክክለኛውን ሙሉ ስም ያስገቡ።', true);
      return;
    }
    if (clean === currentMember.fullName.trim()) {
      onNotify('ያስገቡት ስም ከአሁኑ ስም ጋር ተመሳሳይ ነው።', true);
      return;
    }
    setSendingNameReq(true);
    try {
      const ok = await onRequestNameCorrection(clean, nameReason.trim());
      if (ok) {
        setRequestedName('');
        setNameReason('');
      }
    } finally {
      setSendingNameReq(false);
    }
  };

  const handleVisitRequestSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const msg = `[የእረኝነት ጉብኝት / ምክር ጥያቄ — ${visitReason}] ${
      visitNote.trim() || 'እባክዎ መጋቢው ወይም የቀጠና ሽማግሌ በስልክ ወይም በአካል ይጎብኙን።'
    }`;
    setSendingVisit(true);
    try {
      await onSubmitPrayer({
        text: msg.slice(0, VALIDATION_LIMITS.prayerTextMax),
        visibility: 'pastor',
        isAnonymous: false,
      });
      setVisitNote('');
      setVisitOpen(false);
    } finally {
      setSendingVisit(false);
    }
  };

  const handleTitheSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const normalizedRef = titheRef.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
    const numericAmount = Number(titheAmount);
    if (!VALIDATION_LIMITS.refPattern.test(normalizedRef)) {
      onNotify('የትራንዛክሽን ቁጥሩ ከ4-40 ፊደል/ቁጥር (A-Z, 0-9, -, _) መሆን አለበት።', true);
      return;
    }
    if (!Number.isFinite(numericAmount) || numericAmount < 10) {
      onNotify('እባክዎ ትክክለኛ የብር መጠን (ቢያንስ 10 ብር) ያስገቡ።', true);
      return;
    }
    setSubmittingTithe(true);
    try {
      await onSubmitTithe({ type: titheType, amount: numericAmount, ref: normalizedRef });
      setTitheAmount('');
      setTitheRef('');
    } finally {
      setSubmittingTithe(false);
    }
  };

  const handlePrayerSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = prayerText.trim();
    if (cleaned.length < 3) {
      onNotify('እባክዎ የጸሎት ርዕስዎን በግልጽ ይጻፉ።', true);
      return;
    }
    setSubmittingPrayer(true);
    try {
      await onSubmitPrayer({
        text: cleaned.slice(0, VALIDATION_LIMITS.prayerTextMax),
        visibility: prayerVisibility,
        isAnonymous: prayerAnon,
      });
      setPrayerText('');
    } finally {
      setSubmittingPrayer(false);
    }
  };

  const copyAccount = (val: string, label: string) => {
    navigator.clipboard?.writeText(val);
    onNotify(label);
  };

  const fellowships = useMemo(
    () => departments.filter((d) => d.category !== 'education'),
    [departments]
  );
  const educationDepts = useMemo(
    () => departments.filter((d) => d.category === 'education'),
    [departments]
  );
  const visibleBrowseDepts = ministryTab === 'fellowship' ? fellowships : educationDepts;

  const approvedDepts = currentMember
    ? departments.filter((d) => currentMember.deptStatus?.[d.id] === 'approved')
    : [];
  const approvedFeed = useMemo(
    () =>
      approvedDepts.flatMap((d) =>
        (deptMessages[d.id] || [])
          .filter((msg) => !isExpired(msg.createdAt, RETENTION_MS.departmentMessage, nowTick))
          .map((msg) => ({ ...msg, deptName: d.name }))
      ),
    [approvedDepts, deptMessages, nowTick]
  );

  const activeDirectMessages = useMemo(
    () => directMessages.filter((m) => !isExpired(m.createdAt, RETENTION_MS.directMessage, nowTick)),
    [directMessages, nowTick]
  );

  const activePublicPrayers = useMemo(
    () => publicPrayers.filter((p) => !isExpired(p.createdAt, RETENTION_MS.prayer, nowTick)),
    [nowTick, publicPrayers]
  );

  const activePrivatePrayers = useMemo(
    () => myPrivatePrayers.filter((p) => !isExpired(p.createdAt, RETENTION_MS.prayer, nowTick)),
    [myPrivatePrayers, nowTick]
  );

  const unreadDmCount = activeDirectMessages.filter((m) => !m.read).length;

  const latestDeptTs = useMemo(
    () => approvedFeed.reduce((max, m) => Math.max(max, toMillis(m.createdAt)), 0),
    [approvedFeed]
  );

  const latestPostTs = useMemo(() => {
    if (!pastorPost.title || pastorPost.updatedBy === 'none') return 0;
    return toMillis(pastorPost.updatedAt);
  }, [pastorPost.title, pastorPost.updatedAt, pastorPost.updatedBy]);

  const latestPrayerTs = useMemo(
    () => activePublicPrayers.reduce((max, p) => Math.max(max, toMillis(p.createdAt)), 0),
    [activePublicPrayers]
  );

  const verifiedGivingTotal = useMemo(
    () =>
      myReceipts
        .filter((r) => r.status === 'verified')
        .reduce((s, r) => s + Number(r.amount || 0), 0),
    [myReceipts]
  );

  const spiritualStageIndex = useMemo(() => {
    if (!currentMember) return 0;
    const explicit = currentMember.spiritualStage;
    if (explicit) {
      const idx = SPIRITUAL_STAGES.indexOf(explicit);
      if (idx >= 0) return idx;
    }
    if (approvedDepts.length >= 2) return 2;
    if (currentMember.deptStatus?.salvation === 'approved') return 1;
    return 0;
  }, [approvedDepts.length, currentMember]);

  const unreadDeptCount = useMemo(() => {
    if (activeTab === 'ministries') return 0;
    return approvedFeed.filter((m) => toMillis(m.createdAt) > deptSeenAt).length;
  }, [activeTab, approvedFeed, deptSeenAt]);

  const hasNewPastorPost = useMemo(() => {
    if (activeTab === 'word') return false;
    return latestPostTs > 0 && latestPostTs > wordSeenAt;
  }, [activeTab, latestPostTs, wordSeenAt]);

  const tabItems = [
    { id: 'home' as const, label: 'መቅደስ', icon: <Home className="w-4 h-4" /> },
    {
      id: 'word' as const,
      label: 'የዕለቱ ቃል',
      icon: <BookOpen className="w-4 h-4" />,
      badge: hasNewPastorPost ? 1 : 0,
    },
    {
      id: 'ministries' as const,
      label: 'ህብረቶች',
      icon: <Users className="w-4 h-4" />,
      badge: unreadDeptCount,
    },
    { id: 'giving' as const, label: 'አስራት/መባ', icon: <Wallet className="w-4 h-4" /> },
    {
      id: 'prayer' as const,
      label: 'ጸሎት',
      icon: <Heart className="w-4 h-4" />,
      badge: activeTab === 'prayer' ? 0 : prayerUnreadCount,
    },
    {
      id: 'messages' as const,
      label: 'መልዕክቶች',
      icon: <Mail className="w-4 h-4" />,
      badge: unreadDmCount,
    },
  ];

  const handleSelectTab = (tab: MemberTab) => {
    setActiveTab(tab);
    if (tab === 'word') markWordSeen(latestPostTs);
    if (tab === 'ministries') markDeptSeen(latestDeptTs);
    if (tab === 'prayer') onMarkPrayersSeen?.();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Continuously mark the currently open tab as seen so live incoming items
  // never increment badges in front of the user or reappear after leaving.
  useEffect(() => {
    if (activeTab === 'word' && latestPostTs > wordSeenAt) {
      markWordSeen(latestPostTs);
    }
  }, [activeTab, latestPostTs, markWordSeen, wordSeenAt]);

  useEffect(() => {
    if (activeTab === 'ministries' && latestDeptTs > deptSeenAt) {
      markDeptSeen(latestDeptTs);
    }
  }, [activeTab, deptSeenAt, latestDeptTs, markDeptSeen]);

  useEffect(() => {
    if (activeTab === 'prayer') {
      onMarkPrayersSeen?.();
    }
  }, [activeTab, latestPrayerTs, activePublicPrayers.length, onMarkPrayersSeen]);

  return (
    <div className={`relative pb-6 space-y-5 ${isEvening && darkMode ? 'evening-surface' : ''}`}>
      {/* REFINED FROSTED URGENT ANNOUNCEMENT PILL */}
      {pastorPost.urgentAnnouncement && (
        <div className="relative z-10 rounded-2xl sm:rounded-full overflow-hidden glass-strong px-4 py-2 flex items-center gap-3 border border-white/20">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-bold whitespace-nowrap shrink-0 text-[#e3fbb0]">
            <span className="w-2 h-2 rounded-full bg-[#e3fbb0] animate-pulse" />
            <AlertTriangle className="w-3.5 h-3.5" />
            አስቸኳይ
          </span>
          <span aria-hidden="true" className="text-white/25">/</span>
          <div className="ticker-wrap flex-1 min-w-0">
            <div className="ticker-track gap-12 text-xs font-medium text-white/95">
              <span>{pastorPost.urgentAnnouncement}</span>
              <span>{pastorPost.urgentAnnouncement}</span>
            </div>
          </div>
        </div>
      )}

      {/* HORIZONTAL SCROLLABLE SPATIAL PILL TABS (MATCHING FRONT PAGE) */}
      <div className="relative z-20 w-full flex justify-center">
        <SpatialPillTabs
          items={tabItems}
          activeId={activeTab}
          onSelect={handleSelectTab}
          ariaLabel="የአባላት ገጽ ማውጫ"
        />
      </div>

      {/* TAB 1: HOME (መቅደስ — Digital ID Card, Summary Strip, Sanctuary Controls) */}
      {activeTab === 'home' && (
        <div className="relative z-10 space-y-5">
          {/* STAFF LIVE MEMBER PREVIEW BAR */}
          {isStaffPreview && onSelectPreviewMember && (
            <div className="glass-panel rounded-2xl px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-[#7ee8d0]/30">
              <div className="flex items-center gap-2 text-xs">
                <Eye className="w-4 h-4 text-[#8ef0d6] shrink-0" />
                <span className="font-bold text-white evening-heading">
                  የአባላት ገጽ ቅድመ-ዕይታ
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {allMembers.length > 0 && (
                  <select
                    aria-label="በአባል ስም ቅድመ-ዕይታ ምረጥ"
                    value={previewMemberId || ''}
                    onChange={(e) => onSelectPreviewMember(e.target.value || null)}
                    className="ecms-input min-h-[44px] px-3 py-1.5 rounded-xl text-base sm:text-xs flex-1 sm:flex-initial"
                  >
                    <option value="">-- አባል ይምረጡ ({allMembers.length}) --</option>
                    {allMembers.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.fullName} {m.username ? `(@${m.username})` : '(ከስማርትፎን ውጭ)'}
                      </option>
                    ))}
                  </select>
                )}
              </div>
            </div>
          )}

          {/* Member ID Card + Quick 3-Number Strip */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
            <div className="lg:col-span-5">
              {currentMember ? (
                <motion.button
                  type="button"
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.4, ease: EASE_OUT }}
                  onClick={() => onOpenBadge(currentMember)}
                  className="holo-id-card w-full h-full text-left rounded-[28px] p-5 sm:p-6 text-white border border-white/22 shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1B6CA8] flex flex-col justify-between"
                >
                  <div className="flex items-center justify-between gap-2 mb-4">
                    <div className="text-[11px] text-[#8ef0d6] font-medium truncate">
                      {CHURCH_OFFICIAL_NAME} · ዲጂታል ባጅ
                    </div>
                    <span className="text-xs font-semibold text-white inline-flex items-center gap-1.5 whitespace-nowrap bg-white/10 border border-white/15 px-2.5 py-1 rounded-xl">
                      <QrCode className="w-3.5 h-3.5" />
                      ባጅ ክፈት
                    </span>
                  </div>

                  <div className="flex items-center gap-3.5 mb-4">
                    <div className="w-14 h-14 rounded-2xl bg-white/15 border border-white/25 overflow-hidden flex items-center justify-center shrink-0">
                      {currentMember.photoUrl ? (
                        <img
                          src={currentMember.photoUrl}
                          alt={currentMember.fullName}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover object-top"
                        />
                      ) : (
                        <User className="w-7 h-7 text-[#e3fbb0]" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <h2 className="text-lg font-bold tracking-tight truncate">
                        {currentMember.fullName}
                      </h2>
                      <p className="text-xs text-[#8ef0d6] font-mono-num mt-0.5">
                        {currentMember.badgeCode} · {currentMember.phone}
                      </p>
                      <p className="text-[11px] text-white/85 mt-0.5 truncate">
                        {currentMember.username ? `@${currentMember.username}` : ''}
                        {currentMember.zone ? ` · ${currentMember.zone}` : ''}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-end justify-between gap-3 pt-4 border-t border-white/15">
                    <div className="min-w-0">
                      <p className="text-[11px] text-[#8ef0d6]">
                        {currentMember.householdName ? `ቤተሰብ፡ ${currentMember.householdName}` : 'የጸደቁ ህብረቶች'}
                      </p>
                      <p className="text-xs font-semibold text-white truncate mt-0.5">
                        {approvedDepts.length > 0
                          ? `${approvedDepts.length} ዘርፍ · ${approvedDepts.map((d) => d.name).join(', ')}`
                          : 'አጠቃላይ ምዕመን'}
                      </p>
                    </div>
                    <div className="paper-surface p-1.5 rounded-xl shrink-0">
                      <canvas ref={miniQrRef} className="block" />
                    </div>
                  </div>
                </motion.button>
              ) : (
                <div className="glass-panel h-full rounded-[28px] p-6 flex flex-col justify-center space-y-2">
                  <p className="text-xs font-bold text-[#8ef0d6] evening-blue">
                    {isStaffPreview ? 'የአባላት ገጽ ቅድመ-ዕይታ' : 'የጽህፈት ቤት የአባልነት መለያ'}
                  </p>
                  <p className="text-xs text-white/72 evening-muted leading-relaxed">
                    {isStaffPreview
                      ? 'ከላይ ያለውን መምረጫ በመጠቀም በጽህፈት ቤት የተመዘገቡ አባላትን ባጅ፣ ህብረት እና አስራት በቀጥታ ይመልከቱ።'
                      : 'የአባልነት መገለጫዎ በጽህፈት ቤት በኩል ይዘጋጃል።'}
                  </p>
                </div>
              )}
            </div>

            <div className="lg:col-span-7 flex flex-col justify-between gap-4">
              {/* Quick 3-Column Summary Strip */}
              <motion.div
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.4, ease: EASE_OUT }}
                className="glass-panel rounded-[28px] overflow-hidden grid grid-cols-3 divide-x divide-white/12 evening-divider"
              >
                <button
                  type="button"
                  onClick={() => handleSelectTab('ministries')}
                  className="p-4 sm:p-5 text-left hover:bg-white/5 transition-colors"
                >
                  <p className="text-[11px] font-medium text-white/62 evening-muted truncate">
                    የጸደቁ ዘርፎች
                  </p>
                  <p className="text-xl sm:text-2xl font-bold text-[#8ef0d6] evening-blue mt-1 tabular-nums">
                    <AnimatedCounter value={approvedDepts.length} duration={700} />
                  </p>
                </button>
                <button
                  type="button"
                  onClick={() => handleSelectTab('word')}
                  className="p-4 sm:p-5 text-left hover:bg-white/5 transition-colors"
                >
                  <p className="text-[11px] font-medium text-white/62 evening-muted truncate">
                    የንባብ ቀናት
                  </p>
                  <p className="text-xl sm:text-2xl font-bold text-[#fde68a] mt-1 inline-flex items-center gap-1.5 tabular-nums">
                    <Flame className="w-4 h-4 text-[#fde68a] shrink-0" />
                    <AnimatedCounter value={readingStreak} duration={750} />
                  </p>
                </button>
                <button
                  type="button"
                  onClick={() => handleSelectTab('messages')}
                  className="p-4 sm:p-5 text-left hover:bg-white/5 transition-colors"
                >
                  <p className="text-[11px] font-medium text-white/62 evening-muted truncate">
                    የግል መልዕክቶች
                  </p>
                  <p className="text-xl sm:text-2xl font-bold text-[#8ef0d6] mt-1 tabular-nums">
                    <AnimatedCounter value={directMessages.length} duration={750} />
                  </p>
                </button>
              </motion.div>

              {/* Quick Scene & Worship Lighting Shortcuts */}
              <div className="glass-panel rounded-[28px] p-4 sm:p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold text-white inline-flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-[#7ee8d0]" />
                    የመቅደስ ድባብ መቆጣጠሪያ
                  </span>
                  <div className="flex items-center gap-1.5">
                    {(
                      [
                        ['morning', 'ጠዋት'],
                        ['evening', 'ምሽት'],
                        ['crisp', 'ብርሃን'],
                      ] as const
                    ).map(([id, label]) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => {
                          onChangeAmbiance(id);
                          onChangeBrightness(id === 'evening' ? 30 : id === 'crisp' ? 100 : 88);
                          if (!lightsOn) onToggleLights();
                          onNotify(`${label} ድባብ ተመርጧል`);
                        }}
                        className={`px-3 py-1 rounded-full text-[11px] font-semibold transition-all ${
                          ambiance === id
                            ? 'bg-white text-[#0c2b27] shadow-sm'
                            : 'bg-white/10 text-white/80 hover:bg-white/20'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>
                <WorshipMusicPlayer
                  songs={worshipSongs}
                  playing={musicPlaying}
                  onTogglePlay={onToggleMusic}
                  onNotify={onNotify}
                />
              </div>
            </div>
          </div>

          {/* MEMBER SELF-SERVICE: EDIT PHOTO & REQUEST NAME CORRECTION */}
          {currentMember && !isStaffPreview && (onUpdateMyPhoto || onRequestNameCorrection) && (
            <section className="glass-panel rounded-[28px] p-4 sm:p-5 space-y-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs sm:text-sm font-bold text-white">
                  <Camera className="w-4 h-4 text-[#8ef0d6]" />
                  <span>የግል ፎቶ እና ስም ማስተካከያ</span>
                </div>
                <div className="flex items-center gap-2">
                  {onUpdateMyPhoto && (
                    <label className="min-h-[38px] px-3.5 py-1.5 rounded-full spatial-mint-btn text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer">
                      <Upload className="w-3.5 h-3.5" />
                      {uploadingPhoto ? 'በመጫን ላይ...' : currentMember.photoUrl ? 'ፎቶ ቀይር' : 'ፎቶ ስቀል'}
                      <input
                        type="file"
                        accept="image/*"
                        disabled={uploadingPhoto}
                        onChange={handleMyPhotoChange}
                        className="sr-only"
                      />
                    </label>
                  )}
                  {onRequestNameCorrection && (
                    <button
                      type="button"
                      onClick={() => setProfileEditOpen((v) => !v)}
                      className="min-h-[38px] px-3.5 py-1.5 rounded-full bg-white/10 hover:bg-white/18 border border-white/18 text-xs font-semibold text-white inline-flex items-center gap-1.5"
                    >
                      <Edit3 className="w-3.5 h-3.5 text-[#fde68a]" />
                      {profileEditOpen ? 'ዝጋ' : 'የስም ስህተት አስተካክል'}
                    </button>
                  )}
                </div>
              </div>

              {profileEditOpen && onRequestNameCorrection && (
                <form
                  onSubmit={handleNameReqSubmit}
                  className="p-4 rounded-2xl bg-white/[0.06] border border-white/14 space-y-3"
                >
                  <p className="text-xs text-white/78 leading-relaxed">
                    የተመዘገበው ስምዎ፡ <strong className="text-white">{currentMember.fullName}</strong> — የፊደል ስህተት ካለ ወደ ጽህፈት ቤት ማስተካከያ ጥያቄ ይላኩ።
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <input
                      type="text"
                      required
                      maxLength={VALIDATION_LIMITS.fullNameMax}
                      value={requestedName}
                      onChange={(e) => setRequestedName(e.target.value)}
                      placeholder="ትክክለኛው ሙሉ ስም"
                      className="ecms-input w-full min-h-[44px] px-3.5 py-2 rounded-xl text-base sm:text-xs"
                    />
                    <input
                      type="text"
                      maxLength={400}
                      value={nameReason}
                      onChange={(e) => setNameReason(e.target.value)}
                      placeholder="ምክንያት / ማብራሪያ (አማራጭ)"
                      className="ecms-input w-full min-h-[44px] px-3.5 py-2 rounded-xl text-base sm:text-xs"
                    />
                  </div>
                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={sendingNameReq}
                      className="min-h-[40px] px-5 py-2 rounded-full spatial-mint-btn text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-60"
                    >
                      <Send className="w-3.5 h-3.5" />
                      {sendingNameReq ? 'በመላክ ላይ...' : 'ወደ ጽህፈት ቤት ላክ'}
                    </button>
                  </div>
                </form>
              )}

              {myNameRequests.length > 0 && (
                <div className="space-y-1.5 pt-1">
                  {myNameRequests.slice(0, 3).map((req) => (
                    <div
                      key={req.id}
                      className="px-3.5 py-2 rounded-xl bg-white/[0.06] border border-white/12 flex flex-wrap items-center justify-between gap-2 text-xs"
                    >
                      <span className="text-white/85">
                        የስም ጥያቄ፡ <strong className="text-white">{req.requestedFullName}</strong>
                      </span>
                      <span
                        className={`font-bold ${
                          req.status === 'approved'
                            ? 'text-[#8ef0d6]'
                            : req.status === 'rejected'
                            ? 'text-[#fda4cf]'
                            : 'text-[#fde68a]'
                        }`}
                      >
                        {req.status === 'approved'
                          ? 'ጸድቋል ✓'
                          : req.status === 'rejected'
                          ? `ውድቅ ተደርጓል${req.reviewNote ? ` (${req.reviewNote})` : ''}`
                          : 'በጽህፈት ቤት እየታየ ነው'}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}

          {/* Collapsible Sanctuary Live View & Dimmer Controls */}
          <section className="glass rounded-[32px] p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 px-1">
              <div className="flex items-center gap-2.5">
                <span className="w-2.5 h-2.5 rounded-full bg-[#7ee8d0] shadow-[0_0_12px_#7ee8d0]" />
                <span className="text-xs sm:text-sm font-bold text-white">
                  ቀጥታ እይታ እና ብርሃን
                </span>
              </div>
              <div className="flex items-center gap-2">
                <div className="hidden sm:flex items-center gap-1 p-1 rounded-full bg-white/10 border border-white/15">
                  {(
                    [
                      ['sanctuary', 'ዋና መቅደስ'],
                      ['fellowship', 'ህብረት'],
                    ] as const
                  ).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setCameraFeed(id)}
                      className={`px-3 py-1 rounded-full text-[11px] font-semibold transition-colors ${
                        cameraFeed === id
                          ? 'bg-white text-[#0c2b27]'
                          : 'text-white/80 hover:text-white'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => setSpatialPanelOpen((v) => !v)}
                  className="px-3 py-1.5 rounded-full bg-white/10 hover:bg-white/20 border border-white/15 text-[11px] font-semibold text-white transition-colors"
                >
                  {spatialPanelOpen ? 'አጥፋ' : 'ክፈት'}
                </button>
              </div>
            </div>

            {spatialPanelOpen && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
                <div className="lg:col-span-5 flex flex-col justify-between gap-3">
                  <SanctuaryCameraTile
                    title={
                      cameraFeed === 'sanctuary'
                        ? 'የቦሌ ዋና መቅደስ (Live Sanctuary)'
                        : 'የቅዱሳን ህብረት እና አምልኮ'
                    }
                    subtitle={
                      cameraFeed === 'sanctuary'
                        ? 'የማለዳ ብርሃን · ቀጥታ የመቅደስ እይታ'
                        : 'የአምልኮ ቡድን · ሳምንታዊ መርሐ-ግብር'
                    }
                    feedMode={cameraFeed}
                    videoUrl={worshipVideoUrl}
                    compact
                    onNotify={onNotify}
                  />
                  <MorningScenePill
                    title="ብራይትነስ መቆጣጠሪያ"
                    subtitle={`ብርሃን፡ ${brightness}% · ጠቅ አድርገው ይቀይሩ`}
                    onActivate={() => {
                      const nextBrightness =
                        brightness >= 95 ? 75 : brightness >= 70 ? 45 : brightness >= 40 ? 85 : 100;
                      if (!lightsOn) onToggleLights();
                      onChangeBrightness(nextBrightness);
                      onNotify(`ብራይትነስ መቆጣጠሪያ · ${nextBrightness}%`);
                    }}
                  />
                </div>

                <div className="lg:col-span-7 flex flex-col gap-3.5 justify-between">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <SanctuaryLightsCard
                      lightsOn={lightsOn}
                      brightness={brightness}
                      onToggle={onToggleLights}
                    />
                    <ReadingPlanToggleCard
                      title={pastorPost.bibleReading || 'የዕለቱ ንባብ አልተለጠፈም'}
                      streak={readingStreak}
                      onComplete={() => {
                        if (!bibleReadToday) {
                          handleToggleBibleRead();
                        }
                      }}
                    />
                  </div>
                  <BrightnessSliderPill
                    brightness={brightness}
                    lightsOn={lightsOn}
                    onChange={onChangeBrightness}
                  />
                </div>
              </div>
            )}
          </section>
        </div>
      )}

      {/* TAB 2: WORD (የዕለቱ ቃል — Devotional, Bible Reading, Daily Prayer & Events RSVP) */}
      {activeTab === 'word' && (
        <div className="relative z-10 space-y-5">
          <motion.article
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, ease: EASE_OUT }}
            className="glass-panel rounded-[28px] overflow-hidden"
          >
            <div className="px-5 sm:px-7 py-4 border-b border-white/12 evening-divider flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#8ef0d6] evening-blue">
                <BookOpen className="w-4 h-4" />
                <span>የዕለቱ ቃል እና መርሐ-ግብር</span>
              </div>
              <button
                type="button"
                onClick={handleShareDevotional}
                className="min-h-[38px] px-3.5 py-1.5 rounded-xl border border-white/16 bg-white/10 hover:bg-white/18 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
              >
                <Share2 className="w-3.5 h-3.5" />
                አጋራ
              </button>
            </div>

            <div className="p-5 sm:p-7 space-y-5">
              <div className="space-y-1.5">
                <h2 className="text-xl sm:text-2xl font-bold text-white evening-heading leading-snug">
                  {pastorPost.title || 'መጋቢው እስካሁን የዕለቱን ቃል አልለጠፉም'}
                </h2>
                {pastorPost.verse && (
                  <p className="text-xs sm:text-sm font-bold text-brand-rose evening-rose">
                    {pastorPost.verse}
                  </p>
                )}
              </div>

              <p className="text-sm sm:text-[15px] text-white/85 evening-muted leading-relaxed whitespace-pre-line">
                {pastorPost.body ||
                  'ዋና መጋቢው አዲስ የዕለቱ መልዕክት፣ ማስታወቂያ ወይም የጸሎት ርዕስ ሲለጥፉ ወዲያውኑ እዚህ ይታያል።'}
              </p>

              {/* DAILY BIBLE READING + STREAK & DAILY PRAYER */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="glass-subtile rounded-2xl p-4 sm:p-5 flex flex-col justify-between gap-3.5">
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-bold text-[#8ef0d6] evening-blue inline-flex items-center gap-1.5">
                        <BookMarked className="w-3.5 h-3.5" />
                        የዕለቱ የመጽሐፍ ቅዱስ ንባብ
                      </p>
                      {readingStreak > 0 && (
                        <span className="text-[11px] font-mono-num font-bold text-[#fde68a] inline-flex items-center gap-1">
                          <Sparkles className="w-3 h-3" />
                          {readingStreak} ቀን
                        </span>
                      )}
                    </div>
                    <p className="text-xs sm:text-sm text-white/95 evening-muted leading-relaxed">
                      {pastorPost.bibleReading || 'መጋቢው የዕለቱን የንባብ ክፍል ሲያስገቡ እዚህ ይታያል።'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleToggleBibleRead}
                    className={`w-full min-h-[44px] py-2.5 px-3 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors ${
                      bibleReadToday
                        ? 'bg-[#3cc4b4]/30 border border-[#7ee8d0]/45 text-[#e3fbb0]'
                        : 'spatial-mint-btn text-white'
                    }`}
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    {bibleReadToday ? 'ዛሬ አንብቤያለሁ ✓' : 'ዛሬ አንብቤያለሁ'}
                  </button>
                </div>

                <div className="glass-panel-rose rounded-2xl p-4 sm:p-5 flex flex-col justify-between gap-3.5">
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-bold text-brand-rose evening-rose inline-flex items-center gap-1.5">
                        <Heart className="w-3.5 h-3.5" />
                        የዕለቱ የጸሎት ርዕስ
                      </p>
                      <span className="text-xs font-mono-num font-bold text-brand-rose evening-rose">
                        <AnimatedCounter
                          value={Number(pastorPost.dailyPrayerCount || 0)}
                          duration={700}
                        />{' '}
                        ጸልየዋል
                      </span>
                    </div>
                    <p className="text-xs sm:text-sm text-white/95 evening-muted leading-relaxed">
                      {pastorPost.prayer || 'መጋቢው የዕለቱን የጸሎት ርዕስ ሲያስገቡ እዚህ ይታያል።'}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={prayedToday || prayingDaily}
                    onClick={handleDailyPrayClick}
                    className={`w-full min-h-[44px] py-2.5 px-3 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors ${
                      prayedToday
                        ? 'bg-[#3cc4b4]/30 border border-[#7ee8d0]/45 text-[#e3fbb0]'
                        : 'spatial-btn-rose text-white'
                    }`}
                  >
                    <Heart className="w-4 h-4" />
                    {prayedToday
                      ? 'ዛሬ አብሬ ጸልያለሁ — አሜን ✓'
                      : prayingDaily
                      ? 'በመመዝገብ ላይ...'
                      : 'አብሬ ጸልያለሁ'}
                  </button>
                </div>
              </div>

              {/* Programs & General Announcement */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-1 text-xs">
                <div className="glass-subtile rounded-2xl p-4 space-y-1">
                  <p className="font-bold text-white evening-heading flex items-center gap-1.5">
                    <CalendarDays className="w-3.5 h-3.5 text-[#8ef0d6]" />
                    ሳምንታዊ መርሐ-ግብር
                  </p>
                  <p className="text-white/72 evening-muted leading-relaxed">
                    {pastorPost.weeklyProgram?.trim()
                      ? pastorPost.weeklyProgram
                      : 'በመጠበቅ ላይ — ከዋና መጋቢው ሲታተም እዚህ ይታያል።'}
                  </p>
                </div>

                <div className="glass-subtile rounded-2xl p-4 space-y-1">
                  <p className="font-bold text-white evening-heading flex items-center gap-1.5">
                    <Megaphone className="w-3.5 h-3.5 text-brand-rose" />
                    ልዩ ፕሮግራም እና ማስታወቂያ
                  </p>
                  <p className="text-white/72 evening-muted leading-relaxed">
                    {pastorPost.specialProgram?.trim() || pastorPost.announcement?.trim()
                      ? `${pastorPost.specialProgram || ''}${
                          pastorPost.specialProgram && pastorPost.announcement ? ' · ' : ''
                        }${pastorPost.announcement || ''}`
                      : 'በመጠበቅ ላይ'}
                  </p>
                </div>
              </div>

              {/* Church Social Media Links */}
              <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-white/12 evening-divider text-xs">
                <span className="font-medium text-white/62 evening-muted">
                  ይፋዊ የቤተክርስቲያን ሚዲያዎች
                </span>
                <div className="flex flex-wrap items-center gap-3.5">
                  {CHURCH_SOCIAL_CHANNELS.map((ch) => (
                    <a
                      key={ch.name}
                      href={ch.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-semibold text-[#8ef0d6] evening-blue hover:underline inline-flex items-center gap-1 whitespace-nowrap"
                    >
                      {ch.name}
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  ))}
                </div>
              </div>
            </div>
          </motion.article>

          {/* UPCOMING EVENTS & LIVE MEMBER RSVP */}
          <section className="glass-panel rounded-[28px] p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-white/12 evening-divider">
              <h3 className="text-sm font-bold text-white evening-heading flex items-center gap-2">
                <CalendarCheck className="w-4 h-4 text-[#8ef0d6]" />
                ቀጣይ ጉባኤዎች እና መርሐ-ግብራት
              </h3>
              <span className="text-xs font-mono-num text-white/62 evening-muted">
                {events.length} መርሐ-ግብራት
              </span>
            </div>

            {events.length === 0 ? (
              <div className="text-center py-8 space-y-1.5">
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-400/15 border border-amber-300/30 text-amber-200 text-xs font-semibold">
                  <Clock className="w-3.5 h-3.5" />
                  በመጠበቅ ላይ
                </span>
                <p className="text-xs text-white/65">
                  የሳምንቱ ጉባኤ መርሐ-ግብራትና አገልጋዮች ከዋና መጋቢው ሲታተሙ እዚህ ይታያሉ።
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {events.slice(0, 6).map((evt) => {
                  const choice = rsvpedIds[evt.id];
                  const responded = Boolean(choice);
                  const rsvpEnabled = evt.allowRsvp !== false;
                  const hasServants = Boolean(
                    evt.wordMinister ||
                      evt.programLeader ||
                      evt.prayerLeader ||
                      evt.worshipTeam ||
                      evt.specialService ||
                      evt.speaker
                  );
                  return (
                    <div
                      key={evt.id}
                      className="glass-subtile rounded-2xl p-4 sm:p-5 flex flex-col justify-between gap-3.5"
                    >
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="font-semibold text-[#8ef0d6] evening-blue">
                            {evt.programType === 'weekly' ? 'የሳምንቱ ፕሮግራም · ' : ''}
                            {evt.category}
                          </span>
                          {rsvpEnabled && (
                            <span className="font-mono-num font-semibold text-white/80">
                              <span className="text-[#8ef0d6]">{evt.rsvpCount} እገኛለሁ</span>
                              {Number(evt.declinedCount || 0) > 0 && (
                                <span className="text-brand-rose"> · {evt.declinedCount} አልገኝም</span>
                              )}
                            </span>
                          )}
                        </div>
                        <p className="text-sm font-bold text-white evening-heading leading-snug">
                          {evt.title}
                        </p>
                        {evt.description && (
                          <p className="text-xs text-white/80 leading-relaxed whitespace-pre-line">
                            {evt.description}
                          </p>
                        )}
                        {hasServants && (
                          <div className="rounded-xl bg-white/[0.06] border border-white/12 p-2.5 space-y-1 text-[11px] text-white/85">
                            <p className="font-bold text-[#8ef0d6]">የዕለቱ አገልጋዮች</p>
                            {evt.wordMinister && (
                              <p>
                                <span className="text-white/60">ቃል፡</span> {evt.wordMinister}
                              </p>
                            )}
                            {evt.programLeader && (
                              <p>
                                <span className="text-white/60">ፕሮግራም መሪ፡</span> {evt.programLeader}
                              </p>
                            )}
                            {evt.prayerLeader && (
                              <p>
                                <span className="text-white/60">ጸሎት፡</span> {evt.prayerLeader}
                              </p>
                            )}
                            {evt.worshipTeam && (
                              <p>
                                <span className="text-white/60">ዝማሬ፡</span> {evt.worshipTeam}
                              </p>
                            )}
                            {evt.specialService && (
                              <p>
                                <span className="text-white/60">ልዩ አገልግሎት፡</span> {evt.specialService}
                              </p>
                            )}
                            {!evt.wordMinister && evt.speaker && (
                              <p>
                                <span className="text-white/60">አገልጋይ፡</span> {evt.speaker}
                              </p>
                            )}
                          </div>
                        )}
                        <p className="text-xs text-white/72 evening-muted flex items-center gap-1.5">
                          <Clock className="w-3.5 h-3.5 shrink-0" />
                          {evt.dateLabel}
                        </p>
                        <p className="text-xs text-white/72 evening-muted flex items-center gap-1.5">
                          <MapPin className="w-3.5 h-3.5 shrink-0" />
                          {evt.location}
                        </p>
                      </div>
                      {rsvpEnabled && (
                        responded ? (
                          <div className="w-full min-h-[42px] py-2 px-3 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 bg-[#3cc4b4]/25 border border-[#7ee8d0]/40 text-[#e3fbb0]">
                            <CalendarCheck className="w-4 h-4" />
                            {choice === 'declined' ? 'አልገኝም ብለዋል' : 'እገኛለሁ ብለዋል ✓'}
                          </div>
                        ) : (
                          <div className="grid grid-cols-2 gap-2">
                            <button
                              type="button"
                              onClick={() => handleEventRsvp(evt, 'attending')}
                              className="min-h-[42px] py-2 px-3 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 spatial-mint-btn text-white"
                            >
                              <CalendarCheck className="w-4 h-4" />
                              እገኛለሁ
                            </button>
                            <button
                              type="button"
                              onClick={() => handleEventRsvp(evt, 'declined')}
                              className="min-h-[42px] py-2 px-3 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 bg-white/10 hover:bg-white/18 border border-white/18 text-white/90 transition-colors"
                            >
                              አልገኝም
                            </button>
                          </div>
                        )
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}

      {/* TAB 3: MINISTRIES (ህብረቶች — 10 Segmented Ministries + Approved Private Feed) */}
      {activeTab === 'ministries' && (
        <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <section className="lg:col-span-5 glass-panel rounded-[28px] p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-white evening-heading flex items-center gap-2">
                {ministryTab === 'fellowship' ? (
                  <Users className="w-4 h-4 text-[#8ef0d6]" />
                ) : (
                  <GraduationCap className="w-4 h-4 text-brand-rose" />
                )}
                ህብረቶች እና ትምህርቶች
              </h3>
              <span className="text-xs font-mono-num text-white/62 evening-muted">
                {approvedDepts.length}/{departments.length}
              </span>
            </div>

            <p className="text-xs text-white/72 evening-muted leading-relaxed">
              መቀላቀል የሚፈልጉትን ህብረት ወይም የትምህርት ክፍል ይምረጡ። የዘርፉ መሪ ሲያጸድቀው የግል መልዕክቶቹ ይከፈቱልዎታል።
            </p>

            {/* Segmented Filter Tabs */}
            <div className="flex items-center gap-1 p-1 rounded-full bg-white/[0.08] border border-white/15">
              <button
                type="button"
                onClick={() => setMinistryTab('fellowship')}
                className={`flex-1 min-h-[42px] py-1.5 px-3 rounded-full text-xs font-semibold transition-all whitespace-nowrap ${
                  ministryTab === 'fellowship'
                    ? 'bg-white text-[#0c2b27] shadow-sm'
                    : 'text-white/75 hover:text-white'
                }`}
              >
                የህብረት ({fellowships.length})
              </button>
              <button
                type="button"
                onClick={() => setMinistryTab('education')}
                className={`flex-1 min-h-[42px] py-1.5 px-3 rounded-full text-xs font-semibold transition-all whitespace-nowrap ${
                  ministryTab === 'education'
                    ? 'bg-white text-[#0c2b27] shadow-sm'
                    : 'text-white/75 hover:text-white'
                }`}
              >
                የትምህርት ({educationDepts.length})
              </button>
            </div>

            <div className="divide-y divide-white/12 evening-divider">
              {visibleBrowseDepts.map((dept) => {
                const status = currentMember?.deptStatus?.[dept.id] || 'none';
                return (
                  <div
                    key={dept.id}
                    className="py-3.5 flex items-center justify-between gap-3 first:pt-1 last:pb-0"
                  >
                    <div className="min-w-0">
                      <p className="text-xs sm:text-sm font-bold text-white evening-heading truncate">
                        {dept.name}
                      </p>
                      <p className="text-[11px] text-white/62 evening-muted truncate mt-0.5">
                        {dept.leader}
                        {dept.schedule ? ` · ${dept.schedule}` : ''}
                      </p>
                    </div>

                    {!currentMember ? (
                      <span className="text-[11px] text-white/62 whitespace-nowrap">
                        ለአባላት ብቻ
                      </span>
                    ) : status === 'approved' ? (
                      <span className="text-xs font-semibold text-[#8ef0d6] inline-flex items-center gap-1 whitespace-nowrap">
                        <Check className="w-3.5 h-3.5" />
                        ጸድቋል
                      </span>
                    ) : status === 'pending' ? (
                      <span className="text-xs font-semibold text-[#fde68a] whitespace-nowrap">
                        በመጠባበቅ ላይ
                      </span>
                    ) : (
                      <button
                        type="button"
                        disabled={joiningDeptId === dept.id}
                        onClick={async () => {
                          setJoiningDeptId(dept.id);
                          try {
                            await onRequestJoinDept(dept.id);
                          } finally {
                            setJoiningDeptId(null);
                          }
                        }}
                        className="min-h-[40px] px-3.5 py-1.5 rounded-xl spatial-mint-btn disabled:opacity-60 text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        {joiningDeptId === dept.id ? 'በመላክ ላይ...' : 'ለመቀላቀል ጠይቅ'}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </section>

          <motion.section
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, ease: EASE_OUT }}
            className="lg:col-span-7 glass-panel rounded-[28px] p-5 sm:p-6 space-y-4"
          >
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-white/12 evening-divider">
              <h3 className="text-sm font-bold text-white evening-heading flex items-center gap-2">
                <MessageSquare className="w-4 h-4 text-[#8ef0d6]" />
                የህብረቶችዎ ልዩ መልዕክቶች
              </h3>
              <span className="text-xs font-mono-num text-white/62 evening-muted">
                {approvedFeed.length} መልዕክቶች
              </span>
            </div>

            {approvedDepts.length === 0 ? (
              <div className="glass-subtile rounded-2xl p-5 text-center space-y-1.5">
                <p className="text-xs font-semibold text-white/95 evening-heading">
                  ገና የጸደቀልዎ የህብረት ወይም የትምህርት ዘርፍ የለም
                </p>
                <p className="text-xs text-white/72 evening-muted leading-relaxed">
                  ከሚፈልጉት ህብረት ወይም ትምህርት “ለመቀላቀል ጠይቅ” ሲጫኑና የዘርፉ መሪ ሲያጸድቀው የግል ፕሮግራሞች እና ማስታወቂያዎች እዚህ ይከፈቱልዎታል።
                </p>
              </div>
            ) : approvedFeed.length === 0 ? (
              <p className="text-xs text-white/72 evening-muted py-4 text-center">
                በተቀላቀሉባቸው ዘርፎች ውስጥ እስካሁን አዲስ መልዕክት አልተላከም።
              </p>
            ) : (
              <div className="space-y-3">
                {approvedFeed.map((msg) => (
                  <div
                    key={msg.id}
                    className="glass-subtile rounded-2xl p-4 space-y-1.5 hover:border-[#7ee8d0]/45 transition-colors"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-white/62 evening-muted">
                      <span className="font-semibold text-[#8ef0d6] evening-blue">
                        {msg.deptName} · {msg.authorName}
                      </span>
                      <span>{formatTimestamp(msg.createdAt)}</span>
                    </div>
                    <p className="text-sm font-bold text-white evening-heading">
                      {msg.title}
                    </p>
                    {msg.eventTime && (
                      <p className="text-xs font-semibold text-brand-rose evening-rose">
                        ሰዓት / ቀን፡ {msg.eventTime}
                      </p>
                    )}
                    <p className="text-xs sm:text-sm text-white/80 evening-muted leading-relaxed whitespace-pre-line">
                      {msg.body}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </motion.section>
        </div>
      )}

      {/* TAB 4: GIVING (አስራት/መባ — Bank Accounts, Receipt Submission & History) */}
      {activeTab === 'giving' && (
        <div className="relative z-10 max-w-2xl mx-auto">
          <motion.section
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, ease: EASE_OUT }}
            className="glass-panel rounded-[28px] p-5 sm:p-6 space-y-4"
          >
            <div>
              <h3 className="text-sm sm:text-base font-bold text-white evening-heading flex items-center gap-2">
                <HeartHandshake className="w-4 h-4 text-brand-rose" />
                አስራት እና መባ መላኪያ
              </h3>
              <p className="text-xs text-white/72 evening-muted mt-1 leading-relaxed">
                በባንክ ወይም በቴሌብር ከላኩ በኋላ ልዩ የትራንዛክሽን ቁጥሩን (FT / Ref) ያስገቡ።
              </p>
            </div>

            {myReceipts.length > 0 && (
              <div className="glass-subtile rounded-2xl p-3.5 flex items-center justify-between text-xs">
                <span className="font-medium text-white/72 evening-muted">
                  ጠቅላላ የተረጋገጠ ስጦታዎ
                </span>
                <strong className="font-mono-num text-sm text-[#8ef0d6]">
                  {verifiedGivingTotal.toLocaleString()} ብር
                </strong>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
              <div className="glass-subtile flex items-center justify-between gap-2 p-3.5 rounded-2xl">
                <div className="min-w-0">
                  <p className="text-[11px] text-white/62 evening-muted">ንግድ ባንክ (CBE)</p>
                  <p className="font-mono-num font-bold text-white evening-heading mt-0.5">
                    1000245678912
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => copyAccount('1000245678912', 'የንግድ ባንክ ቁጥር ተቀድቷል!')}
                  className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl hover:bg-white/15 text-white/80"
                  aria-label="የባንክ ቁጥር ቅዳ"
                >
                  <Copy className="w-4 h-4" />
                </button>
              </div>

              <div className="glass-subtile flex items-center justify-between gap-2 p-3.5 rounded-2xl">
                <div className="min-w-0">
                  <p className="text-[11px] text-white/62 evening-muted">ቴሌብር (Telebirr)</p>
                  <p className="font-mono-num font-bold text-white evening-heading mt-0.5">
                    0911-002233
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => copyAccount('0911002233', 'የቴሌብር ቁጥር ተቀድቷል!')}
                  className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl hover:bg-white/15 text-white/80"
                  aria-label="የቴሌብር ቁጥር ቅዳ"
                >
                  <Copy className="w-4 h-4" />
                </button>
              </div>
            </div>

            {currentMember && (
              <form onSubmit={handleTitheSubmit} className="space-y-3 pt-1">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <select
                    value={titheType}
                    onChange={(e) => setTitheType(e.target.value as TitheReceipt['type'])}
                    className="ecms-input min-h-[46px] px-3 py-2.5 rounded-xl text-base sm:text-xs"
                  >
                    <option value="አስራት (Tithe)">አስራት በኩራት</option>
                    <option value="መባ (Offering)">መባ (Offering)</option>
                    <option value="የህንፃ ግንባታ">የህንፃ ግንባታ</option>
                  </select>
                  <input
                    type="number"
                    min={10}
                    required
                    value={titheAmount}
                    onChange={(e) => setTitheAmount(e.target.value)}
                    placeholder="መጠን (ብር)"
                    className="ecms-input min-h-[46px] px-3 py-2.5 rounded-xl text-base sm:text-xs font-mono-num"
                  />
                </div>
                <input
                  type="text"
                  required
                  value={titheRef}
                  onChange={(e) => setTitheRef(e.target.value.toUpperCase())}
                  placeholder="የትራንዛክሽን ቁጥር (ምሳሌ: FT241098XY)"
                  className="ecms-input w-full min-h-[46px] px-3 py-2.5 rounded-xl text-base sm:text-xs font-mono-num uppercase"
                />
                <button
                  type="submit"
                  disabled={submittingTithe}
                  className="w-full min-h-[48px] py-2.5 rounded-xl spatial-btn-rose disabled:opacity-60 text-white text-xs font-semibold transition-colors"
                >
                  {submittingTithe ? 'በመላክ ላይ...' : 'ደረሰኝ ላክ'}
                </button>
              </form>
            )}

            {myReceipts.length > 0 && (
              <div className="pt-3 border-t border-white/12 evening-divider space-y-2">
                <p className="text-xs font-semibold text-white/72 evening-muted">
                  የቅርብ ጊዜ የአስራት እና መባ ታሪክ ({myReceipts.length})
                </p>
                <div className="space-y-1.5 max-h-60 overflow-y-auto pr-1">
                  {myReceipts.map((r) => (
                    <div
                      key={r.id}
                      className="flex items-center justify-between text-xs py-2 border-b border-white/10 last:border-0"
                    >
                      <div className="min-w-0">
                        <p className="font-mono-num font-semibold text-white evening-heading">
                          {r.ref} · {Number(r.amount).toLocaleString()} ብር
                        </p>
                        <p className="text-[11px] text-white/62 evening-muted">{r.type}</p>
                      </div>
                      <span
                        className={`text-xs font-semibold whitespace-nowrap ${
                          r.status === 'verified'
                            ? 'text-[#8ef0d6]'
                            : r.status === 'flagged'
                            ? 'text-[#fda4cf]'
                            : 'text-[#fde68a]'
                        }`}
                      >
                        {r.status === 'verified'
                          ? 'ተረጋግጧል'
                          : r.status === 'flagged'
                          ? 'ተመልሷል'
                          : 'በማጣራት ላይ'}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </motion.section>
        </div>
      )}

      {/* TAB 5: PRAYER (ጸሎት — Spiritual Journey / Visit Request + Prayer Wall) */}
      {activeTab === 'prayer' && (
        <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {currentMember && (
            <section className="lg:col-span-4 glass-panel rounded-[28px] p-5 sm:p-6 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-white evening-heading flex items-center gap-2">
                  <Award className="w-4 h-4 text-[#8ef0d6]" />
                  መንፈሳዊ ጉዞ
                </h3>
                <span className="text-xs font-semibold text-brand-rose evening-rose">
                  {currentMember.baptized ? 'የተጠመቁ ✓' : SPIRITUAL_STAGES[spiritualStageIndex]}
                </span>
              </div>

              <div className="grid grid-cols-4 gap-1.5">
                {SPIRITUAL_STAGES.map((stage, idx) => {
                  const completed = idx <= spiritualStageIndex;
                  return (
                    <div key={stage} className="space-y-1.5">
                      <div
                        className={`h-1.5 rounded-full transition-colors ${
                          completed ? 'bg-[#7ee8d0]' : 'bg-white/14'
                        }`}
                      />
                      <p
                        className={`text-[10px] font-semibold truncate ${
                          completed
                            ? 'text-[#8ef0d6] evening-blue'
                            : 'text-white/62'
                        }`}
                      >
                        {stage}
                      </p>
                    </div>
                  );
                })}
              </div>

              <div className="glass-subtile rounded-2xl p-3.5 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-white/62 evening-muted flex items-center gap-1.5">
                    <Home className="w-3.5 h-3.5 text-[#8ef0d6]" />
                    ቀጠና / ቤተሰብ
                  </span>
                  <span className="font-semibold text-white evening-heading truncate">
                    {currentMember.zone?.split('—')[0]?.trim() || currentMember.address}
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setVisitOpen((v) => !v)}
                className="w-full min-h-[44px] py-2.5 px-3 rounded-xl border border-[#fda4cf]/30 bg-rose-500/15 hover:bg-rose-500/25 text-brand-rose evening-rose text-xs font-semibold inline-flex items-center justify-center gap-2 transition-colors"
              >
                <HeartHandshake className="w-4 h-4" />
                {visitOpen ? 'ቅጹን ዝጋ' : 'የእረኝነት ጉብኝት / ምክር ጠይቅ'}
              </button>

              {visitOpen && (
                <form onSubmit={handleVisitRequestSubmit} className="space-y-2.5 pt-1">
                  <select
                    value={visitReason}
                    onChange={(e) => setVisitReason(e.target.value)}
                    className="ecms-input w-full min-h-[46px] px-3 py-2 rounded-xl text-base sm:text-xs"
                  >
                    <option value="የቤት የጸሎት ጉብኝት">የቤት የጸሎት ጉብኝት</option>
                    <option value="መንፈሳዊ ምክር እና ውይይት">መንፈሳዊ ምክር እና ውይይት</option>
                    <option value="የሕመምተኛ ጸሎት እና ጠየቃ">የሕመምተኛ ጸሎት እና ጠየቃ</option>
                    <option value="የቤተሰብ ወይም የጋብቻ ጉዳይ">የቤተሰብ ወይም የጋብቻ ጉዳይ</option>
                  </select>
                  <textarea
                    rows={2}
                    value={visitNote}
                    onChange={(e) => setVisitNote(e.target.value)}
                    placeholder="አጭር ማብራሪያ ወይም ምቹ ቀን..."
                    className="ecms-input w-full px-3 py-2.5 rounded-xl text-base sm:text-xs resize-none"
                  />
                  <button
                    type="submit"
                    disabled={sendingVisit}
                    className="w-full min-h-[44px] py-2 rounded-xl spatial-btn-rose text-white text-xs font-semibold transition-colors"
                  >
                    {sendingVisit ? 'በመላክ ላይ...' : 'በሚስጥር ለመጋቢው ላክ'}
                  </button>
                </form>
              )}
            </section>
          )}

          <motion.section
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, ease: EASE_OUT }}
            className={`${currentMember ? 'lg:col-span-8' : 'lg:col-span-12'} glass-panel rounded-[28px] p-5 sm:p-6 space-y-5`}
          >
            <div>
              <h3 className="text-sm sm:text-base font-bold text-white evening-heading flex items-center gap-2">
                <Heart className="w-4 h-4 text-brand-rose" />
                የጋራ ጸሎት እና ምስጋና
              </h3>
              <p className="text-xs text-white/72 evening-muted mt-1">
                የጸሎት ርዕስዎን እና ምስጋናዎን ለሁሉም ምዕመናን ወይም በሚስጥር ለዋና መጋቢው ብቻ ያጋሩ።
              </p>
            </div>

            <form onSubmit={handlePrayerSubmit} className="glass-subtile rounded-2xl p-4 sm:p-5 space-y-3.5">
              <textarea
                rows={3}
                required
                maxLength={VALIDATION_LIMITS.prayerTextMax}
                value={prayerText}
                onChange={(e) => setPrayerText(e.target.value)}
                placeholder="የጸሎት ርዕስዎን ወይም ምስጋናዎን እዚህ ይጻፉ..."
                className="ecms-input w-full px-4 py-3 rounded-xl text-base sm:text-sm focus:outline-none resize-none"
              />

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-3">
                  <div className="flex items-center gap-1 p-1 bg-white/[0.08] border border-white/15 rounded-xl w-full sm:w-auto">
                    <button
                      type="button"
                      onClick={() => setPrayerVisibility('public')}
                      className={`flex-1 sm:flex-initial min-h-[40px] px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                        prayerVisibility === 'public'
                          ? 'spatial-mint-btn'
                          : 'text-white/72'
                      }`}
                    >
                      ለሁሉም ምዕመናን
                    </button>
                    <button
                      type="button"
                      onClick={() => setPrayerVisibility('pastor')}
                      className={`flex-1 sm:flex-initial min-h-[40px] px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                        prayerVisibility === 'pastor'
                          ? 'spatial-btn-rose'
                          : 'text-white/72 hover:text-white'
                      }`}
                    >
                      ለመጋቢው ብቻ
                    </button>
                  </div>

                  <label className="min-h-[40px] inline-flex items-center gap-2 text-xs text-white/85 evening-heading cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={prayerAnon}
                      onChange={(e) => setPrayerAnon(e.target.checked)}
                      className="w-4 h-4 rounded border-white/30 bg-white/10 text-[#8ef0d6] focus:ring-[#7ee8d0]"
                    />
                    ስሜ አይጠቀስ
                  </label>
                </div>

                <button
                  type="submit"
                  disabled={submittingPrayer}
                  className="w-full sm:w-auto min-h-[44px] px-5 py-2.5 rounded-xl spatial-mint-btn disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
                >
                  <Send className="w-3.5 h-3.5" />
                  {submittingPrayer ? 'በመላክ ላይ...' : 'መልዕክት ላክ'}
                </button>
              </div>
            </form>

            {myPrivatePrayers.length > 0 && (
              <div className="pt-1 space-y-2.5">
                <div className="flex items-center justify-between text-xs text-white/70">
                  <span className="font-semibold text-[#fda4cf] inline-flex items-center gap-1.5">
                    <Heart className="w-3.5 h-3.5 fill-[#fda4cf]/40" />
                    በሚስጥር ለመጋቢው የላኳቸው የጸሎት ርዕሶች
                  </span>
                  <span className="font-mono-num">{myPrivatePrayers.length}</span>
                </div>
                <div className="space-y-2">
                  {activePrivatePrayers.map((p) => (
                    <div
                      key={p.id}
                      className="glass-subtile rounded-2xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 border border-[#fda4cf]/25"
                    >
                      <div className="space-y-1 min-w-0">
                        <p className="text-[11px] text-white/60">
                          ለመጋቢው ብቻ · {formatTimestamp(p.createdAt)} ·{' '}
                          <span className="text-amber-200/80">
                            {formatRemainingTime(p.createdAt, RETENTION_MS.prayer, nowTick)}
                          </span>
                        </p>
                        <p className="text-xs sm:text-sm text-white/95 leading-relaxed whitespace-pre-line">
                          {p.text}
                        </p>
                      </div>
                      <span
                        className={`text-xs font-semibold whitespace-nowrap shrink-0 px-2.5 py-1 rounded-full ${
                          p.prayed
                            ? 'bg-emerald-500/20 text-[#8ef0d6] border border-emerald-400/30'
                            : 'bg-white/10 text-amber-200 border border-white/15'
                        }`}
                      >
                        {p.prayed ? 'መጋቢው ጸልየውበታል ✓' : 'ለመጋቢው ደርሷል'}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="pt-1 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-white/62 evening-muted">
                <span className="font-semibold">
                  የቅዱሳን የጋራ የጸሎት እና መልዕክት ግድግዳ (በ24 ሰዓት ይጸዳል)
                </span>
                <span className="font-mono-num">{activePublicPrayers.length} ርዕሶች</span>
              </div>

              {activePublicPrayers.length === 0 ? (
                <p className="text-xs text-white/72 evening-muted py-6 text-center">
                  እስካሁን የተጋራ የጸሎት ርዕስ የለም — የመጀመሪያውን ይላኩ።
                </p>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                  {activePublicPrayers.map((p) => {
                    const hasLiked = Boolean(myAmenPrayerIds[p.id]);
                    const count = Math.max(0, Number(p.amenCount || 0));
                    return (
                      <motion.div
                        key={p.id}
                        whileHover={{ y: -2 }}
                        transition={{ duration: 0.18 }}
                        className="glass-subtile rounded-2xl p-4 sm:p-5 flex flex-col justify-between gap-3.5"
                      >
                        <div className="space-y-2">
                          <div className="flex items-center justify-between gap-2 text-xs text-white/62 evening-muted">
                            <span className="font-semibold text-white evening-heading truncate">
                              {p.sender}
                            </span>
                            <span className="whitespace-nowrap text-[11px]">
                              {formatRemainingTime(p.createdAt, RETENTION_MS.prayer, nowTick)}
                            </span>
                          </div>
                          <p className="text-xs sm:text-sm text-white/95 evening-muted leading-relaxed whitespace-pre-line">
                            {p.text}
                          </p>
                        </div>

                        <div className="flex items-center justify-between gap-2 pt-3 border-t border-white/12 evening-divider">
                          <span className="text-xs font-medium text-[#8ef0d6]">
                            {p.prayed ? 'መጋቢው ጸልየውበታል ✓' : 'በጋራ እንጸልይ'}
                          </span>
                          <button
                            type="button"
                            onClick={() => onJoinPrayer(p)}
                            aria-pressed={hasLiked}
                            title={hasLiked ? 'የአሜን ምልክትዎን ለማንሳት ይጫኑ' : 'አብሬ ጸልያለሁ / አሜን'}
                            className={`min-h-[42px] px-3.5 py-1.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 transition-all whitespace-nowrap cursor-pointer ${
                              hasLiked
                                ? 'bg-rose-500/25 border-rose-400/70 text-rose-100 hover:bg-rose-500/35'
                                : 'bg-white/10 border-white/18 hover:border-[#fda4cf]/60 hover:bg-white/16 text-white'
                            }`}
                          >
                            <Heart
                              className={`w-3.5 h-3.5 transition-transform ${
                                hasLiked
                                  ? 'text-rose-400 fill-rose-400 scale-110'
                                  : 'text-brand-rose'
                              }`}
                            />
                            <span>{hasLiked ? 'አሜን ብያለሁ' : 'አሜን'}</span>
                            <span className="font-mono-num">
                              (<AnimatedCounter value={count} duration={350} />)
                            </span>
                          </button>
                        </div>
                      </motion.div>
                    );
                  })}
                </div>
              )}
            </div>
          </motion.section>
        </div>
      )}

      {/* TAB 6: MESSAGES (መልዕክቶች — Personal Direct Messages from Senior Pastor) */}
      {activeTab === 'messages' && (
        <div className="relative z-10 max-w-2xl mx-auto">
          <motion.section
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, ease: EASE_OUT }}
            className="glass-panel-rose rounded-[28px] p-5 sm:p-6 space-y-4"
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm sm:text-base font-bold text-white evening-heading flex items-center gap-2">
                <Mail className="w-4 h-4 text-brand-rose" />
                ከዋና መጋቢው ለእርስዎ የተላኩ የግል መልዕክቶች
              </h3>
              <span className="text-xs font-mono-num text-brand-rose evening-rose font-semibold">
                {unreadDmCount > 0
                  ? `${unreadDmCount} አዲስ`
                  : `${activeDirectMessages.length} መልዕክት`}
              </span>
            </div>

            {!currentMember ? (
              <p className="text-xs text-white/72 evening-muted leading-relaxed py-4 text-center">
                የግል የእረኝነት መልዕክቶችን ለማየት እባክዎ በአባልነት መለያዎ ይግቡ ወይም ከ"መቅደስ" ትር አባል ይምረጡ።
              </p>
            ) : activeDirectMessages.length === 0 ? (
              <p className="text-xs text-white/72 evening-muted leading-relaxed py-6 text-center">
                እስካሁን ከዋና መጋቢው የተላከ የግል የእረኝነት መልዕክት የለም። አዲስ መልዕክት ሲላክልዎ ወዲያውኑ እዚህ ይታያል (በ24 ሰዓት ይጸዳል)።
              </p>
            ) : (
              <div className="space-y-3">
                {activeDirectMessages.map((dm) => (
                  <div
                    key={dm.id}
                    className="glass-subtile rounded-2xl p-4 flex flex-col sm:flex-row sm:items-start justify-between gap-3"
                  >
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-white/62 evening-muted">
                        <span className="font-semibold text-white evening-heading">
                          {dm.senderName}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{formatTimestamp(dm.createdAt)}</span>
                        <span aria-hidden="true">·</span>
                        <span className="text-[11px] text-amber-200/80">
                          {formatRemainingTime(dm.createdAt, RETENTION_MS.directMessage, nowTick)}
                        </span>
                      </div>
                      <p className="text-sm text-white/95 evening-muted leading-relaxed">
                        {dm.text}
                      </p>
                    </div>
                    {!dm.read && (
                      <button
                        type="button"
                        onClick={() => onMarkDirectMessageRead(dm.id)}
                        className="min-h-[42px] px-3.5 py-1.5 rounded-xl spatial-btn-rose text-white text-xs font-semibold whitespace-nowrap shrink-0 transition-colors"
                      >
                        አንብቤያለሁ
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </motion.section>
        </div>
      )}
    </div>
  );
};
