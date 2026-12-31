import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  BookOpen,
  CalendarCheck,
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  ExternalLink,
  Eye,
  EyeOff,
  Film,
  GraduationCap,
  Heart,
  HelpCircle,
  Home,
  KeyRound,
  Lock,
  LogIn,
  Mail,
  MapPin,
  Megaphone,
  Moon,
  Plus,
  Send,
  ShieldCheck,
  Sparkles,
  Sun,
  Sunrise,
  User,
  Users,
  X,
} from 'lucide-react';
import { sendResetEmailIfRealEmail } from '../utils/firebaseMemberAuth';
import worshipFellowshipImg from '../assets/images/bole_worship_fellowship_1797402533465.jpg';
import {
  AmbianceTheme,
  CHURCH_OFFICIAL_NAME,
  CHURCH_SOCIAL_CHANNELS,
  ChurchEvent,
  ChurchStats,
  Department,
  DeptId,
  PastorPost,
  WorshipSong,
} from '../types';
import { FgbcLogo } from './FgbcLogo';
import { AnimatedCounter } from './AnimatedCounter';
import { PWAInstallButton } from './PWAControls';
import { SpatialWindowFrame } from './spatial/SpatialWindowFrame';
import {
  BrightnessSliderPill,
  MorningScenePill,
  PrayerGoalDial,
  ReadingPlanToggleCard,
  SanctuaryCameraTile,
  SanctuaryLightsCard,
  SpatialPillTabs,
  WorshipMusicPlayer,
} from './spatial/SpatialWidgets';

type HomeSpatialTab = 'sanctuary' | 'word' | 'events' | 'ministries' | 'signin';

interface HomePageProps {
  stats: ChurchStats;
  pastorPost: PastorPost;
  departments: Department[];
  events: ChurchEvent[];
  worshipSongs?: WorshipSong[];
  darkMode: boolean;
  ambiance: AmbianceTheme;
  worshipVideoUrl: string;
  signingInGoogle: boolean;
  signingInMember: boolean;
  brightness: number;
  lightsOn: boolean;
  musicPlaying: boolean;
  parallaxRef?: React.MutableRefObject<{ x: number; y: number }>;
  onChangeBrightness: (val: number) => void;
  onToggleLights: () => void;
  onToggleMusic: (playing: boolean) => void;
  onToggleDark: () => void;
  onChangeAmbiance: (theme: AmbianceTheme) => void;
  onChangeWorshipVideoUrl: (url: string) => void;
  onMemberLogin: (username: string, password: string) => Promise<void>;
  memberLoginError?: string | null;
  onClearMemberLoginError?: () => void;
  onSubmitPasswordResetRequest?: (payload: {
    fullName: string;
    identifier: string;
    phone: string;
    note?: string;
  }) => Promise<boolean>;
  onGoogleStaffSignIn: () => Promise<void>;
  onRsvpEvent?: (event: ChurchEvent, response: 'attending' | 'declined') => Promise<void>;
  onNotify?: (msg: string, isError?: boolean) => void;
  loginMode?: 'member-only' | 'staff-only' | 'both';
}

export const HomePage: React.FC<HomePageProps> = ({
  stats,
  pastorPost,
  departments,
  events,
  worshipSongs = [],
  darkMode,
  ambiance,
  worshipVideoUrl,
  signingInGoogle,
  signingInMember,
  brightness,
  lightsOn,
  musicPlaying,
  parallaxRef,
  onChangeBrightness,
  onToggleLights,
  onToggleMusic,
  onToggleDark,
  onChangeAmbiance,
  onChangeWorshipVideoUrl,
  onMemberLogin,
  memberLoginError,
  onClearMemberLoginError,
  onSubmitPasswordResetRequest,
  onGoogleStaffSignIn,
  onRsvpEvent,
  onNotify,
  loginMode = 'both',
}) => {
  const [activeTab, setActiveTab] = useState<HomeSpatialTab>('sanctuary');
  const [authTab, setAuthTab] = useState<'member' | 'staff'>(() =>
    loginMode === 'staff-only' ? 'staff' : 'member'
  );
  useEffect(() => {
    if (loginMode === 'member-only') setAuthTab('member');
    else if (loginMode === 'staff-only') setAuthTab('staff');
  }, [loginMode]);
  const effectiveAuthTab: 'member' | 'staff' =
    loginMode === 'member-only'
      ? 'member'
      : loginMode === 'staff-only'
      ? 'staff'
      : authTab;
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [accessHelpOpen, setAccessHelpOpen] = useState(false);
  const [forgotOpen, setForgotOpen] = useState(false);
  const [forgotTab, setForgotTab] = useState<'email' | 'office'>('email');
  const [resetEmail, setResetEmail] = useState('');
  const [sendingEmailReset, setSendingEmailReset] = useState(false);
  const [emailResetStatus, setEmailResetStatus] = useState<{ ok: boolean; msg: string } | null>(null);
  const [reqFullName, setReqFullName] = useState('');
  const [reqIdentifier, setReqIdentifier] = useState('');
  const [reqPhone, setReqPhone] = useState('');
  const [reqNote, setReqNote] = useState('');
  const [sendingOfficeReq, setSendingOfficeReq] = useState(false);
  const [officeReqSent, setOfficeReqSent] = useState(false);
  const [ministryTab, setMinistryTab] = useState<'fellowship' | 'education'>('fellowship');
  const [expandedDeptId, setExpandedDeptId] = useState<DeptId | null>(null);
  const [videoModalOpen, setVideoModalOpen] = useState(false);
  const [videoDraft, setVideoDraft] = useState(worshipVideoUrl);
  const [prayerGoalMin, setPrayerGoalMin] = useState(22);
  const [prayerDialActive, setPrayerDialActive] = useState(true);
  const [camFeedMode, setCamFeedMode] = useState<'sanctuary' | 'fellowship'>('sanctuary');
  const [streakDays, setStreakDays] = useState<number>(() => {
    try {
      const n = Number(localStorage.getItem('bole_reading_streak') || '0');
      return Number.isFinite(n) && n >= 0 ? n : 0;
    } catch {
      return 0;
    }
  });
  const [rsvpedIds, setRsvpedIds] = useState<Record<string, 'attending' | 'declined' | boolean>>(() => {
    try {
      const raw = localStorage.getItem('bole_rsvp_events');
      return raw ? (JSON.parse(raw) as Record<string, 'attending' | 'declined' | boolean>) : {};
    } catch {
      return {};
    }
  });

  const fellowships = departments.filter((d) => d.category !== 'education');
  const educationDepts = departments.filter((d) => d.category === 'education');
  const visibleDepts = ministryTab === 'fellowship' ? fellowships : educationDepts;

  const notify = (msg: string) => onNotify?.(msg);

  const handleMemberSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!username.trim() || !password) return;
    await onMemberLogin(username.trim(), password);
  };

  const handleForgotEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setEmailResetStatus(null);
    setSendingEmailReset(true);
    try {
      await sendResetEmailIfRealEmail(resetEmail);
      setEmailResetStatus({
        ok: true,
        msg: 'በዚህ ኢሜይል መለያ ካለ የፓስወርድ ዳግም ማስጀመሪያ ሊንክ ተልኳል። እባክዎ Inbox / Spam ይፈትሹ።',
      });
      setResetEmail('');
    } catch (err) {
      setEmailResetStatus({
        ok: false,
        msg: err instanceof Error ? err.message : 'የዳግም ማስጀመሪያ ኢሜይል መላክ አልተቻለም።',
      });
    } finally {
      setSendingEmailReset(false);
    }
  };

  const handleOfficeResetSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onSubmitPasswordResetRequest) return;
    setSendingOfficeReq(true);
    try {
      const ok = await onSubmitPasswordResetRequest({
        fullName: reqFullName,
        identifier: reqIdentifier,
        phone: reqPhone,
        note: reqNote,
      });
      if (ok) {
        setOfficeReqSent(true);
        setReqFullName('');
        setReqIdentifier('');
        setReqPhone('');
        setReqNote('');
      }
    } finally {
      setSendingOfficeReq(false);
    }
  };

  const handleSaveVideo = (e: React.FormEvent) => {
    e.preventDefault();
    onChangeWorshipVideoUrl(videoDraft.trim());
    setVideoModalOpen(false);
    notify('የጀርባ አምልኮ ቪዲዮ ተቀምጧል');
  };

  const handleRsvpClick = async (evt: ChurchEvent, response: 'attending' | 'declined' = 'attending') => {
    if (rsvpedIds[evt.id] || !onRsvpEvent) return;
    await onRsvpEvent(evt, response);
    const next = { ...rsvpedIds, [evt.id]: response };
    setRsvpedIds(next);
    try {
      localStorage.setItem('bole_rsvp_events', JSON.stringify(next));
    } catch {
      // ignore
    }
  };

  const handleActivateMorningScene = () => {
    const nextBrightness =
      brightness >= 95 ? 75 : brightness >= 70 ? 45 : brightness >= 40 ? 85 : 100;
    if (!lightsOn) onToggleLights();
    onChangeBrightness(nextBrightness);
    notify(`ብራይትነስ መቆጣጠሪያ · ${nextBrightness}%`);
  };

  const handleCompleteReading = () => {
    setStreakDays((s) => {
      const next = s + 1;
      try {
        localStorage.setItem('bole_reading_streak', String(next));
      } catch {
        // ignore
      }
      return next;
    });
    notify('የዛሬው የመጽሐፍ ቅዱስ ንባብ ተጠናቋል! እግዚአብሔር ይባርክዎ።');
  };

  const switchTab = (tab: HomeSpatialTab) => {
    setActiveTab(tab);
    if (tab === 'ministries') setCamFeedMode('fellowship');
    else setCamFeedMode('sanctuary');
  };

  const tabItems: { id: HomeSpatialTab; label: string; icon: React.ReactNode }[] = [
    { id: 'sanctuary', label: 'መቅደስ', icon: <Home className="w-4 h-4" /> },
    { id: 'word', label: 'የዕለቱ ቃል', icon: <BookOpen className="w-4 h-4" /> },
    { id: 'events', label: 'ጉባኤዎች', icon: <CalendarCheck className="w-4 h-4" /> },
    { id: 'ministries', label: '10 ዘርፎች', icon: <Users className="w-4 h-4" /> },
    { id: 'signin', label: 'መግቢያ', icon: <LogIn className="w-4 h-4" /> },
  ];

  const railItems = [
    {
      id: 'home',
      label: 'ዋና መቅደስ',
      icon: Home,
      active: activeTab === 'sanctuary',
      onClick: () => switchTab('sanctuary'),
    },
    {
      id: 'lights',
      label: lightsOn ? 'ብርሃን አጥፋ' : 'ብርሃን አብራ',
      icon: Sun,
      active: lightsOn && activeTab === 'word',
      onClick: () => {
        onToggleLights();
        notify(lightsOn ? 'ዳሽቦርድ ላይት ጠፍቷል' : 'ዳሽቦርድ ላይት በርቷል');
      },
    },
    {
      id: 'events',
      label: 'ጉባኤዎች',
      icon: CalendarDays,
      active: activeTab === 'events',
      onClick: () => switchTab('events'),
    },
    {
      id: 'word',
      label: 'የዕለቱ ቃል',
      icon: Heart,
      active: activeTab === 'word',
      onClick: () => switchTab('word'),
    },
    {
      id: 'settings',
      label: 'ቪዲዮ / ገጽታ',
      icon: Film,
      active: false,
      onClick: () => {
        setVideoDraft(worshipVideoUrl);
        setVideoModalOpen(true);
      },
    },
  ];

  return (
    <main className="relative z-10 flex-1 w-full px-3 sm:px-5 lg:px-8 pt-4 sm:pt-6 pb-10 flex flex-col items-center gap-4 sm:gap-5">
      {/* Subtle Urgent Announcement Glass Pill */}
      {pastorPost.urgentAnnouncement && (
        <div className="glass-strong rounded-full px-4 py-1.5 flex items-center gap-3 max-w-4xl w-full overflow-hidden">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-bold whitespace-nowrap shrink-0 text-[#e3fbb0]">
            <AlertTriangle className="w-3.5 h-3.5" />
            አስቸኳይ
          </span>
          <span aria-hidden="true" className="text-white/25">
            /
          </span>
          <div className="ticker-wrap flex-1 min-w-0">
            <div className="ticker-track gap-12 text-xs font-medium text-white/90">
              <span>{pastorPost.urgentAnnouncement}</span>
              <span>{pastorPost.urgentAnnouncement}</span>
            </div>
          </div>
        </div>
      )}

      {/* HAVEN FLOATING TOP-CENTER GLASS PILL TAB BAR */}
      <div className="w-full flex flex-col items-center gap-3">
        <SpatialPillTabs
          items={tabItems}
          activeId={activeTab}
          onSelect={switchTab}
          ariaLabel="የቦሌ አጥቢያ ዋና ትሮች"
          extraButton={
            <button
              type="button"
              onClick={() => {
                setVideoDraft(worshipVideoUrl);
                setVideoModalOpen(true);
              }}
              aria-label="የጀርባ አምልኮ ቪዲዮ አክል"
              className="w-10 h-10 rounded-full bg-white/12 hover:bg-white/22 border border-white/18 flex items-center justify-center text-white transition-transform duration-300 hover:rotate-90"
            >
              <Plus className="w-4 h-4" />
            </button>
          }
        />
      </div>

      {/* MAIN SPATIAL STAGE: SLIM LEFT ICON RAIL + FLOATING FROSTED WINDOW */}
      <div className="w-full max-w-[1260px] flex items-center justify-center gap-4 lg:gap-5">
        {/* HAVEN SLIM LEFT GLASS ICON RAIL (Desktop only) */}
        <aside
          aria-label="ፈጣን መቆጣጠሪያዎች"
          className="hidden lg:flex glass rounded-full p-2 flex-col items-center gap-2 shrink-0"
        >
          {railItems.map((item) => {
            const Icon = item.icon;
            return (
              <div key={item.id} className="group relative flex items-center">
                <button
                  type="button"
                  onClick={item.onClick}
                  aria-label={item.label}
                  className={`w-12 h-12 rounded-full flex items-center justify-center transition-all duration-200 hover:scale-108 ${
                    item.active
                      ? 'bg-white text-[#181c18] shadow-md'
                      : 'text-white/85 hover:bg-white/14 hover:text-white'
                  }`}
                >
                  <Icon className="w-5 h-5" />
                </button>
                <span className="pointer-events-none opacity-0 -translate-x-2 group-hover:opacity-100 group-hover:translate-x-0 transition-all duration-200 absolute left-14 z-30 glass-strong rounded-full px-3 py-1.5 text-[11px] font-semibold text-white whitespace-nowrap">
                  {item.label}
                </span>
              </div>
            );
          })}
          <div className="w-7 h-px bg-white/15 my-1" />
          <div className="group relative flex items-center">
            <button
              type="button"
              onClick={onToggleDark}
              aria-label={darkMode ? 'ብርሃን ገጽታ' : 'ጨለማ ገጽታ'}
              className="w-12 h-12 rounded-full flex items-center justify-center text-white/85 hover:bg-white/14 hover:text-white transition-all duration-200 hover:scale-108"
            >
              {darkMode ? (
                <Sun className="w-5 h-5 text-[#e3fbb0]" />
              ) : (
                <Moon className="w-5 h-5" />
              )}
            </button>
            <span className="pointer-events-none opacity-0 -translate-x-2 group-hover:opacity-100 group-hover:translate-x-0 transition-all duration-200 absolute left-14 z-30 glass-strong rounded-full px-3 py-1.5 text-[11px] font-semibold text-white whitespace-nowrap">
              {darkMode ? 'ብርሃን ድባብ' : 'ምሽት ድባብ'}
            </span>
          </div>
        </aside>

        {/* FLOATING VISION-OS FROSTED GLASS WINDOW */}
        <SpatialWindowFrame
          parallaxRef={parallaxRef}
          className="flex-1 min-w-0 p-4 sm:p-6 lg:p-7 space-y-5"
        >
          {/* Window Top Brand Header Row */}
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-white/14">
            <div className="flex items-center gap-3 min-w-0">
              <div className="p-1.5 rounded-2xl bg-white/12 border border-white/20 shrink-0">
                <FgbcLogo size={36} animated />
              </div>
              <div className="min-w-0">
                <h1 className="text-base sm:text-lg font-bold tracking-tight text-white truncate">
                  {CHURCH_OFFICIAL_NAME}
                </h1>
                <p className="text-[11px] text-white/70 truncate">
                  ዲጂታል መቅደስ · ዕብ 13፡8
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
              {/* Ambiance Switcher (Morning / Evening / Crisp Light) */}
              <div className="inline-flex items-center gap-0.5 p-1 rounded-full bg-white/10 border border-white/14">
                {(
                  [
                    ['morning', 'ጠዋት', Sunrise, 88, false, 'የጠዋት ብርሃን ድባብ'],
                    ['evening', 'ምሽት', Moon, 30, true, 'የምሽት ድባብ'],
                    ['crisp', 'ብርሃን', Sparkles, 100, false, 'ሙሉ ብርሃን ድባብ'],
                  ] as const
                ).map(([id, label, Icon, targetBright, wantDark, toastMsg]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => {
                      onChangeAmbiance(id);
                      if (!lightsOn) onToggleLights();
                      onChangeBrightness(targetBright);
                      if (wantDark !== darkMode) onToggleDark();
                      notify(toastMsg);
                    }}
                    className={`min-h-[34px] px-2.5 py-1 rounded-full text-[11px] font-semibold inline-flex items-center gap-1 transition-all whitespace-nowrap ${
                      ambiance === id
                        ? 'bg-white text-[#181c18] shadow-sm'
                        : 'text-white/75 hover:text-white'
                    }`}
                  >
                    <Icon className="w-3 h-3" />
                    <span className="hidden sm:inline">{label}</span>
                  </button>
                ))}
              </div>
              <PWAInstallButton compact />
            </div>
          </div>

          {/* ================= TAB 1: SANCTUARY SPATIAL BENTO (HAVEN LAYOUT) ================= */}
          {activeTab === 'sanctuary' && (
            <div className="space-y-5">
              {/* Exact HAVEN 2-Column Spatial Control Grid */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5 items-stretch">
                {/* LEFT 6 COLS: Live Sanctuary Camera + Scene Pill + Reading Toggle + Mint Lights + Brightness Slider */}
                <div className="lg:col-span-6 flex flex-col gap-4">
                  <SanctuaryCameraTile
                    title={
                      camFeedMode === 'sanctuary' ? 'ዋናው አዳራሽ — ቦሌ አጥቢያ' : 'የህብረት እና የቃል ጊዜ'
                    }
                    subtitle={
                      camFeedMode === 'sanctuary'
                        ? 'እሁድ 2:30 ዋና አምልኮ · ረቡዕ 11:30 ቃል'
                        : '10 የህብረት እና የትምህርት ዘርፎች'
                    }
                    feedMode={camFeedMode}
                    videoUrl={worshipVideoUrl}
                    onNotify={notify}
                  />

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="flex flex-col gap-4">
                      <MorningScenePill
                        title="ብራይትነስ መቆጣጠሪያ"
                        subtitle={`ብርሃን፡ ${brightness}% · ጠቅ አድርገው ይቀይሩ`}
                        onActivate={handleActivateMorningScene}
                      />
                      <ReadingPlanToggleCard
                        title="የዕለቱ የቃል ንባብ"
                        streak={streakDays}
                        onComplete={handleCompleteReading}
                      />
                    </div>

                    <div className="flex flex-col gap-4">
                      <SanctuaryLightsCard
                        lightsOn={lightsOn}
                        brightness={brightness}
                        onToggle={() => {
                          onToggleLights();
                          notify(lightsOn ? 'ዳሽቦርድ ላይት ጠፍቷል' : 'ዳሽቦርድ ላይት በርቷል');
                        }}
                      />
                      <BrightnessSliderPill
                        brightness={brightness}
                        lightsOn={lightsOn}
                        onChange={(val) => {
                          if (!lightsOn) onToggleLights();
                          onChangeBrightness(val);
                        }}
                      />
                    </div>
                  </div>
                </div>

                {/* RIGHT 6 COLS: Real Countdown Fill-Up Timer Dial + Real Worship Audio Player */}
                <div className="lg:col-span-6 flex flex-col justify-between gap-4">
                  <PrayerGoalDial
                    title="የጸሎት እና ቃል ጊዜ መቁጠሪያ"
                    value={prayerGoalMin}
                    min={1}
                    max={120}
                    unit="ደቂቃ"
                    active={prayerDialActive}
                    onChange={setPrayerGoalMin}
                    onToggleActive={() => setPrayerDialActive((a) => !a)}
                    onCommit={(val) => notify(`የ${val} ደቂቃ ጊዜ ተዘጋጅቷል — ጀምር ይበሉ`)}
                    onComplete={(mode, mins) =>
                      notify(
                        mode === 'prayer'
                          ? `የ${mins} ደቂቃ የጸሎት ጊዜዎ ተጠናቋል! እግዚአብሔር ይባርክዎ!`
                          : `የ${mins} ደቂቃ የመጽሐፍ ቅዱስ ጥናት ጊዜዎ ተጠናቋል! እግዚአብሔር ይባርክዎ!`
                      )
                    }
                  />

                  <WorshipMusicPlayer
                    songs={worshipSongs}
                    playing={musicPlaying}
                    onTogglePlay={(next) => {
                      onToggleMusic(next);
                      notify(next ? 'የአምልኮ መዝሙር ተጀምሯል' : 'የአምልኮ መዝሙር ቆሟል');
                    }}
                    onNotify={onNotify}
                  />
                </div>
              </div>

              {/* Compact Unified Metrics + Quick Sign-In Strip inside Floating Window */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
                <div className="lg:col-span-7 spatial-card p-5 grid grid-cols-2 sm:grid-cols-4 gap-4 divide-y sm:divide-y-0 sm:divide-x divide-white/12">
                  <div className="pt-1 sm:pt-0 sm:pr-3">
                    <p className="text-[11px] text-white/65">አባላት</p>
                    <p className="text-2xl font-bold font-mono-num text-white mt-0.5">
                      <AnimatedCounter value={stats.memberCount} duration={900} />
                    </p>
                  </div>
                  <div className="pt-3 sm:pt-0 sm:px-3">
                    <p className="text-[11px] text-white/65">ዘርፎች</p>
                    <p className="text-2xl font-bold font-mono-num text-[#8ef0d6] mt-0.5">
                      <AnimatedCounter
                        value={Math.max(stats.departmentCount, departments.length)}
                        duration={800}
                      />
                    </p>
                  </div>
                  <div className="pt-3 sm:pt-0 sm:px-3">
                    <p className="text-[11px] text-white/65">ጸሎት ተሳታፊ</p>
                    <p className="text-2xl font-bold font-mono-num text-[#e3fbb0] mt-0.5">
                      <AnimatedCounter
                        value={Number(pastorPost.dailyPrayerCount || 0) + stats.prayerCount}
                        duration={950}
                      />
                    </p>
                  </div>
                  <div className="pt-3 sm:pt-0 sm:pl-3">
                    <p className="text-[11px] text-white/65">ጉባኤዎች</p>
                    <p className="text-2xl font-bold font-mono-num text-white mt-0.5">
                      <AnimatedCounter value={events.length} duration={750} />
                    </p>
                  </div>
                </div>

                <div className="lg:col-span-5 spatial-card p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-white truncate">ወደ መለያዎ ይግቡ</p>
                    <p className="text-[11px] text-white/70 truncate mt-0.5">
                      የአባላት ባጅ፣ አስራት፣ ህብረቶች እና አመራር
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => switchTab('signin')}
                    className="spatial-mint-btn min-h-[44px] px-5 py-2.5 rounded-full text-xs inline-flex items-center gap-2 whitespace-nowrap shrink-0"
                  >
                    <LogIn className="w-4 h-4" />
                    መግቢያ ክፈት
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* ================= TAB 2: DAILY WORD & CHURCH PRESS ================= */}
          {activeTab === 'word' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
              <article className="lg:col-span-7 spatial-card p-6 sm:p-7 space-y-5 flex flex-col justify-between">
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-white/12">
                    <span className="text-xs font-bold text-[#8ef0d6] inline-flex items-center gap-2">
                      <BookOpen className="w-4 h-4" />
                      የዕለቱ ቃል እና ማስታወቂያ (Church Press)
                    </span>
                    <span className="text-[11px] text-white/65">የቦሌ አጥቢያ</span>
                  </div>

                  <div className="space-y-1.5">
                    <h2 className="text-xl sm:text-2xl font-bold text-white leading-snug">
                      {pastorPost.title || 'መጋቢው እስካሁን መልዕክት አልለጠፉም'}
                    </h2>
                    {pastorPost.verse && (
                      <p className="text-sm font-semibold text-[#e3fbb0]">{pastorPost.verse}</p>
                    )}
                  </div>

                  <p className="text-sm leading-relaxed text-white/85 whitespace-pre-line">
                    {pastorPost.body ||
                      'ዋና መጋቢው አዲስ የዕለቱ መልዕክት፣ ማስታወቂያ ወይም ፕሮግራም ሲያትሙ ወዲያውኑ እዚህ በቀጥታ ይታያል።'}
                  </p>

                  {pastorPost.bibleReading && (
                    <div className="rounded-2xl bg-white/8 border border-white/14 p-4 space-y-1">
                      <p className="text-xs font-bold text-[#8ef0d6] inline-flex items-center gap-1.5">
                        <BookOpen className="w-3.5 h-3.5" />
                        የዕለቱ የመጽሐፍ ቅዱስ ንባብ
                      </p>
                      <p className="text-xs sm:text-sm text-white/85 leading-relaxed">
                        {pastorPost.bibleReading}
                      </p>
                    </div>
                  )}
                </div>

                {(pastorPost.weeklyProgram || pastorPost.specialProgram) && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-3 border-t border-white/12 text-xs">
                    {pastorPost.weeklyProgram && (
                      <div className="rounded-2xl bg-white/7 border border-white/12 p-3.5 space-y-1">
                        <p className="font-bold text-white inline-flex items-center gap-1.5">
                          <CalendarDays className="w-3.5 h-3.5 text-[#8ef0d6]" />
                          ሳምንታዊ መርሐ-ግብር
                        </p>
                        <p className="text-white/75 leading-relaxed">{pastorPost.weeklyProgram}</p>
                      </div>
                    )}
                    {pastorPost.specialProgram && (
                      <div className="rounded-2xl bg-white/7 border border-white/12 p-3.5 space-y-1">
                        <p className="font-bold text-white inline-flex items-center gap-1.5">
                          <Megaphone className="w-3.5 h-3.5 text-[#e3fbb0]" />
                          ልዩ ፕሮግራም
                        </p>
                        <p className="text-white/75 leading-relaxed">{pastorPost.specialProgram}</p>
                      </div>
                    )}
                  </div>
                )}
              </article>

              <div className="lg:col-span-5 flex flex-col gap-4">
                <div className="spatial-mint-card p-6 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-bold text-[#0c2b27] inline-flex items-center gap-1.5">
                      <Heart className="w-4 h-4" />
                      የዕለቱ የጋራ የጸሎት ርዕስ
                    </p>
                    <span className="font-mono-num text-xs font-bold text-[#0c2b27]/80">
                      <AnimatedCounter
                        value={Number(pastorPost.dailyPrayerCount || 0)}
                        duration={700}
                      />{' '}
                      ጸልየዋል
                    </span>
                  </div>
                  <p className="text-sm leading-relaxed text-[#0c2b27]/90 font-medium">
                    {pastorPost.prayer || 'መጋቢው የዕለቱን የጸሎት ርዕስ ሲያስገቡ እዚህ ይታያል።'}
                  </p>
                </div>

                <WorshipMusicPlayer
                  songs={worshipSongs}
                  playing={musicPlaying}
                  onTogglePlay={(next) => {
                    onToggleMusic(next);
                    notify(next ? 'የአምልኮ መዝሙር ተጀምሯል' : 'የአምልኮ መዝሙር ቆሟል');
                  }}
                  onNotify={onNotify}
                />

                <div className="spatial-card p-5 space-y-2.5">
                  <p className="text-xs font-semibold text-white/75">የቤተክርስቲያን ሚዲያ ቻናሎች</p>
                  <div className="flex flex-wrap gap-2">
                    {CHURCH_SOCIAL_CHANNELS.map((ch) => (
                      <a
                        key={ch.name}
                        href={ch.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="min-h-[38px] px-3.5 py-1.5 rounded-full bg-white/10 hover:bg-white/18 border border-white/15 text-xs font-semibold text-white inline-flex items-center gap-1.5 transition-colors"
                      >
                        {ch.name}
                        <ExternalLink className="w-3 h-3 text-[#8ef0d6]" />
                      </a>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ================= TAB 3: UPCOMING EVENTS & RSVP ================= */}
          {activeTab === 'events' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-end justify-between gap-2">
                <div>
                  <h2 className="text-lg sm:text-xl font-bold text-white">
                    የሳምንቱ ጉባኤዎች እና የመገኘት ምዝገባ (RSVP)
                  </h2>
                  <p className="text-xs text-white/70 mt-0.5">
                    ቦታዎን በአንድ ጠቅታ ያረጋግጡ — እሁድ · ረቡዕ · አርብ
                  </p>
                </div>
                <span className="font-mono-num text-xs text-[#8ef0d6] font-semibold">
                  {events.length} መርሐ-ግብራት
                </span>
              </div>

              {events.length === 0 ? (
                <div className="spatial-card p-8 text-center space-y-2">
                  <CalendarCheck className="w-8 h-8 text-white/35 mx-auto" />
                  <p className="text-sm font-bold text-white/85">
                    እስካሁን የታተመ መርሐ-ግብር የለም
                  </p>
                  <p className="text-xs text-white/60 max-w-md mx-auto leading-relaxed">
                    ዋና መጋቢው አዲስ የአምልኮ፣ የጸሎት ወይም የኮንፈረንስ መርሐ-ግብር ሲያትሙ “እገኛለሁ / አልገኝም” ከሚል ምርጫ ጋር እዚህ ይታያል።
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {events.slice(0, 6).map((evt) => {
                    const choice = rsvpedIds[evt.id];
                    const responded = Boolean(choice);
                    const rsvpEnabled = evt.allowRsvp !== false;
                    return (
                      <div
                        key={evt.id}
                        className="spatial-card p-5 flex flex-col justify-between gap-5"
                      >
                        <div className="space-y-2.5">
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <span className="font-semibold text-[#8ef0d6]">{evt.category}</span>
                            {rsvpEnabled && (
                              <span className="font-mono-num text-white/75">
                                <AnimatedCounter value={Number(evt.rsvpCount || 0)} duration={600} /> እገኛለሁ
                                {Number(evt.declinedCount || 0) > 0 && (
                                  <> · {Number(evt.declinedCount || 0)} አልገኝም</>
                                )}
                              </span>
                            )}
                          </div>
                          <h3 className="text-base font-bold text-white leading-snug">{evt.title}</h3>
                          {evt.description && (
                            <p className="text-xs text-white/80 leading-relaxed whitespace-pre-line">
                              {evt.description}
                            </p>
                          )}
                          <div className="space-y-1.5 text-xs text-white/75">
                            <p className="flex items-center gap-2">
                              <Clock className="w-3.5 h-3.5 text-[#8ef0d6] shrink-0" />
                              <span>{evt.dateLabel}</span>
                            </p>
                            <p className="flex items-center gap-2">
                              <MapPin className="w-3.5 h-3.5 text-white/55 shrink-0" />
                              <span>{evt.location}</span>
                            </p>
                            {evt.speaker && <p>አገልጋይ፡ {evt.speaker}</p>}
                          </div>
                        </div>

                        {onRsvpEvent && rsvpEnabled && (
                          responded ? (
                            <div className="w-full min-h-[42px] py-2 px-4 rounded-full text-xs font-bold inline-flex items-center justify-center gap-2 bg-white/15 text-[#e3fbb0] border border-[#e3fbb0]/35">
                              <CalendarCheck className="w-4 h-4" />
                              {choice === 'declined' ? 'መልስዎ (አልገኝም) ተመዝግቧል' : 'መገኘትዎ (እገኛለሁ) ተመዝግቧል ✓'}
                            </div>
                          ) : (
                            <div className="grid grid-cols-2 gap-2">
                              <button
                                type="button"
                                onClick={() => handleRsvpClick(evt, 'attending')}
                                className="min-h-[42px] py-2 px-3 rounded-full text-xs font-bold inline-flex items-center justify-center gap-1.5 spatial-mint-btn"
                              >
                                <CalendarCheck className="w-3.5 h-3.5" />
                                እገኛለሁ
                              </button>
                              <button
                                type="button"
                                onClick={() => handleRsvpClick(evt, 'declined')}
                                className="min-h-[42px] py-2 px-3 rounded-full text-xs font-bold inline-flex items-center justify-center gap-1.5 bg-white/10 hover:bg-white/20 text-white/90 border border-white/20 transition-colors"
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
            </div>
          )}

          {/* ================= TAB 4: 10 SEGMENTED MINISTRIES ================= */}
          {activeTab === 'ministries' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
              <div className="lg:col-span-5 flex flex-col gap-4">
                <div className="relative rounded-[28px] overflow-hidden border border-white/18 h-56 lg:flex-1 bg-[#141917]">
                  <img
                    src={worshipFellowshipImg}
                    alt="የቦሌ አጥቢያ ህብረት እና የመጽሐፍ ቅዱስ ጥናት"
                    className="w-full h-full object-cover ken-burns-slow"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/25 to-transparent" />
                  <div className="absolute bottom-5 inset-x-5 text-white space-y-1">
                    <p className="text-xs font-semibold text-[#8ef0d6] inline-flex items-center gap-1.5">
                      {ministryTab === 'fellowship' ? (
                        <Users className="w-4 h-4" />
                      ) : (
                        <GraduationCap className="w-4 h-4" />
                      )}
                      {departments.length} የአገልግሎት ዘርፎች
                    </p>
                    <h2 className="text-lg font-bold">የህብረት እና የትምህርት ክፍሎች</h2>
                  </div>
                </div>
              </div>

              <div className="lg:col-span-7 spatial-card p-5 sm:p-6 space-y-4">
                <div className="flex items-center gap-1 p-1 rounded-full bg-white/10 border border-white/14">
                  <button
                    type="button"
                    onClick={() => setMinistryTab('fellowship')}
                    className={`flex-1 min-h-[40px] py-1.5 px-3 rounded-full text-xs font-semibold transition-all whitespace-nowrap ${
                      ministryTab === 'fellowship'
                        ? 'bg-white text-[#181c18]'
                        : 'text-white/80 hover:text-white'
                    }`}
                  >
                    የህብረት ዘርፎች ({fellowships.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setMinistryTab('education')}
                    className={`flex-1 min-h-[40px] py-1.5 px-3 rounded-full text-xs font-semibold transition-all whitespace-nowrap ${
                      ministryTab === 'education'
                        ? 'bg-white text-[#181c18]'
                        : 'text-white/80 hover:text-white'
                    }`}
                  >
                    የትምህርት ዘርፎች ({educationDepts.length})
                  </button>
                </div>

                <div className="divide-y divide-white/12">
                  {visibleDepts.map((dept) => {
                    const isOpen = expandedDeptId === dept.id;
                    return (
                      <button
                        key={dept.id}
                        type="button"
                        onClick={() => setExpandedDeptId(isOpen ? null : dept.id)}
                        className="w-full min-h-[48px] text-left py-3 first:pt-1 last:pb-1 group"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-sm font-bold text-white group-hover:text-[#8ef0d6] transition-colors">
                            {dept.name}
                          </p>
                          {dept.schedule && (
                            <span className="text-[11px] font-mono-num text-white/65 inline-flex items-center gap-1 shrink-0">
                              <Clock className="w-3 h-3" />
                              {dept.schedule}
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-white/65 mt-0.5">መሪ፡ {dept.leader}</p>
                        {isOpen && dept.description && (
                          <p className="text-xs mt-2 text-white/85 leading-relaxed">
                            {dept.description}
                          </p>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* ================= TAB 5: FROSTED GLASS AUTH SIGN-IN ================= */}
          {activeTab === 'signin' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
              <div className="lg:col-span-6 hidden lg:flex flex-col gap-4">
                <SanctuaryCameraTile
                  title="እንኳን ወደ ቦሌ አጥቢያ በደህና መጡ"
                  subtitle={
                    loginMode === 'member-only'
                      ? 'ጽህፈት ቤቱ በሰጣቸው የተጠቃሚ ስምና የይለፍ ቃል ይግቡ'
                      : loginMode === 'staff-only'
                      ? 'በተፈቀደ የአመራር Google አካውንት ይግቡ'
                      : 'በጽህፈት ቤት መለያ ወይም በተፈቀደ Google አካውንት ይግቡ'
                  }
                  feedMode="sanctuary"
                  videoUrl={worshipVideoUrl}
                />
                <BrightnessSliderPill
                  brightness={brightness}
                  lightsOn={lightsOn}
                  onChange={(val) => {
                    if (!lightsOn) onToggleLights();
                    onChangeBrightness(val);
                  }}
                />
              </div>

              <div className="lg:col-span-6 spatial-card p-6 sm:p-7 flex flex-col justify-between gap-5">
                <div className="space-y-5">
                  {/* Sliding pill auth switcher (hidden on dedicated member-only / staff-only links) */}
                  {loginMode === 'both' && (
                    <div className="flex items-center gap-1 p-1 rounded-full bg-white/10 border border-white/14">
                      <button
                        type="button"
                        onClick={() => setAuthTab('member')}
                        className={`flex-1 min-h-[42px] py-2 px-3 rounded-full text-xs font-semibold transition-all whitespace-nowrap ${
                          authTab === 'member'
                            ? 'bg-white text-[#181c18]'
                            : 'text-white/80 hover:text-white'
                        }`}
                      >
                        የአባላት መግቢያ
                      </button>
                      <button
                        type="button"
                        onClick={() => setAuthTab('staff')}
                        className={`flex-1 min-h-[42px] py-2 px-3 rounded-full text-xs font-semibold transition-all whitespace-nowrap ${
                          authTab === 'staff'
                            ? 'bg-white text-[#181c18]'
                            : 'text-white/80 hover:text-white'
                        }`}
                      >
                        የአመራር / ጽህፈት ቤት
                      </button>
                    </div>
                  )}

                  {effectiveAuthTab === 'member' ? (
                    <form onSubmit={handleMemberSubmit} className="space-y-4">
                      <div>
                        <h2 className="text-lg font-bold text-white flex items-center gap-2">
                          <KeyRound className="w-4 h-4 text-[#8ef0d6]" />
                          በጽህፈት ቤት መለያ ይግቡ
                        </h2>
                        <p className="text-xs text-white/70 mt-1">
                          የተጠቃሚ ስም (Username) ወይም ኢሜይል እና የይለፍ ቃል ያስገቡ።
                        </p>
                      </div>

                      <div className="space-y-3">
                        <div>
                          <label
                            htmlFor="member-username"
                            className="block text-xs font-semibold text-white/85 mb-1.5"
                          >
                            የተጠቃሚ ስም ወይም ኢሜይል (Username / Email)
                          </label>
                          <div className="relative">
                            <User className="w-4 h-4 text-white/50 absolute left-3.5 top-1/2 -translate-y-1/2" />
                            <input
                              id="member-username"
                              type="text"
                              required
                              autoComplete="username"
                              autoCapitalize="none"
                              autoCorrect="off"
                              spellCheck={false}
                              value={username}
                              onChange={(e) => {
                                setUsername(e.target.value);
                                onClearMemberLoginError?.();
                              }}
                              placeholder="abebe.k ወይም name@gmail.com"
                              className="spatial-input w-full min-h-[48px] pl-10 pr-4 py-2.5 rounded-2xl text-base sm:text-sm font-mono-num focus:outline-none"
                            />
                          </div>
                        </div>

                        <div>
                          <label
                            htmlFor="member-password"
                            className="block text-xs font-semibold text-white/85 mb-1.5"
                          >
                            የይለፍ ቃል (Password)
                          </label>
                          <div className="relative">
                            <Lock className="w-4 h-4 text-white/50 absolute left-3.5 top-1/2 -translate-y-1/2" />
                            <input
                              id="member-password"
                              type={showPassword ? 'text' : 'password'}
                              required
                              autoComplete="current-password"
                              value={password}
                              onChange={(e) => {
                                setPassword(e.target.value);
                                onClearMemberLoginError?.();
                              }}
                              placeholder="••••••••"
                              className="spatial-input w-full min-h-[48px] pl-10 pr-12 py-2.5 rounded-2xl text-base sm:text-sm font-mono-num focus:outline-none"
                            />
                            <button
                              type="button"
                              onClick={() => setShowPassword((v) => !v)}
                              aria-label={showPassword ? 'የይለፍ ቃል ደብቅ' : 'የይለፍ ቃል አሳይ'}
                              className="absolute right-1.5 top-1/2 -translate-y-1/2 min-w-[44px] min-h-[44px] flex items-center justify-center text-white/65 hover:text-white"
                            >
                              {showPassword ? (
                                <EyeOff className="w-4 h-4" />
                              ) : (
                                <Eye className="w-4 h-4" />
                              )}
                            </button>
                          </div>
                        </div>
                      </div>

                      {memberLoginError && (
                        <div
                          role="alert"
                          className="rounded-2xl bg-rose-500/18 border border-rose-300/45 px-3.5 py-2.5 text-xs text-rose-100 leading-relaxed"
                        >
                          {memberLoginError}
                        </div>
                      )}

                      <button
                        type="submit"
                        disabled={signingInMember}
                        className="spatial-mint-btn w-full min-h-[48px] py-3 px-4 rounded-full text-sm inline-flex items-center justify-center gap-2 disabled:opacity-60"
                      >
                        <LogIn className="w-4 h-4" />
                        {signingInMember ? 'በማረጋገጥ ላይ...' : 'ወደ ምዕመናን ገጽ ግባ'}
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setEmailResetStatus(null);
                          setOfficeReqSent(false);
                          setForgotOpen(true);
                        }}
                        className="w-full text-xs font-semibold text-[#8ef0d6] hover:underline py-1 cursor-pointer"
                      >
                        የይለፍ ቃል ረስተዋል? (ሪሴት / ጽህፈት ቤት ጥያቄ)
                      </button>
                    </form>
                  ) : (
                    <div className="space-y-4">
                      <div>
                        <h2 className="text-lg font-bold text-white flex items-center gap-2">
                          <ShieldCheck className="w-4 h-4 text-[#8ef0d6]" />
                          የቤተክርስቲያን አመራር እና ጽህፈት ቤት
                        </h2>
                        <p className="text-xs text-white/75 mt-1 leading-relaxed">
                          ዋና መጋቢ፣ ጽህፈት ቤት፣ ፋይናንስ እና የ10ሩ ዘርፍ መሪዎች በተፈቀደው Google አካውንት ይግቡ።
                        </p>
                      </div>

                      <div className="rounded-2xl bg-white/8 border border-white/12 p-4 text-xs text-white/80 leading-relaxed">
                        መጋቢ · ህብረት መሪ · ፋይናንስ · ጽህፈት ቤት · የሲስተም መቆጣጠሪያ
                      </div>

                      <button
                        type="button"
                        disabled={signingInGoogle}
                        onClick={onGoogleStaffSignIn}
                        className="spatial-mint-btn w-full min-h-[48px] py-3 px-4 rounded-full text-sm inline-flex items-center justify-center gap-2 disabled:opacity-60"
                      >
                        <LogIn className="w-4 h-4" />
                        {signingInGoogle ? 'በመግባት ላይ...' : 'በተፈቀደ Google አካውንት ይግቡ'}
                      </button>
                    </div>
                  )}

                  {/* Access Guide (shown cleanly per loginMode; no admin/demo hints on member-only link) */}
                  {loginMode !== 'member-only' ? (
                    <div className="pt-3 border-t border-white/12">
                      <button
                        type="button"
                        onClick={() => setAccessHelpOpen((v) => !v)}
                        className="w-full min-h-[40px] flex items-center justify-between gap-2 text-xs font-semibold text-[#8ef0d6] hover:underline"
                      >
                        <span className="inline-flex items-center gap-1.5">
                          <HelpCircle className="w-4 h-4" />
                          የአጠቃቀም መመሪያ
                        </span>
                        {accessHelpOpen ? (
                          <ChevronUp className="w-4 h-4" />
                        ) : (
                          <ChevronDown className="w-4 h-4" />
                        )}
                      </button>

                      {accessHelpOpen && (
                        <div className="mt-2 rounded-2xl bg-white/8 border border-white/12 p-3.5 text-xs text-white/85 space-y-1.5 leading-relaxed">
                          <p>
                            <strong>1. አመራር:</strong> በተፈቀደው Google ኢሜይል ይግቡ።
                          </p>
                          <p>
                            <strong>2. ምዕመናን:</strong> ጽህፈት ቤቱ በሰጣቸው የተጠቃሚ ስምና የይለፍ ቃል ብቻ ይግቡ።
                          </p>
                        </div>
                      )}
                    </div>
                  ) : (
                    <p className="pt-3 border-t border-white/12 text-[11px] text-white/65 text-center leading-relaxed">
                      መግቢያ መረጃ ከሌለዎት እባክዎ የቦሌ አጥቢያ ጽህፈት ቤትን ያነጋግሩ።
                    </p>
                  )}
                </div>
              </div>
            </div>
          )}
        </SpatialWindowFrame>
      </div>

      {/* OPTIONAL CUSTOM WORSHIP VIDEO MODAL */}
      {videoModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-md flex items-center justify-center p-4"
          onClick={() => setVideoModalOpen(false)}
        >
          <form
            onSubmit={handleSaveVideo}
            onClick={(e) => e.stopPropagation()}
            className="glass-strong rounded-[32px] max-w-md w-full p-6 space-y-4 border border-white/22"
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-white inline-flex items-center gap-2">
                <Film className="w-4 h-4 text-[#8ef0d6]" />
                የጀርባ አምልኮ ቪዲዮ እና ብርሃን
              </h3>
              <button
                type="button"
                onClick={() => setVideoModalOpen(false)}
                className="w-10 h-10 flex items-center justify-center rounded-full bg-white/10 hover:bg-white/20 text-white"
                aria-label="ዝጋ"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-white/75 leading-relaxed">
              የሚፈልጉትን MP4 / WebM ቪዲዮ URL በማስገባት በመቅደሱ ጀርባና በቀጥታ ካሜራው ላይ በቀጥታ እንዲጫወት ያድርጉ።
            </p>
            <input
              type="url"
              value={videoDraft}
              onChange={(e) => setVideoDraft(e.target.value)}
              placeholder="https://example.com/sanctuary-loop.mp4"
              className="spatial-input w-full min-h-[48px] px-4 py-2.5 rounded-2xl text-base sm:text-xs font-mono-num"
            />
            <div className="pt-1">
              <BrightnessSliderPill
                brightness={brightness}
                lightsOn={lightsOn}
                onChange={(val) => {
                  if (!lightsOn) onToggleLights();
                  onChangeBrightness(val);
                }}
              />
            </div>
            <div className="flex items-center justify-end gap-2 pt-1">
              {worshipVideoUrl && (
                <button
                  type="button"
                  onClick={() => {
                    setVideoDraft('');
                    onChangeWorshipVideoUrl('');
                    setVideoModalOpen(false);
                  }}
                  className="min-h-[44px] px-4 py-2 rounded-full border border-white/20 text-xs font-semibold text-white/85 hover:bg-white/10"
                >
                  ቪዲዮ አንሳ
                </button>
              )}
              <button
                type="submit"
                className="spatial-mint-btn min-h-[44px] px-5 py-2 rounded-full text-xs"
              >
                አስቀምጥ
              </button>
            </div>
          </form>
        </div>
      )}

      {/* FORGOT PASSWORD MODAL (Hybrid: Real Email Reset OR Secretariat Request) */}
      {forgotOpen &&
        createPortal(
          <div
            className="fixed inset-0 z-[90] flex items-center justify-center p-4 bg-black/65 backdrop-blur-md"
            onClick={() => setForgotOpen(false)}
          >
            <div
              className="glass-strong w-full max-w-md rounded-[28px] p-5 sm:p-6 space-y-4 border border-white/18 shadow-2xl text-white max-h-[90vh] overflow-y-auto"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-full bg-[#3cc4b4]/20 border border-[#8ef0d6]/35 flex items-center justify-center shrink-0">
                    <KeyRound className="w-4 h-4 text-[#8ef0d6]" />
                  </div>
                  <div>
                    <h3 className="text-sm sm:text-base font-bold">የይለፍ ቃል ዳግም ማስጀመር</h3>
                    <p className="text-[11px] text-white/65">በኢሜይል ወይም በጽህፈት ቤት በኩል</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setForgotOpen(false)}
                  className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center shrink-0 cursor-pointer"
                  aria-label="ዝጋ"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-2 gap-1.5 p-1 rounded-2xl bg-white/10 border border-white/12 text-xs font-semibold">
                <button
                  type="button"
                  onClick={() => setForgotTab('email')}
                  className={`min-h-[38px] px-3 rounded-xl transition-colors ${
                    forgotTab === 'email'
                      ? 'bg-white text-[#0c2b27] shadow-sm'
                      : 'text-white/80 hover:text-white'
                  }`}
                >
                  በኢሜይል (ራስ-ሰር)
                </button>
                <button
                  type="button"
                  onClick={() => setForgotTab('office')}
                  className={`min-h-[38px] px-3 rounded-xl transition-colors ${
                    forgotTab === 'office'
                      ? 'bg-white text-[#0c2b27] shadow-sm'
                      : 'text-white/80 hover:text-white'
                  }`}
                >
                  ለጽህፈት ቤት ጥያቄ
                </button>
              </div>

              {forgotTab === 'email' ? (
                <form onSubmit={handleForgotEmailSubmit} className="space-y-3">
                  <p className="text-xs text-white/75 leading-relaxed">
                    መለያዎ በእውነተኛ ኢሜይል (ለምሳሌ Gmail) የተመዘገበ ከሆነ፣ ኢሜይሉን ያስገቡና የፓስወርድ ማስጀመሪያ ሊንክ ወዲያውኑ ይላክልዎታል።
                  </p>
                  <input
                    type="email"
                    required
                    value={resetEmail}
                    onChange={(e) => setResetEmail(e.target.value)}
                    placeholder="name@gmail.com"
                    className="spatial-input w-full min-h-[44px] px-3.5 py-2 rounded-xl text-base sm:text-sm focus:outline-none"
                  />
                  {emailResetStatus && (
                    <p
                      className={`text-xs rounded-xl px-3 py-2 border leading-relaxed flex items-start gap-2 ${
                        emailResetStatus.ok
                          ? 'text-[#8ef0d6] bg-[#3cc4b4]/15 border-[#8ef0d6]/30'
                          : 'text-rose-300 bg-rose-500/15 border-rose-400/30'
                      }`}
                    >
                      {emailResetStatus.ok && <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />}
                      <span>{emailResetStatus.msg}</span>
                    </p>
                  )}
                  <button
                    type="submit"
                    disabled={sendingEmailReset}
                    className="spatial-mint-btn w-full min-h-[44px] px-4 py-2 rounded-full text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer"
                  >
                    <Mail className="w-4 h-4" />
                    {sendingEmailReset ? 'በመላክ ላይ...' : 'የማስጀመሪያ ሊንክ ላክ'}
                  </button>
                </form>
              ) : officeReqSent ? (
                <div className="p-4 rounded-2xl bg-emerald-500/15 border border-[#8ef0d6]/35 space-y-2 text-center">
                  <CheckCircle2 className="w-7 h-7 text-[#8ef0d6] mx-auto" />
                  <p className="text-sm font-bold text-white">ጥያቄዎ ወደ ጽህፈት ቤት ደርሷል!</p>
                  <p className="text-xs text-white/78 leading-relaxed">
                    ጽህፈት ቤቱ መረጃዎን አረጋግጦ በሰጡት ስልክ ቁጥር ያነጋግርዎታል።
                  </p>
                  <button
                    type="button"
                    onClick={() => setForgotOpen(false)}
                    className="mt-2 min-h-[40px] px-5 py-2 rounded-full bg-white/15 hover:bg-white/25 text-xs font-bold text-white"
                  >
                    እሺ፣ ዝጋ
                  </button>
                </div>
              ) : (
                <form onSubmit={handleOfficeResetSubmit} className="space-y-3">
                  <p className="text-xs text-white/75 leading-relaxed">
                    እውነተኛ ኢሜይል ከሌልዎት (በUsername ብቻ የሚገቡ ከሆነ)፣ መረጃዎን ለጽህፈት ቤት ይላኩ። ጽህፈት ቤቱ ጊዜያዊ ኮድ እንዲያገኙ ያግዝዎታል።
                  </p>
                  <input
                    type="text"
                    required
                    minLength={2}
                    maxLength={120}
                    value={reqFullName}
                    onChange={(e) => setReqFullName(e.target.value)}
                    placeholder="ሙሉ ስምዎ"
                    className="spatial-input w-full min-h-[44px] px-3.5 py-2 rounded-xl text-base sm:text-sm focus:outline-none"
                  />
                  <input
                    type="text"
                    required
                    minLength={2}
                    maxLength={120}
                    value={reqIdentifier}
                    onChange={(e) => setReqIdentifier(e.target.value)}
                    placeholder="የተጠቃሚ ስም (Username) ወይም የባጅ ቁጥር"
                    className="spatial-input w-full min-h-[44px] px-3.5 py-2 rounded-xl text-base sm:text-sm font-mono-num focus:outline-none"
                  />
                  <input
                    type="tel"
                    required
                    minLength={6}
                    maxLength={40}
                    value={reqPhone}
                    onChange={(e) => setReqPhone(e.target.value)}
                    placeholder="ስልክ ቁጥርዎ (ጽህፈት ቤት እንዲደውል)"
                    className="spatial-input w-full min-h-[44px] px-3.5 py-2 rounded-xl text-base sm:text-sm font-mono-num focus:outline-none"
                  />
                  <input
                    type="text"
                    maxLength={300}
                    value={reqNote}
                    onChange={(e) => setReqNote(e.target.value)}
                    placeholder="ተጨማሪ ማብራሪያ (አማራጭ)"
                    className="spatial-input w-full min-h-[44px] px-3.5 py-2 rounded-xl text-base sm:text-sm focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={sendingOfficeReq || !onSubmitPasswordResetRequest}
                    className="spatial-mint-btn w-full min-h-[44px] px-4 py-2 rounded-full text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer"
                  >
                    <Send className="w-4 h-4" />
                    {sendingOfficeReq ? 'በመላክ ላይ...' : 'ወደ ጽህፈት ቤት ላክ'}
                  </button>
                </form>
              )}
            </div>
          </div>,
          document.body
        )}
    </main>
  );
};
