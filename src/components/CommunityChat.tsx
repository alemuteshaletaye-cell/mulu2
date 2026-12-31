import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  DocumentData,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  QueryDocumentSnapshot,
  serverTimestamp,
  setDoc,
  startAfter,
  Timestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  ArrowLeft,
  Check,
  Loader2,
  Lock,
  LogOut,
  MessageCircle,
  Search,
  Send,
  Settings2,
  ShieldAlert,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { db } from '../firebase';
import { RETENTION_MS } from '../utils/retention';

interface ChatProfile {
  chatId: string;
  displayName: string;
  roleLabel: string;
  bio?: string;
  avatarUrl?: string;
  joined: boolean;
  allowDm: boolean;
  lastSeenAt?: unknown;
  createdAt?: unknown;
  updatedAt?: unknown;
}

interface GroupMessage {
  id: string;
  roomId: 'main';
  senderId: string;
  senderName: string;
  roleLabel: string;
  text: string;
  createdAt?: unknown;
}

interface ChatThread {
  id: string;
  participantIds: [string, string];
  idA: string;
  idB: string;
  nameA: string;
  nameB: string;
  lastMessage: string;
  lastSenderId: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

interface DirectMsg {
  id: string;
  threadId: string;
  senderId: string;
  senderName: string;
  text: string;
  createdAt?: unknown;
}

interface CommunityChatProps {
  open: boolean;
  onClose: () => void;
  chatId: string;
  defaultDisplayName: string;
  defaultRoleLabel: string;
  defaultAvatarUrl?: string;
  isAdmin: boolean;
  onSeenLatest?: (latestMs: number) => void;
  onNotify: (msg: string, isError?: boolean) => void;
}

const ONLINE_WINDOW_MS = 6 * 60 * 1000;
const HEARTBEAT_INTERVAL_MS = 5 * 60 * 1000; // 5 min (cuts write cost ~4x vs 75s)
const CHAT_PAGE_SIZE = 20;
const CHAT_MAX_CHARS = 500;
const RATE_LIMIT_COOLDOWN_MS = 5000; // Min 5s between messages
const RATE_LIMIT_WINDOW_MS = 60 * 1000; // Max 5 messages per minute
const RATE_LIMIT_MAX_PER_MIN = 5;
const GROUP_MESSAGE_TTL_MS = RETENTION_MS.groupChat; // 1 year
const DM_MESSAGE_TTL_MS = RETENTION_MS.directChat; // 1 year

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

function formatTime(ts: unknown): string {
  const ms = toMillis(ts);
  if (!ms) return 'አሁን';
  try {
    return new Date(ms).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
}

function makeThreadId(a: string, b: string): [string, string, string] {
  const [idA, idB] = [a, b].sort();
  return [`${idA}__${idB}`, idA, idB];
}

function getInitials(name: string): string {
  return (
    name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((p) => p.charAt(0))
      .join('')
      .toUpperCase() || 'F'
  );
}

export const CommunityChat: React.FC<CommunityChatProps> = ({
  open,
  onClose,
  chatId,
  defaultDisplayName,
  defaultRoleLabel,
  defaultAvatarUrl,
  isAdmin,
  onSeenLatest,
  onNotify,
}) => {
  const [profile, setProfile] = useState<ChatProfile | null>(null);
  const [loadingProfile, setLoadingProfile] = useState(true);
  const [permError, setPermError] = useState<string | null>(null);

  // Join / settings form state
  const [showSettings, setShowSettings] = useState(false);
  const [formName, setFormName] = useState(defaultDisplayName);
  const [formBio, setFormBio] = useState('');
  const [formAllowDm, setFormAllowDm] = useState(true);
  const [savingProfile, setSavingProfile] = useState(false);

  // Live directory & threads
  const [profiles, setProfiles] = useState<ChatProfile[]>([]);
  const [groupMessages, setGroupMessages] = useState<GroupMessage[]>([]);
  const [threadsA, setThreadsA] = useState<ChatThread[]>([]);
  const [threadsB, setThreadsB] = useState<ChatThread[]>([]);
  const [dmMessages, setDmMessages] = useState<DirectMsg[]>([]);

  // Active selection: 'group' or partner's chatId
  const [activePeerId, setActivePeerId] = useState<'group' | string>('group');
  const [mobileShowRoom, setMobileShowRoom] = useState(false);
  const [search, setSearch] = useState('');
  const [composer, setComposer] = useState('');
  const [sending, setSending] = useState(false);
  const [nowTick, setNowTick] = useState(() => Date.now());

  // Pagination state (initial 10 messages only; load older on scroll-up / click)
  const [olderGroupMsgs, setOlderGroupMsgs] = useState<GroupMessage[]>([]);
  const [groupCursor, setGroupCursor] = useState<QueryDocumentSnapshot<DocumentData> | null>(null);
  const [hasMoreGroup, setHasMoreGroup] = useState(false);
  const [loadingOlderGroup, setLoadingOlderGroup] = useState(false);

  const [olderDmMsgs, setOlderDmMsgs] = useState<DirectMsg[]>([]);
  const [dmCursor, setDmCursor] = useState<QueryDocumentSnapshot<DocumentData> | null>(null);
  const [hasMoreDm, setHasMoreDm] = useState(false);
  const [loadingOlderDm, setLoadingOlderDm] = useState(false);

  // Client-side rate limiter timestamps
  const recentSendTimesRef = useRef<number[]>([]);
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const skipNextAutoScrollRef = useRef(false);

  useEffect(() => {
    setFormName(defaultDisplayName || 'አባል');
  }, [defaultDisplayName]);

  // Keep online badges fresh every 30s while open
  useEffect(() => {
    if (!open) return;
    const t = window.setInterval(() => setNowTick(Date.now()), 30000);
    return () => window.clearInterval(t);
  }, [open]);

  // Mark messages seen up to the latest message currently loaded while chat is open
  useEffect(() => {
    if (!open || !onSeenLatest) return;
    let latest = Date.now();
    groupMessages.forEach((m) => {
      const ms = toMillis(m.createdAt);
      if (ms > latest) latest = ms;
    });
    threadsA.forEach((t) => {
      const ms = toMillis(t.updatedAt);
      if (ms > latest) latest = ms;
    });
    threadsB.forEach((t) => {
      const ms = toMillis(t.updatedAt);
      if (ms > latest) latest = ms;
    });
    onSeenLatest(latest);
  }, [open, groupMessages, threadsA, threadsB, onSeenLatest]);

  // Subscribe to own chat_profile
  useEffect(() => {
    if (!open || !chatId) return;
    setLoadingProfile(true);
    setPermError(null);

    const ref = doc(db, 'chat_profiles', chatId);
    const unsub = onSnapshot(
      ref,
      (snap) => {
        if (snap.exists()) {
          const data = snap.data() as ChatProfile;
          setProfile(data);
          setFormName(data.displayName || defaultDisplayName);
          setFormBio(data.bio || '');
          setFormAllowDm(data.allowDm !== false);
        } else {
          setProfile(null);
        }
        setLoadingProfile(false);
      },
      (err) => {
        console.warn('chat_profile snapshot error:', err);
        setLoadingProfile(false);
        const code =
          typeof err === 'object' && err !== null && 'code' in err
            ? String((err as { code?: unknown }).code || '')
            : '';
        if (code === 'permission-denied') {
          setPermError(
            'የቻት ፍቃድ ተከልክሏል። እባክዎ በአባልነት መለያዎ እንደገና ይግቡ ወይም አስተዳዳሪውን ያነጋግሩ።'
          );
        }
      }
    );

    return () => unsub();
  }, [open, chatId, defaultDisplayName]);

  const isJoined = Boolean(profile?.joined);

  // Presence heartbeat while joined & open (every 5 minutes to protect Firestore write quota)
  useEffect(() => {
    if (!open || !isJoined || !chatId) return;
    const ping = () => {
      void updateDoc(doc(db, 'chat_profiles', chatId), {
        lastSeenAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }).catch(() => {});
    };
    ping();
    const interval = window.setInterval(ping, HEARTBEAT_INTERVAL_MS);
    return () => window.clearInterval(interval);
  }, [open, isJoined, chatId]);

  // Subscribe to opted-in directory, group room, and user's 1-to-1 threads
  useEffect(() => {
    if (!open || !isJoined || !chatId) return;

    const profilesQ = query(
      collection(db, 'chat_profiles'),
      where('joined', '==', true),
      limit(100)
    );
    const unsubProfiles = onSnapshot(
      profilesQ,
      (snap) => {
        setProfiles(snap.docs.map((d) => d.data() as ChatProfile));
      },
      (err) => console.warn('chat_profiles list error:', err)
    );

    // Only stream the LATEST 10 group messages to minimize Firestore read costs
    const groupQ = query(
      collection(db, 'chat_group_messages'),
      where('roomId', '==', 'main'),
      orderBy('createdAt', 'desc'),
      limit(CHAT_PAGE_SIZE)
    );
    let fallbackUnsub: (() => void) | null = null;
    const unsubGroup = onSnapshot(
      groupQ,
      (snap) => {
        const list = snap.docs
          .map((d) => ({ ...(d.data() as Omit<GroupMessage, 'id'>), id: d.id }))
          .sort((a, b) => toMillis(a.createdAt) - toMillis(b.createdAt));
        setGroupMessages(list);
        if (snap.docs.length === CHAT_PAGE_SIZE) {
          setGroupCursor((prev) => prev || snap.docs[snap.docs.length - 1]);
          setHasMoreGroup(true);
        } else if (snap.docs.length < CHAT_PAGE_SIZE) {
          setHasMoreGroup(false);
        }
      },
      (err) => {
        console.warn('chat_group_messages indexed query fallback:', err);
        const simpleQ = query(
          collection(db, 'chat_group_messages'),
          where('roomId', '==', 'main'),
          limit(CHAT_PAGE_SIZE)
        );
        fallbackUnsub = onSnapshot(
          simpleQ,
          (snap) => {
            const list = snap.docs
              .map((d) => ({ ...(d.data() as Omit<GroupMessage, 'id'>), id: d.id }))
              .sort((a, b) => toMillis(a.createdAt) - toMillis(b.createdAt));
            setGroupMessages(list);
            setHasMoreGroup(false);
          },
          (fbErr) => console.warn('chat_group_messages fallback error:', fbErr)
        );
      }
    );

    const tAQ = query(collection(db, 'chat_threads'), where('idA', '==', chatId), limit(50));
    const unsubTA = onSnapshot(
      tAQ,
      (snap) => {
        setThreadsA(snap.docs.map((d) => ({ ...(d.data() as ChatThread), id: d.id })));
      },
      (err) => console.warn('chat_threads A error:', err)
    );

    const tBQ = query(collection(db, 'chat_threads'), where('idB', '==', chatId), limit(50));
    const unsubTB = onSnapshot(
      tBQ,
      (snap) => {
        setThreadsB(snap.docs.map((d) => ({ ...(d.data() as ChatThread), id: d.id })));
      },
      (err) => console.warn('chat_threads B error:', err)
    );

    return () => {
      unsubProfiles();
      unsubGroup();
      if (fallbackUnsub) fallbackUnsub();
      unsubTA();
      unsubTB();
    };
  }, [open, isJoined, chatId]);

  const allThreads = useMemo(() => {
    const map = new Map<string, ChatThread>();
    [...threadsA, ...threadsB].forEach((t) => map.set(t.id, t));
    return map;
  }, [threadsA, threadsB]);

  const activeThreadId = useMemo(() => {
    if (activePeerId === 'group' || !chatId) return null;
    const [tid] = makeThreadId(chatId, activePeerId);
    return tid;
  }, [activePeerId, chatId]);

  // Subscribe to active 1-to-1 thread messages (LATEST 10 only; older loaded on demand)
  useEffect(() => {
    setOlderDmMsgs([]);
    setDmCursor(null);
    setHasMoreDm(false);
    if (!open || !isJoined || !activeThreadId) {
      setDmMessages([]);
      return;
    }
    const existing = allThreads.get(activeThreadId);
    if (!existing) {
      setDmMessages([]);
      return;
    }
    const msgsQ = query(
      collection(db, 'chat_threads', activeThreadId, 'messages'),
      orderBy('createdAt', 'desc'),
      limit(CHAT_PAGE_SIZE)
    );
    const unsub = onSnapshot(
      msgsQ,
      (snap) => {
        const list = snap.docs
          .map((d) => ({ ...(d.data() as Omit<DirectMsg, 'id'>), id: d.id }))
          .sort((a, b) => toMillis(a.createdAt) - toMillis(b.createdAt));
        setDmMessages(list);
        if (snap.docs.length === CHAT_PAGE_SIZE) {
          setDmCursor((prev) => prev || snap.docs[snap.docs.length - 1]);
          setHasMoreDm(true);
        } else {
          setHasMoreDm(false);
        }
      },
      (err) => console.warn('dm messages error:', err)
    );
    return () => unsub();
  }, [open, isJoined, activeThreadId, allThreads]);

  const displayedGroupMessages = useMemo(() => {
    const map = new Map<string, GroupMessage>();
    olderGroupMsgs.forEach((m) => map.set(m.id, m));
    groupMessages.forEach((m) => map.set(m.id, m));
    return Array.from(map.values())
      .filter((m) => {
        const ms = toMillis(m.createdAt);
        return ms === 0 || nowTick - ms < GROUP_MESSAGE_TTL_MS;
      })
      .sort((a, b) => toMillis(a.createdAt) - toMillis(b.createdAt));
  }, [olderGroupMsgs, groupMessages, nowTick]);

  const displayedDmMessages = useMemo(() => {
    const map = new Map<string, DirectMsg>();
    olderDmMsgs.forEach((m) => map.set(m.id, m));
    dmMessages.forEach((m) => map.set(m.id, m));
    return Array.from(map.values())
      .filter((m) => {
        const ms = toMillis(m.createdAt);
        return ms === 0 || nowTick - ms < DM_MESSAGE_TTL_MS;
      })
      .sort((a, b) => toMillis(a.createdAt) - toMillis(b.createdAt));
  }, [olderDmMsgs, dmMessages, nowTick]);

  const loadOlderGroupMessages = async () => {
    if (!groupCursor || loadingOlderGroup) return;
    setLoadingOlderGroup(true);
    skipNextAutoScrollRef.current = true;
    try {
      const q = query(
        collection(db, 'chat_group_messages'),
        where('roomId', '==', 'main'),
        orderBy('createdAt', 'desc'),
        startAfter(groupCursor),
        limit(CHAT_PAGE_SIZE)
      );
      const snap = await getDocs(q);
      const batch = snap.docs
        .map((d) => ({ ...(d.data() as Omit<GroupMessage, 'id'>), id: d.id }))
        .sort((a, b) => toMillis(a.createdAt) - toMillis(b.createdAt));
      setOlderGroupMsgs((prev) => [...batch, ...prev]);
      if (snap.docs.length < CHAT_PAGE_SIZE) {
        setHasMoreGroup(false);
        setGroupCursor(null);
      } else {
        setGroupCursor(snap.docs[snap.docs.length - 1]);
      }
    } catch (err) {
      console.warn('loadOlderGroupMessages failed:', err);
      onNotify('የቆዩ መልዕክቶችን ማምጣት አልተቻለም።', true);
    } finally {
      setLoadingOlderGroup(false);
    }
  };

  const loadOlderDmMessages = async () => {
    if (!activeThreadId || !dmCursor || loadingOlderDm) return;
    setLoadingOlderDm(true);
    skipNextAutoScrollRef.current = true;
    try {
      const q = query(
        collection(db, 'chat_threads', activeThreadId, 'messages'),
        orderBy('createdAt', 'desc'),
        startAfter(dmCursor),
        limit(CHAT_PAGE_SIZE)
      );
      const snap = await getDocs(q);
      const batch = snap.docs
        .map((d) => ({ ...(d.data() as Omit<DirectMsg, 'id'>), id: d.id }))
        .sort((a, b) => toMillis(a.createdAt) - toMillis(b.createdAt));
      setOlderDmMsgs((prev) => [...batch, ...prev]);
      if (snap.docs.length < CHAT_PAGE_SIZE) {
        setHasMoreDm(false);
        setDmCursor(null);
      } else {
        setDmCursor(snap.docs[snap.docs.length - 1]);
      }
    } catch (err) {
      console.warn('loadOlderDmMessages failed:', err);
      onNotify('የቆዩ መልዕክቶችን ማምጣት አልተቻለም።', true);
    } finally {
      setLoadingOlderDm(false);
    }
  };

  // Scroll to bottom when new message arrives (skip when loading older history)
  useEffect(() => {
    if (!open || !isJoined) return;
    if (skipNextAutoScrollRef.current) {
      skipNextAutoScrollRef.current = false;
      return;
    }
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [open, isJoined, activePeerId, groupMessages.length, dmMessages.length]);

  const isOnline = useCallback(
    (p: ChatProfile) => {
      const ms = toMillis(p.lastSeenAt);
      return ms > 0 && nowTick - ms <= ONLINE_WINDOW_MS;
    },
    [nowTick]
  );

  const onlineCount = useMemo(
    () => profiles.filter((p) => isOnline(p)).length,
    [profiles, isOnline]
  );

  const dmContacts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return profiles
      .filter((p) => p.chatId !== chatId && p.allowDm !== false)
      .filter(
        (p) =>
          !q ||
          p.displayName.toLowerCase().includes(q) ||
          p.roleLabel.toLowerCase().includes(q)
      )
      .sort((a, b) => {
        const [tidA] = makeThreadId(chatId, a.chatId);
        const [tidB] = makeThreadId(chatId, b.chatId);
        const lastA = toMillis(allThreads.get(tidA)?.updatedAt);
        const lastB = toMillis(allThreads.get(tidB)?.updatedAt);
        if (lastA !== lastB) return lastB - lastA;
        const onA = isOnline(a) ? 1 : 0;
        const onB = isOnline(b) ? 1 : 0;
        if (onA !== onB) return onB - onA;
        return a.displayName.localeCompare(b.displayName);
      });
  }, [profiles, chatId, search, allThreads, isOnline]);

  const activePeer = useMemo(() => {
    if (activePeerId === 'group') return null;
    return profiles.find((p) => p.chatId === activePeerId) || null;
  }, [activePeerId, profiles]);

  const handleJoinOrSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = formName.trim().slice(0, 80);
    if (cleanName.length < 2) {
      onNotify('እባክዎ ቢያንስ 2 ፊደል ያለው ስም ያስገቡ።', true);
      return;
    }
    setSavingProfile(true);
    try {
      const ref = doc(db, 'chat_profiles', chatId);
      const snap = await getDoc(ref).catch(() => null);
      const payload: Record<string, unknown> = {
        chatId,
        displayName: cleanName,
        roleLabel: (defaultRoleLabel || 'አባል').slice(0, 40),
        bio: formBio.trim().slice(0, 160),
        joined: true,
        allowDm: formAllowDm,
        lastSeenAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (defaultAvatarUrl && defaultAvatarUrl.length <= 200000) {
        payload.avatarUrl = defaultAvatarUrl;
      }
      if (snap && snap.exists()) {
        await updateDoc(ref, payload);
      } else {
        await setDoc(ref, { ...payload, createdAt: serverTimestamp() });
      }
      setShowSettings(false);
      onNotify('ወደ ህብረት ቻቱ በደህና መጡ!');
    } catch (err) {
      console.warn('Join chat failed:', err);
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code?: unknown }).code || '')
          : '';
      if (code === 'permission-denied') {
        setPermError(
          'የቻት ፍቃድ ተከልክሏል። እባክዎ በአባልነት መለያዎ እንደገና ይግቡ ወይም አስተዳዳሪውን ያነጋግሩ።'
        );
      }
      onNotify('ቻቱን መቀላቀል አልተቻለም።', true);
    } finally {
      setSavingProfile(false);
    }
  };

  const handleLeaveChat = async () => {
    if (!profile) return;
    setSavingProfile(true);
    try {
      await updateDoc(doc(db, 'chat_profiles', chatId), {
        joined: false,
        allowDm: false,
        updatedAt: serverTimestamp(),
      });
      setShowSettings(false);
      setActivePeerId('group');
      onNotify('ከህብረት ቻቱ በፍቃድዎ ወጥተዋል።');
    } catch {
      onNotify('ከቻት መውጣት አልተቻለም።', true);
    } finally {
      setSavingProfile(false);
    }
  };

  const handleSend = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const text = composer.trim();
    if (!text || !profile?.joined || sending) return;
    if (text.length > CHAT_MAX_CHARS) {
      onNotify(`መልእክት ከ${CHAT_MAX_CHARS} ፊደል መብለጥ አይችልም።`, true);
      return;
    }

    // Rate limit check (cooldown 5s + max 5 messages per minute)
    const now = Date.now();
    const recent = recentSendTimesRef.current.filter((t) => now - t < RATE_LIMIT_WINDOW_MS);
    if (recent.length > 0 && now - recent[recent.length - 1] < RATE_LIMIT_COOLDOWN_MS) {
      const waitSec = Math.ceil((RATE_LIMIT_COOLDOWN_MS - (now - recent[recent.length - 1])) / 1000);
      onNotify(`እባክዎ የሚቀጥለውን መልእክት ከመላክዎ በፊት ${waitSec} ሰከንድ ይጠብቁ።`, true);
      return;
    }
    if (recent.length >= RATE_LIMIT_MAX_PER_MIN) {
      onNotify(`በደቂቃ ከ${RATE_LIMIT_MAX_PER_MIN} መልእክቶች በላይ መላክ አይቻልም። እባክዎ ትንሽ ይቆዩ።`, true);
      return;
    }

    setSending(true);
    setComposer('');
    const ttlMs = activePeerId === 'group' ? GROUP_MESSAGE_TTL_MS : DM_MESSAGE_TTL_MS;
    const expiresAt = Timestamp.fromMillis(now + ttlMs);

    try {
      if (activePeerId === 'group') {
        await addDoc(collection(db, 'chat_group_messages'), {
          roomId: 'main',
          senderId: chatId,
          senderName: profile.displayName,
          roleLabel: profile.roleLabel,
          text: text.slice(0, CHAT_MAX_CHARS),
          createdAt: serverTimestamp(),
          expiresAt,
        });
      } else {
        if (!profile.allowDm) {
          onNotify('የግል ቻት ለመላክ በቅድሚያ በቅንብር ውስጥ የግል ቻት ይፍቀዱ።', true);
          setComposer(text);
          setSending(false);
          return;
        }
        const partner = profiles.find((p) => p.chatId === activePeerId);
        if (!partner || !partner.allowDm) {
          onNotify('ይህ አባል የግል ቻት አልፈቀደም።', true);
          setComposer(text);
          setSending(false);
          return;
        }
        const [threadId, idA, idB] = makeThreadId(chatId, partner.chatId);
        const nameA = idA === chatId ? profile.displayName : partner.displayName;
        const nameB = idB === chatId ? profile.displayName : partner.displayName;
        const threadRef = doc(db, 'chat_threads', threadId);
        const snippet = text.slice(0, 240);

        if (!allThreads.has(threadId)) {
          try {
            await setDoc(threadRef, {
              id: threadId,
              participantIds: [idA, idB],
              idA,
              idB,
              nameA,
              nameB,
              lastMessage: snippet,
              lastSenderId: chatId,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          } catch {
            await updateDoc(threadRef, {
              lastMessage: snippet,
              lastSenderId: chatId,
              updatedAt: serverTimestamp(),
            });
          }
        } else {
          await updateDoc(threadRef, {
            lastMessage: snippet,
            lastSenderId: chatId,
            updatedAt: serverTimestamp(),
          });
        }

        await addDoc(collection(db, 'chat_threads', threadId, 'messages'), {
          threadId,
          senderId: chatId,
          senderName: profile.displayName,
          text: text.slice(0, CHAT_MAX_CHARS),
          createdAt: serverTimestamp(),
          expiresAt,
        });
      }
      recentSendTimesRef.current = [...recent, now];
    } catch (err) {
      console.warn('Send chat message failed:', err);
      setComposer(text);
      onNotify('መልእክቱን መላክ አልተቻለም።', true);
    } finally {
      setSending(false);
    }
  };

  const handleDeleteGroupMsg = async (msgId: string) => {
    try {
      await deleteDoc(doc(db, 'chat_group_messages', msgId));
    } catch {
      onNotify('መልእክቱን መሰረዝ አልተቻለም።', true);
    }
  };

  const handleDeleteDmMsg = async (msgId: string) => {
    if (!activeThreadId) return;
    try {
      await deleteDoc(doc(db, 'chat_threads', activeThreadId, 'messages', msgId));
    } catch {
      onNotify('መልእክቱን መሰረዝ አልተቻለም።', true);
    }
  };

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-md flex items-center justify-center p-2 sm:p-5"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-label="የህብረት ቻት"
    >
      <div className="w-full max-w-5xl h-[90vh] sm:h-[82vh] max-h-[780px] rounded-[28px] overflow-hidden border border-white/20 shadow-2xl flex flex-col bg-[#0e191a]/95 backdrop-blur-xl text-white">
        {/* Top Modal Header */}
        <div className="px-4 sm:px-5 py-3 border-b border-white/12 bg-black/25 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-full bg-[#3cc4b4]/20 border border-[#8ef0d6]/35 flex items-center justify-center shrink-0">
              <MessageCircle className="w-4 h-4 text-[#8ef0d6]" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-bold text-white truncate">
                የቦሌ አጥቢያ ህብረት ቻት
              </h2>
              <p className="text-[11px] text-[#8ef0d6]/90 truncate">
                {isJoined
                  ? `${onlineCount} አባላት መስመር ላይ · የጋራ እና 1-ለ-1`
                  : 'በራስዎ ፍቃድ የሚቀላቀሉበት የህብረት ቻት'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {isJoined && (
              <button
                type="button"
                onClick={() => setShowSettings((v) => !v)}
                className="p-2 rounded-full bg-white/10 hover:bg-white/20 text-white/90 transition-colors cursor-pointer"
                aria-label="የቻት ቅንብር"
                title="ቅንብር / ግላዊነት"
              >
                <Settings2 className="w-4 h-4" />
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-full bg-white/10 hover:bg-white/20 text-white/90 transition-colors cursor-pointer"
              aria-label="ዝጋ"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Permission Notice */}
        {permError && (
          <div className="m-4 p-4 rounded-2xl bg-rose-500/15 border border-rose-300/35 text-xs text-rose-100 flex items-start gap-2.5">
            <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-rose-300" />
            <p className="leading-relaxed">{permError}</p>
          </div>
        )}

        {/* Loading State */}
        {loadingProfile && !permError && (
          <div className="flex-1 flex flex-col items-center justify-center gap-2.5 text-white/75">
            <Loader2 className="w-7 h-7 animate-spin text-[#8ef0d6]" />
            <p className="text-xs">ቻቱ በመከፈት ላይ ነው...</p>
          </div>
        )}

        {/* OPT-IN ONBOARDING (when user hasn't voluntarily joined yet) */}
        {!loadingProfile && !permError && (!isJoined || showSettings) && (
          <div className="flex-1 overflow-y-auto flex items-center justify-center p-5">
            <form
              onSubmit={handleJoinOrSaveProfile}
              className="w-full max-w-md glass-panel rounded-[26px] p-6 space-y-4 border border-white/18"
            >
              <div className="text-center space-y-1.5">
                <div className="w-12 h-12 rounded-2xl bg-[#3cc4b4]/20 border border-[#8ef0d6]/30 mx-auto flex items-center justify-center">
                  {isJoined ? (
                    <Settings2 className="w-6 h-6 text-[#8ef0d6]" />
                  ) : (
                    <Users className="w-6 h-6 text-[#8ef0d6]" />
                  )}
                </div>
                <h3 className="text-base font-bold text-white">
                  {isJoined ? 'የቻት ግላዊነት ቅንብር' : 'በፍቃድዎ ቻቱን ይቀላቀሉ'}
                </h3>
                <p className="text-xs text-white/72 leading-relaxed">
                  {isJoined
                    ? 'የሚታየውን ስምዎን እና የግል ቻት ፈቃድዎን በማንኛውም ጊዜ መቀየር ይችላሉ።'
                    : 'ሲቀላቀሉ ከሁሉም አባላት ጋር በጋራ ማውራት፣ እንዲሁም የግል ቻት ከፈቀዱ አባላት ጋር 1-ለ-1 መወያየት ይችላሉ። በማንኛውም ጊዜ መውጣት ይችላሉ።'}
                </p>
              </div>

              <div className="space-y-3">
                <div>
                  <label className="block text-[11px] font-semibold text-white/75 mb-1">
                    በቻቱ ላይ የሚታየው ስም
                  </label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    maxLength={80}
                    value={formName}
                    onChange={(e) => setFormName(e.target.value)}
                    placeholder="ስምዎን ያስገቡ"
                    className="w-full px-3.5 py-2.5 rounded-xl ecms-input text-sm"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-white/75 mb-1">
                    አጭር መግለጫ (አማራጭ)
                  </label>
                  <input
                    type="text"
                    maxLength={160}
                    value={formBio}
                    onChange={(e) => setFormBio(e.target.value)}
                    placeholder="ምሳሌ፡ የመዝሙር አገልጋይ / የቦሌ አጥቢያ አባል"
                    className="w-full px-3.5 py-2.5 rounded-xl ecms-input text-xs"
                  />
                </div>

                <label className="flex items-start gap-2.5 p-3 rounded-xl bg-white/6 border border-white/12 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={formAllowDm}
                    onChange={(e) => setFormAllowDm(e.target.checked)}
                    className="mt-0.5"
                  />
                  <span className="text-xs leading-relaxed">
                    <strong className="text-white block">የግል 1-ለ-1 ቻት ይፈቀድልኝ</strong>
                    <span className="text-white/68">
                      ሌሎች ቻቱን የተቀላቀሉ አባላት በግል እንዲያወሩዎት ይፈቅዳል።
                    </span>
                  </span>
                </label>

                <p className="text-[11px] text-[#8ef0d6]/85 flex items-center gap-1.5">
                  <Lock className="w-3.5 h-3.5 shrink-0" />
                  ስልክዎ፣ ኢሜይልዎ እና አድራሻዎ በቻት ላይ አይታዩም።
                </p>
              </div>

              <div className="flex flex-wrap gap-2 pt-1">
                {isJoined && (
                  <button
                    type="button"
                    onClick={() => setShowSettings(false)}
                    className="min-h-[42px] px-4 py-2 rounded-full border border-white/20 text-xs font-semibold text-white/85 hover:bg-white/10 cursor-pointer"
                  >
                    ተመለስ
                  </button>
                )}
                <button
                  type="submit"
                  disabled={savingProfile}
                  className="flex-1 min-h-[42px] px-5 py-2 rounded-full spatial-mint-btn text-xs font-bold inline-flex items-center justify-center gap-1.5 disabled:opacity-60 cursor-pointer"
                >
                  <Check className="w-4 h-4" />
                  {savingProfile
                    ? 'በማስቀመጥ ላይ...'
                    : isJoined
                    ? 'ለውጦችን አስቀምጥ'
                    : 'ቻቱን ተቀላቀል'}
                </button>
              </div>

              {isJoined && (
                <button
                  type="button"
                  onClick={handleLeaveChat}
                  disabled={savingProfile}
                  className="w-full py-2 text-xs font-semibold text-rose-300 hover:text-rose-200 inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  ከቻት ውጣ (መገለጫዬን ደብቅ)
                </button>
              )}
            </form>
          </div>
        )}

        {/* TELEGRAM-STYLE SPLIT VIEW (once joined) */}
        {!loadingProfile && !permError && isJoined && !showSettings && (
          <div className="flex-1 min-h-0 flex">
            {/* LEFT SIDEBAR: Group Room + Opted-in DM Directory */}
            <aside
              className={`${
                mobileShowRoom ? 'hidden md:flex' : 'flex'
              } w-full md:w-80 border-r border-white/12 flex-col bg-black/20 shrink-0`}
            >
              <div className="p-3 border-b border-white/10">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-white/45 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="አባላትን ፈልግ..."
                    className="w-full pl-9 pr-3 py-2 rounded-full bg-white/8 border border-white/12 text-xs text-white placeholder:text-white/45 focus:outline-none focus:border-[#8ef0d6]/50"
                  />
                </div>
              </div>

              <div className="flex-1 overflow-y-auto divide-y divide-white/8">
                {/* Pinned Shared Group Chat */}
                <button
                  type="button"
                  onClick={() => {
                    setActivePeerId('group');
                    setMobileShowRoom(true);
                  }}
                  className={`w-full p-3.5 flex items-center gap-3 text-left transition-colors cursor-pointer ${
                    activePeerId === 'group' ? 'bg-[#3cc4b4]/20' : 'hover:bg-white/6'
                  }`}
                >
                  <div className="w-11 h-11 rounded-full bg-gradient-to-br from-[#3cc4b4] to-[#1B6CA8] flex items-center justify-center shrink-0 shadow">
                    <Users className="w-5 h-5 text-white" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-white truncate">
                        የጋራ ህብረት ቻት
                      </span>
                      <span className="text-[10px] text-[#8ef0d6] font-semibold shrink-0">
                        {onlineCount} ኦንላይን
                      </span>
                    </div>
                    <p className="text-[11px] text-white/65 truncate mt-0.5">
                      {groupMessages.length > 0
                        ? `${groupMessages[groupMessages.length - 1].senderName}: ${groupMessages[groupMessages.length - 1].text}`
                        : 'ሁሉም የተቀላቀሉ አባላት የሚያወሩበት'}
                    </p>
                  </div>
                </button>

                {/* Opted-in 1-to-1 DM Contacts */}
                <div className="px-3.5 py-2 text-[10px] font-bold tracking-wide text-white/50 bg-black/15">
                  የግል ቻት — 1 ለ 1 ({dmContacts.length})
                </div>

                {dmContacts.length === 0 ? (
                  <p className="p-4 text-[11px] text-white/55 text-center leading-relaxed">
                    እስካሁን የግል ቻት የፈቀደ ሌላ አባል የለም። አባላት ሲቀላቀሉ እዚህ ይታያሉ።
                  </p>
                ) : (
                  dmContacts.map((p) => {
                    const [tid] = makeThreadId(chatId, p.chatId);
                    const thread = allThreads.get(tid);
                    const online = isOnline(p);
                    const active = activePeerId === p.chatId;
                    return (
                      <button
                        key={p.chatId}
                        type="button"
                        onClick={() => {
                          setActivePeerId(p.chatId);
                          setMobileShowRoom(true);
                        }}
                        className={`w-full p-3 flex items-center gap-3 text-left transition-colors cursor-pointer ${
                          active ? 'bg-[#3cc4b4]/20' : 'hover:bg-white/6'
                        }`}
                      >
                        <div className="relative shrink-0">
                          <div className="w-10 h-10 rounded-full bg-white/12 border border-white/18 overflow-hidden flex items-center justify-center text-xs font-bold text-[#8ef0d6]">
                            {p.avatarUrl ? (
                              <img
                                src={p.avatarUrl}
                                alt={p.displayName}
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              getInitials(p.displayName)
                            )}
                          </div>
                          {online && (
                            <span
                              className="w-2.5 h-2.5 rounded-full bg-emerald-400 border-2 border-[#0e191a] absolute bottom-0 right-0"
                              title="መስመር ላይ"
                            />
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-semibold text-white truncate">
                              {p.displayName}
                            </span>
                            <span className="text-[10px] text-white/45 shrink-0">
                              {thread ? formatTime(thread.updatedAt) : p.roleLabel}
                            </span>
                          </div>
                          <p className="text-[11px] text-white/60 truncate mt-0.5">
                            {thread?.lastMessage ||
                              p.bio ||
                              (online ? 'መስመር ላይ ነው' : 'የግል ውይይት ጀምር')}
                          </p>
                        </div>
                      </button>
                    );
                  })
                )}
              </div>
            </aside>

            {/* RIGHT CONVERSATION PANE */}
            <section
              className={`${
                mobileShowRoom ? 'flex' : 'hidden md:flex'
              } flex-1 min-w-0 flex-col bg-[#0a1314]/70`}
            >
              {/* Conversation Header */}
              <div className="px-4 py-2.5 border-b border-white/12 bg-black/20 flex items-center gap-3 shrink-0">
                <button
                  type="button"
                  onClick={() => setMobileShowRoom(false)}
                  className="md:hidden p-1.5 rounded-full bg-white/10 hover:bg-white/20 text-white cursor-pointer"
                  aria-label="ተመለስ"
                >
                  <ArrowLeft className="w-4 h-4" />
                </button>
                <div className="min-w-0 flex-1">
                  <h3 className="text-xs sm:text-sm font-bold text-white truncate">
                    {activePeerId === 'group'
                      ? 'የጋራ ህብረት ቻት'
                      : activePeer?.displayName || 'የግል ቻት'}
                  </h3>
                  <p className="text-[11px] text-[#8ef0d6]/85 truncate">
                    {activePeerId === 'group'
                      ? `${profiles.length} ተሳታፊዎች · ${onlineCount} መስመር ላይ`
                      : activePeer && isOnline(activePeer)
                      ? '● አሁን መስመር ላይ'
                      : activePeer?.roleLabel || 'የግል 1-ለ-1 ውይይት'}
                  </p>
                </div>
              </div>

              {/* Messages Feed */}
              <div
                className="flex-1 overflow-y-auto px-3 sm:px-5 py-4 space-y-2.5"
                onScroll={(e) => {
                  const el = e.currentTarget;
                  if (el.scrollTop === 0) {
                    if (activePeerId === 'group' && hasMoreGroup && !loadingOlderGroup) {
                      void loadOlderGroupMessages();
                    } else if (activePeerId !== 'group' && hasMoreDm && !loadingOlderDm) {
                      void loadOlderDmMessages();
                    }
                  }
                }}
              >
                {/* Load Older Button (Pagination: 10 at a time) */}
                {activePeerId === 'group' && hasMoreGroup && (
                  <div className="flex justify-center pb-2">
                    <button
                      type="button"
                      disabled={loadingOlderGroup}
                      onClick={() => void loadOlderGroupMessages()}
                      className="px-3.5 py-1.5 rounded-full bg-white/10 hover:bg-white/20 border border-white/15 text-[11px] font-semibold text-[#8ef0d6] disabled:opacity-60 cursor-pointer"
                    >
                      {loadingOlderGroup ? 'በማምጣት ላይ...' : 'የቆዩ መልዕክቶችን አምጣ (+10)'}
                    </button>
                  </div>
                )}
                {activePeerId !== 'group' && hasMoreDm && (
                  <div className="flex justify-center pb-2">
                    <button
                      type="button"
                      disabled={loadingOlderDm}
                      onClick={() => void loadOlderDmMessages()}
                      className="px-3.5 py-1.5 rounded-full bg-white/10 hover:bg-white/20 border border-white/15 text-[11px] font-semibold text-[#8ef0d6] disabled:opacity-60 cursor-pointer"
                    >
                      {loadingOlderDm ? 'በማምጣት ላይ...' : 'የቆዩ መልዕክቶችን አምጣ (+10)'}
                    </button>
                  </div>
                )}

                {activePeerId === 'group' ? (
                  displayedGroupMessages.length === 0 ? (
                    <div className="h-full flex items-center justify-center text-center text-xs text-white/55">
                      የመጀመሪያውን መልእክት በመጻፍ ውይይቱን ይጀምሩ!
                    </div>
                  ) : (
                    displayedGroupMessages.map((m) => {
                      const mine = m.senderId === chatId;
                      return (
                        <div
                          key={m.id}
                          className={`flex ${mine ? 'justify-end' : 'justify-start'}`}
                        >
                          <div
                            className={`max-w-[82%] sm:max-w-[70%] rounded-2xl px-3.5 py-2 shadow-sm group relative ${
                              mine
                                ? 'bg-[#2a7d73] text-white rounded-br-md'
                                : 'bg-white/10 border border-white/12 text-white rounded-bl-md'
                            }`}
                          >
                            {!mine && (
                              <div className="flex items-center gap-1.5 mb-0.5">
                                <span className="text-[11px] font-bold text-[#8ef0d6]">
                                  {m.senderName}
                                </span>
                                <span className="text-[10px] text-white/50">
                                  · {m.roleLabel}
                                </span>
                              </div>
                            )}
                            <p className="text-xs sm:text-[13px] whitespace-pre-wrap break-words leading-relaxed">
                              {m.text}
                            </p>
                            <div className="flex items-center justify-end gap-2 mt-1">
                              {(mine || isAdmin) && (
                                <button
                                  type="button"
                                  onClick={() => void handleDeleteGroupMsg(m.id)}
                                  className="opacity-60 hover:opacity-100 text-rose-200 cursor-pointer"
                                  aria-label="መልእክቱን ሰርዝ"
                                  title="ሰርዝ"
                                >
                                  <Trash2 className="w-3 h-3" />
                                </button>
                              )}
                              <span className="text-[10px] text-white/60 font-mono-num">
                                {formatTime(m.createdAt)}
                              </span>
                            </div>
                          </div>
                        </div>
                      );
                    })
                  )
                ) : displayedDmMessages.length === 0 ? (
                  <div className="h-full flex items-center justify-center text-center text-xs text-white/55 px-6">
                    ከ <strong>{activePeer?.displayName}</strong> ጋር የግል 1-ለ-1 ውይይት ለመጀመር መልእክት ይጻፉ።
                  </div>
                ) : (
                  displayedDmMessages.map((m) => {
                    const mine = m.senderId === chatId;
                    return (
                      <div
                        key={m.id}
                        className={`flex ${mine ? 'justify-end' : 'justify-start'}`}
                      >
                        <div
                          className={`max-w-[82%] sm:max-w-[70%] rounded-2xl px-3.5 py-2 shadow-sm ${
                            mine
                              ? 'bg-[#2a7d73] text-white rounded-br-md'
                              : 'bg-white/10 border border-white/12 text-white rounded-bl-md'
                          }`}
                        >
                          <p className="text-xs sm:text-[13px] whitespace-pre-wrap break-words leading-relaxed">
                            {m.text}
                          </p>
                          <div className="flex items-center justify-end gap-2 mt-1">
                            {(mine || isAdmin) && (
                              <button
                                type="button"
                                onClick={() => void handleDeleteDmMsg(m.id)}
                                className="opacity-60 hover:opacity-100 text-rose-200 cursor-pointer"
                                aria-label="መልእክቱን ሰርዝ"
                                title="ሰርዝ"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            )}
                            <span className="text-[10px] text-white/60 font-mono-num">
                              {formatTime(m.createdAt)}
                            </span>
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
                <div ref={bottomRef} />
              </div>

              {/* Telegram-style Composer */}
              <form
                onSubmit={handleSend}
                className="p-2.5 sm:p-3 border-t border-white/12 bg-black/25 space-y-1 shrink-0"
              >
                <div className="flex items-end gap-2">
                  <textarea
                    rows={1}
                    maxLength={CHAT_MAX_CHARS}
                    value={composer}
                    onChange={(e) => setComposer(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.shiftKey) {
                        e.preventDefault();
                        void handleSend();
                      }
                    }}
                    placeholder={
                      activePeerId === 'group'
                        ? 'ለሁሉም መልእክት ይጻፉ (ለሰላምታና ማስታወቂያ ብቻ)...'
                        : `ለ${activePeer?.displayName || 'አባሉ'} መልእክት ይጻፉ...`
                    }
                    className="flex-1 resize-none max-h-28 px-4 py-2.5 rounded-3xl bg-white/10 border border-white/15 text-sm text-white placeholder:text-white/45 focus:outline-none focus:border-[#8ef0d6]/60"
                  />
                  <button
                    type="submit"
                    disabled={!composer.trim() || sending}
                    className="w-11 h-11 rounded-full bg-[#3cc4b4] hover:bg-[#5ed9ca] disabled:opacity-45 text-[#04211f] flex items-center justify-center shrink-0 shadow-md transition-colors cursor-pointer"
                    aria-label="ላክ"
                  >
                    <Send className="w-4 h-4" />
                  </button>
                </div>
                <div className="flex items-center justify-between px-2 text-[10px] text-white/50">
                  <span>
                    {activePeerId === 'group'
                      ? 'ከፍተኛው 5 መልእክት/ደቂቃ · የጋራ ቻት እስከ 1 ዓመት ይቆያል'
                      : 'ከፍተኛው 5 መልእክት/ደቂቃ · የግል ቻት እስከ 1 ዓመት ይቆያል'}
                  </span>
                  <span className={composer.length >= 460 ? 'text-amber-300 font-semibold' : ''}>
                    {composer.length}/{CHAT_MAX_CHARS}
                  </span>
                </div>
              </form>
            </section>
          </div>
        )}
      </div>
    </div>
  );
};
