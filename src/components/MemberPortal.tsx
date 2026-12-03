import React, { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import { motion } from 'motion/react';
import {
  BookOpen,
  CalendarDays,
  Check,
  Copy,
  Heart,
  HeartHandshake,
  Mail,
  Megaphone,
  MessageSquare,
  QrCode,
  Send,
  User,
  Users,
} from 'lucide-react';
import {
  Department,
  DepartmentMessage,
  DeptId,
  DirectMessage,
  Member,
  PastorPost,
  PrayerRequest,
  TitheReceipt,
  VALIDATION_LIMITS,
  formatTimestamp,
} from '../types';
import { AnimatedCounter } from './AnimatedCounter';

interface MemberPortalProps {
  currentMember: Member | null;
  isStaffPreview: boolean;
  pastorPost: PastorPost;
  departments: Department[];
  deptMessages: Record<DeptId, DepartmentMessage[]>;
  directMessages: DirectMessage[];
  myReceipts: TitheReceipt[];
  publicPrayers: PrayerRequest[];
  onRequestJoinDept: (deptId: DeptId) => Promise<void>;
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
  onOpenBadge: (member: Member) => void;
  onNotify: (msg: string, isError?: boolean) => void;
}

const EASE_OUT = [0.16, 1, 0.3, 1] as const;

export const MemberPortal: React.FC<MemberPortalProps> = ({
  currentMember,
  isStaffPreview,
  pastorPost,
  departments,
  deptMessages,
  directMessages,
  myReceipts,
  publicPrayers,
  onRequestJoinDept,
  onSubmitTithe,
  onSubmitPrayer,
  onJoinPrayer,
  onMarkDirectMessageRead,
  onOpenBadge,
  onNotify,
}) => {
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

  // Mini QR canvas on badge card
  const miniQrRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (!currentMember || !miniQrRef.current) return;
    const payload = JSON.stringify({
      church: 'FGBC-BOLE',
      badge: currentMember.badgeCode,
      memberId: currentMember.id,
      name: currentMember.fullName,
    });
    QRCode.toCanvas(miniQrRef.current, payload, {
      width: 52,
      margin: 1,
      color: { dark: '#002347', light: '#FFFFFF' },
      errorCorrectionLevel: 'M',
    }).catch(() => {});
  }, [currentMember]);

  const handleTitheSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const normalizedRef = titheRef.trim().toUpperCase().replace(/\s+/g, '');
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

  const approvedDepts = currentMember
    ? departments.filter((d) => currentMember.deptStatus?.[d.id] === 'approved')
    : [];
  const approvedFeed = approvedDepts.flatMap((d) =>
    (deptMessages[d.id] || []).map((msg) => ({ ...msg, deptName: d.name }))
  );

  return (
    <div className="glass-stage rounded-3xl p-4 sm:p-6 lg:p-7 border border-slate-200/70 dark:border-slate-800/70">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* LEFT SIDEBAR (4 COLS): MEMBER BADGE, MINISTRIES & TITHE */}
        <div className="lg:col-span-4 space-y-6">
          {/* Interactive Digital Member Badge (or Staff Preview Info) */}
          {currentMember ? (
            <motion.button
              type="button"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, ease: EASE_OUT }}
              onClick={() => onOpenBadge(currentMember)}
              className="holo-id-card w-full text-left rounded-2xl p-5 text-white border border-blue-400/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0066B3]"
            >
              <div className="flex items-center justify-between gap-2 mb-4">
                <div className="text-xs text-blue-200 font-medium">
                  የአባልነት መታወቂያ ባጅ · የቦሌ አጥብያ
                </div>
                <span className="text-xs font-semibold text-white/90 inline-flex items-center gap-1 whitespace-nowrap">
                  <QrCode className="w-3.5 h-3.5" />
                  ባጅ ክፈት
                </span>
              </div>

              <div className="flex items-center gap-3.5 mb-4">
                <div className="w-14 h-14 rounded-xl bg-white/15 border border-white/30 overflow-hidden flex items-center justify-center shrink-0">
                  {currentMember.photoUrl ? (
                    <img
                      src={currentMember.photoUrl}
                      alt={currentMember.fullName}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <User className="w-7 h-7 text-blue-100" />
                  )}
                </div>
                <div className="min-w-0">
                  <h2 className="text-lg font-bold tracking-tight truncate">
                    {currentMember.fullName}
                  </h2>
                  <p className="text-xs text-blue-200 font-mono-num mt-0.5">
                    {currentMember.badgeCode} · {currentMember.phone}
                  </p>
                  {currentMember.username && (
                    <p className="text-[11px] text-blue-300/90 font-mono-num mt-0.5">
                      @{currentMember.username}
                    </p>
                  )}
                </div>
              </div>

              <div className="flex items-end justify-between gap-3 pt-3.5 border-t border-white/15">
                <div className="min-w-0">
                  <p className="text-[11px] text-blue-200">የጸደቁ ህብረቶች</p>
                  <p className="text-xs font-semibold text-white truncate mt-0.5">
                    {approvedDepts.length > 0
                      ? `${approvedDepts.length} ህብረት · ${approvedDepts.map((d) => d.name).join(', ')}`
                      : '0 ህብረት · አጠቃላይ ምዕመን'}
                  </p>
                </div>
                <div className="bg-white p-1 rounded-lg shrink-0">
                  <canvas ref={miniQrRef} className="block" />
                </div>
              </div>
            </motion.button>
          ) : (
            <div className="glass-panel rounded-2xl p-5 space-y-2">
              <p className="text-xs font-bold text-[#0066B3] dark:text-blue-400">
                {isStaffPreview ? 'የመጋቢ ቅድመ-እይታ (Member View)' : 'የጽህፈት ቤት የአባልነት መለያ'}
              </p>
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                {isStaffPreview
                  ? 'ይህን ገጽ እንደ መጋቢ በቅድመ-እይታ እያዩት ነው። አባላት በጽህፈት ቤት በተሰጣቸው Username እና Password ሲገቡ የግል QR ባጃቸውን፣ ህብረቶቻቸውን እና የአስራት መላኪያቸውን እዚህ ያያሉ።'
                  : 'የአባልነት መገለጫዎ በጽህፈት ቤት በኩል ይዘጋጃል።'}
              </p>
            </div>
          )}

          {/* Ministry Membership Requests */}
          <section className="glass-panel rounded-2xl p-5">
            <div className="flex items-center justify-between gap-2 mb-1">
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <Users className="w-4 h-4 text-[#0066B3] dark:text-blue-400" />
                የቤተክርስቲያን ህብረቶች
              </h3>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                <AnimatedCounter value={approvedDepts.length} duration={650} /> / {departments.length}
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mb-4 leading-relaxed">
              የህብረቱ መሪ ፈቃድ እስኪሰጥ ድረስ የመጋቢውን አጠቃላይ መልዕክት ብቻ ይመለከታሉ።
            </p>

            <div className="divide-y divide-slate-200/75 dark:divide-slate-800/80">
              {departments.map((dept) => {
                const status = currentMember?.deptStatus?.[dept.id] || 'none';
                return (
                  <div
                    key={dept.id}
                    className="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                        {dept.name}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                        {dept.leader}
                        {dept.schedule ? ` · ${dept.schedule}` : ''}
                      </p>
                    </div>
                    {!currentMember ? (
                      <span className="text-xs text-slate-400 whitespace-nowrap">አባላት ብቻ</span>
                    ) : status === 'approved' ? (
                      <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 whitespace-nowrap shrink-0">
                        ተፈቅዷል ✓
                      </span>
                    ) : status === 'pending' ? (
                      <span className="text-xs font-semibold text-amber-600 dark:text-amber-400 whitespace-nowrap shrink-0">
                        በመጠባበቅ ላይ
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onRequestJoinDept(dept.id)}
                        className="px-3 py-1.5 rounded-lg bg-[#0066B3] hover:bg-[#003B6F] text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
                      >
                        ጠይቅ
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </section>

          {/* Tithe & Offering Desk */}
          <section className="glass-panel rounded-2xl p-5 space-y-4">
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <HeartHandshake className="w-4 h-4 text-[#D84374]" />
              አስራት እና መባ መስጫ
            </h3>

            <div className="space-y-2">
              <div className="glass-subtile flex items-center justify-between gap-2 p-3 rounded-xl">
                <div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    የኢትዮጵያ ንግድ ባንክ (CBE)
                  </p>
                  <p className="text-sm font-mono-num font-bold text-slate-900 dark:text-slate-100">
                    1000294857362
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => copyAccount('1000294857362', 'የCBE አካውንት ቁጥር ተቀድቷል')}
                  className="px-3 py-1.5 rounded-lg bg-white/90 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
                >
                  <Copy className="w-3.5 h-3.5" />
                  ኮፒ
                </button>
              </div>

              <div className="glass-subtile flex items-center justify-between gap-2 p-3 rounded-xl">
                <div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">ቴሌብር (Telebirr)</p>
                  <p className="text-sm font-mono-num font-bold text-slate-900 dark:text-slate-100">
                    0911223344
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => copyAccount('0911223344', 'የቴሌብር ቁጥር ተቀድቷል')}
                  className="px-3 py-1.5 rounded-lg bg-white/90 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
                >
                  <Copy className="w-3.5 h-3.5" />
                  ኮፒ
                </button>
              </div>
            </div>

            {currentMember && (
              <form onSubmit={handleTitheSubmit} className="space-y-3 pt-1">
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                      የስጦታ ዓይነት
                    </label>
                    <select
                      value={titheType}
                      onChange={(e) => setTitheType(e.target.value as TitheReceipt['type'])}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white/90 dark:bg-slate-950/80 text-xs font-medium text-slate-900 dark:text-slate-100"
                    >
                      <option value="አስራት (Tithe)">አስራት (Tithe)</option>
                      <option value="መባ (Offering)">መባ (Offering)</option>
                      <option value="የህንፃ ግንባታ">የህንፃ ግንባታ</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                      መጠን (ብር)
                    </label>
                    <input
                      type="number"
                      required
                      min={10}
                      value={titheAmount}
                      onChange={(e) => setTitheAmount(e.target.value)}
                      placeholder="1500"
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white/90 dark:bg-slate-950/80 text-xs font-mono-num text-slate-900 dark:text-slate-100"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Transaction Reference No. <span className="text-[#D84374]">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={titheRef}
                    onChange={(e) => setTitheRef(e.target.value)}
                    placeholder="ለምሳሌ FT26329ABC"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white/90 dark:bg-slate-950/80 text-xs font-mono-num uppercase text-slate-900 dark:text-slate-100"
                  />
                </div>

                <button
                  type="submit"
                  disabled={submittingTithe}
                  className="w-full py-2.5 px-4 rounded-lg bg-[#0066B3] hover:bg-[#003B6F] disabled:opacity-60 text-white text-xs font-semibold transition-colors"
                >
                  {submittingTithe ? 'በመላክ ላይ...' : 'ደረሰኝ ለፋይናንስ ላክ'}
                </button>
              </form>
            )}

            {myReceipts.length > 0 && (
              <div className="pt-4 border-t border-slate-200/75 dark:border-slate-800/80 space-y-2">
                <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                  የእርስዎ የቅርብ ጊዜ ደረሰኞች
                </p>
                <div className="divide-y divide-slate-200/75 dark:divide-slate-800/80">
                  {myReceipts.slice(0, 4).map((r) => (
                    <div key={r.id} className="py-2 flex items-center justify-between gap-2 text-xs">
                      <div className="min-w-0">
                        <span className="font-semibold text-slate-800 dark:text-slate-200">
                          {r.type}
                        </span>
                        <span className="text-slate-400 mx-1.5">·</span>
                        <span className="font-mono-num text-slate-500 dark:text-slate-400">
                          {r.ref}
                        </span>
                      </div>
                      <div className="text-right shrink-0 font-mono-num">
                        <span className="font-bold text-slate-900 dark:text-slate-100">
                          {r.amount.toLocaleString()} ብር
                        </span>
                        <span
                          className={`ml-2 font-sans font-semibold ${
                            r.status === 'verified'
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : r.status === 'flagged'
                              ? 'text-rose-600 dark:text-rose-400'
                              : 'text-amber-600 dark:text-amber-400'
                          }`}
                        >
                          {r.status === 'verified'
                            ? 'ተረጋግጧል'
                            : r.status === 'flagged'
                            ? 'ተመልሷል'
                            : 'በመታየት ላይ'}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>
        </div>

        {/* RIGHT MAIN CONTENT (8 COLS): GLASS-EFFECT MESSAGE SANCTUARY */}
        <div className="lg:col-span-8 space-y-6">
          {/* 1. Direct Personal Pastoral Messages (Rose Frosted Glass) */}
          {directMessages.length > 0 && (
            <motion.section
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, ease: EASE_OUT }}
              className="glass-panel-rose rounded-2xl p-5 sm:p-6"
            >
              <div className="flex items-center justify-between gap-2 mb-3">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <Mail className="w-4 h-4 text-[#D84374]" />
                  ከመጋቢው በቀጥታ ለእርስዎ የተላኩ መልዕክቶች
                </h3>
                <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                  <AnimatedCounter value={directMessages.length} duration={600} /> መልዕክት
                </span>
              </div>
              <div className="divide-y divide-rose-200/70 dark:divide-rose-900/50">
                {directMessages.map((dm) => (
                  <div
                    key={dm.id}
                    className="py-3.5 first:pt-0 last:pb-0 flex items-start justify-between gap-4"
                  >
                    <div className="space-y-1">
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        <span className="font-semibold text-[#D84374]">{dm.senderName}</span>
                        <span className="mx-1.5">·</span>
                        <span>{formatTimestamp(dm.createdAt)}</span>
                        {!dm.read && (
                          <>
                            <span className="mx-1.5">·</span>
                            <span className="font-semibold text-[#0066B3] dark:text-blue-400">
                              አዲስ
                            </span>
                          </>
                        )}
                      </div>
                      <p className="text-sm text-slate-800 dark:text-slate-100 leading-relaxed">
                        {dm.text}
                      </p>
                    </div>
                    {!dm.read && (
                      <button
                        type="button"
                        onClick={() => onMarkDirectMessageRead(dm.id)}
                        className="px-3 py-1.5 rounded-lg bg-white/80 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-800 inline-flex items-center gap-1 whitespace-nowrap shrink-0 transition-colors"
                      >
                        <Check className="w-3.5 h-3.5" />
                        አነበብኩት
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </motion.section>
          )}

          {/* 2. Senior Pastor's Daily Word & Church Press (Elevated Glass Sanctuary Card) */}
          <motion.article
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, ease: EASE_OUT }}
            className="glass-panel rounded-2xl overflow-hidden"
          >
            <div className="glass-hero-banner px-6 py-4 text-white flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <BookOpen className="w-4 h-4 text-blue-200 shrink-0" />
                <span className="text-sm font-bold">
                  የመጋቢው የዕለቱ መንፈሳዊ መልዕክት እና ፕረስ
                </span>
              </div>
              <span className="text-xs text-blue-200">ለሁሉም የቦሌ አጥብያ ቅዱሳን</span>
            </div>

            {/* Smooth Horizontal Programs Ticker */}
            <div className="bg-[#001D3D]/95 text-blue-100 py-2.5 px-5 border-b border-white/10 flex items-center gap-3">
              <span className="text-xs font-bold text-[#F472B6] shrink-0">ፕሮግራሞች</span>
              <span className="text-slate-500" aria-hidden="true">
                |
              </span>
              <div className="ticker-wrap flex-1 text-xs">
                <div className="ticker-track gap-12">
                  <span>ሳምንታዊ፡ {pastorPost.weeklyProgram}</span>
                  <span>ልዩ ፕሮግራም፡ {pastorPost.specialProgram}</span>
                  <span>ማስታወቂያ፡ {pastorPost.announcement}</span>
                  <span>ሳምንታዊ፡ {pastorPost.weeklyProgram}</span>
                  <span>ልዩ ፕሮግራም፡ {pastorPost.specialProgram}</span>
                  <span>ማስታወቂያ፡ {pastorPost.announcement}</span>
                </div>
              </div>
            </div>

            <div className="p-6 sm:p-7 space-y-6">
              <div className="space-y-3">
                <h2 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white leading-snug">
                  {pastorPost.title}
                </h2>
                <div className="glass-subtile rounded-xl px-4 py-3">
                  <p className="text-xs sm:text-sm font-semibold text-[#D84374] leading-relaxed">
                    {pastorPost.verse}
                  </p>
                </div>
              </div>

              <p className="text-sm sm:text-[15px] text-slate-700 dark:text-slate-200 leading-[1.75]">
                {pastorPost.body}
              </p>

              {/* Frosted Glass Info Grid */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
                <div className="glass-subtile rounded-xl p-4 space-y-2.5">
                  <h4 className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    <CalendarDays className="w-4 h-4 text-[#0066B3] dark:text-blue-400" />
                    የሳምንቱ እና ልዩ ፕሮግራሞች
                  </h4>
                  <div className="space-y-2 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    <p>
                      <strong className="text-slate-900 dark:text-white">ሳምንታዊ መርሐ-ግብር፡ </strong>
                      {pastorPost.weeklyProgram}
                    </p>
                    <p>
                      <strong className="text-[#D84374]">ልዩ ፕሮግራም፡ </strong>
                      {pastorPost.specialProgram}
                    </p>
                  </div>
                </div>

                <div className="glass-subtile rounded-xl p-4 space-y-2.5">
                  <h4 className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    <Megaphone className="w-4 h-4 text-[#D84374]" />
                    የቤተክርስቲያን የጸሎት ርዕስ እና ማስታወቂያ
                  </h4>
                  <div className="space-y-2 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    <p>{pastorPost.prayer}</p>
                    <p className="text-[#0066B3] dark:text-blue-300 font-medium">
                      ማስታወቂያ፡ {pastorPost.announcement}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </motion.article>

          {/* 3. Approved Department Messages (Frosted Glass Feed) */}
          <motion.section
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.52, delay: 0.06, ease: EASE_OUT }}
            className="glass-panel rounded-2xl p-6 space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <MessageSquare className="w-4 h-4 text-[#0066B3] dark:text-blue-400" />
                  የተፈቀዱልዎ ህብረቶች መልዕክቶች እና ፕሮግራሞች
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  የህብረቱ መሪ ፈቃድ የሰጠዎት ዘርፎች መልዕክት ብቻ እዚህ ይታያል
                </p>
              </div>
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                <AnimatedCounter value={approvedDepts.length} duration={650} /> ዘርፍ ጸድቋል
              </span>
            </div>

            {approvedDepts.length === 0 ? (
              <div className="py-8 text-center border-t border-slate-200/75 dark:border-slate-800/80">
                <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">
                  እስካሁን በህብረት መሪ የጸደቀልዎ ዘርፍ የለም
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  በግራ በኩል ካሉት ህብረቶች አንዱን ይጠይቁ፤ የህብረቱ መሪ እንዳጸደቀው የውስጥ መልዕክቶችን እዚህ ያያሉ።
                </p>
              </div>
            ) : approvedFeed.length === 0 ? (
              <div className="py-8 text-center border-t border-slate-200/75 dark:border-slate-800/80">
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  የተፈቀደልዎ ህብረት ገና አዲስ መልዕክት አልለጠፈም።
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {approvedFeed.map((msg) => (
                  <div
                    key={msg.id}
                    className="glass-subtile rounded-xl p-4 space-y-1.5 transition-transform duration-200 hover:-translate-y-0.5"
                  >
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                      <span className="font-semibold text-[#0066B3] dark:text-blue-400">
                        {msg.deptName}
                      </span>
                      {msg.eventTime && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-medium text-amber-700 dark:text-amber-400">
                            {msg.eventTime}
                          </span>
                        </>
                      )}
                      <span aria-hidden="true">·</span>
                      <span>{formatTimestamp(msg.createdAt)}</span>
                    </div>
                    <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                      {msg.title}
                    </h4>
                    <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                      {msg.body}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </motion.section>

          {/* 4. Congregational Prayer Wall & Private Prayer Composer (Frosted Glass) */}
          <motion.section
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55, delay: 0.1, ease: EASE_OUT }}
            className="glass-panel rounded-2xl p-6 space-y-5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <Heart className="w-4 h-4 text-[#D84374]" />
                  የጸሎት ርዕስ መላኪያ እና የቅዱሳን የጋራ ጸሎት ገጽ
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  የጸሎት ርዕስዎን ለመጋቢው ብቻ በሚስጥር ወይም ለሁሉም ምዕመናን በጋራ ጸሎት ገጽ ማጋራት ይችላሉ።
                </p>
              </div>
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                <AnimatedCounter value={publicPrayers.length} duration={750} /> ርዕሶች
              </span>
            </div>

            <form
              onSubmit={handlePrayerSubmit}
              className="space-y-3 pb-5 border-b border-slate-200/75 dark:border-slate-800/80"
            >
              <textarea
                rows={2}
                required
                maxLength={VALIDATION_LIMITS.prayerTextMax}
                value={prayerText}
                onChange={(e) => setPrayerText(e.target.value)}
                placeholder="የጸሎት ርዕስዎን እዚህ ይጻፉ..."
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300/90 dark:border-slate-700 bg-white/85 dark:bg-slate-950/75 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#0066B3]/40"
              />
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-3">
                  <select
                    value={prayerVisibility}
                    onChange={(e) => setPrayerVisibility(e.target.value as 'public' | 'pastor')}
                    className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white/90 dark:bg-slate-950/80 text-xs font-medium text-slate-800 dark:text-slate-200"
                  >
                    <option value="public">ለሁሉም ምዕመናን ገጽ (Public Prayer Wall)</option>
                    <option value="pastor">ለመጋቢው ብቻ (Private to Pastor)</option>
                  </select>
                  <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={prayerAnon}
                      onChange={(e) => setPrayerAnon(e.target.checked)}
                      className="rounded border-slate-300 text-[#0066B3]"
                    />
                    <span>ስሜ አይጠቀስ</span>
                  </label>
                </div>

                <button
                  type="submit"
                  disabled={submittingPrayer}
                  className="px-4 py-2 rounded-lg bg-[#D84374] hover:bg-[#BE185D] disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
                >
                  <Send className="w-3.5 h-3.5" />
                  {submittingPrayer ? 'በመላክ ላይ...' : 'የጸሎት ርዕስ ላክ'}
                </button>
              </div>
            </form>

            <div className="space-y-3">
              <h4 className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                በምዕመናን የተጋሩ የጸሎት ርዕሶች
              </h4>

              {publicPrayers.length === 0 ? (
                <p className="py-6 text-center text-xs text-slate-500 dark:text-slate-400">
                  እስካሁን የተጋራ የጋራ ጸሎት ርዕስ የለም፤ የመጀመሪያውን ከላይ ያጋሩ።
                </p>
              ) : (
                <div className="space-y-2.5">
                  {publicPrayers.map((p) => (
                    <div
                      key={p.id}
                      className="glass-subtile rounded-xl p-4 flex flex-wrap items-center justify-between gap-4"
                    >
                      <div className="flex-1 min-w-[220px] space-y-1">
                        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                          <span className="font-semibold text-slate-900 dark:text-white">
                            {p.sender}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>{formatTimestamp(p.createdAt)}</span>
                          {p.prayed && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                                መጋቢው ጸልየውበታል ✓
                              </span>
                            </>
                          )}
                        </div>
                        <p className="text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
                          {p.text}
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={() => onJoinPrayer(p)}
                        className="px-3.5 py-2 rounded-lg bg-white/80 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-700 hover:border-[#D84374] hover:text-[#D84374] dark:hover:border-pink-500 dark:hover:text-pink-400 text-slate-700 dark:text-slate-200 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
                      >
                        <Heart className="w-3.5 h-3.5 text-[#D84374]" />
                        <span>አብሬ እጸልያለሁ</span> (
                        <AnimatedCounter value={p.amenCount || 1} duration={450} />)
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </motion.section>
        </div>
      </div>
    </div>
  );
};
