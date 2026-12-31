import React, { useEffect, useMemo, useState } from 'react';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  updateDoc,
} from 'firebase/firestore';
import {
  CalendarClock,
  Check,
  Clock,
  Copy,
  FileEdit,
  FileText,
  Inbox,
  Mail,
  MessageSquare,
  Plus,
  Search,
  Send,
  Settings,
  Share2,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { db } from '../firebase';
import {
  BroadcastLog,
  ChurchGroup,
  ChurchGroupMember,
  Department,
  DeptId,
  Member,
  MessageTemplate,
  formatTimestamp,
} from '../types';

export interface PartnerContact {
  key: string;
  name: string;
  phone: string;
  relationLabel: string;
  memberId: string;
  memberName: string;
}

interface MessagingHubProps {
  members: Member[];
  departments: Department[];
  partners: PartnerContact[];
  onEnsurePartnersLoaded?: () => void;
  loadingPartners?: boolean;
  userUid: string;
  userEmail: string;
  senderDisplayName?: string;
  onNotify: (msg: string, isError?: boolean) => void;
}

type MsgView = 'compose' | 'all' | 'sent' | 'drafts' | 'templates' | 'settings';
type RecipientTab = 'members' | 'departments' | 'partners';

const CHANNEL_LABELS: Record<BroadcastLog['channel'], string> = {
  in_app: 'የውስጥ መልዕክት (App)',
  department: 'የህብረት ማስታወቂያ',
  share_link: 'SMS / Telegram / WhatsApp',
  negarit_sms: 'Negarit SMS (የወደፊት)',
};

const STATUS_META: Record<BroadcastLog['status'], { label: string; cls: string }> = {
  sent: { label: 'ተላከ', cls: 'bg-emerald-500/20 text-[#8ef0d6] border-[#7ee8d0]/35' },
  draft: { label: 'ጥንስስ', cls: 'bg-amber-500/20 text-[#fde68a] border-amber-300/35' },
  scheduled: { label: 'ቀጠሮ', cls: 'bg-sky-500/20 text-sky-200 border-sky-300/35' },
};

export const MessagingHub: React.FC<MessagingHubProps> = ({
  members,
  departments,
  partners,
  onEnsurePartnersLoaded,
  loadingPartners = false,
  userUid,
  userEmail,
  senderDisplayName = 'ጽህፈት ቤት / አስተዳደር',
  onNotify,
}) => {
  const [view, setView] = useState<MsgView>('compose');
  const [recipientTab, setRecipientTab] = useState<RecipientTab>('members');
  const [recipientSearch, setRecipientSearch] = useState('');

  // Selected recipients
  const [selectedMemberIds, setSelectedMemberIds] = useState<string[]>([]);
  const [selectedDeptIds, setSelectedDeptIds] = useState<DeptId[]>([]);
  const [selectedGroupIds, setSelectedGroupIds] = useState<string[]>([]);
  const [selectedPartnerKeys, setSelectedPartnerKeys] = useState<string[]>([]);
  const [churchGroups, setChurchGroups] = useState<ChurchGroup[]>([]);

  // Compose state
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [eventTime, setEventTime] = useState('');
  const [editingDraftId, setEditingDraftId] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  // Schedule modal
  const [scheduleOpen, setScheduleOpen] = useState(false);
  const [scheduledFor, setScheduledFor] = useState('');

  // Firestore synced records
  const [logs, setLogs] = useState<BroadcastLog[]>([]);
  const [templates, setTemplates] = useState<MessageTemplate[]>([]);
  const [historySearch, setHistorySearch] = useState('');
  const [selectedLogIds, setSelectedLogIds] = useState<string[]>([]);

  // New template modal
  const [tplModalOpen, setTplModalOpen] = useState(false);
  const [tplTitle, setTplTitle] = useState('');
  const [tplCategory, setTplCategory] = useState('ማስታወቂያ');
  const [tplBody, setTplBody] = useState('');
  const [savingTpl, setSavingTpl] = useState(false);

  // Share preview state after sending to partners / SMS phones
  const [sharePhones, setSharePhones] = useState<string[]>([]);
  const [shareText, setShareText] = useState('');

  useEffect(() => {
    const unsubLogs = onSnapshot(
      query(collection(db, 'broadcast_logs'), limit(200)),
      (snap) => {
        const list: BroadcastLog[] = [];
        snap.forEach((d) => list.push({ ...(d.data() as BroadcastLog), id: d.id }));
        list.sort((a, b) => {
          const toMs = (t: unknown) =>
            t && typeof t === 'object' && 'toMillis' in t && typeof (t as { toMillis: () => number }).toMillis === 'function'
              ? (t as { toMillis: () => number }).toMillis()
              : 0;
          return toMs(b.createdAt) - toMs(a.createdAt);
        });
        setLogs(list);
      },
      (err) => console.warn('broadcast_logs read skipped:', err.message)
    );

    const unsubTemplates = onSnapshot(
      query(collection(db, 'message_templates'), limit(100)),
      (snap) => {
        const list: MessageTemplate[] = [];
        snap.forEach((d) => list.push({ ...(d.data() as MessageTemplate), id: d.id }));
        setTemplates(list);
      },
      (err) => console.warn('message_templates read skipped:', err.message)
    );

    const unsubGroups = onSnapshot(
      query(collection(db, 'church_groups'), limit(200)),
      (snap) => {
        const list: ChurchGroup[] = [];
        snap.forEach((d) => list.push({ ...(d.data() as ChurchGroup), id: d.id }));
        list.sort((a, b) => a.name.localeCompare(b.name, 'am'));
        setChurchGroups(list);
      },
      (err) => console.warn('church_groups read skipped:', err.message)
    );

    return () => {
      unsubLogs();
      unsubTemplates();
      unsubGroups();
    };
  }, []);

  useEffect(() => {
    if (recipientTab === 'partners' && onEnsurePartnersLoaded) {
      onEnsurePartnersLoaded();
    }
  }, [recipientTab, onEnsurePartnersLoaded]);

  const activeMembers = useMemo(() => members.filter((m) => m.active !== false), [members]);

  const filteredMembers = useMemo(() => {
    const q = recipientSearch.trim().toLowerCase();
    return activeMembers.filter(
      (m) =>
        !q ||
        m.fullName.toLowerCase().includes(q) ||
        m.phone.toLowerCase().includes(q) ||
        (m.zone || '').toLowerCase().includes(q)
    );
  }, [activeMembers, recipientSearch]);

  const filteredDepts = useMemo(() => {
    const q = recipientSearch.trim().toLowerCase();
    return departments.filter(
      (d) =>
        !q ||
        d.name.toLowerCase().includes(q) ||
        (d.englishName || '').toLowerCase().includes(q)
    );
  }, [departments, recipientSearch]);

  const filteredPartners = useMemo(() => {
    const q = recipientSearch.trim().toLowerCase();
    return partners.filter(
      (p) =>
        !q ||
        p.name.toLowerCase().includes(q) ||
        p.phone.toLowerCase().includes(q) ||
        p.memberName.toLowerCase().includes(q)
    );
  }, [partners, recipientSearch]);

  const filteredGroups = useMemo(() => {
    const q = recipientSearch.trim().toLowerCase();
    return churchGroups.filter(
      (g) => !q || g.name.toLowerCase().includes(q) || (g.description || '').toLowerCase().includes(q)
    );
  }, [churchGroups, recipientSearch]);

  const totalSelectedCount =
    selectedMemberIds.length + selectedDeptIds.length + selectedGroupIds.length + selectedPartnerKeys.length;

  const recipientType = useMemo<BroadcastLog['recipientType']>(() => {
    const activeKinds =
      (selectedMemberIds.length > 0 ? 1 : 0) +
      (selectedDeptIds.length > 0 || selectedGroupIds.length > 0 ? 1 : 0) +
      (selectedPartnerKeys.length > 0 ? 1 : 0);
    if (activeKinds > 1) return 'mixed';
    if (selectedDeptIds.length > 0 || selectedGroupIds.length > 0) return 'departments';
    if (selectedPartnerKeys.length > 0) return 'partners';
    return 'members';
  }, [selectedDeptIds.length, selectedGroupIds.length, selectedMemberIds.length, selectedPartnerKeys.length]);

  const recipientSummary = useMemo(() => {
    const parts: string[] = [];
    if (selectedMemberIds.length > 0) parts.push(`${selectedMemberIds.length} አባላት`);
    if (selectedDeptIds.length > 0) {
      const names = selectedDeptIds
        .map((id) => departments.find((d) => d.id === id)?.name || id)
        .slice(0, 2)
        .join(', ');
      parts.push(
        selectedDeptIds.length > 2
          ? `${selectedDeptIds.length} ህብረቶች (${names}...)`
          : `ህብረት: ${names}`
      );
    }
    if (selectedGroupIds.length > 0) {
      const gNames = selectedGroupIds
        .map((id) => churchGroups.find((g) => g.id === id)?.name || id)
        .slice(0, 2)
        .join(', ');
      parts.push(
        selectedGroupIds.length > 2
          ? `${selectedGroupIds.length} ቡድኖች (${gNames}...)`
          : `ቡድን: ${gNames}`
      );
    }
    if (selectedPartnerKeys.length > 0) parts.push(`${selectedPartnerKeys.length} አጋሮች`);
    return parts.join(' · ').slice(0, 400) || 'ምንም ተቀባይ አልተመረጠም';
  }, [churchGroups, departments, selectedDeptIds, selectedGroupIds, selectedMemberIds.length, selectedPartnerKeys.length]);

  const toggleMember = (id: string) =>
    setSelectedMemberIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );

  const toggleDept = (id: DeptId) =>
    setSelectedDeptIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );

  const toggleGroup = (id: string) =>
    setSelectedGroupIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );

  const togglePartner = (key: string) =>
    setSelectedPartnerKeys((prev) =>
      prev.includes(key) ? prev.filter((x) => x !== key) : [...prev, key]
    );

  const resetCompose = () => {
    setSubject('');
    setBody('');
    setEventTime('');
    setEditingDraftId(null);
    setSelectedMemberIds([]);
    setSelectedDeptIds([]);
    setSelectedGroupIds([]);
    setSelectedPartnerKeys([]);
  };

  const buildLogPayload = (
    status: BroadcastLog['status'],
    channel: BroadcastLog['channel'],
    overrideScheduled?: string
  ) => ({
    subject: (subject.trim() || 'የቤተክርስቲያን መልዕክት').slice(0, 160),
    body: body.trim().slice(0, 2000),
    channel,
    status,
    recipientType,
    recipientCount: totalSelectedCount,
    recipientSummary,
    recipientIdsJson: JSON.stringify({
      members: selectedMemberIds.slice(0, 80),
      depts: selectedDeptIds,
      partners: selectedPartnerKeys.slice(0, 40),
    }).slice(0, 7900),
    ...(overrideScheduled ? { scheduledFor: overrideScheduled.slice(0, 40) } : {}),
    sentByUid: userUid,
    sentByEmail: userEmail.slice(0, 200),
    updatedAt: serverTimestamp(),
  });

  const handleSendNow = async () => {
    const cleanBody = body.trim();
    if (!cleanBody) {
      onNotify('እባክዎ የሚላከውን መልዕክት ይጻፉ።', true);
      return;
    }
    if (totalSelectedCount === 0) {
      onNotify('እባክዎ ቢያንስ አንድ ተቀባይ (አባል፣ ህብረት ወይም አጋር) ይምረጡ።', true);
      return;
    }
    setSending(true);
    try {
      const cleanSubject = (subject.trim() || 'የቤተክርስቲያን መልዕክት').slice(0, 160);
      let deliveredMembers = 0;
      let deliveredDepts = 0;
      const phonesToShare: string[] = [];

      // 1. Send real in-app direct_messages to selected active members
      const memberTargets = selectedMemberIds
        .map((id) => members.find((m) => m.id === id))
        .filter((m): m is Member => Boolean(m));

      const messageText = (subject.trim() ? `${cleanSubject}\n\n${cleanBody}` : cleanBody).slice(
        0,
        1500
      );

      for (const m of memberTargets) {
        if (m.phone) phonesToShare.push(m.phone);
        if (m.hasSmartphone !== false && !m.id.startsWith('m_')) {
          try {
            await addDoc(collection(db, 'members', m.id, 'direct_messages'), {
              memberId: m.id,
              senderUid: userUid,
              senderName: senderDisplayName.slice(0, 120),
              text: messageText,
              read: false,
              createdAt: serverTimestamp(),
            });
            deliveredMembers += 1;
          } catch (err) {
            console.warn('DM failed for', m.id, err);
          }
        }
      }

      // 2. Send real department announcements to selected fellowships/departments
      for (const dId of selectedDeptIds) {
        try {
          const deptPayload: Record<string, unknown> = {
            deptId: dId,
            title: cleanSubject,
            body: cleanBody.slice(0, 2000),
            authorUid: userUid,
            authorName: senderDisplayName.slice(0, 120),
            createdAt: serverTimestamp(),
          };
          if (eventTime.trim()) deptPayload.eventTime = eventTime.trim().slice(0, 120);
          await addDoc(collection(db, 'departments', dId, 'messages'), deptPayload);
          deliveredDepts += 1;
        } catch (err) {
          console.warn('Dept message failed for', dId, err);
        }
      }

      // 2b. Resolve active members of selected custom church_groups and send DMs + collect phones
      const sentMemberIdsSet = new Set(memberTargets.map((m) => m.id));
      for (const gId of selectedGroupIds) {
        try {
          const gmSnap = await getDocs(
            query(collection(db, 'church_groups', gId, 'members'), limit(500))
          );
          for (const d of gmSnap.docs) {
            const gm = d.data() as ChurchGroupMember;
            if (gm.status !== 'active') continue;
            if (gm.phone) phonesToShare.push(gm.phone);
            if (!sentMemberIdsSet.has(gm.memberId) && !gm.memberId.startsWith('m_')) {
              try {
                await addDoc(collection(db, 'members', gm.memberId, 'direct_messages'), {
                  memberId: gm.memberId,
                  senderUid: userUid,
                  senderName: senderDisplayName.slice(0, 120),
                  text: messageText,
                  read: false,
                  createdAt: serverTimestamp(),
                });
                sentMemberIdsSet.add(gm.memberId);
                deliveredMembers += 1;
              } catch (err) {
                console.warn('Group member DM failed for', gm.memberId, err);
              }
            }
          }
        } catch (err) {
          console.warn('Failed reading group members for', gId, err);
        }
      }

      // 3. Collect partner phones for one-click SMS/WhatsApp/Telegram sharing
      selectedPartnerKeys.forEach((k) => {
        const p = partners.find((x) => x.key === k);
        if (p?.phone) phonesToShare.push(p.phone);
      });

      const channel: BroadcastLog['channel'] =
        deliveredDepts > 0 && deliveredMembers === 0
          ? 'department'
          : deliveredMembers > 0
          ? 'in_app'
          : 'share_link';

      const payload = {
        ...buildLogPayload('sent', channel),
        createdAt: serverTimestamp(),
      };
      if (editingDraftId) {
        await updateDoc(doc(db, 'broadcast_logs', editingDraftId), buildLogPayload('sent', channel));
      } else {
        await addDoc(collection(db, 'broadcast_logs'), payload);
      }

      const uniquePhones = Array.from(new Set(phonesToShare.filter(Boolean)));
      setSharePhones(uniquePhones);
      setShareText(messageText);

      const summaryParts: string[] = [];
      if (deliveredMembers > 0) summaryParts.push(`${deliveredMembers} አባላት (የውስጥ ሳጥን)`);
      if (deliveredDepts > 0) summaryParts.push(`${deliveredDepts} ህብረቶች`);
      if (uniquePhones.length > 0 && deliveredMembers === 0 && deliveredDepts === 0) {
        summaryParts.push(`${uniquePhones.length} ስልኮች (ለSMS/Telegram ዝግጁ)`);
      }

      onNotify(
        summaryParts.length > 0
          ? `መልዕክቱ ተልኳል፦ ${summaryParts.join(' · ')}`
          : 'መልዕክቱ ተመዝግቧል! ስልክ ለሌላቸው አባላት ከታች በSMS/Telegram ያጋሩ።'
      );
      resetCompose();
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'መልዕክቱን መላክ አልተቻለም።',
        true
      );
    } finally {
      setSending(false);
    }
  };

  const handleSaveDraft = async () => {
    if (!body.trim()) {
      onNotify('እባክዎ መጀመሪያ የመልዕክቱን ይዘት ይጻፉ።', true);
      return;
    }
    setSending(true);
    try {
      if (editingDraftId) {
        await updateDoc(
          doc(db, 'broadcast_logs', editingDraftId),
          buildLogPayload('draft', 'in_app')
        );
      } else {
        await addDoc(collection(db, 'broadcast_logs'), {
          ...buildLogPayload('draft', 'in_app'),
          createdAt: serverTimestamp(),
        });
      }
      onNotify('መልዕክቱ በጥንስስ (Draft) ተቀምጧል!');
      resetCompose();
      setView('drafts');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'ጥንስስ ማስቀመጥ አልተቻለም።', true);
    } finally {
      setSending(false);
    }
  };

  const handleSaveSchedule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!body.trim() || !scheduledFor) {
      onNotify('መልዕክት እና የሚላክበትን ቀን/ሰዓት ይምረጡ።', true);
      return;
    }
    setSending(true);
    try {
      await addDoc(collection(db, 'broadcast_logs'), {
        ...buildLogPayload('scheduled', 'in_app', scheduledFor),
        createdAt: serverTimestamp(),
      });
      setScheduleOpen(false);
      setScheduledFor('');
      resetCompose();
      setView('all');
      onNotify('ቀጠሮ ተመዝግቧል! (በSpark ነጻ እቅድ ራሱን ችሎ እንዲላክ ሰርቨር/Blaze ያስፈልጋል፤ ጊዜው ሲደርስ በአንድ ጠቅታ ይላኩ)');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'ቀጠሮ ማስቀመጥ አልተቻለም።', true);
    } finally {
      setSending(false);
    }
  };

  const handleSaveAsTemplateQuick = async () => {
    if (!body.trim()) {
      onNotify('ለአብነት ለማስቀመጥ መጀመሪያ መልዕክቱን ይጻፉ።', true);
      return;
    }
    setTplTitle(subject.trim() || 'አዲስ አብነት');
    setTplBody(body.trim());
    setTplCategory('ማስታወቂያ');
    setTplModalOpen(true);
  };

  const handleCreateTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tplTitle.trim() || !tplBody.trim()) return;
    setSavingTpl(true);
    try {
      await addDoc(collection(db, 'message_templates'), {
        title: tplTitle.trim().slice(0, 140),
        body: tplBody.trim().slice(0, 2000),
        category: tplCategory.trim().slice(0, 80) || 'ማስታወቂያ',
        createdByUid: userUid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setTplModalOpen(false);
      setTplTitle('');
      setTplBody('');
      onNotify('አብነቱ (Template) ተቀምጧል!');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'አብነቱን ማስቀመጥ አልተቻለም።', true);
    } finally {
      setSavingTpl(false);
    }
  };

  const handleLoadLogIntoCompose = (log: BroadcastLog) => {
    setSubject(log.subject || '');
    setBody(log.body || '');
    setEditingDraftId(log.status === 'draft' ? log.id : null);
    try {
      if (log.recipientIdsJson) {
        const parsed = JSON.parse(log.recipientIdsJson);
        if (Array.isArray(parsed.members)) setSelectedMemberIds(parsed.members);
        if (Array.isArray(parsed.depts)) setSelectedDeptIds(parsed.depts);
        if (Array.isArray(parsed.partners)) setSelectedPartnerKeys(parsed.partners);
      }
    } catch {
      // ignore malformed JSON
    }
    setView('compose');
  };

  const handleDeleteSelectedLogs = async () => {
    for (const id of selectedLogIds) {
      try {
        await deleteDoc(doc(db, 'broadcast_logs', id));
      } catch {
        // continue deleting rest
      }
    }
    setSelectedLogIds([]);
    onNotify('የተመረጡት መዝገቦች ተሰርዘዋል።');
  };

  const visibleLogs = useMemo(() => {
    const q = historySearch.trim().toLowerCase();
    return logs.filter((l) => {
      if (view === 'sent' && l.status !== 'sent') return false;
      if (view === 'drafts' && l.status !== 'draft') return false;
      if (!q) return true;
      return (
        l.subject.toLowerCase().includes(q) ||
        l.body.toLowerCase().includes(q) ||
        l.recipientSummary.toLowerCase().includes(q)
      );
    });
  }, [historySearch, logs, view]);

  const counts = useMemo(
    () => ({
      all: logs.length,
      sent: logs.filter((l) => l.status === 'sent').length,
      drafts: logs.filter((l) => l.status === 'draft').length,
      scheduled: logs.filter((l) => l.status === 'scheduled').length,
      templates: templates.length,
    }),
    [logs, templates.length]
  );

  const encodedShare = encodeURIComponent(shareText);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
      {/* Left Navigation Sidebar */}
      <aside className="lg:col-span-3 glass-panel rounded-[24px] p-3 space-y-1">
        <div className="px-3 py-2 border-b border-white/12 mb-1">
          <p className="text-xs font-bold text-[#8ef0d6] flex items-center gap-2">
            <MessageSquare className="w-4 h-4" />
            መልዕክት ማዕከል
          </p>
          <p className="text-[10px] text-white/60 mt-0.5">ከአባላት፣ ቡድኖች እና አጋሮች ጋር የተገናኘ</p>
        </div>
        {(
          [
            ['compose', 'አዲስ መልዕክት ላክ', Send, 0],
            ['all', 'ሁሉም መልዕክቶች', Inbox, counts.all],
            ['sent', 'የተላኩ መልዕክቶች', Check, counts.sent],
            ['drafts', 'በጥንስስ ያሉ', FileEdit, counts.drafts],
            ['templates', 'የተዘጋጁ አብነቶች', FileText, counts.templates],
            ['settings', 'የመላኪያ መንገድ ማስተካከያ', Settings, 0],
          ] as const
        ).map(([id, label, Icon, badge]) => (
          <button
            key={id}
            type="button"
            onClick={() => {
              setView(id);
              setSelectedLogIds([]);
            }}
            className={`w-full min-h-[40px] px-3 py-2 rounded-xl text-xs font-semibold flex items-center justify-between gap-2 transition-colors cursor-pointer ${
              view === id
                ? 'bg-[#3cc4b4]/25 border border-[#7ee8d0]/45 text-[#8ef0d6]'
                : 'text-white/75 hover:bg-white/[0.08] hover:text-white border border-transparent'
            }`}
          >
            <span className="inline-flex items-center gap-2 truncate">
              <Icon className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">{label}</span>
            </span>
            {badge > 0 && (
              <span className="text-[10px] font-mono-num px-1.5 py-0.5 rounded-md bg-white/12 text-white/90">
                {badge}
              </span>
            )}
          </button>
        ))}
      </aside>

      {/* Main Content */}
      <div className="lg:col-span-9 space-y-4">
        {/* COMPOSE VIEW */}
        {view === 'compose' && (
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
            {/* Composer (7 cols) */}
            <section className="xl:col-span-7 glass-panel rounded-[24px] p-5 space-y-3.5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-white flex items-center gap-2">
                  <Send className="w-4 h-4 text-[#8ef0d6]" />
                  {editingDraftId ? 'ጥንስስ መልዕክት አስተካክል እና ላክ' : 'አዲስ መልዕክት ላክ'}
                </h3>
                {editingDraftId && (
                  <button
                    type="button"
                    onClick={resetCompose}
                    className="text-[11px] text-rose-200 hover:underline cursor-pointer"
                  >
                    አዲስ ጀምር
                  </button>
                )}
              </div>

              {/* Selected Recipients Chips (ለ፡) */}
              <div className="p-3 rounded-xl bg-white/[0.06] border border-white/12 space-y-2">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-semibold text-[#8ef0d6]">ለ፡ ({totalSelectedCount} ተቀባዮች)</span>
                  {totalSelectedCount > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedMemberIds([]);
                        setSelectedDeptIds([]);
                        setSelectedGroupIds([]);
                        setSelectedPartnerKeys([]);
                      }}
                      className="text-white/60 hover:text-white cursor-pointer"
                    >
                      ሁሉንም አጽዳ
                    </button>
                  )}
                </div>
                {totalSelectedCount === 0 ? (
                  <p className="text-[11px] text-white/55">
                    ከቀኝ በኩል አባላት፣ ቡድኖች ወይም አጋሮችን ይምረጡ።
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto">
                    {selectedDeptIds.map((dId) => (
                      <span
                        key={dId}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-sky-500/20 border border-sky-300/35 text-[10px] text-sky-100"
                      >
                        <Users className="w-3 h-3" />
                        {departments.find((d) => d.id === dId)?.name || dId}
                        <button type="button" onClick={() => toggleDept(dId)} className="cursor-pointer">
                          <X className="w-3 h-3" />
                        </button>
                      </span>
                    ))}
                    {selectedGroupIds.map((gId) => (
                      <span
                        key={gId}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-violet-500/20 border border-violet-300/35 text-[10px] text-violet-100"
                      >
                        <Users className="w-3 h-3" />
                        {churchGroups.find((g) => g.id === gId)?.name || gId}
                        <button type="button" onClick={() => toggleGroup(gId)} className="cursor-pointer">
                          <X className="w-3 h-3" />
                        </button>
                      </span>
                    ))}
                    {selectedMemberIds.slice(0, 12).map((id) => {
                      const m = members.find((x) => x.id === id);
                      return (
                        <span
                          key={id}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#3cc4b4]/20 border border-[#7ee8d0]/35 text-[10px] text-[#8ef0d6]"
                        >
                          {m?.fullName || id}
                          <button type="button" onClick={() => toggleMember(id)} className="cursor-pointer">
                            <X className="w-3 h-3" />
                          </button>
                        </span>
                      );
                    })}
                    {selectedMemberIds.length > 12 && (
                      <span className="px-2 py-0.5 rounded-md bg-white/10 text-[10px] text-white/80">
                        +{selectedMemberIds.length - 12} አባላት
                      </span>
                    )}
                    {selectedPartnerKeys.slice(0, 8).map((k) => {
                      const p = partners.find((x) => x.key === k);
                      return (
                        <span
                          key={k}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-rose-500/20 border border-rose-300/35 text-[10px] text-rose-100"
                        >
                          {p?.name || 'አጋር'}
                          <button type="button" onClick={() => togglePartner(k)} className="cursor-pointer">
                            <X className="w-3 h-3" />
                          </button>
                        </span>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <input
                  type="text"
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="ርዕስ (ለምሳሌ፡ የእሁድ ልዩ ፕሮግራም)"
                  className="px-3.5 py-2.5 rounded-xl ecms-input text-base sm:text-xs"
                />
                <input
                  type="text"
                  value={eventTime}
                  onChange={(e) => setEventTime(e.target.value)}
                  placeholder="ቀን / ሰዓት (ለህብረት ማስታወቂያ አማራጭ)"
                  className="px-3.5 py-2.5 rounded-xl ecms-input text-base sm:text-xs"
                />
              </div>

              <textarea
                rows={5}
                value={body}
                onChange={(e) => setBody(e.target.value)}
                placeholder="የሚላከውን መልዕክት እዚህ ይጻፉ..."
                className="w-full px-3.5 py-2.5 rounded-xl ecms-input text-base sm:text-xs leading-relaxed"
              />

              <div className="flex items-center justify-between text-[10px] text-white/55 font-mono-num">
                <span>{body.length} / 2000 ፊደላት</span>
                <span>{Math.max(1, Math.ceil(body.length / 70))} SMS ክፍል (ግምት)</span>
              </div>

              {/* Action Buttons Bar matching Batch 2 menu */}
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button
                  type="button"
                  disabled={sending}
                  onClick={handleSendNow}
                  className="min-h-[42px] px-4 py-2 rounded-xl spatial-mint-btn text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-60 cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                  {sending ? 'በመላክ ላይ...' : 'ላክ'}
                </button>
                <button
                  type="button"
                  disabled={sending}
                  onClick={() => setScheduleOpen(true)}
                  className="min-h-[42px] px-3 py-2 rounded-xl border border-sky-300/35 bg-sky-500/15 hover:bg-sky-500/25 text-sky-100 text-[11px] font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <CalendarClock className="w-3.5 h-3.5" />
                  የሚላክበትን ሰአት ምረጥ
                </button>
                <button
                  type="button"
                  disabled={sending}
                  onClick={handleSaveDraft}
                  className="min-h-[42px] px-3 py-2 rounded-xl border border-white/20 hover:bg-white/10 text-white text-[11px] font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <FileEdit className="w-3.5 h-3.5" />
                  ለበኋላ አስቀምጥ
                </button>
                <button
                  type="button"
                  disabled={sending}
                  onClick={handleSaveAsTemplateQuick}
                  className="min-h-[42px] px-3 py-2 rounded-xl border border-white/20 hover:bg-white/10 text-white text-[11px] font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <FileText className="w-3.5 h-3.5" />
                  ለአብነት አስቀምጥ
                </button>
              </div>

              {/* Optional Share Helper Strip for Phone/SMS/Telegram/WhatsApp */}
              {shareText && (
                <div className="p-3.5 rounded-2xl bg-[#3cc4b4]/12 border border-[#7ee8d0]/35 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-bold text-[#8ef0d6] flex items-center gap-1.5">
                      <Share2 className="w-3.5 h-3.5" />
                      በስልክ SMS / Telegram / WhatsApp በቀጥታ ያጋሩ
                    </p>
                    <button
                      type="button"
                      onClick={() => setShareText('')}
                      className="text-white/60 hover:text-white cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <a
                      href={`https://t.me/share/url?url=&text=${encodedShare}`}
                      target="_blank"
                      rel="noreferrer"
                      className="px-3 py-1.5 rounded-lg bg-sky-500/25 border border-sky-300/40 text-xs font-semibold text-sky-100"
                    >
                      Telegram
                    </a>
                    <a
                      href={`https://wa.me/?text=${encodedShare}`}
                      target="_blank"
                      rel="noreferrer"
                      className="px-3 py-1.5 rounded-lg bg-emerald-500/25 border border-emerald-300/40 text-xs font-semibold text-emerald-100"
                    >
                      WhatsApp
                    </a>
                    {sharePhones.length > 0 && (
                      <a
                        href={`sms:${sharePhones.slice(0, 15).join(',')}?body=${encodedShare}`}
                        className="px-3 py-1.5 rounded-lg bg-amber-500/25 border border-amber-300/40 text-xs font-semibold text-amber-100"
                      >
                        SMS ({sharePhones.length})
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard?.writeText(shareText);
                        onNotify('መልዕክቱ ተቀድቷል!');
                      }}
                      className="px-3 py-1.5 rounded-lg border border-white/20 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Copy className="w-3 h-3" />
                      ጽሁፉን ቅዳ
                    </button>
                  </div>
                </div>
              )}
            </section>

            {/* Right Recipient Picker (5 cols) */}
            <section className="xl:col-span-5 glass-panel rounded-[24px] overflow-hidden">
              <div className="p-3 border-b border-white/12 space-y-2.5">
                <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-white/[0.08]">
                  {(
                    [
                      ['members', `አባላት (${activeMembers.length})`],
                      ['departments', `ቡድን (${departments.length})`],
                      ['partners', `አጋሮች (${partners.length})`],
                    ] as const
                  ).map(([id, lbl]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => {
                        setRecipientTab(id);
                        setRecipientSearch('');
                      }}
                      className={`py-1.5 px-1.5 rounded-lg text-[10.5px] font-bold transition-colors cursor-pointer ${
                        recipientTab === id
                          ? 'bg-white text-[#0c2b27] shadow-sm'
                          : 'text-white/75 hover:text-white'
                      }`}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-white/55 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={recipientSearch}
                    onChange={(e) => setRecipientSearch(e.target.value)}
                    placeholder="ተቀባይ ፈልግ..."
                    className="w-full pl-8 pr-3 py-2 rounded-lg ecms-input text-xs"
                  />
                </div>
              </div>

              <div className="max-h-[370px] overflow-y-auto divide-y divide-white/10">
                {recipientTab === 'members' && (
                  <>
                    <div className="px-3 py-2 bg-white/[0.03] flex items-center justify-between text-[11px]">
                      <button
                        type="button"
                        onClick={() =>
                          setSelectedMemberIds(
                            selectedMemberIds.length === filteredMembers.length
                              ? []
                              : filteredMembers.map((m) => m.id)
                          )
                        }
                        className="font-semibold text-[#8ef0d6] hover:underline cursor-pointer"
                      >
                        {selectedMemberIds.length === filteredMembers.length && filteredMembers.length > 0
                          ? 'ምርጫ አንሳ'
                          : 'ሁሉንም ምረጥ'}
                      </button>
                      <span className="text-white/55">{selectedMemberIds.length} ተመርጧል</span>
                    </div>
                    {filteredMembers.map((m) => {
                      const checked = selectedMemberIds.includes(m.id);
                      return (
                        <label
                          key={m.id}
                          className={`px-3 py-2.5 flex items-center gap-2.5 text-xs cursor-pointer hover:bg-white/[0.06] ${
                            checked ? 'bg-[#3cc4b4]/12' : ''
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleMember(m.id)}
                          />
                          <div className="min-w-0 flex-1">
                            <p className="font-semibold text-white truncate">{m.fullName}</p>
                            <p className="text-[10px] text-white/55 font-mono-num truncate">
                              {m.phone} · {m.hasSmartphone === false ? 'ስልክ SMS' : 'App Inbox'}
                            </p>
                          </div>
                        </label>
                      );
                    })}
                  </>
                )}

                {recipientTab === 'departments' && (
                  <>
                    {filteredGroups.length > 0 && (
                      <>
                        <div className="px-3 py-1.5 bg-violet-500/10 text-[10.5px] font-bold text-violet-200">
                          የተፈጠሩ ቡድኖች (Cell Groups / Ministries / Committees)
                        </div>
                        {filteredGroups.map((g) => {
                          const checked = selectedGroupIds.includes(g.id);
                          return (
                            <label
                              key={g.id}
                              className={`px-3 py-2.5 flex items-center gap-2.5 text-xs cursor-pointer hover:bg-white/[0.06] ${
                                checked ? 'bg-violet-500/15' : ''
                              }`}
                            >
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() => toggleGroup(g.id)}
                              />
                              <div className="min-w-0 flex-1">
                                <p className="font-semibold text-white truncate">{g.name}</p>
                                <p className="text-[10px] text-white/55 truncate">
                                  {g.memberCount || 0} አባላት · {g.type}
                                </p>
                              </div>
                            </label>
                          );
                        })}
                        <div className="px-3 py-1.5 bg-sky-500/10 text-[10.5px] font-bold text-sky-200">
                          ዋና የአገልግሎት ዘርፎች (Departments)
                        </div>
                      </>
                    )}
                    {filteredDepts.map((d) => {
                      const checked = selectedDeptIds.includes(d.id);
                      return (
                        <label
                          key={d.id}
                          className={`px-3 py-2.5 flex items-center gap-2.5 text-xs cursor-pointer hover:bg-white/[0.06] ${
                            checked ? 'bg-sky-500/15' : ''
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleDept(d.id)}
                          />
                          <div className="min-w-0 flex-1">
                            <p className="font-semibold text-white truncate">{d.name}</p>
                            <p className="text-[10px] text-white/55 truncate">መሪ፡ {d.leader}</p>
                          </div>
                        </label>
                      );
                    })}
                  </>
                )}

                {recipientTab === 'partners' && (
                  <>
                    {loadingPartners ? (
                      <p className="py-8 text-center text-xs text-white/65">የአጋሮች መረጃ በመጫን ላይ...</p>
                    ) : filteredPartners.length === 0 ? (
                      <p className="py-8 px-4 text-center text-xs text-white/60 leading-relaxed">
                        በ5-ደረጃው ቅጽ የትዳር አጋር ስም/ስልክ ያስገቡ አባላት ሲኖሩ እዚህ በራስ-ሰር ይታያሉ።
                      </p>
                    ) : (
                      filteredPartners.map((p) => {
                        const checked = selectedPartnerKeys.includes(p.key);
                        return (
                          <label
                            key={p.key}
                            className={`px-3 py-2.5 flex items-center gap-2.5 text-xs cursor-pointer hover:bg-white/[0.06] ${
                              checked ? 'bg-rose-500/15' : ''
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => togglePartner(p.key)}
                            />
                            <div className="min-w-0 flex-1">
                              <p className="font-semibold text-white truncate">{p.name}</p>
                              <p className="text-[10px] text-white/55 truncate">
                                {p.phone || 'ስልክ የለም'} · የ{p.memberName} {p.relationLabel}
                              </p>
                            </div>
                          </label>
                        );
                      })
                    )}
                  </>
                )}
              </div>
            </section>
          </div>
        )}

        {/* HISTORY VIEWS: ALL / SENT / DRAFTS */}
        {(view === 'all' || view === 'sent' || view === 'drafts') && (
          <section className="glass-panel rounded-[24px] overflow-hidden">
            <div className="p-4 border-b border-white/12 flex flex-wrap items-center justify-between gap-2.5">
              <div className="relative flex-1 min-w-[200px]">
                <Search className="w-3.5 h-3.5 text-white/55 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={historySearch}
                  onChange={(e) => setHistorySearch(e.target.value)}
                  placeholder="መልዕክት ፈልግ..."
                  className="w-full pl-8 pr-3 py-2 rounded-lg ecms-input text-xs"
                />
              </div>
              {selectedLogIds.length > 0 && (
                <button
                  type="button"
                  onClick={handleDeleteSelectedLogs}
                  className="px-3 py-2 rounded-lg bg-rose-500/20 border border-rose-300/35 text-rose-100 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  የተመረጡትን ሰርዝ ({selectedLogIds.length})
                </button>
              )}
              <button
                type="button"
                onClick={() => setView('compose')}
                className="px-3 py-2 rounded-lg spatial-mint-btn text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                አዲስ መልዕክት
              </button>
            </div>

            {visibleLogs.length === 0 ? (
              <p className="py-12 text-center text-xs text-white/60">በዚህ ክፍል የተመዘገበ መልዕክት የለም።</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-white/[0.04] border-b border-white/12 text-white/65">
                      <th className="py-3 px-3 w-8">
                        <input
                          type="checkbox"
                          checked={selectedLogIds.length === visibleLogs.length && visibleLogs.length > 0}
                          onChange={(e) =>
                            setSelectedLogIds(e.target.checked ? visibleLogs.map((l) => l.id) : [])
                          }
                        />
                      </th>
                      <th className="py-3 px-3">ርዕስ / መልዕክት</th>
                      <th className="py-3 px-3">ተቀባዮች</th>
                      <th className="py-3 px-3">መንገድ</th>
                      <th className="py-3 px-3">ሁኔታ</th>
                      <th className="py-3 px-3">ቀን</th>
                      <th className="py-3 px-3 text-right">እርምጃ</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/10">
                    {visibleLogs.map((log) => {
                      const sm = STATUS_META[log.status];
                      return (
                        <tr key={log.id} className="hover:bg-white/[0.04]">
                          <td className="py-3 px-3">
                            <input
                              type="checkbox"
                              checked={selectedLogIds.includes(log.id)}
                              onChange={() =>
                                setSelectedLogIds((prev) =>
                                  prev.includes(log.id) ? prev.filter((x) => x !== log.id) : [...prev, log.id]
                                )
                              }
                            />
                          </td>
                          <td className="py-3 px-3 max-w-[260px]">
                            <p className="font-bold text-white truncate">{log.subject}</p>
                            <p className="text-[11px] text-white/62 truncate">{log.body}</p>
                          </td>
                          <td className="py-3 px-3 text-white/80 whitespace-nowrap">
                            {log.recipientSummary}
                          </td>
                          <td className="py-3 px-3 text-white/72 whitespace-nowrap">
                            {CHANNEL_LABELS[log.channel]}
                          </td>
                          <td className="py-3 px-3 whitespace-nowrap">
                            <span className={`px-2 py-0.5 rounded-md border text-[10px] font-bold ${sm.cls}`}>
                              {sm.label}
                              {log.scheduledFor ? ` (${log.scheduledFor})` : ''}
                            </span>
                          </td>
                          <td className="py-3 px-3 text-[11px] font-mono-num text-white/60 whitespace-nowrap">
                            {formatTimestamp(log.createdAt)}
                          </td>
                          <td className="py-3 px-3 text-right whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => handleLoadLogIntoCompose(log)}
                              className="px-2.5 py-1 rounded-lg border border-[#7ee8d0]/35 text-[#8ef0d6] text-[10.5px] font-semibold hover:bg-[#3cc4b4]/20 cursor-pointer"
                            >
                              {log.status === 'draft' || log.status === 'scheduled' ? 'ቀጥል / ላክ' : 'ድጋሚ ተጠቀም'}
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        )}

        {/* TEMPLATES VIEW */}
        {view === 'templates' && (
          <section className="glass-panel rounded-[24px] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-white/12">
              <div>
                <h3 className="text-sm font-bold text-white">የተዘጋጁ መልዕክቶች (Templates)</h3>
                <p className="text-[11px] text-white/62">በየጊዜው የሚላኩ የጉባኤ፣ የጸሎት እና የበዓል መልዕክቶችን ያስቀምጡ።</p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setTplTitle('');
                  setTplBody('');
                  setTplCategory('ማስታወቂያ');
                  setTplModalOpen(true);
                }}
                className="min-h-[40px] px-4 py-2 rounded-xl spatial-mint-btn text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                ቀድሞ ዝግጁ መልዕክት ፍጠር
              </button>
            </div>

            {templates.length === 0 ? (
              <p className="py-10 text-center text-xs text-white/60">ገና የተቀመጠ አብነት የለም።</p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {templates.map((tpl) => (
                  <div
                    key={tpl.id}
                    className="p-4 rounded-2xl bg-white/[0.06] border border-white/12 flex flex-col justify-between gap-3"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-xs font-bold text-white">{tpl.title}</p>
                        {tpl.category && (
                          <span className="text-[10px] px-2 py-0.5 rounded bg-white/10 text-[#8ef0d6]">
                            {tpl.category}
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-white/72 line-clamp-3 leading-relaxed">
                        {tpl.body}
                      </p>
                    </div>
                    <div className="flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setSubject(tpl.title);
                          setBody(tpl.body);
                          setView('compose');
                        }}
                        className="px-3 py-1.5 rounded-lg bg-[#3cc4b4]/20 border border-[#7ee8d0]/35 text-[#8ef0d6] text-[11px] font-semibold cursor-pointer"
                      >
                        ተጠቀም
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await deleteDoc(doc(db, 'message_templates', tpl.id));
                          onNotify('አብነቱ ተሰርዟል።');
                        }}
                        className="p-1.5 rounded-lg border border-rose-300/30 text-rose-300 hover:bg-rose-500/20 cursor-pointer"
                        aria-label="ሰርዝ"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {/* CHANNEL SETTINGS VIEW (Honest Spark vs Negarit SMS status) */}
        {view === 'settings' && (
          <section className="glass-panel rounded-[24px] p-5 space-y-4">
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <Settings className="w-4 h-4 text-[#8ef0d6]" />
              የመላኪያ መንገድ ማስተካከያ (Messaging Channels)
            </h3>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div className="p-4 rounded-2xl bg-emerald-500/12 border border-[#7ee8d0]/35 space-y-1.5">
                <p className="text-xs font-bold text-[#8ef0d6] inline-flex items-center gap-1.5">
                  <Mail className="w-4 h-4" />
                  የውስጥ አፕ መልዕክት (Direct Inbox) — ንቁ
                </p>
                <p className="text-[11px] text-white/75 leading-relaxed">
                  ስማርት ስልክ ላላቸው እና Firebase Auth መለያ ላላቸው አባላት በቀጥታ በመተግበሪያቸው የመልዕክት ሳጥን ይደርሳል።
                </p>
              </div>
              <div className="p-4 rounded-2xl bg-sky-500/12 border border-sky-300/35 space-y-1.5">
                <p className="text-xs font-bold text-sky-200 inline-flex items-center gap-1.5">
                  <Users className="w-4 h-4" />
                  የህብረት ማስታወቂያ (Department Notice) — ንቁ
                </p>
                <p className="text-[11px] text-white/75 leading-relaxed">
                  ለተመረጡ የህብረት/አገልግሎት ቡድኖች የማስታወቂያ ሰሌዳ ላይ በቀጥታ ይታተማል።
                </p>
              </div>
              <div className="p-4 rounded-2xl bg-white/[0.06] border border-white/15 space-y-1.5">
                <p className="text-xs font-bold text-white inline-flex items-center gap-1.5">
                  <Share2 className="w-4 h-4 text-[#8ef0d6]" />
                  SMS / Telegram / WhatsApp ማጋሪያ — ንቁ
                </p>
                <p className="text-[11px] text-white/75 leading-relaxed">
                  ስማርት ስልክ ለሌላቸው አባላት እና አጋሮች ከስልክዎ ወይም ኮምፒውተርዎ በአንድ ጠቅታ መልዕክት ለማጋራት።
                </p>
              </div>
              <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-300/35 space-y-1.5">
                <p className="text-xs font-bold text-[#fde68a] inline-flex items-center gap-1.5">
                  <Clock className="w-4 h-4" />
                  Negarit SMS Gateway (በአውቶ Bulk SMS) — የወደፊት
                </p>
                <p className="text-[11px] text-white/75 leading-relaxed">
                  ራሱን ችሎ በNegarit ወይም በሌላ የኢትዮጵያ SMS አቅራቢ በጅምላ SMS ለመላክ እና በቀጠሮ በራስ-ሰር ለመላክ የሚከፈልበት የSMS API ቁልፍ እና የሰርቨር (Firebase Blaze / Cloud Functions) አገልግሎት ያስፈልጋል።
                </p>
              </div>
            </div>
          </section>
        )}
      </div>

      {/* SCHEDULE MODAL */}
      {scheduleOpen && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-md flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveSchedule}
            className="glass-panel rounded-[24px] max-w-sm w-full p-5 space-y-3.5 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <CalendarClock className="w-4 h-4 text-sky-300" />
                የሚላክበትን ሰአት ምረጥ
              </h3>
              <button type="button" onClick={() => setScheduleOpen(false)} className="cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <input
              type="datetime-local"
              required
              value={scheduledFor}
              onChange={(e) => setScheduledFor(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl ecms-input text-xs font-mono-num"
            />
            <p className="text-[11px] text-amber-100/85 bg-amber-500/12 border border-amber-300/25 rounded-xl p-2.5 leading-relaxed">
              ቀጠሮው በመዝገብ ይቀመጣል፤ በነጻው (Spark) እቅድ ራሱን ችሎ እንዲላክ የሰርቨር (Blaze) አገልግሎት ያስፈልጋል።
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setScheduleOpen(false)}
                className="px-4 py-2 rounded-xl border border-white/20 text-xs font-semibold cursor-pointer"
              >
                ሰርዝ
              </button>
              <button
                type="submit"
                disabled={sending}
                className="px-4 py-2 rounded-xl spatial-mint-btn text-xs font-bold cursor-pointer"
              >
                ቀጠሮ አስቀምጥ
              </button>
            </div>
          </form>
        </div>
      )}

      {/* CREATE TEMPLATE MODAL */}
      {tplModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-md flex items-center justify-center p-4">
          <form
            onSubmit={handleCreateTemplate}
            className="glass-panel rounded-[24px] max-w-md w-full p-5 space-y-3.5 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-white">አዲስ የመልዕክት አብነት (Template)</h3>
              <button type="button" onClick={() => setTplModalOpen(false)} className="cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <input
              type="text"
              required
              value={tplTitle}
              onChange={(e) => setTplTitle(e.target.value)}
              placeholder="የአብነት ርዕስ (ለምሳሌ፡ የአርብ ጸሎት ጥሪ)"
              className="w-full px-3.5 py-2.5 rounded-xl ecms-input text-xs"
            />
            <input
              type="text"
              value={tplCategory}
              onChange={(e) => setTplCategory(e.target.value)}
              placeholder="ምድብ (ማስታወቂያ / በዓል / ጉባኤ / ሰላምታ)"
              className="w-full px-3.5 py-2.5 rounded-xl ecms-input text-xs"
            />
            <textarea
              rows={4}
              required
              value={tplBody}
              onChange={(e) => setTplBody(e.target.value)}
              placeholder="የመልዕክቱ ጽሁፍ..."
              className="w-full px-3.5 py-2.5 rounded-xl ecms-input text-xs"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setTplModalOpen(false)}
                className="px-4 py-2 rounded-xl border border-white/20 text-xs font-semibold cursor-pointer"
              >
                ሰርዝ
              </button>
              <button
                type="submit"
                disabled={savingTpl}
                className="px-4 py-2 rounded-xl spatial-mint-btn text-xs font-bold cursor-pointer"
              >
                {savingTpl ? 'በማስቀመጥ ላይ...' : 'አስቀምጥ'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
