import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, User as FirebaseUser } from 'firebase/auth';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  ClipboardList,
  Command,
  LogOut,
  Menu,
  Moon,
  Printer,
  QrCode,
  Settings,
  ShieldCheck,
  Sun,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { auth, db, googleProvider, handleFirestoreError, OperationType } from './firebase';
import {
  ALL_DEPT_IDS,
  AttendanceRecord,
  BOOTSTRAPPED_ADMIN_EMAILS,
  ChurchConfig,
  ChurchStats,
  DEFAULT_CHURCH_STATS,
  DEFAULT_DEPARTMENTS,
  DEFAULT_DEPARTMENT_SECRETS,
  DEFAULT_PASTOR_POST,
  Department,
  DepartmentMessage,
  DepartmentSecret,
  DeptId,
  DirectMessage,
  EMPTY_DEPT_STATUS,
  Member,
  MemberLoginDoc,
  MemberSession,
  PastorPost,
  PortalRoute,
  PrayerRequest,
  TitheReceipt,
  ZERO_ABSENCES,
} from './types';
import {
  deriveMemberLoginKey,
  generateMemberDocId,
  isValidUsername,
  normalizeUsername,
} from './utils/memberAuth';
import { ErrorBoundary } from './components/ErrorBoundary';
import { FgbcLogo } from './components/FgbcLogo';
import { SplashScreen } from './components/SplashScreen';
import { HomePage } from './components/HomePage';
import { BadgeModal } from './components/BadgeModal';
import { PrintableSheetModal } from './components/PrintableSheetModal';
import { CommandPalette } from './components/CommandPalette';
import { MemberPortal } from './components/MemberPortal';
import { PastorPortal } from './components/PastorPortal';
import { LeaderPortal } from './components/LeaderPortal';
import { FinancePortal } from './components/FinancePortal';
import {
  IssuedCredentialSlip,
  MembershipAdminPortal,
} from './components/MembershipAdminPortal';
import { AllAdminPortal } from './components/AllAdminPortal';

const VALID_ROUTES: PortalRoute[] = [
  'member',
  'pastor',
  'leader',
  'finance',
  'membership-admin',
  'all-admin',
];

function parseHashRoute(): PortalRoute | null {
  const raw = window.location.hash.replace(/^#\/?/, '').trim() as PortalRoute;
  return VALID_ROUTES.includes(raw) ? raw : null;
}

const sortDescByCreatedAt = <T extends { createdAt?: unknown }>(items: T[]): T[] => {
  const toMs = (ts: unknown): number => {
    if (!ts) return Date.now();
    if (
      typeof ts === 'object' &&
      ts !== null &&
      'toMillis' in ts &&
      typeof (ts as { toMillis: () => number }).toMillis === 'function'
    ) {
      return (ts as { toMillis: () => number }).toMillis();
    }
    return typeof ts === 'number' ? ts : 0;
  };
  return [...items].sort((a, b) => toMs(b.createdAt) - toMs(a.createdAt));
};

function AppContent() {
  // UI Shell State
  const [showSplash, setShowSplash] = useState(true);
  const [route, setRoute] = useState<PortalRoute>(() => parseHashRoute() || 'member');
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    try {
      return localStorage.getItem('bole-fgbc-theme') === 'dark';
    } catch {
      return false;
    }
  });
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);
  const [badgeMember, setBadgeMember] = useState<Member | null>(null);
  const [printSheetOpen, setPrintSheetOpen] = useState(false);
  const [toast, setToast] = useState<{ msg: string; isError: boolean } | null>(null);

  // Dual Authentication State:
  // 1. Firebase Auth (Google) -> Church Leadership & Office Staff ONLY
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<FirebaseUser | null>(null);
  const [signingInGoogle, setSigningInGoogle] = useState(false);
  // 2. Office-Issued Username + Password -> Members ONLY (strictly in React memory)
  const [memberSession, setMemberSession] = useState<MemberSession | null>(null);
  const [signingInMember, setSigningInMember] = useState(false);

  // Real Firestore Live State
  const [churchConfig, setChurchConfig] = useState<ChurchConfig>({
    pastorEmails: BOOTSTRAPPED_ADMIN_EMAILS,
    financeEmails: BOOTSTRAPPED_ADMIN_EMAILS,
    membershipEmails: BOOTSTRAPPED_ADMIN_EMAILS,
  });
  const [publicStats, setPublicStats] = useState<ChurchStats>(DEFAULT_CHURCH_STATS);
  const [pastorPost, setPastorPost] = useState<PastorPost>(DEFAULT_PASTOR_POST);
  const [departments, setDepartments] = useState<Department[]>(DEFAULT_DEPARTMENTS);
  const [departmentSecrets, setDepartmentSecrets] = useState<Record<DeptId, DepartmentSecret>>(
    DEFAULT_DEPARTMENT_SECRETS
  );
  const [deptMessages, setDeptMessages] = useState<Record<DeptId, DepartmentMessage[]>>({
    choir: [],
    youth: [],
    deacons: [],
    children: [],
  });
  const [currentMember, setCurrentMember] = useState<Member | null>(null);
  const [members, setMembers] = useState<Member[]>([]);
  const [directMessages, setDirectMessages] = useState<DirectMessage[]>([]);
  const [prayers, setPrayers] = useState<PrayerRequest[]>([]);
  const [receipts, setReceipts] = useState<TitheReceipt[]>([]);
  const [attendanceRecords, setAttendanceRecords] = useState<AttendanceRecord[]>([]);
  const [blockedFraudCount, setBlockedFraudCount] = useState(0);

  const lastSyncedStatsRef = useRef<string>('');
  const initialStaffRoutedRef = useRef(false);

  const showToast = useCallback((msg: string, isError = false) => {
    setToast({ msg, isError });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 3800);
    return () => window.clearTimeout(t);
  }, [toast]);

  // Sync Dark Mode class on <html>
  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
    try {
      localStorage.setItem('bole-fgbc-theme', darkMode ? 'dark' : 'light');
    } catch {
      // ignore storage failure
    }
  }, [darkMode]);

  const isAuthenticated = Boolean(user || memberSession);

  // Global Cmd+K / Ctrl+K listener
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if (isAuthenticated) setCommandOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isAuthenticated]);

  // Hash routing sync
  useEffect(() => {
    const onHashChange = () => {
      const next = parseHashRoute();
      if (next) setRoute(next);
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const navigateTo = useCallback((nextRoute: PortalRoute) => {
    setRoute(nextRoute);
    setMobileMenuOpen(false);
    window.location.hash = `#/${nextRoute}`;
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  // Firebase Auth listener (Leadership / Staff)
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setAuthReady(true);
      if (!firebaseUser) {
        initialStaffRoutedRef.current = false;
      }
    });
    return () => unsub();
  }, []);

  const userEmailLower = (user?.email || '').toLowerCase();
  const isBootstrappedAdmin = Boolean(
    user?.emailVerified && BOOTSTRAPPED_ADMIN_EMAILS.includes(userEmailLower)
  );
  const isPastor =
    isBootstrappedAdmin ||
    (Boolean(user?.emailVerified) && churchConfig.pastorEmails.includes(userEmailLower));
  const isFinance =
    isBootstrappedAdmin ||
    (Boolean(user?.emailVerified) && churchConfig.financeEmails.includes(userEmailLower));
  const isMembershipAdmin =
    isBootstrappedAdmin ||
    (Boolean(user?.emailVerified) && churchConfig.membershipEmails.includes(userEmailLower));
  const isAnyAdmin = isBootstrappedAdmin || isPastor || isFinance || isMembershipAdmin;

  // Smart default landing route for authenticated staff / members
  useEffect(() => {
    if (memberSession && !user) {
      if (route !== 'member') navigateTo('member');
      return;
    }
    if (!authReady || !user || !isAnyAdmin || initialStaffRoutedRef.current) return;

    const explicitHash = parseHashRoute();
    initialStaffRoutedRef.current = true;
    if (explicitHash && explicitHash !== 'member') {
      setRoute(explicitHash);
      return;
    }
    if (isPastor) {
      navigateTo('pastor');
    } else if (isMembershipAdmin) {
      navigateTo('membership-admin');
    } else if (isFinance) {
      navigateTo('finance');
    } else {
      navigateTo('leader');
    }
  }, [
    authReady,
    isAnyAdmin,
    isFinance,
    isMembershipAdmin,
    isPastor,
    memberSession,
    navigateTo,
    route,
    user,
  ]);

  // Seed default church content & 4 ministries on first Super Admin visit if fresh DB
  useEffect(() => {
    if (!authReady || !user || !isBootstrappedAdmin) return;
    let cancelled = false;

    async function bootstrapChurchDefaults() {
      try {
        const postRef = doc(db, 'church_content', 'pastor_post');
        const postSnap = await getDoc(postRef);
        if (!cancelled && !postSnap.exists()) {
          await setDoc(postRef, {
            ...DEFAULT_PASTOR_POST,
            updatedBy: user!.uid,
            updatedAt: serverTimestamp(),
          });
        }

        const statsRef = doc(db, 'church_stats', 'public');
        const statsSnap = await getDoc(statsRef);
        if (!cancelled && !statsSnap.exists()) {
          await setDoc(statsRef, {
            ...DEFAULT_CHURCH_STATS,
            updatedAt: serverTimestamp(),
          });
        }

        for (const dept of DEFAULT_DEPARTMENTS) {
          const dRef = doc(db, 'departments', dept.id);
          const dSnap = await getDoc(dRef);
          if (!cancelled && !dSnap.exists()) {
            await setDoc(dRef, { ...dept, updatedAt: serverTimestamp() });
          }

          const sRef = doc(db, 'department_secrets', dept.id);
          const sSnap = await getDoc(sRef);
          if (!cancelled && !sSnap.exists()) {
            await setDoc(sRef, {
              ...DEFAULT_DEPARTMENT_SECRETS[dept.id],
              updatedAt: serverTimestamp(),
            });
          }
        }
      } catch (err) {
        console.warn('Bootstrap seed skipped or handled:', err);
      }
    }

    void bootstrapChurchDefaults();
    return () => {
      cancelled = true;
    };
  }, [authReady, isBootstrappedAdmin, user]);

  // ================= PUBLIC REALTIME SUBSCRIPTIONS (HOMEPAGE LIVE PRESS & COUNTERS) =================
  useEffect(() => {
    if (!authReady) return;
    const unsubs: (() => void)[] = [];

    // 1. Live Public Church Stats for Homepage Animated Counters
    unsubs.push(
      onSnapshot(
        doc(db, 'church_stats', 'public'),
        (snap) => {
          if (snap.exists()) {
            setPublicStats({ ...DEFAULT_CHURCH_STATS, ...(snap.data() as ChurchStats) });
          }
        },
        (err) => console.warn('Public stats read skipped:', err.message)
      )
    );

    // 2. Pastor Post & Press / Programs (Publicly live on Homepage + Member Portal)
    unsubs.push(
      onSnapshot(
        doc(db, 'church_content', 'pastor_post'),
        (snap) => {
          if (snap.exists()) {
            setPastorPost({ ...DEFAULT_PASTOR_POST, ...(snap.data() as PastorPost) });
          }
        },
        (err) => handleFirestoreError(err, OperationType.GET, 'church_content/pastor_post')
      )
    );

    // 3. Public Departments Catalog (4 fixed ministry docs via get — avoids unfiltered list queries)
    DEFAULT_DEPARTMENTS.forEach((baseDept) => {
      unsubs.push(
        onSnapshot(
          doc(db, 'departments', baseDept.id),
          (snap) => {
            if (snap.exists()) {
              const updated = { ...(snap.data() as Department), id: baseDept.id };
              setDepartments((prev) => prev.map((d) => (d.id === baseDept.id ? updated : d)));
            }
          },
          (err) => handleFirestoreError(err, OperationType.GET, `departments/${baseDept.id}`)
        )
      );
    });

    return () => {
      unsubs.forEach((fn) => fn());
    };
  }, [authReady]);

  // ================= AUTHENTICATED REALTIME SUBSCRIPTIONS =================
  const activeMemberId = memberSession?.memberId || null;

  useEffect(() => {
    if (!authReady || (!user && !activeMemberId)) {
      setCurrentMember(null);
      setMembers([]);
      setDirectMessages([]);
      setPrayers([]);
      setReceipts([]);
      setAttendanceRecords([]);
      return;
    }

    const unsubs: (() => void)[] = [];

    // 1. Active Member's Own Profile + Direct Messages + Receipts (when signed in via Office Username/Password)
    if (activeMemberId) {
      unsubs.push(
        onSnapshot(
          doc(db, 'members', activeMemberId),
          (snap) => {
            if (snap.exists()) {
              const data = { ...(snap.data() as Member), id: snap.id };
              if (data.active === false) {
                setMemberSession(null);
                setCurrentMember(null);
                showToast('የአባልነት መግቢያዎ በጽህፈት ቤት ታግዷል።', true);
              } else {
                setCurrentMember(data);
              }
            } else {
              setCurrentMember(null);
            }
          },
          (err) => handleFirestoreError(err, OperationType.GET, `members/${activeMemberId}`)
        )
      );

      unsubs.push(
        onSnapshot(
          query(
            collection(db, 'members', activeMemberId, 'direct_messages'),
            where('memberId', '==', activeMemberId)
          ),
          (snap) => {
            const list: DirectMessage[] = [];
            snap.forEach((d) => list.push({ ...(d.data() as DirectMessage), id: d.id }));
            setDirectMessages(sortDescByCreatedAt(list));
          },
          (err) =>
            handleFirestoreError(
              err,
              OperationType.LIST,
              `members/${activeMemberId}/direct_messages`
            )
        )
      );

      unsubs.push(
        onSnapshot(
          query(collection(db, 'receipts'), where('ownerUid', '==', activeMemberId), limit(50)),
          (snap) => {
            const list: TitheReceipt[] = [];
            snap.forEach((d) => list.push({ ...(d.data() as TitheReceipt), id: d.id }));
            setReceipts(sortDescByCreatedAt(list));
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'receipts')
        )
      );
    }

    // 2. Prayers (Admins see all; Members see public prayer wall)
    if (isAnyAdmin) {
      unsubs.push(
        onSnapshot(
          query(collection(db, 'prayers'), orderBy('createdAt', 'desc')),
          (snap) => {
            const list: PrayerRequest[] = [];
            snap.forEach((d) => list.push({ ...(d.data() as PrayerRequest), id: d.id }));
            setPrayers(list);
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'prayers')
        )
      );
    } else {
      unsubs.push(
        onSnapshot(
          query(collection(db, 'prayers'), where('visibility', '==', 'public')),
          (snap) => {
            const list: PrayerRequest[] = [];
            snap.forEach((d) => list.push({ ...(d.data() as PrayerRequest), id: d.id }));
            setPrayers(sortDescByCreatedAt(list));
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'prayers')
        )
      );
    }

    // 3. Admin-only collections
    if (isAnyAdmin) {
      unsubs.push(
        onSnapshot(
          doc(db, 'church_config', 'main'),
          (snap) => {
            if (snap.exists()) {
              setChurchConfig((prev) => ({ ...prev, ...(snap.data() as ChurchConfig) }));
            }
          },
          (err) => handleFirestoreError(err, OperationType.GET, 'church_config/main')
        )
      );

      unsubs.push(
        onSnapshot(
          collection(db, 'department_secrets'),
          (snap) => {
            const next = { ...DEFAULT_DEPARTMENT_SECRETS };
            snap.forEach((d) => {
              next[d.id as DeptId] = {
                ...(d.data() as DepartmentSecret),
                deptId: d.id as DeptId,
              };
            });
            setDepartmentSecrets(next);
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'department_secrets')
        )
      );

      unsubs.push(
        onSnapshot(
          query(collection(db, 'members'), orderBy('createdAt', 'desc')),
          (snap) => {
            const list: Member[] = [];
            snap.forEach((d) => list.push({ ...(d.data() as Member), id: d.id }));
            setMembers(list);
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'members')
        )
      );

      unsubs.push(
        onSnapshot(
          query(collection(db, 'receipts'), orderBy('createdAt', 'desc')),
          (snap) => {
            const list: TitheReceipt[] = [];
            snap.forEach((d) => list.push({ ...(d.data() as TitheReceipt), id: d.id }));
            setReceipts(list);
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'receipts')
        )
      );

      unsubs.push(
        onSnapshot(
          query(collection(db, 'attendance'), orderBy('createdAt', 'desc')),
          (snap) => {
            const list: AttendanceRecord[] = [];
            snap.forEach((d) => list.push({ ...(d.data() as AttendanceRecord), id: d.id }));
            setAttendanceRecords(list);
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'attendance')
        )
      );
    }

    return () => {
      unsubs.forEach((fn) => fn());
    };
  }, [activeMemberId, authReady, isAnyAdmin, showToast, user]);

  // Auto-sync real live numbers into church_stats/public whenever Admin observes updated collections
  useEffect(() => {
    if (!isAnyAdmin || !user) return;
    const verifiedReceiptsCount = receipts.filter((r) => r.status === 'verified').length;
    const payload = {
      memberCount: members.length,
      departmentCount: departments.length,
      prayerCount: prayers.length,
      attendanceCount: attendanceRecords.length,
      verifiedReceiptsCount,
    };
    const sig = JSON.stringify(payload);
    if (sig === lastSyncedStatsRef.current) return;
    lastSyncedStatsRef.current = sig;

    setDoc(doc(db, 'church_stats', 'public'), {
      ...payload,
      updatedAt: serverTimestamp(),
    }).catch((err) => console.warn('Stats sync skipped:', err));
  }, [attendanceRecords.length, departments.length, isAnyAdmin, members.length, prayers.length, receipts, user]);

  // Subscribe ONLY to department messages where the member is approved (or Admin)
  const approvedDeptKey = useMemo(() => {
    if (!isAuthenticated) return '';
    if (isAnyAdmin) return ALL_DEPT_IDS.join(',');
    return ALL_DEPT_IDS.filter((id) => currentMember?.deptStatus?.[id] === 'approved').join(',');
  }, [currentMember?.deptStatus, isAnyAdmin, isAuthenticated]);

  useEffect(() => {
    if (!authReady || !isAuthenticated || !approvedDeptKey) return;
    const deptIds = approvedDeptKey.split(',').filter(Boolean) as DeptId[];
    const unsubs = deptIds.map((deptId) =>
      onSnapshot(
        query(collection(db, 'departments', deptId, 'messages'), where('deptId', '==', deptId)),
        (snap) => {
          const list: DepartmentMessage[] = [];
          snap.forEach((d) => list.push({ ...(d.data() as DepartmentMessage), id: d.id }));
          setDeptMessages((prev) => ({ ...prev, [deptId]: sortDescByCreatedAt(list) }));
        },
        (err) => handleFirestoreError(err, OperationType.LIST, `departments/${deptId}/messages`)
      )
    );
    return () => {
      unsubs.forEach((fn) => fn());
    };
  }, [approvedDeptKey, authReady, isAuthenticated]);

  // ================= AUTH HANDLERS =================
  const handleMemberLogin = async (rawUsername: string, rawPassword: string) => {
    const cleanUser = normalizeUsername(rawUsername);
    if (!isValidUsername(cleanUser) || rawPassword.length < 4) {
      showToast('የተሳሳተ የተጠቃሚ ስም ወይም የይለፍ ቃል ነው።', true);
      return;
    }
    setSigningInMember(true);
    try {
      const loginKey = await deriveMemberLoginKey(cleanUser, rawPassword);
      const loginSnap = await getDoc(doc(db, 'member_logins', loginKey));
      if (!loginSnap.exists()) {
        showToast('የተጠቃሚ ስም ወይም የይለፍ ቃል አልተዛመደም፤ እባክዎ ደግመው ይሞክሩ።', true);
        return;
      }
      const loginData = loginSnap.data() as MemberLoginDoc;
      if (!loginData.active || loginData.username !== cleanUser) {
        showToast('ይህ የአባልነት መግቢያ ንቁ አይደለም፤ እባክዎ ጽህፈት ቤቱን ያነጋግሩ።', true);
        return;
      }

      // Sign out any lingering Google staff session so member stays cleanly scoped to Member Portal
      if (user) {
        await signOut(auth);
      }

      setMemberSession({
        memberId: loginData.memberId,
        username: loginData.username,
        badgeCode: loginData.badgeCode,
        loginKey,
      });
      navigateTo('member');
      showToast(`እንኳን ደህና መጡ @${loginData.username}!`);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'መግባት አልተቻለም።';
      showToast(`የመግቢያ ስህተት፡ ${message}`, true);
    } finally {
      setSigningInMember(false);
    }
  };

  const handleGoogleStaffSignIn = async () => {
    setSigningInGoogle(true);
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      const email = (cred.user.email || '').toLowerCase();
      const allowed =
        BOOTSTRAPPED_ADMIN_EMAILS.includes(email) ||
        churchConfig.pastorEmails.includes(email) ||
        churchConfig.financeEmails.includes(email) ||
        churchConfig.membershipEmails.includes(email);

      if (!allowed) {
        await signOut(auth);
        showToast(
          'ይህ ኢሜይል ለአመራር/ጽህፈት ቤት አልተመዘገበም። አባላት በጽህፈት ቤት በተሰጣቸው Username እና Password ይግቡ።',
          true
        );
        return;
      }

      setMemberSession(null);
      showToast('በተፈቀደ የአመራር Google አካውንት ገብተዋል!');
    } catch (err) {
      const message = err instanceof Error ? err.message : 'መግባት አልተቻለም።';
      if (!message.includes('popup-closed-by-user')) {
        showToast(`የመግቢያ ስህተት፡ ${message}`, true);
      }
    } finally {
      setSigningInGoogle(false);
    }
  };

  const handleSignOut = async () => {
    setMemberSession(null);
    setCurrentMember(null);
    if (user) {
      await signOut(auth);
    }
    showToast('ከሲስተሙ ወጥተዋል።');
    window.location.hash = '';
    setRoute('member');
  };

  // ================= FIRESTORE MUTATION HANDLERS =================
  const handleRequestJoinDept = async (deptId: DeptId) => {
    if (!currentMember) return;
    const nextStatus = { ...currentMember.deptStatus, [deptId]: 'pending' as const };
    try {
      await updateDoc(doc(db, 'members', currentMember.id), {
        deptStatus: nextStatus,
        updatedAt: serverTimestamp(),
      });
      showToast('የመቀላቀል ጥያቄዎ ለህብረቱ መሪ ተልኳል።');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `members/${currentMember.id}`);
    }
  };

  const handleSubmitTithe = async (payload: {
    type: TitheReceipt['type'];
    amount: number;
    ref: string;
  }) => {
    if (!currentMember) return;
    const receiptPath = `receipts/${payload.ref}`;
    try {
      await setDoc(doc(db, 'receipts', payload.ref), {
        ownerUid: currentMember.id,
        memberId: currentMember.id,
        memberName: currentMember.fullName,
        phone: currentMember.phone,
        method: payload.ref.startsWith('FT') ? 'CBE Mobile' : 'Telebirr',
        type: payload.type,
        amount: payload.amount,
        ref: payload.ref,
        status: 'pending',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      showToast('ደረሰኝዎ በተሳካ ሁኔታ ወደ ፋይናንስ ክፍል ተልኳል!');
    } catch (err) {
      if (err instanceof Error && err.message.toLowerCase().includes('permission')) {
        setBlockedFraudCount((c) => c + 1);
        showToast(
          `ማስጠንቀቂያ! የትራንዛክሽን ቁጥር (${payload.ref}) ቀድሞ ተመዝግቧል ወይም አልተፈቀደም።`,
          true
        );
        return;
      }
      handleFirestoreError(err, OperationType.CREATE, receiptPath);
    }
  };

  const handleSubmitPrayer = async (payload: {
    text: string;
    visibility: 'public' | 'pastor';
    isAnonymous: boolean;
  }) => {
    const authorUid = currentMember?.id || user?.uid;
    if (!authorUid) return;
    const memberDepts = ALL_DEPT_IDS.filter(
      (id) =>
        currentMember?.deptStatus?.[id] === 'approved' ||
        currentMember?.deptStatus?.[id] === 'pending'
    );
    try {
      await addDoc(collection(db, 'prayers'), {
        authorUid,
        sender: payload.isAnonymous
          ? 'ስሜ አይጠቀስ'
          : currentMember?.fullName || user?.displayName || 'ምዕመን',
        isAnonymous: payload.isAnonymous,
        memberDepts,
        text: payload.text,
        visibility: payload.visibility,
        amenCount: 1,
        prayed: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      showToast(
        payload.visibility === 'public'
          ? 'የጸሎት ርዕስዎ ለሁሉም ምዕመናን ተጋርቷል!'
          : 'የጸሎት ርዕስዎ በሚስጥር ለመጋቢው ተልኳል።'
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'prayers');
    }
  };

  const handleJoinPrayer = async (prayer: PrayerRequest) => {
    try {
      await updateDoc(doc(db, 'prayers', prayer.id), {
        amenCount: Number(prayer.amenCount || 1) + 1,
        updatedAt: serverTimestamp(),
      });
      showToast('አሜን! አብረው ስለጸለዩ እግዚአብሔር ይባርክዎ።');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `prayers/${prayer.id}`);
    }
  };

  const handleMarkDirectMessageRead = async (msgId: string) => {
    if (!currentMember) return;
    try {
      await updateDoc(doc(db, 'members', currentMember.id, 'direct_messages', msgId), {
        read: true,
      });
    } catch (err) {
      handleFirestoreError(
        err,
        OperationType.UPDATE,
        `members/${currentMember.id}/direct_messages/${msgId}`
      );
    }
  };

  const handlePublishPastorPost = async (post: Omit<PastorPost, 'updatedBy' | 'updatedAt'>) => {
    if (!user) return;
    try {
      await setDoc(doc(db, 'church_content', 'pastor_post'), {
        ...post,
        updatedBy: user.uid,
        updatedAt: serverTimestamp(),
      });
      showToast('የመጋቢው የዕለት መልዕክት፣ ፕረስ እና ፕሮግራሞች ለሁሉም ተሰራጭተዋል!');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'church_content/pastor_post');
    }
  };

  const handleUpdateDepartmentControl = async (
    deptId: DeptId,
    leader: string,
    leaderEmail: string,
    accessCode: string
  ) => {
    const dept = departments.find((d) => d.id === deptId);
    if (!dept) return;
    try {
      await setDoc(
        doc(db, 'departments', deptId),
        {
          id: deptId,
          name: dept.name,
          leader: leader.trim() || dept.leader,
          description: dept.description || '',
          schedule: dept.schedule || '',
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );

      await setDoc(doc(db, 'department_secrets', deptId), {
        deptId,
        leaderEmail: leaderEmail.trim().toLowerCase() || `${deptId}@bolefgbc.org`,
        accessCode: accessCode.trim().toUpperCase() || 'PIN-101',
        updatedAt: serverTimestamp(),
      });
      showToast(`የ${dept.name} መሪ መረጃ እና ኮድ (${accessCode.toUpperCase()}) ተዘምኗል!`);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `departments/${deptId}`);
    }
  };

  const handleTogglePrayerPrayed = async (prayer: PrayerRequest) => {
    try {
      await updateDoc(doc(db, 'prayers', prayer.id), {
        prayed: !prayer.prayed,
        updatedAt: serverTimestamp(),
      });
      showToast('የጸሎት ሁኔታ ተዘምኗል።');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `prayers/${prayer.id}`);
    }
  };

  const handleSendDirectMessage = async (member: Member, text: string) => {
    if (!user) return;
    try {
      await addDoc(collection(db, 'members', member.id, 'direct_messages'), {
        memberId: member.id,
        senderUid: user.uid,
        senderName: 'ዋና መጋቢ (Senior Pastor)',
        text,
        read: false,
        createdAt: serverTimestamp(),
      });
      showToast(`ቀጥታ የእረኝነት መልዕክት ለ ${member.fullName} ተልኳል!`);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `members/${member.id}/direct_messages`);
    }
  };

  const handleDecideMemberJoin = async (
    member: Member,
    deptId: DeptId,
    decision: 'approved' | 'none'
  ) => {
    try {
      await updateDoc(doc(db, 'members', member.id), {
        deptStatus: { ...member.deptStatus, [deptId]: decision },
        updatedAt: serverTimestamp(),
      });
      showToast(
        decision === 'approved'
          ? `የ${member.fullName} የህብረት ጥያቄ ጸድቋል!`
          : `የ${member.fullName} ጥያቄ ውድቅ ተደርጓል።`
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `members/${member.id}`);
    }
  };

  const handleSendDepartmentMessage = async (
    deptId: DeptId,
    title: string,
    eventTime: string,
    body: string
  ) => {
    if (!user) return;
    const dept = departments.find((d) => d.id === deptId);
    try {
      const payload: Record<string, unknown> = {
        deptId,
        title,
        body,
        authorUid: user.uid,
        authorName: dept?.leader || user.displayName || 'የህብረት መሪ',
        createdAt: serverTimestamp(),
      };
      if (eventTime) payload.eventTime = eventTime;
      await addDoc(collection(db, 'departments', deptId, 'messages'), payload);
      showToast(`መልዕክቱ ለተፈቀደላቸው የ${dept?.name || deptId} አባላት ተልኳል!`);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `departments/${deptId}/messages`);
    }
  };

  const handleSaveAttendance = async (
    deptId: DeptId,
    eventName: string,
    eventDate: string,
    presentMemberIds: string[],
    absentMembers: Member[]
  ) => {
    if (!user) return;
    try {
      for (const m of absentMembers) {
        const nextAbsences = {
          ...m.absences,
          [deptId]: Number(m.absences?.[deptId] || 0) + 1,
        };
        await updateDoc(doc(db, 'members', m.id), {
          absences: nextAbsences,
          updatedAt: serverTimestamp(),
        });
      }

      await addDoc(collection(db, 'attendance'), {
        deptId,
        eventName,
        eventDate,
        presentCount: presentMemberIds.length,
        absentCount: absentMembers.length,
        recordedByUid: user.uid,
        createdAt: serverTimestamp(),
      });

      showToast(
        `የ"${eventName}" መገኘት ተመዝግቧል! (የተገኙ፡ ${presentMemberIds.length}፣ የቀሩ፡ ${absentMembers.length})`
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'attendance');
    }
  };

  const handleUpdateReceiptStatus = async (
    receipt: TitheReceipt,
    status: 'verified' | 'flagged'
  ) => {
    try {
      await updateDoc(doc(db, 'receipts', receipt.id), {
        status,
        updatedAt: serverTimestamp(),
      });
      showToast(
        status === 'verified'
          ? `ደረሰኝ (${receipt.ref}) በፋይናንስ ተረጋግጧል!`
          : `ደረሰኝ (${receipt.ref}) ችግር እንዳለበት ምልክት ተደርጎበታል።`
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `receipts/${receipt.id}`);
    }
  };

  // Office registers a new member AND creates PBKDF2-derived username/password credentials
  const handleRegisterOfficeMember = async (payload: {
    fullName: string;
    phone: string;
    address: string;
    deptId: DeptId | '';
    username: string;
    password: string;
  }): Promise<IssuedCredentialSlip | null> => {
    if (!user) return null;
    const memberId = generateMemberDocId();
    const badgeCode = `FGBC-OFF-${Math.floor(1000 + Math.random() * 9000)}`;
    const deptStatus = { ...EMPTY_DEPT_STATUS };
    if (payload.deptId) deptStatus[payload.deptId] = 'approved';

    try {
      const loginKey = await deriveMemberLoginKey(payload.username, payload.password);

      await setDoc(doc(db, 'members', memberId), {
        id: memberId,
        badgeCode,
        ownerUid: user.uid,
        fullName: payload.fullName,
        phone: payload.phone,
        address: payload.address,
        username: payload.username,
        active: true,
        hasCredentials: true,
        registrationType: 'Office (ጽህፈት ቤት)',
        deptStatus,
        absences: { ...ZERO_ABSENCES },
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      await setDoc(doc(db, 'member_logins', loginKey), {
        memberId,
        username: payload.username,
        badgeCode,
        active: true,
        issuedByUid: user.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      await setDoc(doc(db, 'member_auth_index', memberId), {
        memberId,
        username: payload.username,
        loginKey,
        updatedAt: serverTimestamp(),
      });

      showToast(`${payload.fullName} (@${payload.username}) ተመዝግበዋል!`);
      return {
        fullName: payload.fullName,
        badgeCode,
        username: payload.username,
        password: payload.password,
      };
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `members/${memberId}`);
      return null;
    }
  };

  // Office issues or resets credentials for an existing member (revoking old loginKey cleanly)
  const handleResetMemberCredentials = async (
    member: Member,
    username: string,
    password: string
  ): Promise<IssuedCredentialSlip | null> => {
    if (!user) return null;
    try {
      const idxRef = doc(db, 'member_auth_index', member.id);
      const idxSnap = await getDoc(idxRef);
      const newLoginKey = await deriveMemberLoginKey(username, password);

      if (idxSnap.exists()) {
        const oldKey = (idxSnap.data() as { loginKey?: string }).loginKey;
        if (oldKey) {
          await deleteDoc(doc(db, 'member_logins', oldKey)).catch(() => {});
        }
      }

      await setDoc(doc(db, 'member_logins', newLoginKey), {
        memberId: member.id,
        username,
        badgeCode: member.badgeCode,
        active: true,
        issuedByUid: user.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      await setDoc(idxRef, {
        memberId: member.id,
        username,
        loginKey: newLoginKey,
        updatedAt: serverTimestamp(),
      });

      await updateDoc(doc(db, 'members', member.id), {
        username,
        active: true,
        hasCredentials: true,
        updatedAt: serverTimestamp(),
      });

      showToast(`የ${member.fullName} የመግቢያ መረጃ (@${username}) ታድሷል!`);
      return {
        fullName: member.fullName,
        badgeCode: member.badgeCode,
        username,
        password,
      };
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `members/${member.id}`);
      return null;
    }
  };

  const handleSaveChurchConfig = async (config: Omit<ChurchConfig, 'updatedAt'>) => {
    try {
      await setDoc(doc(db, 'church_config', 'main'), {
        ...config,
        updatedAt: serverTimestamp(),
      });
      showToast('የተፈቀዱ ኢሜይሎች በተሳካ ሁኔታ ተቀምጠዋል!');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'church_config/main');
    }
  };

  // ================= STRICT PASTOR-ONLY PORTAL VISIBILITY =================
  // Per user instruction: The 5 portal tabs (ምዕመናን, መጋቢ, ህብረት መሪ, ፋይናንስ, ጽህፈት ቤት)
  // appear EXCLUSIVELY on the Pastor's page (`route === 'pastor'`), NEVER on other pages!
  const showPastorPortalLinks = route === 'pastor' && isPastor;

  const pastorPortalNavItems = useMemo(() => {
    if (!showPastorPortalLinks) return [];
    const items: { id: PortalRoute; label: string; icon: React.ReactNode; visible: boolean }[] = [
      { id: 'member', label: 'ምዕመናን', icon: <BookOpen className="w-4 h-4" />, visible: true },
      { id: 'pastor', label: 'መጋቢ', icon: <ShieldCheck className="w-4 h-4" />, visible: true },
      { id: 'leader', label: 'ህብረት መሪ', icon: <Users className="w-4 h-4" />, visible: true },
      { id: 'finance', label: 'ፋይናንስ', icon: <Wallet className="w-4 h-4" />, visible: true },
      {
        id: 'membership-admin',
        label: 'ጽህፈት ቤት',
        icon: <ClipboardList className="w-4 h-4" />,
        visible: true,
      },
      {
        id: 'all-admin',
        label: 'መቆጣጠሪያ',
        icon: <Settings className="w-4 h-4" />,
        visible: isBootstrappedAdmin,
      },
    ];
    return items.filter((item) => item.visible);
  }, [isBootstrappedAdmin, showPastorPortalLinks]);

  const publicPrayers = useMemo(
    () => prayers.filter((p) => p.visibility !== 'pastor'),
    [prayers]
  );

  const myReceipts = useMemo(() => {
    if (!currentMember) return [];
    return receipts.filter((r) => r.ownerUid === currentMember.id || r.memberId === currentMember.id);
  }, [currentMember, receipts]);

  const homeStats = useMemo<ChurchStats>(() => {
    if (isAnyAdmin) {
      return {
        memberCount: members.length,
        departmentCount: departments.length,
        prayerCount: prayers.length,
        attendanceCount: attendanceRecords.length,
        verifiedReceiptsCount: receipts.filter((r) => r.status === 'verified').length,
      };
    }
    return {
      ...publicStats,
      departmentCount: Math.max(publicStats.departmentCount, departments.length),
    };
  }, [attendanceRecords.length, departments.length, isAnyAdmin, members.length, prayers.length, publicStats, receipts]);

  if (!authReady) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950">
        <FgbcLogo size={56} animated />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col">
      <SplashScreen visible={showSplash} onFinish={() => setShowSplash(false)} />

      {/* CLEAN 3-ZONE TOP BAR CONTRACT */}
      <header className="sticky top-0 z-40 bg-white/90 dark:bg-slate-900/90 backdrop-blur-xl border-b border-slate-200/80 dark:border-slate-800/80">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single-line Brand Wordmark */}
          <a
            href={isAuthenticated ? `#/${route}` : '#/'}
            onClick={(e) => {
              e.preventDefault();
              if (isPastor) navigateTo('pastor');
              else if (memberSession) navigateTo('member');
            }}
            className="flex items-center gap-2.5 text-base font-bold tracking-tight text-[#003B6F] dark:text-white whitespace-nowrap shrink-0"
          >
            <FgbcLogo size={32} />
            <span>የቦሌ ሙሉወንጌል</span>
          </a>

          {/* Zone 2: Portal Navigation Links — STRICTLY ON PASTOR PAGE ONLY */}
          {showPastorPortalLinks ? (
            <nav
              className="hidden md:flex items-center gap-6 text-sm font-medium"
              aria-label="ዋና ማውጫ"
            >
              {pastorPortalNavItems.slice(0, 5).map((item) => {
                const active = route === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => navigateTo(item.id)}
                    className={`py-1 transition-colors whitespace-nowrap shrink-0 border-b-2 ${
                      active
                        ? 'text-[#0066B3] dark:text-blue-400 border-[#0066B3] dark:border-blue-400 font-semibold'
                        : 'text-slate-600 dark:text-slate-400 border-transparent hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </nav>
          ) : (
            <div className="hidden md:block text-xs font-medium text-slate-500 dark:text-slate-400 whitespace-nowrap">
              {!isAuthenticated && 'የኢትዮጵያ ሙሉወንጌል አማኞች ቤተክርስቲያን · የቦሌ አጥብያ'}
              {isAuthenticated && route === 'member' && 'የምዕመናን ዲጂታል ህብረት'}
              {isAuthenticated && route === 'leader' && 'የህብረት መሪዎች ፖርታል'}
              {isAuthenticated && route === 'finance' && 'የፋይናንስ እና አስራት ማረጋገጫ'}
              {isAuthenticated && route === 'membership-admin' && 'የአባላት መዝገብ እና ጽህፈት ቤት'}
              {isAuthenticated && route === 'all-admin' && 'የሲስተም መቆጣጠሪያ'}
            </div>
          )}

          {/* Zone 3: Single Primary Action */}
          <div className="flex items-center gap-3 shrink-0">
            {isAuthenticated ? (
              <>
                <button
                  type="button"
                  onClick={() => setCommandOpen(true)}
                  className="hidden sm:inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
                >
                  <Command className="w-3.5 h-3.5" />
                  <span>ፈልግ</span>
                  <kbd className="font-mono-num text-[10px] text-slate-400">⌘K</kbd>
                </button>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen((v) => !v)}
                  className="md:hidden p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                  aria-label="ማውጫ ክፈት"
                >
                  {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => {
                  const el = document.getElementById('member-username');
                  el?.focus();
                  el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                }}
                className="px-4 py-2 rounded-lg bg-[#0066B3] hover:bg-[#003B6F] text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
              >
                የአባላት መግቢያ
              </button>
            )}
          </div>
        </div>

        {/* Mobile Drawer Nav */}
        {isAuthenticated && mobileMenuOpen && (
          <div className="md:hidden border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-3 space-y-1">
            {showPastorPortalLinks &&
              pastorPortalNavItems.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => navigateTo(item.id)}
                  className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium ${
                    route === item.id
                      ? 'bg-blue-50 dark:bg-blue-950/60 text-[#0066B3] dark:text-blue-300 font-semibold'
                      : 'text-slate-700 dark:text-slate-300'
                  }`}
                >
                  {item.icon}
                  <span>{item.label}</span>
                </button>
              ))}

            {!showPastorPortalLinks && isPastor && (
              <button
                type="button"
                onClick={() => navigateTo('pastor')}
                className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-sm font-semibold text-[#0066B3] dark:text-blue-400"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>ወደ መጋቢ ገጽ ተመለስ</span>
              </button>
            )}

            <div className="pt-2 mt-2 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setDarkMode((d) => !d)}
                className="px-3 py-2 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 inline-flex items-center gap-2"
              >
                {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
                {darkMode ? 'ብርሃን ገጽታ' : 'ጨለማ ገጽታ'}
              </button>
              <button
                type="button"
                onClick={handleSignOut}
                className="px-3 py-2 rounded-lg text-xs font-semibold text-rose-600 dark:text-rose-400 inline-flex items-center gap-1.5"
              >
                <LogOut className="w-3.5 h-3.5" />
                ውጣ
              </button>
            </div>
          </div>
        )}
      </header>

      {/* MAIN CONTENT VIEWPORT */}
      {!isAuthenticated ? (
        <HomePage
          stats={homeStats}
          pastorPost={pastorPost}
          departments={departments}
          darkMode={darkMode}
          signingInGoogle={signingInGoogle}
          signingInMember={signingInMember}
          onToggleDark={() => setDarkMode((d) => !d)}
          onMemberLogin={handleMemberLogin}
          onGoogleStaffSignIn={handleGoogleStaffSignIn}
        />
      ) : (
        <div className="flex-1 max-w-[1440px] w-full mx-auto flex">
          {/* DESKTOP WORKSPACE SIDEBAR */}
          <aside className="hidden lg:flex flex-col w-64 shrink-0 border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/50 p-4 justify-between">
            <div className="space-y-6">
              {/* Motto */}
              <div className="pb-4 border-b border-slate-200 dark:border-slate-800 space-y-1">
                <p className="text-[11px] font-semibold text-[#D84374]">መሪ ቃል · ዕብራውያን 13፡8</p>
                <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                  “ኢየሱስ ክርስቶስ ትናንትና ዛሬ እስከ ለዘላለምም ያው ነው።”
                </p>
              </div>

              {/* Portal Switcher — ONLY ON PASTOR PAGE */}
              {showPastorPortalLinks ? (
                <div className="space-y-1">
                  <p className="px-3 text-[11px] font-semibold text-slate-400 mb-2">
                    የቤተክርስቲያን ፖርታሎች
                  </p>
                  {pastorPortalNavItems.map((item) => {
                    const active = route === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => navigateTo(item.id)}
                        className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-xs font-semibold transition-colors ${
                          active
                            ? 'bg-[#0066B3] text-white'
                            : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                        }`}
                      >
                        {item.icon}
                        <span className="truncate">{item.label}</span>
                      </button>
                    );
                  })}
                </div>
              ) : (
                isPastor && (
                  <div className="space-y-1">
                    <button
                      type="button"
                      onClick={() => navigateTo('pastor')}
                      className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-100 transition-colors"
                    >
                      <ArrowLeft className="w-4 h-4 text-[#0066B3] dark:text-blue-400" />
                      <span>ወደ መጋቢ ገጽ ተመለስ</span>
                    </button>
                  </div>
                )
              )}

              {/* Quick Utilities */}
              <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-1">
                <p className="px-3 text-[11px] font-semibold text-slate-400 mb-2">ፈጣን መሳሪያዎች</p>
                {currentMember && (
                  <button
                    type="button"
                    onClick={() => setBadgeMember(currentMember)}
                    className="w-full flex items-center gap-3 px-3 py-2 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                  >
                    <QrCode className="w-4 h-4 text-[#0066B3] dark:text-blue-400" />
                    <span>ዲጂታል ባጄን ክፈት</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setPrintSheetOpen(true)}
                  className="w-full flex items-center gap-3 px-3 py-2 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                >
                  <Printer className="w-4 h-4 text-[#0066B3] dark:text-blue-400" />
                  <span>የህትመት ወረቀት (Print)</span>
                </button>
                <button
                  type="button"
                  onClick={() => setDarkMode((d) => !d)}
                  className="w-full flex items-center gap-3 px-3 py-2 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                >
                  {darkMode ? (
                    <Sun className="w-4 h-4 text-amber-400" />
                  ) : (
                    <Moon className="w-4 h-4 text-slate-500" />
                  )}
                  <span>{darkMode ? 'ብርሃን ገጽታ (Light)' : 'ጨለማ ገጽታ (Dark)'}</span>
                </button>
              </div>
            </div>

            {/* Signed-in Account Footer */}
            <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
              <div className="px-2">
                <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                  {currentMember?.fullName || user?.displayName || 'አባል'}
                </p>
                <p className="text-[11px] font-mono-num text-slate-500 dark:text-slate-400 truncate">
                  {memberSession ? `@${memberSession.username}` : user?.email}
                </p>
              </div>
              <button
                type="button"
                onClick={handleSignOut}
                className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-rose-50 dark:hover:bg-rose-950/40 hover:text-rose-700 dark:hover:text-rose-400 hover:border-rose-200 dark:hover:border-rose-900 text-xs font-semibold text-slate-600 dark:text-slate-300 transition-colors"
              >
                <LogOut className="w-3.5 h-3.5" />
                ውጣ (Sign Out)
              </button>
            </div>
          </aside>

          {/* WORKSPACE MAIN PANEL */}
          <main className="flex-1 min-w-0 p-4 sm:p-6 lg:p-8">
            {/* Contextual Workspace Breadcrumb & Utility Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3 mb-6 pb-4 border-b border-slate-200 dark:border-slate-800">
              <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-2">
                <span>የቦሌ አጥብያ</span>
                <span aria-hidden="true">/</span>
                <span className="font-semibold text-slate-900 dark:text-slate-100">
                  {route === 'member' && 'የምዕመናን ገጽ'}
                  {route === 'pastor' && 'የመጋቢው ዳሽቦርድ'}
                  {route === 'leader' && 'የህብረት መሪዎች ፖርታል'}
                  {route === 'finance' && 'የፋይናንስ ማረጋገጫ'}
                  {route === 'membership-admin' && 'የአባላት መዝገብ እና ጽህፈት ቤት'}
                  {route === 'all-admin' && 'የሲስተም መቆጣጠሪያ'}
                </span>
              </div>

              <div className="flex items-center gap-2 lg:hidden">
                {currentMember && (
                  <button
                    type="button"
                    onClick={() => setBadgeMember(currentMember)}
                    className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5"
                  >
                    <QrCode className="w-3.5 h-3.5 text-[#0066B3] dark:text-blue-400" />
                    ባጅ
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setPrintSheetOpen(true)}
                  className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5"
                >
                  <Printer className="w-3.5 h-3.5" />
                  Print
                </button>
              </div>
            </div>

            {route === 'member' && (
              <MemberPortal
                currentMember={currentMember}
                isStaffPreview={Boolean(isAnyAdmin && !memberSession)}
                pastorPost={pastorPost}
                departments={departments}
                deptMessages={deptMessages}
                directMessages={directMessages}
                myReceipts={myReceipts}
                publicPrayers={publicPrayers}
                onRequestJoinDept={handleRequestJoinDept}
                onSubmitTithe={handleSubmitTithe}
                onSubmitPrayer={handleSubmitPrayer}
                onJoinPrayer={handleJoinPrayer}
                onMarkDirectMessageRead={handleMarkDirectMessageRead}
                onOpenBadge={(m) => setBadgeMember(m)}
                onNotify={showToast}
              />
            )}

            {route === 'pastor' &&
              (isPastor ? (
                <PastorPortal
                  members={members}
                  departments={departments}
                  departmentSecrets={departmentSecrets}
                  pastorPost={pastorPost}
                  prayers={prayers}
                  attendanceRecords={attendanceRecords}
                  onPublishPastorPost={handlePublishPastorPost}
                  onUpdateDepartmentControl={handleUpdateDepartmentControl}
                  onTogglePrayerPrayed={handleTogglePrayerPrayed}
                  onSendDirectMessage={handleSendDirectMessage}
                  onOpenPrintSheet={() => setPrintSheetOpen(true)}
                  onOpenBadge={(m) => setBadgeMember(m)}
                  onNotify={showToast}
                />
              ) : (
                <AccessDeniedPanel onReturn={() => navigateTo('member')} />
              ))}

            {route === 'leader' &&
              (isAnyAdmin ? (
                <LeaderPortal
                  isSuperAdmin={isBootstrappedAdmin}
                  userEmail={user?.email || ''}
                  departments={departments}
                  departmentSecrets={departmentSecrets}
                  deptMessages={deptMessages}
                  members={members}
                  prayers={prayers}
                  attendanceRecords={attendanceRecords}
                  onDecideMemberJoin={handleDecideMemberJoin}
                  onSendDepartmentMessage={handleSendDepartmentMessage}
                  onSaveAttendance={handleSaveAttendance}
                  onNotify={showToast}
                />
              ) : (
                <AccessDeniedPanel onReturn={() => navigateTo('member')} />
              ))}

            {route === 'finance' &&
              (isFinance ? (
                <FinancePortal
                  receipts={receipts}
                  blockedFraudCount={blockedFraudCount}
                  onUpdateReceiptStatus={handleUpdateReceiptStatus}
                  onNotify={showToast}
                />
              ) : (
                <AccessDeniedPanel onReturn={() => navigateTo('member')} />
              ))}

            {route === 'membership-admin' &&
              (isMembershipAdmin ? (
                <MembershipAdminPortal
                  members={members}
                  departments={departments}
                  onRegisterOfficeMember={handleRegisterOfficeMember}
                  onResetMemberCredentials={handleResetMemberCredentials}
                  onOpenBadge={(m) => setBadgeMember(m)}
                  onNotify={showToast}
                />
              ) : (
                <AccessDeniedPanel onReturn={() => navigateTo('member')} />
              ))}

            {route === 'all-admin' &&
              (isBootstrappedAdmin ? (
                <AllAdminPortal
                  churchConfig={churchConfig}
                  onSaveConfig={handleSaveChurchConfig}
                  onNavigate={navigateTo}
                  onNotify={showToast}
                />
              ) : (
                <AccessDeniedPanel onReturn={() => navigateTo('member')} />
              ))}
          </main>
        </div>
      )}

      {/* QUIET FOOTER */}
      <footer className="border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 py-4 px-6">
        <div className="max-w-[1440px] mx-auto flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
          <span>የኢትዮጵያ ሙሉወንጌል አማኞች ቤተክርስቲያን — የቦሌ አጥብያ</span>
          <span>“ኢየሱስ ክርስቶስ ትናንትና ዛሬ እስከ ለዘላለምም ያው ነው።” · ዕብ 13፡8</span>
        </div>
      </footer>

      {/* MODALS & OVERLAYS */}
      <BadgeModal
        member={badgeMember}
        departments={departments}
        onClose={() => setBadgeMember(null)}
        onNotify={showToast}
      />

      <PrintableSheetModal
        open={printSheetOpen}
        post={pastorPost}
        onClose={() => setPrintSheetOpen(false)}
      />

      <CommandPalette
        open={commandOpen}
        onClose={() => setCommandOpen(false)}
        showPortalLinks={showPastorPortalLinks}
        canSearchMembers={isAnyAdmin}
        darkMode={darkMode}
        onToggleDark={() => setDarkMode((d) => !d)}
        onNavigate={navigateTo}
        onOpenBadge={() => {
          if (currentMember) setBadgeMember(currentMember);
          else showToast('የግል ባጅ ለማየት በአባልነት መለያዎ ይግቡ።', true);
        }}
        onOpenPrintSheet={() => setPrintSheetOpen(true)}
        members={members}
        onSelectMemberBadge={(m) => setBadgeMember(m)}
      />

      {/* TOAST NOTIFICATION */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 right-5 z-50 max-w-sm"
        >
          <div
            className={`flex items-center gap-3 px-4 py-3 rounded-xl shadow-xl text-xs font-semibold text-white border ${
              toast.isError
                ? 'bg-rose-800 border-rose-500/40'
                : 'bg-[#002347] border-blue-400/30'
            }`}
          >
            <CheckCircle2
              className={`w-4 h-4 shrink-0 ${
                toast.isError ? 'text-rose-200' : 'text-emerald-400'
              }`}
            />
            <span>{toast.msg}</span>
          </div>
        </div>
      )}
    </div>
  );
}

function AccessDeniedPanel({ onReturn }: { onReturn: () => void }) {
  return (
    <div className="max-w-md mx-auto my-12 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 text-center space-y-3">
      <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
        ይህ ገጽ ለተፈቀደላቸው የቤተክርስቲያን መሪዎች ብቻ ነው
      </h2>
      <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
        የገቡበት መለያ ለዚህ የአስተዳደር ፖርታል ፈቃድ የለውም። እባክዎ ወደ ምዕመናን ገጽ ይመለሱ።
      </p>
      <button
        type="button"
        onClick={onReturn}
        className="px-4 py-2 rounded-lg bg-[#0066B3] hover:bg-[#003B6F] text-white text-xs font-semibold transition-colors"
      >
        ወደ ምዕመናን ገጽ ተመለስ
      </button>
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AppContent />
    </ErrorBoundary>
  );
}
