import React, { useEffect, useState } from 'react';
import { Copy, ExternalLink, Save, Settings } from 'lucide-react';
import { ChurchConfig, PortalRoute } from '../types';

interface AllAdminPortalProps {
  churchConfig: ChurchConfig;
  onSaveConfig: (config: Omit<ChurchConfig, 'updatedAt'>) => Promise<void>;
  onNavigate: (route: PortalRoute) => void;
  onNotify: (msg: string, isError?: boolean) => void;
}

export const AllAdminPortal: React.FC<AllAdminPortalProps> = ({
  churchConfig,
  onSaveConfig,
  onNavigate,
  onNotify,
}) => {
  const [pastorEmails, setPastorEmails] = useState('');
  const [financeEmails, setFinanceEmails] = useState('');
  const [membershipEmails, setMembershipEmails] = useState('');
  const [saving, setSaving] = useState(false);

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

  const copyLink = (route: PortalRoute, label: string) => {
    const baseUrl = window.location.href.split('#')[0];
    const full = `${baseUrl}#/${route}`;
    navigator.clipboard?.writeText(full);
    onNotify(`${label} (${full}) ተቀድቷል!`);
  };

  const portals: { route: PortalRoute; title: string; subtitle: string }[] = [
    {
      route: 'member',
      title: '1. የምዕመናን ገጽ (Member Portal)',
      subtitle: 'የአባልነት ምዝገባ፣ QR ባጅ፣ የመጋቢው መልዕክት፣ አስራት እና የጸሎት ገጽ',
    },
    {
      route: 'pastor',
      title: '2. የመጋቢው ዳሽቦርድ (Senior Pastor)',
      subtitle: 'ዕለታዊ ቃል መልቀቂያ፣ የአባላት ቀጥታ መልዕክት፣ 3+ ቀሪ ክትትል እና የመሪ ኮዶች',
    },
    {
      route: 'leader',
      title: '3. የህብረት መሪዎች ፖርታል (Ministry Leaders)',
      subtitle: 'የአባላት ፈቃድ ማጽደቂያ፣ QR የመገኘት ምዝገባ እና የህብረት መልዕክቶች',
    },
    {
      route: 'finance',
      title: '4. የፋይናንስ አድሚን (Finance Admin)',
      subtitle: 'የአስራትና መባ ደረሰኝ ማረጋገጫ እና የተደገመ ቁጥር መከላከያ',
    },
    {
      route: 'membership-admin',
      title: '5. የአባላት መዝገብ እና ጽህፈት ቤት (Membership Desk)',
      subtitle: 'ስማርት ስልክ የሌላቸው አባላት ምዝገባ፣ ፍለጋ እና የባጅ ህትመት',
    },
  ];

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
        <div className="bg-[#002347] p-6 text-white">
          <div className="flex items-center gap-2 text-xs text-blue-200 mb-1">
            <Settings className="w-4 h-4" />
            <span>System Owner · All-Admin Directory</span>
          </div>
          <h2 className="text-xl font-bold">
            የቦሌ አጥብያ የየክፍሉ ቀጥታ መግቢያ ሊንኮች እና የተፈቀዱ ኢሜይሎች
          </h2>
          <p className="text-xs text-blue-200 mt-1">
            የመጋቢውን፣ የፋይናንስ እና የአባላት መዝገብ አድሚን የተፈቀዱ ኢሜይሎችን እዚህ ማስተካከል ይችላሉ
          </p>
        </div>

        <form onSubmit={handleSave} className="p-6 space-y-4 border-b border-slate-200 dark:border-slate-800">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                የመጋቢው ኢሜይሎች (Pastor)
              </label>
              <input
                type="text"
                value={pastorEmails}
                onChange={(e) => setPastorEmails(e.target.value)}
                placeholder="email1@gmail.com, email2@gmail.com"
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-mono-num text-slate-900 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                የፋይናንስ ኢሜይሎች (Finance)
              </label>
              <input
                type="text"
                value={financeEmails}
                onChange={(e) => setFinanceEmails(e.target.value)}
                placeholder="finance@gmail.com"
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-mono-num text-slate-900 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                የአባላት መዝገብ አድሚን ኢሜይሎች
              </label>
              <input
                type="text"
                value={membershipEmails}
                onChange={(e) => setMembershipEmails(e.target.value)}
                placeholder="office@gmail.com"
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-mono-num text-slate-900 dark:text-slate-100"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="px-4 py-2 rounded-lg bg-[#0066B3] hover:bg-[#003B6F] disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
          >
            <Save className="w-3.5 h-3.5" />
            {saving ? 'በማስቀመጥ ላይ...' : 'የተፈቀዱ ኢሜይሎችን አስቀምጥ'}
          </button>
        </form>

        <div className="p-6 divide-y divide-slate-200 dark:divide-slate-800">
          {portals.map((p) => (
            <div
              key={p.route}
              className="py-4 first:pt-0 last:pb-0 flex flex-wrap items-center justify-between gap-4"
            >
              <div className="min-w-0">
                <p className="text-sm font-bold text-slate-900 dark:text-slate-100">{p.title}</p>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {p.subtitle} · <span className="font-mono-num">#/{p.route}</span>
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => copyLink(p.route, p.title)}
                  className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  <Copy className="w-3.5 h-3.5" />
                  ሊንክ ኮፒ
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate(p.route)}
                  className="px-3.5 py-1.5 rounded-lg bg-[#0066B3] hover:bg-[#003B6F] text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  ክፈት
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};
