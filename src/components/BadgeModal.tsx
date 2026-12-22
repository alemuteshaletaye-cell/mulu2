import React, { useEffect, useRef } from 'react';
import QRCode from 'qrcode';
import { Download, Printer, User, X } from 'lucide-react';
import { Department, Member } from '../types';
import { FgbcLogo } from './FgbcLogo';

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
  const qrCanvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (!member || !qrCanvasRef.current) return;
    const payload = JSON.stringify({
      church: 'FGBC-BOLE',
      badge: member.badgeCode,
      memberId: member.id,
      name: member.fullName,
      phone: member.phone,
    });
    QRCode.toCanvas(qrCanvasRef.current, payload, {
      width: 156,
      margin: 1,
      color: { dark: '#002347', light: '#FFFFFF' },
      errorCorrectionLevel: 'H',
    }).catch((err) => console.error('QR generation failed:', err));
  }, [member]);

  if (!member) return null;

  const approvedDepts = departments.filter((d) => member.deptStatus?.[d.id] === 'approved');

  const handlePrint = () => {
    document.body.classList.remove('print-sheet-mode');
    document.body.classList.add('print-badge-mode');
    window.print();
    window.setTimeout(() => document.body.classList.remove('print-badge-mode'), 400);
  };

  const handleDownloadPng = () => {
    const canvas = document.createElement('canvas');
    canvas.width = 680;
    canvas.height = 960;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    const grad = ctx.createLinearGradient(0, 0, 680, 210);
    grad.addColorStop(0, '#0F172A');
    grad.addColorStop(1, '#1B6CA8');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 680, 210);

    ctx.fillStyle = '#FFFFFF';
    ctx.textAlign = 'center';
    ctx.font = 'bold 23px "Noto Sans Ethiopic", sans-serif';
    ctx.fillText('የኢትዮጵያ ሙሉወንጌል አማኞች ቤተክርስቲያን', 340, 78);
    ctx.fillStyle = '#BFDBFE';
    ctx.font = '600 18px "Noto Sans Ethiopic", sans-serif';
    ctx.fillText('የቦሌ አጥብያ — ኦፊሴላዊ የአባልነት ዲጂታል ባጅ', 340, 122);
    ctx.fillStyle = '#E2E8F0';
    ctx.font = '500 14px "Noto Sans Ethiopic", sans-serif';
    ctx.fillText('“ኢየሱስ ክርስቶስ ትናንትና ዛሬ እስከ ለዘላለምም ያው ነው።” ዕብ 13፡8', 340, 166);

    const finishExport = (photoImg: HTMLImageElement | null) => {
      if (photoImg) {
        ctx.save();
        ctx.beginPath();
        ctx.roundRect(275, 240, 130, 130, 20);
        ctx.clip();
        ctx.drawImage(photoImg, 275, 240, 130, 130);
        ctx.restore();
      } else {
        ctx.fillStyle = '#EFF6FF';
        ctx.beginPath();
        ctx.roundRect(275, 240, 130, 130, 20);
        ctx.fill();
        ctx.strokeStyle = '#BFDBFE';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.fillStyle = '#003B6F';
        ctx.font = 'bold 34px "Plus Jakarta Sans", sans-serif';
        ctx.fillText('FGBC', 340, 318);
      }

      ctx.fillStyle = '#0F172A';
      ctx.font = 'bold 30px "Noto Sans Ethiopic", sans-serif';
      ctx.fillText(member.fullName, 340, 418);

      ctx.fillStyle = '#475569';
      ctx.font = '600 18px "JetBrains Mono", monospace';
      ctx.fillText(`${member.badgeCode}  ·  ${member.phone}`, 340, 456);

      ctx.fillStyle = '#1B6CA8';
      ctx.font = '600 16px "Noto Sans Ethiopic", sans-serif';
      const deptText =
        approvedDepts.length > 0
          ? approvedDepts.map((d) => d.name).join(' · ')
          : 'የቦሌ አጥብያ ምዕመን';
      ctx.fillText(deptText, 340, 492);

      if (qrCanvasRef.current) {
        ctx.strokeStyle = '#E2E8F0';
        ctx.lineWidth = 2;
        ctx.strokeRect(234, 526, 212, 212);
        ctx.drawImage(qrCanvasRef.current, 244, 536, 192, 192);
      }

      ctx.fillStyle = '#64748B';
      ctx.font = '500 15px "Noto Sans Ethiopic", sans-serif';
      ctx.fillText('ለህብረት ስብሰባዎች፣ ኮንፈረንሶች እና የመገኘት (Attendance) ክትትል', 340, 795);

      ctx.fillStyle = '#003B6F';
      ctx.font = 'bold 15px "Noto Sans Ethiopic", sans-serif';
      ctx.fillText(`ሰፈር: ${member.address}  ·  ${member.registrationType}`, 340, 832);

      const link = document.createElement('a');
      link.download = `FGBC-Bole-Badge-${member.badgeCode}.png`;
      link.href = canvas.toDataURL('image/png');
      link.click();
      onNotify('የአባልነት ባጅ (PNG) ዳውንሎድ ተደርጓል!');
    };

    if (member.photoUrl) {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => finishExport(img);
      img.onerror = () => finishExport(null);
      img.src = member.photoUrl;
    } else {
      finishExport(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-label="የአባልነት ዲጂታል ባጅ"
    >
      <div
        id="badge-printable-area"
        className="max-w-sm w-full glass-strong rounded-[28px] overflow-hidden border border-white/22 shadow-2xl"
      >
        <div className="glass-hero-banner p-5 text-center text-white relative border-b border-white/15">
          <button
            type="button"
            onClick={onClose}
            className="no-print absolute top-3.5 right-3.5 p-2 rounded-full text-white/80 hover:text-white hover:bg-white/12 transition-colors"
            aria-label="ዝጋ"
          >
            <X className="w-4 h-4" />
          </button>
          <div className="w-11 h-11 rounded-full bg-white mx-auto flex items-center justify-center mb-2.5 shadow-md">
            <FgbcLogo size={36} />
          </div>
          <p className="text-[11px] font-medium text-[#8ef0d6]">
            የኢትዮጵያ ሙሉወንጌል አማኞች ቤተክርስቲያን
          </p>
          <h3 className="text-sm font-bold text-white mt-0.5">
            የቦሌ አጥቢያ · የአባልነት ዲጂታል ባጅ
          </h3>
        </div>

        <div className="p-6 text-center space-y-4">
          <div className="w-20 h-20 rounded-2xl mx-auto bg-white/10 border border-white/18 overflow-hidden flex items-center justify-center">
            {member.photoUrl ? (
              <img
                src={member.photoUrl}
                alt={member.fullName}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            ) : (
              <User className="w-8 h-8 text-[#8ef0d6]" />
            )}
          </div>

          <div>
            <p className="text-xs font-semibold text-[#8ef0d6]">
              የተረጋገጠ አባል · {member.registrationType}
            </p>
            <h2 className="text-xl font-bold text-white mt-1">
              {member.fullName}
            </h2>
            <p className="text-xs text-white/70 font-mono-num mt-1">
              {member.badgeCode} · {member.phone}
            </p>
            <p className="text-xs text-white/75 mt-1">
              {member.address}
              {approvedDepts.length > 0 && ` · ${approvedDepts.map((d) => d.name).join(' / ')}`}
            </p>
          </div>

          <div className="py-3 flex justify-center border-y border-white/14">
            <div className="p-2.5 paper-surface rounded-2xl shadow-md">
              <canvas ref={qrCanvasRef} />
            </div>
          </div>

          <p className="text-xs text-white/75 leading-relaxed">
            ይህንን QR ባጅ ለህብረት ስብሰባዎች፣ ኮንፈረንሶች እና የመገኘት ፈጣን ምዝገባ ይጠቀሙበት።
          </p>

          <div className="no-print grid grid-cols-2 gap-3 pt-1">
            <button
              type="button"
              onClick={handlePrint}
              className="py-2.5 px-4 rounded-full spatial-btn-soft text-xs font-semibold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
            >
              <Printer className="w-4 h-4" />
              አትም
            </button>
            <button
              type="button"
              onClick={handleDownloadPng}
              className="py-2.5 px-4 rounded-full spatial-mint-btn text-xs inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
            >
              <Download className="w-4 h-4" />
              አውርድ (PNG)
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
