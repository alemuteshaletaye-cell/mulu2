import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  Briefcase,
  CheckCircle2,
  ClipboardList,
  GraduationCap,
  Heart,
  Home,
  PhoneCall,
  QrCode,
  User,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import {
  ALL_DEPT_IDS,
  CARE_STATUS_LABELS,
  Department,
  DepartmentRosterEntry,
  DeptId,
  Member,
  MemberExtendedProfile,
} from '../types';
import { loadExtendedProfile } from '../utils/extendedProfile';
import { parseChildrenJson, parseEducationJson } from '../data/memberFormConstants';

interface MemberInfoModalProps {
  member: Member;
  allMembers: Member[];
  departments: Department[];
  deptRoster: Record<DeptId, DepartmentRosterEntry[]>;
  onClose: () => void;
  onSelectMember?: (member: Member) => void;
  onOpenBadge?: (member: Member) => void;
  onEditExtendedProfile?: (member: Member, profile: MemberExtendedProfile | null) => void;
}

export const MemberInfoModal: React.FC<MemberInfoModalProps> = ({
  member,
  allMembers,
  departments,
  deptRoster,
  onClose,
  onSelectMember,
  onOpenBadge,
  onEditExtendedProfile,
}) => {
  const householdName = (member.householdName || '').trim();
  const [extProfile, setExtProfile] = useState<MemberExtendedProfile | null>(null);
  const [loadingExt, setLoadingExt] = useState<boolean>(true);

  useEffect(() => {
    let active = true;
    setLoadingExt(true);
    loadExtendedProfile(member.id)
      .then((data) => {
        if (active) setExtProfile(data);
      })
      .catch(() => {
        if (active) setExtProfile(null);
      })
      .finally(() => {
        if (active) setLoadingExt(false);
      });
    return () => {
      active = false;
    };
  }, [member.id]);

  const eduEntries = useMemo(() => parseEducationJson(extProfile?.educationJson), [extProfile?.educationJson]);
  const childEntries = useMemo(() => parseChildrenJson(extProfile?.childrenJson), [extProfile?.childrenJson]);

  // All linked family members sharing the exact same householdName
  const linkedFamilyMembers = useMemo(() => {
    if (!householdName) return [];
    const target = householdName.toLowerCase();
    return allMembers
      .filter((m) => m.id !== member.id && (m.householdName || '').trim().toLowerCase() === target)
      .sort((a, b) => a.fullName.localeCompare(b.fullName));
  }, [allMembers, householdName, member.id]);

  // Fellowship memberships & attendance activity
  const deptActivity = useMemo(() => {
    const deptNameById = new Map<DeptId, string>();
    departments.forEach((d) => deptNameById.set(d.id, d.name));

    return ALL_DEPT_IDS.map((deptId) => {
      const rosterEntry = (deptRoster[deptId] || []).find((r) => r.memberId === member.id);
      const status = rosterEntry?.status ?? member.deptStatus?.[deptId] ?? 'none';
      const absences = Number(rosterEntry?.absences ?? member.absences?.[deptId] ?? 0);
      const presentCount = Number(rosterEntry?.presentCount ?? 0);
      const lastStatus = rosterEntry?.lastStatus;
      const lastAttendedDate = rosterEntry?.lastAttendedDate;
      const total = presentCount + absences;
      const rate = total > 0 ? Math.round((presentCount / total) * 100) : null;
      return {
        deptId,
        deptName: deptNameById.get(deptId) || deptId,
        status,
        absences,
        presentCount,
        total,
        rate,
        lastStatus,
        lastAttendedDate,
      };
    }).filter((d) => d.status === 'approved' || d.status === 'pending' || d.total > 0);
  }, [departments, deptRoster, member.absences, member.deptStatus, member.id]);

  const totals = useMemo(() => {
    const present = deptActivity.reduce((s, d) => s + d.presentCount, 0);
    const absent = deptActivity.reduce((s, d) => s + d.absences, 0);
    const total = present + absent;
    return {
      present,
      absent,
      total,
      rate: total > 0 ? Math.round((present / total) * 100) : null,
    };
  }, [deptActivity]);

  return (
    <div
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-md flex items-center justify-center p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="glass-panel rounded-[26px] max-w-xl w-full max-h-[88vh] flex flex-col overflow-hidden shadow-2xl border border-[#7ee8d0]/25">
        {/* TOP HEADER */}
        <div className="p-5 border-b border-white/12 flex items-start justify-between gap-3 bg-white/[0.04]">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-14 h-14 rounded-2xl bg-white/12 border border-white/20 overflow-hidden flex items-center justify-center shrink-0">
              {member.photoUrl ? (
                <img
                  src={member.photoUrl}
                  alt={member.fullName}
                  className="w-full h-full object-cover object-top"
                />
              ) : (
                <User className="w-6 h-6 text-[#8ef0d6]" />
              )}
            </div>
            <div className="min-w-0">
              <h3 className="text-base font-bold text-white truncate">{member.fullName}</h3>
              <p className="text-xs text-white/65 font-mono-num">
                {member.badgeCode} · {member.hasSmartphone === false ? 'ስማርት ስልክ የለውም' : member.username ? `@${member.username}` : 'ስማርት ስልክ'}
              </p>
              <div className="flex flex-wrap items-center gap-1.5 mt-1">
                {member.spiritualStage && (
                  <span className="text-[10px] font-semibold px-2 py-0.5 rounded-md bg-white/10 text-[#e3fbb0]">
                    {member.spiritualStage}
                  </span>
                )}
                {member.baptized && (
                  <span className="text-[10px] font-semibold px-2 py-0.5 rounded-md bg-emerald-500/20 text-emerald-200">
                    ተጠምቋል
                  </span>
                )}
                {member.careStatus && member.careStatus !== 'none' && (
                  <span className="text-[10px] font-semibold px-2 py-0.5 rounded-md bg-rose-500/20 text-rose-200">
                    {CARE_STATUS_LABELS[member.careStatus]}
                  </span>
                )}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-white/60 hover:text-white hover:bg-white/10 shrink-0"
            aria-label="ዝጋ"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {/* LINKED FAMILY AT THE VERY TOP */}
          <section className="rounded-2xl bg-[#3cc4b4]/12 border border-[#7ee8d0]/35 p-4 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <h4 className="text-xs font-bold text-[#8ef0d6] flex items-center gap-1.5">
                <Home className="w-4 h-4" />
                ሊንክ የተደረገ ቤተሰብ
              </h4>
              <span className="text-[11px] font-semibold text-white/75">
                {householdName ? `${linkedFamilyMembers.length + 1} አባላት` : 'ያልተሳሰረ'}
              </span>
            </div>

            {householdName ? (
              <div className="space-y-2">
                <p className="text-sm font-bold text-white">{householdName}</p>
                {linkedFamilyMembers.length > 0 ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {linkedFamilyMembers.map((fm) => (
                      <button
                        key={fm.id}
                        type="button"
                        onClick={() => onSelectMember?.(fm)}
                        className="text-left p-2.5 rounded-xl bg-white/[0.08] hover:bg-white/[0.14] border border-white/12 transition-colors cursor-pointer"
                      >
                        <p className="text-xs font-bold text-white truncate">{fm.fullName}</p>
                        <p className="text-[11px] text-white/65 font-mono-num truncate">
                          {fm.phone}
                          {fm.zone ? ` · ${fm.zone.split('—')[0].trim()}` : ''}
                        </p>
                      </button>
                    ))}
                  </div>
                ) : (
                  <p className="text-[11px] text-white/68">
                    በዚህ የቤተሰብ ስም ሌላ የተመዘገበ አባል ገና አልተገኘም።
                  </p>
                )}
              </div>
            ) : (
              <p className="text-xs text-white/68">
                ለዚህ አባል የቤተሰብ ሊንክ ገና አልተመዘገበም።
              </p>
            )}
          </section>

          {/* ATTENDANCE & FELLOWSHIP ACTIVITY SUMMARY */}
          <section className="space-y-3">
            <h4 className="text-xs font-bold text-white flex items-center gap-1.5">
              <Activity className="w-4 h-4 text-[#8ef0d6]" />
              የህብረት ተሳትፎ እና አቴንዳንስ እንቅስቃሴ
            </h4>

            <div className="grid grid-cols-3 gap-2.5 text-center">
              <div className="rounded-xl bg-emerald-500/15 border border-emerald-400/30 p-3">
                <p className="text-[11px] text-emerald-200 inline-flex items-center gap-1">
                  <CheckCircle2 className="w-3 h-3" /> የተገኘበት (✓)
                </p>
                <p className="text-xl font-bold text-emerald-200 font-mono-num mt-0.5">
                  {totals.present}
                </p>
              </div>
              <div className="rounded-xl bg-rose-500/15 border border-rose-400/30 p-3">
                <p className="text-[11px] text-rose-200 inline-flex items-center gap-1">
                  <XCircle className="w-3 h-3" /> የቀረበት (✗)
                </p>
                <p className="text-xl font-bold text-rose-200 font-mono-num mt-0.5">
                  {totals.absent}
                </p>
              </div>
              <div className="rounded-xl bg-white/[0.08] border border-white/15 p-3">
                <p className="text-[11px] text-white/70">የተሳትፎ መጠን</p>
                <p className="text-xl font-bold text-[#e3fbb0] font-mono-num mt-0.5">
                  {totals.rate !== null ? `${totals.rate}%` : '—'}
                </p>
              </div>
            </div>

            {deptActivity.length === 0 ? (
              <p className="text-xs text-white/60 bg-white/[0.05] rounded-xl p-4 text-center">
                ይህ አባል እስካሁን በማንኛውም ህብረት ወይም ትምህርት ዘርፍ አልተመዘገበም።
              </p>
            ) : (
              <div className="space-y-2">
                {deptActivity.map((d) => (
                  <div
                    key={d.deptId}
                    className="rounded-xl bg-white/[0.06] border border-white/12 p-3 space-y-2"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-bold text-white flex items-center gap-1.5">
                        <Users className="w-3.5 h-3.5 text-[#8ef0d6]" />
                        {d.deptName}
                      </span>
                      <span className="text-[11px] font-semibold text-white/70">
                        {d.status === 'approved'
                          ? 'ንቁ አባል'
                          : d.status === 'pending'
                          ? 'በመጠባበቅ ላይ'
                          : 'የቀድሞ አባል'}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                      <div className="flex items-center gap-3 font-mono-num">
                        <span className="text-emerald-300 font-semibold">
                          ✓ ተገኝቷል፡ {d.presentCount}
                        </span>
                        <span className="text-rose-300 font-semibold">
                          ✗ ቀርቷል፡ {d.absences}
                        </span>
                      </div>
                      {d.lastStatus && (
                        <span
                          className={`text-[10px] font-semibold ${
                            d.lastStatus === 'present' ? 'text-emerald-300' : 'text-rose-300'
                          }`}
                        >
                          የመጨረሻው፡ {d.lastStatus === 'present' ? '✓ ተገኝቷል' : '✗ ቀርቷል'}
                          {d.lastAttendedDate ? ` (${d.lastAttendedDate})` : ''}
                        </span>
                      )}
                    </div>

                    {d.rate !== null && (
                      <div className="h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all ${
                            d.rate >= 70
                              ? 'bg-emerald-400'
                              : d.rate >= 40
                              ? 'bg-amber-400'
                              : 'bg-rose-400'
                          }`}
                          style={{ width: `${d.rate}%` }}
                        />
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* CONTACT & ADDRESS INFO */}
          <section className="rounded-2xl bg-white/[0.05] border border-white/12 p-4 space-y-2 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-white/65">ስልክ ቁጥር</span>
              <span className="font-mono-num font-bold text-white">{member.phone}</span>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-white/65">ቀጠና</span>
              <span className="font-semibold text-white">{member.zone || '—'}</span>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-white/65">አድራሻ</span>
              <span className="font-semibold text-white">{member.address || '—'}</span>
            </div>
            {member.pastoralNotes && (
              <div className="pt-2 border-t border-white/10">
                <p className="text-white/65 mb-0.5">የእረኝነት ማስታወሻ</p>
                <p className="text-white/85 leading-relaxed">{member.pastoralNotes}</p>
              </div>
            )}
          </section>

          {/* EXTENDED 5-STEP PROFILE SUMMARY */}
          <section className="rounded-2xl bg-white/[0.05] border border-white/12 p-4 space-y-3 text-xs">
            <div className="flex items-center justify-between gap-2">
              <h4 className="font-bold text-[#8ef0d6] flex items-center gap-1.5">
                <ClipboardList className="w-4 h-4" />
                ዝርዝር የአባልነት መረጃ (5 ደረጃ)
              </h4>
              {onEditExtendedProfile && (
                <button
                  type="button"
                  onClick={() => onEditExtendedProfile(member, extProfile)}
                  className="text-[11px] font-semibold text-[#e3fbb0] hover:underline cursor-pointer"
                >
                  {extProfile ? 'አስተካክል' : '+ ሙሉ ቅጽ ሙላ'}
                </button>
              )}
            </div>

            {loadingExt ? (
              <p className="text-white/55 text-[11px]">በመጫን ላይ...</p>
            ) : !extProfile ? (
              <p className="text-white/60 text-[11px]">
                ለዚህ አባል ተጨማሪ ዝርዝር መረጃ (ትምህርት፣ ስራ፣ ጋብቻ፣ የቀድሞ ቤ/ክ፣ የአገልግሎት ፍላጎት) ገና አልተሞላም።
              </p>
            ) : (
              <div className="space-y-3 text-[11px]">
                {(extProfile.gender || extProfile.birthDate || extProfile.idNumber || extProfile.languages?.length) && (
                  <div className="grid grid-cols-2 gap-x-3 gap-y-1.5 pb-2 border-b border-white/10">
                    {extProfile.gender && (
                      <div>
                        <span className="text-white/55">ጾታ፡ </span>
                        <span className="text-white font-semibold">{extProfile.gender}</span>
                      </div>
                    )}
                    {extProfile.birthDate && (
                      <div>
                        <span className="text-white/55">ልደት፡ </span>
                        <span className="text-white font-semibold">{extProfile.birthDate}</span>
                      </div>
                    )}
                    {extProfile.idNumber && (
                      <div className="col-span-2">
                        <span className="text-white/55">መታወቂያ፡ </span>
                        <span className="text-white font-semibold font-mono-num">
                          {extProfile.idType ? `${extProfile.idType} — ` : ''}
                          {extProfile.idNumber}
                        </span>
                      </div>
                    )}
                    {extProfile.languages && extProfile.languages.length > 0 && (
                      <div className="col-span-2">
                        <span className="text-white/55">ቋንቋ፡ </span>
                        <span className="text-white font-semibold">
                          {extProfile.languages.join('፣ ')}
                        </span>
                      </div>
                    )}
                  </div>
                )}

                {(eduEntries.length > 0 || extProfile.employmentStatus) && (
                  <div className="space-y-1.5 pb-2 border-b border-white/10">
                    {eduEntries.length > 0 && (
                      <p className="text-white/90 flex items-start gap-1.5">
                        <GraduationCap className="w-3.5 h-3.5 text-[#8ef0d6] shrink-0 mt-0.5" />
                        <span>
                          {eduEntries
                            .map((e) =>
                              e.fieldOfStudy ? `${e.level} (${e.fieldOfStudy})` : e.level
                            )
                            .join(' · ')}
                        </span>
                      </p>
                    )}
                    {extProfile.employmentStatus && (
                      <p className="text-white/90 flex items-start gap-1.5">
                        <Briefcase className="w-3.5 h-3.5 text-[#8ef0d6] shrink-0 mt-0.5" />
                        <span>
                          {extProfile.employmentStatus}
                          {extProfile.profession ? ` · ${extProfile.profession}` : ''}
                          {extProfile.workplace ? ` (${extProfile.workplace})` : ''}
                        </span>
                      </p>
                    )}
                  </div>
                )}

                {(extProfile.maritalStatus || childEntries.length > 0) && (
                  <div className="space-y-1 pb-2 border-b border-white/10">
                    {extProfile.maritalStatus && (
                      <p className="text-white/90 flex items-start gap-1.5">
                        <Heart className="w-3.5 h-3.5 text-rose-300 shrink-0 mt-0.5" />
                        <span>
                          {extProfile.maritalStatus}
                          {extProfile.spouseFirstName
                            ? ` — ${extProfile.spouseFirstName} ${extProfile.spouseFatherName || ''}`
                            : ''}
                          {extProfile.spouseSameChurch === false && extProfile.spouseChurchName
                            ? ` (${extProfile.spouseChurchName})`
                            : ''}
                        </span>
                      </p>
                    )}
                    {childEntries.length > 0 && (
                      <p className="text-white/80">
                        ልጆች ({childEntries.length})፡{' '}
                        {childEntries.map((c) => c.fullName).join('፣ ')}
                      </p>
                    )}
                  </div>
                )}

                {(extProfile.isTransfer || extProfile.previousFaith || extProfile.baptizedChurch || extProfile.inHomeFellowship) && (
                  <div className="space-y-1 pb-2 border-b border-white/10">
                    {extProfile.isTransfer && extProfile.prevChurchName && (
                      <p className="text-white/85">
                        <span className="text-white/55">የቀድሞ ቤ/ክ፡ </span>
                        {extProfile.prevChurchName}
                        {extProfile.prevLeaveReason ? ` (${extProfile.prevLeaveReason})` : ''}
                      </p>
                    )}
                    {extProfile.previousFaith && (
                      <p className="text-white/85">
                        <span className="text-white/55">የቀድሞ እምነት፡ </span>
                        {extProfile.previousFaith}
                        {extProfile.salvationDate ? ` · ደህንነት፡ ${extProfile.salvationDate}` : ''}
                      </p>
                    )}
                    {extProfile.baptizedChurch && (
                      <p className="text-white/85">
                        <span className="text-white/55">ጥምቀት፡ </span>
                        {extProfile.baptizedChurch}
                        {extProfile.baptismDate ? ` (${extProfile.baptismDate})` : ''}
                      </p>
                    )}
                    {extProfile.inHomeFellowship && (
                      <p className="text-white/85">
                        <span className="text-white/55">የቤት ህብረት፡ </span>
                        {extProfile.homeFellowshipType || 'አዎ'}
                        {extProfile.homeFellowshipLeader
                          ? ` — አስተባባሪ፡ ${extProfile.homeFellowshipLeader}`
                          : ''}
                      </p>
                    )}
                  </div>
                )}

                {extProfile.emergencyPhone && (
                  <p className="text-white/85">
                    <span className="text-white/55">የአደጋ ጊዜ ተጠሪ፡ </span>
                    {[extProfile.emergencyName, extProfile.emergencyFatherName]
                      .filter(Boolean)
                      .join(' ')}{' '}
                    ({extProfile.emergencyRelation || 'ተጠሪ'}) ·{' '}
                    <span className="font-mono-num">{extProfile.emergencyPhone}</span>
                  </p>
                )}

                {extProfile.servingInterests && extProfile.servingInterests.length > 0 && (
                  <div className="space-y-1">
                    <p className="text-white/55">ማገልገል የሚፈልጉበት ክፍል፡</p>
                    <div className="flex flex-wrap gap-1">
                      {extProfile.servingInterests.map((item) => (
                        <span
                          key={item}
                          className="px-2 py-0.5 rounded-md bg-[#3cc4b4]/18 text-[#8ef0d6] font-semibold"
                        >
                          {item}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </section>
        </div>

        {/* FOOTER ACTIONS */}
        <div className="p-4 border-t border-white/12 flex flex-wrap items-center justify-end gap-2 bg-white/[0.03]">
          {onEditExtendedProfile && (
            <button
              type="button"
              onClick={() => onEditExtendedProfile(member, extProfile)}
              className="min-h-[40px] px-3.5 py-2 rounded-xl border border-[#7ee8d0]/40 bg-[#3cc4b4]/15 hover:bg-[#3cc4b4]/25 text-xs font-semibold text-[#8ef0d6] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <ClipboardList className="w-3.5 h-3.5" />
              {extProfile ? 'ሙሉ ቅጽ አስተካክል' : 'ሙሉ ቅጽ ሙላ'}
            </button>
          )}
          <a
            href={`tel:${member.phone}`}
            className="min-h-[40px] px-4 py-2 rounded-xl spatial-mint-btn text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <PhoneCall className="w-3.5 h-3.5" />
            ደውል
          </a>
          {onOpenBadge && (
            <button
              type="button"
              onClick={() => onOpenBadge(member)}
              className="min-h-[40px] px-4 py-2 rounded-xl border border-white/20 hover:bg-white/12 text-xs font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer"
            >
              <QrCode className="w-3.5 h-3.5" />
              ባጅ ክፈት
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-semibold text-white cursor-pointer"
          >
            ዝጋ
          </button>
        </div>
      </div>
    </div>
  );
};
