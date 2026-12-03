import React, { useEffect } from 'react';
import { FgbcLogo } from './FgbcLogo';

interface SplashScreenProps {
  visible: boolean;
  onFinish: () => void;
}

export const SplashScreen: React.FC<SplashScreenProps> = ({ visible, onFinish }) => {
  useEffect(() => {
    if (!visible) return;
    const timer = window.setTimeout(onFinish, 1950);
    return () => window.clearTimeout(timer);
  }, [visible, onFinish]);

  if (!visible) return null;

  return (
    <div
      className="fixed inset-0 z-[100] bg-white dark:bg-slate-950 flex flex-col items-center justify-center px-6 transition-opacity duration-500"
      role="dialog"
      aria-label="እንኳን በደህና መጡ"
    >
      <div className="splash-logo-wrap relative mb-6">
        <div className="splash-ring absolute -inset-3 rounded-full border-2 border-[#0066B3]/25" />
        <FgbcLogo size={116} animated />
      </div>

      <div className="text-center max-w-md space-y-2">
        <p className="text-xs font-semibold text-[#D84374]">እንኳን በደህና መጡ</p>
        <h1 className="text-xl sm:text-2xl font-bold text-[#003B6F] dark:text-slate-100 leading-snug">
          የኢትዮጵያ ሙሉወንጌል አማኞች ቤተክርስቲያን
        </h1>
        <p className="text-sm font-medium text-[#0066B3] dark:text-blue-400">
          የቦሌ አጥብያ · ዲጂታል አስተዳደር ሲስተም
        </p>

        <div className="pt-3 border-t border-slate-200 dark:border-slate-800 mt-4">
          <p className="text-xs font-semibold text-slate-800 dark:text-slate-200">
            “ኢየሱስ ክርስቶስ ትናንትና ዛሬ እስከ ለዘላለምም ያው ነው።”
          </p>
          <p className="text-xs font-medium text-[#D84374] mt-1">ወደ ዕብራውያን 13፡8</p>
        </div>

        <div className="w-44 h-1 bg-slate-200 dark:bg-slate-800 rounded-full mx-auto mt-5 overflow-hidden">
          <div className="splash-progress-bar h-full w-full bg-[#0066B3] rounded-full" />
        </div>

        <button
          type="button"
          onClick={onFinish}
          className="mt-4 text-xs font-medium text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200 transition-colors"
        >
          ቀጥታ ግባ
        </button>
      </div>
    </div>
  );
};
