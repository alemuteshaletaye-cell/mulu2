import QRCode from 'qrcode';
import { Department, Member } from '../types';

export const FGBC_LOGO_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200" viewBox="0 0 200 200" fill="none">
  <circle cx="100" cy="100" r="95" fill="#FFFFFF" stroke="#0E76BC" stroke-width="4.2"/>
  <path d="M58 104 L57 90 C54 84 49 76 46 69 C41 66 37 68 31 74 C24 81 18 88 15 92 C12 95 16 97 22 93 C28 89 34 83 39 79 C42 77 45 79 47 83 C49 87 50 94 50 105" fill="#FFFFFF" stroke="#0E76BC" stroke-width="3.8" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M72 103 L73 91 C77 86 83 80 87 74 C90 69 94 69 99 72 C106 76 116 83 128 86 L128 82 C119 76 116 64 109 55 C103 48 94 47 85 50 C80 52 77 50 75 46 C74 43 75 40 78 37 L86 33 C82 32 76 32 72 32 C66 28 59 29 56 35 C53 40 53 45 50 47 C46 50 38 48 31 53 C24 58 21 67 17 75 C14 82 11 88 15 92" fill="#FFFFFF" stroke="#0E76BC" stroke-width="3.8" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M52 103 C53 96 58 92 63 92 C67 92 70 96 71 102" fill="#FFFFFF" stroke="#0E76BC" stroke-width="3.4" stroke-linecap="round"/>
  <circle cx="67.5" cy="40.5" r="3.4" fill="#0E76BC"/>
  <path d="M44 166 C62 159 83 160 100 168 C117 160 138 159 156 166 L156 171 C138 164 117 165 100 173 C83 165 62 164 44 171 Z" fill="#FFFFFF" stroke="#0E76BC" stroke-width="3.4" stroke-linejoin="round"/>
  <line x1="44" y1="171" x2="156" y2="171" stroke="#0E76BC" stroke-width="3.4" stroke-linecap="round"/>
  <path d="M44 113 C61 101 82 101 100 112 C118 101 139 101 156 113 V166 C139 157 118 157 100 167 C82 157 61 157 44 166 Z" fill="#FFFFFF" stroke="#0E76BC" stroke-width="3.8" stroke-linejoin="round"/>
  <path d="M100 112 V167" stroke="#0E76BC" stroke-width="3.4" stroke-linecap="round"/>
  <path d="M129.5 23.5 H145.5 V62.5 H179.5 V78.5 H145.5 V176.5 H129.5 V78.5 H96.5 V62.5 H129.5 Z" fill="#DB437A"/>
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
 * Generates a high-resolution, print-ready digital ID badge PNG data URL.
 * Uses aspect-preserving portrait-safe cropping (`naturalWidth` / `naturalHeight`)
 * so member photos are NEVER stretched or distorted, plus dynamic vertical spacing
 * so long Amharic names never collide with the QR frame.
 */
export async function renderBadgeDataUrl(
  member: Member,
  departments: Department[],
  badgeUrl = getBadgeUrl(member.id)
): Promise<string> {
  const width = 760;
  const height = 1120;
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

  // Outer card background with crisp border
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.roundRect(0, 0, width, height, 36);
  ctx.fill();

  // Subtle geometric guilloché-style bottom paper tint
  const bgTint = ctx.createLinearGradient(0, 270, 0, height - 56);
  bgTint.addColorStop(0, '#FFFFFF');
  bgTint.addColorStop(0.65, '#F8FAFC');
  bgTint.addColorStop(1, '#EFF6FF');
  ctx.fillStyle = bgTint;
  ctx.fillRect(0, 270, width, height - 326);

  // Subtle inner gold-blue double border frame around white area
  ctx.strokeStyle = 'rgba(14, 118, 188, 0.14)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(20, 20, width - 40, height - 40, 26);
  ctx.stroke();

  // Royal blue & teal gradient header banner
  const grad = ctx.createLinearGradient(0, 0, width, 285);
  grad.addColorStop(0, '#07223B');
  grad.addColorStop(0.5, '#0E4E82');
  grad.addColorStop(1, '#0F766E');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.roundRect(0, 0, width, 278, [36, 36, 0, 0]);
  ctx.fill();

  // Soft ornamental arcs in header
  ctx.save();
  ctx.strokeStyle = 'rgba(255,255,255,0.08)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(width - 40, 30, 175, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(40, 250, 145, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  // Gold + magenta accent ribbon beneath header
  const ribbon = ctx.createLinearGradient(0, 0, width, 0);
  ribbon.addColorStop(0, '#C89B3C');
  ribbon.addColorStop(0.32, '#F4D58D');
  ribbon.addColorStop(0.5, '#DB437A');
  ribbon.addColorStop(0.68, '#F4D58D');
  ribbon.addColorStop(1, '#C89B3C');
  ctx.fillStyle = ribbon;
  ctx.fillRect(0, 272, width, 8);

  // Load logo, member photo, and QR code in parallel
  const logoDataUri = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(FGBC_LOGO_SVG)}`;
  const [logoImg, photoImg, qrDataUrl] = await Promise.all([
    loadImage(logoDataUri),
    member.photoUrl ? loadImage(member.photoUrl) : Promise.resolve(null),
    QRCode.toDataURL(badgeUrl, {
      width: 260,
      margin: 1,
      color: { dark: '#07223B', light: '#FFFFFF' },
      errorCorrectionLevel: 'M',
    }).catch(() => ''),
  ]);
  const qrImg = qrDataUrl ? await loadImage(qrDataUrl) : null;

  // Faint centered watermark emblem behind content
  if (logoImg) {
    ctx.save();
    ctx.globalAlpha = 0.045;
    ctx.drawImage(logoImg, width / 2 - 175, 495, 350, 350);
    ctx.restore();
  }

  // Header official logo ring
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.28)';
  ctx.shadowBlur = 16;
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.arc(width / 2, 76, 48, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  if (logoImg) {
    ctx.drawImage(logoImg, width / 2 - 44, 32, 88, 88);
  }

  // Header typography
  ctx.textAlign = 'center';
  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'bold 24px "Noto Sans Ethiopic", "Manrope", sans-serif';
  ctx.fillText('ኢትዮጵያ ሙሉ ወንጌል አማኞች የቦሌ አጥቢያ', width / 2, 162);

  ctx.fillStyle = '#F4D58D';
  ctx.font = '700 17px "Noto Sans Ethiopic", "Manrope", sans-serif';
  ctx.fillText('ኦፊሴላዊ የአባልነት ዲጂታል መታወቂያ ባጅ', width / 2, 198);

  ctx.fillStyle = 'rgba(255,255,255,0.84)';
  ctx.font = '500 13.5px "Noto Sans Ethiopic", "Manrope", sans-serif';
  ctx.fillText('“ኢየሱስ ክርስቶስ ትናንትና ዛሬ እስከ ለዘላለምም ያው ነው።” · ዕብ 13፡8', width / 2, 232);

  // Member photo frame (strictly square 1:1 with portrait-safe center-upper crop — zero distortion!)
  const photoSize = 180;
  const photoX = (width - photoSize) / 2;
  const photoY = 250; // slight stylish overlap across the header ribbon

  ctx.save();
  ctx.shadowColor = 'rgba(7, 34, 59, 0.2)';
  ctx.shadowBlur = 22;
  ctx.shadowOffsetY = 8;
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.roundRect(photoX - 7, photoY - 7, photoSize + 14, photoSize + 14, 32);
  ctx.fill();
  ctx.restore();

  ctx.strokeStyle = '#0E76BC';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.roundRect(photoX - 4, photoY - 4, photoSize + 8, photoSize + 8, 29);
  ctx.stroke();

  if (photoImg && photoImg.naturalWidth > 0 && photoImg.naturalHeight > 0) {
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(photoX, photoY, photoSize, photoSize, 26);
    ctx.clip();
    // Strictly preserve natural aspect ratio using cover math with upper bias for faces
    const srcW = photoImg.naturalWidth;
    const srcH = photoImg.naturalHeight;
    const aspect = srcW / srcH;
    let sx = 0;
    let sy = 0;
    let sw = srcW;
    let sh = srcH;
    if (aspect > 1) {
      // Landscape: crop sides equally
      sw = srcH;
      sx = (srcW - sw) / 2;
    } else if (aspect < 1) {
      // Portrait: bias slightly upward so heads/eyes are perfectly centered
      sh = srcW;
      sy = Math.max(0, (srcH - sh) * 0.18);
    }
    ctx.drawImage(photoImg, sx, sy, sw, sh, photoX, photoY, photoSize, photoSize);
    ctx.restore();
  } else {
    const phGrad = ctx.createLinearGradient(photoX, photoY, photoX + photoSize, photoY + photoSize);
    phGrad.addColorStop(0, '#E0F2FE');
    phGrad.addColorStop(1, '#CCFBF1');
    ctx.fillStyle = phGrad;
    ctx.beginPath();
    ctx.roundRect(photoX, photoY, photoSize, photoSize, 26);
    ctx.fill();

    const initials = member.fullName
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((w) => w.charAt(0))
      .join('');
    ctx.fillStyle = '#07223B';
    ctx.font = 'bold 52px "Noto Sans Ethiopic", "Manrope", sans-serif';
    ctx.fillText(initials || 'FGBC', width / 2, photoY + 108);
  }

  // Verified ribbon pill
  const regLabel = member.registrationType
    ? `✓ የተረጋገጠ አባል · ${member.registrationType}`
    : '✓ የተረጋገጠ የቦሌ አጥቢያ አባል';
  ctx.font = '700 14.5px "Noto Sans Ethiopic", "Manrope", sans-serif';
  const pillW = Math.min(width - 120, Math.max(260, ctx.measureText(regLabel).width + 44));
  const pillX = (width - pillW) / 2;
  const pillY = photoY + photoSize + 24;
  ctx.fillStyle = '#ECFDF5';
  ctx.strokeStyle = '#6EE7B7';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.roundRect(pillX, pillY, pillW, 34, 17);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#047857';
  ctx.fillText(regLabel, width / 2, pillY + 23);

  // Full name (wrapped safely for long Ethiopian names)
  ctx.fillStyle = '#07223B';
  ctx.font = 'bold 34px "Noto Sans Ethiopic", "Manrope", sans-serif';
  const nameLines = wrapText(ctx, member.fullName, width - 88);
  const nameStartY = pillY + 78;
  nameLines.forEach((line, idx) => {
    ctx.fillText(line, width / 2, nameStartY + idx * 42);
  });
  let cursorY = nameStartY + (nameLines.length - 1) * 42;

  // Badge code + phone line
  cursorY += 40;
  ctx.fillStyle = '#1E293B';
  ctx.font = '700 19px "JetBrains Mono", monospace';
  const codeLine = [member.badgeCode, member.phone].filter(Boolean).join('  ·  ');
  ctx.fillText(codeLine, width / 2, cursorY);

  // Zone / Address / Household
  const locationParts = [member.zone || member.address];
  if (member.householdName) locationParts.push(`ቤተሰብ፡ ${member.householdName}`);
  const locText = locationParts.filter(Boolean).join('  ·  ');
  if (locText) {
    cursorY += 34;
    ctx.fillStyle = '#475569';
    ctx.font = '500 16px "Noto Sans Ethiopic", "Manrope", sans-serif';
    ctx.fillText(locText, width / 2, cursorY);
  }

  // Departments / Spiritual stage
  const approvedDepts = departments.filter((d) => member.deptStatus?.[d.id] === 'approved');
  const deptText =
    approvedDepts.length > 0
      ? approvedDepts.map((d) => d.name).join(' · ')
      : member.spiritualStage || 'የቦሌ አጥቢያ ምዕመን';
  ctx.fillStyle = '#0E76BC';
  ctx.font = '700 16px "Noto Sans Ethiopic", "Manrope", sans-serif';
  const deptLines = wrapText(ctx, deptText, width - 104);
  cursorY += 34;
  deptLines.forEach((line, idx) => {
    ctx.fillText(line, width / 2, cursorY + idx * 24);
  });
  cursorY += (deptLines.length - 1) * 24;

  // Dynamic divider (guarantees zero overlap with text even for 2-line names + 2-line departments)
  const dividerY = Math.max(708, Math.min(765, cursorY + 28));
  const divGrad = ctx.createLinearGradient(88, dividerY, width - 88, dividerY);
  divGrad.addColorStop(0, 'rgba(14,118,188,0)');
  divGrad.addColorStop(0.5, 'rgba(14,118,188,0.4)');
  divGrad.addColorStop(1, 'rgba(14,118,188,0)');
  ctx.strokeStyle = divGrad;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(88, dividerY);
  ctx.lineTo(width - 88, dividerY);
  ctx.stroke();

  // QR Frame + centered emblem scan label
  const qrFrameSize = 236;
  const qrFrameX = (width - qrFrameSize) / 2;
  const qrFrameY = Math.min(height - 322, dividerY + 26);

  ctx.save();
  ctx.shadowColor = 'rgba(7, 34, 59, 0.08)';
  ctx.shadowBlur = 16;
  ctx.fillStyle = '#FFFFFF';
  ctx.strokeStyle = '#93C5FD';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.roundRect(qrFrameX, qrFrameY, qrFrameSize, qrFrameSize, 24);
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  if (qrImg) {
    ctx.drawImage(qrImg, qrFrameX + 14, qrFrameY + 14, qrFrameSize - 28, qrFrameSize - 28);
  }

  // Footer instructions above bottom bar
  ctx.fillStyle = '#475569';
  ctx.font = '600 14px "Noto Sans Ethiopic", "Manrope", sans-serif';
  ctx.fillText('QR ስካን ሲደረግ ባጁ በፒኤንጂ (PNG) መልክ ብቻ ይከፈታል', width / 2, qrFrameY + qrFrameSize + 30);

  // Bottom bar
  const bottomGrad = ctx.createLinearGradient(0, height - 56, width, height);
  bottomGrad.addColorStop(0, '#07223B');
  bottomGrad.addColorStop(1, '#0F766E');
  ctx.fillStyle = bottomGrad;
  ctx.beginPath();
  ctx.roundRect(0, height - 56, width, 56, [0, 0, 36, 36]);
  ctx.fill();
  ctx.fillStyle = '#FDE68A';
  ctx.font = '700 14px "Noto Sans Ethiopic", "Manrope", sans-serif';
  ctx.fillText(
    member.active === false ? 'ሁኔታ፡ ቦዝኗል' : 'ሁኔታ፡ ንቁ የተረጋገጠ አባል  ·  Bole FGBC Official ID',
    width / 2,
    height - 22
  );

  // Clean outer rounded stroke
  ctx.strokeStyle = '#0E76BC';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.roundRect(1.5, 1.5, width - 3, height - 3, 36);
  ctx.stroke();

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
