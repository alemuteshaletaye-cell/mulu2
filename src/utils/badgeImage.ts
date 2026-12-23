import QRCode from 'qrcode';
import { Department, Member } from '../types';

const FGBC_LOGO_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200" viewBox="0 0 200 200" fill="none">
  <circle cx="100" cy="100" r="92" fill="white" stroke="#1B6CA8" stroke-width="5.5"/>
  <path d="M63 108V91C50 93 36 86 26 73C41 72 52 66 59 54C57 44 63 35 73 35C79 35 84 38 87 42L95 43L88 49C88 57 93 64 103 66C112 68 122 65 130 60" stroke="#1B6CA8" stroke-width="4.8" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M75 91V106" stroke="#1B6CA8" stroke-width="4.8" stroke-linecap="round"/>
  <circle cx="72" cy="44" r="3.2" fill="#1B6CA8"/>
  <path d="M46 112C63 104 83 106 100 116C117 106 137 104 154 112V156C137 148 117 150 100 158C83 150 63 148 46 156V112Z" fill="white" stroke="#1B6CA8" stroke-width="4.8" stroke-linejoin="round"/>
  <path d="M100 116V158" stroke="#1B6CA8" stroke-width="4.2"/>
  <path d="M132 24H146V64H180V78H146V172H132V78H98V64H132V24Z" fill="#D14B72"/>
</svg>`;

export function getBadgeUrl(memberId: string): string {
  const baseUrl = `${window.location.origin}${window.location.pathname}`;
  return `${baseUrl}#/badge/${encodeURIComponent(memberId)}`;
}

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    if (/^https?:\/\//i.test(src)) {
      img.crossOrigin = 'anonymous';
    }
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const words = text.trim().split(/\s+/);
  if (words.length <= 1) return [text];
  const lines: string[] = [];
  let current = words[0];
  for (let i = 1; i < words.length; i += 1) {
    const candidate = `${current} ${words[i]}`;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      lines.push(current);
      current = words[i];
    }
  }
  lines.push(current);
  return lines.slice(0, 2);
}

/**
 * Generates a crisp standalone digital ID badge image (PNG data URL)
 * containing the official logo, member photo, name, code, phone, zone, departments, and QR code.
 */
export async function renderBadgeDataUrl(
  member: Member,
  departments: Department[],
  badgeUrl = getBadgeUrl(member.id)
): Promise<string> {
  const width = 720;
  const height = 1040;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D context unavailable');
  }

  // Wait briefly for Ethiopic web font if already loading (never stall long)
  try {
    if (document.fonts && document.fonts.ready) {
      await Promise.race([
        document.fonts.ready,
        new Promise((resolve) => window.setTimeout(resolve, 450)),
      ]);
    }
  } catch {
    // proceed with system fallback font
  }

  // Soft card background
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.roundRect(0, 0, width, height, 36);
  ctx.fill();

  // Header gradient banner
  const grad = ctx.createLinearGradient(0, 0, width, 260);
  grad.addColorStop(0, '#092334');
  grad.addColorStop(0.55, '#0f3c5c');
  grad.addColorStop(1, '#1a7a78');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.roundRect(0, 0, width, 258, [36, 36, 0, 0]);
  ctx.fill();

  // Accent gold-mint bottom ribbon under header
  const ribbon = ctx.createLinearGradient(0, 0, width, 0);
  ribbon.addColorStop(0, '#3cc4b4');
  ribbon.addColorStop(0.5, '#8ef0d6');
  ribbon.addColorStop(1, '#3cc4b4');
  ctx.fillStyle = ribbon;
  ctx.fillRect(0, 252, width, 8);

  // Subtle decorative glow circle in header
  ctx.save();
  ctx.fillStyle = 'rgba(142, 240, 214, 0.12)';
  ctx.beginPath();
  ctx.arc(width - 90, 40, 120, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Load logo, member photo, and QR code in parallel
  const logoDataUri = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(FGBC_LOGO_SVG)}`;
  const [logoImg, photoImg, qrDataUrl] = await Promise.all([
    loadImage(logoDataUri),
    member.photoUrl ? loadImage(member.photoUrl) : Promise.resolve(null),
    QRCode.toDataURL(badgeUrl, {
      width: 240,
      margin: 1,
      color: { dark: '#002347', light: '#FFFFFF' },
      errorCorrectionLevel: 'M',
    }).catch(() => ''),
  ]);
  const qrImg = qrDataUrl ? await loadImage(qrDataUrl) : null;

  // Header logo circle
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.arc(width / 2, 74, 46, 0, Math.PI * 2);
  ctx.fill();
  if (logoImg) {
    ctx.drawImage(logoImg, width / 2 - 40, 34, 80, 80);
  }

  // Header text
  ctx.textAlign = 'center';
  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'bold 23px "Noto Sans Ethiopic", "Manrope", sans-serif';
  ctx.fillText('ኢትዮጵያ ሙሉ ወንጌል አማኞች የቦሌ አጥቢያ', width / 2, 158);

  ctx.fillStyle = '#8ef0d6';
  ctx.font = '700 18px "Noto Sans Ethiopic", "Manrope", sans-serif';
  ctx.fillText('ኦፊሴላዊ የአባልነት ዲጂታል ባጅ', width / 2, 194);

  ctx.fillStyle = 'rgba(255,255,255,0.82)';
  ctx.font = '500 14px "Noto Sans Ethiopic", "Manrope", sans-serif';
  ctx.fillText('“ኢየሱስ ክርስቶስ ትናንትና ዛሬ እስከ ለዘላለምም ያው ነው።” · ዕብ 13፡8', width / 2, 228);

  // Member photo (rounded square overlapping slightly clean below header)
  const photoSize = 152;
  const photoX = (width - photoSize) / 2;
  const photoY = 286;

  ctx.save();
  ctx.shadowColor = 'rgba(15, 23, 42, 0.14)';
  ctx.shadowBlur = 18;
  ctx.shadowOffsetY = 6;
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.roundRect(photoX - 6, photoY - 6, photoSize + 12, photoSize + 12, 30);
  ctx.fill();
  ctx.restore();

  if (photoImg) {
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(photoX, photoY, photoSize, photoSize, 26);
    ctx.clip();
    // Center-crop image into square
    const aspect = photoImg.width / Math.max(1, photoImg.height);
    let sx = 0;
    let sy = 0;
    let sw = photoImg.width;
    let sh = photoImg.height;
    if (aspect > 1) {
      sw = photoImg.height;
      sx = (photoImg.width - sw) / 2;
    } else if (aspect < 1) {
      sh = photoImg.width;
      sy = (photoImg.height - sh) / 2;
    }
    ctx.drawImage(photoImg, sx, sy, sw, sh, photoX, photoY, photoSize, photoSize);
    ctx.restore();
  } else {
    ctx.fillStyle = '#ECFEFF';
    ctx.beginPath();
    ctx.roundRect(photoX, photoY, photoSize, photoSize, 26);
    ctx.fill();
    ctx.strokeStyle = '#99F6E4';
    ctx.lineWidth = 3;
    ctx.stroke();

    const initials = member.fullName
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((w) => w.charAt(0))
      .join('');
    ctx.fillStyle = '#0F4C5C';
    ctx.font = 'bold 46px "Noto Sans Ethiopic", "Manrope", sans-serif';
    ctx.fillText(initials || 'FGBC', width / 2, photoY + 94);
  }

  // Verified badge label
  ctx.fillStyle = '#0F766E';
  ctx.font = '700 15px "Noto Sans Ethiopic", "Manrope", sans-serif';
  const regLabel = member.registrationType
    ? `የተረጋገጠ አባል · ${member.registrationType}`
    : 'የተረጋገጠ የቦሌ አጥቢያ አባል';
  ctx.fillText(regLabel, width / 2, 476);

  // Full name (wrapped safely if very long)
  ctx.fillStyle = '#0F172A';
  ctx.font = 'bold 34px "Noto Sans Ethiopic", "Manrope", sans-serif';
  const nameLines = wrapText(ctx, member.fullName, width - 84);
  nameLines.forEach((line, idx) => {
    ctx.fillText(line, width / 2, 522 + idx * 40);
  });
  const afterNameY = 522 + (nameLines.length - 1) * 40;

  // Badge code + Phone
  ctx.fillStyle = '#334155';
  ctx.font = '700 20px "JetBrains Mono", monospace';
  const codeLine = [member.badgeCode, member.phone].filter(Boolean).join('  ·  ');
  ctx.fillText(codeLine, width / 2, afterNameY + 42);

  // Zone / Address / Household
  const locationParts = [member.zone || member.address];
  if (member.householdName) locationParts.push(`ቤተሰብ፡ ${member.householdName}`);
  ctx.fillStyle = '#475569';
  ctx.font = '500 16px "Noto Sans Ethiopic", "Manrope", sans-serif';
  ctx.fillText(locationParts.filter(Boolean).join('  ·  '), width / 2, afterNameY + 76);

  // Departments
  const approvedDepts = departments.filter((d) => member.deptStatus?.[d.id] === 'approved');
  const deptText =
    approvedDepts.length > 0
      ? approvedDepts.map((d) => d.name).join(' · ')
      : member.spiritualStage || 'የቦሌ አጥቢያ ምዕመን';
  ctx.fillStyle = '#1B6CA8';
  ctx.font = '700 16px "Noto Sans Ethiopic", "Manrope", sans-serif';
  const deptLines = wrapText(ctx, deptText, width - 96);
  deptLines.forEach((line, idx) => {
    ctx.fillText(line, width / 2, afterNameY + 108 + idx * 24);
  });

  // Subtle divider line
  ctx.strokeStyle = '#E2E8F0';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(84, 678);
  ctx.lineTo(width - 84, 678);
  ctx.stroke();

  // QR Frame
  const qrFrameSize = 216;
  const qrFrameX = (width - qrFrameSize) / 2;
  const qrFrameY = 706;
  ctx.fillStyle = '#FFFFFF';
  ctx.strokeStyle = '#CBD5E1';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.roundRect(qrFrameX, qrFrameY, qrFrameSize, qrFrameSize, 22);
  ctx.fill();
  ctx.stroke();

  if (qrImg) {
    ctx.drawImage(qrImg, qrFrameX + 12, qrFrameY + 12, qrFrameSize - 24, qrFrameSize - 24);
  }

  // Footer instructions
  ctx.fillStyle = '#64748B';
  ctx.font = '500 15px "Noto Sans Ethiopic", "Manrope", sans-serif';
  ctx.fillText('ለህብረት ስብሰባዎች፣ ኮንፈረንሶች እና የመገኘት (Attendance) ክትትል', width / 2, 962);

  // Bottom bar
  ctx.fillStyle = '#0F172A';
  ctx.beginPath();
  ctx.roundRect(0, height - 48, width, 48, [0, 0, 36, 36]);
  ctx.fill();
  ctx.fillStyle = '#8ef0d6';
  ctx.font = '600 14px "Noto Sans Ethiopic", "Manrope", sans-serif';
  ctx.fillText(
    member.active === false ? 'ሁኔታ፡ ቦዝኗል' : 'ሁኔታ፡ ንቁ የተረጋገጠ አባል  ·  Bole FGBC ECMS',
    width / 2,
    height - 19
  );

  return canvas.toDataURL('image/png');
}

export function downloadBadgePng(dataUrl: string, badgeCode: string): void {
  const link = document.createElement('a');
  link.download = `FGBC-Bole-Badge-${badgeCode || 'member'}.png`;
  link.href = dataUrl;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

function dataUrlToBlob(dataUrl: string): Blob {
  const [meta, b64] = dataUrl.split(',');
  const mimeMatch = meta.match(/data:([^;]+)/);
  const mime = mimeMatch ? mimeMatch[1] : 'image/png';
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mime });
}

export type ShareBadgeResult = 'shared-file' | 'shared-link' | 'downloaded-and-copied' | 'cancelled';

export async function shareBadgePng(
  dataUrl: string,
  member: Member,
  badgeUrl = getBadgeUrl(member.id)
): Promise<ShareBadgeResult> {
  const filename = `FGBC-Bole-Badge-${member.badgeCode || 'member'}.png`;
  const title = `${member.fullName} — የቦሌ አጥቢያ ባጅ`;
  const text = `ኢትዮጵያ ሙሉ ወንጌል አማኞች የቦሌ አጥቢያ\nየአባልነት ባጅ: ${member.fullName} (${member.badgeCode})`;

  try {
    const blob = dataUrlToBlob(dataUrl);
    const file = new File([blob], filename, { type: 'image/png' });

    if (
      typeof navigator !== 'undefined' &&
      typeof navigator.share === 'function' &&
      typeof navigator.canShare === 'function' &&
      navigator.canShare({ files: [file] })
    ) {
      await navigator.share({ files: [file], title, text });
      return 'shared-file';
    }

    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      await navigator.share({ title, text, url: badgeUrl });
      return 'shared-link';
    }
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      return 'cancelled';
    }
    // fall through to download + copy fallback
  }

  downloadBadgePng(dataUrl, member.badgeCode);
  try {
    await navigator.clipboard.writeText(badgeUrl);
  } catch {
    // ignore clipboard error on insecure/restricted contexts
  }
  return 'downloaded-and-copied';
}
