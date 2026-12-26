import React from 'react';
import { Printer, X } from 'lucide-react';
import { CHURCH_OFFICIAL_NAME } from '../types';
import { SERVING_INTEREST_CATEGORIES } from '../data/memberFormConstants';
import { FgbcLogo } from './FgbcLogo';

interface PrintableMembershipFormsProps {
  formType: 'member' | 'child';
  onClose: () => void;
}

const FieldLine: React.FC<{ label: string; className?: string }> = ({ label, className = '' }) => (
  <div className={`space-y-0.5 ${className}`}>
    <p className="text-[10px] font-semibold text-slate-600">{label}</p>
    <div className="border-b border-slate-400 h-5 w-full" />
  </div>
);

const CheckBoxLine: React.FC<{ label: string }> = ({ label }) => (
  <span className="inline-flex items-center gap-1.5 text-[10px] text-slate-800 whitespace-nowrap">
    <span className="inline-block w-3 h-3 border border-slate-500 rounded-[2px] shrink-0" />
    <span>{label}</span>
  </span>
);

export const PrintableMembershipForms: React.FC<PrintableMembershipFormsProps> = ({
  formType,
  onClose,
}) => {
  const handlePrint = () => {
    document.body.classList.add('print-blank-form-mode');
    window.print();
    setTimeout(() => document.body.classList.remove('print-blank-form-mode'), 600);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-md flex items-start justify-center p-3 sm:p-6 overflow-y-auto">
      <div className="w-full max-w-4xl bg-slate-100 rounded-2xl shadow-2xl overflow-hidden my-2">
        {/* Toolbar (hidden on print) */}
        <div className="no-print bg-[#0c2b27] text-white px-4 py-3 flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs sm:text-sm font-bold">
            {formType === 'member'
              ? 'ሊታተም የሚችል ባዶ የአባልነት መመዝገቢያ ቅጽ (A4)'
              : 'ሊታተም የሚችል ባዶ የሕፃን መመዝገቢያ / ምርቃት ቅጽ (A4)'}
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handlePrint}
              className="min-h-[38px] px-4 py-1.5 rounded-xl bg-[#3cc4b4] hover:bg-[#2db0a1] text-[#072420] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              አትም / PDF አስቀምጥ
            </button>
            <button
              type="button"
              onClick={onClose}
              className="min-h-[38px] p-2 rounded-xl border border-white/25 hover:bg-white/10 cursor-pointer"
              aria-label="ዝጋ"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Printable A4 Sheet */}
        <div
          id="printable-blank-form"
          className="bg-white text-slate-900 p-6 sm:p-8 space-y-5 text-[11px]"
        >
          {/* Official Header */}
          <div className="border-b-2 border-[#0f766e] pb-3">
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <FgbcLogo size={54} />
                <div>
                  <h1 className="text-base sm:text-lg font-extrabold text-[#0c4a43]">
                    {CHURCH_OFFICIAL_NAME}
                  </h1>
                  <p className="text-[11px] font-bold text-[#0f766e]">
                    {formType === 'member'
                      ? 'የአባልነት መመዝገቢያ ቅጽ (Membership Registration Form)'
                      : 'የሕፃናት መመዝገቢያ እና ምርቃት ቅጽ (Child Registration & Dedication Form)'}
                  </p>
                </div>
              </div>
              <div className="text-right text-[10px] text-slate-600 space-y-0.5 shrink-0">
                <p>ቀን፡ ____________________</p>
                <p>የመዝገብ ቁ.፡ ______________</p>
              </div>
            </div>
            <div className="mt-2.5 px-3 py-1 bg-[#0f766e]/8 rounded text-[9.5px] text-slate-700 flex flex-wrap justify-between gap-2">
              <span>ቦሌ መድኃኔዓለም · አዲስ አበባ፣ ኢትዮጵያ</span>
              <span>የጽህፈት ቤት ኦፊሴላዊ ቅጽ</span>
            </div>
          </div>

          {formType === 'member' ? (
            <>
              {/* Section 1: Personal Info + Photo box */}
              <section className="space-y-2.5">
                <h2 className="text-xs font-extrabold text-[#0c4a43] bg-teal-50 border-l-4 border-[#0f766e] px-2.5 py-1">
                  1. የግል መረጃ እና አድራሻ
                </h2>
                <div className="flex gap-4">
                  <div className="flex-1 grid grid-cols-3 gap-x-3 gap-y-2">
                    <FieldLine label="ማዕረግ (አቶ/ወ/ሮ/ወ/ት...)" />
                    <FieldLine label="ስም" />
                    <FieldLine label="የአባት ስም" />
                    <FieldLine label="የአያት ስም" />
                    <div className="space-y-1">
                      <p className="text-[10px] font-semibold text-slate-600">ጾታ</p>
                      <div className="flex gap-3 pt-1">
                        <CheckBoxLine label="ወንድ" />
                        <CheckBoxLine label="ሴት" />
                      </div>
                    </div>
                    <FieldLine label="የትውልድ ቀን" />
                    <FieldLine label="ዜግነት" />
                    <FieldLine label="የትውልድ ቦታ (ክልል/ከተማ)" className="col-span-2" />
                  </div>
                  <div className="w-24 h-28 border-2 border-dashed border-slate-400 rounded flex flex-col items-center justify-center text-[9px] text-slate-500 text-center shrink-0 p-1">
                    <span>ጉርድ ፎቶ</span>
                    <span>(3×4)</span>
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-x-3 gap-y-2">
                  <FieldLine label="የእናት ሙሉ ስም" className="col-span-2" />
                  <FieldLine label="የሚናገሯቸው ቋንቋዎች" />
                  <FieldLine label="የመታወቂያ አይነት (ፋይዳ/ቀበሌ/ፓስፖርት)" />
                  <FieldLine label="የመታወቂያ ቁጥር" />
                  <FieldLine label="የሞባይል ስልክ ቁጥር" />
                  <FieldLine label="የመስሪያ ቤት ስልክ (ካለ)" />
                  <FieldLine label="ኢሜይል (ካለ)" />
                  <FieldLine label="ፖስታ ሳጥን / ማህበራዊ ሚዲያ" />
                </div>

                <p className="text-[10.5px] font-bold text-slate-800 pt-1">1.1 የመኖሪያ አድራሻ</p>
                <div className="grid grid-cols-4 gap-x-3 gap-y-2">
                  <FieldLine label="ክልል / ከተማ" />
                  <FieldLine label="ክፍለ ከተማ / ዞን" />
                  <FieldLine label="ወረዳ / ቀጠና" />
                  <FieldLine label="የቤት ቁጥር / ልዩ ምልክት" />
                </div>

                <p className="text-[10.5px] font-bold text-slate-800 pt-1">1.2 የአደጋ ጊዜ ተጠሪ</p>
                <div className="grid grid-cols-3 gap-x-3 gap-y-2">
                  <FieldLine label="ሙሉ ስም" />
                  <FieldLine label="ዝምድና" />
                  <FieldLine label="ስልክ ቁጥር" />
                </div>
              </section>

              {/* Section 2: Education & Employment */}
              <section className="space-y-2">
                <h2 className="text-xs font-extrabold text-[#0c4a43] bg-teal-50 border-l-4 border-[#0f766e] px-2.5 py-1">
                  2. ትምህርት እና የስራ ሁኔታ
                </h2>
                <div className="grid grid-cols-3 gap-x-3 gap-y-2">
                  <FieldLine label="ከፍተኛ የትምህርት ደረጃ" />
                  <FieldLine label="የተማሩበት ዘርፍ" />
                  <FieldLine label="የስራ ሁኔታ (ተማሪ/መንግስት/ግል/ወዘተ)" />
                  <FieldLine label="ሙያ / የስራ መደብ" />
                  <FieldLine label="የመስሪያ ቤት ስም" />
                  <FieldLine label="ተጨማሪ ስራ / ወርሃዊ ገቢ (አማራጭ)" />
                </div>
              </section>

              {/* Section 3: Marital Status & Children */}
              <section className="space-y-2">
                <h2 className="text-xs font-extrabold text-[#0c4a43] bg-teal-50 border-l-4 border-[#0f766e] px-2.5 py-1">
                  3. የጋብቻ ሁኔታ እና ልጆች
                </h2>
                <div className="flex flex-wrap gap-3">
                  <span className="text-[10px] font-semibold text-slate-600">ሁኔታ፡</span>
                  <CheckBoxLine label="ያላገባ" />
                  <CheckBoxLine label="ያገባ" />
                  <CheckBoxLine label="የተፋታ" />
                  <CheckBoxLine label="የተለያየ" />
                  <CheckBoxLine label="አጋሩን በሞት የተለየ" />
                </div>
                <div className="grid grid-cols-3 gap-x-3 gap-y-2">
                  <FieldLine label="የትዳር አጋር ሙሉ ስም" className="col-span-2" />
                  <FieldLine label="የትዳር አጋር ስልክ" />
                  <FieldLine label="የጋብቻ ቀን" />
                  <FieldLine label="የጋብቻ አይነት" />
                  <FieldLine label="የአጋር ቤተክርስቲያን (ካለ)" />
                </div>
                <p className="text-[10px] font-bold text-slate-700 pt-1">የልጆች ዝርዝር (ካሉ)፡</p>
                <table className="w-full border-collapse text-[10px]">
                  <thead>
                    <tr className="bg-slate-100">
                      <th className="border border-slate-400 px-2 py-1 text-left w-8">#</th>
                      <th className="border border-slate-400 px-2 py-1 text-left">ሙሉ ስም</th>
                      <th className="border border-slate-400 px-2 py-1 text-left w-20">ጾታ</th>
                      <th className="border border-slate-400 px-2 py-1 text-left w-28">የትውልድ ቀን</th>
                      <th className="border border-slate-400 px-2 py-1 text-left">ማስታወሻ</th>
                    </tr>
                  </thead>
                  <tbody>
                    {[1, 2, 3, 4].map((n) => (
                      <tr key={n}>
                        <td className="border border-slate-300 px-2 py-2.5">{n}</td>
                        <td className="border border-slate-300 px-2 py-2.5" />
                        <td className="border border-slate-300 px-2 py-2.5" />
                        <td className="border border-slate-300 px-2 py-2.5" />
                        <td className="border border-slate-300 px-2 py-2.5" />
                      </tr>
                    ))}
                  </tbody>
                </table>
              </section>

              {/* Section 4: Previous Church */}
              <section className="space-y-2">
                <h2 className="text-xs font-extrabold text-[#0c4a43] bg-teal-50 border-l-4 border-[#0f766e] px-2.5 py-1">
                  4. ከሌላ ቤተክርስቲያን የመጡ ከሆነ (የዝውውር መረጃ)
                </h2>
                <div className="grid grid-cols-3 gap-x-3 gap-y-2">
                  <FieldLine label="የቀድሞ ቤተክርስቲያን ስም" />
                  <FieldLine label="የለቀቁበት ቀን" />
                  <FieldLine label="የሸኚ ደብዳቤ ሁኔታ" />
                  <FieldLine label="የማጣቀሻ መጋቢ / መሪ ስም" />
                  <FieldLine label="የማጣቀሻ ስልክ" />
                  <FieldLine label="የለቀቁበት ምክንያት" />
                </div>
              </section>

              {/* Section 5: Faith, Fellowship & Serving Interests */}
              <section className="space-y-2.5">
                <h2 className="text-xs font-extrabold text-[#0c4a43] bg-teal-50 border-l-4 border-[#0f766e] px-2.5 py-1">
                  5. ወቅታዊ ተሳትፎ እና ማገልገል የሚፈልጉበት ዘርፍ
                </h2>
                <div className="grid grid-cols-3 gap-x-3 gap-y-2">
                  <FieldLine label="የቀድሞ እምነት (ካለ)" />
                  <FieldLine label="ጌታን የተቀበሉበት ቀን" />
                  <FieldLine label="የተጠመቁበት ቤተክርስቲያን እና ቀን" />
                  <FieldLine label="የቤት ህብረት / መሪ ስም" />
                  <FieldLine label="አሁን የሚያገለግሉበት ክፍል" />
                  <FieldLine label="ተሰጥኦ እና ችሎታ" />
                </div>

                <div className="space-y-2 pt-1">
                  <p className="text-[10.5px] font-bold text-slate-800">
                    ማገልገል የሚፈልጉበት የአገልግሎት ክፍል (✓ ምልክት ያድርጉ)፡
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {SERVING_INTEREST_CATEGORIES.map((cat) => (
                      <div key={cat.id} className="border border-slate-300 rounded-lg p-2 space-y-1">
                        <p className="text-[10px] font-extrabold text-[#0c4a43] border-b border-slate-200 pb-0.5">
                          {cat.title}
                        </p>
                        <div className="flex flex-wrap gap-x-3 gap-y-1 pt-0.5">
                          {cat.items.map((item) => (
                            <CheckBoxLine key={item} label={item} />
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </section>

              {/* Signature Row */}
              <div className="grid grid-cols-3 gap-6 pt-6 text-[10px] text-center">
                <div>
                  <div className="border-b border-slate-500 h-6" />
                  <p className="mt-1 font-bold">የአመልካቹ ፊርማ እና ቀን</p>
                </div>
                <div>
                  <div className="border-b border-slate-500 h-6" />
                  <p className="mt-1 font-bold">የጽህፈት ቤት ኃላፊ</p>
                </div>
                <div>
                  <div className="border-b border-slate-500 h-6" />
                  <p className="mt-1 font-bold">ዋና መጋቢ</p>
                </div>
              </div>
            </>
          ) : (
            /* Child Registration / Dedication Form */
            <div className="space-y-5">
              <section className="space-y-2.5">
                <h2 className="text-xs font-extrabold text-[#0c4a43] bg-teal-50 border-l-4 border-[#0f766e] px-2.5 py-1">
                  1. የሕፃኑ/ኗ መረጃ
                </h2>
                <div className="flex gap-4">
                  <div className="flex-1 grid grid-cols-3 gap-x-3 gap-y-3">
                    <FieldLine label="የሕፃኑ/ኗ ስም" />
                    <FieldLine label="የአባት ስም" />
                    <FieldLine label="የአያት ስም" />
                    <div className="space-y-1">
                      <p className="text-[10px] font-semibold text-slate-600">ጾታ</p>
                      <div className="flex gap-3 pt-1">
                        <CheckBoxLine label="ወንድ" />
                        <CheckBoxLine label="ሴት" />
                      </div>
                    </div>
                    <FieldLine label="የትውልድ ቀን" />
                    <FieldLine label="የትውልድ ቦታ / ሆስፒታል" />
                  </div>
                  <div className="w-24 h-28 border-2 border-dashed border-slate-400 rounded flex flex-col items-center justify-center text-[9px] text-slate-500 text-center shrink-0 p-1">
                    <span>የሕፃኑ ፎቶ</span>
                    <span>(3×4)</span>
                  </div>
                </div>
              </section>

              <section className="space-y-2.5">
                <h2 className="text-xs font-extrabold text-[#0c4a43] bg-teal-50 border-l-4 border-[#0f766e] px-2.5 py-1">
                  2. የወላጆች / አሳዳጊዎች መረጃ
                </h2>
                <div className="grid grid-cols-3 gap-x-3 gap-y-3">
                  <FieldLine label="የአባት ሙሉ ስም" className="col-span-2" />
                  <FieldLine label="የአባት ስልክ ቁጥር" />
                  <FieldLine label="የእናት ሙሉ ስም" className="col-span-2" />
                  <FieldLine label="የእናት ስልክ ቁጥር" />
                  <FieldLine label="የአባልነት ባጅ / ቀጠና" />
                  <FieldLine label="የመኖሪያ አድራሻ (ክ/ከተማ/ወረዳ)" className="col-span-2" />
                  <FieldLine label="ወላጆች የዚህች አጥቢያ አባላት ናቸው?" />
                  <FieldLine label="የአደጋ ጊዜ ተጠሪ ስም" />
                  <FieldLine label="የአደጋ ጊዜ ተጠሪ ስልክ" />
                </div>
              </section>

              <section className="space-y-2.5">
                <h2 className="text-xs font-extrabold text-[#0c4a43] bg-teal-50 border-l-4 border-[#0f766e] px-2.5 py-1">
                  3. የሕፃናት አገልግሎት / ምርቃት መረጃ
                </h2>
                <div className="flex flex-wrap gap-4 pb-1">
                  <CheckBoxLine label="የሕፃናት ምርቃት (Child Dedication)" />
                  <CheckBoxLine label="የሕፃናት ህብረት ምዝገባ" />
                </div>
                <div className="grid grid-cols-3 gap-x-3 gap-y-3">
                  <FieldLine label="የምርቃት ቀን" />
                  <FieldLine label="የመረቁ / የጸለዩ መጋቢ" />
                  <FieldLine label="የህፃናት ክፍል / ቡድን" />
                </div>
                <div className="space-y-1 pt-2">
                  <p className="text-[10px] font-semibold text-slate-600">
                    ልዩ ማስታወሻ (የጤና/አለርጂ ወይም ሌላ ጥንቃቄ ካለ)
                  </p>
                  <div className="border border-slate-300 rounded h-16 w-full" />
                </div>
              </section>

              <div className="grid grid-cols-3 gap-6 pt-10 text-[10px] text-center">
                <div>
                  <div className="border-b border-slate-500 h-6" />
                  <p className="mt-1 font-bold">የወላጅ / አሳዳጊ ፊርማ</p>
                </div>
                <div>
                  <div className="border-b border-slate-500 h-6" />
                  <p className="mt-1 font-bold">የሕፃናት አገልግሎት መሪ</p>
                </div>
                <div>
                  <div className="border-b border-slate-500 h-6" />
                  <p className="mt-1 font-bold">ዋና መጋቢ / ጽህፈት ቤት</p>
                </div>
              </div>
            </div>
          )}

          <p className="text-center text-[9.5px] text-slate-500 border-t border-slate-200 pt-2">
            “ኢየሱስ ክርስቶስ ትናንትና ዛሬ እስከ ለዘላለምም ያው ነው።” · ዕብራውያን 13፡8
          </p>
        </div>
      </div>
    </div>
  );
};
