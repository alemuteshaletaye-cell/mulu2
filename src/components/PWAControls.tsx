import React, { useState } from 'react';
import { Download, Smartphone, WifiOff, X } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC<{ compact?: boolean }> = ({ compact = false }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className={`inline-flex items-center gap-1.5 rounded-xl bg-[#1B6CA8] hover:bg-[#145384] text-white font-semibold transition-colors whitespace-nowrap shrink-0 shadow-sm ${
          compact ? 'px-3 py-1.5 text-xs' : 'px-4 py-2 text-xs'
        }`}
      >
        <Download className="w-3.5 h-3.5" />
        <span>አፕ ጫን (Install)</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className={`inline-flex items-center gap-1.5 rounded-xl spatial-btn-soft font-semibold transition-colors whitespace-nowrap shrink-0 ${
            compact ? 'px-3 py-1.5 text-xs' : 'px-3.5 py-2 text-xs'
          }`}
        >
          <Smartphone className="w-3.5 h-3.5 text-[#1B6CA8]" />
          <span>በስልክ ላይ ጫን (iOS)</span>
        </button>

        {showIOSGuide && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-md p-4">
            <div className="w-full max-w-sm rounded-2xl glass-strong p-6 shadow-2xl space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-base font-bold text-white">
                  በiPhone / iPad ላይ እንደ አፕ መጫን
                </h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  aria-label="ዝጋ"
                  className="p-1.5 rounded-lg text-white/65 hover:text-white"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <ol className="space-y-2 text-xs text-white/75 leading-relaxed list-decimal list-inside">
                <li>
                  በSafari ታችኛው አሞሌ ላይ ያለውን <strong>Share</strong> (ማጋሪያ) አዝራር ይጫኑ።
                </li>
                <li>
                  ወደ ታች ይሸብልሉና <strong>Add to Home Screen</strong> የሚለውን ይምረጡ።
                </li>
                <li>
                  <strong>Add</strong> ሲጫኑ የቦሌ አጥቢያ ዲጂታል ሲስተም በስልክዎ ላይ እንደ አፕ ይቀመጣል።
                </li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="w-full py-2.5 rounded-xl bg-[#1B6CA8] hover:bg-[#145384] text-white text-xs font-semibold transition-colors"
              >
                ገባኝ / ዝጋ
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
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
