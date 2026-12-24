import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  ClipboardCheck,
  Download,
  FileText,
  Heart,
  LogOut,
  PhoneCall,
  QrCode,
  Search,
  Send,
  ShieldCheck,
  Trash2,
  UserCheck,
  UserX,
  Users,
  X,
} from 'lucide-react';
import {
  AttendanceRecord,
  Department,
  DepartmentMessage,
  DepartmentRosterEntry,
  DepartmentSecret,
  DeptId,
  Member,
  MinistryReport,
  PrayerRequest,
  VALIDATION_LIMITS,
  formatTimestamp,
} from '../types';
import { exportToCsv } from '../utils/exportCsv';
import { exportToWord } from '../utils/exportWord';
import { AnimatedCounter } from './AnimatedCounter';

interface LeaderMemberView {
  id: string;
  fullName: string;
  status: 'pending' | 'approved' | 'none';
  rosterAbsences: number;
  rosterPresentCount: number;
  lastStatus?: 'present' | 'absent';
  lastAttendedDate?: string;
  phone?: string;
  badgeCode?: string;
  deptStatus?: Member['deptStatus'];
  absences?: Member['absences'];
}

interface LeaderPortalProps {
  isSuperAdmin: boolean;
  isAdminView: boolean;
  userEmail: string;
  assignedDeptIds: DeptId[];
  departments: Department[];
  departmentSecrets: Record<DeptId, DepartmentSecret>;
  deptMessages: Record<DeptId, DepartmentMessage[]>;
  deptRoster: Record<DeptId, DepartmentRosterEntry[]>;
  members: Member[];
  prayers: PrayerRequest[];
  attendanceRecords: AttendanceRecord[];
  ministryReports: MinistryReport[];
  onDecideMemberJoin: (
    target: { id: string; fullName: string; deptStatus?: Member['deptStatus']; absences?: Member['absences'] },
    deptId: DeptId,
    decision: 'approved' | 'none'
  ) => Promise<void>;
  onSendDepartmentMessage: (deptId: DeptId, title: string, eventTime: string, body: string) => Promise<boolean | void>;
  onSaveAttendance: (
    deptId: DeptId,
    eventName: string,
    eventDate: string,
    presentTargets: Array<{
      id: string;
      fullName: string;
      rosterPresentCount?: number;
      rosterAbsences?: number;
    }>,
    absentTargets: Array<{
      id: string;
      fullName: string;
      absences?: Member['absences'];
      rosterAbsences?: number;
      rosterPresentCount?: number;
    }>,
    options?: {
      sendToPastor?: boolean;
      leaderNote?: string;
    }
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
  onSyncRoster?: () => Promise<void>;
  unsyncedRosterCount?: number;
  onNotify: (msg: string, isError?: boolean) => void;
}

export const LeaderPortal: React.FC<LeaderPortalProps> = ({
  isSuperAdmin,
  isAdminView,
  userEmail,
  assignedDeptIds,
  departments,
  departmentSecrets,
  deptMessages,
  deptRoster,
  members,
  prayers,
  attendanceRecords,
  ministryReports,
  onDecideMemberJoin,
  onSendDepartmentMessage,
  onSaveAttendance,
  onSubmitMinistryReport,
  onSyncRoster,
  unsyncedRosterCount = 0,
  onNotify,
}) => {
  const [selectedDeptId, setSelectedDeptId] = useState<DeptId>(assignedDeptIds[0] || 'choir');
  const [activeDeptId, setActiveDeptId] = useState<DeptId | null>(null);
  const [syncingRoster, setSyncingRoster] = useState(false);

  // Message composer
  const [msgTitle, setMsgTitle] = useState('');
  const [msgTime, setMsgTime] = useState('');
  const [msgBody, setMsgBody] = useState('');
  const [sendingMsg, setSendingMsg] = useState(false);
  const [decidingKey, setDecidingKey] = useState<string | null>(null);

  // Attendance recorder
  const [eventName, setEventName] = useState('');
  const [eventDate, setEventDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [quickScanInput, setQuickScanInput] = useState('');
  const [presentMap, setPresentMap] = useState<Record<string, boolean>>({});
  const [sendAttToPastor, setSendAttToPastor] = useState(false);
  const [attLeaderNote, setAttLeaderNote] = useState('');
  const [savingAttendance, setSavingAttendance] = useState(false);

  // Structured Ministry Report to Senior Pastor
  const [repTitle, setRepTitle] = useState('');
  const [repSummary, setRepSummary] = useState('');
  const [repAvg, setRepAvg] = useState('');
  const [repNeeds, setRepNeeds] = useState('');
  const [submittingReport, setSubmittingReport] = useState(false);

  // Modals: Missing + Dedicated Fellowship Roster window
  const [missingModalOpen, setMissingModalOpen] = useState(false);
  const [rosterModalOpen, setRosterModalOpen] = useState(false);
  const [rosterSearch, setRosterSearch] = useState('');
  const [confirmRemoveId, setConfirmRemoveId] = useState<string | null>(null);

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

  // Single source of truth: membership status & absences come STRICTLY from departments/{deptId}/roster
  const activeDeptRoster = useMemo<LeaderMemberView[]>(() => {
    if (!activeDeptId) return [];
    const rosterList = deptRoster[activeDeptId] || [];
    const memberById = new Map<string, Member>();
    if (isAdminView) {
      members.forEach((m) => memberById.set(m.id, m));
    }

    return rosterList
      .filter((r) => r.status === 'approved' || r.status === 'pending')
      .map((r) => {
        const full = memberById.get(r.memberId);
        return {
          id: r.memberId,
          fullName: r.fullName,
          status: r.status,
          rosterAbsences: Number(r.absences || 0),
          rosterPresentCount: Number(r.presentCount || 0),
          lastStatus: r.lastStatus,
          lastAttendedDate: r.lastAttendedDate,
          phone: isAdminView ? full?.phone : undefined,
          badgeCode: isAdminView ? full?.badgeCode : undefined,
        };
      })
      .sort((a, b) => a.fullName.localeCompare(b.fullName));
  }, [activeDeptId, deptRoster, isAdminView, members]);

  const approvedDeptMembers = useMemo(
    () => activeDeptRoster.filter((m) => m.status === 'approved'),
    [activeDeptRoster]
  );

  const pendingDeptMembers = useMemo(
    () => activeDeptRoster.filter((m) => m.status === 'pending'),
    [activeDeptRoster]
  );

  const pendingCountByDept = useMemo(() => {
    const counts: Partial<Record<DeptId, number>> = {};
    departments.forEach((d) => {
      const c = (deptRoster[d.id] || []).filter((r) => r.status === 'pending').length;
      if (c > 0) counts[d.id] = c;
    });
    return counts;
  }, [departments, deptRoster]);

  const deptsWithPending = useMemo(
    () => departments.filter((d) => (pendingCountByDept[d.id] || 0) > 0),
    [departments, pendingCountByDept]
  );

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
      .filter((m) => Number(m.rosterAbsences || 0) >= 3)
      .sort((a, b) => Number(b.rosterAbsences || 0) - Number(a.rosterAbsences || 0));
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

  const allowedDeptIds = useMemo(() => {
    if (isSuperAdmin) return departments.map((d) => d.id);
    const emailLower = userEmail.trim().toLowerCase();
    const fromSecrets = departments
      .filter((d) => {
        const assigned = (departmentSecrets[d.id]?.leaderEmail || '').trim().toLowerCase();
        return Boolean(emailLower && assigned && assigned === emailLower);
      })
      .map((d) => d.id);
    return Array.from(new Set([...assignedDeptIds, ...fromSecrets]));
  }, [assignedDeptIds, departmentSecrets, departments, isSuperAdmin, userEmail]);

  useEffect(() => {
    if (allowedDeptIds.length > 0 && !allowedDeptIds.includes(selectedDeptId)) {
      setSelectedDeptId(allowedDeptIds[0]);
    }
  }, [allowedDeptIds, selectedDeptId]);

  const handleLeaderLogin = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isSuperAdmin && !allowedDeptIds.includes(selectedDeptId)) {
      onNotify(
        `ይህ የFirebase Auth መለያ (${userEmail || 'ያልተገናኘ'}) ለተመረጠው ዘርፍ መሪነት አልተመደበም።`,
        true
      );
      return;
    }

    setActiveDeptId(selectedDeptId);
    const deptName = departments.find((d) => d.id === selectedDeptId)?.name || selectedDeptId;
    onNotify(`ወደ ${deptName} የመሪ ዳሽቦርድ በFirebase Auth ገብተዋል።`);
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
      // Raw badge ID or member name entered
    }

    const matched = approvedDeptMembers.find(
      (m) =>
        (isAdminView && m.badgeCode && m.badgeCode.toUpperCase() === searchToken) ||
        (isAdminView && m.phone && m.phone === raw) ||
        m.fullName.toLowerCase().includes(raw.toLowerCase())
    );

    if (!matched) {
      onNotify(`"${raw}" በዚህ ዘርፍ የጸደቁ አባላት ውስጥ አልተገኘም።`, true);
      return;
    }

    setPresentMap((prev) => ({ ...prev, [matched.id]: true }));
    setQuickScanInput('');
    onNotify(`${matched.fullName} ተገኝተዋል ተብለው ተመዝግበዋል ✓`);
  };

  const handleSaveAttendanceClick = async () => {
    if (!activeDeptId) return;
    if (approvedDeptMembers.length === 0) {
      onNotify('በዚህ ዘርፍ ውስጥ የጸደቁ አባላት የሉም።', true);
      return;
    }
    const presentTargets: LeaderMemberView[] = [];
    const absentTargets: LeaderMemberView[] = [];
    approvedDeptMembers.forEach((m) => {
      if (presentMap[m.id] ?? true) presentTargets.push(m);
      else absentTargets.push(m);
    });

    setSavingAttendance(true);
    try {
      await onSaveAttendance(
        activeDeptId,
        eventName.trim() || 'የዘርፉ መደበኛ ፕሮግራም',
        eventDate,
        presentTargets,
        absentTargets,
        {
          sendToPastor: sendAttToPastor,
          leaderNote: attLeaderNote.trim(),
        }
      );
      setEventName('');
      setAttLeaderNote('');
      setSendAttToPastor(false);
    } finally {
      setSavingAttendance(false);
    }
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeDeptId) return;
    if (msgTitle.trim().length < 2 || msgBody.trim().length < 2) {
      onNotify('እባክዎ ርዕስ እና መልዕክት (ቢያንስ 2 ፊደል) ያስገቡ።', true);
      return;
    }
    setSendingMsg(true);
    try {
      const ok = await onSendDepartmentMessage(
        activeDeptId,
        msgTitle.trim(),
        msgTime.trim(),
        msgBody.trim()
      );
      if (ok !== false) {
        setMsgTitle('');
        setMsgTime('');
        setMsgBody('');
      }
    } finally {
      setSendingMsg(false);
    }
  };

  const handleSubmitReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeDept) return;
    if (repTitle.trim().length < 2 || repSummary.trim().length < 3) {
      onNotify('እባክዎ የሪፖርቱን ርዕስ እና ዝርዝር (ቢያንስ 3 ፊደል) ያስገቡ።', true);
      return;
    }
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

  // ================= LEADER ACCESS GATE (FIREBASE AUTH ONLY) =================
  if (!activeDeptId || !activeDept) {
    const allowedFellowships = fellowships.filter((d) => allowedDeptIds.includes(d.id));
    const allowedEducation = educationDepts.filter((d) => allowedDeptIds.includes(d.id));
    const hasAssignedDept = isSuperAdmin || allowedDeptIds.length > 0;

    return (
      <div className="space-y-6 py-4">
        <div className="max-w-md mx-auto">
          <div className="glass-panel rounded-3xl overflow-hidden">
          <div className="glass-hero-banner p-6 text-white text-center border-b border-white/15">
            <div className="w-12 h-12 rounded-[24px] bg-white/12 border border-white/20 flex items-center justify-center mx-auto mb-3">
              <ShieldCheck className="w-6 h-6 text-[#8ef0d6]" />
            </div>
            <h2 className="text-lg font-bold">የህብረት እና ትምህርት ዘርፍ መሪዎች መግቢያ</h2>
            <p className="text-xs text-white/80 mt-1">
              መሪዎች በተረጋገጠ የFirebase Auth መለያቸው ብቻ ይገባሉ (የPIN ኮድ ተወግዷል)
            </p>
          </div>

          <form onSubmit={handleLeaderLogin} className="p-6 space-y-4">
            <div className="rounded-xl bg-white/[0.06] border border-white/14 p-3 text-xs text-white/80">
              <span className="text-white/55 block text-[11px] mb-0.5">የገቡበት የFirebase Auth ኢሜይል</span>
              <span className="font-mono-num font-semibold text-[#8ef0d6] break-all">
                {userEmail || '—'}
              </span>
            </div>

            {!hasAssignedDept ? (
              <div className="rounded-xl bg-amber-500/15 border border-amber-300/30 p-4 text-xs text-amber-100 leading-relaxed">
                ይህ ኢሜይል ለማንኛውም የህብረት ወይም የትምህርት ዘርፍ መሪነት ገና አልተመደበም። እባክዎ ዋና መጋቢው ወይም የጽህፈት ቤት አድሚኑ ኢሜይልዎን በመሪዎች መቆጣጠሪያ ላይ እንዲመድቡ ይጠይቁ።
              </div>
            ) : (
              <>
                <div>
                  <label className="block text-xs font-semibold text-white/80 mb-1.5">
                    የሚያስተዳድሩት ዘርፍ
                  </label>
                  <select
                    value={selectedDeptId}
                    onChange={(e) => setSelectedDeptId(e.target.value as DeptId)}
                    className="w-full min-h-[46px] px-3.5 py-2.5 rounded-xl ecms-input text-base sm:text-xs"
                  >
                    {allowedFellowships.length > 0 && (
                      <optgroup label={`የህብረት ዘርፎች (${allowedFellowships.length})`}>
                        {allowedFellowships.map((d) => (
                          <option key={d.id} value={d.id}>
                            {d.name} — {d.leader}
                            {pendingCountByDept[d.id] ? ` (${pendingCountByDept[d.id]} አዲስ ጥያቄ)` : ''}
                          </option>
                        ))}
                      </optgroup>
                    )}
                    {allowedEducation.length > 0 && (
                      <optgroup label={`የትምህርት ዘርፎች (${allowedEducation.length})`}>
                        {allowedEducation.map((d) => (
                          <option key={d.id} value={d.id}>
                            {d.name} — {d.leader}
                            {pendingCountByDept[d.id] ? ` (${pendingCountByDept[d.id]} አዲስ ጥያቄ)` : ''}
                          </option>
                        ))}
                      </optgroup>
                    )}
                  </select>
                </div>

                <button
                  type="submit"
                  className="w-full min-h-[46px] py-2.5 rounded-xl spatial-mint-btn text-xs font-semibold transition-colors"
                >
                  ወደ ዘርፍ መሪ ዳሽቦርድ ግባ
                </button>
              </>
            )}

            {isSuperAdmin && deptsWithPending.length > 0 && (
              <div className="pt-3 border-t border-white/12 space-y-2.5">
                <div className="rounded-xl bg-amber-500/15 border border-amber-300/30 p-3 space-y-2">
                  <p className="text-[11px] font-bold text-amber-200">
                    የመቀላቀል ጥያቄ ያላቸው ዘርፎች ({deptsWithPending.length})፦
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {deptsWithPending.map((d) => (
                      <button
                        key={d.id}
                        type="button"
                        onClick={() => setActiveDeptId(d.id)}
                        className="px-2.5 py-1 rounded-lg bg-amber-400/25 hover:bg-amber-400/40 text-amber-100 text-[11px] font-semibold"
                      >
                        {d.name} ({pendingCountByDept[d.id]})
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </form>
        </div>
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
            onClick={() => {
              setRosterSearch('');
              setConfirmRemoveId(null);
              setRosterModalOpen(true);
            }}
            className="min-h-[42px] px-3.5 py-2 rounded-xl bg-[#3cc4b4]/20 hover:bg-[#3cc4b4]/30 border border-[#7ee8d0]/40 text-xs font-semibold text-[#e3fbb0] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Users className="w-3.5 h-3.5" />
            የህብረቱ ስም ዝርዝር ({approvedDeptMembers.length})
          </button>
          <button
            type="button"
            onClick={() => setMissingModalOpen(true)}
            className="min-h-[42px] px-3.5 py-2 rounded-xl bg-rose-500/20 hover:bg-rose-500/30 border border-rose-400/30 text-xs font-semibold text-rose-100 inline-flex items-center gap-1.5 cursor-pointer"
          >
            <UserX className="w-3.5 h-3.5" />
            የቀሩ (<AnimatedCounter value={deptMissingMembers.length} duration={650} />)
          </button>
          {isAdminView && onSyncRoster && (
            <button
              type="button"
              disabled={syncingRoster}
              onClick={async () => {
                setSyncingRoster(true);
                try {
                  await onSyncRoster();
                } finally {
                  setSyncingRoster(false);
                }
              }}
              className="min-h-[42px] px-3.5 py-2 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-300/30 text-xs font-semibold text-emerald-100 disabled:opacity-60"
            >
              {syncingRoster
                ? 'በማስመር ላይ...'
                : unsyncedRosterCount > 0
                ? `Roster አስምር (${unsyncedRosterCount} ያልተዛወሩ)`
                : 'Roster አስምር'}
            </button>
          )}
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
                    <p className="text-[11px] text-white/60">
                      {isAdminView && m.badgeCode && m.phone
                        ? `${m.badgeCode} · ${m.phone}`
                        : 'በመጠባበቅ ላይ (Pending)'}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      disabled={decidingKey === `${m.id}-${activeDeptId}`}
                      onClick={async () => {
                        setDecidingKey(`${m.id}-${activeDeptId}`);
                        try {
                          await onDecideMemberJoin(m, activeDeptId, 'approved');
                        } finally {
                          setDecidingKey(null);
                        }
                      }}
                      className="min-h-[40px] px-3 py-1.5 rounded-lg spatial-mint-btn disabled:opacity-60 text-xs font-semibold"
                    >
                      አጽድቅ
                    </button>
                    <button
                      type="button"
                      disabled={decidingKey === `${m.id}-${activeDeptId}`}
                      onClick={async () => {
                        setDecidingKey(`${m.id}-${activeDeptId}`);
                        try {
                          await onDecideMemberJoin(m, activeDeptId, 'none');
                        } finally {
                          setDecidingKey(null);
                        }
                      }}
                      className="min-h-[40px] px-3 py-1.5 rounded-lg bg-white/12 hover:bg-white/20 disabled:opacity-60 text-white text-xs font-semibold"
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
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleExportAttendanceCsv}
                className="px-3 py-1 rounded-lg border border-white/20 text-xs font-semibold inline-flex items-center gap-1"
              >
                <Download className="w-3.5 h-3.5" />
                Excel/CSV
              </button>
              <button
                type="button"
                onClick={() => {
                  exportToWord({
                    filename: `attendance-${activeDept.id}-${new Date().toISOString().slice(0, 10)}.doc`,
                    title: `የመገኘት መዝገብ — ${activeDept.name}`,
                    subtitle: `የዘርፍ መሪ፡ ${activeDept.leader}`,
                    headers: ['ፕሮግራም', 'ቀን', 'የተገኙ', 'የቀሩ'],
                    rows: deptAttendanceLogs.map((r) => [
                      r.eventName,
                      r.eventDate,
                      r.presentCount,
                      r.absentCount,
                    ]),
                    summaryText: `ጠቅላላ የተመዘገቡ ፕሮግራሞች፡ ${deptAttendanceLogs.length}`,
                  });
                  onNotify('የመገኘት መዝገብ በWord (.doc) ወርዷል!');
                }}
                className="px-3 py-1 rounded-lg bg-[#3cc4b4]/20 hover:bg-[#3cc4b4]/30 border border-[#7ee8d0]/40 text-[#e3fbb0] text-xs font-semibold inline-flex items-center gap-1"
              >
                <FileText className="w-3.5 h-3.5" />
                Word (.doc)
              </button>
            </div>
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
                placeholder={
                  isAdminView
                    ? 'QR ስካን፣ የባጅ ቁጥር ወይም ስም ያስገቡ...'
                    : 'በስም ይፈልጉና ምልክት ያድርጉ...'
                }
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
            <div className="space-y-2.5">
              {/* Live present / absent summary */}
              {(() => {
                const pCount = approvedDeptMembers.filter((m) => presentMap[m.id] ?? true).length;
                const aCount = approvedDeptMembers.length - pCount;
                return (
                  <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl bg-white/[0.06] border border-white/10 text-[11px]">
                    <span className="text-white/75 font-semibold">
                      እያንዳንዱን አባል በ <span className="text-emerald-300">✓ ተገኝቷል</span> ወይም{' '}
                      <span className="text-rose-300">✗ አልተገኘም</span> ይምረጡ
                    </span>
                    <span className="font-mono-num font-bold flex items-center gap-3">
                      <span className="text-emerald-300">✓ {pCount}</span>
                      <span className="text-rose-300">✗ {aCount}</span>
                    </span>
                  </div>
                );
              })()}

              <div className="space-y-1.5 max-h-60 overflow-y-auto pr-1">
                {approvedDeptMembers.map((m) => {
                  const isPresent = presentMap[m.id] ?? true;
                  return (
                    <div
                      key={m.id}
                      className={`flex items-center justify-between gap-2 min-h-[48px] px-3 py-2 rounded-xl border text-xs transition-colors ${
                        isPresent
                          ? 'bg-emerald-500/[0.08] border-emerald-400/20'
                          : 'bg-rose-500/[0.10] border-rose-400/25'
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <p className="font-semibold text-white truncate">{m.fullName}</p>
                        <p className="font-mono-num text-[10px] text-white/60">
                          {isAdminView && m.badgeCode ? `${m.badgeCode} · ` : ''}
                          <span className="text-emerald-300/90">✓ {m.rosterPresentCount}</span>
                          {' · '}
                          <span className="text-rose-300/90">✗ {m.rosterAbsences}</span>
                        </p>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => setPresentMap((prev) => ({ ...prev, [m.id]: true }))}
                          aria-label={`${m.fullName} ተገኝቷል`}
                          title="ተገኝቷል"
                          className={`min-h-[36px] px-2.5 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 transition-all cursor-pointer ${
                            isPresent
                              ? 'bg-emerald-500 text-white shadow-sm'
                              : 'bg-white/[0.07] hover:bg-emerald-500/20 text-white/65 border border-white/12'
                          }`}
                        >
                          <Check className="w-3.5 h-3.5" />
                          ተገኝቷል
                        </button>
                        <button
                          type="button"
                          onClick={() => setPresentMap((prev) => ({ ...prev, [m.id]: false }))}
                          aria-label={`${m.fullName} አልተገኘም`}
                          title="አልተገኘም"
                          className={`min-h-[36px] px-2.5 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 transition-all cursor-pointer ${
                            !isPresent
                              ? 'bg-rose-500 text-white shadow-sm'
                              : 'bg-white/[0.07] hover:bg-rose-500/20 text-white/65 border border-white/12'
                          }`}
                        >
                          <X className="w-3.5 h-3.5" />
                          አልተገኘም
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Optional direct send to Senior Pastor */}
          <div className="rounded-xl bg-white/[0.06] border border-white/12 p-3 space-y-2.5">
            <label className="flex items-center gap-2.5 cursor-pointer text-xs text-white/90 font-semibold">
              <input
                type="checkbox"
                checked={sendAttToPastor}
                onChange={(e) => setSendAttToPastor(e.target.checked)}
                className="w-4 h-4 rounded text-[#8ef0d6] shrink-0"
              />
              <span>የእለቱን የአቴንዳንስ መረጃ ለመጋቢውም በተለየ ላክ (አማራጭ)</span>
            </label>
            {sendAttToPastor && (
              <input
                type="text"
                value={attLeaderNote}
                onChange={(e) => setAttLeaderNote(e.target.value)}
                maxLength={600}
                placeholder="ለመጋቢው አጭር ማስታወሻ (ምሳሌ፡ ዛሬ ልዩ የጸሎት ጊዜ ነበር — አማራጭ)"
                className="w-full px-3 py-2 rounded-lg ecms-input text-base sm:text-xs"
              />
            )}
          </div>

          <button
            type="button"
            disabled={savingAttendance || approvedDeptMembers.length === 0}
            onClick={handleSaveAttendanceClick}
            className="w-full min-h-[44px] py-2.5 rounded-xl spatial-mint-btn disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            {sendAttToPastor && <Send className="w-3.5 h-3.5" />}
            {savingAttendance
              ? 'በመመዝገብ ላይ...'
              : sendAttToPastor
              ? 'አቴንዳንስ አስቀምጥ እና ለመጋቢው ላክ'
              : 'የመገኘት መዝገብ አስቀምጥ'}
          </button>

          {deptAttendanceLogs.length > 0 && (
            <div className="pt-2 border-t border-white/10 space-y-1.5 max-h-36 overflow-y-auto">
              <p className="text-[11px] font-semibold text-white/65">የቅርብ ጊዜ መዝገቦች</p>
              {deptAttendanceLogs.slice(0, 4).map((log) => (
                <div
                  key={log.id}
                  className="px-2.5 py-1.5 rounded-lg bg-white/[0.05] text-[11px] flex flex-wrap items-center justify-between gap-2"
                >
                  <span className="text-white/85 font-semibold truncate">
                    {log.eventName} · <span className="font-mono-num text-white/55">{log.eventDate}</span>
                  </span>
                  <span className="font-mono-num flex items-center gap-2 shrink-0">
                    <span className="text-emerald-300">✓ {log.presentCount}</span>
                    <span className="text-rose-300">✗ {log.absentCount}</span>
                    {log.sentToPastor && (
                      <span
                        className={`text-[10px] px-1.5 py-0.5 rounded font-semibold ${
                          log.pastorSeen
                            ? 'bg-emerald-500/20 text-emerald-200'
                            : 'bg-sky-500/20 text-sky-200'
                        }`}
                      >
                        {log.pastorSeen ? 'መጋቢው አይተውታል ✓' : 'ለመጋቢው ተልኳል'}
                      </span>
                    )}
                  </span>
                </div>
              ))}
            </div>
          )}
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
                {!isAdminView && (
                  <p className="text-[11px] text-white/65 bg-white/[0.06] border border-white/12 rounded-xl p-2.5">
                    ለግል መረጃ ጥበቃ ስልክ ቁጥርና አድራሻ ለመጋቢው እና ለጽህፈት ቤት ብቻ ይታያሉ።
                  </p>
                )}
                {deptMissingMembers.map((m) => (
                  <div
                    key={m.id}
                    className="p-3 rounded-xl bg-rose-500/12 flex items-center justify-between gap-2 text-xs"
                  >
                    <div>
                      <p className="font-bold text-white">{m.fullName}</p>
                      <p className="text-rose-300 font-medium">
                        {m.rosterAbsences} ጊዜ ቀርተዋል
                        {isAdminView && m.phone ? ` · ${m.phone}` : ''}
                      </p>
                    </div>
                    {isAdminView && m.phone && (
                      <a
                        href={`tel:${m.phone}`}
                        className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white font-semibold inline-flex items-center gap-1"
                      >
                        <PhoneCall className="w-3.5 h-3.5" />
                        ደውል
                      </a>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
      {/* DEDICATED FELLOWSHIP ROSTER WINDOW (View list, activity %, safely remove member who left) */}
      {rosterModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-md flex items-center justify-center p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setRosterModalOpen(false);
          }}
        >
          <div className="glass-panel rounded-[26px] max-w-2xl w-full max-h-[86vh] flex flex-col overflow-hidden shadow-2xl border border-[#7ee8d0]/25">
            <div className="p-5 border-b border-white/12 flex items-center justify-between gap-2 bg-white/[0.04]">
              <div>
                <h3 className="text-sm sm:text-base font-bold text-white flex items-center gap-2">
                  <Users className="w-4 h-4 text-[#8ef0d6]" />
                  የ{activeDept.name} ስም ዝርዝር ({approvedDeptMembers.length})
                </h3>
                <p className="text-[11px] text-white/65 mt-0.5">
                  የአባላትን የመገኘት እንቅስቃሴ ይመልከቱ፤ ከህብረቱ የለቀቀ አባልን እዚህ ማስወገድ ይችላሉ።
                </p>
              </div>
              <button
                type="button"
                onClick={() => setRosterModalOpen(false)}
                className="p-1.5 rounded-lg text-white/60 hover:text-white hover:bg-white/10"
                aria-label="ዝጋ"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 border-b border-white/10">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-white/50 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={rosterSearch}
                  onChange={(e) => setRosterSearch(e.target.value)}
                  placeholder="በስም ፈልግ..."
                  className="w-full pl-8 pr-3 py-2 rounded-xl ecms-input text-base sm:text-xs"
                />
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-2">
              {(() => {
                const q = rosterSearch.trim().toLowerCase();
                const filtered = approvedDeptMembers.filter(
                  (m) =>
                    !q ||
                    m.fullName.toLowerCase().includes(q) ||
                    (isAdminView && m.badgeCode && m.badgeCode.toLowerCase().includes(q))
                );
                if (filtered.length === 0) {
                  return (
                    <p className="py-10 text-center text-xs text-white/60">
                      በዚህ ፍለጋ የተገኘ የህብረት አባል የለም።
                    </p>
                  );
                }
                return filtered.map((m) => {
                  const total = m.rosterPresentCount + m.rosterAbsences;
                  const rate = total > 0 ? Math.round((m.rosterPresentCount / total) * 100) : null;
                  const isConfirming = confirmRemoveId === m.id;
                  return (
                    <div
                      key={m.id}
                      className="p-3.5 rounded-xl bg-white/[0.06] border border-white/12 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="min-w-0 flex-1 space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-xs font-bold text-white">{m.fullName}</span>
                          {isAdminView && m.badgeCode && (
                            <span className="text-[10px] font-mono-num text-white/55">
                              {m.badgeCode}
                            </span>
                          )}
                          {m.lastStatus && (
                            <span
                              className={`text-[10px] px-1.5 py-0.5 rounded font-semibold ${
                                m.lastStatus === 'present'
                                  ? 'bg-emerald-500/20 text-emerald-200'
                                  : 'bg-rose-500/20 text-rose-200'
                              }`}
                            >
                              {m.lastStatus === 'present' ? 'የመጨረሻ፡ ✓' : 'የመጨረሻ፡ ✗'}
                              {m.lastAttendedDate ? ` ${m.lastAttendedDate}` : ''}
                            </span>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-3 text-[11px] font-mono-num">
                          <span className="text-emerald-300 font-semibold">
                            ✓ ተገኝቷል፡ {m.rosterPresentCount}
                          </span>
                          <span className="text-rose-300 font-semibold">
                            ✗ ቀርቷል፡ {m.rosterAbsences}
                          </span>
                          {rate !== null && (
                            <span className="text-[#e3fbb0] font-semibold">
                              ተሳትፎ፡ {rate}%
                            </span>
                          )}
                        </div>
                        {rate !== null && (
                          <div className="h-1.5 w-full max-w-xs rounded-full bg-white/10 overflow-hidden">
                            <div
                              className={`h-full rounded-full ${
                                rate >= 70
                                  ? 'bg-emerald-400'
                                  : rate >= 40
                                  ? 'bg-amber-400'
                                  : 'bg-rose-400'
                              }`}
                              style={{ width: `${rate}%` }}
                            />
                          </div>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {isConfirming ? (
                          <>
                            <button
                              type="button"
                              disabled={decidingKey === `remove-${m.id}-${activeDeptId}`}
                              onClick={async () => {
                                setDecidingKey(`remove-${m.id}-${activeDeptId}`);
                                try {
                                  await onDecideMemberJoin(m, activeDeptId, 'none');
                                  setConfirmRemoveId(null);
                                } finally {
                                  setDecidingKey(null);
                                }
                              }}
                              className="min-h-[34px] px-3 py-1 rounded-lg bg-rose-500 hover:bg-rose-600 text-white text-[11px] font-bold disabled:opacity-50 cursor-pointer"
                            >
                              አዎ፣ ሰርዝ
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmRemoveId(null)}
                              className="min-h-[34px] px-2.5 py-1 rounded-lg border border-white/20 text-white/80 text-[11px] font-semibold cursor-pointer"
                            >
                              ተው
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmRemoveId(m.id)}
                            className="min-h-[34px] px-2.5 py-1 rounded-lg bg-rose-500/15 hover:bg-rose-500/30 border border-rose-400/30 text-rose-200 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                            title="ከህብረቱ የለቀቀ አባልን ሰርዝ"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            ከህብረቱ ሰርዝ
                          </button>
                        )}
                      </div>
                    </div>
                  );
                });
              })()}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
