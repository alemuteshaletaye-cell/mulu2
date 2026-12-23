import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Copy,
  ExternalLink,
  Eye,
  KeyRound,
  Save,
  Settings,
  ShieldCheck,
  Sparkles,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react';
import { ChurchConfig, Department, DepartmentSecret, DeptId, Member, PortalRoute } from '../types';
import { IssuedCredentialSlip } from './MembershipAdminPortal';

interface AllAdminPortalProps {
  churchConfig: ChurchConfig;
  departments: Department[];
  departmentSecrets: Record<DeptId, DepartmentSecret>;
  members: Member[];
  userEmail: string;
  onSaveConfig: (config: Omit<ChurchConfig, 'updatedAt'>) => Promise<void>;
  onNavigate: (route: PortalRoute) => void;
  onCreateDemoMember: () => Promise<(IssuedCredentialSlip & { memberId: string }) | null>;
  onSeedStarterData?: () => Promise<void>;
  onResetAllData?: () => Promise<void>;
  onPreviewAsMember: (memberId: string) => void;
  onNotify: (msg: string, isError?: boolean) => void;
}

export const AllAdminPortal: React.FC<AllAdminPortalProps> = ({
  churchConfig,
  departments,
  departmentSecrets,
  members,
  userEmail,
  onSaveConfig,
  onNavigate,
  onCreateDemoMember,
  onSeedStarterData,
  onResetAllData,
  onPreviewAsMember,
  onNotify,
}) => {
  const [pastorEmails, setPastorEmails] = useState('');
  const [financeEmails, setFinanceEmails] = useState('');
  const [membershipEmails, setMembershipEmails] = useState('');
  const [saving, setSaving] = useState(false);
  const [creatingDemo, setCreatingDemo] = useState(false);
  const [seedingStarter, setSeedingStarter] = useState(false);
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);
  const [resettingAll, setResettingAll] = useState(false);
  const [latestDemoCreds, setLatestDemoCreds] = useState<
    (IssuedCredentialSlip & { memberId: string }) | null
  >(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  useEffect(() => {
    setPastorEmails((churchConfig.pastorEmails || []).join(', '));
    setFinanceEmails((churchConfig.financeEmails || []).join(', '));
    setMembershipEmails((churchConfig.membershipEmails || []).join(', '));
  }, [churchConfig]);

  const parseList = (str: string) =>
    str
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean)
      .slice(0, 10);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onSaveConfig({
        pastorEmails: parseList(pastorEmails),
        financeEmails: parseList(financeEmails),
        membershipEmails: parseList(membershipEmails),
      });
    } finally {
      setSaving(false);
    }
  };

  const handleCopyText = (key: string, value: string, msg: string) => {
    navigator.clipboard?.writeText(value);
    setCopiedKey(key);
    onNotify(msg);
    window.setTimeout(() => setCopiedKey(null), 1600);
  };

  const copyLink = (route: PortalRoute, label: string) => {
    const baseUrl = window.location.href.split('#')[0];
    const full = `${baseUrl}#/${route}`;
    handleCopyText(`link-${route}`, full, `${label} (${full}) ተቀድቷል!`);
  };

  const handleCreateDemo = async () => {
    setCreatingDemo(true);
    try {
      const slip = await onCreateDemoMember();
      if (slip) setLatestDemoCreds(slip);
    } finally {
      setCreatingDemo(false);
    }
  };

  const handleSeedStarter = async () => {
    if (!onSeedStarterData) return;
    setSeedingStarter(true);
    try {
      await onSeedStarterData();
    } finally {
      setSeedingStarter(false);
    }
  };

  const digitalMembers = members.filter((m) => m.hasSmartphone !== false && m.hasCredentials);

  const portals: { route: PortalRoute; title: string; subtitle: string }[] = [
    {
      route: 'member',
      title: '1. የምዕመናን ገጽ (Member Sanctuary)',
      subtitle: 'ዕለታዊ ቃል፣ ንባብ፣ 10 ዘርፎች፣ QR ባጅ፣ አስራት እና የጸሎት ገጽ',
    },
    {
      route: 'pastor',
      title: '2. የመጋቢው ዳሽቦርድ (Senior Pastor)',
      subtitle: 'ዕለታዊ ስቱዲዮ፣ የእረኝነት ክትትል፣ ሪፖርቶች፣ የወጪ ፈቃድ እና የመሪ ኮዶች',
    },
    {
      route: 'leader',
      title: '3. የህብረት መሪዎች ፖርታል (10 Ministries)',
      subtitle: 'የአባላት ፈቃድ ማጽደቂያ፣ መገኘት፣ ሪፖርት መላኪያ እና የዘርፍ መልዕክቶች',
    },
    {
      route: 'finance',
      title: '4. የፋይናንስ እና ርህራሄ አስተዳደር (Finance)',
      subtitle: 'የአስራትና መባ ደረሰኝ ማረጋገጫ፣ የወጪ ጥያቄ እና የህትመት ደረሰኝ',
    },
    {
      route: 'membership-admin',
      title: '5. የአባላት መዝገብ እና ጽህፈት ቤት (Secretariat)',
      subtitle: 'ስማርትፎን/ከስማርትፎን ውጭ ምዝገባ፣ ቀጠና፣ ንብረት እና ምስክር ወረቀት',
    },
  ];

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      {/* HEADER + ALL-ACCESS OVERVIEW */}
      <section className="glass-panel rounded-3xl overflow-hidden">
        <div className="glass-hero-banner p-6 sm:p-7 text-white border-b border-white/15">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2 text-xs text-[#8ef0d6] mb-1">
                <Settings className="w-4 h-4" />
                <span>System Owner · All-Access Control Center</span>
              </div>
              <h2 className="text-xl font-bold">
                የሁሉም ፖርታሎች መግቢያ፣ የሙከራ አባል ፈጣሪ እና የተፈቀዱ ኢሜይሎች
              </h2>
              <p className="text-xs text-white/80 mt-1">
                አሁን በገቡበት <strong>{userEmail}</strong> ኢሜይል ሁሉንም 6 ፖርታሎች ያለ ገደብ መክፈትና መፈተሽ ይችላሉ።
              </p>
            </div>
            <div className="bg-white/12 backdrop-blur-md border border-white/20 rounded-[24px] px-4 py-2.5 text-xs">
              <p className="text-[#e3fbb0]">ንቁ የአስተዳዳሪ ደረጃ</p>
              <p className="font-bold text-white flex items-center gap-1.5 mt-0.5">
                <ShieldCheck className="w-4 h-4 text-[#8ef0d6]" />
                ሙሉ ፈቃድ (Full Super Admin)
              </p>
            </div>
          </div>
        </div>

        {/* 1-CLICK TEST MEMBER GENERATOR & MEMBER PORTAL PREVIEW */}
        <div className="p-6 border-b border-white/12 bg-white/[0.04] space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="space-y-1 max-w-2xl">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <KeyRound className="w-4 h-4 text-[#8ef0d6]" />
                የምዕመናን ገጽ መግቢያ እና የሙከራ አባል ፈጣሪ (1-Click Member Login)
              </h3>
              <p className="text-xs text-white/72 leading-relaxed">
                በመግቢያ ገጹ ላይ የአባላትን Username እና Password በመሞከር ለመግባት ወይም ሳይወጡ የምዕመናን ገጽን በሙሉ አገልግሎቶቹ ለማየት ከታች በ1-ጠቅታ የሙከራ አባል ይፍጠሩ።
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              {onSeedStarterData && (
                <button
                  type="button"
                  disabled={seedingStarter}
                  onClick={handleSeedStarter}
                  className="min-h-[44px] px-4 py-2.5 rounded-xl spatial-mint-btn disabled:opacity-60 text-xs font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap shadow-sm"
                >
                  <Sparkles className="w-4 h-4" />
                  {seedingStarter ? 'በማስገባት ላይ...' : 'ጅማሬ ናሙና መረጃ አስገባ'}
                </button>
              )}

              <button
                type="button"
                disabled={creatingDemo}
                onClick={handleCreateDemo}
                className="min-h-[44px] px-4 py-2.5 rounded-xl spatial-mint-btn disabled:opacity-60 text-xs font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap shadow-sm"
              >
                <UserPlus className="w-4 h-4" />
                {creatingDemo ? 'በመፍጠር ላይ...' : 'የሙከራ አባል መግቢያ ፍጠር'}
              </button>
            </div>
          </div>

          {latestDemoCreds && (
            <div className="rounded-xl border border-[#7ee8d0]/35 bg-[#3cc4b4]/16 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-bold text-[#e3fbb0]">
                  አዲስ የሙከራ አባል መግቢያ ተዘጋጅቷል! ({latestDemoCreds.fullName})
                </p>
                <button
                  type="button"
                  onClick={() => onPreviewAsMember(latestDemoCreds.memberId)}
                  className="px-3.5 py-1.5 rounded-lg spatial-mint-btn text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  <Eye className="w-3.5 h-3.5" />
                  በዚህ አባል ገጽ ክፈት (Preview)
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                <div className="glass-panel border border-[#7ee8d0]/30 rounded-lg p-2.5 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-[11px] text-white/62">Username</p>
                    <p className="font-mono-num font-bold text-white truncate">
                      {latestDemoCreds.username}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      handleCopyText(
                        'demo-user',
                        latestDemoCreds.username,
                        'የሙከራ Username ተቀድቷል!'
                      )
                    }
                    className="p-1.5 rounded-md hover:bg-white/12 text-white/72"
                  >
                    {copiedKey === 'demo-user' ? (
                      <Check className="w-3.5 h-3.5 text-emerald-600" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>

                <div className="glass-panel border border-[#7ee8d0]/30 rounded-lg p-2.5 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-[11px] text-white/62">Password</p>
                    <p className="font-mono-num font-bold text-white truncate">
                      {latestDemoCreds.password}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      handleCopyText(
                        'demo-pass',
                        latestDemoCreds.password,
                        'የሙከራ Password ተቀድቷል!'
                      )
                    }
                    className="p-1.5 rounded-md hover:bg-white/12 text-white/72"
                  >
                    {copiedKey === 'demo-pass' ? (
                      <Check className="w-3.5 h-3.5 text-emerald-600" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>

                <div className="glass-panel border border-[#7ee8d0]/30 rounded-lg p-2.5">
                  <p className="text-[11px] text-white/62">Badge Code</p>
                  <p className="font-mono-num font-bold text-[#8ef0d6]">
                    {latestDemoCreds.badgeCode}
                  </p>
                </div>
              </div>
            </div>
          )}

          {digitalMembers.length > 0 && (
            <div className="space-y-2">
              <p className="text-[11px] font-semibold text-white/62">
                በነባር አባላት ስም የምዕመናን ገጽን በቅድመ-ዕይታ ይክፈቱ ({digitalMembers.length})፦
              </p>
              <div className="flex flex-wrap gap-2">
                {digitalMembers.slice(0, 8).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => onPreviewAsMember(m.id)}
                    className="px-3 py-1.5 rounded-lg border border-white/20 glass-panel hover:border-[#1B6CA8] text-xs font-medium text-white/90 inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
                  >
                    <Eye className="w-3.5 h-3.5 text-[#8ef0d6]" />
                    <span>{m.fullName}</span>
                    {m.username && (
                      <span className="font-mono-num text-[11px] text-white/55">
                        @{m.username}
                      </span>
                    )}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* DIRECT PORTAL LAUNCHER */}
        <div className="p-6 divide-y divide-white/12">
          {portals.map((p) => (
            <div
              key={p.route}
              className="py-4 first:pt-0 last:pb-0 flex flex-wrap items-center justify-between gap-4"
            >
              <div className="min-w-0">
                <p className="text-sm font-bold text-white">{p.title}</p>
                <p className="text-xs text-white/62 mt-0.5">
                  {p.subtitle} · <span className="font-mono-num">#/{p.route}</span>
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => copyLink(p.route, p.title)}
                  className="px-3 py-1.5 rounded-lg border border-white/20 hover:bg-white/12 text-xs font-semibold text-white/85 inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  {copiedKey === `link-${p.route}` ? (
                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  ሊንክ ኮፒ
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate(p.route)}
                  className="px-3.5 py-1.5 rounded-lg spatial-mint-btn text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  ክፈት
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* 10 MINISTRIES LEADER ACCESS CODES REFERENCE */}
      <section className="glass-panel rounded-[24px] p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <Users className="w-4 h-4 text-[#8ef0d6]" />
              የ10ሩ የህብረት እና ትምህርት ዘርፍ መሪዎች የመግቢያ ኮዶች (Access Codes)
            </h3>
            <p className="text-xs text-white/62 mt-0.5">
              የዘርፍ መሪዎች ፖርታልን (#/leader) በየክፍሉ ለመፈተሽ ወይም ለመሪዎች ለመላክ እነዚህን ኮዶች ይጠቀሙ።
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('leader')}
            className="px-3.5 py-2 rounded-lg spatial-mint-btn text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            ወደ ህብረት መሪ ፖርታል ግባ
          </button>
        </div>

        {/* Mobile Cards for 10 Ministries */}
        <div className="md:hidden divide-y divide-white/12">
          {departments.map((dept) => {
            const sec = departmentSecrets[dept.id];
            const code = sec?.accessCode || 'N/A';
            return (
              <div key={dept.id} className="py-3 flex items-center justify-between gap-3">
                <div className="min-w-0 space-y-0.5">
                  <p className="text-xs font-bold text-white truncate">
                    {dept.name}
                  </p>
                  <p className="text-[11px] text-white/72 truncate">
                    {dept.leader} ·{' '}
                    <span className="font-mono-num">{sec?.leaderEmail || `${dept.id}@bolefgbc.org`}</span>
                  </p>
                  <p className="text-xs font-mono-num font-bold text-[#8ef0d6]">
                    PIN: {code}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    handleCopyText(`code-${dept.id}`, code, `የ${dept.name} ኮድ (${code}) ተቀድቷል!`)
                  }
                  className="min-h-[40px] px-3 py-1.5 rounded-lg border border-white/20 hover:bg-white/12 text-xs font-semibold text-white/90 inline-flex items-center gap-1 shrink-0"
                >
                  {copiedKey === `code-${dept.id}` ? (
                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  ኮፒ
                </button>
              </div>
            );
          })}
        </div>

        {/* Desktop Table */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-white/12 text-white/68">
                <th className="py-2.5 pr-3 font-semibold">የአገልግሎት ዘርፍ</th>
                <th className="py-2.5 pr-3 font-semibold">መሪ</th>
                <th className="py-2.5 pr-3 font-semibold">የመሪ ኢሜይል</th>
                <th className="py-2.5 pr-3 font-semibold">የመግቢያ ኮድ</th>
                <th className="py-2.5 text-right font-semibold">ቅዳ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/10/70">
              {departments.map((dept) => {
                const sec = departmentSecrets[dept.id];
                const code = sec?.accessCode || 'N/A';
                return (
                  <tr key={dept.id} className="hover:bg-white/[0.07]">
                    <td className="py-2.5 pr-3 font-semibold text-white">
                      {dept.name}
                    </td>
                    <td className="py-2.5 pr-3 text-white/80">{dept.leader}</td>
                    <td className="py-2.5 pr-3 font-mono-num text-white/68">
                      {sec?.leaderEmail || `${dept.id}@bolefgbc.org`}
                    </td>
                    <td className="py-2.5 pr-3 font-mono-num font-bold text-[#8ef0d6]">
                      {code}
                    </td>
                    <td className="py-2.5 text-right">
                      <button
                        type="button"
                        onClick={() =>
                          handleCopyText(
                            `code-${dept.id}`,
                            code,
                            `የ${dept.name} ኮድ (${code}) ተቀድቷል!`
                          )
                        }
                        className="px-2.5 py-1 rounded-md border border-white/20 hover:bg-white/12 text-[11px] font-semibold text-white/90 inline-flex items-center gap-1"
                      >
                        {copiedKey === `code-${dept.id}` ? (
                          <Check className="w-3 h-3 text-emerald-600" />
                        ) : (
                          <Copy className="w-3 h-3" />
                        )}
                        ኮፒ
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* AUTHORIZED GOOGLE STAFF EMAILS */}
      <section className="glass-panel rounded-[24px] p-6 space-y-4">
        <div>
          <h3 className="text-sm font-bold text-white">
            የተፈቀዱ የአመራር እና የጽህፈት ቤት Google ኢሜይሎች
          </h3>
          <p className="text-xs text-white/68 mt-0.5">
            የመጋቢውን፣ የፋይናንስ እና የአባላት መዝገብ አድሚን የተፈቀዱ ኢሜይሎችን (በኮማ በመለየት) እዚህ ማስተካከል ይችላሉ።
          </p>
        </div>

        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-white/80 mb-1.5">
                የመጋቢው ኢሜይሎች (Pastor)
              </label>
              <input
                type="text"
                value={pastorEmails}
                onChange={(e) => setPastorEmails(e.target.value)}
                placeholder="email1@gmail.com, email2@gmail.com"
                className="w-full px-3 py-2.5 rounded-lg ecms-input text-base sm:text-xs font-mono-num"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-white/80 mb-1.5">
                የፋይናንስ ኢሜይሎች (Finance)
              </label>
              <input
                type="text"
                value={financeEmails}
                onChange={(e) => setFinanceEmails(e.target.value)}
                placeholder="finance@gmail.com"
                className="w-full px-3 py-2.5 rounded-lg ecms-input text-base sm:text-xs font-mono-num"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-white/80 mb-1.5">
                የአባላት መዝገብ አድሚን ኢሜይሎች
              </label>
              <input
                type="text"
                value={membershipEmails}
                onChange={(e) => setMembershipEmails(e.target.value)}
                placeholder="office@gmail.com"
                className="w-full px-3 py-2.5 rounded-lg ecms-input text-base sm:text-xs font-mono-num"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="min-h-[44px] px-4 py-2 rounded-lg spatial-mint-btn disabled:opacity-60 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
          >
            <Save className="w-3.5 h-3.5" />
            {saving ? 'በማስቀመጥ ላይ...' : 'የተፈቀዱ ኢሜይሎችን አስቀምጥ'}
          </button>
        </form>
      </section>

      {/* RESET ALL CHURCH DATA TO 0 (FRESH START) */}
      {onResetAllData && (
        <section className="glass-panel-rose rounded-[24px] p-6 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="space-y-1 max-w-2xl">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-[#fda4cf]" />
                ሁሉንም መረጃ ወደ 0 ዳግም አስጀምር (Reset All Data)
              </h3>
              <p className="text-xs text-white/75 leading-relaxed">
                ሲስተሙን እንደ አዲስ ለመጀመር ሁሉንም የተመዘገቡ አባላት፣ ጸሎቶች፣ ደረሰኞች፣ ወጪዎች፣ ንብረቶች፣ ሪፖርቶች፣ መዝሙሮች እና ጉባኤዎች ያጸዳል። የ10ሩ ህብረቶች መዋቅር እና የተፈቀዱ አድሚን ኢሜይሎች ግን ይጠበቃሉ።
              </p>
            </div>

            {!confirmResetOpen && (
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {onSeedStarterData && (
                  <button
                    type="button"
                    disabled={seedingStarter || resettingAll}
                    onClick={handleSeedStarter}
                    className="min-h-[44px] px-4 py-2 rounded-xl spatial-mint-btn disabled:opacity-60 text-xs font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <Sparkles className="w-4 h-4" />
                    {seedingStarter ? 'በማስገባት ላይ...' : 'ናሙና መረጃ አስገባ (Sample)'}
                  </button>
                )}
                <button
                  type="button"
                  disabled={seedingStarter || resettingAll}
                  onClick={() => setConfirmResetOpen(true)}
                  className="min-h-[44px] px-4 py-2 rounded-xl border border-rose-400/50 bg-rose-500/20 hover:bg-rose-500/35 text-rose-100 text-xs font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                  ሁሉንም መረጃ 0 አድርግ
                </button>
              </div>
            )}
          </div>

          {confirmResetOpen && (
            <div className="rounded-2xl border border-rose-400/40 bg-black/30 p-4 flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs font-semibold text-rose-200">
                እርግጠኛ ነዎት? ይህ ተግባር ሁሉንም የተመዘገቡ መረጃዎች በቋሚነት ያጠፋል።
              </p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={resettingAll}
                  onClick={() => setConfirmResetOpen(false)}
                  className="min-h-[40px] px-4 py-2 rounded-xl spatial-btn-soft text-xs font-semibold"
                >
                  ሰርዝ
                </button>
                <button
                  type="button"
                  disabled={resettingAll}
                  onClick={async () => {
                    setResettingAll(true);
                    try {
                      await onResetAllData();
                      setConfirmResetOpen(false);
                    } finally {
                      setResettingAll(false);
                    }
                  }}
                  className="min-h-[40px] px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 disabled:opacity-60 text-white text-xs font-bold inline-flex items-center gap-1.5"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  {resettingAll ? 'በማጽዳት ላይ...' : 'አዎ፣ ሁሉንም ወደ 0 አስጀምር'}
                </button>
              </div>
            </div>
          )}
        </section>
      )}
    </div>
  );
};
