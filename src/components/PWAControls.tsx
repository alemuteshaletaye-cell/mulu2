import React, { useState } from 'react';
import { Download, Smartphone, WifiOff, X } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC<{ compact?: boolean }> = ({ compact = false }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) return null;

  const handleClick = () => {
    if (isInstallable) {
      void install();
    } else {
      setShowGuide(true);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        className={`inline-flex items-center justify-center gap-1.5 rounded-full font-bold transition-all whitespace-nowrap shrink-0 shadow-sm cursor-pointer ${
          isInstallable
            ? 'bg-[#0E76BC] hover:bg-[#0a5d94] text-white border border-white/25'
            : 'bg-white/12 hover:bg-white/22 text-white border border-white/22'
        } ${compact ? 'min-h-[36px] px-3 py-1.5 text-[11px]' : 'min-h-[40px] px-4 py-2 text-xs'}`}
        aria-label="መተግበሪያውን በስልክዎ ላይ ይጫኑ"
      >
        {isIOS ? (
          <Smartphone className="w-3.5 h-3.5 text-[#8ef0d6]" />
        ) : (
          <Download className="w-3.5 h-3.5 text-[#8ef0d6]" />
        )}
        <span>{compact ? 'አፕ ጫን' : 'አፕ አውርድ / ጫን'}</span>
      </button>

      {showGuide && (
        <div
          className="fixed inset-0 z-[90] flex items-center justify-center bg-black/70 backdrop-blur-md p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowGuide(false);
          }}
        >
          <div className="w-full max-w-sm rounded-[28px] glass-strong p-6 shadow-2xl space-y-4 border border-white/22 text-white">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-base font-bold">
                {isIOS ? 'በiPhone / iPad ላይ እንደ አፕ መጫን' : 'በስልክ ወይም ኮምፒውተር ላይ መጫን'}
              </h3>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label="ዝጋ"
                className="p-1.5 rounded-full text-white/65 hover:text-white hover:bg-white/10"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {isIOS ? (
              <ol className="space-y-2.5 text-xs text-white/85 leading-relaxed list-decimal list-inside">
                <li>
                  በSafari ታችኛው አሞሌ ላይ ያለውን <strong>Share</strong> (ማጋሪያ) አዝራር ይጫኑ።
                </li>
                <li>
                  ወደ ታች ይሸብልሉና <strong>Add to Home Screen</strong> የሚለውን ይምረጡ።
                </li>
                <li>
                  <strong>Add</strong> ሲጫኑ የቦሌ አጥቢያ መተግበሪያ በስልክዎ ላይ እንደ አፕ ይቀመጣል።
                </li>
              </ol>
            ) : (
              <ol className="space-y-2.5 text-xs text-white/85 leading-relaxed list-decimal list-inside">
                <li>
                  በChrome / Edge አሳሽዎ የላይኛው ጥግ ላይ ያለውን <strong>⋮ (Menu)</strong> ይጫኑ።
                </li>
                <li>
                  <strong>Install app</strong> ወይም <strong>Add to Home screen</strong> የሚለውን ይምረጡ።
                </li>
                <li>
                  አንዴ ከተጫነ ከስልክዎ ስክሪን በቀጥታ እንደ ኦፊሴላዊ መተግበሪያ ይከፈታል።
                </li>
              </ol>
            )}

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="w-full min-h-[42px] py-2.5 rounded-full spatial-mint-btn text-xs font-bold"
            >
              ገባኝ / ዝጋ
            </button>
          </div>
        </div>
      )}
    </>
  );
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div
      role="status"
      className="fixed bottom-4 left-4 z-50 flex items-center gap-2 rounded-xl bg-amber-600 px-3.5 py-2 text-xs font-semibold text-white shadow-lg"
    >
      <WifiOff className="w-3.5 h-3.5" />
      <span>ከመስመር ውጭ ሁኔታ — የተቀመጠ መረጃ በመጠቀም ላይ</span>
    </div>
  );
};
