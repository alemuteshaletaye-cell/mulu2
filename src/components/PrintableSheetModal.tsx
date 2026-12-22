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
        className="paper-surface rounded-[28px] max-w-2xl w-full p-6 sm:p-8 shadow-2xl border border-slate-200 max-h-[90vh] overflow-y-auto"
      >
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 pb-4 mb-6">
          <div className="flex items-center gap-3">
            <FgbcLogo size={42} />
            <div>
              <h2 className="text-base font-bold text-[#0c2b27]">
                የኢትዮጵያ ሙሉወንጌል አማኞች ቤተክርስቲያን — የቦሌ አጥቢያ
              </h2>
              <p className="text-xs text-slate-600 mt-0.5">
                “ኢየሱስ ክርስቶስ ትናንትና ዛሬ እስከ ለዘላለምም ያው ነው።” — ወደ ዕብራውያን 13፡8
              </p>
            </div>
          </div>

          <div className="no-print flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handlePrint}
              className="px-4 py-2 rounded-full spatial-mint-btn text-xs inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
            >
              <Printer className="w-3.5 h-3.5" />
              አትም
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-full text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors"
              aria-label="ዝጋ"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="space-y-6 text-slate-800">
          <section className="space-y-2">
            <p className="text-xs font-semibold text-[#B52B58]">የመጋቢው የዕለት መንፈሳዊ መልዕክት</p>
            <h3 className="text-xl font-bold text-[#0c2b27]">{post.title}</h3>
            <p className="text-xs font-semibold text-teal-800">{post.verse}</p>
            <p className="text-sm leading-relaxed text-slate-700 pt-1">
              {post.body}
            </p>
          </section>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 pt-5 border-t border-slate-200">
            <div className="space-y-2">
              <h4 className="text-xs font-bold text-[#0c2b27]">
                የሳምንቱ እና ልዩ ፕሮግራሞች
              </h4>
              <p className="text-xs leading-relaxed text-slate-700">
                {post.weeklyProgram}
              </p>
              {post.specialProgram && (
                <p className="text-xs leading-relaxed text-slate-700 pt-1">
                  ልዩ ፕሮግራም፡ {post.specialProgram}
                </p>
              )}
            </div>

            <div className="space-y-2">
              <h4 className="text-xs font-bold text-[#B52B58]">የሳምንቱ የጸሎት ርዕስ እና ማስታወቂያ</h4>
              <p className="text-xs leading-relaxed text-slate-700">
                {post.prayer}
              </p>
              <p className="text-xs leading-relaxed text-slate-600 pt-1">
                ማስታወቂያ፡ {post.announcement}
              </p>
            </div>
          </div>

          <div className="pt-5 border-t border-dashed border-slate-300 text-xs space-y-1.5">
            <h4 className="font-bold text-[#0c2b27]">
              የአስራት እና መባ የባንክ ሂሳብ ቁጥሮች
            </h4>
            <p className="font-mono-num">
              የኢትዮጵያ ንግድ ባንክ (CBE): <strong className="text-white">1000294857362</strong>
            </p>
            <p className="font-mono-num">
              ቴሌብር (Telebirr): <strong className="text-white">0911223344</strong>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
