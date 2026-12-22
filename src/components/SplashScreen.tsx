import React, { useEffect, useState } from 'react';
import { FgbcLogo } from './FgbcLogo';

interface SplashScreenProps {
  visible: boolean;
  onFinish: () => void;
}

export const SplashScreen: React.FC<SplashScreenProps> = ({ visible, onFinish }) => {
  const [fading, setFading] = useState(false);

  useEffect(() => {
    if (!visible) return;
    const t1 = window.setTimeout(() => setFading(true), 1200);
    const t2 = window.setTimeout(() => onFinish(), 1650);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, [visible, onFinish]);

  if (!visible) return null;

  return (
    <div
      role="status"
      aria-label="የቦሌ አጥቢያ ዲጂታል ሲስተም በመከፈት ላይ"
      className={`fixed inset-0 z-[100] flex flex-col items-center justify-center px-6 text-center transition-opacity duration-500 ${
        fading ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
      style={{
        background:
          'radial-gradient(60% 55% at 50% 42%, rgba(60, 196, 180, 0.22) 0%, #141917 65%, #0c100f 100%)',
      }}
    >
      <div className="glass rounded-[36px] px-9 py-10 sm:px-12 sm:py-11 flex flex-col items-center max-w-md w-full border border-white/20">
        <div className="relative flex items-center justify-center mb-6">
          <div className="splash-ring absolute w-28 h-28 rounded-full border border-[#7ee8d0]/40" />
          <div
            className="splash-ring absolute w-28 h-28 rounded-full border border-[#e3fbb0]/25"
            style={{ animationDelay: '0.8s' }}
          />
          <div className="splash-logo-wrap relative z-10 p-4 rounded-3xl bg-white/10 backdrop-blur-md border border-white/20 shadow-lg">
            <FgbcLogo size={68} animated />
          </div>
        </div>

        <p className="text-[11px] font-semibold tracking-wider text-[#8ef0d6] mb-1.5">
          የቦሌ አጥቢያ · ዲጂታል መቅደስ
        </p>

        <h1 className="text-lg sm:text-xl font-bold tracking-tight text-white max-w-sm leading-snug">
          ኢትዮጵያ ሙሉ ወንጌል አማኞች የቦሌ አጥቢያ
        </h1>

        <p className="mt-2.5 text-xs text-white/70 max-w-xs leading-relaxed">
          “ኢየሱስ ክርስቶስ ትናንትና ዛሬ እስከ ለዘላለምም ያው ነው።” · ዕብ 13፡8
        </p>

        <div className="mt-7 w-44 h-1.5 rounded-full bg-white/15 overflow-hidden">
          <div
            className="splash-progress-bar h-full w-full rounded-full"
            style={{ background: 'var(--grad)' }}
          />
        </div>
      </div>
    </div>
  );
};
