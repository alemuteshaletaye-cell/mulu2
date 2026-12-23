import React, { useEffect, useState } from 'react';
import { doc, getDoc } from 'firebase/firestore';
import { Download, Loader2, Share2, ShieldAlert } from 'lucide-react';
import { db } from '../firebase';
import { DEFAULT_DEPARTMENTS, Department, Member } from '../types';
import {
  downloadBadgePng,
  getBadgeUrl,
  renderBadgeDataUrl,
  shareBadgePng,
} from '../utils/badgeImage';

interface StandaloneBadgeViewProps {
  memberId: string;
}

/**
 * Dedicated badge-photo-only view opened directly from a QR scan (#/badge/<memberId>).
 * Shows ONLY the rendered badge image with Download and Share options—zero splash screen,
 * zero GitHub Pages navigation, and zero links to the main control portal.
 */
export const StandaloneBadgeView: React.FC<StandaloneBadgeViewProps> = ({ memberId }) => {
  const [member, setMember] = useState<Member | null>(null);
  const [badgeImgUrl, setBadgeImgUrl] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [sharing, setSharing] = useState(false);

  const departments: Department[] = DEFAULT_DEPARTMENTS;

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    setBadgeImgUrl('');

    const run = async () => {
      try {
        const snap = await getDoc(doc(db, 'members', memberId));
        if (!active) return;

        if (!snap.exists()) {
          setError('የተፈለገው የአባልነት ባጅ አልተገኘም።');
          setLoading(false);
          return;
        }

        const data = { ...(snap.data() as Member), id: snap.id };
        if (data.active === false) {
          setError('ይህ የአባልነት ባጅ በአሁኑ ጊዜ ንቁ አይደለም።');
          setLoading(false);
          return;
        }

        setMember(data);
        const pngUrl = await renderBadgeDataUrl(data, departments, getBadgeUrl(data.id));
        if (!active) return;
        setBadgeImgUrl(pngUrl);
        setLoading(false);
      } catch (err) {
        console.warn('Standalone badge load failed:', err);
        if (!active) return;
        setError('ባጁን መክፈት አልተቻለም። እባክዎ ኢንተርኔትዎን ያረጋግጡና እንደገና ይሞክሩ።');
        setLoading(false);
      }
    };

    void run();
    return () => {
      active = false;
    };
  }, [memberId]);

  useEffect(() => {
    if (!statusMsg) return;
    const t = window.setTimeout(() => setStatusMsg(null), 3200);
    return () => window.clearTimeout(t);
  }, [statusMsg]);

  const handleDownload = () => {
    if (!badgeImgUrl || !member) return;
    downloadBadgePng(badgeImgUrl, member.badgeCode);
    setStatusMsg('የባጁ ፎቶ (PNG) ወርዷል!');
  };

  const handleShare = async () => {
    if (!badgeImgUrl || !member || sharing) return;
    setSharing(true);
    try {
      const result = await shareBadgePng(badgeImgUrl, member, getBadgeUrl(member.id));
      if (result === 'shared-file' || result === 'shared-link') {
        setStatusMsg('ባጁ በተሳካ ሁኔታ ተጋርቷል!');
      } else if (result === 'downloaded-and-copied') {
        setStatusMsg('የባጁ ፎቶ ወርዷል፣ ሊንኩም ተቀድቷል!');
      }
    } finally {
      setSharing(false);
    }
  };

  return (
    <div
      className="min-h-screen w-full flex flex-col items-center justify-center p-4 sm:p-6"
      style={{
        background:
          'radial-gradient(60% 55% at 50% 25%, rgba(60, 196, 180, 0.2) 0%, #141b1a 60%, #0b1111 100%)',
      }}
    >
      {loading && (
        <div className="flex flex-col items-center gap-3 text-white/85">
          <Loader2 className="w-8 h-8 animate-spin text-[#8ef0d6]" />
          <p className="text-sm font-medium">ባጁ በመከፈት ላይ ነው...</p>
        </div>
      )}

      {!loading && error && (
        <div className="max-w-sm w-full rounded-[28px] bg-white/10 border border-white/20 backdrop-blur-md p-6 text-center space-y-3 text-white">
          <ShieldAlert className="w-10 h-10 text-[#fda4af] mx-auto" />
          <p className="text-sm font-semibold">{error}</p>
        </div>
      )}

      {!loading && !error && badgeImgUrl && member && (
        <div className="w-full max-w-[400px] flex flex-col items-center gap-4">
          <div className="w-full rounded-[24px] overflow-hidden shadow-2xl border border-white/20 bg-white">
            <img
              src={badgeImgUrl}
              alt={`${member.fullName} — የአባልነት ባጅ`}
              className="w-full h-auto block select-auto"
            />
          </div>

          <div className="w-full grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={handleDownload}
              className="min-h-[46px] py-2.5 px-4 rounded-full bg-white text-[#0b2a2a] hover:bg-white/90 text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 shadow-lg transition-colors cursor-pointer"
            >
              <Download className="w-4 h-4" />
              አውርድ
            </button>
            <button
              type="button"
              onClick={handleShare}
              disabled={sharing}
              className="min-h-[46px] py-2.5 px-4 rounded-full bg-[#3cc4b4] text-[#052321] hover:bg-[#5cd8c9] disabled:opacity-60 text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 shadow-lg transition-colors cursor-pointer"
            >
              <Share2 className="w-4 h-4" />
              {sharing ? 'በማጋራት ላይ...' : 'አጋራ'}
            </button>
          </div>

          {statusMsg && (
            <p
              role="status"
              className="text-xs font-semibold text-[#8ef0d6] bg-black/40 border border-[#8ef0d6]/30 rounded-full px-4 py-1.5"
            >
              {statusMsg}
            </p>
          )}
        </div>
      )}
    </div>
  );
};
