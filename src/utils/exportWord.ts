import { CHURCH_OFFICIAL_NAME } from '../types';

export interface WordExportOptions {
  filename: string;
  title: string;
  subtitle?: string;
  headers: string[];
  rows: (string | number)[][];
  summaryText?: string;
  orientation?: 'portrait' | 'landscape';
}

function escapeHtml(val: string | number): string {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Generates a print-ready, centered Microsoft Word (.doc) document with
 * clean church letterhead, styled bordered table, UTF-8 Amharic font stack,
 * and signature block. Zero external dependencies (works in single-file HTML too).
 */
export function exportToWord(opts: WordExportOptions): void {
  const {
    filename,
    title,
    subtitle,
    headers,
    rows,
    summaryText,
    orientation = headers.length >= 7 ? 'landscape' : 'portrait',
  } = opts;

  const today = new Date().toLocaleDateString('en-GB', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });

  const pageSize = orientation === 'landscape' ? '29.7cm 21cm' : '21cm 29.7cm';
  const theadHtml = headers
    .map(
      (h) =>
        `<th style="background-color:#0c4a43;color:#ffffff;font-weight:bold;padding:8px 10px;border:1px solid #0a3b35;text-align:center;font-size:10.5pt;">${escapeHtml(h)}</th>`
    )
    .join('');

  const tbodyHtml =
    rows.length === 0
      ? `<tr><td colspan="${headers.length}" style="text-align:center;padding:18px;border:1px solid #cbd5e1;color:#64748b;font-size:10pt;">ምንም መረጃ አልተገኘም።</td></tr>`
      : rows
          .map((row, idx) => {
            const bg = idx % 2 === 1 ? '#f4f9f8' : '#ffffff';
            const cells = row
              .map(
                (cell) =>
                  `<td style="background-color:${bg};padding:7px 9px;border:1px solid #cbd5e1;text-align:center;vertical-align:middle;font-size:10pt;color:#0f172a;">${escapeHtml(cell)}</td>`
              )
              .join('');
            return `<tr>${cells}</tr>`;
          })
          .join('');

  const html = `<!DOCTYPE html>
<html xmlns:o="urn:schemas-microsoft-com:office:office"
      xmlns:w="urn:schemas-microsoft-com:office:word"
      xmlns="http://www.w3.org/TR/REC-html40">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(title)}</title>
  <!--[if gte mso 9]>
  <xml>
    <w:WordDocument>
      <w:View>Print</w:View>
      <w:Zoom>100</w:Zoom>
      <w:DoNotOptimizeForBrowser/>
    </w:WordDocument>
  </xml>
  <![endif]-->
  <style>
    @page {
      size: ${pageSize};
      margin: 1.8cm 1.6cm 1.8cm 1.6cm;
    }
    body {
      font-family: "Ebrima", "Nyala", "Abyssinica SIL", "Noto Sans Ethiopic", "Segoe UI", Arial, sans-serif;
      color: #0f172a;
      margin: 0;
      padding: 0;
      text-align: center;
      line-height: 1.45;
    }
    .doc-wrapper {
      width: 100%;
      margin: 0 auto;
      text-align: center;
    }
    .header-box {
      border-bottom: 3px double #0c4a43;
      padding-bottom: 12px;
      margin-bottom: 18px;
      text-align: center;
    }
    .church-name {
      font-size: 16pt;
      font-weight: bold;
      color: #0c4a43;
      margin: 0 0 4px 0;
      letter-spacing: 0.2px;
    }
    .doc-title {
      font-size: 13pt;
      font-weight: bold;
      color: #9f1239;
      margin: 4px 0 3px 0;
    }
    .doc-meta {
      font-size: 9.5pt;
      color: #475569;
      margin: 0;
    }
    table.data-table {
      width: 100%;
      border-collapse: collapse;
      margin: 12px auto 16px auto;
    }
    .summary-box {
      margin: 10px auto 20px auto;
      padding: 8px 14px;
      background-color: #ecfdf5;
      border: 1px solid #6ee7b7;
      color: #064e3b;
      font-size: 10pt;
      font-weight: bold;
      text-align: center;
    }
    table.sig-table {
      width: 90%;
      margin: 34px auto 0 auto;
      border-collapse: collapse;
    }
    table.sig-table td {
      width: 50%;
      text-align: center;
      padding-top: 24px;
      font-size: 10pt;
      color: #334155;
      border: none;
    }
    .sig-line {
      border-top: 1px solid #334155;
      width: 72%;
      margin: 0 auto 5px auto;
    }
    .footer-note {
      margin-top: 24px;
      font-size: 8.5pt;
      color: #64748b;
      text-align: center;
    }
  </style>
</head>
<body>
  <div class="doc-wrapper">
    <div class="header-box">
      <p class="church-name">✦ ${escapeHtml(CHURCH_OFFICIAL_NAME)} ✦</p>
      <p class="doc-title">${escapeHtml(title)}</p>
      <p class="doc-meta">${subtitle ? escapeHtml(subtitle) + ' · ' : ''}የወጣበት ቀን፡ ${escapeHtml(today)} · ጠቅላላ መዝገብ፡ ${rows.length}</p>
    </div>

    <table class="data-table">
      <thead>
        <tr>${theadHtml}</tr>
      </thead>
      <tbody>
        ${tbodyHtml}
      </tbody>
    </table>

    ${summaryText ? `<div class="summary-box">${escapeHtml(summaryText)}</div>` : ''}

    <table class="sig-table">
      <tr>
        <td>
          <div class="sig-line"></div>
          ያዘጋጀው ኃላፊ ስም እና ፊርማ
        </td>
        <td>
          <div class="sig-line"></div>
          ያረጋገጠው ጽህፈት ቤት / መጋቢ ፊርማ እና ማህተም
        </td>
      </tr>
    </table>

    <p class="footer-note">
      ${escapeHtml(CHURCH_OFFICIAL_NAME)} — ለህትመት እና ለይፋዊ መዝገብ የተዘጋጀ ሰነድ
    </p>
  </div>
</body>
</html>`;

  const blob = new Blob(['\uFEFF' + html], {
    type: 'application/msword;charset=utf-8;',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename.endsWith('.doc') ? filename : `${filename.replace(/\.(csv|xls|xlsx)$/i, '')}.doc`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
