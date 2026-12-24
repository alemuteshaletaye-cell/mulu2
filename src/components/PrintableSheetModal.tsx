import React from 'react';
import { CalendarDays, Heart, Megaphone, Printer, Wallet, X } from 'lucide-react';
import { PastorPost } from '../types';
import { FgbcLogo } from './FgbcLogo';

interface PrintableSheetModalProps {
  open: boolean;
  post: PastorPost;
  onClose: () => void;
}

export const PrintableSheetModal: React.FC<PrintableSheetModalProps> = ({
  open,
  post,
  onClose,
}) => {
  if (!open) return null;

  const handlePrint = () => {
    document.body.classList.remove('print-badge-mode');
    document.body.classList.add('print-sheet-mode');
    window.print();
    window.setTimeout(() => document.body.classList.remove('print-sheet-mode'), 400);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-label="የቤተክርስቲያን የህትመት ወረቀት"
    >
      <div
        id="printable-sheet-content"
        className="paper-surface relative rounded-[28px] max-w-2xl w-full shadow-2xl border-[3px] border-[#0E76BC] max-h-[92vh] overflow-y-auto"
      >
        {/* Top Official Gradient Header Banner */}
        <div className="relative overflow-hidden bg-gradient-to-r from-[#07223B] via-[#0E4E82] to-[#0F766E] text-white px-6 sm:px-8 py-6">
          <div className="pointer-events-none absolute -right-10 -top-10 w-44 h-44 rounded-full border border-white/10" />
          <div className="relative z-10 flex items-start justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <div className="p-1 rounded-full bg-white shadow-md shrink-0">
                <FgbcLogo size={54} />
              </div>
              <div>
                <p className="text-[10px] font-bold uppercase tracking-widest text-[#FDE68A]">
                  Weekly Church Bulletin · ሳምንታዊ መልዕክት
                </p>
                <h2 className="text-base sm:text-lg font-extrabold tracking-tight leading-snug">
                  ኢትዮጵያ ሙሉ ወንጌል አማኞች የቦሌ አጥቢያ
                </h2>
                <p className="text-[11px] text-white/85 mt-0.5">
                  “ኢየሱስ ክርስቶስ ትናንትና ዛሬ እስከ ለዘላለምም ያው ነው።” — ዕብራውያን 13፡8
                </p>
              </div>
            </div>

            <div className="no-print flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handlePrint}
                className="px-4 py-2 rounded-full bg-white text-[#07223B] hover:bg-[#FDE68A] text-xs font-bold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shadow-sm cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                አትም
              </button>
              <button
                type="button"
                onClick={onClose}
                className="p-2 rounded-full bg-white/15 text-white hover:bg-white/25 transition-colors cursor-pointer"
                aria-label="ዝጋ"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>

        {/* Gold + Magenta Ribbon Divider */}
        <div className="h-1.5 bg-gradient-to-r from-[#C89B3C] via-[#DB437A] to-[#C89B3C]" />

        {/* Printable Body with Subtle Emblem Watermark */}
        <div className="relative p-6 sm:p-8 space-y-6 text-slate-800">
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center opacity-[0.035]">
            <FgbcLogo size={240} />
          </div>

          <section className="relative z-10 space-y-2.5 p-5 rounded-2xl bg-[#F8FAFC] border border-[#0E76BC]/20">
            <p className="text-[11px] font-bold uppercase tracking-wide text-[#DB437A]">
              የመጋቢው የዕለት መንፈሳዊ መልዕክት
            </p>
            <h3 className="text-xl font-extrabold text-[#07223B]">
              {post.title || 'መጋቢው እስካሁን መልዕክት አልለጠፉም'}
            </h3>
            {post.verse && (
              <p className="text-xs font-bold text-[#0F766E] bg-emerald-50 border border-emerald-200 inline-block px-3 py-1 rounded-full">
                {post.verse}
              </p>
            )}
            <p className="text-sm leading-relaxed text-slate-700 pt-1 whitespace-pre-line">
              {post.body || 'ዋና መጋቢው አዲስ የዕለቱ መልዕክት እና ማስታወቂያ ሲያትሙ እዚህ ይታያል።'}
            </p>
          </section>

          <div className="relative z-10 grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="p-4 rounded-2xl border border-[#0E76BC]/20 bg-white space-y-2">
              <h4 className="text-xs font-extrabold text-[#07223B] flex items-center gap-1.5">
                <CalendarDays className="w-4 h-4 text-[#0E76BC]" />
                የሳምንቱ እና ልዩ ፕሮግራሞች
              </h4>
              <p className="text-xs leading-relaxed text-slate-700">
                {post.weeklyProgram || '—'}
              </p>
              {post.specialProgram && (
                <p className="text-xs leading-relaxed text-[#07223B] font-semibold pt-2 border-t border-slate-100">
                  ልዩ ፕሮግራም፡ {post.specialProgram}
                </p>
              )}
            </div>

            <div className="p-4 rounded-2xl border border-[#DB437A]/25 bg-[#FFF5F8] space-y-2">
              <h4 className="text-xs font-extrabold text-[#B52B58] flex items-center gap-1.5">
                <Heart className="w-4 h-4 text-[#DB437A]" />
                የሳምንቱ የጸሎት ርዕስ እና ማስታወቂያ
              </h4>
              <p className="text-xs leading-relaxed text-slate-700">
                {post.prayer || '—'}
              </p>
              {post.announcement && (
                <p className="text-xs leading-relaxed text-slate-700 pt-2 border-t border-rose-200/70 flex items-start gap-1.5">
                  <Megaphone className="w-3.5 h-3.5 text-[#DB437A] shrink-0 mt-0.5" />
                  <span>{post.announcement}</span>
                </p>
              )}
            </div>
          </div>

          <div className="relative z-10 p-4 rounded-2xl bg-gradient-to-r from-[#07223B] to-[#0F766E] text-white text-xs space-y-2">
            <h4 className="font-bold text-[#FDE68A] flex items-center gap-1.5">
              <Wallet className="w-4 h-4" />
              የአስራት እና መባ ኦፊሴላዊ የባንክ ሂሳብ ቁጥሮች
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 font-mono-num">
              <p className="bg-white/10 rounded-xl px-3 py-2">
                CBE: <strong className="text-[#FDE68A]">1000294857362</strong>
              </p>
              <p className="bg-white/10 rounded-xl px-3 py-2">
                Telebirr: <strong className="text-[#FDE68A]">0911223344</strong>
              </p>
            </div>
          </div>

          <p className="relative z-10 text-center text-[10px] font-semibold text-slate-400">
            ኢትዮጵያ ሙሉ ወንጌል አማኞች የቦሌ አጥቢያ · አዲስ አበባ፣ ኢትዮጵያ
          </p>
        </div>
      </div>
    </div>
  );
};
