import React from 'react';
import { Printer, X } from 'lucide-react';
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
      className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-label="የቤተክርስቲያን የህትመት ወረቀት"
    >
      <div
        id="printable-sheet-content"
        className="bg-white dark:bg-slate-900 rounded-2xl max-w-2xl w-full p-6 sm:p-8 shadow-2xl border border-slate-200 dark:border-slate-800 max-h-[90vh] overflow-y-auto"
      >
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4 mb-6">
          <div className="flex items-center gap-3">
            <FgbcLogo size={42} />
            <div>
              <h2 className="text-base font-bold text-[#003B6F] dark:text-slate-100">
                የኢትዮጵያ ሙሉወንጌል አማኞች ቤተክርስቲያን — የቦሌ አጥብያ
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                “ኢየሱስ ክርስቶስ ትናንትና ዛሬ እስከ ለዘላለምም ያው ነው።” — ወደ ዕብራውያን 13፡8
              </p>
            </div>
          </div>

          <div className="no-print flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handlePrint}
              className="px-4 py-2 rounded-lg bg-[#0066B3] hover:bg-[#003B6F] text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
            >
              <Printer className="w-3.5 h-3.5" />
              አትም (Print)
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-white dark:hover:bg-slate-800 transition-colors"
              aria-label="ዝጋ"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="space-y-6 text-slate-800 dark:text-slate-200">
          <section className="space-y-2">
            <p className="text-xs font-semibold text-[#D84374]">የመጋቢው የዕለት መንፈሳዊ መልዕክት</p>
            <h3 className="text-xl font-bold text-[#003B6F] dark:text-white">{post.title}</h3>
            <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">{post.verse}</p>
            <p className="text-sm leading-relaxed text-slate-700 dark:text-slate-300 pt-1">
              {post.body}
            </p>
          </section>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 pt-5 border-t border-slate-200 dark:border-slate-800">
            <div className="space-y-2">
              <h4 className="text-xs font-bold text-[#003B6F] dark:text-blue-400">
                የሳምንቱ እና ልዩ ፕሮግራሞች
              </h4>
              <p className="text-xs leading-relaxed text-slate-700 dark:text-slate-300">
                {post.weeklyProgram}
              </p>
              {post.specialProgram && (
                <p className="text-xs leading-relaxed text-slate-700 dark:text-slate-300 pt-1">
                  ልዩ ፕሮግራም፡ {post.specialProgram}
                </p>
              )}
            </div>

            <div className="space-y-2">
              <h4 className="text-xs font-bold text-[#D84374]">የሳምንቱ የጸሎት ርዕስ እና ማስታወቂያ</h4>
              <p className="text-xs leading-relaxed text-slate-700 dark:text-slate-300">
                {post.prayer}
              </p>
              <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-400 pt-1">
                ማስታወቂያ፡ {post.announcement}
              </p>
            </div>
          </div>

          <div className="pt-5 border-t border-dashed border-slate-300 dark:border-slate-700 text-xs space-y-1.5">
            <h4 className="font-bold text-[#003B6F] dark:text-blue-400">
              የአስራት እና መባ የባንክ ሂሳብ ቁጥሮች
            </h4>
            <p className="font-mono-num">
              የኢትዮጵያ ንግድ ባንክ (CBE): <strong className="text-slate-900 dark:text-white">1000294857362</strong>
            </p>
            <p className="font-mono-num">
              ቴሌብር (Telebirr): <strong className="text-slate-900 dark:text-white">0911223344</strong>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
