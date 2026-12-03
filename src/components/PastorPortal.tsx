import React, { useEffect, useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ArrowUpRight,
  Download,
  Heart,
  KeyRound,
  PenLine,
  PhoneCall,
  Printer,
  QrCode,
  Search,
  Send,
  UserX,
  Users,
  X,
} from 'lucide-react';
import {
  AttendanceRecord,
  Department,
  DepartmentSecret,
  DeptId,
  Member,
  PastorPost,
  PrayerRequest,
  formatTimestamp,
} from '../types';
import { exportToCsv } from '../utils/exportCsv';
import { AnimatedCounter } from './AnimatedCounter';

interface PastorPortalProps {
  members: Member[];
  departments: Department[];
  departmentSecrets: Record<DeptId, DepartmentSecret>;
  pastorPost: PastorPost;
  prayers: PrayerRequest[];
  attendanceRecords: AttendanceRecord[];
  onPublishPastorPost: (post: Omit<PastorPost, 'updatedBy' | 'updatedAt'>) => Promise<void>;
  onUpdateDepartmentControl: (
    deptId: DeptId,
    leader: string,
    leaderEmail: string,
    accessCode: string
  ) => Promise<void>;
  onTogglePrayerPrayed: (prayer: PrayerRequest) => Promise<void>;
  onSendDirectMessage: (member: Member, text: string) => Promise<void>;
  onOpenPrintSheet: () => void;
  onOpenBadge: (member: Member) => void;
  onNotify: (msg: string, isError?: boolean) => void;
}

export const PastorPortal: React.FC<PastorPortalProps> = ({
  members,
  departments,
  departmentSecrets,
  pastorPost,
  prayers,
  attendanceRecords,
  onPublishPastorPost,
  onUpdateDepartmentControl,
  onTogglePrayerPrayed,
  onSendDirectMessage,
  onOpenPrintSheet,
  onOpenBadge,
  onNotify,
}) => {
  // Pastor Post Editor State
  const [title, setTitle] = useState(pastorPost.title);
  const [verse, setVerse] = useState(pastorPost.verse);
  const [body, setBody] = useState(pastorPost.body);
  const [weeklyProgram, setWeeklyProgram] = useState(pastorPost.weeklyProgram);
  const [specialProgram, setSpecialProgram] = useState(pastorPost.specialProgram);
  const [announcement, setAnnouncement] = useState(pastorPost.announcement);
  const [prayerFocus, setPrayerFocus] = useState(pastorPost.prayer);
  const [savingPost, setSavingPost] = useState(false);

  // Department Leaders Inline Editor State
  const [leaderDrafts, setLeaderDrafts] = useState<
    Record<DeptId, { leader: string; email: string; code: string }>
  >({
    choir: { leader: '', email: '', code: '' },
    youth: { leader: '', email: '', code: '' },
    deacons: { leader: '', email: '', code: '' },
    children: { leader: '', email: '', code: '' },
  });

  // Modals & Filters
  const [directoryOpen, setDirectoryOpen] = useState(false);
  const [missingOpen, setMissingOpen] = useState(false);
  const [dirSearch, setDirSearch] = useState('');
  const [dirDept, setDirDept] = useState<DeptId | 'all'>('all');
  const [prayerFilter, setPrayerFilter] = useState<'all' | 'pastor' | 'public'>('all');

  // Direct Message Composer
  const [dmTarget, setDmTarget] = useState<Member | null>(null);
  const [dmText, setDmText] = useState('');
  const [sendingDm, setSendingDm] = useState(false);

  useEffect(() => {
    setTitle(pastorPost.title);
    setVerse(pastorPost.verse);
    setBody(pastorPost.body);
    setWeeklyProgram(pastorPost.weeklyProgram);
    setSpecialProgram(pastorPost.specialProgram);
    setAnnouncement(pastorPost.announcement);
    setPrayerFocus(pastorPost.prayer);
  }, [pastorPost]);

  useEffect(() => {
    const next = {} as Record<DeptId, { leader: string; email: string; code: string }>;
    departments.forEach((d) => {
      const sec = departmentSecrets[d.id];
      next[d.id] = {
        leader: d.leader,
        email: sec?.leaderEmail || '',
        code: sec?.accessCode || '',
      };
    });
    setLeaderDrafts(next);
  }, [departments, departmentSecrets]);

  // Derived Real-Data Metrics
  const missingMembers = useMemo(() => {
    return members
      .map((m) => {
        const flagged: string[] = [];
        let maxAbs = 0;
        departments.forEach((d) => {
          const count = Number(m.absences?.[d.id] || 0);
          if (count >= 3) {
            flagged.push(`${d.name} (${count} ጊዜ)`);
            if (count > maxAbs) maxAbs = count;
          }
        });
        return flagged.length > 0 ? { member: m, flagged, maxAbs } : null;
      })
      .filter((item): item is { member: Member; flagged: string[]; maxAbs: number } => item !== null)
      .sort((a, b) => b.maxAbs - a.maxAbs);
  }, [departments, members]);

  const prayedCount = useMemo(() => prayers.filter((p) => p.prayed).length, [prayers]);

  const ministryChartData = useMemo(() => {
    return departments.map((d) => ({
      name: d.name.replace('የ', '').replace(' አገልግሎት', '').replace(' ህብረት', ''),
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
        m.badgeCode.toLowerCase().includes(q);
      const matchDept = dirDept === 'all' || m.deptStatus?.[dirDept] === 'approved';
      return matchText && matchDept;
    });
  }, [dirDept, dirSearch, members]);

  const filteredPrayers = useMemo(() => {
    if (prayerFilter === 'all') return prayers;
    return prayers.filter((p) => p.visibility === prayerFilter);
  }, [prayerFilter, prayers]);

  const handleSavePost = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingPost(true);
    try {
      await onPublishPastorPost({
        title: title.trim(),
        verse: verse.trim(),
        body: body.trim(),
        weeklyProgram: weeklyProgram.trim(),
        specialProgram: specialProgram.trim(),
        announcement: announcement.trim(),
        prayer: prayerFocus.trim(),
      });
    } finally {
      setSavingPost(false);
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

  const handleExportMembersCsv = () => {
    exportToCsv(
      `bole-fgbc-members-${new Date().toISOString().slice(0, 10)}.csv`,
      ['መለያ ባጅ', 'ሙሉ ስም', 'ስልክ ቁጥር', 'መኖሪያ ሰፈር', 'የምዝገባ ዓይነት', 'የጸደቁ ህብረቶች'],
      filteredDirectory.map((m) => [
        m.badgeCode,
        m.fullName,
        m.phone,
        m.address,
        m.registrationType,
        departments
          .filter((d) => m.deptStatus?.[d.id] === 'approved')
          .map((d) => d.name)
          .join(' / ') || 'አጠቃላይ ምዕመን',
      ])
    );
    onNotify('የአባላት ዝርዝር በCSV ወርዷል!');
  };

  return (
    <div className="space-y-6">
      {/* 4-COLUMN REAL-DATA KPI STRIP */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <button
          type="button"
          onClick={() => setDirectoryOpen(true)}
          className="text-left bg-[#002347] text-white rounded-2xl p-5 hover:bg-[#003163] transition-colors group"
        >
          <div className="flex items-center justify-between text-xs text-blue-200 mb-2">
            <span>የተመዘገቡ አባላት</span>
            <ArrowUpRight className="w-4 h-4 text-blue-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" />
          </div>
          <p className="text-3xl font-bold">
            <AnimatedCounter value={members.length} duration={1000} />
          </p>
          <p className="text-xs text-blue-200 mt-1.5">ዝርዝር ክፈት እና ቀጥታ መልዕክት ላክ</p>
        </button>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 mb-2">
            <span>የቤተክርስቲያን ህብረቶች</span>
            <Users className="w-4 h-4 text-[#0066B3] dark:text-blue-400" />
          </div>
          <p className="text-3xl font-bold text-slate-900 dark:text-slate-100">
            <AnimatedCounter value={departments.length} duration={800} />
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5">
            በመሪ ፈቃድ የተደራጁ ዘርፎች
          </p>
        </div>

        <button
          type="button"
          onClick={() => setMissingOpen(true)}
          className="text-left bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-[#D84374] dark:hover:border-pink-500 rounded-2xl p-5 transition-colors group"
        >
          <div className="flex items-center justify-between text-xs text-[#D84374] font-semibold mb-2">
            <span>የጠፉ አባላት (3+ ቀሪ)</span>
            <ArrowUpRight className="w-4 h-4 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" />
          </div>
          <p className="text-3xl font-bold text-[#D84374]">
            <AnimatedCounter value={missingMembers.length} duration={950} />
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5">
            ከሁሉም ዘርፎች 3+ ጊዜ የቀሩ ክትትል
          </p>
        </button>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 mb-2">
            <span>የጸሎት ርዕሶች</span>
            <Heart className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
          </div>
          <p className="text-3xl font-bold text-slate-900 dark:text-slate-100">
            <AnimatedCounter value={prayers.length} duration={950} />
          </p>
          <p className="text-xs text-emerald-700 dark:text-emerald-400 font-medium mt-1.5">
            <AnimatedCounter value={prayedCount} duration={900} />{' '}
            <span>ተጸልዮባቸዋል</span>
          </p>
        </div>
      </div>

      {/* INTERACTIVE ANALYTICS CHARTS */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                የህብረቶች አባላት ስርጭት
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                የጸደቁ እና ፈቃድ የሚጠብቁ አባላት በየዘርፉ
              </p>
            </div>
          </div>
          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={ministryChartData} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" opacity={0.45} />
                <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                <Tooltip
                  contentStyle={{
                    borderRadius: '10px',
                    border: '1px solid #cbd5e1',
                    fontSize: '12px',
                  }}
                />
                <Bar dataKey="የጸደቁ" fill="#0066B3" radius={[6, 6, 0, 0]} />
                <Bar dataKey="በመጠባበቅ" fill="#D97706" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                የፕሮግራሞች መገኘት ሪፖርት (Attendance Trend)
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                በቅርብ ጊዜ የተመዘገቡ የተገኙ እና የቀሩ አባላት ብዛት
              </p>
            </div>
          </div>
          {attendanceChartData.length === 0 ? (
            <div className="h-56 flex items-center justify-center text-xs text-slate-500 dark:text-slate-400 border border-dashed border-slate-200 dark:border-slate-800 rounded-xl">
              የህብረት መሪዎች መገኘት ሲመዘግቡ የግራፍ ሪፖርቱ እዚህ ይታያል።
            </div>
          ) : (
            <div className="h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={attendanceChartData} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" opacity={0.45} />
                  <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                  <Tooltip
                    contentStyle={{
                      borderRadius: '10px',
                      border: '1px solid #cbd5e1',
                      fontSize: '12px',
                    }}
                  />
                  <Bar dataKey="የተገኙ" fill="#16A34A" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="የቀሩ" fill="#D84374" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>
      </div>

      {/* MAIN TWO-COLUMN MANAGEMENT AREA */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-8 space-y-6">
          {/* Pastor Daily Word Publisher */}
          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                  <PenLine className="w-4 h-4 text-[#0066B3] dark:text-blue-400" />
                  የዕለት መልዕክት፣ የጸሎት ርዕሶች እና ፕሮግራሞች መመዝገቢያ
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  እዚህ የሚያጋሩት መልዕክት ወዲያውኑ ለሁሉም ምዕመናን ይደርሳል
                </p>
              </div>
              <button
                type="button"
                onClick={onOpenPrintSheet}
                className="px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
              >
                <Printer className="w-3.5 h-3.5 text-[#0066B3] dark:text-blue-400" />
                የህትመት ወረቀት (Print)
              </button>
            </div>

            <form onSubmit={handleSavePost} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    የመልዕክቱ ርዕስ
                  </label>
                  <input
                    type="text"
                    required
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    የመጽሐፍ ቅዱስ ጥቅስ
                  </label>
                  <input
                    type="text"
                    required
                    value={verse}
                    onChange={(e) => setVerse(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  የዕለቱ ቃል መልዕክት
                </label>
                <textarea
                  rows={3}
                  required
                  value={body}
                  onChange={(e) => setBody(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100 leading-relaxed"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    የሳምንቱ ፕሮግራሞች
                  </label>
                  <input
                    type="text"
                    value={weeklyProgram}
                    onChange={(e) => setWeeklyProgram(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    ልዩ ፕሮግራሞች
                  </label>
                  <input
                    type="text"
                    value={specialProgram}
                    onChange={(e) => setSpecialProgram(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    አጠቃላይ የቤተክርስቲያን ማስታወቂያ
                  </label>
                  <input
                    type="text"
                    value={announcement}
                    onChange={(e) => setAnnouncement(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    የሳምንቱ የጸሎት ርዕስ
                  </label>
                  <input
                    type="text"
                    value={prayerFocus}
                    onChange={(e) => setPrayerFocus(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>

              <div className="flex justify-end pt-2">
                <button
                  type="submit"
                  disabled={savingPost}
                  className="px-5 py-2.5 rounded-lg bg-[#0066B3] hover:bg-[#003B6F] disabled:opacity-60 text-white text-xs font-semibold transition-colors whitespace-nowrap"
                >
                  {savingPost ? 'በማጋራት ላይ...' : 'ለሁሉም ምዕመናን አጋራ'}
                </button>
              </div>
            </form>
          </section>

          {/* Department Leaders Assignment & Access PIN Control */}
          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-4">
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <KeyRound className="w-4 h-4 text-[#D84374]" />
                የህብረት መሪዎች የተፈቀደ ኢሜይል እና መለያ ኮድ ቁጥጥር
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                እያንዳንዱ የህብረት መሪ የሚገባበትን ስም፣ ኢሜይል እና ልዩ ኮድ (PIN) እዚህ ያስተካክሉ
              </p>
            </div>

            <div className="divide-y divide-slate-200 dark:divide-slate-800">
              {departments.map((d) => {
                const draft = leaderDrafts[d.id] || { leader: d.leader, email: '', code: '' };
                return (
                  <div
                    key={d.id}
                    className="py-4 first:pt-1 last:pb-0 grid grid-cols-1 md:grid-cols-12 gap-3 items-end"
                  >
                    <div className="md:col-span-4">
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        {d.name}
                      </label>
                      <input
                        type="text"
                        value={draft.leader}
                        onChange={(e) =>
                          setLeaderDrafts((prev) => ({
                            ...prev,
                            [d.id]: { ...draft, leader: e.target.value },
                          }))
                        }
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100"
                      />
                    </div>
                    <div className="md:col-span-4">
                      <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
                        የተፈቀደ ኢሜይል
                      </label>
                      <input
                        type="email"
                        value={draft.email}
                        onChange={(e) =>
                          setLeaderDrafts((prev) => ({
                            ...prev,
                            [d.id]: { ...draft, email: e.target.value },
                          }))
                        }
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-mono-num text-slate-900 dark:text-slate-100"
                      />
                    </div>
                    <div className="md:col-span-2">
                      <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
                        ኮድ (PIN)
                      </label>
                      <input
                        type="text"
                        value={draft.code}
                        onChange={(e) =>
                          setLeaderDrafts((prev) => ({
                            ...prev,
                            [d.id]: { ...draft, code: e.target.value.toUpperCase() },
                          }))
                        }
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-mono-num font-bold uppercase text-slate-900 dark:text-slate-100"
                      />
                    </div>
                    <div className="md:col-span-2">
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateDepartmentControl(d.id, draft.leader, draft.email, draft.code)
                        }
                        className="w-full py-2 px-3 rounded-lg bg-[#0066B3] hover:bg-[#003B6F] text-white text-xs font-semibold transition-colors whitespace-nowrap"
                      >
                        አዘምን
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        </div>

        {/* RIGHT COLUMN (4 COLS): REAL-TIME PRAYER REQUESTS & DIRECTORY SHORTCUT */}
        <div className="lg:col-span-4 space-y-6">
          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <Heart className="w-4 h-4 text-[#D84374]" />
                የመጡ የጸሎት ርዕሶች
              </h3>
              <div className="flex items-center gap-1 p-0.5 bg-slate-100 dark:bg-slate-800 rounded-lg">
                {(['all', 'pastor', 'public'] as const).map((tab) => (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setPrayerFilter(tab)}
                    className={`px-2 py-1 text-[11px] font-medium rounded-md transition-colors whitespace-nowrap ${
                      prayerFilter === tab
                        ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-sm'
                        : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    {tab === 'all' ? 'ሁሉም' : tab === 'pastor' ? 'ሚስጥር' : 'የጋራ'}
                  </button>
                ))}
              </div>
            </div>

            {filteredPrayers.length === 0 ? (
              <p className="py-6 text-center text-xs text-slate-500 dark:text-slate-400">
                እስካሁን የተላከ የጸሎት ርዕስ የለም።
              </p>
            ) : (
              <div className="divide-y divide-slate-200 dark:divide-slate-800 max-h-[28rem] overflow-y-auto">
                {filteredPrayers.map((p) => (
                  <div key={p.id} className="py-3 first:pt-0 last:pb-0 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                        <span className="font-semibold text-slate-900 dark:text-slate-100">
                          {p.sender}
                        </span>
                        <span className="mx-1.5">·</span>
                        <span className={p.visibility === 'pastor' ? 'text-[#D84374] font-medium' : ''}>
                          {p.visibility === 'pastor' ? 'ለመጋቢው ብቻ' : 'ለሁሉም'}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => onTogglePrayerPrayed(p)}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 ${
                          p.prayed
                            ? 'bg-emerald-600 text-white'
                            : 'border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                        }`}
                      >
                        {p.prayed ? 'ተጸልዮበታል ✓' : 'ጸልይለት'}
                      </button>
                    </div>
                    <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                      {p.text}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-3">
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              የአባላት መዝገብ እና ቀጥታ መልዕክት
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              በስልክ እና በጽህፈት ቤት የተመዘገቡትን አባላት በስም፣ በስልክ፣ በሰፈርና በዘርፍ ፈልገው የእረኝነት መልዕክት ይላኩ።
            </p>
            <button
              type="button"
              onClick={() => setDirectoryOpen(true)}
              className="w-full py-2.5 px-4 rounded-lg bg-slate-900 hover:bg-slate-800 dark:bg-slate-100 dark:hover:bg-white dark:text-slate-900 text-white text-xs font-semibold inline-flex items-center justify-center gap-2 transition-colors"
            >
              <Search className="w-3.5 h-3.5" />
              የአባላት ዝርዝር እና መልዕክት ክፈት
            </button>
          </section>
        </div>
      </div>

      {/* ALL-MEMBERS DIRECTORY & DIRECT MESSAGING MODAL */}
      {directoryOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setDirectoryOpen(false);
              setDmTarget(null);
            }
          }}
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-4xl w-full max-h-[88vh] flex flex-col overflow-hidden shadow-2xl">
            <div className="bg-[#002347] px-6 py-4 text-white flex items-center justify-between gap-4">
              <div>
                <h3 className="text-base font-bold">
                  የሁሉም የቦሌ አጥብያ አባላት ዝርዝር ({filteredDirectory.length})
                </h3>
                <p className="text-xs text-blue-200 mt-0.5">
                  በስም፣ በስልክ፣ በሰፈር ወይም በዘርፍ ፈልገው ቀጥታ መልዕክት ይላኩ
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleExportMembersCsv}
                  className="px-3 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" />
                  CSV አውርድ
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setDirectoryOpen(false);
                    setDmTarget(null);
                  }}
                  className="p-2 rounded-lg text-blue-200 hover:text-white hover:bg-white/10"
                  aria-label="ዝጋ"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="p-4 border-b border-slate-200 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2 relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={dirSearch}
                  onChange={(e) => setDirSearch(e.target.value)}
                  placeholder="በስም፣ በስልክ ቁጥር፣ በሰፈር ወይም በባጅ መለያ ይፈልጉ..."
                  className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100"
                />
              </div>
              <select
                value={dirDept}
                onChange={(e) => setDirDept(e.target.value as DeptId | 'all')}
                className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-medium text-slate-900 dark:text-slate-100"
              >
                <option value="all">ሁሉም ዘርፎች</option>
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            </div>

            {dmTarget && (
              <form
                onSubmit={handleSendDm}
                className="p-4 bg-rose-50 dark:bg-rose-950/30 border-b border-rose-200 dark:border-rose-900/60 flex flex-col sm:flex-row items-center gap-2.5"
              >
                <span className="text-xs font-bold text-[#D84374] shrink-0">
                  ለ {dmTarget.fullName}:
                </span>
                <input
                  type="text"
                  required
                  value={dmText}
                  onChange={(e) => setDmText(e.target.value)}
                  placeholder="ለዚህ አባል በቀጥታ የሚደርስ የእረኝነት መልዕክት ይጻፉ..."
                  className="flex-1 w-full px-3 py-2 rounded-lg border border-rose-300 dark:border-rose-800 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100"
                />
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="submit"
                    disabled={sendingDm}
                    className="px-4 py-2 rounded-lg bg-[#D84374] hover:bg-[#BE185D] text-white text-xs font-semibold whitespace-nowrap"
                  >
                    {sendingDm ? 'በመላክ ላይ...' : 'ላክ'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setDmTarget(null)}
                    className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-600 dark:text-slate-300"
                  >
                    ዝጋ
                  </button>
                </div>
              </form>
            )}

            <div className="p-4 overflow-y-auto flex-1">
              {filteredDirectory.length === 0 ? (
                <p className="py-10 text-center text-xs text-slate-500 dark:text-slate-400">
                  በዚህ ፍለጋ የተገኘ አባል የለም።
                </p>
              ) : (
                <div className="divide-y divide-slate-200 dark:divide-slate-800">
                  {filteredDirectory.map((m) => {
                    const approvedNames = departments
                      .filter((d) => m.deptStatus?.[d.id] === 'approved')
                      .map((d) => d.name)
                      .join(' / ');
                    return (
                      <div
                        key={m.id}
                        className="py-3 flex flex-wrap items-center justify-between gap-3"
                      >
                        <div className="space-y-0.5 min-w-0">
                          <div className="flex flex-wrap items-center gap-2 text-xs">
                            <span className="font-bold text-slate-900 dark:text-slate-100">
                              {m.fullName}
                            </span>
                            <span className="text-slate-400">·</span>
                            <span className="font-mono-num text-slate-600 dark:text-slate-300">
                              {m.phone}
                            </span>
                            <span className="text-slate-400">·</span>
                            <span className="text-slate-500 dark:text-slate-400">{m.address}</span>
                            <span className="text-slate-400">·</span>
                            <span className="font-mono-num text-[#0066B3] dark:text-blue-400">
                              {m.badgeCode}
                            </span>
                          </div>
                          <p className="text-xs text-slate-500 dark:text-slate-400">
                            {m.registrationType} · ዘርፍ፡ {approvedNames || 'አጠቃላይ ምዕመን'}
                          </p>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => onOpenBadge(m)}
                            className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1 whitespace-nowrap"
                          >
                            <QrCode className="w-3.5 h-3.5" />
                            ባጅ
                          </button>
                          <button
                            type="button"
                            onClick={() => setDmTarget(m)}
                            className="px-3 py-1.5 rounded-lg bg-[#0066B3] hover:bg-[#003B6F] text-white text-xs font-semibold inline-flex items-center gap-1 whitespace-nowrap"
                          >
                            <Send className="w-3.5 h-3.5" />
                            መልዕክት ላክ
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* 3+ ABSENCES (MISSING MEMBERS) MODAL */}
      {missingOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setMissingOpen(false);
          }}
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-2xl w-full max-h-[85vh] flex flex-col overflow-hidden shadow-2xl">
            <div className="bg-[#9F1239] px-6 py-4 text-white flex items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <UserX className="w-5 h-5 text-pink-200 shrink-0" />
                <div>
                  <h3 className="text-base font-bold">
                    ከ3 ጊዜ በላይ የቀሩ (የጠፉ አባላት) ክትትል ({missingMembers.length})
                  </h3>
                  <p className="text-xs text-pink-200 mt-0.5">
                    ከሁሉም ዘርፎች 3 እና ከዚያ በላይ ፕሮግራሞች የቀሩ አባላት
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setMissingOpen(false)}
                className="p-2 rounded-lg text-pink-200 hover:text-white hover:bg-white/10"
                aria-label="ዝጋ"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto flex-1">
              {missingMembers.length === 0 ? (
                <p className="py-10 text-center text-xs text-slate-500 dark:text-slate-400">
                  እስካሁን ከ3 ጊዜ በላይ የቀረ (የጠፋ) አባል የለም።
                </p>
              ) : (
                <div className="divide-y divide-slate-200 dark:divide-slate-800">
                  {missingMembers.map(({ member, flagged, maxAbs }) => (
                    <div
                      key={member.id}
                      className="py-3.5 first:pt-0 last:pb-0 flex flex-wrap items-center justify-between gap-3"
                    >
                      <div className="space-y-1">
                        <div className="flex items-center gap-2 text-sm">
                          <span className="font-bold text-slate-900 dark:text-slate-100">
                            {member.fullName}
                          </span>
                          <span className="text-slate-400">·</span>
                          <span className="text-xs font-bold text-[#D84374] font-mono-num">
                            {maxAbs} ጊዜ ቀርተዋል
                          </span>
                        </div>
                        <p className="text-xs text-slate-600 dark:text-slate-400">
                          ስልክ፡ <span className="font-mono-num font-semibold">{member.phone}</span> ·{' '}
                          {member.address}
                        </p>
                        <p className="text-xs font-medium text-rose-700 dark:text-rose-400">
                          የቀሩበት ዘርፍ፡ {flagged.join(' · ')}
                        </p>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <a
                          href={`tel:${member.phone}`}
                          className="px-3.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-900 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
                        >
                          <PhoneCall className="w-3.5 h-3.5" />
                          ደውል
                        </a>
                        <button
                          type="button"
                          onClick={() => {
                            setMissingOpen(false);
                            setDirectoryOpen(true);
                            setDmTarget(member);
                          }}
                          className="px-3.5 py-2 rounded-lg bg-[#0066B3] hover:bg-[#003B6F] text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
                        >
                          <Send className="w-3.5 h-3.5" />
                          መልዕክት
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
