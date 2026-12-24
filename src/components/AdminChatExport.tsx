import React, { useMemo, useState } from 'react';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  where,
} from 'firebase/firestore';
import {
  AlertTriangle,
  Archive,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  FileText,
  Loader2,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import { db } from '../firebase';
import { CHURCH_OFFICIAL_NAME } from '../types';

interface ExportMessage {
  id: string;
  senderName: string;
  senderId: string;
  roleLabel?: string;
  text: string;
  createdAtMs: number;
}

interface ThreadOption {
  id: string;
  nameA: string;
  nameB: string;
}

interface AdminChatExportProps {
  userUid: string;
  onNotify: (msg: string, isError?: boolean) => void;
}

function escapeHtml(raw: string): string {
  return String(raw || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function csvSafeCell(raw: string): string {
  let s = String(raw || '').replace(/\r?\n/g, ' ');
  // Guard against CSV formula injection in Excel/Sheets
  if (/^[=+\-@\t\r]/.test(s)) {
    s = `'${s}`;
  }
  return `"${s.replace(/"/g, '""')}"`;
}

function toMillis(ts: unknown): number {
  if (!ts) return 0;
  if (
    typeof ts === 'object' &&
    ts !== null &&
    'toMillis' in ts &&
    typeof (ts as { toMillis: () => number }).toMillis === 'function'
  ) {
    return (ts as { toMillis: () => number }).toMillis();
  }
  return typeof ts === 'number' ? ts : 0;
}

function formatDateInput(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function formatDateTime(ms: number): string {
  if (!ms) return '-';
  try {
    return new Date(ms).toLocaleString('en-GB', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '-';
  }
}

function triggerDownload(filename: string, content: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const AdminChatExport: React.FC<AdminChatExportProps> = ({ userUid, onNotify }) => {
  const today = useMemo(() => new Date(), []);
  const monthAgo = useMemo(() => new Date(Date.now() - 30 * 24 * 60 * 60 * 1000), []);

  const [source, setSource] = useState<'group' | string>('group');
  const [threads, setThreads] = useState<ThreadOption[]>([]);
  const [loadingThreads, setLoadingThreads] = useState(false);

  const [fromDate, setFromDate] = useState(formatDateInput(monthAgo));
  const [toDate, setToDate] = useState(formatDateInput(today));

  const [loadingMessages, setLoadingMessages] = useState(false);
  const [messages, setMessages] = useState<ExportMessage[]>([]);
  const [hasSearched, setHasSearched] = useState(false);

  // Archival safety verification before delete
  const [lastExportInfo, setLastExportInfo] = useState<{
    key: string;
    fileName: string;
    at: string;
  } | null>(null);
  const [confirmedFileExists, setConfirmedFileExists] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const selectionKey = `${source}|${fromDate}|${toDate}|${messages.length}`;
  const isCurrentRangeExported = Boolean(lastExportInfo && lastExportInfo.key === selectionKey);

  const loadThreadsList = async () => {
    setLoadingThreads(true);
    try {
      const snap = await getDocs(query(collection(db, 'chat_threads'), limit(50)));
      const list: ThreadOption[] = snap.docs.map((d) => {
        const data = d.data() as { nameA?: string; nameB?: string };
        return {
          id: d.id,
          nameA: data.nameA || 'አባል 1',
          nameB: data.nameB || 'አባል 2',
        };
      });
      setThreads(list);
      onNotify(`${list.length} የግል ቻት ክፍሎች ተጭነዋል።`);
    } catch (err) {
      console.warn('loadThreadsList failed:', err);
      onNotify('የግል ቻት ዝርዝርን ማምጣት አልተቻለም።', true);
    } finally {
      setLoadingThreads(false);
    }
  };

  const handleLoadMessages = async () => {
    if (!fromDate || !toDate) {
      onNotify('እባክዎ መጀመሪያ እና መጨረሻ ቀን ይምረጡ።', true);
      return;
    }
    const startMs = new Date(`${fromDate}T00:00:00`).getTime();
    const endMs = new Date(`${toDate}T23:59:59.999`).getTime();
    if (Number.isNaN(startMs) || Number.isNaN(endMs) || startMs > endMs) {
      onNotify('የቀን ክልሉ ትክክል አይደለም።', true);
      return;
    }

    setLoadingMessages(true);
    setHasSearched(true);
    setConfirmedFileExists(false);
    try {
      const colRef =
        source === 'group'
          ? query(collection(db, 'chat_group_messages'), where('roomId', '==', 'main'), limit(200))
          : query(collection(db, 'chat_threads', source, 'messages'), limit(200));
      const snap = await getDocs(colRef);
      const filtered: ExportMessage[] = [];
      snap.forEach((d) => {
        const data = d.data() as {
          senderName?: string;
          senderId?: string;
          roleLabel?: string;
          text?: string;
          createdAt?: unknown;
        };
        const ms = toMillis(data.createdAt);
        if (ms >= startMs && ms <= endMs) {
          filtered.push({
            id: d.id,
            senderName: data.senderName || 'አባል',
            senderId: data.senderId || '',
            roleLabel: data.roleLabel || '',
            text: data.text || '',
            createdAtMs: ms,
          });
        }
      });
      filtered.sort((a, b) => a.createdAtMs - b.createdAtMs);
      setMessages(filtered);
      onNotify(`በተመረጠው ቀን ክልል ${filtered.length} መልዕክቶች ተገኝተዋል።`);
    } catch (err) {
      console.warn('handleLoadMessages failed:', err);
      onNotify('መልዕክቶችን ማምጣት አልተቻለም። የቻት አድሚን ፈቃድዎን ያረጋግጡ።', true);
    } finally {
      setLoadingMessages(false);
    }
  };

  const logArchiveAudit = async (format: 'csv' | 'xls' | 'doc') => {
    if (!userUid) return;
    try {
      await addDoc(collection(db, 'chat_archives'), {
        exportedByUid: userUid,
        source,
        format,
        fromDate,
        toDate,
        messageCount: messages.length,
        exportedAt: serverTimestamp(),
      });
    } catch {
      // Do not block archive download if chat_archives rule isn't published yet
    }
  };

  const sourceTitle = useMemo(() => {
    if (source === 'group') return 'የጋራ ህብረት ቻት (Main Group)';
    const t = threads.find((item) => item.id === source);
    return t ? `${t.nameA} ↔ ${t.nameB}` : source;
  }, [source, threads]);

  const handleExport = async (format: 'csv' | 'xls' | 'doc') => {
    if (messages.length === 0) {
      onNotify('የሚወርድ መልዕክት የለም። በመጀመሪያ መልዕክቶችን ይፈልጉ።', true);
      return;
    }

    const safeTag = source === 'group' ? 'group' : 'dm';
    const baseName = `bole-fgbc-chat-${safeTag}-${fromDate}_to_${toDate}`;

    if (format === 'csv') {
      const header = ['ቀን እና ሰዓት', 'ላኪ', 'ሚና', 'መታወቂያ', 'መልዕክት']
        .map(csvSafeCell)
        .join(',');
      const rows = messages.map((m) =>
        [
          formatDateTime(m.createdAtMs),
          m.senderName,
          m.roleLabel || '-',
          m.senderId,
          m.text,
        ]
          .map(csvSafeCell)
          .join(',')
      );
      const csv = `\uFEFF${header}\n${rows.join('\n')}`;
      const fileName = `${baseName}.csv`;
      triggerDownload(fileName, csv, 'text/csv;charset=utf-8;');
      setLastExportInfo({ key: selectionKey, fileName, at: new Date().toLocaleTimeString() });
      onNotify(`CSV ማህደር (${fileName}) ወርዷል። ፋይሉን በደህና ቦታ ያስቀምጡ።`);
      await logArchiveAudit('csv');
      return;
    }

    const tableRows = messages
      .map(
        (m) => `
        <tr>
          <td style="border:1px solid #cbd5e1;padding:6px 8px;white-space:nowrap;">${escapeHtml(formatDateTime(m.createdAtMs))}</td>
          <td style="border:1px solid #cbd5e1;padding:6px 8px;">${escapeHtml(m.senderName)}</td>
          <td style="border:1px solid #cbd5e1;padding:6px 8px;">${escapeHtml(m.roleLabel || '-')}</td>
          <td style="border:1px solid #cbd5e1;padding:6px 8px;">${escapeHtml(m.text)}</td>
        </tr>`
      )
      .join('');

    const htmlDoc = `<!DOCTYPE html>
<html lang="am">
<head>
<meta charset="utf-8" />
<title>${escapeHtml(baseName)}</title>
</head>
<body style="font-family:Arial, sans-serif;color:#0f172a;">
  <h2 style="margin-bottom:4px;">${escapeHtml(CHURCH_OFFICIAL_NAME)} — የቻት ማህደር</h2>
  <p style="margin-top:0;font-size:12px;color:#475569;">
    ክፍል: <strong>${escapeHtml(sourceTitle)}</strong> |
    ቀን: <strong>${escapeHtml(fromDate)} እስከ ${escapeHtml(toDate)}</strong> |
    ብዛት: <strong>${messages.length}</strong> መልዕክቶች
  </p>
  <table style="border-collapse:collapse;width:100%;font-size:12px;">
    <thead>
      <tr style="background:#e2e8f0;">
        <th style="border:1px solid #cbd5e1;padding:6px 8px;text-align:left;">ቀን እና ሰዓት</th>
        <th style="border:1px solid #cbd5e1;padding:6px 8px;text-align:left;">ላኪ</th>
        <th style="border:1px solid #cbd5e1;padding:6px 8px;text-align:left;">ሚና</th>
        <th style="border:1px solid #cbd5e1;padding:6px 8px;text-align:left;">መልዕክት</th>
      </tr>
    </thead>
    <tbody>${tableRows}</tbody>
  </table>
</body>
</html>`;

    const ext = format === 'xls' ? 'xls' : 'doc';
    const mime =
      format === 'xls'
        ? 'application/vnd.ms-excel;charset=utf-8;'
        : 'application/msword;charset=utf-8;';
    const fileName = `${baseName}.${ext}`;
    triggerDownload(fileName, `\uFEFF${htmlDoc}`, mime);
    setLastExportInfo({ key: selectionKey, fileName, at: new Date().toLocaleTimeString() });
    onNotify(`${ext.toUpperCase()} ማህደር (${fileName}) ወርዷል። ፋይሉን በደህና ቦታ ያስቀምጡ።`);
    await logArchiveAudit(format);
  };

  const handleDeleteArchivedMessages = async () => {
    if (!isCurrentRangeExported || !confirmedFileExists || messages.length === 0) {
      onNotify('ከመሰረዝዎ በፊት በመጀመሪያ ፋይሉን አውርደው መኖሩን ያረጋግጡ።', true);
      return;
    }
    setDeleting(true);
    try {
      let deletedCount = 0;
      for (const msg of messages) {
        const ref =
          source === 'group'
            ? doc(db, 'chat_group_messages', msg.id)
            : doc(db, 'chat_threads', source, 'messages', msg.id);
        await deleteDoc(ref);
        deletedCount++;
      }
      setMessages([]);
      setConfirmedFileExists(false);
      onNotify(`${deletedCount} መልዕክቶች ከማህደር በኋላ በደህና ተሰርዘዋል።`);
    } catch (err) {
      console.warn('handleDeleteArchivedMessages failed:', err);
      onNotify('መልዕክቶችን መሰረዝ አልተቻለም። የቻት አድሚን ፈቃድዎን ያረጋግጡ።', true);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <section className="glass-panel rounded-[24px] p-6 space-y-5 border border-white/15">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-sm font-bold text-white flex items-center gap-2">
            <Archive className="w-4 h-4 text-[#8ef0d6]" />
            የቻት ማህደር ማውረጃ እና ማጽጃ (Chat Admin Only)
          </h3>
          <p className="text-xs text-white/68 mt-0.5 leading-relaxed max-w-2xl">
            ቻቶች ከመጥፋታቸው በፊት በቀን ክልል መርጠው ወደ <strong>CSV / Excel / Word</strong> ያውርዱ። መረጃ የሚመጣው «ፈልግ» ሲጫኑ ብቻ ስለሆነ የፋየርቤዝ ንባብ ወጪን ይቆጥባል።
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadThreadsList()}
          disabled={loadingThreads}
          className="min-h-[38px] px-3.5 py-1.5 rounded-xl border border-white/20 hover:bg-white/12 text-xs font-semibold text-white/90 inline-flex items-center gap-1.5 disabled:opacity-60 cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loadingThreads ? 'animate-spin' : ''}`} />
          የግል ቻት ዝርዝር ጫን
        </button>
      </div>

      {/* Filters */}
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
        <div className="sm:col-span-2">
          <label className="block text-[11px] font-semibold text-white/75 mb-1">
            የቻት ክፍል ምረጥ
          </label>
          <select
            value={source}
            onChange={(e) => {
              setSource(e.target.value);
              setConfirmedFileExists(false);
            }}
            className="w-full px-3 py-2.5 rounded-xl ecms-input text-xs"
          >
            <option value="group">የጋራ ህብረት ቻት (Main Group)</option>
            {threads.map((t) => (
              <option key={t.id} value={t.id}>
                የግል ቻት፦ {t.nameA} ↔ {t.nameB}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-[11px] font-semibold text-white/75 mb-1">ከቀን (From)</label>
          <input
            type="date"
            value={fromDate}
            onChange={(e) => {
              setFromDate(e.target.value);
              setConfirmedFileExists(false);
            }}
            className="w-full px-3 py-2.5 rounded-xl ecms-input text-xs"
          />
        </div>

        <div>
          <label className="block text-[11px] font-semibold text-white/75 mb-1">እስከ ቀን (To)</label>
          <input
            type="date"
            value={toDate}
            onChange={(e) => {
              setToDate(e.target.value);
              setConfirmedFileExists(false);
            }}
            className="w-full px-3 py-2.5 rounded-xl ecms-input text-xs"
          />
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2.5">
        <button
          type="button"
          onClick={() => void handleLoadMessages()}
          disabled={loadingMessages}
          className="min-h-[42px] px-5 py-2 rounded-xl spatial-mint-btn text-xs font-bold inline-flex items-center gap-2 disabled:opacity-60 cursor-pointer"
        >
          {loadingMessages ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <Download className="w-4 h-4" />
          )}
          {loadingMessages ? 'በመፈለግ ላይ...' : 'በቀን ክልል መልዕክቶችን ፈልግ'}
        </button>

        {messages.length > 0 && (
          <>
            <button
              type="button"
              onClick={() => void handleExport('csv')}
              className="min-h-[42px] px-4 py-2 rounded-xl border border-emerald-300/35 bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-100 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <FileSpreadsheet className="w-4 h-4" />
              CSV አውርድ
            </button>
            <button
              type="button"
              onClick={() => void handleExport('xls')}
              className="min-h-[42px] px-4 py-2 rounded-xl border border-sky-300/35 bg-sky-500/15 hover:bg-sky-500/25 text-sky-100 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <FileSpreadsheet className="w-4 h-4" />
              Excel (.xls)
            </button>
            <button
              type="button"
              onClick={() => void handleExport('doc')}
              className="min-h-[42px] px-4 py-2 rounded-xl border border-indigo-300/35 bg-indigo-500/15 hover:bg-indigo-500/25 text-indigo-100 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <FileText className="w-4 h-4" />
              Word (.doc)
            </button>
          </>
        )}
      </div>

      {/* Preview Table */}
      {hasSearched && !loadingMessages && (
        <div className="rounded-2xl border border-white/12 bg-black/25 overflow-hidden">
          <div className="px-4 py-2.5 border-b border-white/10 flex items-center justify-between text-xs text-white/75">
            <span>
              የተገኙ መልዕክቶች፦ <strong className="text-[#8ef0d6]">{messages.length}</strong> (ከፍተኛው 200 በአንድ ጊዜ)
            </span>
            <span>{sourceTitle}</span>
          </div>
          {messages.length === 0 ? (
            <p className="p-5 text-xs text-white/55 text-center">
              በተመረጠው የቀን ክልል ውስጥ ምንም መልዕክት አልተገኘም።
            </p>
          ) : (
            <div className="max-h-60 overflow-y-auto overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="sticky top-0 bg-[#0d1c1d] text-white/68 border-b border-white/10">
                  <tr>
                    <th className="py-2 px-3 font-semibold whitespace-nowrap">ቀን/ሰዓት</th>
                    <th className="py-2 px-3 font-semibold whitespace-nowrap">ላኪ</th>
                    <th className="py-2 px-3 font-semibold">መልዕክት</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/8">
                  {messages.slice(0, 50).map((m) => (
                    <tr key={m.id} className="hover:bg-white/[0.04]">
                      <td className="py-2 px-3 font-mono-num text-[11px] text-white/65 whitespace-nowrap">
                        {formatDateTime(m.createdAtMs)}
                      </td>
                      <td className="py-2 px-3 font-semibold text-[#8ef0d6] whitespace-nowrap">
                        {m.senderName}
                      </td>
                      <td className="py-2 px-3 text-white/85 break-words">{m.text}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {messages.length > 50 && (
                <p className="p-2 text-[11px] text-center text-white/55 border-t border-white/10">
                  ከላይ የመጀመሪያዎቹ 50 ብቻ ታይተዋል፤ ፋይሉ ሲወርድ ግን ሁሉም {messages.length} መልዕክቶች ይካተታሉ።
                </p>
              )}
            </div>
          )}
        </div>
      )}

      {/* Mandatory Archive-Before-Delete Guard */}
      {messages.length > 0 && (
        <div
          className={`rounded-2xl p-4 border space-y-3 ${
            isCurrentRangeExported
              ? 'border-amber-300/40 bg-amber-500/12'
              : 'border-rose-300/35 bg-rose-500/10'
          }`}
        >
          <div className="flex items-start gap-2.5 text-xs">
            {isCurrentRangeExported ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-300 shrink-0 mt-0.5" />
            ) : (
              <AlertTriangle className="w-4 h-4 text-rose-300 shrink-0 mt-0.5" />
            )}
            <div className="space-y-1 leading-relaxed">
              {isCurrentRangeExported ? (
                <p className="text-amber-100">
                  ማህደር ወርዷል፦ <strong className="font-mono-num">{lastExportInfo?.fileName}</strong> ({lastExportInfo?.at})። ከመሰረዝዎ በፊት እባክዎ <strong>የወረደው ፋይል በኮምፒውተርዎ ወይም በስልክዎ ላይ በትክክል መኖሩን እና መከፈቱን ያረጋግጡ!</strong>
                </p>
              ) : (
                <p className="text-rose-100">
                  <strong>ማስታወሻ፦</strong> ዳታ እንዳይጠፋ መልዕክቶቹን ከመሰረዝዎ በፊት በመጀመሪያ ከላይ CSV፣ Excel ወይም Word ማህደር ማውረድ ግዴታ ነው።
                </p>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <label
              className={`inline-flex items-center gap-2 text-xs ${
                isCurrentRangeExported ? 'text-white/90 cursor-pointer' : 'text-white/40 cursor-not-allowed'
              }`}
            >
              <input
                type="checkbox"
                disabled={!isCurrentRangeExported || deleting}
                checked={confirmedFileExists}
                onChange={(e) => setConfirmedFileExists(e.target.checked)}
              />
              <span>የወረደው ማህደር ፋይል መኖሩንና መከፈቱን አረጋግጫለሁ።</span>
            </label>

            <button
              type="button"
              disabled={!isCurrentRangeExported || !confirmedFileExists || deleting}
              onClick={() => void handleDeleteArchivedMessages()}
              className="min-h-[40px] px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 disabled:opacity-40 disabled:cursor-not-allowed text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              {deleting ? 'በመሰረዝ ላይ...' : `የተመረጡትን ${messages.length} መልዕክቶች ሰርዝ`}
            </button>
          </div>
        </div>
      )}
    </section>
  );
};
