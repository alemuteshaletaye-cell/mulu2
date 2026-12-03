import React, { useMemo, useState } from 'react';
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
  CheckCircle2,
  Download,
  Flag,
  Search,
  ShieldAlert,
  Wallet,
} from 'lucide-react';
import { TitheReceipt, formatTimestamp } from '../types';
import { exportToCsv } from '../utils/exportCsv';
import { AnimatedCounter } from './AnimatedCounter';

interface FinancePortalProps {
  receipts: TitheReceipt[];
  blockedFraudCount: number;
  onUpdateReceiptStatus: (receipt: TitheReceipt, status: 'verified' | 'flagged') => Promise<void>;
  onNotify: (msg: string, isError?: boolean) => void;
}

export const FinancePortal: React.FC<FinancePortalProps> = ({
  receipts,
  blockedFraudCount,
  onUpdateReceiptStatus,
  onNotify,
}) => {
  const [filter, setFilter] = useState<'all' | 'pending' | 'verified' | 'flagged'>('all');
  const [search, setSearch] = useState('');

  const stats = useMemo(() => {
    const verifiedReceipts = receipts.filter((r) => r.status === 'verified');
    const pendingReceipts = receipts.filter((r) => r.status === 'pending');
    const verifiedTotal = verifiedReceipts.reduce((sum, r) => sum + Number(r.amount || 0), 0);
    const pendingTotal = pendingReceipts.reduce((sum, r) => sum + Number(r.amount || 0), 0);
    return {
      verifiedTotal,
      pendingTotal,
      pendingCount: pendingReceipts.length,
      verifiedCount: verifiedReceipts.length,
    };
  }, [receipts]);

  const breakdownData = useMemo(() => {
    const types: TitheReceipt['type'][] = ['አስራት (Tithe)', 'መባ (Offering)', 'የህንፃ ግንባታ'];
    return types.map((t) => ({
      name: t.split(' ')[0],
      የተረጋገጠ: receipts
        .filter((r) => r.type === t && r.status === 'verified')
        .reduce((s, r) => s + Number(r.amount || 0), 0),
      በመጠባበቅ: receipts
        .filter((r) => r.type === t && r.status === 'pending')
        .reduce((s, r) => s + Number(r.amount || 0), 0),
    }));
  }, [receipts]);

  const filteredReceipts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return receipts.filter((r) => {
      const matchFilter = filter === 'all' || r.status === filter;
      const matchQuery =
        !q ||
        r.memberName.toLowerCase().includes(q) ||
        r.ref.toLowerCase().includes(q) ||
        r.phone.toLowerCase().includes(q) ||
        r.type.toLowerCase().includes(q);
      return matchFilter && matchQuery;
    });
  }, [filter, receipts, search]);

  const handleExportCsv = () => {
    exportToCsv(
      `bole-fgbc-finance-ledger-${new Date().toISOString().slice(0, 10)}.csv`,
      ['Reference', 'አባል', 'ስልክ', 'ዘዴ', 'ዓይነት', 'መጠን (ብር)', 'ሁኔታ'],
      filteredReceipts.map((r) => [
        r.ref,
        r.memberName,
        r.phone,
        r.method,
        r.type,
        r.amount,
        r.status,
      ])
    );
    onNotify('የፋይናንስ ደረሰኝ መዝገብ በCSV ወርዷል!');
  };

  return (
    <div className="space-y-6">
      {/* KPI SUMMARY STRIP */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-[#002347] text-white rounded-2xl p-5">
          <div className="flex items-center justify-between text-xs text-blue-200 mb-2">
            <span>የተረጋገጠ አስራት እና መባ</span>
            <Wallet className="w-4 h-4 text-blue-300" />
          </div>
          <p className="text-2xl sm:text-3xl font-bold">
            <AnimatedCounter value={stats.verifiedTotal} duration={1100} />{' '}
            <span className="text-sm font-sans font-medium">ብር</span>
          </p>
          <p className="text-xs text-emerald-300 mt-1.5">
            <AnimatedCounter value={stats.verifiedCount} duration={850} />{' '}
            <span>የተረጋገጡ ደረሰኞች</span>
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 mb-2">
            <span>ማረጋገጫ የሚጠብቁ ደረሰኞች</span>
            <CheckCircle2 className="w-4 h-4 text-amber-600 dark:text-amber-400" />
          </div>
          <p className="text-2xl sm:text-3xl font-bold text-amber-600 dark:text-amber-400">
            <AnimatedCounter value={stats.pendingCount} duration={900} />
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5">
            <AnimatedCounter value={stats.pendingTotal} duration={1050} />{' '}
            <span>ብር በማጣራት ላይ</span>
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 mb-2">
            <span>የታገዱ የተደገሙ ቁጥሮች</span>
            <ShieldAlert className="w-4 h-4 text-[#D84374]" />
          </div>
          <p className="text-2xl sm:text-3xl font-bold text-[#D84374]">
            <AnimatedCounter value={blockedFraudCount} duration={750} />
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5">
            Unique Reference Database Shield ንቁ ነው
          </p>
        </div>
      </div>

      {/* CONTRIBUTION BREAKDOWN CHART */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              የገቢ ክፍፍል በስጦታ ዓይነት (ብር)
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              የተረጋገጠ እና በመጠባበቅ ላይ ያለ አስራት፣ መባ እና የህንፃ ግንባታ
            </p>
          </div>
        </div>
        <div className="h-52 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={breakdownData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" opacity={0.45} />
              <XAxis dataKey="name" tick={{ fontSize: 12 }} />
              <YAxis tick={{ fontSize: 11 }} />
              <Tooltip
                contentStyle={{
                  borderRadius: '10px',
                  border: '1px solid #cbd5e1',
                  fontSize: '12px',
                }}
              />
              <Bar dataKey="የተረጋገጠ" fill="#0066B3" radius={[6, 6, 0, 0]} />
              <Bar dataKey="በመጠባበቅ" fill="#D97706" radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </section>

      {/* VERIFICATION LEDGER TABLE */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
        <div className="p-5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
              የአስራት እና መባ ደረሰኞች ማረጋገጫ (Verification Ledger)
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              እያንዳንዱ ክፍያ በልዩ Transaction Reference ቁጥር ስለሚመዘገብ የተደገመ ደረሰኝ አይገባም
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="በስም ወይም በFT ቁጥር ፈልግ..."
                className="pl-8 pr-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100"
              />
            </div>

            <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
              {(
                [
                  ['all', 'ሁሉም'],
                  ['pending', 'የሚጠብቁ'],
                  ['verified', 'የተረጋገጡ'],
                  ['flagged', 'ተመልሰዋል'],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setFilter(key)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    filter === key
                      ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={handleExportCsv}
              className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              CSV
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          {filteredReceipts.length === 0 ? (
            <p className="py-12 text-center text-xs text-slate-500 dark:text-slate-400">
              በዚህ ማጣሪያ የተገኘ የአስራት/መባ ደረሰኝ የለም።
            </p>
          ) : (
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400 bg-slate-50/70 dark:bg-slate-900/60">
                  <th className="py-3 px-5 font-semibold">አባል እና ስልክ</th>
                  <th className="py-3 px-4 font-semibold">Reference / ዘዴ</th>
                  <th className="py-3 px-4 font-semibold">ዓይነት</th>
                  <th className="py-3 px-4 font-semibold text-right">መጠን (ብር)</th>
                  <th className="py-3 px-5 font-semibold text-right">ሁኔታ / እርምጃ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-xs">
                {filteredReceipts.map((r) => (
                  <tr
                    key={r.id}
                    className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
                  >
                    <td className="py-3.5 px-5">
                      <p className="font-semibold text-slate-900 dark:text-slate-100">
                        {r.memberName}
                      </p>
                      <p className="text-slate-500 dark:text-slate-400 font-mono-num mt-0.5">
                        {r.phone} · {formatTimestamp(r.createdAt)}
                      </p>
                    </td>
                    <td className="py-3.5 px-4">
                      <p className="font-mono-num font-bold text-[#003B6F] dark:text-blue-400">
                        {r.ref}
                      </p>
                      <p className="text-slate-500 dark:text-slate-400 mt-0.5">{r.method}</p>
                    </td>
                    <td className="py-3.5 px-4 text-slate-700 dark:text-slate-300 font-medium">
                      {r.type}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono-num font-bold text-slate-900 dark:text-slate-100">
                      {Number(r.amount || 0).toLocaleString()}
                    </td>
                    <td className="py-3.5 px-5 text-right">
                      {r.status === 'verified' ? (
                        <span className="font-semibold text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
                          ተረጋግጧል ✓
                        </span>
                      ) : (
                        <div className="inline-flex items-center gap-2 justify-end">
                          {r.status === 'flagged' && (
                            <span className="text-rose-600 dark:text-rose-400 font-semibold mr-1">
                              ተመልሷል
                            </span>
                          )}
                          <button
                            type="button"
                            onClick={() => onUpdateReceiptStatus(r, 'verified')}
                            className="px-3 py-1.5 rounded-lg bg-[#0066B3] hover:bg-[#003B6F] text-white font-semibold transition-colors whitespace-nowrap"
                          >
                            አረጋግጥ
                          </button>
                          {r.status !== 'flagged' && (
                            <button
                              type="button"
                              onClick={() => onUpdateReceiptStatus(r, 'flagged')}
                              className="p-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-500 hover:text-rose-600 hover:border-rose-400 transition-colors"
                              title="ችግር እንዳለበት ምልክት አድርግ"
                              aria-label="ችግር እንዳለበት ምልክት አድርግ"
                            >
                              <Flag className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </section>
    </div>
  );
};
