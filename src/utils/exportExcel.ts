import { CHURCH_OFFICIAL_NAME } from '../types';

export interface ExcelExportOptions {
  filename: string;
  title: string;
  subtitle?: string;
  headers: string[];
  rows: (string | number)[][];
  summaryText?: string;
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
 * Generates an Excel-compatible (.xls) HTML table workbook with UTF-8 Amharic font support,
 * official Bole FGBC letterhead, borders, and alternating rows. Zero external dependencies.
 */
export function exportToExcel(opts: ExcelExportOptions): void {
  const { filename, title, subtitle, headers, rows, summaryText } = opts;
  const today = new Date().toLocaleDateString('en-GB', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });

  const thead = headers
    .map(
      (h) =>
        `<th style="background:#0f766e;color:#ffffff;font-weight:bold;padding:8px 10px;border:1px solid #0d5e57;text-align:left;font-size:11pt;">${escapeHtml(h)}</th>`
    )
    .join('');

  const tbody =
    rows.length === 0
      ? `<tr><td colspan="${headers.length}" style="padding:14px;border:1px solid #cbd5e1;text-align:center;color:#64748b;">ምንም መረጃ አልተገኘም።</td></tr>`
      : rows
          .map((row, idx) => {
            const bg = idx % 2 === 1 ? '#f1f5f9' : '#ffffff';
            const cells = row
              .map(
                (c) =>
                  `<td style="background:${bg};padding:6px 9px;border:1px solid #cbd5e1;color:#0f172a;font-size:10pt;mso-number-format:'\\@';">${escapeHtml(c)}</td>`
              )
              .join('');
            return `<tr>${cells}</tr>`;
          })
          .join('');

  const html = `<html xmlns:o="urn:schemas-microsoft-com:office:office"
xmlns:x="urn:schemas-microsoft-com:office:excel"
xmlns="http://www.w3.org/TR/REC-html40">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(title)}</title>
  <!--[if gte mso 9]><xml><x:ExcelWorkbook><x:ExcelWorksheets><x:ExcelWorksheet>
  <x:Name>Members</x:Name><x:WorksheetOptions><x:DisplayGridlines/></x:WorksheetOptions>
  </x:ExcelWorksheet></x:ExcelWorksheets></x:ExcelWorkbook></xml><![endif]-->
  <style>
    body { font-family: "Ebrima","Nyala","Noto Sans Ethiopic","Segoe UI",Arial,sans-serif; }
    table { border-collapse: collapse; width: 100%; }
  </style>
</head>
<body>
  <table>
    <tr><td colspan="${headers.length}" style="font-size:14pt;font-weight:bold;color:#0c4a43;padding:8px 4px;">${escapeHtml(CHURCH_OFFICIAL_NAME)}</td></tr>
    <tr><td colspan="${headers.length}" style="font-size:12pt;font-weight:bold;color:#1e293b;padding:4px;">${escapeHtml(title)}${subtitle ? ' — ' + escapeHtml(subtitle) : ''}</td></tr>
    <tr><td colspan="${headers.length}" style="font-size:9pt;color:#64748b;padding:2px 4px 10px 4px;">ቀን፡ ${escapeHtml(today)}${summaryText ? ' · ' + escapeHtml(summaryText) : ''}</td></tr>
    <thead><tr>${thead}</tr></thead>
    <tbody>${tbody}</tbody>
  </table>
</body>
</html>`;

  const blob = new Blob(['\uFEFF' + html], { type: 'application/vnd.ms-excel;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename.endsWith('.xls') ? filename : `${filename}.xls`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/**
 * Opens a clean, printable A4 report sheet (User clicks Save as PDF or Print).
 * Avoids window.open() so it works smoothly inside sandboxed iFrames too.
 */
export function printTableAsPdf(opts: ExcelExportOptions & { orientation?: 'portrait' | 'landscape' }): void {
  const { title, subtitle, headers, rows, summaryText, orientation = 'landscape' } = opts;
  const existing = document.getElementById('printable-blank-form');
  if (existing) existing.remove();

  const wrap = document.createElement('div');
  wrap.id = 'printable-blank-form';
  wrap.className = 'hidden print:block';
  const today = new Date().toLocaleDateString('en-GB', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });

  const thead = headers
    .map(
      (h) =>
        `<th style="background:#0f766e;color:#fff;padding:6px 8px;border:1px solid #0d5e57;text-align:left;font-size:9.5pt;">${escapeHtml(h)}</th>`
    )
    .join('');

  const tbody = rows
    .map((r, i) => {
      const bg = i % 2 === 1 ? '#f8fafc' : '#ffffff';
      return `<tr>${r
        .map(
          (c) =>
            `<td style="background:${bg};padding:5px 7px;border:1px solid #cbd5e1;color:#0f172a;font-size:9pt;">${escapeHtml(c)}</td>`
        )
        .join('')}</tr>`;
    })
    .join('');

  wrap.innerHTML = `<style>@page { size: A4 ${orientation}; margin: 1.2cm; }</style>
    <div style="font-family:'Noto Sans Ethiopic','Ebrima',Arial,sans-serif;color:#0f172a;">
      <div style="border-bottom:2px solid #0f766e;padding-bottom:8px;margin-bottom:12px;display:flex;justify-content:space-between;align-items:flex-end;">
        <div>
          <div style="font-size:14pt;font-weight:bold;color:#0f766e;">${escapeHtml(CHURCH_OFFICIAL_NAME)}</div>
          <div style="font-size:11pt;font-weight:bold;margin-top:2px;">${escapeHtml(title)}${subtitle ? ' — ' + escapeHtml(subtitle) : ''}</div>
        </div>
        <div style="font-size:9pt;color:#475569;text-align:right;">
          <div>ቀን፡ ${escapeHtml(today)}</div>
          ${summaryText ? `<div>${escapeHtml(summaryText)}</div>` : ''}
        </div>
      </div>
      <table style="border-collapse:collapse;width:100%;">
        <thead><tr>${thead}</tr></thead>
        <tbody>${tbody}</tbody>
      </table>
    </div>`;

  document.body.appendChild(wrap);
  document.body.classList.add('print-blank-form-mode');
  window.print();
  setTimeout(() => {
    document.body.classList.remove('print-blank-form-mode');
    wrap.remove();
  }, 600);
}
