import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  ClipboardCheck,
  Download,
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
  PrayerRequest,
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
  onDecideMemberJoin: (member: Member, deptId: DeptId, decision: 'approved' | 'none') => Promise<void>;
  onSendDepartmentMessage: (deptId: DeptId, title: string, eventTime: string, body: string) => Promise<void>;
  onSaveAttendance: (
    deptId: DeptId,
    eventName: string,
    eventDate: string,
    presentMemberIds: string[],
    absentMembers: Member[]
  ) => Promise<void>;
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
  onDecideMemberJoin,
  onSendDepartmentMessage,
  onSaveAttendance,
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

  // Missing modal
  const [missingModalOpen, setMissingModalOpen] = useState(false);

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

  // Initialize attendance checkboxes to present by default whenever approved member list changes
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
      .sort((a, b) => Number(b.absences?.[activeDeptId] || 0) - Number(a.absences?.[activeDeptId] || 0));
  }, [activeDeptId, approvedDeptMembers]);

  const deptPrayers = useMemo(() => {
    if (!activeDeptId) return [];
    return prayers.filter((p) => (p.memberDepts || []).includes(activeDeptId));
  }, [activeDeptId, prayers]);

  const deptAttendanceLogs = useMemo(() => {
    if (!activeDeptId) return [];
    return attendanceRecords.filter((r) => r.deptId === activeDeptId);
  }, [activeDeptId, attendanceRecords]);

  const handleLeaderLogin = (e: React.FormEvent) => {
    e.preventDefault();
    const secret = departmentSecrets[selectedDeptId];
    const normalizedInput = enteredCode.trim().toUpperCase();
    const expectedCode = (secret?.accessCode || '').toUpperCase();
    const expectedEmail = (secret?.leaderEmail || '').toLowerCase();

    if (!isSuperAdmin && expectedEmail && expectedEmail !== userEmail.toLowerCase()) {
      onNotify(`ይህ ኢሜይል (${userEmail}) ለዚህ ህብረት መሪነት አልተመደበም።`, true);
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
      onNotify(`"${raw}" በዚህ ህብረት የጸደቁ አባላት ውስጥ አልተገኘም።`, true);
      return;
    }

    setPresentMap((prev) => ({ ...prev, [matched.id]: true }));
    setQuickScanInput('');
    onNotify(`${matched.fullName} (${matched.badgeCode}) ተገኝተዋል ተብለው ተመዝግበዋል ✓`);
  };

  const handleSaveAttendanceClick = async () => {
    if (!activeDeptId) return;
    if (approvedDeptMembers.length === 0) {
      onNotify('በዚህ ህብረት ውስጥ የጸደቁ አባላት የሉም።', true);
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
        eventName.trim() || 'የህብረት መደበኛ ፕሮግራም',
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
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
          <div className="bg-[#002347] p-6 text-white text-center">
            <div className="w-12 h-12 rounded-xl bg-white/10 flex items-center justify-center mx-auto mb-3">
              <ShieldCheck className="w-6 h-6 text-blue-200" />
            </div>
            <h2 className="text-lg font-bold">የህብረት መሪዎች መግቢያ</h2>
            <p className="text-xs text-blue-200 mt-1">
              የሚያስተዳድሩትን ህብረት ይምረጡ እና በመጋቢው የተሰጠዎትን ልዩ ኮድ (PIN) ያስገቡ
            </p>
          </div>

          <form onSubmit={handleLeaderLogin} className="p-6 space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                የሚያስተዳድሩትን ህብረት ይምረጡ
              </label>
              <select
                value={selectedDeptId}
                onChange={(e) => setSelectedDeptId(e.target.value as DeptId)}
                className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100"
              >
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name} ({d.leader})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                በመጋቢው የተሰጠ ልዩ ኮድ (Access PIN)
              </label>
              <input
                type="text"
                required
                value={enteredCode}
                onChange={(e) => setEnteredCode(e.target.value.toUpperCase())}
                placeholder="ለምሳሌ CH-101"
                className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm font-mono-num uppercase text-slate-900 dark:text-slate-100"
              />
            </div>

            <button
              type="submit"
              className="w-full py-2.5 px-4 rounded-lg bg-[#0066B3] hover:bg-[#003B6F] text-white text-sm font-semibold transition-colors"
            >
              ወደ ህብረቴ አድሚን ግባ
            </button>

            {isSuperAdmin && (
              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 text-center">
                <button
                  type="button"
                  onClick={() => setActiveDeptId(selectedDeptId)}
                  className="text-xs font-semibold text-[#0066B3] dark:text-blue-400 hover:underline"
                >
                  እንደ ዋና መጋቢ / Super Admin ቀጥታ ግባ →
                </button>
              </div>
            )}
          </form>
        </div>
      </div>
    );
  }

  // ================= ISOLATED DEPARTMENT LEADER WORKSPACE =================
  const sentMessages = deptMessages[activeDept.id] || [];

  return (
    <div className="space-y-6">
      {/* Header Bar */}
      <div className="bg-[#002347] text-white rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-xs text-blue-200">
            የህብረት መሪ ዳሽቦርድ · {activeDept.leader}
          </p>
          <h2 className="text-xl font-bold mt-0.5">{activeDept.name}</h2>
          <p className="text-xs text-blue-200 mt-1">
            የጸደቁ አባላት፡ <AnimatedCounter value={approvedDeptMembers.length} duration={800} /> ·
            ፈቃድ የሚጠብቁ፡ <AnimatedCounter value={pendingDeptMembers.length} duration={800} />
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setMissingModalOpen(true)}
            className="px-3.5 py-2 rounded-lg bg-[#D84374] hover:bg-[#BE185D] text-white text-xs font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap"
          >
            <UserX className="w-4 h-4" />
            <span>የጠፉ አባላት (3+ ቀሪ)</span> (
            <AnimatedCounter value={deptMissingMembers.length} duration={750} />)
          </button>

          <button
            type="button"
            onClick={() => setActiveDeptId(null)}
            className="px-3.5 py-2 rounded-lg bg-white/10 hover:bg-white/20 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
          >
            <LogOut className="w-3.5 h-3.5" />
            ህብረት ቀይር
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* LEFT 5 COLS: APPROVAL QUEUE & ATTENDANCE RECORDER */}
        <div className="lg:col-span-5 space-y-6">
          {/* Pending Join Requests */}
          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <UserCheck className="w-4 h-4 text-[#D84374]" />
                የመቀላቀል ፈቃድ ጥያቄዎች ({pendingDeptMembers.length})
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                እስኪፈቅዱ ድረስ አባሉ የህብረቱን መልዕክት ማየት አይችልም
              </p>
            </div>

            {pendingDeptMembers.length === 0 ? (
              <p className="py-5 text-center text-xs text-slate-500 dark:text-slate-400 border-t border-slate-200 dark:border-slate-800">
                በአሁኑ ሰዓት አዲስ የመቀላቀል ጥያቄ የለም።
              </p>
            ) : (
              <div className="divide-y divide-slate-200 dark:divide-slate-800">
                {pendingDeptMembers.map((pm) => (
                  <div key={pm.id} className="py-3 first:pt-1 last:pb-0 space-y-2.5">
                    <div>
                      <p className="text-sm font-bold text-slate-900 dark:text-slate-100">
                        {pm.fullName}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 font-mono-num">
                        {pm.phone} · {pm.address}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onDecideMemberJoin(pm, activeDept.id, 'approved')}
                        className="flex-1 py-2 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition-colors"
                      >
                        ፍቀድ (Approve)
                      </button>
                      <button
                        type="button"
                        onClick={() => onDecideMemberJoin(pm, activeDept.id, 'none')}
                        className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                      >
                        ውድቅ
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Event Attendance Sheet + QR Quick Check-In */}
          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <ClipboardCheck className="w-4 h-4 text-[#0066B3] dark:text-blue-400" />
                የፕሮግራም መገኘት መመዝገቢያ (Attendance)
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                ያልተገኙ አባላት ቀሪ ቁጥራቸው ይጨምራል፤ 3+ ጊዜ የቀሩ ወዲያውኑ ይጠቁማሉ
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <input
                type="text"
                value={eventName}
                onChange={(e) => setEventName(e.target.value)}
                placeholder="የፕሮግራሙ ስም (ለምሳሌ ሐሙስ ልምምድ)"
                className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100"
              />
              <input
                type="date"
                value={eventDate}
                onChange={(e) => setEventDate(e.target.value)}
                className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-mono-num text-slate-900 dark:text-slate-100"
              />
            </div>

            {/* QR / Badge Quick Check-in */}
            <form onSubmit={handleQuickQrCheckIn} className="flex items-center gap-2">
              <div className="relative flex-1">
                <QrCode className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={quickScanInput}
                  onChange={(e) => setQuickScanInput(e.target.value)}
                  placeholder="QR / ባጅ መለያ (FGBC-BL-...) ወይም ስልክ ይቃኙ..."
                  className="w-full pl-8 pr-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs font-mono-num text-slate-900 dark:text-slate-100"
                />
              </div>
              <button
                type="submit"
                className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 whitespace-nowrap"
              >
                ፈጣን ምዝገባ
              </button>
            </form>

            {approvedDeptMembers.length === 0 ? (
              <p className="py-5 text-center text-xs text-slate-500 dark:text-slate-400 border border-dashed border-slate-200 dark:border-slate-800 rounded-xl">
                በዚህ ህብረት ውስጥ የጸደቁ አባላት ገና የሉም።
              </p>
            ) : (
              <div className="divide-y divide-slate-200 dark:divide-slate-800 max-h-64 overflow-y-auto border-y border-slate-200 dark:border-slate-800">
                {approvedDeptMembers.map((am) => {
                  const absCount = Number(am.absences?.[activeDept.id] || 0);
                  const isPresent = presentMap[am.id] ?? true;
                  return (
                    <label
                      key={am.id}
                      className="py-2.5 flex items-center justify-between gap-3 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/40 px-1"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                          {am.fullName}
                        </p>
                        <p
                          className={`text-[11px] font-mono-num ${
                            absCount >= 3
                              ? 'text-[#D84374] font-bold'
                              : 'text-slate-500 dark:text-slate-400'
                          }`}
                        >
                          {am.badgeCode} · ቀሪ: {absCount} ጊዜ
                        </p>
                      </div>
                      <span className="inline-flex items-center gap-2 shrink-0">
                        <input
                          type="checkbox"
                          checked={isPresent}
                          onChange={(e) =>
                            setPresentMap((prev) => ({ ...prev, [am.id]: e.target.checked }))
                          }
                          className="w-4 h-4 rounded border-slate-300 text-[#0066B3]"
                        />
                        <span
                          className={`text-xs font-semibold ${
                            isPresent
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : 'text-rose-600 dark:text-rose-400'
                          }`}
                        >
                          {isPresent ? 'ተገኝቷል' : 'ቀርቷል'}
                        </span>
                      </span>
                    </label>
                  );
                })}
              </div>
            )}

            <button
              type="button"
              disabled={savingAttendance || approvedDeptMembers.length === 0}
              onClick={handleSaveAttendanceClick}
              className="w-full py-2.5 px-4 rounded-lg bg-[#0066B3] hover:bg-[#003B6F] disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors"
            >
              <CheckCircle2 className="w-4 h-4" />
              {savingAttendance ? 'በማስቀመጥ ላይ...' : 'መገኘት (Attendance) አስቀምጥ'}
            </button>

            {deptAttendanceLogs.length > 0 && (
              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                    የቅርብ ጊዜ መዝገቦች
                  </span>
                  <button
                    type="button"
                    onClick={handleExportAttendanceCsv}
                    className="text-xs font-semibold text-[#0066B3] dark:text-blue-400 inline-flex items-center gap-1 hover:underline"
                  >
                    <Download className="w-3 h-3" />
                    CSV
                  </button>
                </div>
                <div className="divide-y divide-slate-200 dark:divide-slate-800">
                  {deptAttendanceLogs.slice(0, 4).map((log) => (
                    <div key={log.id} className="py-2 flex items-center justify-between text-xs">
                      <span className="truncate font-medium text-slate-800 dark:text-slate-200">
                        {log.eventName} · <span className="font-mono-num text-slate-500">{log.eventDate}</span>
                      </span>
                      <span className="font-mono-num shrink-0 ml-2">
                        <span className="text-emerald-700 dark:text-emerald-400 font-semibold">
                          {log.presentCount}
                        </span>
                        <span className="text-slate-400 mx-1">/</span>
                        <span className="text-[#D84374] font-semibold">{log.absentCount} ቀሪ</span>
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>
        </div>

        {/* RIGHT 7 COLS: SEND MESSAGE & DEPARTMENT PRAYERS */}
        <div className="lg:col-span-7 space-y-6">
          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-5">
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <Send className="w-4 h-4 text-[#0066B3] dark:text-blue-400" />
                ለህብረቱ አባላት ብቻ መልዕክት / የፕሮግራም ሰዓት መላኪያ
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                በዚህ ህብረት የጸደቁ አባላት ብቻ በግል ገጻቸው ላይ ይመለከቱታል
              </p>
            </div>

            <form onSubmit={handleSendMessage} className="space-y-3 pb-5 border-b border-slate-200 dark:border-slate-800">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  required
                  value={msgTitle}
                  onChange={(e) => setMsgTitle(e.target.value)}
                  placeholder="የመልዕክቱ / የፕሮግራሙ ርዕስ"
                  className="px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100"
                />
                <input
                  type="text"
                  value={msgTime}
                  onChange={(e) => setMsgTime(e.target.value)}
                  placeholder="ቀን እና ሰዓት (ለምሳሌ ሐሙስ 11:30)"
                  className="px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100"
                />
              </div>
              <textarea
                rows={3}
                required
                value={msgBody}
                onChange={(e) => setMsgBody(e.target.value)}
                placeholder="ለተፈቀደላቸው የዚህ ህብረት አባላት ብቻ የሚታይ መልዕክት ይጻፉ..."
                className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100"
              />
              <button
                type="submit"
                disabled={sendingMsg}
                className="px-5 py-2.5 rounded-lg bg-[#0066B3] hover:bg-[#003B6F] disabled:opacity-60 text-white text-xs font-semibold transition-colors whitespace-nowrap"
              >
                {sendingMsg ? 'በመላክ ላይ...' : 'ለህብረቱ አባላት ላክ'}
              </button>
            </form>

            <div>
              <h4 className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-3">
                ቀድሞ የተላኩ የህብረቱ መልዕክቶች ({sentMessages.length})
              </h4>
              {sentMessages.length === 0 ? (
                <p className="py-6 text-center text-xs text-slate-500 dark:text-slate-400">
                  እስካሁን የተላከ የህብረት መልዕክት የለም።
                </p>
              ) : (
                <div className="divide-y divide-slate-200 dark:divide-slate-800">
                  {sentMessages.map((m) => (
                    <div key={m.id} className="py-3.5 first:pt-1 last:pb-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                        <span className="font-bold text-slate-900 dark:text-slate-100">
                          {m.title}
                        </span>
                        {m.eventTime && (
                          <>
                            <span>·</span>
                            <span className="text-amber-700 dark:text-amber-400 font-medium">
                              {m.eventTime}
                            </span>
                          </>
                        )}
                        <span>·</span>
                        <span>{formatTimestamp(m.createdAt)}</span>
                      </div>
                      <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                        {m.body}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>

          {/* Department Members' Prayer Requests */}
          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-3">
            <h3 className="text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <Heart className="w-4 h-4 text-[#D84374]" />
              የህብረቱ አባላት የጸሎት ርዕሶች ({deptPrayers.length})
            </h3>
            {deptPrayers.length === 0 ? (
              <p className="py-6 text-center text-xs text-slate-500 dark:text-slate-400">
                በዚህ ህብረት አባላት የተላከ የጸሎት ርዕስ የለም።
              </p>
            ) : (
              <div className="divide-y divide-slate-200 dark:divide-slate-800">
                {deptPrayers.map((pr) => (
                  <div key={pr.id} className="py-3 first:pt-1 last:pb-0 space-y-1">
                    <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                      <span className="font-semibold text-slate-900 dark:text-slate-100">
                        {pr.sender}
                      </span>
                      <span>{pr.visibility === 'pastor' ? 'ለመጋቢውም ተልኳል' : 'የጋራ ጸሎት'}</span>
                    </div>
                    <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-300">
                      {pr.text}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>

      {/* 3+ ABSENCES MODAL FOR THIS DEPARTMENT */}
      {missingModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setMissingModalOpen(false);
          }}
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-xl w-full max-h-[82vh] flex flex-col overflow-hidden shadow-2xl">
            <div className="bg-[#9F1239] px-6 py-4 text-white flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold">
                  {activeDept.name} — ከ3 ጊዜ በላይ የቀሩ አባላት
                </h3>
                <p className="text-xs text-pink-200 mt-0.5">
                  በፍቅር እና በእረኝነት ደውለው ይጠይቋቸው
                </p>
              </div>
              <button
                type="button"
                onClick={() => setMissingModalOpen(false)}
                className="p-2 rounded-lg text-pink-200 hover:text-white hover:bg-white/10"
                aria-label="ዝጋ"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 overflow-y-auto flex-1">
              {deptMissingMembers.length === 0 ? (
                <p className="py-8 text-center text-xs text-slate-500 dark:text-slate-400">
                  በዚህ ህብረት ከ3 ጊዜ በላይ የቀረ አባል የለም።
                </p>
              ) : (
                <div className="divide-y divide-slate-200 dark:divide-slate-800">
                  {deptMissingMembers.map((m) => (
                    <div
                      key={m.id}
                      className="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-3"
                    >
                      <div>
                        <p className="text-sm font-bold text-slate-900 dark:text-slate-100">
                          {m.fullName}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400 font-mono-num">
                          {m.phone} · {m.address} ·{' '}
                          <span className="text-[#D84374] font-bold">
                            {m.absences?.[activeDept.id] || 0} ጊዜ ቀርተዋል
                          </span>
                        </p>
                      </div>
                      <a
                        href={`tel:${m.phone}`}
                        className="px-3.5 py-2 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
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
        </div>
      )}
    </div>
  );
};
