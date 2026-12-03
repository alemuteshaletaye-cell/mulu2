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
    grad.addColorStop(0, '#001D3D');
    grad.addColorStop(1, '#0066B3');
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

      ctx.fillStyle = '#002347';
      ctx.font = 'bold 30px "Noto Sans Ethiopic", sans-serif';
      ctx.fillText(member.fullName, 340, 418);

      ctx.fillStyle = '#475569';
      ctx.font = '600 18px "JetBrains Mono", monospace';
      ctx.fillText(`${member.badgeCode}  ·  ${member.phone}`, 340, 456);

      ctx.fillStyle = '#0066B3';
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
        className="max-w-sm w-full bg-white dark:bg-slate-900 rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 shadow-2xl"
      >
        <div className="bg-[#002347] p-5 text-center text-white relative">
          <button
            type="button"
            onClick={onClose}
            className="no-print absolute top-3.5 right-3.5 p-2 rounded-lg text-blue-200 hover:text-white hover:bg-white/10 transition-colors"
            aria-label="ዝጋ"
          >
            <X className="w-4 h-4" />
          </button>
          <div className="w-11 h-11 rounded-full bg-white mx-auto flex items-center justify-center mb-2.5">
            <FgbcLogo size={36} />
          </div>
          <p className="text-[11px] font-medium text-blue-200">
            የኢትዮጵያ ሙሉወንጌል አማኞች ቤተክርስቲያን
          </p>
          <h3 className="text-sm font-bold text-white mt-0.5">
            የቦሌ አጥብያ · የአባልነት ዲጂታል ባጅ
          </h3>
        </div>

        <div className="p-6 text-center space-y-4">
          <div className="w-20 h-20 rounded-xl mx-auto bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 overflow-hidden flex items-center justify-center">
            {member.photoUrl ? (
              <img
                src={member.photoUrl}
                alt={member.fullName}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            ) : (
              <User className="w-8 h-8 text-[#0066B3] dark:text-blue-400" />
            )}
          </div>

          <div>
            <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
              የተረጋገጠ አባል · {member.registrationType}
            </p>
            <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100 mt-1">
              {member.fullName}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 font-mono-num mt-1">
              {member.badgeCode} · {member.phone}
            </p>
            <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
              {member.address}
              {approvedDepts.length > 0 && ` · ${approvedDepts.map((d) => d.name).join(' / ')}`}
            </p>
          </div>

          <div className="py-3 flex justify-center border-y border-slate-200 dark:border-slate-800">
            <div className="p-2.5 bg-white rounded-xl border border-slate-200">
              <canvas ref={qrCanvasRef} />
            </div>
          </div>

          <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
            ይህንን QR ባጅ ለህብረት ስብሰባዎች፣ ኮንፈረንሶች እና የመገኘት (Attendance) ፈጣን ምዝገባ ይጠቀሙበት።
          </p>

          <div className="no-print grid grid-cols-2 gap-3 pt-1">
            <button
              type="button"
              onClick={handlePrint}
              className="py-2.5 px-4 rounded-lg bg-[#0066B3] hover:bg-[#003B6F] text-white text-xs font-semibold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
            >
              <Printer className="w-4 h-4" />
              ፕሪንት አድርግ
            </button>
            <button
              type="button"
              onClick={handleDownloadPng}
              className="py-2.5 px-4 rounded-lg bg-slate-900 hover:bg-slate-800 dark:bg-slate-100 dark:hover:bg-white dark:text-slate-900 text-white text-xs font-semibold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
            >
              <Download className="w-4 h-4" />
              ዳውንሎድ (PNG)
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
