import React, { useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  KeyRound,
  QrCode,
  RefreshCw,
  Search,
  ShieldCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { Department, DeptId, Member, VALIDATION_LIMITS } from '../types';
import { exportToCsv } from '../utils/exportCsv';
import {
  generateOfficePassword,
  isValidUsername,
  normalizeUsername,
  suggestUsername,
} from '../utils/memberAuth';
import { AnimatedCounter } from './AnimatedCounter';

export interface IssuedCredentialSlip {
  fullName: string;
  badgeCode: string;
  username: string;
  password: string;
}

interface MembershipAdminPortalProps {
  members: Member[];
  departments: Department[];
  onRegisterOfficeMember: (payload: {
    fullName: string;
    phone: string;
    address: string;
    deptId: DeptId | '';
    username: string;
    password: string;
  }) => Promise<IssuedCredentialSlip | null>;
  onResetMemberCredentials: (
    member: Member,
    username: string,
    password: string
  ) => Promise<IssuedCredentialSlip | null>;
  onOpenBadge: (member: Member) => void;
  onNotify: (msg: string, isError?: boolean) => void;
}

export const MembershipAdminPortal: React.FC<MembershipAdminPortalProps> = ({
  members,
  departments,
  onRegisterOfficeMember,
  onResetMemberCredentials,
  onOpenBadge,
  onNotify,
}) => {
  // New member + credentials registration state
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [deptId, setDeptId] = useState<DeptId | ''>('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState(() => generateOfficePassword(8));
  const [submitting, setSubmitting] = useState(false);

  // One-time credential slip modal
  const [credentialSlip, setCredentialSlip] = useState<IssuedCredentialSlip | null>(null);
  const [copiedSlip, setCopiedSlip] = useState(false);

  // Reset / issue login modal for existing members
  const [resetTarget, setResetTarget] = useState<Member | null>(null);
  const [resetUsername, setResetUsername] = useState('');
  const [resetPassword, setResetPassword] = useState('');
  const [resetting, setResetting] = useState(false);

  // Directory filters
  const [search, setSearch] = useState('');
  const [deptFilter, setDeptFilter] = useState<DeptId | 'all' | 'none'>('all');

  const stats = useMemo(() => {
    const withCreds = members.filter((m) => m.hasCredentials || Boolean(m.username)).length;
    const inMinistries = members.filter((m) =>
      Object.values(m.deptStatus || {}).includes('approved')
    ).length;
    return {
      total: members.length,
      withCreds,
      inMinistries,
    };
  }, [members]);

  const filteredMembers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return members.filter((m) => {
      const matchText =
        !q ||
        m.fullName.toLowerCase().includes(q) ||
        m.phone.toLowerCase().includes(q) ||
        m.address.toLowerCase().includes(q) ||
        m.badgeCode.toLowerCase().includes(q) ||
        (m.username || '').toLowerCase().includes(q);
      if (!matchText) return false;

      if (deptFilter === 'all') return true;
      if (deptFilter === 'none') {
        return !Object.values(m.deptStatus || {}).includes('approved');
      }
      return m.deptStatus?.[deptFilter] === 'approved';
    });
  }, [deptFilter, members, search]);

  const handleAutoFillCredentials = () => {
    const suffix = String(Math.floor(1000 + Math.random() * 9000));
    setUsername(suggestUsername(fullName, suffix));
    setPassword(generateOfficePassword(8));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanUser = normalizeUsername(username);
    if (fullName.trim().length < 2 || phone.trim().length < 7 || address.trim().length < 2) {
      onNotify('እባክዎ ሙሉ ስም፣ ስልክ ቁጥር እና መኖሪያ ሰፈር በትክክል ያስገቡ።', true);
      return;
    }
    if (!isValidUsername(cleanUser)) {
      onNotify(
        'የተጠቃሚ ስም (Username) ከ3-32 የእንግሊዝኛ ፊደል/ቁጥር (a-z, 0-9, ., _, -) መሆን አለበት።',
        true
      );
      return;
    }
    if (password.trim().length < 6) {
      onNotify('የይለፍ ቃሉ (Password) ቢያንስ 6 ፊደላት/ቁጥሮች መሆን አለበት።', true);
      return;
    }

    const duplicateUsername = members.find(
      (m) => (m.username || '').toLowerCase() === cleanUser
    );
    if (duplicateUsername) {
      onNotify(`ይህ የተጠቃሚ ስም (@${cleanUser}) ቀድሞ ለሌላ አባል ተሰጥቷል!`, true);
      return;
    }

    setSubmitting(true);
    try {
      const slip = await onRegisterOfficeMember({
        fullName: fullName.trim().slice(0, VALIDATION_LIMITS.fullNameMax),
        phone: phone.trim().slice(0, VALIDATION_LIMITS.phoneMax),
        address: address.trim().slice(0, VALIDATION_LIMITS.addressMax),
        deptId,
        username: cleanUser,
        password: password.trim(),
      });
      if (slip) {
        setCredentialSlip(slip);
        setCopiedSlip(false);
        setFullName('');
        setPhone('');
        setAddress('');
        setDeptId('');
        setUsername('');
        setPassword(generateOfficePassword(8));
      }
    } finally {
      setSubmitting(false);
    }
  };

  const openResetModal = (m: Member) => {
    const suffix = m.badgeCode.slice(-4) || String(Math.floor(1000 + Math.random() * 9000));
    setResetTarget(m);
    setResetUsername(m.username || suggestUsername(m.fullName, suffix));
    setResetPassword(generateOfficePassword(8));
  };

  const handleResetSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetTarget) return;
    const cleanUser = normalizeUsername(resetUsername);
    if (!isValidUsername(cleanUser)) {
      onNotify(
        'የተጠቃሚ ስም (Username) ከ3-32 የእንግሊዝኛ ፊደል/ቁጥር (a-z, 0-9, ., _, -) መሆን አለበት።',
        true
      );
      return;
    }
    if (resetPassword.trim().length < 6) {
      onNotify('የይለፍ ቃሉ (Password) ቢያንስ 6 ፊደላት/ቁጥሮች መሆን አለበት።', true);
      return;
    }
    const duplicate = members.find(
      (m) => m.id !== resetTarget.id && (m.username || '').toLowerCase() === cleanUser
    );
    if (duplicate) {
      onNotify(`ይህ የተጠቃሚ ስም (@${cleanUser}) ቀድሞ ለሌላ አባል ተሰጥቷል!`, true);
      return;
    }

    setResetting(true);
    try {
      const slip = await onResetMemberCredentials(resetTarget, cleanUser, resetPassword.trim());
      if (slip) {
        setResetTarget(null);
        setCredentialSlip(slip);
        setCopiedSlip(false);
      }
    } finally {
      setResetting(false);
    }
  };

  const copySlipText = () => {
    if (!credentialSlip) return;
    const text = `የቦሌ ሙሉወንጌል አባል መግቢያ\nስም: ${credentialSlip.fullName}\nባጅ: ${credentialSlip.badgeCode}\nUsername: ${credentialSlip.username}\nPassword: ${credentialSlip.password}`;
    navigator.clipboard?.writeText(text);
    setCopiedSlip(true);
    onNotify('የአባሉ የመግቢያ መረጃ ተቀድቷል!');
  };

  const handleExportCsv = () => {
    exportToCsv(
      `bole-fgbc-membership-directory-${new Date().toISOString().slice(0, 10)}.csv`,
      ['መለያ ባጅ', 'ሙሉ ስም', 'Username', 'ስልክ ቁጥር', 'መኖሪያ ሰፈር', 'ዘርፎች'],
      filteredMembers.map((m) => [
        m.badgeCode,
        m.fullName,
        m.username || '-',
        m.phone,
        m.address,
        departments
          .filter((d) => m.deptStatus?.[d.id] === 'approved')
          .map((d) => d.name)
          .join(' / ') || 'አጠቃላይ ምዕመን',
      ])
    );
    onNotify('የአባላት መዝገብ በCSV ወርዷል!');
  };

  return (
    <div className="space-y-6">
      {/* LIVE OFFICE KPI STRIP WITH ANIMATED COUNTERS */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-[#002347] text-white rounded-2xl p-5">
          <div className="flex items-center justify-between text-xs text-blue-200 mb-2">
            <span>ጠቅላላ የተመዘገቡ አባላት</span>
            <Users className="w-4 h-4 text-blue-300" />
          </div>
          <p className="text-3xl font-bold">
            <AnimatedCounter value={stats.total} duration={950} />
          </p>
          <p className="text-xs text-blue-200 mt-1.5">በቦሌ አጥብያ ጽህፈት ቤት መዝገብ</p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 mb-2">
            <span>መግቢያ (Username/Password) የተሰጣቸው</span>
            <KeyRound className="w-4 h-4 text-[#0066B3] dark:text-blue-400" />
          </div>
          <p className="text-3xl font-bold text-[#0066B3] dark:text-blue-400">
            <AnimatedCounter value={stats.withCreds} duration={950} />
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5">
            በምስጠራ (PBKDF2) የተጠበቁ መለያዎች
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 mb-2">
            <span>በህብረቶች የታቀፉ አባላት</span>
            <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
          </div>
          <p className="text-3xl font-bold text-emerald-700 dark:text-emerald-400">
            <AnimatedCounter value={stats.inMinistries} duration={950} />
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5">
            ቢያንስ በአንድ የአገልግሎት ዘርፍ የጸደቁ
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* LEFT 4 COLS: OFFICE MEMBER REGISTRATION + USERNAME/PASSWORD ISSUANCE */}
        <section className="lg:col-span-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-4">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <UserPlus className="w-4 h-4 text-[#D84374]" />
              አዲስ አባል መመዝገቢያ እና መግቢያ መስጫ
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
              አባላት ወደ ሲስተሙ የሚገቡት እዚህ ጽህፈት ቤቱ በሚሰጣቸው Username እና Password ብቻ ነው።
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-3.5">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                ሙሉ ስም <span className="text-[#D84374]">*</span>
              </label>
              <input
                type="text"
                required
                maxLength={VALIDATION_LIMITS.fullNameMax}
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="ለምሳሌ ዳዊት ተስፋዬ ገብሬ"
                className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100"
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  ስልክ ቁጥር <span className="text-[#D84374]">*</span>
                </label>
                <input
                  type="tel"
                  required
                  maxLength={VALIDATION_LIMITS.phoneMax}
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="0911..."
                  className="w-full px-3 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-mono-num text-slate-900 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  መኖሪያ ሰፈር <span className="text-[#D84374]">*</span>
                </label>
                <input
                  type="text"
                  required
                  maxLength={VALIDATION_LIMITS.addressMax}
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="ቦሌ / ገርጂ"
                  className="w-full px-3 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                የሚያገለግሉበት / የታቀፉበት ዘርፍ
              </label>
              <select
                value={deptId}
                onChange={(e) => setDeptId(e.target.value as DeptId | '')}
                className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100"
              >
                <option value="">አጠቃላይ ምዕመን (ዘርፍ ያልመረጡ)</option>
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            </div>

            {/* OFFICE CREDENTIALS SUB-SECTION */}
            <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-[#0066B3] dark:text-blue-400">
                  የአባሉ መግቢያ (Username &amp; Password)
                </span>
                <button
                  type="button"
                  onClick={handleAutoFillCredentials}
                  className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 hover:text-[#0066B3] dark:hover:text-blue-400 inline-flex items-center gap-1 whitespace-nowrap"
                >
                  <RefreshCw className="w-3 h-3" />
                  ራስ-ሰር ፍጠር
                </button>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  የተጠቃሚ ስም (Username) <span className="text-[#D84374]">*</span>
                </label>
                <input
                  type="text"
                  required
                  maxLength={VALIDATION_LIMITS.usernameMax}
                  value={username}
                  onChange={(e) => setUsername(e.target.value.toLowerCase())}
                  placeholder="ለምሳሌ dawit.2026"
                  className="w-full px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-mono-num text-slate-900 dark:text-slate-100"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  የይለፍ ቃል (Password) <span className="text-[#D84374]">*</span>
                </label>
                <input
                  type="text"
                  required
                  minLength={6}
                  maxLength={40}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="ቢያንስ 6 ፊደል/ቁጥር"
                  className="w-full px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-mono-num font-bold text-slate-900 dark:text-slate-100"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-2.5 px-4 rounded-lg bg-[#0066B3] hover:bg-[#003B6F] disabled:opacity-60 text-white text-sm font-semibold transition-colors"
            >
              {submitting ? 'በመመዝገብ ላይ...' : 'አባሉን መዝግብ እና መግቢያ ፍጠር ✓'}
            </button>
          </form>
        </section>

        {/* RIGHT 8 COLS: MULTI-FIELD SEARCHABLE ALL-MEMBERS DIRECTORY */}
        <section className="lg:col-span-8 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
          <div className="p-5 border-b border-slate-200 dark:border-slate-800 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                  የሁሉም የቦሌ አጥብያ አባላት መዝገብ እና የመግቢያ ቁጥጥር
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  <AnimatedCounter value={filteredMembers.length} duration={500} /> /{' '}
                  <AnimatedCounter value={members.length} duration={500} /> አባላት
                </p>
              </div>
              <button
                type="button"
                onClick={handleExportCsv}
                className="px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                CSV አውርድ
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
              <div className="sm:col-span-8 relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="በስም፣ በUsername፣ በስልክ፣ በሰፈር ወይም በባጅ መለያ ፈልግ..."
                  className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100"
                />
              </div>

              <select
                value={deptFilter}
                onChange={(e) => setDeptFilter(e.target.value as DeptId | 'all' | 'none')}
                className="sm:col-span-4 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-medium text-slate-900 dark:text-slate-100"
              >
                <option value="all">ሁሉም ዘርፎች</option>
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
                <option value="none">ዘርፍ ያልመረጡ</option>
              </select>
            </div>
          </div>

          <div className="overflow-x-auto max-h-[34rem] overflow-y-auto">
            {filteredMembers.length === 0 ? (
              <p className="py-12 text-center text-xs text-slate-500 dark:text-slate-400">
                በዚህ ፍለጋ የተገኘ አባል የለም።
              </p>
            ) : (
              <table className="w-full text-left border-collapse">
                <thead className="sticky top-0 bg-slate-50 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                  <tr>
                    <th className="py-3 px-5 font-semibold">ሙሉ ስም እና Username</th>
                    <th className="py-3 px-4 font-semibold">ስልክ እና ሰፈር</th>
                    <th className="py-3 px-4 font-semibold">ዘርፍ</th>
                    <th className="py-3 px-5 font-semibold text-right">እርምጃዎች</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-xs">
                  {filteredMembers.map((m) => {
                    const depts = departments
                      .filter((d) => m.deptStatus?.[d.id] === 'approved')
                      .map((d) => d.name)
                      .join(' / ');
                    return (
                      <tr
                        key={m.id}
                        className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                      >
                        <td className="py-3 px-5">
                          <p className="font-semibold text-slate-900 dark:text-slate-100">
                            {m.fullName}
                          </p>
                          <p className="text-slate-500 dark:text-slate-400 font-mono-num mt-0.5">
                            {m.badgeCode} ·{' '}
                            {m.username ? (
                              <span className="text-[#0066B3] dark:text-blue-400 font-semibold">
                                @{m.username}
                              </span>
                            ) : (
                              <span className="font-sans text-amber-600 dark:text-amber-400">
                                መግቢያ አልተሰጠም
                              </span>
                            )}
                          </p>
                        </td>
                        <td className="py-3 px-4">
                          <p className="font-mono-num font-medium text-slate-800 dark:text-slate-200">
                            {m.phone}
                          </p>
                          <p className="text-slate-500 dark:text-slate-400 mt-0.5">{m.address}</p>
                        </td>
                        <td className="py-3 px-4 text-slate-600 dark:text-slate-300">
                          {depts || 'አጠቃላይ ምዕመን'}
                        </td>
                        <td className="py-3 px-5 text-right">
                          <div className="inline-flex items-center gap-2 justify-end">
                            <button
                              type="button"
                              onClick={() => openResetModal(m)}
                              className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 font-semibold inline-flex items-center gap-1 whitespace-nowrap"
                            >
                              <KeyRound className="w-3.5 h-3.5 text-[#D84374]" />
                              {m.username ? 'ቀይር' : 'መግቢያ ስጥ'}
                            </button>
                            <button
                              type="button"
                              onClick={() => onOpenBadge(m)}
                              className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 font-semibold inline-flex items-center gap-1 whitespace-nowrap"
                            >
                              <QrCode className="w-3.5 h-3.5 text-[#0066B3] dark:text-blue-400" />
                              ባጅ
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        </section>
      </div>

      {/* ISSUE / RESET MEMBER LOGIN MODAL */}
      {resetTarget && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setResetTarget(null);
          }}
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-md w-full overflow-hidden shadow-2xl">
            <div className="bg-[#002347] px-5 py-4 text-white flex items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold">የአባል መግቢያ ስጥ / አድስ</h3>
                <p className="text-xs text-blue-200 mt-0.5">{resetTarget.fullName}</p>
              </div>
              <button
                type="button"
                onClick={() => setResetTarget(null)}
                className="p-1.5 rounded-lg text-blue-200 hover:text-white hover:bg-white/10"
                aria-label="ዝጋ"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleResetSubmit} className="p-5 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  የተጠቃሚ ስም (Username)
                </label>
                <input
                  type="text"
                  required
                  value={resetUsername}
                  onChange={(e) => setResetUsername(e.target.value.toLowerCase())}
                  className="w-full px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-mono-num text-slate-900 dark:text-slate-100"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    አዲስ የይለፍ ቃል (Password)
                  </label>
                  <button
                    type="button"
                    onClick={() => setResetPassword(generateOfficePassword(8))}
                    className="text-[11px] font-semibold text-[#0066B3] dark:text-blue-400 hover:underline"
                  >
                    አዲስ ፍጠር
                  </button>
                </div>
                <input
                  type="text"
                  required
                  minLength={6}
                  value={resetPassword}
                  onChange={(e) => setResetPassword(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-mono-num font-bold text-slate-900 dark:text-slate-100"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setResetTarget(null)}
                  className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-300"
                >
                  ሰርዝ
                </button>
                <button
                  type="submit"
                  disabled={resetting}
                  className="px-4 py-2 rounded-lg bg-[#0066B3] hover:bg-[#003B6F] disabled:opacity-60 text-white text-xs font-semibold"
                >
                  {resetting ? 'በማስቀመጥ ላይ...' : 'መግቢያውን አጽድቅ'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ONE-TIME CREDENTIAL HANDOFF SLIP MODAL */}
      {credentialSlip && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setCredentialSlip(null);
          }}
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-md w-full overflow-hidden shadow-2xl">
            <div className="bg-emerald-700 px-5 py-4 text-white flex items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold">የአባል መግቢያ ተዘጋጅቷል ✓</h3>
                <p className="text-xs text-emerald-100 mt-0.5">
                  ይህን የይለፍ ቃል ለአባሉ ይስጡ (ለደህንነት ሲባል ከዚህ በኋላ አይታይም)
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCredentialSlip(null)}
                className="p-1.5 rounded-lg text-emerald-100 hover:text-white hover:bg-white/10"
                aria-label="ዝጋ"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <div className="rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-4 space-y-2.5 text-xs">
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500">ሙሉ ስም</span>
                  <span className="font-bold text-slate-900 dark:text-white">
                    {credentialSlip.fullName}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500">የባጅ መለያ</span>
                  <span className="font-mono-num font-bold text-[#0066B3] dark:text-blue-400">
                    {credentialSlip.badgeCode}
                  </span>
                </div>
                <div className="flex justify-between gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                  <span className="text-slate-500">Username</span>
                  <span className="font-mono-num font-bold text-slate-900 dark:text-white">
                    {credentialSlip.username}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500">Password</span>
                  <span className="font-mono-num font-bold text-[#D84374]">
                    {credentialSlip.password}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={copySlipText}
                  className="flex-1 py-2.5 px-4 rounded-lg bg-[#0066B3] hover:bg-[#003B6F] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors"
                >
                  {copiedSlip ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                  {copiedSlip ? 'ተቀድቷል!' : 'መግቢያውን ኮፒ አድርግ'}
                </button>
                <button
                  type="button"
                  onClick={() => setCredentialSlip(null)}
                  className="py-2.5 px-4 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-300"
                >
                  ዝጋ
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
