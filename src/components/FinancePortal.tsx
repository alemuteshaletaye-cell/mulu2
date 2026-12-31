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
  ArrowDownCircle,
  CheckCircle2,
  Download,
  FileText,
  Flag,
  HeartHandshake,
  PlusCircle,
  Printer,
  Search,
  ShieldAlert,
  Wallet,
  X,
} from 'lucide-react';
import {
  ChurchExpense,
  ExpenseCategory,
  TitheReceipt,
  VALIDATION_LIMITS,
  formatTimestamp,
} from '../types';
import { exportToCsv } from '../utils/exportCsv';
import { exportToWord } from '../utils/exportWord';
import { AnimatedCounter } from './AnimatedCounter';
import { FgbcLogo } from './FgbcLogo';
import { HrPayrollManager } from './HrPayrollManager';

interface FinancePortalProps {
  receipts: TitheReceipt[];
  expenses: ChurchExpense[];
  blockedFraudCount: number;
  isPastor: boolean;
  onUpdateReceiptStatus: (receipt: TitheReceipt, status: 'verified' | 'flagged') => Promise<void>;
  onCreateExpense: (payload: {
    title: string;
    category: ExpenseCategory;
    amount: number;
    beneficiary: string;
    note: string;
  }) => Promise<void>;
  onDecideExpense: (expense: ChurchExpense, status: 'approved' | 'rejected') => Promise<void>;
  userUid?: string;
  onNotify: (msg: string, isError?: boolean) => void;
}

const EXPENSE_CATEGORIES: ExpenseCategory[] = [
  'የአገልግሎት ወጪ',
  'የርህራሄ እና እርዳታ (Charity)',
  'የህንፃ እና ጥገና',
  'የቢሮ እና መገልገያ',
  'ልዩ ወጪ',
];

export const FinancePortal: React.FC<FinancePortalProps> = ({
  receipts,
  expenses,
  blockedFraudCount,
  isPastor,
  onUpdateReceiptStatus,
  onCreateExpense,
  onDecideExpense,
  userUid = '',
  onNotify,
}) => {
  const [tab, setTab] = useState<'income' | 'expenses' | 'payroll'>('income');
  const [filter, setFilter] = useState<'all' | 'pending' | 'verified' | 'flagged'>('all');
  const [search, setSearch] = useState('');
  const [printReceipt, setPrintReceipt] = useState<TitheReceipt | null>(null);

  // New expense / charity aid state
  const [expTitle, setExpTitle] = useState('');
  const [expCategory, setExpCategory] = useState<ExpenseCategory>('የርህራሄ እና እርዳታ (Charity)');
  const [expAmount, setExpAmount] = useState('');
  const [expBeneficiary, setExpBeneficiary] = useState('');
  const [expNote, setExpNote] = useState('');
  const [savingExp, setSavingExp] = useState(false);

  const stats = useMemo(() => {
    const verifiedReceipts = receipts.filter((r) => r.status === 'verified');
    const pendingReceipts = receipts.filter((r) => r.status === 'pending');
    const verifiedTotal = verifiedReceipts.reduce((sum, r) => sum + Number(r.amount || 0), 0);
    const pendingTotal = pendingReceipts.reduce((sum, r) => sum + Number(r.amount || 0), 0);

    const approvedExpenses = expenses
      .filter((e) => e.status === 'approved')
      .reduce((sum, e) => sum + Number(e.amount || 0), 0);
    const pendingExpensesCount = expenses.filter((e) => e.status === 'pending_pastor').length;
    const charityTotal = expenses
      .filter((e) => e.status === 'approved' && e.category.includes('ርህራሄ'))
      .reduce((sum, e) => sum + Number(e.amount || 0), 0);

    return {
      verifiedTotal,
      pendingTotal,
      pendingCount: pendingReceipts.length,
      verifiedCount: verifiedReceipts.length,
      approvedExpenses,
      pendingExpensesCount,
      charityTotal,
      netBalance: Math.max(0, verifiedTotal - approvedExpenses),
    };
  }, [expenses, receipts]);

  const breakdownData = useMemo(() => {
    const types: TitheReceipt['type'][] = ['አስራት (Tithe)', 'መባ (Offering)', 'የህንፃ ግንባታ'];
    return [
      ...types.map((t) => ({
        name: t.split(' ')[0],
        ገቢ_የተረጋገጠ: receipts
          .filter((r) => r.type === t && r.status === 'verified')
          .reduce((s, r) => s + Number(r.amount || 0), 0),
        ወጪ_የጸደቀ: 0,
      })),
      {
        name: 'ወጪ/እርዳታ',
        ገቢ_የተረጋገጠ: 0,
        ወጪ_የጸደቀ: stats.approvedExpenses,
      },
    ];
  }, [receipts, stats.approvedExpenses]);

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

  const handleSubmitExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Number(expAmount);
    if (expTitle.trim().length < 2 || expBeneficiary.trim().length < 2 || !Number.isFinite(amt) || amt < 1) {
      onNotify('እባክዎ የወጪውን ርዕስ፣ ተቀባይ እና ትክክለኛ መጠን ያስገቡ።', true);
      return;
    }
    setSavingExp(true);
    try {
      await onCreateExpense({
        title: expTitle.trim().slice(0, VALIDATION_LIMITS.expenseTitleMax),
        category: expCategory,
        amount: amt,
        beneficiary: expBeneficiary.trim(),
        note: expNote.trim(),
      });
      setExpTitle('');
      setExpAmount('');
      setExpBeneficiary('');
      setExpNote('');
    } finally {
      setSavingExp(false);
    }
  };

  const handleExportIncomeCsv = () => {
    exportToCsv(
      `bole-ecms-income-ledger-${new Date().toISOString().slice(0, 10)}.csv`,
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
    onNotify('የገቢ ደረሰኝ መዝገብ በExcel/CSV ወርዷል!');
  };

  const handleExportIncomeWord = () => {
    const total = filteredReceipts.reduce((s, r) => s + Number(r.amount || 0), 0);
    exportToWord({
      filename: `bole-ecms-income-ledger-${new Date().toISOString().slice(0, 10)}.doc`,
      title: 'የገቢ እና የአስራት/መባ ደረሰኝ መዝገብ',
      subtitle: 'የፋይናንስ ክፍል ሪፖርት',
      headers: ['Reference', 'አባል', 'ስልክ', 'ዘዴ', 'ዓይነት', 'መጠን (ብር)', 'ሁኔታ'],
      rows: filteredReceipts.map((r) => [
        r.ref,
        r.memberName,
        r.phone,
        r.method,
        r.type,
        r.amount,
        r.status,
      ]),
      summaryText: `ጠቅላላ መጠን፡ ${total.toLocaleString()} ብር`,
      orientation: 'landscape',
    });
    onNotify('የገቢ ደረሰኝ መዝገብ በWord (.doc) ወርዷል!');
  };

  const handleExportExpensesCsv = () => {
    exportToCsv(
      `bole-ecms-expenses-${new Date().toISOString().slice(0, 10)}.csv`,
      ['ርዕስ', 'ምድብ', 'ተቀባይ', 'መጠን (ብር)', 'ሁኔታ', 'ማስታወሻ'],
      expenses.map((e) => [e.title, e.category, e.beneficiary, e.amount, e.status, e.note || '-'])
    );
    onNotify('የወጪ እና የርህራሄ እርዳታ ሪፖርት በExcel/CSV ወርዷል!');
  };

  const handleExportExpensesWord = () => {
    const total = expenses.reduce((s, e) => s + Number(e.amount || 0), 0);
    exportToWord({
      filename: `bole-ecms-expenses-${new Date().toISOString().slice(0, 10)}.doc`,
      title: 'የወጪ እና የርህራሄ እርዳታ ሪፖርት',
      subtitle: 'የፋይናንስ ክፍል ሪፖርት',
      headers: ['ርዕስ', 'ምድብ', 'ተቀባይ', 'መጠን (ብር)', 'ሁኔታ', 'ማስታወሻ'],
      rows: expenses.map((e) => [e.title, e.category, e.beneficiary, e.amount, e.status, e.note || '-']),
      summaryText: `ጠቅላላ ወጪ፡ ${total.toLocaleString()} ብር`,
    });
    onNotify('የወጪ እና የርህራሄ እርዳታ ሪፖርት በWord (.doc) ወርዷል!');
  };

  const handlePrintOfficialReceipt = () => {
    document.body.classList.add('print-cert-mode');
    window.print();
    setTimeout(() => document.body.classList.remove('print-cert-mode'), 500);
  };

  return (
    <div className="space-y-6">
      {/* ARCHITECTURAL 4-COLUMN TREASURY KPI STRIP */}
      <div className="glass-panel rounded-3xl overflow-hidden grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-white/12">
        <div className="glass-hero-banner text-white p-5 sm:p-6">
          <div className="flex items-center justify-between text-xs text-[#8ef0d6] mb-2">
            <span>የተረጋገጠ ገቢ (አስራት/መባ)</span>
            <Wallet className="w-4 h-4 text-[#e3fbb0]" />
          </div>
          <p className="text-2xl font-bold tabular-nums">
            <AnimatedCounter value={stats.verifiedTotal} duration={1100} />{' '}
            <span className="text-xs font-sans font-medium">ብር</span>
          </p>
          <p className="text-xs text-[#e3fbb0] mt-1.5">
            <AnimatedCounter value={stats.verifiedCount} duration={800} /> የተረጋገጡ ደረሰኞች
          </p>
        </div>

        <div className="p-5 sm:p-6">
          <div className="flex items-center justify-between text-xs text-white/62 mb-2">
            <span>የጸደቁ ወጪዎች እና ርህራሄ</span>
            <ArrowDownCircle className="w-4 h-4 text-brand-rose" />
          </div>
          <p className="text-2xl font-bold text-brand-rose tabular-nums">
            <AnimatedCounter value={stats.approvedExpenses} duration={1000} />{' '}
            <span className="text-xs font-sans font-medium">ብር</span>
          </p>
          <p className="text-xs text-white/62 mt-1.5">
            የርህራሄ እርዳታ፡ {stats.charityTotal.toLocaleString()} ብር
          </p>
        </div>

        <div className="p-5 sm:p-6">
          <div className="flex items-center justify-between text-xs text-white/62 mb-2">
            <span>የተጣራ ቀሪ ሂሳብ (Net)</span>
            <HeartHandshake className="w-4 h-4 text-emerald-600" />
          </div>
          <p className="text-2xl font-bold text-[#8ef0d6] tabular-nums">
            <AnimatedCounter value={stats.netBalance} duration={1050} />{' '}
            <span className="text-xs font-sans font-medium">ብር</span>
          </p>
          <p className="text-xs text-white/62 mt-1.5">
            {stats.pendingCount} ደረሰኝ · {stats.pendingExpensesCount} የመጋቢ ፈቃድ
          </p>
        </div>

        <div className="p-5 sm:p-6">
          <div className="flex items-center justify-between text-xs text-white/62 mb-2">
            <span>የታገዱ የተደገሙ ቁጥሮች</span>
            <ShieldAlert className="w-4 h-4 text-amber-600" />
          </div>
          <p className="text-2xl font-bold text-[#fde68a] tabular-nums">
            <AnimatedCounter value={blockedFraudCount} duration={750} />
          </p>
          <p className="text-xs text-white/62 mt-1.5">
            Unique Reference Shield ንቁ ነው
          </p>
        </div>
      </div>

      {/* INCOME VS EXPENSES ANALYTICS CHART */}
      <section className="glass-panel rounded-3xl p-5 sm:p-6">
        <div className="mb-4">
          <h3 className="text-sm font-bold text-white">
            የገቢ እና የወጪ ንጽጽር (ብር)
          </h3>
          <p className="text-xs text-white/62">
            አስራት በኩራት፣ መባ፣ የህንፃ ግንባታ እና በዋና መጋቢው የጸደቁ ወጪዎች
          </p>
        </div>
        <div className="h-52 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={breakdownData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" opacity={0.4} />
              <XAxis dataKey="name" tick={{ fontSize: 12 }} />
              <YAxis tick={{ fontSize: 11 }} />
              <Tooltip />
              <Bar dataKey="ገቢ_የተረጋገጠ" fill="#1B6CA8" radius={[6, 6, 0, 0]} />
              <Bar dataKey="ወጪ_የጸደቀ" fill="#D14B72" radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </section>

      {/* CLEAN 2-TAB TREASURY SWITCHER WITH NUMERIC BADGES */}
      <div className="flex items-center gap-1 p-1 rounded-[24px] bg-white/[0.08] border border-white/12 w-full sm:w-fit overflow-x-auto no-scrollbar">
        <button
          type="button"
          onClick={() => setTab('income')}
          className={`min-h-[42px] px-4 py-2 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 ${
            tab === 'income'
              ? 'bg-white text-[#0c2b27] shadow-sm'
              : 'text-white/72 hover:text-white'
          }`}
        >
          <span>የገቢ ደረሰኞች ({receipts.length})</span>
          {receipts.filter((r) => r.status === 'pending').length > 0 && (
            <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-rose-500 text-white text-[10px] font-bold font-mono-num inline-flex items-center justify-center">
              {receipts.filter((r) => r.status === 'pending').length}
            </span>
          )}
        </button>
        <button
          type="button"
          onClick={() => setTab('expenses')}
          className={`min-h-[42px] px-4 py-2 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 ${
            tab === 'expenses'
              ? 'bg-white text-[#0c2b27] shadow-sm'
              : 'text-white/72 hover:text-white'
          }`}
        >
          <span>ወጪዎች እና የርህራሄ እርዳታ ({expenses.length})</span>
          {expenses.filter((e) => e.status === 'pending_pastor').length > 0 && (
            <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-amber-500 text-[#0c2b27] text-[10px] font-bold font-mono-num inline-flex items-center justify-center">
              {expenses.filter((e) => e.status === 'pending_pastor').length}
            </span>
          )}
        </button>
        <button
          type="button"
          onClick={() => setTab('payroll')}
          className={`min-h-[42px] px-4 py-2 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 ${
            tab === 'payroll'
              ? 'bg-white text-[#0c2b27] shadow-sm'
              : 'text-white/72 hover:text-white'
          }`}
        >
          <span>የሰራተኞች ደመወዝ (HR / Payroll)</span>
        </button>
      </div>

      {tab === 'payroll' && (
        <HrPayrollManager userUid={userUid} onNotify={onNotify} />
      )}

      {/* TAB 1: INCOME VERIFICATION LEDGER + PRINTABLE RECEIPT */}
      {tab === 'income' && (
        <section className="glass-panel rounded-3xl overflow-hidden">
          <div className="p-5 sm:p-6 border-b border-white/12 flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="text-base font-bold text-white">
                የአስራት እና መባ ደረሰኞች ማረጋገጫ
              </h2>
              <p className="text-xs text-white/62 mt-0.5">
                እያንዳንዱ ደረሰኝ ሲረጋገጥ ኦፊሴላዊ የህትመት ደረሰኝ ማውጣት ይቻላል
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
              <div className="relative flex-1 sm:flex-initial min-w-[180px]">
                <Search className="w-3.5 h-3.5 text-white/55 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="በስም ወይም በFT ቁጥር..."
                  className="w-full pl-8 pr-3 py-2 rounded-lg ecms-input text-base sm:text-xs"
                />
              </div>

              <div className="flex items-center gap-1 p-1 bg-white/[0.09] rounded-lg overflow-x-auto no-scrollbar max-w-full">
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
                    className={`min-h-[36px] px-2.5 py-1 text-xs font-semibold rounded-md whitespace-nowrap shrink-0 ${
                      filter === key
                        ? 'bg-white text-[#0c2b27] shadow-sm'
                        : 'text-white/80'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={handleExportIncomeCsv}
                className="min-h-[40px] px-3 py-1.5 rounded-lg border border-white/20 text-xs font-semibold text-white/90 inline-flex items-center gap-1"
              >
                <Download className="w-3.5 h-3.5" />
                Excel/CSV
              </button>
              <button
                type="button"
                onClick={handleExportIncomeWord}
                className="min-h-[40px] px-3 py-1.5 rounded-lg bg-[#3cc4b4]/20 hover:bg-[#3cc4b4]/30 border border-[#7ee8d0]/40 text-[#e3fbb0] text-xs font-semibold inline-flex items-center gap-1"
              >
                <FileText className="w-3.5 h-3.5" />
                Word (.doc)
              </button>
            </div>
          </div>

          {filteredReceipts.length === 0 ? (
            <p className="py-12 text-center text-xs text-white/62">
              በዚህ ማጣሪያ የተገኘ የገቢ ደረሰኝ የለም።
            </p>
          ) : (
            <>
              {/* Mobile Stacked Cards */}
              <div className="md:hidden divide-y divide-white/12">
                {filteredReceipts.map((r) => (
                  <div key={r.id} className="p-4 space-y-2.5">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-white truncate">
                          {r.memberName}
                        </p>
                        <p className="text-xs font-mono-num text-white/68">
                          {r.phone} · {r.method}
                        </p>
                      </div>
                      <p className="text-sm font-mono-num font-bold text-[#8ef0d6] shrink-0">
                        {Number(r.amount).toLocaleString()} ብር
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-mono-num font-semibold text-white/90">
                        {r.ref} · {r.type}
                      </span>
                      <span className="text-[11px] text-white/62">
                        {formatTimestamp(r.createdAt)}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 pt-1">
                      {r.status !== 'verified' && (
                        <button
                          type="button"
                          onClick={() => onUpdateReceiptStatus(r, 'verified')}
                          className="flex-1 min-h-[42px] px-3 py-2 rounded-lg spatial-mint-btn text-xs font-semibold inline-flex items-center justify-center gap-1"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          አረጋግጥ
                        </button>
                      )}
                      {r.status === 'pending' && (
                        <button
                          type="button"
                          onClick={() => onUpdateReceiptStatus(r, 'flagged')}
                          className="flex-1 min-h-[42px] px-3 py-2 rounded-lg bg-rose-500/18 text-[#fda4cf] border border-[#fda4cf]/30 text-xs font-semibold inline-flex items-center justify-center gap-1"
                        >
                          <Flag className="w-3.5 h-3.5" />
                          መልስ
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setPrintReceipt(r)}
                        className="min-h-[42px] px-3 py-2 rounded-lg border border-white/20 text-white/90 text-xs font-semibold inline-flex items-center justify-center gap-1"
                      >
                        <Printer className="w-3.5 h-3.5" />
                        ደረሰኝ
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              {/* Desktop Ledger Table */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-white/12 text-white/68 bg-white/[0.04]">
                      <th className="py-3 px-5 font-semibold">አባል እና ስልክ</th>
                      <th className="py-3 px-4 font-semibold">Reference / ዘዴ</th>
                      <th className="py-3 px-4 font-semibold">ዓይነት</th>
                      <th className="py-3 px-4 font-semibold text-right">መጠን (ብር)</th>
                      <th className="py-3 px-5 font-semibold text-right">ሁኔታ / እርምጃ</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/12">
                    {filteredReceipts.map((r) => (
                      <tr key={r.id}>
                        <td className="py-3.5 px-5">
                          <p className="font-bold text-white">{r.memberName}</p>
                          <p className="font-mono-num text-[11px] text-white/68">{r.phone}</p>
                        </td>
                        <td className="py-3.5 px-4">
                          <p className="font-mono-num font-bold text-[#8ef0d6]">
                            {r.ref}
                          </p>
                          <p className="text-[11px] text-white/62">
                            {r.method} · {formatTimestamp(r.createdAt)}
                          </p>
                        </td>
                        <td className="py-3.5 px-4 text-white/80">{r.type}</td>
                        <td className="py-3.5 px-4 text-right font-mono-num font-bold text-white">
                          {Number(r.amount).toLocaleString()}
                        </td>
                        <td className="py-3.5 px-5 text-right">
                          <div className="inline-flex items-center justify-end gap-1.5">
                            {r.status !== 'verified' && (
                              <button
                                type="button"
                                onClick={() => onUpdateReceiptStatus(r, 'verified')}
                                className="px-2.5 py-1.5 rounded-lg spatial-mint-btn font-semibold inline-flex items-center gap-1"
                              >
                                <CheckCircle2 className="w-3 h-3" />
                                አረጋግጥ
                              </button>
                            )}
                            {r.status === 'pending' && (
                              <button
                                type="button"
                                onClick={() => onUpdateReceiptStatus(r, 'flagged')}
                                className="px-2.5 py-1.5 rounded-lg bg-rose-500/18 text-[#fda4cf] font-semibold inline-flex items-center gap-1"
                              >
                                <Flag className="w-3 h-3" />
                                መልስ
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => setPrintReceipt(r)}
                              className="p-2 rounded-lg border border-white/20 hover:bg-white/12 text-white/85"
                              aria-label="ደረሰኝ አትም"
                            >
                              <Printer className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </section>
      )}

      {/* TAB 2: EXPENSES & CHARITY / MERCY AID WITH PASTOR APPROVAL WORKFLOW */}
      {tab === 'expenses' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <section className="lg:col-span-4 glass-panel rounded-[24px] p-5 sm:p-6 space-y-4">
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <PlusCircle className="w-4 h-4 text-brand-rose" />
              የወጪ / የርህራሄ እርዳታ ጥያቄ መዝግብ
            </h3>
            <p className="text-xs text-white/68">
              እያንዳንዱ ወጪ ከመፈጸሙ በፊት በዋና መጋቢው ዳሽቦርድ ቀርቦ ይጸድቃል።
            </p>
            <form onSubmit={handleSubmitExpense} className="space-y-3">
              <input
                type="text"
                required
                value={expTitle}
                onChange={(e) => setExpTitle(e.target.value)}
                placeholder="የወጪው ርዕስ (ምሳሌ: ለተቸገሩ ቤተሰቦች ድጋፍ)"
                className="w-full px-3 py-2.5 rounded-xl ecms-input text-base sm:text-xs"
              />
              <select
                value={expCategory}
                onChange={(e) => setExpCategory(e.target.value as ExpenseCategory)}
                className="w-full px-3 py-2.5 rounded-xl ecms-input text-base sm:text-xs"
              >
                {EXPENSE_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <input
                  type="number"
                  min={1}
                  required
                  value={expAmount}
                  onChange={(e) => setExpAmount(e.target.value)}
                  placeholder="መጠን (ብር)"
                  className="px-3 py-2.5 rounded-xl ecms-input text-base sm:text-xs font-mono-num"
                />
                <input
                  type="text"
                  required
                  value={expBeneficiary}
                  onChange={(e) => setExpBeneficiary(e.target.value)}
                  placeholder="ተቀባይ / ዘርፍ"
                  className="px-3 py-2.5 rounded-xl ecms-input text-base sm:text-xs"
                />
              </div>
              <textarea
                rows={2}
                value={expNote}
                onChange={(e) => setExpNote(e.target.value)}
                placeholder="ዝርዝር ማብራሪያ (አማራጭ)"
                className="w-full px-3 py-2.5 rounded-xl ecms-input text-base sm:text-xs"
              />
              <button
                type="submit"
                disabled={savingExp}
                className="w-full min-h-[44px] py-2.5 rounded-xl bg-[#D14B72] hover:bg-[#b53a5e] text-white text-xs font-semibold"
              >
                {savingExp ? 'በመላክ ላይ...' : 'ለዋና መጋቢ ፈቃድ ላክ'}
              </button>
            </form>
          </section>

          <section className="lg:col-span-8 glass-panel rounded-[24px] overflow-hidden">
            <div className="p-5 border-b border-white/12 flex items-center justify-between">
              <h3 className="text-sm font-bold text-white">
                የወጪ እና የርህራሄ እርዳታ መዝገብ ({expenses.length})
              </h3>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleExportExpensesCsv}
                  className="px-3 py-1.5 rounded-lg border border-white/20 text-xs font-semibold inline-flex items-center gap-1"
                >
                  <Download className="w-3.5 h-3.5" />
                  Excel/CSV
                </button>
                <button
                  type="button"
                  onClick={handleExportExpensesWord}
                  className="px-3 py-1.5 rounded-lg bg-[#3cc4b4]/20 hover:bg-[#3cc4b4]/30 border border-[#7ee8d0]/40 text-[#e3fbb0] text-xs font-semibold inline-flex items-center gap-1"
                >
                  <FileText className="w-3.5 h-3.5" />
                  Word (.doc)
                </button>
              </div>
            </div>
            {expenses.length === 0 ? (
              <p className="py-12 text-center text-xs text-white/62">
                እስካሁን የተመዘገበ ወጪ ወይም የርህራሄ እርዳታ የለም።
              </p>
            ) : (
              <div className="divide-y divide-white/12">
                {expenses.map((exp) => (
                  <div
                    key={exp.id}
                    className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                  >
                    <div className="space-y-0.5">
                      <p className="font-bold text-white">{exp.title}</p>
                      <p className="text-white/62">
                        {exp.category} · ተቀባይ፡ {exp.beneficiary} · {formatTimestamp(exp.createdAt)}
                      </p>
                      {exp.note && <p className="text-white/72">{exp.note}</p>}
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <span className="font-mono-num font-bold text-white">
                        {Number(exp.amount).toLocaleString()} ብር
                      </span>
                      {exp.status === 'pending_pastor' && isPastor ? (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => onDecideExpense(exp, 'approved')}
                            className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white font-semibold"
                          >
                            ፍቀድ
                          </button>
                          <button
                            type="button"
                            onClick={() => onDecideExpense(exp, 'rejected')}
                            className="px-2.5 py-1 rounded-lg bg-rose-600 text-white font-semibold"
                          >
                            ውድቅ
                          </button>
                        </div>
                      ) : (
                        <span
                          className={`font-semibold whitespace-nowrap ${
                            exp.status === 'approved'
                              ? 'text-emerald-600'
                              : exp.status === 'rejected'
                              ? 'text-rose-600'
                              : 'text-amber-600'
                          }`}
                        >
                          {exp.status === 'approved'
                            ? 'በመጋቢ ጸድቋል ✓'
                            : exp.status === 'rejected'
                            ? 'ውድቅ ተደርጓል'
                            : 'የመጋቢ ፈቃድ በመጠባበቅ ላይ'}
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* PRINTABLE OFFICIAL RECEIPT MODAL */}
      {printReceipt && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-md flex items-center justify-center p-4">
          <div className="glass-panel rounded-[24px] max-w-md w-full p-6 space-y-4 shadow-2xl">
            <div id="printable-certificate-area" className="bg-white text-[#0F172A] p-4 rounded-xl border border-slate-200 space-y-4">
              <div className="flex items-center gap-3 border-b border-slate-200 pb-3">
                <FgbcLogo size={42} />
                <div>
                  <p className="text-xs font-bold">ኢትዮጵያ ሙሉ ወንጌል አማኞች የቦሌ አጥቢያ</p>
                  <p className="text-[11px] text-[#1B6CA8] font-semibold">
                    ኦፊሴላዊ የአስራት እና መባ ደረሰኝ (Official Receipt)
                  </p>
                </div>
              </div>
              <div className="space-y-1.5 text-xs">
                <div className="flex justify-between">
                  <span className="text-slate-500">Reference ቁጥር፡</span>
                  <strong className="font-mono-num">{printReceipt.ref}</strong>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">የአባሉ ስም፡</span>
                  <strong>{printReceipt.memberName}</strong>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">የስጦታ ዓይነት፡</span>
                  <strong>{printReceipt.type}</strong>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">የክፍያ ዘዴ፡</span>
                  <strong>{printReceipt.method}</strong>
                </div>
                <div className="flex justify-between pt-2 border-t border-slate-200 text-sm">
                  <span className="font-bold">ጠቅላላ መጠን፡</span>
                  <strong className="font-mono-num text-[#1B6CA8]">
                    {Number(printReceipt.amount).toLocaleString()} ብር
                  </strong>
                </div>
              </div>
              <p className="text-[10px] text-center text-slate-500 pt-2 border-t border-slate-100">
                “እግዚአብሔር በደስታ የሚሰጠውን ይወዳልና።” — 2ኛ ቆሮንቶስ 9፡7
              </p>
            </div>

            <div className="flex items-center justify-end gap-2 no-print">
              <button
                type="button"
                onClick={() => setPrintReceipt(null)}
                className="px-4 py-2 rounded-xl spatial-btn-soft text-xs font-semibold inline-flex items-center gap-1"
              >
                <X className="w-3.5 h-3.5" />
                ዝጋ
              </button>
              <button
                type="button"
                onClick={handlePrintOfficialReceipt}
                className="px-4 py-2 rounded-xl spatial-mint-btn text-xs inline-flex items-center gap-1.5"
              >
                <Printer className="w-3.5 h-3.5" />
                ደረሰኝ አትም
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
