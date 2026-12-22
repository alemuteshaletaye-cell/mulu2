import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  ClipboardCheck,
  Download,
  FileText,
  Heart,
  LogOut,
  PhoneCall,
  QrCode,
  Send,
  ShieldCheck,
  UserCheck,
  UserX,
  X,
} from 'lucide-react';
import {
  AttendanceRecord,
  Department,
  DepartmentMessage,
  DepartmentSecret,
  DeptId,
  Member,
  MinistryReport,
  PrayerRequest,
  VALIDATION_LIMITS,
  formatTimestamp,
} from '../types';
import { exportToCsv } from '../utils/exportCsv';
import { AnimatedCounter } from './AnimatedCounter';

interface LeaderPortalProps {
  isSuperAdmin: boolean;
  userEmail: string;
  departments: Department[];
  departmentSecrets: Record<DeptId, DepartmentSecret>;
  deptMessages: Record<DeptId, DepartmentMessage[]>;
  members: Member[];
  prayers: PrayerRequest[];
  attendanceRecords: AttendanceRecord[];
  ministryReports: MinistryReport[];
  onDecideMemberJoin: (member: Member, deptId: DeptId, decision: 'approved' | 'none') => Promise<void>;
  onSendDepartmentMessage: (deptId: DeptId, title: string, eventTime: string, body: string) => Promise<void>;
  onSaveAttendance: (
    deptId: DeptId,
    eventName: string,
    eventDate: string,
    presentMemberIds: string[],
    absentMembers: Member[]
  ) => Promise<void>;
  onSubmitMinistryReport: (payload: {
    deptId: DeptId;
    deptName: string;
    leaderName: string;
    title: string;
    summary: string;
    attendanceAvg: number;
    needs: string;
  }) => Promise<void>;
  onNotify: (msg: string, isError?: boolean) => void;
}

export const LeaderPortal: React.FC<LeaderPortalProps> = ({
  isSuperAdmin,
  userEmail,
  departments,
  departmentSecrets,
  deptMessages,
  members,
  prayers,
  attendanceRecords,
  ministryReports,
  onDecideMemberJoin,
  onSendDepartmentMessage,
  onSaveAttendance,
  onSubmitMinistryReport,
  onNotify,
}) => {
  const [selectedDeptId, setSelectedDeptId] = useState<DeptId>('choir');
  const [enteredCode, setEnteredCode] = useState('');
  const [activeDeptId, setActiveDeptId] = useState<DeptId | null>(null);

  // Message composer
  const [msgTitle, setMsgTitle] = useState('');
  const [msgTime, setMsgTime] = useState('');
  const [msgBody, setMsgBody] = useState('');
  const [sendingMsg, setSendingMsg] = useState(false);

  // Attendance recorder
  const [eventName, setEventName] = useState('');
  const [eventDate, setEventDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [quickScanInput, setQuickScanInput] = useState('');
  const [presentMap, setPresentMap] = useState<Record<string, boolean>>({});
  const [savingAttendance, setSavingAttendance] = useState(false);

  // Structured Ministry Report to Senior Pastor
  const [repTitle, setRepTitle] = useState('');
  const [repSummary, setRepSummary] = useState('');
  const [repAvg, setRepAvg] = useState('');
  const [repNeeds, setRepNeeds] = useState('');
  const [submittingReport, setSubmittingReport] = useState(false);

  // Missing modal
  const [missingModalOpen, setMissingModalOpen] = useState(false);

  const fellowships = useMemo(
    () => departments.filter((d) => d.category !== 'education'),
    [departments]
  );
  const educationDepts = useMemo(
    () => departments.filter((d) => d.category === 'education'),
    [departments]
  );

  const activeDept = useMemo(
    () => departments.find((d) => d.id === activeDeptId) || null,
    [activeDeptId, departments]
  );

  const approvedDeptMembers = useMemo(() => {
    if (!activeDeptId) return [];
    return members.filter((m) => m.deptStatus?.[activeDeptId] === 'approved');
  }, [activeDeptId, members]);

  const pendingDeptMembers = useMemo(() => {
    if (!activeDeptId) return [];
    return members.filter((m) => m.deptStatus?.[activeDeptId] === 'pending');
  }, [activeDeptId, members]);

  useEffect(() => {
    setPresentMap((prev) => {
      const next: Record<string, boolean> = {};
      approvedDeptMembers.forEach((m) => {
        next[m.id] = prev[m.id] !== undefined ? prev[m.id] : true;
      });
      return next;
    });
  }, [approvedDeptMembers]);

  const deptMissingMembers = useMemo(() => {
    if (!activeDeptId) return [];
    return approvedDeptMembers
      .filter((m) => Number(m.absences?.[activeDeptId] || 0) >= 3)
      .sort(
        (a, b) => Number(b.absences?.[activeDeptId] || 0) - Number(a.absences?.[activeDeptId] || 0)
      );
  }, [activeDeptId, approvedDeptMembers]);

  const deptPrayers = useMemo(() => {
    if (!activeDeptId) return [];
    return prayers.filter((p) => (p.memberDepts || []).includes(activeDeptId));
  }, [activeDeptId, prayers]);

  const deptAttendanceLogs = useMemo(() => {
    if (!activeDeptId) return [];
    return attendanceRecords.filter((r) => r.deptId === activeDeptId);
  }, [activeDeptId, attendanceRecords]);

  const myDeptReports = useMemo(() => {
    if (!activeDeptId) return [];
    return ministryReports.filter((r) => r.deptId === activeDeptId);
  }, [activeDeptId, ministryReports]);

  const handleLeaderLogin = (e: React.FormEvent) => {
    e.preventDefault();
    const secret = departmentSecrets[selectedDeptId];
    const normalizedInput = enteredCode.trim().toUpperCase();
    const expectedCode = (secret?.accessCode || '').toUpperCase();
    const expectedEmail = (secret?.leaderEmail || '').toLowerCase();

    if (!isSuperAdmin && expectedEmail && expectedEmail !== userEmail.toLowerCase()) {
      onNotify(`ይህ ኢሜይል (${userEmail}) ለዚህ ዘርፍ መሪነት አልተመደበም።`, true);
      return;
    }

    if (normalizedInput !== expectedCode) {
      onNotify('የተሳሳተ የመለያ ኮድ (PIN) ነው!', true);
      return;
    }

    setActiveDeptId(selectedDeptId);
    setEnteredCode('');
    const deptName = departments.find((d) => d.id === selectedDeptId)?.name || selectedDeptId;
    onNotify(`ወደ ${deptName} የመሪ ዳሽቦርድ ገብተዋል።`);
  };

  const handleQuickQrCheckIn = (e: React.FormEvent) => {
    e.preventDefault();
    const raw = quickScanInput.trim();
    if (!raw) return;

    let searchToken = raw.toUpperCase();
    try {
      const parsed = JSON.parse(raw);
      if (parsed?.badge) searchToken = String(parsed.badge).toUpperCase();
    } catch {
      // Raw badge ID or phone number entered
    }

    const matched = approvedDeptMembers.find(
      (m) =>
        m.badgeCode.toUpperCase() === searchToken ||
        m.phone === raw ||
        m.fullName.toLowerCase().includes(raw.toLowerCase())
    );

    if (!matched) {
      onNotify(`"${raw}" በዚህ ዘርፍ የጸደቁ አባላት ውስጥ አልተገኘም።`, true);
      return;
    }

    setPresentMap((prev) => ({ ...prev, [matched.id]: true }));
    setQuickScanInput('');
    onNotify(`${matched.fullName} (${matched.badgeCode}) ተገኝተዋል ተብለው ተመዝግበዋል ✓`);
  };

  const handleSaveAttendanceClick = async () => {
    if (!activeDeptId) return;
    if (approvedDeptMembers.length === 0) {
      onNotify('በዚህ ዘርፍ ውስጥ የጸደቁ አባላት የሉም።', true);
      return;
    }
    const presentIds: string[] = [];
    const absentMembers: Member[] = [];
    approvedDeptMembers.forEach((m) => {
      if (presentMap[m.id] ?? true) presentIds.push(m.id);
      else absentMembers.push(m);
    });

    setSavingAttendance(true);
    try {
      await onSaveAttendance(
        activeDeptId,
        eventName.trim() || 'የዘርፉ መደበኛ ፕሮግራም',
        eventDate,
        presentIds,
        absentMembers
      );
      setEventName('');
    } finally {
      setSavingAttendance(false);
    }
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeDeptId) return;
    setSendingMsg(true);
    try {
      await onSendDepartmentMessage(activeDeptId, msgTitle.trim(), msgTime.trim(), msgBody.trim());
      setMsgTitle('');
      setMsgTime('');
      setMsgBody('');
    } finally {
      setSendingMsg(false);
    }
  };

  const handleSubmitReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeDept) return;
    setSubmittingReport(true);
    try {
      await onSubmitMinistryReport({
        deptId: activeDept.id,
        deptName: activeDept.name,
        leaderName: activeDept.leader,
        title: repTitle.trim().slice(0, VALIDATION_LIMITS.reportTitleMax),
        summary: repSummary.trim().slice(0, VALIDATION_LIMITS.reportSummaryMax),
        attendanceAvg: Math.max(0, Math.floor(Number(repAvg || approvedDeptMembers.length))),
        needs: repNeeds.trim(),
      });
      setRepTitle('');
      setRepSummary('');
      setRepAvg('');
      setRepNeeds('');
    } finally {
      setSubmittingReport(false);
    }
  };

  const handleExportAttendanceCsv = () => {
    if (!activeDept) return;
    exportToCsv(
      `attendance-${activeDept.id}-${new Date().toISOString().slice(0, 10)}.csv`,
      ['ፕሮግራም', 'ቀን', 'የተገኙ', 'የቀሩ'],
      deptAttendanceLogs.map((r) => [r.eventName, r.eventDate, r.presentCount, r.absentCount])
    );
    onNotify('የመገኘት ሪፖርት በCSV ወርዷል!');
  };

  // ================= LEADER ACCESS GATE =================
  if (!activeDeptId || !activeDept) {
    return (
      <div className="max-w-md mx-auto py-4">
        <div className="glass-panel rounded-3xl overflow-hidden">
          <div className="glass-hero-banner p-6 text-white text-center border-b border-white/15">
            <div className="w-12 h-12 rounded-[24px] bg-white/12 border border-white/20 flex items-center justify-center mx-auto mb-3">
              <ShieldCheck className="w-6 h-6 text-[#8ef0d6]" />
            </div>
            <h2 className="text-lg font-bold">የህብረት እና ትምህርት ዘርፍ መሪዎች መግቢያ</h2>
            <p className="text-xs text-white/80 mt-1">
              ከ10ሩ ዘርፎች የሚያስተዳድሩትን ይምረጡ እና በመጋቢው የተሰጠዎትን ልዩ ኮድ (PIN) ያስገቡ
            </p>
          </div>

          <form onSubmit={handleLeaderLogin} className="p-6 space-y-4">
            <div>
              <label className="block text-xs font-semibold text-white/80 mb-1.5">
                የሚያስተዳድሩት ዘርፍ (10 ዘርፎች)
              </label>
              <select
                value={selectedDeptId}
                onChange={(e) => setSelectedDeptId(e.target.value as DeptId)}
                className="w-full min-h-[46px] px-3.5 py-2.5 rounded-xl ecms-input text-base sm:text-xs"
              >
                <optgroup label="የህብረት ዘርፎች (7)">
                  {fellowships.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name} — {d.leader}
                    </option>
                  ))}
                </optgroup>
                <optgroup label="የትምህርት ዘርፎች (3)">
                  {educationDepts.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name} — {d.leader}
                    </option>
                  ))}
                </optgroup>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-white/80 mb-1.5">
                የዘርፉ መግቢያ ኮድ (Access PIN)
              </label>
              <input
                type="password"
                required
                value={enteredCode}
                onChange={(e) => setEnteredCode(e.target.value)}
                placeholder="ለምሳሌ CH-606"
                className="w-full min-h-[46px] px-3.5 py-2.5 rounded-xl ecms-input text-base sm:text-sm font-mono-num uppercase"
              />
            </div>

            <button
              type="submit"
              className="w-full min-h-[46px] py-2.5 rounded-xl spatial-mint-btn text-xs font-semibold transition-colors"
            >
              ወደ ዘርፍ መሪ ዳሽቦርድ ግባ
            </button>

            {isSuperAdmin && (
              <div className="pt-3 border-t border-white/12 space-y-2">
                <p className="text-[11px] font-semibold text-white/62">
                  የዋና መጋቢ ፈጣን መግቢያ (Direct Admin Access)
                </p>
                <button
                  type="button"
                  onClick={() => setActiveDeptId(selectedDeptId)}
                  className="w-full min-h-[44px] py-2 rounded-xl border border-white/14 hover:bg-white/12 text-xs font-semibold text-white/95"
                >
                  የተመረጠውን ዘርፍ በቀጥታ ክፈት
                </button>
              </div>
            )}
          </form>
        </div>
      </div>
    );
  }

  const messages = deptMessages[activeDeptId] || [];

  return (
    <div className="space-y-6">
      {/* HEADER BAR WITH ANIMATED COUNTERS */}
      <div className="glass-hero-banner text-white rounded-3xl p-5 sm:p-6 flex flex-wrap items-center justify-between gap-4 border border-white/15 shadow-lg">
        <div>
          <p className="text-xs text-[#8ef0d6] font-medium">
            {activeDept.category === 'education' ? 'የትምህርት ዘርፍ ዳሽቦርድ' : 'የህብረት ዘርፍ ዳሽቦርድ'} ·{' '}
            {activeDept.leader}
          </p>
          <h2 className="text-xl font-bold mt-0.5">{activeDept.name}</h2>
        </div>

        <div className="flex flex-wrap items-center gap-4">
          <div className="text-center">
            <p className="text-[11px] text-[#e3fbb0]">የጸደቁ</p>
            <p className="text-xl font-bold tabular-nums">
              <AnimatedCounter value={approvedDeptMembers.length} duration={700} />
            </p>
          </div>
          <div className="text-center">
            <p className="text-[11px] text-amber-200">በመጠባበቅ</p>
            <p className="text-xl font-bold text-amber-300 tabular-nums">
              <AnimatedCounter value={pendingDeptMembers.length} duration={700} />
            </p>
          </div>
          <button
            type="button"
            onClick={() => setMissingModalOpen(true)}
            className="min-h-[42px] px-3.5 py-2 rounded-xl bg-rose-500/20 hover:bg-rose-500/30 border border-rose-400/30 text-xs font-semibold text-rose-100 inline-flex items-center gap-1.5"
          >
            <UserX className="w-3.5 h-3.5" />
            የቀሩ (<AnimatedCounter value={deptMissingMembers.length} duration={650} />)
          </button>
          <button
            type="button"
            onClick={() => setActiveDeptId(null)}
            className="min-h-[42px] px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <LogOut className="w-3.5 h-3.5" />
            ዘርፍ ቀይር
          </button>
        </div>
      </div>

      {/* ROW 1: PENDING JOIN REQUESTS + PRIVATE MINISTRY ANNOUNCEMENTS */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-5 glass-panel rounded-3xl p-5 sm:p-6 space-y-4">
          <h3 className="text-sm font-bold text-white flex items-center gap-2">
            <UserCheck className="w-4 h-4 text-[#8ef0d6]" />
            የመቀላቀል ጥያቄዎች ({pendingDeptMembers.length})
          </h3>
          {pendingDeptMembers.length === 0 ? (
            <p className="py-8 text-center text-xs text-white/62">
              አዲስ የመቀላቀል ጥያቄ የለም።
            </p>
          ) : (
            <div className="space-y-2.5">
              {pendingDeptMembers.map((m) => (
                <div
                  key={m.id}
                  className="p-3.5 rounded-xl bg-white/[0.07] border border-white/14 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-white truncate">
                      {m.fullName}
                    </p>
                    <p className="text-[11px] text-white/60 font-mono-num">
                      {m.badgeCode} · {m.phone}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => onDecideMemberJoin(m, activeDeptId, 'approved')}
                      className="min-h-[40px] px-3 py-1.5 rounded-lg spatial-mint-btn text-xs font-semibold"
                    >
                      አጽድቅ
                    </button>
                    <button
                      type="button"
                      onClick={() => onDecideMemberJoin(m, activeDeptId, 'none')}
                      className="min-h-[40px] px-3 py-1.5 rounded-lg bg-white/12 hover:bg-white/20 text-white text-xs font-semibold"
                    >
                      ውድቅ
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="lg:col-span-7 glass-panel rounded-[24px] p-5 space-y-4">
          <h3 className="text-sm font-bold text-white flex items-center gap-2">
            <Send className="w-4 h-4 text-brand-rose" />
            ለዘርፉ አባላት ልዩ ማስታወቂያ እና መርሐ-ግብር ላክ
          </h3>
          <form onSubmit={handleSendMessage} className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="text"
                required
                value={msgTitle}
                onChange={(e) => setMsgTitle(e.target.value)}
                placeholder="የመልዕክቱ ርዕስ..."
                className="px-3 py-2.5 rounded-xl ecms-input text-base sm:text-xs"
              />
              <input
                type="text"
                value={msgTime}
                onChange={(e) => setMsgTime(e.target.value)}
                placeholder="ቀን / ሰዓት (አማራጭ)"
                className="px-3 py-2.5 rounded-xl ecms-input text-base sm:text-xs"
              />
            </div>
            <textarea
              rows={3}
              required
              value={msgBody}
              onChange={(e) => setMsgBody(e.target.value)}
              placeholder="ለተፈቀደላቸው የዘርፉ አባላት ብቻ የሚታይ መልዕክት ወይም የትምህርት ቁሳቁስ..."
              className="w-full px-3 py-2.5 rounded-xl ecms-input text-base sm:text-xs"
            />
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={sendingMsg}
                className="min-h-[44px] w-full sm:w-auto px-5 py-2 rounded-xl spatial-mint-btn text-xs font-semibold"
              >
                {sendingMsg ? 'በመላክ ላይ...' : 'ለአባላት አሰራጭ'}
              </button>
            </div>
          </form>

          {messages.length > 0 && (
            <div className="pt-3 border-t border-white/12 space-y-2 max-h-44 overflow-y-auto">
              {messages.slice(0, 5).map((m) => (
                <div key={m.id} className="text-xs p-2.5 rounded-lg bg-white/[0.07]">
                  <p className="font-bold text-white">{m.title}</p>
                  <p className="text-white/72 mt-0.5">{m.body}</p>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* ROW 2: ATTENDANCE CHECK-IN + STRUCTURED REPORT TO SENIOR PASTOR */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-7 glass-panel rounded-[24px] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <ClipboardCheck className="w-4 h-4 text-emerald-600" />
              የመገኘት መዝገብ (QR &amp; Manual Check-in)
            </h3>
            <button
              type="button"
              onClick={handleExportAttendanceCsv}
              className="px-3 py-1 rounded-lg border border-white/20 text-xs font-semibold inline-flex items-center gap-1"
            >
              <Download className="w-3.5 h-3.5" />
              CSV
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              type="text"
              value={eventName}
              onChange={(e) => setEventName(e.target.value)}
              placeholder="የፕሮግራሙ ስም (ምሳሌ: የቅዳሜ ልምምድ)"
              className="px-3 py-2.5 rounded-xl ecms-input text-base sm:text-xs"
            />
            <input
              type="date"
              value={eventDate}
              onChange={(e) => setEventDate(e.target.value)}
              className="px-3 py-2.5 rounded-xl ecms-input text-base sm:text-xs font-mono-num"
            />
          </div>

          <form onSubmit={handleQuickQrCheckIn} className="flex flex-col sm:flex-row gap-2">
            <div className="relative flex-1">
              <QrCode className="w-3.5 h-3.5 text-white/55 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={quickScanInput}
                onChange={(e) => setQuickScanInput(e.target.value)}
                placeholder="QR ስካን ወይም የባጅ ቁጥር (FGBC-OFF-...) ያስገቡ..."
                className="w-full pl-8 pr-3 py-2.5 rounded-xl ecms-input text-base sm:text-xs font-mono-num"
              />
            </div>
            <button
              type="submit"
              className="min-h-[44px] px-4 py-2 rounded-xl spatial-mint-btn text-xs font-semibold whitespace-nowrap transition-colors"
            >
              ፈጣን ምዝገባ
            </button>
          </form>

          {approvedDeptMembers.length === 0 ? (
            <p className="py-6 text-center text-xs text-white/60">
              በዚህ ዘርፍ ውስጥ የጸደቁ አባላት የሉም።
            </p>
          ) : (
            <div className="space-y-1.5 max-h-52 overflow-y-auto pr-1">
              {approvedDeptMembers.map((m) => (
                <label
                  key={m.id}
                  className="flex items-center justify-between min-h-[44px] p-2.5 rounded-xl bg-white/[0.06] cursor-pointer text-xs"
                >
                  <div className="flex items-center gap-2.5">
                    <input
                      type="checkbox"
                      checked={presentMap[m.id] ?? true}
                      onChange={(e) =>
                        setPresentMap((prev) => ({ ...prev, [m.id]: e.target.checked }))
                      }
                      className="w-4 h-4 rounded text-[#8ef0d6]"
                    />
                    <span className="font-semibold text-white">
                      {m.fullName}
                    </span>
                  </div>
                  <span className="font-mono-num text-[11px] text-white/68">{m.badgeCode}</span>
                </label>
              ))}
            </div>
          )}

          <button
            type="button"
            disabled={savingAttendance || approvedDeptMembers.length === 0}
            onClick={handleSaveAttendanceClick}
            className="w-full min-h-[44px] py-2.5 rounded-xl spatial-mint-btn disabled:opacity-50 text-white text-xs font-semibold"
          >
            {savingAttendance ? 'በመመዝገብ ላይ...' : 'የመገኘት መዝገብ አስቀምጥ'}
          </button>
        </section>

        {/* STRUCTURED REPORT TO SENIOR PASTOR */}
        <section className="lg:col-span-5 glass-panel rounded-[24px] p-5 space-y-4">
          <h3 className="text-sm font-bold text-white flex items-center gap-2">
            <FileText className="w-4 h-4 text-[#8ef0d6]" />
            ለዋና መጋቢው ሪፖርት አቅርብ
          </h3>

          <form onSubmit={handleSubmitReport} className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <input
                type="text"
                required
                value={repTitle}
                onChange={(e) => setRepTitle(e.target.value)}
                placeholder="የሪፖርቱ ርዕስ (ምሳሌ: ወርሃዊ ሪፖርት)"
                className="sm:col-span-2 px-3 py-2.5 rounded-xl ecms-input text-base sm:text-xs"
              />
              <input
                type="number"
                min={0}
                value={repAvg}
                onChange={(e) => setRepAvg(e.target.value)}
                placeholder="አማካይ ተሳታፊ"
                className="px-3 py-2.5 rounded-xl ecms-input text-base sm:text-xs font-mono-num"
              />
            </div>
            <textarea
              rows={3}
              required
              value={repSummary}
              onChange={(e) => setRepSummary(e.target.value)}
              placeholder="የተከናወኑ ዋና ዋና አገልግሎቶች እና መንፈሳዊ ውጤቶች..."
              className="w-full px-3 py-2.5 rounded-xl ecms-input text-base sm:text-xs"
            />
            <input
              type="text"
              value={repNeeds}
              onChange={(e) => setRepNeeds(e.target.value)}
              placeholder="የጸሎት ርዕስ ወይም የድጋፍ ፍላጎት (አማራጭ)"
              className="w-full px-3 py-2.5 rounded-xl ecms-input text-base sm:text-xs"
            />
            <button
              type="submit"
              disabled={submittingReport}
              className="w-full min-h-[44px] py-2.5 rounded-xl spatial-mint-btn disabled:opacity-60 text-xs font-semibold"
            >
              {submittingReport ? 'በመላክ ላይ...' : 'ሪፖርት ለዋና መጋቢው ላክ'}
            </button>
          </form>

          {myDeptReports.length > 0 && (
            <div className="pt-3 border-t border-white/12 space-y-2 max-h-44 overflow-y-auto">
              {myDeptReports.slice(0, 4).map((r) => (
                <div
                  key={r.id}
                  className="p-2.5 rounded-xl bg-white/[0.07] text-xs space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-white">{r.title}</span>
                    <span
                      className={`text-[11px] font-semibold ${
                        r.acknowledged ? 'text-emerald-600' : 'text-amber-600'
                      }`}
                    >
                      {r.acknowledged ? 'ታይቷል ✓' : 'በመጠባበቅ ላይ'}
                    </span>
                  </div>
                  {r.pastorNote && (
                    <p className="text-[11px] text-[#8ef0d6]">
                      የመጋቢው አስተያየት፡ “{r.pastorNote}”
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}

          {deptPrayers.length > 0 && (
            <div className="pt-3 border-t border-white/12 space-y-1.5">
              <p className="text-xs font-bold text-[#f472b6] flex items-center gap-1.5">
                <Heart className="w-3.5 h-3.5" />
                የዘርፉ አባላት የጸሎት ርዕሶች ({deptPrayers.length})
              </p>
              {deptPrayers.slice(0, 3).map((p) => (
                <p key={p.id} className="text-[11px] text-white/72">
                  • {p.sender}: {p.text}
                </p>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* MISSING MEMBERS MODAL */}
      {missingModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-md flex items-center justify-center p-4">
          <div className="glass-panel rounded-[24px] max-w-lg w-full p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-rose-600 flex items-center gap-2">
                <UserX className="w-4 h-4" />
                3 እና ከዚያ በላይ ጊዜ የቀሩ የ{activeDept.name} አባላት
              </h3>
              <button
                type="button"
                onClick={() => setMissingModalOpen(false)}
                className="p-1 text-white/60 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {deptMissingMembers.length === 0 ? (
              <p className="py-6 text-center text-xs text-white/60">
                3 ጊዜ የቀረ አባል የለም — ሁሉም በጥሩ ሁኔታ ላይ ናቸው!
              </p>
            ) : (
              <div className="space-y-2.5 max-h-80 overflow-y-auto">
                {deptMissingMembers.map((m) => (
                  <div
                    key={m.id}
                    className="p-3 rounded-xl bg-rose-500/12 flex items-center justify-between gap-2 text-xs"
                  >
                    <div>
                      <p className="font-bold text-white">{m.fullName}</p>
                      <p className="text-rose-600 font-medium">
                        {m.absences?.[activeDeptId]} ጊዜ ቀርተዋል · {m.phone}
                      </p>
                    </div>
                    <a
                      href={`tel:${m.phone}`}
                      className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white font-semibold inline-flex items-center gap-1"
                    >
                      <PhoneCall className="w-3.5 h-3.5" />
                      ደውል
                    </a>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
