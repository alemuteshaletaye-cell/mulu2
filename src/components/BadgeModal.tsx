import React, { useEffect, useState } from 'react';
import { Download, Loader2, Printer, Share2, X } from 'lucide-react';
import { Department, Member } from '../types';
import {
  downloadBadgePng,
  getBadgeUrl,
  renderBadgeDataUrl,
  shareBadgePng,
} from '../utils/badgeImage';

interface BadgeModalProps {
  member: Member | null;
  departments: Department[];
  onClose: () => void;
  onNotify: (msg: string, isError?: boolean) => void;
}

export const BadgeModal: React.FC<BadgeModalProps> = ({
  member,
  departments,
  onClose,
  onNotify,
}) => {
  const [badgeImgUrl, setBadgeImgUrl] = useState<string>('');
  const [generating, setGenerating] = useState(false);
  const [sharing, setSharing] = useState(false);

  useEffect(() => {
    if (!member) {
      setBadgeImgUrl('');
      return;
    }
    let active = true;
    setGenerating(true);
    setBadgeImgUrl('');

    renderBadgeDataUrl(member, departments, getBadgeUrl(member.id))
      .then((url) => {
        if (!active) return;
        setBadgeImgUrl(url);
        setGenerating(false);
      })
      .catch((err) => {
        console.error('Badge image generation failed:', err);
        if (!active) return;
        setGenerating(false);
        onNotify('የባጁን ፎቶ ማዘጋጀት አልተቻለም።', true);
      });

    return () => {
      active = false;
    };
  }, [member, departments, onNotify]);

  if (!member) return null;

  const handlePrint = () => {
    document.body.classList.remove('print-sheet-mode');
    document.body.classList.add('print-badge-mode');
    window.print();
    window.setTimeout(() => document.body.classList.remove('print-badge-mode'), 400);
  };

  const handleDownloadPng = () => {
    if (!badgeImgUrl) return;
    downloadBadgePng(badgeImgUrl, member.badgeCode);
    onNotify('የአባልነት ባጅ (PNG) ዳውንሎድ ተደርጓል!');
  };

  const handleShare = async () => {
    if (!badgeImgUrl || sharing) return;
    setSharing(true);
    try {
      const result = await shareBadgePng(badgeImgUrl, member, getBadgeUrl(member.id));
      if (result === 'shared-file' || result === 'shared-link') {
        onNotify('ባጁ በተሳካ ሁኔታ ተጋርቷል!');
      } else if (result === 'downloaded-and-copied') {
        onNotify('የባጁ ፎቶ ወርዷል፣ ሊንኩም ተቀድቷል!');
      }
    } finally {
      setSharing(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-label="የአባልነት ዲጂታል ባጅ"
    >
      <div className="max-w-sm w-full glass-strong rounded-[28px] overflow-hidden border border-white/22 shadow-2xl p-4 space-y-3 relative">
        <button
          type="button"
          onClick={onClose}
          className="no-print absolute top-3 right-3 z-10 p-2 rounded-full bg-black/50 text-white/90 hover:text-white hover:bg-black/70 transition-colors cursor-pointer"
          aria-label="ዝጋ"
        >
          <X className="w-4 h-4" />
        </button>

        <div
          id="badge-printable-area"
          className="w-full rounded-[20px] overflow-hidden bg-white shadow-md min-h-[340px] flex items-center justify-center"
        >
          {generating || !badgeImgUrl ? (
            <div className="py-20 flex flex-col items-center gap-2.5 text-slate-600">
              <Loader2 className="w-7 h-7 animate-spin text-[#1a7a78]" />
              <p className="text-xs font-medium">የባጁ ፎቶ በመዘጋጀት ላይ ነው...</p>
            </div>
          ) : (
            <img
              src={badgeImgUrl}
              alt={`${member.fullName} — የአባልነት ባጅ`}
              className="w-full h-auto block select-auto"
            />
          )}
        </div>

        <div className="no-print grid grid-cols-3 gap-2">
          <button
            type="button"
            onClick={handlePrint}
            disabled={!badgeImgUrl}
            className="min-h-[42px] py-2 px-3 rounded-full spatial-btn-soft disabled:opacity-50 text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            አትም
          </button>
          <button
            type="button"
            onClick={handleDownloadPng}
            disabled={!badgeImgUrl}
            className="min-h-[42px] py-2 px-3 rounded-full spatial-btn-soft disabled:opacity-50 text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            አውርድ
          </button>
          <button
            type="button"
            onClick={handleShare}
            disabled={!badgeImgUrl || sharing}
            className="min-h-[42px] py-2 px-3 rounded-full spatial-mint-btn disabled:opacity-50 text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer"
          >
            <Share2 className="w-3.5 h-3.5" />
            አጋራ
          </button>
        </div>
      </div>
    </div>
  );
};
