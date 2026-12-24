import React, { useEffect, useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertTriangle,
  ArrowUpRight,
  Calendar,
  CheckCircle2,
  ClipboardCheck,
  Download,
  ExternalLink,
  FileText,
  Heart,
  HeartPulse,
  Home,
  Info,
  KeyRound,
  Music2,
  PenLine,
  PhoneCall,
  PlusCircle,
  Printer,
  QrCode,
  Search,
  Send,
  Smartphone,
  Sparkles,
  Trash2,
  UserX,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import {
  ALL_DEPT_IDS,
  AttendanceRecord,
  CARE_STATUS_LABELS,
  CareStatus,
  ChurchEvent,
  ChurchExpense,
  Department,
  DepartmentRosterEntry,
  DepartmentSecret,
  DeptId,
  EventCategory,
  Member,
  MinistryReport,
  PastorPost,
  PrayerRequest,
  VALIDATION_LIMITS,
  WorshipSong,
  formatTimestamp,
} from '../types';
import { exportToCsv } from '../utils/exportCsv';
import { exportToWord } from '../utils/exportWord';
import {
  RETENTION_MS,
  formatRemainingTime,
  isExpired,
  useNowTick,
} from '../utils/retention';
import { AnimatedCounter } from './AnimatedCounter';
import { MemberInfoModal } from './MemberInfoModal';

interface PastorPortalProps {
  members: Member[];
  departments: Department[];
  departmentSecrets: Record<DeptId, DepartmentSecret>;
  pastorPost: PastorPost;
  events: ChurchEvent[];
  worshipSongs?: WorshipSong[];
  prayers: PrayerRequest[];
  attendanceRecords: AttendanceRecord[];
  deptRoster?: Record<DeptId, DepartmentRosterEntry[]>;
  ministryReports: MinistryReport[];
  expenses: ChurchExpense[];
  onPublishPastorPost: (post: Omit<PastorPost, 'updatedBy' | 'updatedAt'>) => Promise<void>;
  onCreateEvent: (payload: {
    title: string;
    programType?: 'weekly' | 'special';
    category: EventCategory;
    dateLabel: string;
    location: string;
    speaker?: string;
    wordMinister?: string;
    programLeader?: string;
    prayerLeader?: string;
    worshipTeam?: string;
    specialService?: string;
    description?: string;
    allowRsvp?: boolean;
  }) => Promise<void>;
  onDeleteEvent: (eventId: string) => Promise<void>;
  onCreateWorshipSong?: (payload: {
    title: string;
    artist: string;
    audioUrl: string;
    note?: string;
  }) => Promise<void>;
  onDeleteWorshipSong?: (songId: string) => Promise<void>;
  onSeedStarterData?: () => Promise<void>;
  onUpdateDepartmentControl: (
    deptId: DeptId,
    leader: string,
    leaderEmail: string
  ) => Promise<void>;
  onTogglePrayerPrayed: (prayer: PrayerRequest) => Promise<void>;
  onSendDirectMessage: (member: Member, text: string) => Promise<void>;
  onUpdateMemberCare: (member: Member, careStatus: CareStatus, pastoralNotes: string) => Promise<void>;
  onAcknowledgeReport: (report: MinistryReport, pastorNote: string) => Promise<void>;
  onMarkAttendanceSeen?: (record: AttendanceRecord) => Promise<void>;
  onDecideExpense: (expense: ChurchExpense, status: 'approved' | 'rejected') => Promise<void>;
  onOpenPrintSheet: () => void;
  onOpenBadge: (member: Member) => void;
  onCleanupExpiredData?: () => Promise<void>;
  onNotify: (msg: string, isError?: boolean) => void;
}

export const PastorPortal: React.FC<PastorPortalProps> = ({
  members,
  departments,
  departmentSecrets,
  pastorPost,
  events,
  worshipSongs = [],
  prayers,
  attendanceRecords,
  deptRoster = {} as Record<DeptId, DepartmentRosterEntry[]>,
  ministryReports,
  expenses,
  onPublishPastorPost,
  onCreateEvent,
  onDeleteEvent,
  onCreateWorshipSong,
  onDeleteWorshipSong,
  onSeedStarterData,
  onUpdateDepartmentControl,
  onTogglePrayerPrayed,
  onSendDirectMessage,
  onUpdateMemberCare,
  onAcknowledgeReport,
  onMarkAttendanceSeen,
  onDecideExpense,
  onOpenPrintSheet,
  onOpenBadge,
  onCleanupExpiredData,
  onNotify,
}) => {
  const nowTick = useNowTick(60000);
  const [cleaningExpired, setCleaningExpired] = useState(false);
  const [activeTab, setActiveTab] = useState<'overview' | 'studio' | 'reports' | 'leaders'>('overview');

  // Pastor Post Editor State
  const [title, setTitle] = useState(pastorPost.title);
  const [verse, setVerse] = useState(pastorPost.verse);
  const [body, setBody] = useState(pastorPost.body);
  const [bibleReading, setBibleReading] = useState(pastorPost.bibleReading || '');
  const [urgentAnnouncement, setUrgentAnnouncement] = useState(pastorPost.urgentAnnouncement || '');
  const [weeklyProgram, setWeeklyProgram] = useState(pastorPost.weeklyProgram);
  const [specialProgram, setSpecialProgram] = useState(pastorPost.specialProgram);
  const [announcement, setAnnouncement] = useState(pastorPost.announcement);
  const [prayerFocus, setPrayerFocus] = useState(pastorPost.prayer);
  const [savingPost, setSavingPost] = useState(false);

  // Upcoming & Weekly Programs Creator State
  const [evtTitle, setEvtTitle] = useState('');
  const [evtProgramType, setEvtProgramType] = useState<'weekly' | 'special'>('weekly');
  const [evtCategory, setEvtCategory] = useState<EventCategory>('አምልኮ (Worship)');
  const [evtDateLabel, setEvtDateLabel] = useState('');
  const [evtLocation, setEvtLocation] = useState('ዋናው አዳራሽ — ቦሌ');
  const [evtSpeaker, setEvtSpeaker] = useState('');
  const [evtWordMinister, setEvtWordMinister] = useState('');
  const [evtProgramLeader, setEvtProgramLeader] = useState('');
  const [evtPrayerLeader, setEvtPrayerLeader] = useState('');
  const [evtWorshipTeam, setEvtWorshipTeam] = useState('');
  const [evtSpecialService, setEvtSpecialService] = useState('');
  const [evtDescription, setEvtDescription] = useState('');
  const [evtAllowRsvp, setEvtAllowRsvp] = useState(true);
  const [savingEvent, setSavingEvent] = useState(false);
  const [seedingStarter, setSeedingStarter] = useState(false);

  // Daily Worship Song Manager State
  const [songTitle, setSongTitle] = useState('');
  const [songArtist, setSongArtist] = useState('');
  const [songUrl, setSongUrl] = useState('');
  const [songNote, setSongNote] = useState('');
  const [savingSong, setSavingSong] = useState(false);

  // Department Leaders Inline Editor State
  const [leaderDrafts, setLeaderDrafts] = useState<
    Record<string, { leader: string; email: string }>
  >({});

  // Modals & Filters
  const [directoryOpen, setDirectoryOpen] = useState(false);
  const [careModalOpen, setCareModalOpen] = useState(false);
  const [dirSearch, setDirSearch] = useState('');
  const [dirDept, setDirDept] = useState<DeptId | 'all'>('all');
  const [dirPhoneFilter, setDirPhoneFilter] = useState<'all' | 'smartphone' | 'offline'>('all');
  const [prayerFilter, setPrayerFilter] = useState<'all' | 'pastor' | 'public'>('all');

  // Direct Message Composer
  const [dmTarget, setDmTarget] = useState<Member | null>(null);
  const [dmText, setDmText] = useState('');
  const [sendingDm, setSendingDm] = useState(false);

  // Pastoral Care Note Editor
  const [careTarget, setCareTarget] = useState<Member | null>(null);
  const [careStatusDraft, setCareStatusDraft] = useState<CareStatus>('none');
  const [careNotesDraft, setCareNotesDraft] = useState('');
  const [savingCare, setSavingCare] = useState(false);

  // Ministry Report Note drafts
  const [reportNotes, setReportNotes] = useState<Record<string, string>>({});

  // Member full info modal (linked family + attendance activity)
  const [infoTarget, setInfoTarget] = useState<Member | null>(null);

  useEffect(() => {
    setTitle(pastorPost.title);
    setVerse(pastorPost.verse);
    setBody(pastorPost.body);
    setBibleReading(pastorPost.bibleReading || '');
    setUrgentAnnouncement(pastorPost.urgentAnnouncement || '');
    setWeeklyProgram(pastorPost.weeklyProgram);
    setSpecialProgram(pastorPost.specialProgram);
    setAnnouncement(pastorPost.announcement);
    setPrayerFocus(pastorPost.prayer);
  }, [pastorPost]);

  useEffect(() => {
    const next: Record<string, { leader: string; email: string }> = {};
    departments.forEach((d) => {
      const sec = departmentSecrets[d.id];
      next[d.id] = {
        leader: d.leader,
        email: sec?.leaderEmail || '',
      };
    });
    setLeaderDrafts(next);
  }, [departments, departmentSecrets]);

  // Smartphone vs Non-Smartphone stats
  const smartphoneStats = useMemo(() => {
    const smart = members.filter((m) => m.hasSmartphone !== false).length;
    const offline = members.filter((m) => m.hasSmartphone === false).length;
    return {
      smart,
      offline,
      chart: [
        { name: 'ስማርት ስልክ ያላቸው', value: smart, color: '#7ee8d0' },
        { name: 'ስማርት ስልክ የሌላቸው', value: offline, color: '#f472b6' },
      ],
    };
  }, [members]);

  // Pastoral Care Alerts (absences >= 3 OR active careStatus)
  const careAlertMembers = useMemo(() => {
    return members
      .map((m) => {
        const reasons: string[] = [];
        let maxAbs = 0;
        departments.forEach((d) => {
          const count = Number(m.absences?.[d.id] || 0);
          if (count >= 3) {
            reasons.push(`${d.name} (${count} ጊዜ ቀርተዋል)`);
            if (count > maxAbs) maxAbs = count;
          }
        });
        if (m.careStatus && m.careStatus !== 'none') {
          reasons.unshift(CARE_STATUS_LABELS[m.careStatus]);
        }
        return reasons.length > 0 ? { member: m, reasons, maxAbs } : null;
      })
      .filter(
        (item): item is { member: Member; reasons: string[]; maxAbs: number } => item !== null
      )
      .sort((a, b) => b.maxAbs - a.maxAbs);
  }, [departments, members]);

  const pendingReportsCount = useMemo(
    () => ministryReports.filter((r) => !r.acknowledged).length,
    [ministryReports]
  );

  const sentAttendanceReports = useMemo(
    () => attendanceRecords.filter((r) => r.sentToPastor),
    [attendanceRecords]
  );

  const unseenAttendanceCount = useMemo(
    () => sentAttendanceReports.filter((r) => !r.pastorSeen).length,
    [sentAttendanceReports]
  );

  const pendingExpenses = useMemo(
    () => expenses.filter((e) => e.status === 'pending_pastor'),
    [expenses]
  );

  const ministryChartData = useMemo(() => {
    return departments.map((d) => ({
      name: d.name
        .replace('የ', '')
        .replace(' ህብረት', '')
        .replace(' ትምህርት', '')
        .replace(' ጥናት', ''),
      የጸደቁ: members.filter((m) => m.deptStatus?.[d.id] === 'approved').length,
      በመጠባበቅ: members.filter((m) => m.deptStatus?.[d.id] === 'pending').length,
    }));
  }, [departments, members]);

  const attendanceChartData = useMemo(() => {
    return [...attendanceRecords]
      .slice(0, 6)
      .reverse()
      .map((rec) => ({
        name: rec.eventDate.slice(5) || rec.eventName.slice(0, 10),
        የተገኙ: rec.presentCount,
        የቀሩ: rec.absentCount,
      }));
  }, [attendanceRecords]);

  const filteredDirectory = useMemo(() => {
    const q = dirSearch.trim().toLowerCase();
    return members.filter((m) => {
      const matchText =
        !q ||
        m.fullName.toLowerCase().includes(q) ||
        m.phone.toLowerCase().includes(q) ||
        m.address.toLowerCase().includes(q) ||
        (m.zone || '').toLowerCase().includes(q) ||
        (m.householdName || '').toLowerCase().includes(q) ||
        m.badgeCode.toLowerCase().includes(q);
      const matchDept = dirDept === 'all' || m.deptStatus?.[dirDept] === 'approved';
      const matchPhone =
        dirPhoneFilter === 'all' ||
        (dirPhoneFilter === 'smartphone' ? m.hasSmartphone !== false : m.hasSmartphone === false);
      return matchText && matchDept && matchPhone;
    });
  }, [dirDept, dirPhoneFilter, dirSearch, members]);

  const activePrayers = useMemo(
    () => prayers.filter((p) => !isExpired(p.createdAt, RETENTION_MS.prayer, nowTick)),
    [nowTick, prayers]
  );

  const expiredPrayerCount = prayers.length - activePrayers.length;

  const filteredPrayers = useMemo(() => {
    if (prayerFilter === 'all') return activePrayers;
    return activePrayers.filter((p) => p.visibility === prayerFilter);
  }, [activePrayers, prayerFilter]);

  const handleSavePost = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingPost(true);
    try {
      await onPublishPastorPost({
        title: title.trim(),
        verse: verse.trim(),
        body: body.trim(),
        bibleReading: bibleReading.trim(),
        urgentAnnouncement: urgentAnnouncement.trim(),
        dailyPrayerCount: Number(pastorPost.dailyPrayerCount || 0),
        weeklyProgram: weeklyProgram.trim(),
        specialProgram: specialProgram.trim(),
        announcement: announcement.trim(),
        prayer: prayerFocus.trim(),
      });
    } finally {
      setSavingPost(false);
    }
  };

  const handleCreateEventSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (evtTitle.trim().length < 2 || evtDateLabel.trim().length < 2) {
      onNotify('እባክዎ የፕሮግራሙን ርዕስ እና ቀን/ሰዓት ያስገቡ።', true);
      return;
    }
    setSavingEvent(true);
    try {
      await onCreateEvent({
        title: evtTitle.trim().slice(0, VALIDATION_LIMITS.eventTitleMax),
        programType: evtProgramType,
        category: evtCategory,
        dateLabel: evtDateLabel.trim(),
        location: evtLocation.trim() || 'ዋናው አዳራሽ — ቦሌ',
        speaker: evtSpeaker.trim() || evtWordMinister.trim(),
        wordMinister: evtWordMinister.trim(),
        programLeader: evtProgramLeader.trim(),
        prayerLeader: evtPrayerLeader.trim(),
        worshipTeam: evtWorshipTeam.trim(),
        specialService: evtSpecialService.trim(),
        description: evtDescription.trim().slice(0, 600),
        allowRsvp: evtAllowRsvp,
      });
      setEvtTitle('');
      setEvtDateLabel('');
      setEvtSpeaker('');
      setEvtWordMinister('');
      setEvtProgramLeader('');
      setEvtPrayerLeader('');
      setEvtWorshipTeam('');
      setEvtSpecialService('');
      setEvtDescription('');
      setEvtAllowRsvp(true);
    } finally {
      setSavingEvent(false);
    }
  };

  const handleCreateSongSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onCreateWorshipSong) return;
    if (songTitle.trim().length < 2 || songArtist.trim().length < 2 || !/^https?:\/\/.+/i.test(songUrl.trim())) {
      onNotify('እባክዎ ትክክለኛ ርዕስ፣ ዘማሪ እና https:// የሚጀምር የድምጽ ወይም YouTube ሊንክ ያስገቡ።', true);
      return;
    }
    setSavingSong(true);
    try {
      await onCreateWorshipSong({
        title: songTitle.trim(),
        artist: songArtist.trim(),
        audioUrl: songUrl.trim(),
        note: songNote.trim(),
      });
      setSongTitle('');
      setSongArtist('');
      setSongUrl('');
      setSongNote('');
    } finally {
      setSavingSong(false);
    }
  };

  const handleSeedClick = async () => {
    if (!onSeedStarterData) return;
    setSeedingStarter(true);
    try {
      await onSeedStarterData();
    } finally {
      setSeedingStarter(false);
    }
  };

  const handleSendDm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!dmTarget || !dmText.trim()) return;
    setSendingDm(true);
    try {
      await onSendDirectMessage(dmTarget, dmText.trim());
      setDmText('');
      setDmTarget(null);
    } finally {
      setSendingDm(false);
    }
  };

  const handleSaveCare = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!careTarget) return;
    setSavingCare(true);
    try {
      await onUpdateMemberCare(careTarget, careStatusDraft, careNotesDraft.trim());
      setCareTarget(null);
    } finally {
      setSavingCare(false);
    }
  };

  const handleExportMembersCsv = () => {
    exportToCsv(
      `bole-ecms-members-${new Date().toISOString().slice(0, 10)}.csv`,
      ['መለያ ባጅ', 'ሙሉ ስም', 'ስልክ ቁጥር', 'ስማርት ስልክ', 'ቀጠና', 'ቤተሰብ', 'የእረኝነት ሁኔታ', 'ዘርፎች'],
      filteredDirectory.map((m) => [
        m.badgeCode,
        m.fullName,
        m.phone,
        m.hasSmartphone === false ? 'የለውም (Offline)' : 'አለው (App)',
        m.zone || m.address,
        m.householdName || '-',
        CARE_STATUS_LABELS[m.careStatus || 'none'],
        departments
          .filter((d) => m.deptStatus?.[d.id] === 'approved')
          .map((d) => d.name)
          .join(' / ') || 'አጠቃላይ ምዕመን',
      ])
    );
    onNotify('የአባላት ዝርዝር በExcel/CSV ወርዷል!');
  };

  const handleExportMembersWord = () => {
    exportToWord({
      filename: `bole-ecms-members-${new Date().toISOString().slice(0, 10)}.doc`,
      title: 'የአባላት ሙሉ መዝገብ እና የእረኝነት ክትትል',
      subtitle: 'የዋና መጋቢ ጽ/ቤት ሪፖርት',
      headers: ['መለያ ባጅ', 'ሙሉ ስም', 'ስልክ ቁጥር', 'ስማርት ስልክ', 'ቀጠና', 'የእረኝነት ሁኔታ', 'ዘርፎች'],
      rows: filteredDirectory.map((m) => [
        m.badgeCode,
        m.fullName,
        m.phone,
        m.hasSmartphone === false ? 'የለውም' : 'አለው',
        m.zone || m.address,
        CARE_STATUS_LABELS[m.careStatus || 'none'],
        departments
          .filter((d) => m.deptStatus?.[d.id] === 'approved')
          .map((d) => d.name)
          .join(' / ') || 'አጠቃላይ ምዕመን',
      ]),
      summaryText: `ጠቅላላ አባላት፡ ${filteredDirectory.length}`,
      orientation: 'landscape',
    });
    onNotify('የአባላት ዝርዝር በWord (.doc) ወርዷል!');
  };

  return (
    <div className="space-y-6">
      {members.length === 0 && onSeedStarterData && (
        <div className="glass-panel rounded-[28px] border-[#7ee8d0]/35 p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-xs">
          <div className="space-y-1">
            <p className="text-sm font-bold text-white flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#8ef0d6] shrink-0" />
              የቤተክርስቲያን ጅማሬ መረጃ (Starter Data) ገና አልገባም
            </p>
            <p className="text-xs text-white/72 leading-relaxed">
              ሲስተሙ በዜሮ እንዳይጀምር የናሙና አባላትን (bole.member)፣ የጸሎት ርዕሶችን፣ ደረሰኞችን፣ ንብረቶችን እና መርሐ-ግብሮችን በአንድ ጠቅታ ያስገቡ።
            </p>
          </div>
          <button
            type="button"
            disabled={seedingStarter}
            onClick={handleSeedClick}
            className="min-h-[44px] px-4 py-2.5 rounded-xl spatial-mint-btn disabled:opacity-60 text-xs font-semibold inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 shadow-xs"
          >
            <Sparkles className="w-4 h-4" />
            {seedingStarter ? 'መረጃ በመጫን ላይ...' : 'ጅማሬ ናሙና መረጃ አስገባ'}
          </button>
        </div>
      )}

      {/* 4-COLUMN ARCHITECTURAL EXECUTIVE KPI STRIP */}
      <div className="glass-panel rounded-3xl overflow-hidden grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-white/12">
        <button
          type="button"
          onClick={() => setDirectoryOpen(true)}
          className="text-left glass-hero-banner text-white p-5 sm:p-6 hover:brightness-110 transition-all group"
        >
          <div className="flex items-center justify-between text-xs text-[#8ef0d6] mb-2">
            <span>ጠቅላላ የተመዘገቡ አባላት</span>
            <ArrowUpRight className="w-4 h-4 text-[#e3fbb0] group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" />
          </div>
          <p className="text-3xl font-bold tracking-tight tabular-nums">
            <AnimatedCounter value={members.length} duration={1000} />
          </p>
          <p className="text-xs text-white/80 mt-1.5">ሙሉ መዝገብ እና የእረኝነት ማህደር ክፈት</p>
        </button>

        <div className="p-5 sm:p-6">
          <div className="flex items-center justify-between text-xs text-white/62 mb-2">
            <span>ስማርት ስልክ vs. የሌላቸው</span>
            <Smartphone className="w-4 h-4 text-[#8ef0d6]" />
          </div>
          <div className="flex items-baseline gap-2 tabular-nums">
            <p className="text-3xl font-bold text-[#8ef0d6]">
              <AnimatedCounter value={smartphoneStats.smart} duration={900} />
            </p>
            <span className="text-xs text-white/55">/</span>
            <p className="text-xl font-bold text-brand-rose">
              <AnimatedCounter value={smartphoneStats.offline} duration={900} />
            </p>
          </div>
          <p className="text-xs text-white/62 mt-1.5">
            አፕ ተጠቃሚ / በስልክ እና ቀጠና ክትትል
          </p>
        </div>

        <button
          type="button"
          onClick={() => setCareModalOpen(true)}
          className="text-left p-5 sm:p-6 hover:bg-rose-500/15 transition-colors"
        >
          <div className="flex items-center justify-between text-xs text-[#fda4cf] font-semibold mb-2">
            <span>የእረኝነት ክትትል ማንቂያዎች</span>
            <HeartPulse className="w-4 h-4" />
          </div>
          <p className="text-3xl font-bold text-[#fda4cf] tabular-nums">
            <AnimatedCounter value={careAlertMembers.length} duration={850} />
          </p>
          <p className="text-xs text-white/62 mt-1.5">
            መቅረት (≥3)፣ ሕመም፣ ሀዘን እና ጉብኝት
          </p>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('reports')}
          className="text-left p-5 sm:p-6 hover:bg-white/[0.06] transition-colors"
        >
          <div className="flex items-center justify-between text-xs text-white/62 mb-2">
            <span>ሪፖርቶች እና የወጪ ፈቃዶች</span>
            <ClipboardCheck className="w-4 h-4 text-brand-rose" />
          </div>
          <p className="text-3xl font-bold text-white tabular-nums">
            <AnimatedCounter value={pendingReportsCount + pendingExpenses.length} duration={800} />
          </p>
          <p className="text-xs text-white/62 mt-1.5">
            {pendingReportsCount} ሪፖርት · {pendingExpenses.length} የወጪ ፈቃድ
          </p>
        </button>
      </div>

      {/* CLEAN HORIZONTAL SCROLLABLE WORKSPACE TABS + PRINT SHEET CTA */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 rounded-[24px] bg-white/[0.08] border border-white/12 overflow-x-auto no-scrollbar max-w-full">
          {(
            [
              ['overview', 'ትንታኔ እና ጸሎቶች', prayers.filter((p) => !p.prayed).length],
              ['studio', 'የዕለት ቃል እና ፕሮግራሞች', 0],
              ['reports', 'ሪፖርቶች እና ወጪ', pendingReportsCount + pendingExpenses.length + unseenAttendanceCount],
              ['leaders', `የ10 ዘርፎች መሪዎች (${departments.length})`, 0],
            ] as const
          ).map(([id, label, badgeCount]) => (
            <button
              key={id}
              type="button"
              onClick={() => setActiveTab(id)}
              className={`min-h-[42px] px-4 py-2 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 ${
                activeTab === id
                  ? 'bg-white text-[#0c2b27] shadow-sm'
                  : 'text-white/72 hover:text-white'
              }`}
            >
              <span>{label}</span>
              {badgeCount > 0 && (
                <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-rose-500 text-white text-[10px] font-bold font-mono-num inline-flex items-center justify-center">
                  {badgeCount > 99 ? '99+' : badgeCount}
                </span>
              )}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={onOpenPrintSheet}
          className="min-h-[44px] px-4 py-2 rounded-xl border border-white/15 bg-white/10 hover:bg-white/18 text-xs font-semibold text-white/95 inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0"
        >
          <Printer className="w-3.5 h-3.5 text-[#8ef0d6]" />
          የአባላት ሪፖርት አትም
        </button>
      </div>

      {/* TAB 1: ANALYTICS, SMARTPHONE SPLIT & PRAYER QUEUE */}
      {activeTab === 'overview' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* 10 Ministries Participation Chart */}
            <section className="lg:col-span-7 glass-panel rounded-3xl p-5 sm:p-6">
              <div className="mb-4">
                <h3 className="text-sm font-bold text-white">
                  የ10ሩ ህብረትና ትምህርት ዘርፎች ተሳትፎ
                </h3>
                <p className="text-xs text-white/62">
                  የጸደቁ አባላት እና ፈቃድ በመጠባበቅ ላይ ያሉ ጥያቄዎች
                </p>
              </div>
              <div className="h-60 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={ministryChartData} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.12)" opacity={0.4} />
                    <XAxis dataKey="name" tick={{ fontSize: 10 }} interval={0} angle={-15} textAnchor="end" height={46} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                    <Tooltip
                      contentStyle={{ borderRadius: '12px', border: '1px solid #cbd5e1', fontSize: '12px' }}
                    />
                    <Bar dataKey="የጸደቁ" fill="#7ee8d0" radius={[6, 6, 0, 0]} />
                    <Bar dataKey="በመጠባበቅ" fill="#f472b6" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </section>

            {/* Smartphone vs Non-Smartphone Breakdown */}
            <section className="lg:col-span-5 glass-panel rounded-3xl p-5 sm:p-6 flex flex-col justify-between">
              <div>
                <h3 className="text-sm font-bold text-white">
                  የስማርት ስልክ ስርጭት (App vs. Offline Care)
                </h3>
                <p className="text-xs text-white/62">
                  በሞባይል አፕ የሚገለገሉ እና በስልክ/ቀጠና ክትትል የሚደረግላቸው አባላት
                </p>
              </div>

              {members.length === 0 ? (
                <p className="py-12 text-center text-xs text-white/62">
                  አባላት ሲመዘገቡ የስማርት ስልክ ንጽጽር ግራፍ እዚህ ይታያል።
                </p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 items-center gap-4 py-2">
                  <div className="h-44 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={smartphoneStats.chart}
                          dataKey="value"
                          nameKey="name"
                          cx="50%"
                          cy="50%"
                          innerRadius={38}
                          outerRadius={66}
                          paddingAngle={3}
                        >
                          {smartphoneStats.chart.map((entry) => (
                            <Cell key={entry.name} fill={entry.color} />
                          ))}
                        </Pie>
                        <Tooltip />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                  <div className="space-y-3 text-xs">
                    <div className="p-3 rounded-xl bg-white/[0.07]">
                      <p className="text-white/62">ስማርት ስልክ ያላቸው</p>
                      <p className="text-lg font-bold text-[#8ef0d6] font-mono-num">
                        {smartphoneStats.smart} (
                        {Math.round((smartphoneStats.smart / Math.max(1, members.length)) * 100)}%)
                      </p>
                    </div>
                    <div className="p-3 rounded-xl bg-rose-50/70 dark:bg-rose-950/20">
                      <p className="text-white/62">ስማርት ስልክ የሌላቸው</p>
                      <p className="text-lg font-bold text-[#f472b6] font-mono-num">
                        {smartphoneStats.offline} (
                        {Math.round((smartphoneStats.offline / Math.max(1, members.length)) * 100)}%)
                      </p>
                    </div>
                  </div>
                </div>
              )}
            </section>
          </div>

          {/* Attendance Trends + Prayer Queue */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <section className="lg:col-span-5 glass-panel rounded-[24px] p-5">
              <h3 className="text-sm font-bold text-white mb-1">
                የቅርብ ጊዜ የመገኘት አዝማሚያ (Attendance Trends)
              </h3>
              <p className="text-xs text-white/62 mb-4">
                በህብረት መሪዎች የተመዘገቡ የመጨረሻ 6 ፕሮግራሞች
              </p>
              {attendanceChartData.length === 0 ? (
                <p className="py-16 text-center text-xs text-white/62">
                  ገና የመገኘት ሪፖርት አልተመዘገበም።
                </p>
              ) : (
                <div className="h-52 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={attendanceChartData} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.12)" opacity={0.45} />
                      <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                      <Tooltip />
                      <Bar dataKey="የተገኙ" fill="#16A34A" radius={[5, 5, 0, 0]} />
                      <Bar dataKey="የቀሩ" fill="#f472b6" radius={[5, 5, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </section>

            {/* Prayers Queue */}
            <section className="lg:col-span-7 glass-panel rounded-[24px] p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-white flex items-center gap-2">
                  <Heart className="w-4 h-4 text-[#f472b6] fill-[#f472b6]/30" />
                  የምዕመናን የጸሎት ርዕሶች ({filteredPrayers.length})
                  {activePrayers.filter((p) => !p.prayed).length > 0 && (
                    <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-rose-500 text-white text-[10px] font-bold inline-flex items-center justify-center tabular-nums">
                      {activePrayers.filter((p) => !p.prayed).length}
                    </span>
                  )}
                </h3>
                <div className="flex flex-wrap items-center gap-2">
                  {onCleanupExpiredData && (
                    <button
                      type="button"
                      disabled={cleaningExpired}
                      onClick={async () => {
                        setCleaningExpired(true);
                        try {
                          await onCleanupExpiredData();
                        } finally {
                          setCleaningExpired(false);
                        }
                      }}
                      className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 border border-white/15 text-[11px] font-semibold text-amber-200 inline-flex items-center gap-1 disabled:opacity-60"
                    >
                      <Trash2 className="w-3 h-3" />
                      {cleaningExpired
                        ? 'በማጽዳት ላይ...'
                        : expiredPrayerCount > 0
                        ? `ያለፈባቸውን አጽዳ (${expiredPrayerCount})`
                        : 'ያለፈባቸውን አጽዳ'}
                    </button>
                  )}
                  <div className="flex items-center gap-1 p-1 rounded-lg bg-white/[0.09]">
                    {(
                      [
                        ['all', 'ሁሉም', activePrayers.filter((p) => !p.prayed).length],
                        ['pastor', 'ሚስጥር', activePrayers.filter((p) => p.visibility === 'pastor' && !p.prayed).length],
                        ['public', 'የጋራ', activePrayers.filter((p) => p.visibility === 'public' && !p.prayed).length],
                      ] as const
                    ).map(([k, lbl, unprayedCnt]) => (
                      <button
                        key={k}
                        type="button"
                        onClick={() => setPrayerFilter(k)}
                        className={`px-2.5 py-1 rounded-md text-xs font-semibold inline-flex items-center gap-1 ${
                          prayerFilter === k
                            ? 'bg-white text-[#0c2b27] shadow-sm'
                            : 'text-white/62'
                        }`}
                      >
                        <span>{lbl}</span>
                        {unprayedCnt > 0 && (
                          <span className="min-w-[16px] h-4 px-1 rounded-full bg-rose-500 text-white text-[9px] font-bold inline-flex items-center justify-center tabular-nums">
                            {unprayedCnt}
                          </span>
                        )}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {filteredPrayers.length === 0 ? (
                <p className="py-10 text-center text-xs text-white/62">
                  የጸሎት ርዕስ የለም።
                </p>
              ) : (
                <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
                  {filteredPrayers.map((p) => (
                    <div
                      key={p.id}
                      className="p-3.5 rounded-xl bg-white/[0.07] border border-white/12 flex items-start justify-between gap-3"
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2 text-xs text-white/62">
                          <span className="font-semibold text-white">
                            {p.sender}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className={p.visibility === 'pastor' ? 'text-[#f472b6] font-semibold' : ''}>
                            {p.visibility === 'pastor' ? 'ለመጋቢው ብቻ' : 'የጋራ'}
                          </span>
                          {p.visibility === 'public' && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="inline-flex items-center gap-1 text-rose-300 font-mono-num">
                                <Heart className="w-3 h-3 fill-rose-400 text-rose-400" />
                                {Math.max(0, Number(p.amenCount || 0))}
                              </span>
                            </>
                          )}
                          <span aria-hidden="true">·</span>
                          <span>{formatTimestamp(p.createdAt)}</span>
                        </div>
                        <p className="text-xs text-white/85 leading-relaxed">
                          {p.text}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => onTogglePrayerPrayed(p)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                          p.prayed
                            ? 'bg-emerald-600 text-white'
                            : 'bg-white/14 text-white/90 hover:bg-[#7ee8d0] hover:text-[#0c2b27]'
                        }`}
                      >
                        {p.prayed ? 'ተጸልዮበታል ✓' : 'ጸልያለሁ'}
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        </div>
      )}

      {/* TAB 2: LIVE CONTENT, URGENT ALERT & UPCOMING EVENTS STUDIO */}
      {activeTab === 'studio' && (
        <div className="space-y-6">
          <section className="glass-panel rounded-[24px] p-5 sm:p-6 space-y-5 shadow-sm">
            <div>
              <h2 className="text-base font-bold text-white flex items-center gap-2">
                <PenLine className="w-4 h-4 text-[#8ef0d6]" />
                የዋና መጋቢው ቀጥታ የቃል፣ የንባብ እና የአስቸኳይ ማስታወቂያ ስቱዲዮ
              </h2>
              <p className="text-xs text-white/68 mt-1">
                እዚህ የሚያዘምኑት መረጃ ወዲያውኑ በመነሻ ገጹ እና በሁሉም የምዕመናን ሞባይል ገጽ ላይ በቀጥታ ይታያል።
              </p>
            </div>

            <form onSubmit={handleSavePost} className="space-y-4">
              <div className="p-4 rounded-xl bg-rose-500/16 border border-[#fda4cf]/30 space-y-2">
                <label className="text-xs font-bold text-brand-rose flex items-center gap-1.5">
                  <AlertTriangle className="w-3.5 h-3.5" />
                  አስቸኳይ እና ወቅታዊ ማስታወቂያ (Top Animated Banner / Ticker)
                </label>
                <input
                  type="text"
                  maxLength={500}
                  value={urgentAnnouncement}
                  onChange={(e) => setUrgentAnnouncement(e.target.value)}
                  placeholder="አስቸኳይ ማስታወቂያ ካለ እዚህ ይጻፉ (ባዶ ሲተዉት ባነሩ ይደበቃል)..."
                  className="w-full px-3.5 py-2.5 rounded-xl ecms-input text-base sm:text-xs"
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-white/90 mb-1.5">
                    የዕለቱ መልዕክት ርዕስ
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={160}
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl ecms-input text-base sm:text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-white/90 mb-1.5">
                    የዕለቱ ቁልፍ ጥቅስ
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={240}
                    value={verse}
                    onChange={(e) => setVerse(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl ecms-input text-base sm:text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-white/90 mb-1.5">
                  የዕለቱ የመጋቢው ቃል
                </label>
                <textarea
                  rows={4}
                  required
                  maxLength={3000}
                  value={body}
                  onChange={(e) => setBody(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl ecms-input text-base sm:text-sm"
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-white/90 mb-1.5">
                    የዕለቱ የመጽሐፍ ቅዱስ ንባብ (Daily Bible Reading)
                  </label>
                  <input
                    type="text"
                    maxLength={400}
                    value={bibleReading}
                    onChange={(e) => setBibleReading(e.target.value)}
                    placeholder="ምሳሌ: መዝሙረ ዳዊት 91፡1-16 እና ፊልጵስዩስ 4፡4-9"
                    className="w-full px-3.5 py-2.5 rounded-xl ecms-input text-base sm:text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-white/90 mb-1.5">
                    የዕለቱ የጸሎት ርዕስ (Daily Prayer Topic)
                  </label>
                  <input
                    type="text"
                    maxLength={800}
                    value={prayerFocus}
                    onChange={(e) => setPrayerFocus(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl ecms-input text-base sm:text-xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-white/90 mb-1.5">
                    ሳምንታዊ መርሐ-ግብር
                  </label>
                  <input
                    type="text"
                    maxLength={600}
                    value={weeklyProgram}
                    onChange={(e) => setWeeklyProgram(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl ecms-input text-base sm:text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-white/90 mb-1.5">
                    ልዩ ፕሮግራም
                  </label>
                  <input
                    type="text"
                    maxLength={600}
                    value={specialProgram}
                    onChange={(e) => setSpecialProgram(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl ecms-input text-base sm:text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-white/90 mb-1.5">
                    አጠቃላይ ማስታወቂያ
                  </label>
                  <input
                    type="text"
                    maxLength={800}
                    value={announcement}
                    onChange={(e) => setAnnouncement(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl ecms-input text-base sm:text-xs"
                  />
                </div>
              </div>

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={savingPost}
                  className="min-h-[44px] w-full sm:w-auto px-6 py-2.5 rounded-xl spatial-mint-btn disabled:opacity-60 text-xs font-semibold inline-flex items-center justify-center gap-2 transition-colors"
                >
                  <Send className="w-3.5 h-3.5" />
                  {savingPost ? 'በማሰራጨት ላይ...' : 'በቀጥታ ለሁሉም አሰራጭ'}
                </button>
              </div>
            </form>
          </section>

          {/* UPCOMING EVENTS & RSVP PUBLISHER */}
          <section className="glass-panel rounded-[24px] p-5 sm:p-6 space-y-4 shadow-sm">
            <div>
              <h3 className="text-base font-bold text-white flex items-center gap-2">
                <Calendar className="w-4 h-4 text-brand-rose" />
                የመጪ ፕሮግራሞች እና RSVP መቆጣጠሪያ (Upcoming Events)
              </h3>
              <p className="text-xs text-white/68 mt-1">
                ምዕመናን በመነሻ ገጽ እና በግል ገጻቸው “እገኛለሁ (RSVP)” የሚሉባቸውን ልዩ እና መደበኛ ፕሮግራሞች ያስተዳድሩ።
              </p>
            </div>

            <form onSubmit={handleCreateEventSubmit} className="grid grid-cols-1 md:grid-cols-12 gap-3 p-4 rounded-xl bg-white/[0.06] border border-white/14">
              <div className="md:col-span-4">
                <input
                  type="text"
                  required
                  maxLength={160}
                  value={evtTitle}
                  onChange={(e) => setEvtTitle(e.target.value)}
                  placeholder="የፕሮግራሙ ርዕስ (ምሳሌ: የእሁድ ዋና አምልኮ)"
                  className="w-full px-3.5 py-2.5 rounded-xl ecms-input text-base sm:text-xs"
                />
              </div>
              <div className="md:col-span-2">
                <select
                  value={evtProgramType}
                  onChange={(e) => setEvtProgramType(e.target.value as 'weekly' | 'special')}
                  className="w-full px-3 py-2.5 rounded-xl ecms-input text-base sm:text-xs"
                >
                  <option value="weekly">የሳምንቱ ፕሮግራም</option>
                  <option value="special">ልዩ ጉባኤ</option>
                </select>
              </div>
              <div className="md:col-span-3">
                <select
                  value={evtCategory}
                  onChange={(e) => setEvtCategory(e.target.value as EventCategory)}
                  className="w-full px-3 py-2.5 rounded-xl ecms-input text-base sm:text-xs"
                >
                  <option value="አምልኮ (Worship)">አምልኮ (Worship)</option>
                  <option value="ጸሎት (Prayer)">ጸሎት (Prayer)</option>
                  <option value="ትምህርት (Teaching)">ትምህርት (Teaching)</option>
                  <option value="ኮንፈረንስ (Conference)">ኮንፈረንስ (Conference)</option>
                  <option value="ህብረት (Fellowship)">ህብረት (Fellowship)</option>
                </select>
              </div>
              <div className="md:col-span-3">
                <input
                  type="text"
                  required
                  value={evtDateLabel}
                  onChange={(e) => setEvtDateLabel(e.target.value)}
                  placeholder="ቀን እና ሰዓት (ምሳሌ: እሁድ · 2:30 — 5:30)"
                  className="w-full px-3.5 py-2.5 rounded-xl ecms-input text-base sm:text-xs"
                />
              </div>
              <div className="md:col-span-4">
                <input
                  type="text"
                  value={evtLocation}
                  onChange={(e) => setEvtLocation(e.target.value)}
                  placeholder="ቦታ (ምሳሌ: ዋናው አዳራሽ — ቦሌ)"
                  className="w-full px-3.5 py-2.5 rounded-xl ecms-input text-base sm:text-xs"
                />
              </div>
              <div className="md:col-span-4">
                <input
                  type="text"
                  maxLength={120}
                  value={evtWordMinister}
                  onChange={(e) => setEvtWordMinister(e.target.value)}
                  placeholder="የቃል አገልጋይ (አማራጭ)"
                  className="w-full px-3.5 py-2.5 rounded-xl ecms-input text-base sm:text-xs"
                />
              </div>
              <div className="md:col-span-4">
                <input
                  type="text"
                  maxLength={120}
                  value={evtProgramLeader}
                  onChange={(e) => setEvtProgramLeader(e.target.value)}
                  placeholder="የፕሮግራም መሪ (አማራጭ)"
                  className="w-full px-3.5 py-2.5 rounded-xl ecms-input text-base sm:text-xs"
                />
              </div>
              <div className="md:col-span-4">
                <input
                  type="text"
                  maxLength={120}
                  value={evtPrayerLeader}
                  onChange={(e) => setEvtPrayerLeader(e.target.value)}
                  placeholder="የጸሎት አገልጋይ (አማራጭ)"
                  className="w-full px-3.5 py-2.5 rounded-xl ecms-input text-base sm:text-xs"
                />
              </div>
              <div className="md:col-span-4">
                <input
                  type="text"
                  maxLength={120}
                  value={evtWorshipTeam}
                  onChange={(e) => setEvtWorshipTeam(e.target.value)}
                  placeholder="የዝማሬ አገልጋይ / ኳየር (አማራጭ)"
                  className="w-full px-3.5 py-2.5 rounded-xl ecms-input text-base sm:text-xs"
                />
              </div>
              <div className="md:col-span-4">
                <input
                  type="text"
                  maxLength={160}
                  value={evtSpecialService}
                  onChange={(e) => setEvtSpecialService(e.target.value)}
                  placeholder="ልዩ አገልግሎት (ምሳሌ: የጌታ እራት፣ ምርቃት...)"
                  className="w-full px-3.5 py-2.5 rounded-xl ecms-input text-base sm:text-xs"
                />
              </div>
              <div className="md:col-span-12">
                <textarea
                  rows={2}
                  maxLength={600}
                  value={evtDescription}
                  onChange={(e) => setEvtDescription(e.target.value)}
                  placeholder="ዝርዝር መልዕክት / ማሳሰቢያ ለምዕመናን (አማራጭ — ምሳሌ: ምሳ ይዘጋጃል፣ በሰዓቱ ይገኙ...)"
                  className="w-full px-3.5 py-2 rounded-xl ecms-input text-base sm:text-xs"
                />
              </div>
              <div className="md:col-span-9 flex items-center gap-2 text-xs text-white/85">
                <input
                  id="evt-allow-rsvp"
                  type="checkbox"
                  checked={evtAllowRsvp}
                  onChange={(e) => setEvtAllowRsvp(e.target.checked)}
                  className="w-4 h-4 accent-[#3cc4b4] rounded"
                />
                <label htmlFor="evt-allow-rsvp" className="cursor-pointer">
                  ምዕመናን “እገኛለሁ / አልገኝም” ብለው ምላሽ መስጠት ይችሉ (RSVP)
                </label>
              </div>
              <div className="md:col-span-3">
                <button
                  type="submit"
                  disabled={savingEvent}
                  className="w-full min-h-[44px] px-4 py-2.5 rounded-xl spatial-mint-btn disabled:opacity-60 text-xs font-semibold inline-flex items-center justify-center gap-1.5"
                >
                  <PlusCircle className="w-4 h-4" />
                  {savingEvent ? 'በመጨመር ላይ...' : 'ፕሮግራም አውጣ'}
                </button>
              </div>
            </form>

            {events.length === 0 ? (
              <p className="text-center text-xs text-white/60 py-6">
                እስካሁን የታተመ ፕሮግራም የለም። ከላይ ያለውን ቅጽ በመሙላት አዲስ ፕሮግራም እና የ“እገኛለሁ / አልገኝም” ጥያቄ ያውጡ።
              </p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {events.map((ev) => (
                  <div
                    key={ev.id}
                    className="p-4 rounded-xl bg-white/[0.07] border border-white/14 flex flex-col justify-between gap-3"
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2 text-[11px]">
                        <span className="font-bold text-[#8ef0d6]">{ev.category}</span>
                        {ev.allowRsvp !== false ? (
                          <span className="font-mono-num font-semibold text-white/85">
                            <span className="text-[#8ef0d6]">{ev.rsvpCount} እገኛለሁ</span>
                            <span className="mx-1 text-white/40">·</span>
                            <span className="text-[#fda4cf]">{ev.declinedCount || 0} አልገኝም</span>
                          </span>
                        ) : (
                          <span className="text-white/50">ማስታወቂያ ብቻ</span>
                        )}
                      </div>
                      <p className="text-xs font-bold text-white leading-snug">
                        {ev.programType === 'weekly' ? '📅 ' : ''}
                        {ev.title}
                      </p>
                      {(ev.wordMinister ||
                        ev.programLeader ||
                        ev.prayerLeader ||
                        ev.worshipTeam ||
                        ev.specialService) && (
                        <div className="text-[11px] text-white/78 space-y-0.5 bg-white/[0.05] rounded-lg p-2">
                          {ev.wordMinister && <p>ቃል፡ {ev.wordMinister}</p>}
                          {ev.programLeader && <p>መሪ፡ {ev.programLeader}</p>}
                          {ev.prayerLeader && <p>ጸሎት፡ {ev.prayerLeader}</p>}
                          {ev.worshipTeam && <p>ዝማሬ፡ {ev.worshipTeam}</p>}
                          {ev.specialService && <p>ልዩ፡ {ev.specialService}</p>}
                        </div>
                      )}
                      {ev.description && (
                        <p className="text-[11px] text-white/75 leading-relaxed line-clamp-3">
                          {ev.description}
                        </p>
                      )}
                      <p className="text-[11px] text-white/65">
                        {ev.dateLabel} · {ev.location}
                      </p>
                    </div>
                    <div className="flex justify-end">
                      <button
                        type="button"
                        onClick={() => onDeleteEvent(ev.id)}
                        className="min-h-[36px] px-2.5 py-1 rounded-lg text-[#fda4cf] hover:bg-rose-500/20 text-xs font-semibold inline-flex items-center gap-1"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        አጥፋ
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* PASTOR-MANAGED DAILY WORSHIP SONGS MANAGER */}
          {onCreateWorshipSong && (
            <section className="glass-panel rounded-[24px] p-5 sm:p-6 space-y-4 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-base font-bold text-white flex items-center gap-2">
                    <Music2 className="w-4 h-4 text-[#8ef0d6]" />
                    የዕለቱ የአምልኮ መዝሙሮች (Worship Songs)
                  </h3>
                  <p className="text-xs text-white/68 mt-1">
                    እዚህ የሚጨምሯቸው መዝሙሮች ወዲያውኑ በመነሻ ገጽ እና በሁሉም የምዕመናን ዳሽቦርድ ላይ ይታያሉ። ቀጥታ MP3 ሊንክ ሲያስገቡ በመተግበሪያው ውስጥ ይጫወታል፤ የYouTube ሊንክ ሲያስገቡ በአንድ ጠቅታ ይከፈታል።
                  </p>
                </div>
                <span className="font-mono-num text-xs font-semibold text-[#8ef0d6]">
                  {worshipSongs.length} መዝሙር
                </span>
              </div>

              <form
                onSubmit={handleCreateSongSubmit}
                className="grid grid-cols-1 md:grid-cols-12 gap-3 p-4 rounded-xl bg-white/[0.06] border border-white/14"
              >
                <div className="md:col-span-4">
                  <input
                    type="text"
                    required
                    maxLength={VALIDATION_LIMITS.songTitleMax}
                    value={songTitle}
                    onChange={(e) => setSongTitle(e.target.value)}
                    placeholder="የመዝሙሩ ርዕስ (ምሳሌ: የማለዳ ምስጋና)"
                    className="w-full px-3.5 py-2.5 rounded-xl ecms-input text-base sm:text-xs"
                  />
                </div>
                <div className="md:col-span-3">
                  <input
                    type="text"
                    required
                    maxLength={VALIDATION_LIMITS.songArtistMax}
                    value={songArtist}
                    onChange={(e) => setSongArtist(e.target.value)}
                    placeholder="ዘማሪ / ኳየር"
                    className="w-full px-3.5 py-2.5 rounded-xl ecms-input text-base sm:text-xs"
                  />
                </div>
                <div className="md:col-span-5">
                  <input
                    type="url"
                    required
                    maxLength={VALIDATION_LIMITS.songUrlMax}
                    value={songUrl}
                    onChange={(e) => setSongUrl(e.target.value)}
                    placeholder="https://... (MP3 ወይም YouTube ሊንክ)"
                    className="w-full px-3.5 py-2.5 rounded-xl ecms-input text-base sm:text-xs font-mono-num"
                  />
                </div>
                <div className="md:col-span-9">
                  <input
                    type="text"
                    maxLength={VALIDATION_LIMITS.songNoteMax}
                    value={songNote}
                    onChange={(e) => setSongNote(e.target.value)}
                    placeholder="አጭር ማስታወሻ ወይም መልዕክት (አማራጭ)"
                    className="w-full px-3.5 py-2.5 rounded-xl ecms-input text-base sm:text-xs"
                  />
                </div>
                <div className="md:col-span-3">
                  <button
                    type="submit"
                    disabled={savingSong}
                    className="w-full min-h-[44px] px-4 py-2.5 rounded-xl spatial-mint-btn disabled:opacity-60 text-xs font-semibold inline-flex items-center justify-center gap-1.5"
                  >
                    <PlusCircle className="w-4 h-4" />
                    {savingSong ? 'በመጨመር ላይ...' : 'መዝሙር ጨምር'}
                  </button>
                </div>
              </form>

              {worshipSongs.length === 0 ? (
                <p className="py-8 text-center text-xs text-white/62">
                  ገና የተጨመረ የአምልኮ መዝሙር የለም — የመጀመሪያውን መዝሙር ከላይ ያክሉ።
                </p>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {worshipSongs.map((song) => {
                    const isYt = /(?:youtube\.com|youtu\.be)/i.test(song.audioUrl);
                    return (
                      <div
                        key={song.id}
                        className="p-4 rounded-xl bg-white/[0.07] border border-white/14 flex items-start justify-between gap-3"
                      >
                        <div className="min-w-0 space-y-1">
                          <div className="flex items-center gap-2 text-[11px]">
                            <span className="font-bold text-[#8ef0d6]">
                              {isYt ? 'YouTube' : 'Audio / MP3'}
                            </span>
                            <span className="text-white/50">·</span>
                            <span className="text-white/70 truncate">{song.artist}</span>
                          </div>
                          <p className="text-sm font-bold text-white truncate">{song.title}</p>
                          {song.note && (
                            <p className="text-[11px] text-white/68 line-clamp-2">{song.note}</p>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <a
                            href={song.audioUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            aria-label="መዝሙሩን ክፈት"
                            className="min-h-[36px] min-w-[36px] px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-white text-xs font-semibold inline-flex items-center justify-center gap-1"
                          >
                            <ExternalLink className="w-3.5 h-3.5 text-[#8ef0d6]" />
                          </a>
                          {onDeleteWorshipSong && (
                            <button
                              type="button"
                              onClick={() => onDeleteWorshipSong(song.id)}
                              aria-label="መዝሙሩን አጥፋ"
                              className="min-h-[36px] min-w-[36px] px-2.5 py-1 rounded-lg text-[#fda4cf] hover:bg-rose-500/20 text-xs font-semibold inline-flex items-center justify-center"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          )}
        </div>
      )}

      {/* TAB 3: SUBMITTED MINISTRY LEADER REPORTS, SENT ATTENDANCE & FINANCE EXPENSE APPROVALS */}
      {activeTab === 'reports' && (
        <div className="space-y-6">
          {/* Dedicated Fellowship Daily Attendance Reports sent specifically to the Pastor */}
          <section className="glass-panel rounded-[24px] p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <ClipboardCheck className="w-4 h-4 text-[#8ef0d6]" />
                ከህብረት መሪዎች የተላኩ የዕለት አቴንዳንስ መረጃዎች
                {unseenAttendanceCount > 0 && (
                  <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-rose-500 text-white text-[10px] font-bold font-mono-num inline-flex items-center justify-center">
                    {unseenAttendanceCount}
                  </span>
                )}
              </h3>
              <span className="text-xs font-mono-num text-white/60">
                {sentAttendanceReports.length} የተላኩ መዝገቦች
              </span>
            </div>

            {sentAttendanceReports.length === 0 ? (
              <p className="py-6 text-center text-xs text-white/62">
                እስካሁን ከህብረት መሪዎች በተለየ የተላከ የዕለት አቴንዳንስ መረጃ የለም።
              </p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {sentAttendanceReports.map((att) => {
                  const deptName = departments.find((d) => d.id === att.deptId)?.name || att.deptId;
                  return (
                    <div
                      key={att.id}
                      className={`p-4 rounded-xl border space-y-2.5 ${
                        att.pastorSeen
                          ? 'bg-white/[0.05] border-white/12'
                          : 'bg-[#3cc4b4]/[0.10] border-[#7ee8d0]/35'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="font-bold text-[#8ef0d6]">{deptName}</span>
                        <span className="font-mono-num text-[11px] text-white/65">{att.eventDate}</span>
                      </div>
                      <p className="text-sm font-bold text-white">{att.eventName}</p>
                      <div className="flex flex-wrap items-center gap-3 text-xs font-mono-num">
                        <span className="px-2.5 py-1 rounded-lg bg-emerald-500/20 text-emerald-200 font-bold">
                          ✓ የተገኙ፡ {att.presentCount}
                        </span>
                        <span className="px-2.5 py-1 rounded-lg bg-rose-500/20 text-rose-200 font-bold">
                          ✗ የቀሩ፡ {att.absentCount}
                        </span>
                      </div>
                      {att.leaderNote && (
                        <p className="text-xs text-white/85 bg-white/[0.05] rounded-lg px-3 py-2 italic">
                          “{att.leaderNote}”
                        </p>
                      )}
                      {att.absentNames && (
                        <p className="text-[11px] text-rose-200/90 leading-relaxed">
                          <strong className="text-rose-200">ያልተገኙ (✗)፦</strong> {att.absentNames}
                        </p>
                      )}
                      {att.presentNames && (
                        <p className="text-[11px] text-emerald-200/80 leading-relaxed line-clamp-2">
                          <strong className="text-emerald-200">የተገኙ (✓)፦</strong> {att.presentNames}
                        </p>
                      )}
                      <div className="pt-2 border-t border-white/10 flex items-center justify-between gap-2">
                        {att.pastorSeen ? (
                          <span className="text-[11px] font-semibold text-emerald-300 inline-flex items-center gap-1">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            ታይቷል ✓
                          </span>
                        ) : (
                          onMarkAttendanceSeen && (
                            <button
                              type="button"
                              onClick={() => onMarkAttendanceSeen(att)}
                              className="min-h-[34px] px-3 py-1 rounded-lg spatial-mint-btn text-[11px] font-semibold cursor-pointer"
                            >
                              ታይቷል (አረጋግጥ)
                            </button>
                          )
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Submitted Ministry Reports (7 cols) */}
          <section className="lg:col-span-7 glass-panel rounded-[24px] p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <FileText className="w-4 h-4 text-[#8ef0d6]" />
                ከህብረት እና ትምህርት መሪዎች የቀረቡ ሪፖርቶች
              </h3>
              <span className="text-xs font-mono-num text-white/60">
                {ministryReports.length} ሪፖርቶች
              </span>
            </div>

            {ministryReports.length === 0 ? (
              <p className="py-10 text-center text-xs text-white/62">
                እስካሁን ከዘርፍ መሪዎች የቀረበ ሪፖርት የለም።
              </p>
            ) : (
              <div className="space-y-4">
                {ministryReports.map((rep) => (
                  <div
                    key={rep.id}
                    className="p-4 rounded-xl bg-white/[0.07] border border-white/14 space-y-2.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-bold text-[#8ef0d6]">
                        {rep.deptName} · {rep.leaderName}
                      </span>
                      <span className="text-white/62">
                        አማካይ ተሳታፊ: {rep.attendanceAvg} · {formatTimestamp(rep.createdAt)}
                      </span>
                    </div>
                    <p className="text-sm font-bold text-white">{rep.title}</p>
                    <p className="text-xs text-white/80 leading-relaxed whitespace-pre-line">
                      {rep.summary}
                    </p>
                    {rep.needs && (
                      <p className="text-xs text-[#f472b6] font-medium">
                        የጸሎት / የድጋፍ ፍላጎት፡ {rep.needs}
                      </p>
                    )}

                    {rep.acknowledged ? (
                      <div className="pt-2 border-t border-white/14 text-xs text-[#8ef0d6] flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1 font-semibold">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          በዋና መጋቢው ተቀባይነት አግኝቷል
                        </span>
                        {rep.pastorNote && <span className="text-white/72">“{rep.pastorNote}”</span>}
                      </div>
                    ) : (
                      <div className="pt-2 border-t border-white/14 flex flex-col sm:flex-row gap-2">
                        <input
                          type="text"
                          value={reportNotes[rep.id] || ''}
                          onChange={(e) =>
                            setReportNotes((prev) => ({ ...prev, [rep.id]: e.target.value }))
                          }
                          placeholder="የዋና መጋቢ አስተያየት ወይም ምስጋና (አማራጭ)..."
                          className="flex-1 px-3 py-2 rounded-lg ecms-input text-base sm:text-xs"
                        />
                        <button
                          type="button"
                          onClick={() => onAcknowledgeReport(rep, reportNotes[rep.id] || 'ተቀብያለሁ — እግዚአብሔር ይባርካችሁ!')}
                          className="min-h-[40px] px-3.5 py-1.5 rounded-lg spatial-mint-btn text-xs font-semibold whitespace-nowrap"
                        >
                          ተቀብያለሁ (Acknowledge)
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Pending Finance Expense Approvals (5 cols) */}
          <section className="lg:col-span-5 glass-panel rounded-[24px] p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <Wallet className="w-4 h-4 text-[#f472b6]" />
                የፋይናንስ ወጪ እና የርህራሄ እርዳታ ፈቃድ
              </h3>
              <span className="text-xs font-mono-num text-[#f472b6] font-semibold">
                {pendingExpenses.length} በመጠባበቅ ላይ
              </span>
            </div>

            {pendingExpenses.length === 0 ? (
              <p className="py-10 text-center text-xs text-white/62">
                የዋና መጋቢ ፈቃድ የሚጠብቅ ወጪ ወይም የርህራሄ እርዳታ ጥያቄ የለም።
              </p>
            ) : (
              <div className="space-y-3">
                {pendingExpenses.map((exp) => (
                  <div
                    key={exp.id}
                    className="p-4 rounded-xl bg-white/[0.07] border border-white/14 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-white">
                        {exp.title}
                      </span>
                      <span className="text-xs font-mono-num font-bold text-[#f472b6]">
                        {Number(exp.amount).toLocaleString()} ብር
                      </span>
                    </div>
                    <p className="text-xs text-white/62">
                      {exp.category} · ተቀባይ፡ {exp.beneficiary}
                    </p>
                    {exp.note && <p className="text-xs text-white/72">{exp.note}</p>}
                    <div className="flex items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => onDecideExpense(exp, 'approved')}
                        className="flex-1 py-1.5 rounded-lg spatial-mint-btn text-xs font-semibold"
                      >
                        ፍቀድ (Approve)
                      </button>
                      <button
                        type="button"
                        onClick={() => onDecideExpense(exp, 'rejected')}
                        className="flex-1 py-1.5 rounded-lg spatial-btn-rose text-xs font-semibold"
                      >
                        ውድቅ አድርግ
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
        </div>
      )}

      {/* TAB 4: ALL 10 MINISTRY LEADERS & ACCESS PIN CONTROLS */}
      {activeTab === 'leaders' && (
        <section className="glass-panel rounded-[24px] p-6 space-y-4">
          <div>
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <KeyRound className="w-4 h-4 text-[#8ef0d6]" />
              የ10ሩ ህብረት እና ትምህርት ዘርፍ መሪዎች መቆጣጠሪያ (Firebase Auth)
            </h3>
            <p className="text-xs text-white/62 mt-1">
              ለእያንዳንዱ ዘርፍ መሪውን እና የተረጋገጠ የFirebase Auth ኢሜይሉን እዚህ ይመድቡ። የዘርፍ መሪዎች በኢሜይላቸው ብቻ ይገባሉ (የPIN ኮድ ተወግዷል)።
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {departments.map((d) => {
              const draft = leaderDrafts[d.id] || { leader: d.leader, email: '' };
              return (
                <div
                  key={d.id}
                  className="p-4 rounded-xl bg-white/[0.07] border border-white/14 space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-bold text-white">{d.name}</p>
                    <span className="text-[11px] text-white/62">
                      {d.category === 'education' ? 'የትምህርት ዘርፍ' : 'የህብረት ዘርፍ'}
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={draft.leader}
                      onChange={(e) =>
                        setLeaderDrafts((prev) => ({
                          ...prev,
                          [d.id]: { ...draft, leader: e.target.value },
                        }))
                      }
                      placeholder="የመሪ ስም"
                      className="px-2.5 py-2 rounded-lg ecms-input text-base sm:text-xs"
                    />
                    <input
                      type="email"
                      value={draft.email}
                      onChange={(e) =>
                        setLeaderDrafts((prev) => ({
                          ...prev,
                          [d.id]: { ...draft, email: e.target.value },
                        }))
                      }
                      placeholder="leader@gmail.com (Firebase Auth)"
                      className="px-2.5 py-2 rounded-lg ecms-input text-base sm:text-xs font-mono-num"
                    />
                  </div>
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateDepartmentControl(d.id, draft.leader, draft.email)
                      }
                      className="min-h-[40px] px-4 py-1.5 rounded-lg spatial-mint-btn text-xs font-semibold"
                    >
                      አዘምን
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* INDIVIDUAL MEMBER CARE & DIRECTORY MODAL */}
      {directoryOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-md flex items-center justify-center p-4">
          <div className="glass-panel rounded-[24px] max-w-5xl w-full max-h-[88vh] flex flex-col overflow-hidden shadow-2xl">
            <div className="p-5 border-b border-white/12 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-white flex items-center gap-2">
                  <Users className="w-4 h-4 text-[#8ef0d6]" />
                  የአባላት ሙሉ መዝገብ እና የእረኝነት ክትትል ({filteredDirectory.length})
                </h3>
                <p className="text-xs text-white/62">
                  በስም፣ ስልክ፣ ቀጠና፣ ቤተሰብ ወይም የስማርት ስልክ ሁኔታ ይፈልጉ
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleExportMembersCsv}
                  className="px-3 py-1.5 rounded-lg border border-white/20 text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5" />
                  Excel/CSV
                </button>
                <button
                  type="button"
                  onClick={handleExportMembersWord}
                  className="px-3 py-1.5 rounded-lg bg-[#3cc4b4]/20 hover:bg-[#3cc4b4]/30 border border-[#7ee8d0]/40 text-[#e3fbb0] text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <FileText className="w-3.5 h-3.5" />
                  Word (.doc)
                </button>
                <button
                  type="button"
                  onClick={() => setDirectoryOpen(false)}
                  className="p-1.5 rounded-lg text-white/60 hover:text-white"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="p-4 border-b border-white/12 flex flex-wrap items-center gap-2.5 bg-white/[0.04]">
              <div className="relative flex-1 min-w-[200px]">
                <Search className="w-3.5 h-3.5 text-white/55 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={dirSearch}
                  onChange={(e) => setDirSearch(e.target.value)}
                  placeholder="በስም፣ ስልክ፣ ቀጠና ወይም ቤተሰብ ፈልግ..."
                  className="w-full pl-8 pr-3 py-2 rounded-lg ecms-input text-base sm:text-xs"
                />
              </div>

              <select
                value={dirDept}
                onChange={(e) => setDirDept(e.target.value as DeptId | 'all')}
                className="px-3 py-2 rounded-lg ecms-input text-base sm:text-xs"
              >
                <option value="all">ሁሉም ዘርፎች</option>
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>

              <div className="flex items-center gap-1 p-1 rounded-lg bg-white/10 border border-white/14">
                {(
                  [
                    ['all', 'ሁሉም'],
                    ['smartphone', 'ስማርት ስልክ'],
                    ['offline', 'ስልክ የሌለው'],
                  ] as const
                ).map(([k, lbl]) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setDirPhoneFilter(k)}
                    className={`px-2.5 py-1 rounded-md text-xs font-semibold ${
                      dirPhoneFilter === k
                        ? 'bg-white text-[#0c2b27] shadow-sm'
                        : 'text-white/68'
                    }`}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex-1 overflow-y-auto divide-y divide-white/12">
              {filteredDirectory.map((m) => (
                <div
                  key={m.id}
                  className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-white/[0.07]"
                >
                  <div className="min-w-0 space-y-1">
                    {m.householdName && (
                      <div className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#3cc4b4]/15 border border-[#7ee8d0]/30 text-[10px] font-semibold text-[#8ef0d6]">
                        <Home className="w-3 h-3 shrink-0" />
                        <span className="truncate">ቤተሰብ፡ {m.householdName}</span>
                      </div>
                    )}
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setInfoTarget(m)}
                        className="text-sm font-bold text-white hover:text-[#8ef0d6] transition-colors cursor-pointer text-left"
                      >
                        {m.fullName}
                      </button>
                      <span className="text-xs font-mono-num text-white/60">{m.badgeCode}</span>
                      <span className="text-xs text-white/55">·</span>
                      <span
                        className={`text-xs font-semibold ${
                          m.hasSmartphone === false ? 'text-[#f472b6]' : 'text-[#8ef0d6]'
                        }`}
                      >
                        {m.hasSmartphone === false ? 'ስማርት ስልክ የለውም' : 'ስማርት ስልክ (App)'}
                      </span>
                      {m.careStatus && m.careStatus !== 'none' && (
                        <>
                          <span className="text-xs text-white/55">·</span>
                          <span className="text-xs font-semibold text-[#fda4cf]">
                            {CARE_STATUS_LABELS[m.careStatus]}
                          </span>
                        </>
                      )}
                    </div>
                    <p className="text-xs text-white/62">
                      {m.phone} · {m.zone || m.address}
                      {(() => {
                        let presentSum = 0;
                        let absentSum = 0;
                        ALL_DEPT_IDS.forEach((did) => {
                          const r = (deptRoster[did] || []).find((e) => e.memberId === m.id);
                          presentSum += Number(r?.presentCount ?? 0);
                          absentSum += Number(r?.absences ?? m.absences?.[did] ?? 0);
                        });
                        if (presentSum === 0 && absentSum === 0) return null;
                        return (
                          <span className="ml-1.5 font-mono-num">
                            · <span className="text-emerald-300">✓ {presentSum}</span>{' '}
                            <span className="text-rose-300">✗ {absentSum}</span>
                          </span>
                        );
                      })()}
                    </p>
                    {m.pastoralNotes && (
                      <p className="text-xs text-white/72 italic">
                        ማስታወሻ፡ {m.pastoralNotes}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => setInfoTarget(m)}
                      className="px-2.5 py-1.5 rounded-lg border border-[#7ee8d0]/35 bg-[#3cc4b4]/15 hover:bg-[#3cc4b4]/25 text-[#8ef0d6] text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Info className="w-3.5 h-3.5" />
                      መረጃ
                    </button>
                    <a
                      href={`tel:${m.phone}`}
                      className="px-2.5 py-1.5 rounded-lg spatial-mint-btn text-xs font-semibold inline-flex items-center gap-1"
                    >
                      <PhoneCall className="w-3.5 h-3.5" />
                      ደውል
                    </a>
                    <button
                      type="button"
                      onClick={() => {
                        setCareTarget(m);
                        setCareStatusDraft(m.careStatus || 'none');
                        setCareNotesDraft(m.pastoralNotes || '');
                      }}
                      className="px-2.5 py-1.5 rounded-lg border border-white/20 hover:bg-white/12 text-xs font-semibold"
                    >
                      የእረኝነት ማስታወሻ
                    </button>
                    <button
                      type="button"
                      onClick={() => setDmTarget(m)}
                      className="px-2.5 py-1.5 rounded-lg spatial-mint-btn text-xs font-semibold"
                    >
                      መልዕክት
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenBadge(m)}
                      className="p-1.5 rounded-lg border border-white/20 hover:bg-white/12"
                      aria-label="ባጅ ክፈት"
                    >
                      <QrCode className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* PASTORAL CARE ALERTS MODAL (Absences >= 3, Illness, Bereavement, Births, Weddings) */}
      {careModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-md flex items-center justify-center p-4">
          <div className="glass-panel rounded-[24px] max-w-2xl w-full max-h-[82vh] flex flex-col overflow-hidden shadow-2xl">
            <div className="p-5 border-b border-white/12 flex items-center justify-between gap-2">
              <h3 className="text-base font-bold text-[#fda4cf] flex items-center gap-2">
                <UserX className="w-4 h-4" />
                የእረኝነት ክትትል የሚያስፈልጋቸው አባላት ({careAlertMembers.length})
              </h3>
              <button
                type="button"
                onClick={() => setCareModalOpen(false)}
                className="p-1.5 rounded-lg text-white/60 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-5 space-y-3">
              {careAlertMembers.length === 0 ? (
                <p className="py-10 text-center text-xs text-white/60">
                  በአሁኑ ጊዜ ልዩ የእረኝነት ማንቂያ ያለበት አባል የለም።
                </p>
              ) : (
                careAlertMembers.map(({ member, reasons }) => (
                  <div
                    key={member.id}
                    className="p-4 rounded-xl bg-rose-500/12 border border-[#fda4cf]/28 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="space-y-1">
                      <p className="text-sm font-bold text-white">
                        {member.fullName}{' '}
                        <span className="text-xs font-mono-num text-white/60">{member.phone}</span>
                      </p>
                      <p className="text-xs text-rose-700 dark:text-rose-300 font-medium">
                        {reasons.join(' · ')}
                      </p>
                      {member.pastoralNotes && (
                        <p className="text-xs text-white/72">
                          ማስታወሻ፡ {member.pastoralNotes}
                        </p>
                      )}
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <a
                        href={`tel:${member.phone}`}
                        className="px-3 py-1.5 rounded-lg spatial-mint-btn text-xs font-semibold inline-flex items-center gap-1"
                      >
                        <PhoneCall className="w-3.5 h-3.5" />
                        ደውል
                      </a>
                      <button
                        type="button"
                        onClick={() => setDmTarget(member)}
                        className="px-3 py-1.5 rounded-lg bg-white text-[#0c2b27] shadow-sm text-xs font-semibold"
                      >
                        መልዕክት
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* PASTORAL CARE STATUS & NOTES MODAL */}
      {careTarget && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-md flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveCare}
            className="glass-panel rounded-[24px] max-w-md w-full p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-white">
                የእረኝነት ሁኔታ እና ማስታወሻ — {careTarget.fullName}
              </h3>
              <button
                type="button"
                onClick={() => setCareTarget(null)}
                className="p-1 text-white/60 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div>
              <label className="block text-xs font-semibold text-white/80 mb-1.5">
                የክትትል ሁኔታ (Care Alert)
              </label>
              <select
                value={careStatusDraft}
                onChange={(e) => setCareStatusDraft(e.target.value as CareStatus)}
                className="w-full px-3 py-2.5 rounded-xl ecms-input text-base sm:text-xs"
              >
                {(Object.keys(CARE_STATUS_LABELS) as CareStatus[]).map((k) => (
                  <option key={k} value={k}>
                    {CARE_STATUS_LABELS[k]}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-white/80 mb-1.5">
                የመጋቢ የእረኝነት ማስታወሻ (Pastoral Follow-Up Notes)
              </label>
              <textarea
                rows={4}
                maxLength={1000}
                value={careNotesDraft}
                onChange={(e) => setCareNotesDraft(e.target.value)}
                placeholder="የጉብኝት ቀን፣ የስልክ ጥሪ ውጤት ወይም የጸሎት ፍላጎት..."
                className="w-full px-3 py-2.5 rounded-xl ecms-input text-base sm:text-xs"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setCareTarget(null)}
                className="min-h-[42px] px-4 py-2 rounded-xl border border-white/20 text-xs font-semibold text-white/90"
              >
                ሰርዝ
              </button>
              <button
                type="submit"
                disabled={savingCare}
                className="min-h-[42px] px-4 py-2 rounded-xl spatial-mint-btn text-xs font-semibold"
              >
                {savingCare ? 'በማስቀመጥ ላይ...' : 'ማስታወሻ አስቀምጥ'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* DIRECT PASTORAL MESSAGE MODAL */}
      {dmTarget && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-md flex items-center justify-center p-4">
          <form
            onSubmit={handleSendDm}
            className="glass-panel rounded-[24px] max-w-md w-full p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-white">
                ቀጥታ የእረኝነት መልዕክት ለ {dmTarget.fullName}
              </h3>
              <button
                type="button"
                onClick={() => setDmTarget(null)}
                className="p-1 text-white/60 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <textarea
              rows={4}
              required
              maxLength={1500}
              value={dmText}
              onChange={(e) => setDmText(e.target.value)}
              placeholder="የማበረታቻ እና የእረኝነት መልዕክትዎን እዚህ ይጻፉ..."
              className="w-full px-3.5 py-2.5 rounded-xl ecms-input text-base sm:text-xs"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDmTarget(null)}
                className="px-4 py-2 rounded-xl border border-white/20 text-xs font-semibold"
              >
                ሰርዝ
              </button>
              <button
                type="submit"
                disabled={sendingDm}
                className="px-4 py-2 rounded-xl bg-[#f472b6] hover:bg-[#b53a5e] text-white text-xs font-semibold"
              >
                {sendingDm ? 'በመላክ ላይ...' : 'መልዕክት ላክ'}
              </button>
            </div>
          </form>
        </div>
      )}
      {infoTarget && (
        <MemberInfoModal
          member={infoTarget}
          allMembers={members}
          departments={departments}
          deptRoster={deptRoster}
          onClose={() => setInfoTarget(null)}
          onSelectMember={(next) => setInfoTarget(next)}
          onOpenBadge={onOpenBadge}
        />
      )}
    </div>
  );
};
