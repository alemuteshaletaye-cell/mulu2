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
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import {
  ArrowLeft,
  ChevronDown,
  ChevronUp,
  Download,
  Edit3,
  FileSpreadsheet,
  MessageSquare,
  MoreVertical,
  Plus,
  RotateCcw,
  Search,
  Send,
  Share2,
  Trash2,
  UserCheck,
  UserMinus,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { db } from '../firebase';
import {
  CHURCH_GROUP_ROLES,
  CHURCH_GROUP_TYPES,
  ChurchGroup,
  ChurchGroupMember,
  ChurchGroupMemberStatus,
  ChurchGroupRole,
  ChurchGroupType,
  Member,
} from '../types';
import { exportToCsv } from '../utils/exportCsv';
import { exportToExcel } from '../utils/exportExcel';
import { AnimatedCounter } from './AnimatedCounter';

interface GroupsManagerProps {
  members: Member[];
  userUid: string;
  userEmail: string;
  senderDisplayName?: string;
  onOpenMessagingWithGroup?: (group: ChurchGroup, targetMembers: Member[], leadersOnly: boolean) => void;
  onNotify: (msg: string, isError?: boolean) => void;
}

const ROLE_BADGE_MAP: Record<ChurchGroupRole, { label: string; cls: string }> = {
  member: { label: 'MEMBER', cls: 'bg-[#3cc4b4]/20 text-[#8ef0d6] border-[#7ee8d0]/35' },
  chairperson: { label: 'ሰብሳቢ', cls: 'bg-amber-500/20 text-[#fde68a] border-amber-300/40' },
  vice_chairperson: { label: 'ም/ሰብሳቢ', cls: 'bg-sky-500/20 text-sky-200 border-sky-300/40' },
  secretary: { label: 'ጸሃፊ', cls: 'bg-violet-500/20 text-violet-200 border-violet-300/40' },
};

const TYPE_LABEL_MAP: Record<ChurchGroupType, string> = {
  cell_group: 'Cell Group',
  ministry: 'Ministry',
  committee: 'Committee / Leadership',
};

function sanitizeGroupId(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
}

export const GroupsManager: React.FC<GroupsManagerProps> = ({
  members,
  userUid,
  userEmail,
  senderDisplayName = 'ጽህፈት ቤት / አስተዳደር',
  onNotify,
}) => {
  const [groups, setGroups] = useState<ChurchGroup[]>([]);
  const [loadingGroups, setLoadingGroups] = useState(true);
  const [groupSearch, setGroupSearch] = useState('');
  const [collapsedTypes, setCollapsedTypes] = useState<Record<string, boolean>>({});

  // Selected group detail state
  const [selectedGroupId, setSelectedGroupId] = useState<string | null>(null);
  const [groupMembers, setGroupMembers] = useState<ChurchGroupMember[]>([]);
  const [loadingMembers, setLoadingMembers] = useState(false);
  const [memberTab, setMemberTab] = useState<ChurchGroupMemberStatus>('active');
  const [memberSearch, setMemberSearch] = useState('');
  const [bannerMenuOpen, setBannerMenuOpen] = useState(false);
  const [confirmDeleteGroup, setConfirmDeleteGroup] = useState(false);
  const [deletingGroup, setDeletingGroup] = useState(false);

  // Create / Edit Group modal state
  const [formOpen, setFormOpen] = useState(false);
  const [editingGroup, setEditingGroup] = useState<ChurchGroup | null>(null);
  const [formName, setFormName] = useState('');
  const [formParentId, setFormParentId] = useState('');
  const [formType, setFormType] = useState<ChurchGroupType>('cell_group');
  const [formDescription, setFormDescription] = useState('');
  const [savingGroup, setSavingGroup] = useState(false);

  // Bulk Add Member modal
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [addSearch, setAddSearch] = useState('');
  const [selectedToAdd, setSelectedToAdd] = useState<string[]>([]);
  const [addingMembers, setAddingMembers] = useState(false);

  // Role assignment popover modal
  const [roleTarget, setRoleTarget] = useState<ChurchGroupMember | null>(null);
  const [roleDraft, setRoleDraft] = useState<ChurchGroupRole>('member');
  const [savingRole, setSavingRole] = useState(false);

  // Group / Leaders Message modal
  const [msgModalMode, setMsgModalMode] = useState<'all' | 'leaders' | 'single' | null>(null);
  const [msgSingleTarget, setMsgSingleTarget] = useState<ChurchGroupMember | null>(null);
  const [msgSubject, setMsgSubject] = useState('');
  const [msgBody, setMsgBody] = useState('');
  const [sendingMsg, setSendingMsg] = useState(false);
  const [sharePayload, setSharePayload] = useState<{ text: string; phones: string[] } | null>(null);

  // Live subscription to church_groups (bounded limit 200)
  useEffect(() => {
    setLoadingGroups(true);
    const q = query(collection(db, 'church_groups'), limit(200));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list: ChurchGroup[] = [];
        snap.forEach((d) => list.push({ ...(d.data() as ChurchGroup), id: d.id }));
        list.sort((a, b) => a.name.localeCompare(b.name, 'am'));
        setGroups(list);
        setLoadingGroups(false);
      },
      (err) => {
        console.warn('church_groups read error:', err.message);
        setLoadingGroups(false);
      }
    );
    return () => unsub();
  }, []);

  const selectedGroup = useMemo(
    () => groups.find((g) => g.id === selectedGroupId) || null,
    [groups, selectedGroupId]
  );

  // Live subscription ONLY to the currently opened group's members subcollection (bounded limit 500)
  useEffect(() => {
    if (!selectedGroupId) {
      setGroupMembers([]);
      return;
    }
    setLoadingMembers(true);
    const q = query(collection(db, 'church_groups', selectedGroupId, 'members'), limit(500));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list: ChurchGroupMember[] = [];
        snap.forEach((d) => list.push({ ...(d.data() as ChurchGroupMember), id: d.id }));
        list.sort((a, b) => {
          const order: Record<ChurchGroupRole, number> = {
            chairperson: 0,
            vice_chairperson: 1,
            secretary: 2,
            member: 3,
          };
          const diff = (order[a.role] ?? 9) - (order[b.role] ?? 9);
          return diff !== 0 ? diff : a.fullName.localeCompare(b.fullName, 'am');
        });
        setGroupMembers(list);
        setLoadingMembers(false);
      },
      (err) => {
        console.warn('group members read error:', err.message);
        setLoadingMembers(false);
      }
    );
    return () => unsub();
  }, [selectedGroupId]);

  const activeGroupMemberCount = useMemo(
    () => groupMembers.filter((m) => m.status === 'active').length,
    [groupMembers]
  );

  const groupTypeStats = useMemo(
    () => ({
      total: groups.length,
      cell_group: groups.filter((g) => g.type === 'cell_group').length,
      ministry: groups.filter((g) => g.type === 'ministry').length,
      committee: groups.filter((g) => g.type === 'committee').length,
    }),
    [groups]
  );

  const filteredGroups = useMemo(() => {
    const q = groupSearch.trim().toLowerCase();
    if (!q) return groups;
    return groups.filter(
      (g) =>
        g.name.toLowerCase().includes(q) ||
        (g.description || '').toLowerCase().includes(q) ||
        (g.parentGroupName || '').toLowerCase().includes(q)
    );
  }, [groups, groupSearch]);

  const filteredGroupMembers = useMemo(() => {
    const q = memberSearch.trim().toLowerCase();
    return groupMembers.filter((m) => {
      if (m.status !== memberTab) return false;
      if (!q) return true;
      return (
        m.fullName.toLowerCase().includes(q) ||
        (m.phone || '').toLowerCase().includes(q) ||
        (m.email || '').toLowerCase().includes(q)
      );
    });
  }, [groupMembers, memberTab, memberSearch]);

  const existingMemberIdsSet = useMemo(
    () => new Set(groupMembers.filter((gm) => gm.status === 'active').map((gm) => gm.memberId)),
    [groupMembers]
  );

  const availableMembersToAdd = useMemo(() => {
    const q = addSearch.trim().toLowerCase();
    return members.filter((m) => {
      if (m.active === false) return false;
      if (existingMemberIdsSet.has(m.id)) return false;
      if (!q) return true;
      return (
        m.fullName.toLowerCase().includes(q) ||
        m.phone.toLowerCase().includes(q) ||
        (m.zone || '').toLowerCase().includes(q)
      );
    });
  }, [members, existingMemberIdsSet, addSearch]);

  const openCreateModal = (defaultType: ChurchGroupType = 'cell_group') => {
    setEditingGroup(null);
    setFormName('');
    setFormParentId('');
    setFormType(defaultType);
    setFormDescription('');
    setFormOpen(true);
  };

  const openEditModal = (group: ChurchGroup) => {
    setEditingGroup(group);
    setFormName(group.name);
    setFormParentId(group.parentGroupId || '');
    setFormType(group.type);
    setFormDescription(group.description || '');
    setBannerMenuOpen(false);
    setFormOpen(true);
  };

  const handleSaveGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = formName.trim().slice(0, 120);
    if (!cleanName) {
      onNotify('እባክዎ የቡድኑን ስም ያስገቡ።', true);
      return;
    }
    if (!userUid) {
      onNotify('እባክዎ መጀመሪያ በአስተዳዳሪ መለያ ይግቡ።', true);
      return;
    }
    setSavingGroup(true);
    try {
      const parentObj = formParentId ? groups.find((g) => g.id === formParentId) : undefined;
      if (editingGroup) {
        await updateDoc(doc(db, 'church_groups', editingGroup.id), {
          name: cleanName,
          type: formType,
          parentGroupId: parentObj ? parentObj.id : '',
          parentGroupName: parentObj ? parentObj.name.slice(0, 120) : '',
          description: formDescription.trim().slice(0, 600),
          updatedAt: serverTimestamp(),
        });
        onNotify(`«${cleanName}» በተሳካ ሁኔታ ተዘምኗል።`);
      } else {
        const payload: Record<string, unknown> = {
          name: cleanName,
          type: formType,
          memberCount: 0,
          createdByUid: userUid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };
        if (parentObj) {
          payload.parentGroupId = parentObj.id;
          payload.parentGroupName = parentObj.name.slice(0, 120);
        }
        if (formDescription.trim()) {
          payload.description = formDescription.trim().slice(0, 600);
        }
        const ref = await addDoc(collection(db, 'church_groups'), payload);
        onNotify(`«${cleanName}» ቡድን በተሳካ ሁኔታ ተፈጥሯል!`);
        setSelectedGroupId(ref.id);
        setMemberTab('active');
      }
      setFormOpen(false);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'ቡድኑን ማስቀመጥ አልተቻለም።', true);
    } finally {
      setSavingGroup(false);
    }
  };

  const syncParentCount = async (groupId: string, nextCount: number) => {
    try {
      await updateDoc(doc(db, 'church_groups', groupId), {
        memberCount: Math.max(0, Math.min(10000, Math.round(nextCount))),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      console.warn('memberCount sync skipped:', err);
    }
  };

  const handleDeleteGroup = async () => {
    if (!selectedGroup) return;
    setDeletingGroup(true);
    try {
      const mSnap = await getDocs(
        query(collection(db, 'church_groups', selectedGroup.id, 'members'), limit(500))
      );
      for (const d of mSnap.docs) {
        await deleteDoc(doc(db, 'church_groups', selectedGroup.id, 'members', d.id));
      }
      await deleteDoc(doc(db, 'church_groups', selectedGroup.id));
      onNotify(`«${selectedGroup.name}» ተሰርዟል።`);
      setConfirmDeleteGroup(false);
      setBannerMenuOpen(false);
      setSelectedGroupId(null);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'ቡድኑን መሰረዝ አልተቻለም።', true);
    } finally {
      setDeletingGroup(false);
    }
  };

  const handleBulkAddMembers = async () => {
    if (!selectedGroup || selectedToAdd.length === 0) return;
    setAddingMembers(true);
    try {
      let added = 0;
      const existingAllIds = new Set(groupMembers.map((gm) => gm.memberId));
      for (const rawId of selectedToAdd) {
        const m = members.find((x) => x.id === rawId);
        if (!m) continue;
        const docId = sanitizeGroupId(m.id);
        const alreadyInSub = existingAllIds.has(docId);
        if (alreadyInSub) {
          await updateDoc(doc(db, 'church_groups', selectedGroup.id, 'members', docId), {
            fullName: m.fullName.slice(0, 120),
            phone: (m.phone || '').slice(0, 24),
            status: 'active',
            updatedAt: serverTimestamp(),
          });
        } else {
          const payload: Record<string, unknown> = {
            groupId: selectedGroup.id,
            memberId: docId,
            fullName: m.fullName.slice(0, 120),
            phone: (m.phone || '').slice(0, 24),
            role: 'member',
            status: 'active',
            addedByUid: userUid,
            joinedAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          };
          if (m.photoUrl && m.photoUrl.length <= 250000) {
            payload.photoUrl = m.photoUrl;
          }
          await setDoc(doc(db, 'church_groups', selectedGroup.id, 'members', docId), payload);
        }
        added += 1;
      }
      const nextActiveCount = activeGroupMemberCount + added;
      await syncParentCount(selectedGroup.id, nextActiveCount);
      onNotify(`${added} አባላት ወደ «${selectedGroup.name}» ተጨምረዋል!`);
      setSelectedToAdd([]);
      setAddSearch('');
      setAddModalOpen(false);
      setMemberTab('active');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'አባላትን መጨመር አልተቻለም።', true);
    } finally {
      setAddingMembers(false);
    }
  };

  const handleAssignRole = async () => {
    if (!selectedGroup || !roleTarget) return;
    setSavingRole(true);
    try {
      await updateDoc(doc(db, 'church_groups', selectedGroup.id, 'members', roleTarget.id), {
        role: roleDraft,
        updatedAt: serverTimestamp(),
      });
      const rLabel = CHURCH_GROUP_ROLES.find((r) => r.id === roleDraft)?.label || roleDraft;
      onNotify(`${roleTarget.fullName} — ሚና ወደ «${rLabel}» ተቀይሯል።`);
      setRoleTarget(null);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'ሚና መቀየር አልተቻለም።', true);
    } finally {
      setSavingRole(false);
    }
  };

  const handleChangeMemberStatus = async (
    gm: ChurchGroupMember,
    nextStatus: ChurchGroupMemberStatus
  ) => {
    if (!selectedGroup) return;
    try {
      await updateDoc(doc(db, 'church_groups', selectedGroup.id, 'members', gm.id), {
        status: nextStatus,
        updatedAt: serverTimestamp(),
      });
      const delta =
        gm.status === 'active' && nextStatus !== 'active'
          ? -1
          : gm.status !== 'active' && nextStatus === 'active'
          ? 1
          : 0;
      if (delta !== 0) {
        await syncParentCount(selectedGroup.id, activeGroupMemberCount + delta);
      }
      onNotify(
        nextStatus === 'active'
          ? `${gm.fullName} ወደ ንቁ አባላት ተመልሷል።`
          : `${gm.fullName} ወደ የቀድሞ አባላት ተዛውሯል።`
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'ሁኔታውን መቀየር አልተቻለም።', true);
    }
  };

  const handleRemoveMemberForever = async (gm: ChurchGroupMember) => {
    if (!selectedGroup) return;
    try {
      await deleteDoc(doc(db, 'church_groups', selectedGroup.id, 'members', gm.id));
      if (gm.status === 'active') {
        await syncParentCount(selectedGroup.id, activeGroupMemberCount - 1);
      }
      onNotify(`${gm.fullName} ከቡድኑ ተወግዷል።`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'አባሉን ማስወገድ አልተቻለም።', true);
    }
  };

  const handleExportGroupMembers = (format: 'csv' | 'excel') => {
    if (!selectedGroup) return;
    const rows = groupMembers
      .filter((m) => m.status === memberTab)
      .map((m, idx) => [
        idx + 1,
        m.fullName,
        m.gender || '—',
        CHURCH_GROUP_ROLES.find((r) => r.id === m.role)?.label || m.role,
        m.phone || '—',
        m.email || '—',
        m.status === 'active' ? 'ንቁ' : m.status === 'former' ? 'የቀድሞ' : 'ታሳቢ',
      ]);
    const headers = ['ተ.ቁ', 'ሙሉ ስም', 'ጾታ', 'ሚና', 'ስልክ', 'ኢሜይል', 'ሁኔታ'];
    const safeFile = `group-${selectedGroup.id}-${memberTab}`;
    if (format === 'csv') {
      exportToCsv(safeFile, headers, rows);
    } else {
      exportToExcel({
        filename: safeFile,
        title: `${selectedGroup.name} — የቡድን አባላት ዝርዝር`,
        subtitle: TYPE_LABEL_MAP[selectedGroup.type],
        headers,
        rows,
        summaryText: `ጠቅላላ: ${rows.length} አባላት`,
      });
    }
    onNotify(`የ${selectedGroup.name} አባላት ዝርዝር (${format.toUpperCase()}) ወርዷል።`);
  };

  const openMessageModal = (mode: 'all' | 'leaders' | 'single', single?: ChurchGroupMember) => {
    if (!selectedGroup) return;
    setMsgModalMode(mode);
    setMsgSingleTarget(single || null);
    setMsgSubject(
      mode === 'leaders'
        ? `ለ${selectedGroup.name} መሪዎች`
        : mode === 'single' && single
        ? `ለ${single.fullName}`
        : `ለ${selectedGroup.name} አባላት`
    );
    setMsgBody('');
    setSharePayload(null);
  };

  const handleSendGroupMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedGroup || !msgBody.trim() || !msgModalMode) return;
    const targets =
      msgModalMode === 'single' && msgSingleTarget
        ? [msgSingleTarget]
        : msgModalMode === 'leaders'
        ? groupMembers.filter((m) => m.status === 'active' && m.role !== 'member')
        : groupMembers.filter((m) => m.status === 'active');

    if (targets.length === 0) {
      onNotify(
        msgModalMode === 'leaders'
          ? 'በዚህ ቡድን ውስጥ የተመደበ መሪ (ሰብሳቢ/ም/ሰብሳቢ/ጸሃፊ) የለም።'
          : 'በዚህ ቡድን ውስጥ ምንም ንቁ አባል የለም።',
        true
      );
      return;
    }

    setSendingMsg(true);
    try {
      const cleanSubject = (msgSubject.trim() || selectedGroup.name).slice(0, 160);
      const cleanBody = msgBody.trim().slice(0, 1500);
      const combined = `${cleanSubject}\n\n${cleanBody}`.slice(0, 1500);
      let delivered = 0;
      const phones: string[] = [];

      for (const gm of targets) {
        if (gm.phone) phones.push(gm.phone);
        if (!gm.memberId.startsWith('m_')) {
          try {
            await addDoc(collection(db, 'members', gm.memberId, 'direct_messages'), {
              memberId: gm.memberId,
              senderUid: userUid,
              senderName: senderDisplayName.slice(0, 120),
              text: combined,
              read: false,
              createdAt: serverTimestamp(),
            });
            delivered += 1;
          } catch (err) {
            console.warn('Group DM failed for', gm.memberId, err);
          }
        }
      }

      // Record in broadcast_logs for full audit trail
      try {
        await addDoc(collection(db, 'broadcast_logs'), {
          subject: cleanSubject,
          body: cleanBody.slice(0, 2000),
          channel: delivered > 0 ? 'in_app' : 'share_link',
          status: 'sent',
          recipientType: 'departments',
          recipientCount: targets.length,
          recipientSummary: `${selectedGroup.name} (${msgModalMode === 'leaders' ? 'መሪዎች' : msgModalMode === 'single' ? '1 አባል' : 'ሁሉም አባላት'})`.slice(0, 400),
          sentByUid: userUid,
          sentByEmail: userEmail.slice(0, 200),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch {
        // log optional
      }

      setSharePayload({
        text: combined,
        phones: Array.from(new Set(phones.filter(Boolean))),
      });
      onNotify(
        delivered > 0
          ? `መልዕክቱ ለ${delivered} ተቀባዮች በቀጥታ ተልኳል!`
          : 'መልዕክቱ ተዘጋጅቷል፤ ከታች በSMS/Telegram ያጋሩ።'
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'መልዕክቱን መላክ አልተቻለም።', true);
    } finally {
      setSendingMsg(false);
    }
  };

  // ================= DETAIL VIEW =================
  if (selectedGroup) {
    const activeCount = loadingMembers ? selectedGroup.memberCount : activeGroupMemberCount;
    const leadersCount = groupMembers.filter((m) => m.status === 'active' && m.role !== 'member').length;

    return (
      <div className="space-y-5">
        <button
          type="button"
          onClick={() => {
            setSelectedGroupId(null);
            setBannerMenuOpen(false);
            setConfirmDeleteGroup(false);
          }}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#8ef0d6] hover:text-white cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          ወደ ቡድኖች ዝርዝር ተመለስ
        </button>

        {/* Hero Banner Card */}
        <section className="glass-panel rounded-[24px] overflow-hidden">
          <div className="relative bg-gradient-to-br from-[#0e5c63] via-[#13747c] to-[#1d8e8c] px-6 py-10 text-center border-b border-white/15">
            <div className="absolute top-3 right-3 flex items-center gap-1.5">
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setBannerMenuOpen((v) => !v)}
                  className="p-2 rounded-xl bg-black/20 hover:bg-black/35 text-white cursor-pointer"
                  aria-label="የቡድን አማራጮች"
                >
                  <MoreVertical className="w-4 h-4" />
                </button>
                {bannerMenuOpen && (
                  <div className="absolute right-0 mt-1.5 w-40 rounded-xl bg-[#0d2724]/95 border border-white/20 shadow-xl py-1 z-20 text-left">
                    <button
                      type="button"
                      onClick={() => openEditModal(selectedGroup)}
                      className="w-full px-3.5 py-2 text-xs text-white hover:bg-white/10 flex items-center gap-2 cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5 text-[#8ef0d6]" />
                      አስተካክል
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setBannerMenuOpen(false);
                        setConfirmDeleteGroup(true);
                      }}
                      className="w-full px-3.5 py-2 text-xs text-rose-200 hover:bg-rose-500/20 flex items-center gap-2 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      ቡድኑን ሰርዝ
                    </button>
                  </div>
                )}
              </div>
            </div>
            <h2 className="text-2xl sm:text-3xl font-bold text-white tracking-tight">
              {selectedGroup.name}
            </h2>
            <p className="text-xs text-[#c7f9ea] mt-1.5">{TYPE_LABEL_MAP[selectedGroup.type]}</p>
          </div>

          {confirmDeleteGroup && (
            <div className="px-5 py-3 bg-rose-500/20 border-b border-rose-300/35 flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs font-semibold text-rose-100">
                «{selectedGroup.name}» እና የአባላት ዝርዝሩ በቋሚነት ይሰረዙ?
              </p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmDeleteGroup(false)}
                  className="px-3 py-1.5 rounded-lg border border-white/20 text-xs text-white cursor-pointer"
                >
                  ሰርዝ
                </button>
                <button
                  type="button"
                  disabled={deletingGroup}
                  onClick={handleDeleteGroup}
                  className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold cursor-pointer disabled:opacity-60"
                >
                  {deletingGroup ? 'በመሰረዝ ላይ...' : 'አዎ፣ ሰርዝ'}
                </button>
              </div>
            </div>
          )}

          {/* Info Strip */}
          <div className="p-5 grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
            <div className="lg:col-span-4 space-y-2 text-xs">
              <p className="font-bold text-white/90 mb-2">የቡድኑ መግለጫ</p>
              <div className="flex items-center gap-3">
                <span className="text-white/60 w-28">የቡድኑ ተጠሪነት</span>
                <span className="font-semibold text-[#8ef0d6]">
                  {selectedGroup.parentGroupName || '— (ዋና ቡድን)'}
                </span>
              </div>
              <div className="flex items-center gap-3">
                <span className="text-white/60 w-28">የቡድኑ አይነት</span>
                <span className="font-semibold text-sky-200">
                  {TYPE_LABEL_MAP[selectedGroup.type]}
                </span>
              </div>
              <div className="flex items-center gap-3">
                <span className="text-white/60 w-28">የአባላት ቁጥር</span>
                <span className="font-bold text-white font-mono-num">
                  {activeCount} ({leadersCount} መሪዎች)
                </span>
              </div>
            </div>

            <div className="lg:col-span-4 lg:border-x lg:border-white/12 lg:px-5 space-y-1.5">
              <p className="text-xs font-bold text-white/90">ስለ ቡድኑ</p>
              <p className="text-xs text-white/75 leading-relaxed">
                {selectedGroup.description || 'ስለዚህ ቡድን የተጻፈ ተጨማሪ መግለጫ የለም።'}
              </p>
            </div>

            <div className="lg:col-span-4 flex flex-col gap-2">
              <button
                type="button"
                onClick={() => openMessageModal('all')}
                className="min-h-[40px] w-full px-4 py-2 rounded-xl spatial-mint-btn text-xs font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <MessageSquare className="w-4 h-4" />
                ለቡድኑ መልእክት ላክ
              </button>
              <button
                type="button"
                onClick={() => openMessageModal('leaders')}
                className="min-h-[40px] w-full px-4 py-2 rounded-xl bg-white/10 hover:bg-white/18 border border-white/20 text-white text-xs font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <Send className="w-3.5 h-3.5 text-[#8ef0d6]" />
                ለመሪዎች መልእክት ላክ
              </button>
            </div>
          </div>
        </section>

        {/* Actions Bar */}
        <div className="flex flex-wrap items-center justify-end gap-2">
          <button
            type="button"
            onClick={() => {
              setSelectedToAdd([]);
              setAddSearch('');
              setAddModalOpen(true);
            }}
            className="min-h-[40px] px-4 py-2 rounded-xl spatial-mint-btn text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <UserPlus className="w-4 h-4" />
            የቡድን አባል ጨምር
          </button>
          <button
            type="button"
            onClick={() => handleExportGroupMembers('excel')}
            className="min-h-[40px] px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/16 border border-white/20 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-[#8ef0d6]" />
            የቡድን አባላትን ዝርዝር አስወጣ (Excel)
          </button>
          <button
            type="button"
            onClick={() => handleExportGroupMembers('csv')}
            className="min-h-[40px] px-3 py-2 rounded-xl bg-white/[0.06] hover:bg-white/12 border border-white/15 text-white/85 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            CSV
          </button>
        </div>

        {/* Members Sub-tabs & Table */}
        <section className="glass-panel rounded-[24px] overflow-hidden">
          <div className="bg-gradient-to-r from-[#13747c]/80 to-[#1f9b94]/70 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-1 p-1 rounded-xl bg-black/20">
              {(
                [
                  ['active', `አባላት (${groupMembers.filter((m) => m.status === 'active').length})`],
                  ['former', `የቀድሞ አባላት (${groupMembers.filter((m) => m.status === 'former').length})`],
                  ['pending', `ታሳቢ አባላት (${groupMembers.filter((m) => m.status === 'pending').length})`],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setMemberTab(id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                    memberTab === id
                      ? 'bg-white text-[#0c2b27] shadow-sm'
                      : 'text-white/85 hover:text-white'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            <div className="relative min-w-[210px] flex-1 sm:flex-none">
              <Search className="w-3.5 h-3.5 text-white/60 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={memberSearch}
                onChange={(e) => setMemberSearch(e.target.value)}
                placeholder="አባል ይፈልጉ..."
                className="w-full pl-8 pr-3 py-2 rounded-xl bg-black/25 border border-white/25 text-white placeholder-white/60 text-xs focus:outline-none focus:border-[#8ef0d6]"
              />
            </div>
          </div>

          {loadingMembers ? (
            <p className="py-12 text-center text-xs text-white/65">የቡድን አባላትን በመጫን ላይ...</p>
          ) : filteredGroupMembers.length === 0 ? (
            <p className="py-12 text-center text-xs text-white/60">ምንም ይዘት የለም።</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-white/[0.04] border-b border-white/12 text-[#8ef0d6]">
                    <th className="py-3 px-4">ስም</th>
                    <th className="py-3 px-3">ጾታ</th>
                    <th className="py-3 px-3">ሚና</th>
                    <th className="py-3 px-3">ስልክ</th>
                    <th className="py-3 px-3">ኢሜይል</th>
                    <th className="py-3 px-4 text-right">ድርጊቶች</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/10">
                  {filteredGroupMembers.map((gm) => {
                    const rb = ROLE_BADGE_MAP[gm.role] || ROLE_BADGE_MAP.member;
                    return (
                      <tr key={gm.id} className="hover:bg-white/[0.05]">
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-2.5">
                            {gm.photoUrl ? (
                              <img
                                src={gm.photoUrl}
                                alt={gm.fullName}
                                className="w-8 h-8 rounded-full object-cover border border-white/20 shrink-0"
                              />
                            ) : (
                              <div className="w-8 h-8 rounded-full bg-[#3cc4b4]/25 border border-[#7ee8d0]/30 text-[#8ef0d6] font-bold text-xs flex items-center justify-center shrink-0">
                                {gm.fullName.charAt(0)}
                              </div>
                            )}
                            <span className="font-semibold text-white">{gm.fullName}</span>
                          </div>
                        </td>
                        <td className="py-3 px-3 text-white/75">{gm.gender || '—'}</td>
                        <td className="py-3 px-3">
                          <span
                            className={`inline-block px-2.5 py-0.5 rounded-full border text-[10.5px] font-bold ${rb.cls}`}
                          >
                            {rb.label}
                          </span>
                        </td>
                        <td className="py-3 px-3 font-mono-num text-white/80">
                          {gm.phone || '—'}
                        </td>
                        <td className="py-3 px-3 text-white/70">{gm.email || '—'}</td>
                        <td className="py-3 px-4">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => openMessageModal('single', gm)}
                              className="p-1.5 rounded-lg hover:bg-white/12 text-white/80 hover:text-[#8ef0d6] cursor-pointer"
                              title="መልዕክት ላክ"
                            >
                              <MessageSquare className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setRoleTarget(gm);
                                setRoleDraft(gm.role);
                              }}
                              className="p-1.5 rounded-lg hover:bg-white/12 text-white/80 hover:text-amber-200 cursor-pointer"
                              title="የቡድን መሪ መድብ"
                            >
                              <UserCheck className="w-3.5 h-3.5" />
                            </button>
                            {gm.status === 'active' ? (
                              <button
                                type="button"
                                onClick={() => handleChangeMemberStatus(gm, 'former')}
                                className="p-1.5 rounded-lg hover:bg-amber-500/20 text-white/70 hover:text-amber-200 cursor-pointer"
                                title="ወደ የቀድሞ አባላት አዛውር"
                              >
                                <UserMinus className="w-3.5 h-3.5" />
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => handleChangeMemberStatus(gm, 'active')}
                                className="p-1.5 rounded-lg hover:bg-emerald-500/20 text-white/70 hover:text-emerald-200 cursor-pointer"
                                title="ወደ ንቁ አባላት መልስ"
                              >
                                <RotateCcw className="w-3.5 h-3.5" />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => handleRemoveMemberForever(gm)}
                              className="p-1.5 rounded-lg hover:bg-rose-500/20 text-white/60 hover:text-rose-200 cursor-pointer"
                              title="ከቡድኑ አስወግድ"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* CREATE / EDIT GROUP MODAL */}
        {formOpen && (
          <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-md flex items-center justify-center p-4">
            <form
              onSubmit={handleSaveGroup}
              className="glass-panel rounded-[24px] max-w-md w-full overflow-hidden shadow-2xl"
            >
              <div className="bg-gradient-to-r from-[#13747c] to-[#239c96] px-5 py-3.5 flex items-center justify-between">
                <h3 className="text-sm font-bold text-white">
                  {editingGroup ? 'ቡድን አስተካክል' : 'ቡድን ፍጠር'}
                </h3>
                <button
                  type="button"
                  onClick={() => setFormOpen(false)}
                  className="text-white/80 hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="p-5 space-y-3.5">
                <div>
                  <label className="block text-xs font-semibold text-white/85 mb-1">የቡድኑ ስም *</label>
                  <input
                    type="text"
                    required
                    value={formName}
                    onChange={(e) => setFormName(e.target.value)}
                    placeholder="ምሳሌ፡ የታዳጊዎች አገልግሎት ክፍል ዘርፍ"
                    className="w-full px-3.5 py-2.5 rounded-xl ecms-input text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-white/85 mb-1">የቡድኑ ተጠሪነት</label>
                  <select
                    value={formParentId}
                    onChange={(e) => setFormParentId(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl ecms-input text-xs"
                  >
                    <option value="">None (ዋና ቡድን)</option>
                    {groups
                      .filter((g) => !editingGroup || g.id !== editingGroup.id)
                      .map((g) => (
                        <option key={g.id} value={g.id}>
                          {g.name}
                        </option>
                      ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-white/85 mb-1">የቡድኑ አይነት *</label>
                  <select
                    value={formType}
                    onChange={(e) => setFormType(e.target.value as ChurchGroupType)}
                    className="w-full px-3.5 py-2.5 rounded-xl ecms-input text-xs"
                  >
                    {CHURCH_GROUP_TYPES.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.title} — {t.englishLabel}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-white/85 mb-1">የቡድኑ መግለጫ</label>
                  <textarea
                    rows={3}
                    value={formDescription}
                    onChange={(e) => setFormDescription(e.target.value)}
                    placeholder="ስለ ቡድኑ አላማና የስብሰባ ጊዜ..."
                    className="w-full px-3.5 py-2.5 rounded-xl ecms-input text-xs"
                  />
                </div>
                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setFormOpen(false)}
                    className="px-4 py-2 rounded-xl border border-white/20 text-xs font-semibold text-white/85 hover:bg-white/10 cursor-pointer"
                  >
                    መሰረዝ
                  </button>
                  <button
                    type="submit"
                    disabled={savingGroup}
                    className="px-5 py-2 rounded-xl spatial-mint-btn text-xs font-bold disabled:opacity-60 cursor-pointer"
                  >
                    {savingGroup ? 'በማስቀመጥ ላይ...' : editingGroup ? 'አዘምን' : 'ፍጠር'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        )}

        {/* BULK ADD MEMBERS MODAL */}
        {addModalOpen && (
          <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-md flex items-center justify-center p-4">
            <div className="glass-panel rounded-[24px] max-w-lg w-full overflow-hidden shadow-2xl">
              <div className="bg-gradient-to-r from-[#13747c] to-[#239c96] px-5 py-3.5 flex items-center justify-between">
                <h3 className="text-sm font-bold text-white">አባል ይጨምሩ</h3>
                <button
                  type="button"
                  onClick={() => setAddModalOpen(false)}
                  className="text-white/80 hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="p-4 space-y-3">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-white/55 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={addSearch}
                    onChange={(e) => setAddSearch(e.target.value)}
                    placeholder="ቡድኑ ውስጥ የሚያስገቡትን አባል ይፈልጉ..."
                    className="w-full pl-9 pr-3 py-2.5 rounded-xl ecms-input text-xs"
                  />
                </div>
                <div className="max-h-72 overflow-y-auto divide-y divide-white/10 rounded-xl border border-white/12 bg-black/15">
                  {availableMembersToAdd.length === 0 ? (
                    <p className="py-8 text-center text-xs text-white/60">
                      ሊጨመሩ የሚችሉ ተጨማሪ ንቁ አባላት አልተገኙም።
                    </p>
                  ) : (
                    availableMembersToAdd.map((m) => {
                      const checked = selectedToAdd.includes(m.id);
                      return (
                        <label
                          key={m.id}
                          className={`px-3.5 py-2.5 flex items-center gap-3 cursor-pointer hover:bg-white/[0.06] ${
                            checked ? 'bg-[#3cc4b4]/15' : ''
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() =>
                              setSelectedToAdd((prev) =>
                                prev.includes(m.id) ? prev.filter((x) => x !== m.id) : [...prev, m.id]
                              )
                            }
                          />
                          {m.photoUrl ? (
                            <img
                              src={m.photoUrl}
                              alt={m.fullName}
                              className="w-8 h-8 rounded-full object-cover border border-white/20 shrink-0"
                            />
                          ) : (
                            <div className="w-8 h-8 rounded-full bg-white/12 text-[#8ef0d6] font-bold text-xs flex items-center justify-center shrink-0">
                              {m.fullName.charAt(0)}
                            </div>
                          )}
                          <div className="min-w-0 flex-1">
                            <p className="text-xs font-semibold text-white truncate">{m.fullName}</p>
                            <p className="text-[10px] text-white/55 font-mono-num truncate">
                              {m.phone} {m.zone ? `· ${m.zone}` : ''}
                            </p>
                          </div>
                        </label>
                      );
                    })
                  )}
                </div>
                <button
                  type="button"
                  disabled={addingMembers || selectedToAdd.length === 0}
                  onClick={handleBulkAddMembers}
                  className="w-full min-h-[42px] rounded-xl spatial-mint-btn text-xs font-bold disabled:opacity-50 cursor-pointer"
                >
                  {addingMembers
                    ? 'በመጨመር ላይ...'
                    : `ጨምር (Add${selectedToAdd.length > 0 ? ` ${selectedToAdd.length}` : ''})`}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ASSIGN ROLE MODAL */}
        {roleTarget && (
          <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-md flex items-center justify-center p-4">
            <div className="glass-panel rounded-[24px] max-w-sm w-full overflow-hidden shadow-2xl">
              <div className="bg-gradient-to-r from-[#13747c] to-[#239c96] px-5 py-3.5 flex items-center justify-between">
                <h3 className="text-sm font-bold text-white">የቡድን መሪ መድብ</h3>
                <button
                  type="button"
                  onClick={() => setRoleTarget(null)}
                  className="text-white/80 hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="p-5 space-y-3">
                <p className="text-xs text-white/80 font-semibold">{roleTarget.fullName}</p>
                <div className="space-y-2">
                  {CHURCH_GROUP_ROLES.map((r) => (
                    <label
                      key={r.id}
                      className={`flex items-center gap-3 px-3.5 py-2.5 rounded-xl border cursor-pointer transition-colors ${
                        roleDraft === r.id
                          ? 'bg-[#3cc4b4]/20 border-[#7ee8d0]/50 text-[#8ef0d6]'
                          : 'bg-white/[0.04] border-white/12 text-white/85 hover:bg-white/[0.08]'
                      }`}
                    >
                      <input
                        type="radio"
                        name="group-role"
                        checked={roleDraft === r.id}
                        onChange={() => setRoleDraft(r.id)}
                      />
                      <span className="text-xs font-semibold">{r.label}</span>
                    </label>
                  ))}
                </div>
                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setRoleTarget(null)}
                    className="px-4 py-2 rounded-xl border border-white/20 text-xs font-semibold text-white/80 cursor-pointer"
                  >
                    ሰርዝ
                  </button>
                  <button
                    type="button"
                    disabled={savingRole}
                    onClick={handleAssignRole}
                    className="px-5 py-2 rounded-xl spatial-mint-btn text-xs font-bold cursor-pointer disabled:opacity-60"
                  >
                    {savingRole ? 'በማስቀመጥ ላይ...' : 'አስቀምጥ'}
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* SEND GROUP / LEADERS / SINGLE MESSAGE MODAL */}
        {msgModalMode && (
          <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-md flex items-center justify-center p-4">
            <form
              onSubmit={handleSendGroupMessage}
              className="glass-panel rounded-[24px] max-w-md w-full overflow-hidden shadow-2xl"
            >
              <div className="bg-gradient-to-r from-[#13747c] to-[#239c96] px-5 py-3.5 flex items-center justify-between">
                <h3 className="text-sm font-bold text-white">
                  {msgModalMode === 'leaders'
                    ? 'ለመሪዎች መልእክት ላክ'
                    : msgModalMode === 'single' && msgSingleTarget
                    ? `መልእክት ለ${msgSingleTarget.fullName}`
                    : 'ለቡድኑ መልእክት ላክ'}
                </h3>
                <button
                  type="button"
                  onClick={() => setMsgModalMode(null)}
                  className="text-white/80 hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="p-5 space-y-3">
                <input
                  type="text"
                  value={msgSubject}
                  onChange={(e) => setMsgSubject(e.target.value)}
                  placeholder="ርዕስ"
                  className="w-full px-3.5 py-2.5 rounded-xl ecms-input text-xs"
                />
                <textarea
                  rows={4}
                  required
                  value={msgBody}
                  onChange={(e) => setMsgBody(e.target.value)}
                  placeholder="የሚላከውን መልዕክት ይጻፉ..."
                  className="w-full px-3.5 py-2.5 rounded-xl ecms-input text-xs"
                />
                {sharePayload && (
                  <div className="p-3 rounded-xl bg-[#3cc4b4]/12 border border-[#7ee8d0]/35 space-y-2">
                    <p className="text-[11px] font-bold text-[#8ef0d6] flex items-center gap-1.5">
                      <Share2 className="w-3.5 h-3.5" />
                      በስልክ SMS / Telegram / WhatsApp ያጋሩ
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      <a
                        href={`https://t.me/share/url?url=&text=${encodeURIComponent(sharePayload.text)}`}
                        target="_blank"
                        rel="noreferrer"
                        className="px-2.5 py-1 rounded-lg bg-sky-500/25 border border-sky-300/40 text-[11px] font-semibold text-sky-100"
                      >
                        Telegram
                      </a>
                      <a
                        href={`https://wa.me/?text=${encodeURIComponent(sharePayload.text)}`}
                        target="_blank"
                        rel="noreferrer"
                        className="px-2.5 py-1 rounded-lg bg-emerald-500/25 border border-emerald-300/40 text-[11px] font-semibold text-emerald-100"
                      >
                        WhatsApp
                      </a>
                      {sharePayload.phones.length > 0 && (
                        <a
                          href={`sms:${sharePayload.phones.slice(0, 15).join(',')}?body=${encodeURIComponent(sharePayload.text)}`}
                          className="px-2.5 py-1 rounded-lg bg-amber-500/25 border border-amber-300/40 text-[11px] font-semibold text-amber-100"
                        >
                          SMS ({sharePayload.phones.length})
                        </a>
                      )}
                    </div>
                  </div>
                )}
                <div className="flex justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setMsgModalMode(null)}
                    className="px-4 py-2 rounded-xl border border-white/20 text-xs font-semibold text-white/80 cursor-pointer"
                  >
                    ዝጋ
                  </button>
                  <button
                    type="submit"
                    disabled={sendingMsg}
                    className="px-5 py-2 rounded-xl spatial-mint-btn text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-60 cursor-pointer"
                  >
                    <Send className="w-3.5 h-3.5" />
                    {sendingMsg ? 'በመላክ ላይ...' : 'ላክ'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        )}
      </div>
    );
  }

  // ================= GROUP LIST VIEW =================
  return (
    <div className="space-y-5">
      {/* KPI Overview */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="glass-panel rounded-2xl p-4">
          <p className="text-[11px] text-white/65">ጠቅላላ ቡድኖች</p>
          <p className="text-2xl font-bold text-[#8ef0d6] font-mono-num mt-1">
            <AnimatedCounter value={groupTypeStats.total} duration={600} />
          </p>
        </div>
        <div className="glass-panel rounded-2xl p-4">
          <p className="text-[11px] text-white/65">Cell Group</p>
          <p className="text-2xl font-bold text-white font-mono-num mt-1">
            <AnimatedCounter value={groupTypeStats.cell_group} duration={600} />
          </p>
        </div>
        <div className="glass-panel rounded-2xl p-4">
          <p className="text-[11px] text-white/65">Ministry</p>
          <p className="text-2xl font-bold text-sky-200 font-mono-num mt-1">
            <AnimatedCounter value={groupTypeStats.ministry} duration={600} />
          </p>
        </div>
        <div className="glass-panel rounded-2xl p-4">
          <p className="text-[11px] text-white/65">Committee / Leadership</p>
          <p className="text-2xl font-bold text-[#fde68a] font-mono-num mt-1">
            <AnimatedCounter value={groupTypeStats.committee} duration={600} />
          </p>
        </div>
      </div>

      {/* Search + Create Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex-1 min-w-[220px] max-w-md">
          <Search className="w-4 h-4 text-white/55 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={groupSearch}
            onChange={(e) => setGroupSearch(e.target.value)}
            placeholder="ቡድን ይፈልጉ..."
            className="w-full pl-10 pr-4 py-2.5 rounded-xl ecms-input text-xs"
          />
        </div>
        <button
          type="button"
          onClick={() => openCreateModal('cell_group')}
          className="min-h-[42px] px-5 py-2 rounded-xl spatial-mint-btn text-xs font-bold inline-flex items-center gap-2 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          ቡድን ፍጠር
        </button>
      </div>

      <div className="rounded-xl bg-[#3cc4b4]/12 border border-[#7ee8d0]/25 px-4 py-2.5 text-xs font-semibold text-[#c7f9ea]">
        በቤተክርስቲያን ውስጥ ያሉ ሶስት የቡድን አይነቶች (Cell Group · Ministry · Committee / Leadership)
      </div>

      {loadingGroups ? (
        <div className="glass-panel rounded-[24px] py-14 text-center text-xs text-white/65">
          ቡድኖችን በመጫን ላይ...
        </div>
      ) : (
        <div className="space-y-6">
          {CHURCH_GROUP_TYPES.map((gType) => {
            const list = filteredGroups.filter((g) => g.type === gType.id);
            const isCollapsed = Boolean(collapsedTypes[gType.id]);
            return (
              <section key={gType.id} className="space-y-3">
                <button
                  type="button"
                  onClick={() =>
                    setCollapsedTypes((prev) => ({ ...prev, [gType.id]: !prev[gType.id] }))
                  }
                  className="w-full flex items-start justify-between gap-2 text-left cursor-pointer group"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="text-sm font-bold text-white">{gType.title}</h3>
                      <span className="text-xs text-[#8ef0d6] font-semibold">
                        ({gType.englishLabel})
                      </span>
                      <span className="text-[11px] font-mono-num px-2 py-0.5 rounded-full bg-white/10 text-white/80">
                        {list.length}
                      </span>
                      {isCollapsed ? (
                        <ChevronDown className="w-4 h-4 text-white/60" />
                      ) : (
                        <ChevronUp className="w-4 h-4 text-white/60" />
                      )}
                    </div>
                    <p className="text-[11px] text-white/62 mt-0.5">{gType.description}</p>
                  </div>
                </button>

                {!isCollapsed &&
                  (list.length === 0 ? (
                    <div className="glass-panel rounded-2xl p-6 flex flex-wrap items-center justify-between gap-3">
                      <p className="text-xs text-white/60">
                        በ{gType.title} ምድብ ገና የተፈጠረ ቡድን የለም።
                      </p>
                      <button
                        type="button"
                        onClick={() => openCreateModal(gType.id)}
                        className="px-3.5 py-1.5 rounded-lg border border-[#7ee8d0]/40 text-[#8ef0d6] hover:bg-[#3cc4b4]/20 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        አዲስ {gType.title} ፍጠር
                      </button>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                      {list.map((g) => (
                        <button
                          key={g.id}
                          type="button"
                          onClick={() => {
                            setSelectedGroupId(g.id);
                            setMemberTab('active');
                            setMemberSearch('');
                            setBannerMenuOpen(false);
                            setConfirmDeleteGroup(false);
                          }}
                          className="group text-left rounded-2xl overflow-hidden border border-white/15 hover:border-[#8ef0d6]/60 transition-all shadow-lg hover:-translate-y-0.5 cursor-pointer"
                        >
                          <div className="h-24 bg-gradient-to-br from-[#0e565e] via-[#14747d] to-[#1e938e] flex items-center justify-center relative">
                            <span className="text-3xl font-light text-black/40 select-none">✝</span>
                            {g.parentGroupName && (
                              <span className="absolute top-2.5 right-2.5 px-2 py-0.5 rounded-md bg-black/30 text-[10px] text-[#c7f9ea] truncate max-w-[140px]">
                                ተጠሪ፡ {g.parentGroupName}
                              </span>
                            )}
                          </div>
                          <div className="bg-[#1b8a8f]/85 group-hover:bg-[#1f9a9f]/90 px-4 py-3.5 text-white transition-colors">
                            <p className="text-sm font-bold truncate">{g.name}</p>
                            <p className="text-xs text-[#e0fbf4] font-mono-num mt-0.5 flex items-center gap-1.5">
                              <Users className="w-3.5 h-3.5" />
                              {g.memberCount || 0} አባላት
                            </p>
                          </div>
                        </button>
                      ))}
                    </div>
                  ))}
              </section>
            );
          })}
        </div>
      )}

      {/* CREATE / EDIT MODAL WHEN IN LIST VIEW */}
      {formOpen && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-md flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveGroup}
            className="glass-panel rounded-[24px] max-w-md w-full overflow-hidden shadow-2xl"
          >
            <div className="bg-gradient-to-r from-[#13747c] to-[#239c96] px-5 py-3.5 flex items-center justify-between">
              <h3 className="text-sm font-bold text-white">
                {editingGroup ? 'ቡድን አስተካክል' : 'ቡድን ፍጠር'}
              </h3>
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="text-white/80 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-white/85 mb-1">የቡድኑ ስም *</label>
                <input
                  type="text"
                  required
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  placeholder="ምሳሌ፡ የታዳጊዎች አገልግሎት ክፍል ዘርፍ"
                  className="w-full px-3.5 py-2.5 rounded-xl ecms-input text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-white/85 mb-1">የቡድኑ ተጠሪነት</label>
                <select
                  value={formParentId}
                  onChange={(e) => setFormParentId(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl ecms-input text-xs"
                >
                  <option value="">None (ዋና ቡድን)</option>
                  {groups.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-white/85 mb-1">የቡድኑ አይነት *</label>
                <select
                  value={formType}
                  onChange={(e) => setFormType(e.target.value as ChurchGroupType)}
                  className="w-full px-3.5 py-2.5 rounded-xl ecms-input text-xs"
                >
                  {CHURCH_GROUP_TYPES.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.title} — {t.englishLabel}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-white/85 mb-1">የቡድኑ መግለጫ</label>
                <textarea
                  rows={3}
                  value={formDescription}
                  onChange={(e) => setFormDescription(e.target.value)}
                  placeholder="ስለ ቡድኑ አላማና የስብሰባ ጊዜ..."
                  className="w-full px-3.5 py-2.5 rounded-xl ecms-input text-xs"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setFormOpen(false)}
                  className="px-4 py-2 rounded-xl border border-white/20 text-xs font-semibold text-white/85 hover:bg-white/10 cursor-pointer"
                >
                  መሰረዝ
                </button>
                <button
                  type="submit"
                  disabled={savingGroup}
                  className="px-5 py-2 rounded-xl spatial-mint-btn text-xs font-bold disabled:opacity-60 cursor-pointer"
                >
                  {savingGroup ? 'በማስቀመጥ ላይ...' : 'ፍጠር'}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
