import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, User as FirebaseUser } from 'firebase/auth';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getDocsFromServer,
  increment,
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
  BookOpen,
  ClipboardList,
  Command,
  LogOut,
  Menu,
  MessageCircle,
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
  AmbianceTheme,
  AssetCondition,
  AttendanceRecord,
  BOLE_ZONES,
  BOOTSTRAPPED_ADMIN_EMAILS,
  CHURCH_OFFICIAL_NAME,
  CareStatus,
  ChurchAsset,
  ChurchConfig,
  ChurchEvent,
  ChurchExpense,
  ChurchStats,
  DEFAULT_CHURCH_EVENTS,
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
  EventCategory,
  ExpenseCategory,
  Member,
  MemberLoginDoc,
  MemberSession,
  MinistryReport,
  PastorPost,
  PortalRoute,
  PrayerRequest,
  SpiritualStage,
  TitheReceipt,
  VALIDATION_LIMITS,
  WorshipSong,
  ZERO_ABSENCES,
  normalizeAbsences,
  normalizeDeptStatus,
} from './types';
import {
  deriveMemberLoginKey,
  generateMemberDocId,
  generateOfficePassword,
  isValidUsername,
  normalizeUsername,
  suggestUsername,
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
import { OfflineIndicator, PWAInstallButton } from './components/PWAControls';
import { SpatialBackdrop } from './components/spatial/SpatialBackdrop';
import { SpatialToast } from './components/spatial/SpatialWidgets';
import { StandaloneBadgeView } from './components/StandaloneBadgeView';
import { CommunityChat } from './components/CommunityChat';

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

function parseBadgeHashId(): string | null {
  const match = window.location.hash.match(/^#\/badge\/([a-zA-Z0-9_-]{1,128})$/);
  return match ? decodeURIComponent(match[1]) : null;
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
  const [ambiance, setAmbiance] = useState<AmbianceTheme>(() => {
    try {
      const saved = localStorage.getItem('bole-fgbc-ambiance') as AmbianceTheme | null;
      return saved === 'evening' || saved === 'crisp' || saved === 'morning' ? saved : 'morning';
    } catch {
      return 'morning';
    }
  });
  const [worshipVideoUrl, setWorshipVideoUrl] = useState<string>(() => {
    try {
      return localStorage.getItem('bole-fgbc-worship-video') || '';
    } catch {
      return '';
    }
  });
  const [roomBrightness, setRoomBrightness] = useState<number>(() => {
    try {
      const saved = Number(localStorage.getItem('bole-fgbc-brightness'));
      return Number.isFinite(saved) && saved >= 5 && saved <= 100 ? saved : 78;
    } catch {
      return 78;
    }
  });
  const [lightsOn, setLightsOn] = useState<boolean>(() => {
    try {
      return localStorage.getItem('bole-fgbc-lights') !== 'off';
    } catch {
      return true;
    }
  });
  const [musicPlaying, setMusicPlaying] = useState<boolean>(false);
  const parallaxRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const [badgeMember, setBadgeMember] = useState<Member | null>(null);
  const [printSheetOpen, setPrintSheetOpen] = useState(false);
  const [toast, setToast] = useState<{ msg: string; isError: boolean } | null>(null);
  const [registrationError, setRegistrationError] = useState<string | null>(null);

  // Dual Authentication State:
  // 1. Firebase Auth (Google) -> Church Leadership & Office Staff ONLY
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<FirebaseUser | null>(null);
  const [signingInGoogle, setSigningInGoogle] = useState(false);
  // 2. Office-Issued Username + Password -> Members ONLY (strictly in React memory)
  const [memberSession, setMemberSession] = useState<MemberSession | null>(null);
  const [signingInMember, setSigningInMember] = useState(false);
  const [previewMemberId, setPreviewMemberId] = useState<string | null>(null);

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
  const [deptMessages, setDeptMessages] = useState<Record<DeptId, DepartmentMessage[]>>(() =>
    ALL_DEPT_IDS.reduce(
      (acc, id) => {
        acc[id] = [];
        return acc;
      },
      {} as Record<DeptId, DepartmentMessage[]>
    )
  );
  const [currentMember, setCurrentMember] = useState<Member | null>(null);
  const [members, setMembers] = useState<Member[]>([]);
  const [directMessages, setDirectMessages] = useState<DirectMessage[]>([]);
  const [prayers, setPrayers] = useState<PrayerRequest[]>([]);
  const [receipts, setReceipts] = useState<TitheReceipt[]>([]);
  const [attendanceRecords, setAttendanceRecords] = useState<AttendanceRecord[]>([]);
  const [ministryReports, setMinistryReports] = useState<MinistryReport[]>([]);
  const [churchEvents, setChurchEvents] = useState<ChurchEvent[]>(DEFAULT_CHURCH_EVENTS);
  const [firestoreEventIds, setFirestoreEventIds] = useState<string[]>([]);
  const [churchAssets, setChurchAssets] = useState<ChurchAsset[]>([]);
  const [churchExpenses, setChurchExpenses] = useState<ChurchExpense[]>([]);
  const [worshipSongs, setWorshipSongs] = useState<WorshipSong[]>([]);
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

  const handleToggleDark = useCallback(() => {
    setDarkMode((prev) => {
      const next = !prev;
      setAmbiance(next ? 'evening' : 'morning');
      setRoomBrightness(next ? 30 : 88);
      setLightsOn(true);
      return next;
    });
  }, []);

  // Persist Ambiance & Optional Worship Background Loop URL
  useEffect(() => {
    try {
      localStorage.setItem('bole-fgbc-ambiance', ambiance);
    } catch {
      // ignore
    }
  }, [ambiance]);

  useEffect(() => {
    try {
      if (worshipVideoUrl.trim()) {
        localStorage.setItem('bole-fgbc-worship-video', worshipVideoUrl.trim());
      } else {
        localStorage.removeItem('bole-fgbc-worship-video');
      }
    } catch {
      // ignore
    }
  }, [worshipVideoUrl]);

  useEffect(() => {
    try {
      localStorage.setItem('bole-fgbc-brightness', String(roomBrightness));
    } catch {
      // ignore
    }
  }, [roomBrightness]);

  useEffect(() => {
    try {
      localStorage.setItem('bole-fgbc-lights', lightsOn ? 'on' : 'off');
    } catch {
      // ignore
    }
  }, [lightsOn]);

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

  // Hash routing sync + direct QR badge deep-link (#/badge/<memberId>)
  const openBadgeByHashId = useCallback(
    async (memberId: string) => {
      const localHit = members.find((m) => m.id === memberId);
      if (localHit) {
        setBadgeMember(localHit);
        return;
      }
      try {
        const snap = await getDoc(doc(db, 'members', memberId));
        if (snap.exists()) {
          const data = { ...(snap.data() as Member), id: snap.id };
          if (data.active === false) {
            showToast('ይህ የአባልነት ባጅ ንቁ አይደለም።', true);
            return;
          }
          setBadgeMember(data);
        } else {
          showToast('የተፈለገው የአባልነት ባጅ አልተገኘም።', true);
        }
      } catch (err) {
        console.warn('Badge QR deep-link lookup failed:', err);
        showToast('ባጁን መክፈት አልተቻለም። እባክዎ ኢንተርኔትዎን ወይም ፈቃድዎን ያረጋግጡ።', true);
      }
    },
    [members, showToast]
  );

  useEffect(() => {
    const badgeId = parseBadgeHashId();
    if (badgeId && authReady) {
      void openBadgeByHashId(badgeId);
    }
    const onHashChange = () => {
      const nextBadgeId = parseBadgeHashId();
      if (nextBadgeId) {
        void openBadgeByHashId(nextBadgeId);
        return;
      }
      const next = parseHashRoute();
      if (next) setRoute(next);
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, [authReady, openBadgeByHashId]);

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
    const isBadgeLink = Boolean(parseBadgeHashId());
    initialStaffRoutedRef.current = true;
    if (isBadgeLink) return;
    if (explicitHash) {
      setRoute(explicitHash);
      return;
    }
    if (isBootstrappedAdmin) {
      navigateTo('all-admin');
    } else if (isPastor) {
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
    isBootstrappedAdmin,
    isFinance,
    isMembershipAdmin,
    isPastor,
    memberSession,
    navigateTo,
    route,
    user,
  ]);

  // Seed default church content & all 10 ministries on first Super Admin visit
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
          } else if (!cancelled && dSnap.exists()) {
            const existingDept = dSnap.data() as Partial<Department>;
            if (!existingDept.category || !existingDept.englishName) {
              await setDoc(
                dRef,
                {
                  category: dept.category,
                  englishName: dept.englishName || '',
                  updatedAt: serverTimestamp(),
                },
                { merge: true }
              );
            }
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
        (err) => console.warn('Pastor post read skipped:', err.message)
      )
    );

    // 3. Public Departments Catalog (10 fixed ministry docs via get — avoids unfiltered list queries)
    DEFAULT_DEPARTMENTS.forEach((baseDept) => {
      unsubs.push(
        onSnapshot(
          doc(db, 'departments', baseDept.id),
          (snap) => {
            if (snap.exists()) {
              const updated: Department = {
                ...baseDept,
                ...(snap.data() as Partial<Department>),
                id: baseDept.id,
              };
              setDepartments((prev) => prev.map((d) => (d.id === baseDept.id ? updated : d)));
            }
          },
          (err) => console.warn(`Department ${baseDept.id} read skipped:`, err.message)
        )
      );
    });

    // 4. Public Upcoming Church Events & Special Programs
    unsubs.push(
      onSnapshot(
        query(collection(db, 'church_events'), where('rsvpCount', '>=', 0), limit(20)),
        (snap) => {
          const list: ChurchEvent[] = [];
          snap.forEach((d) => list.push({ ...(d.data() as ChurchEvent), id: d.id }));
          if (list.length > 0) {
            setFirestoreEventIds(list.map((ev) => ev.id));
            setChurchEvents(sortDescByCreatedAt(list));
          } else {
            setFirestoreEventIds([]);
            setChurchEvents(DEFAULT_CHURCH_EVENTS);
          }
        },
        (err) => console.warn('Church events read skipped:', err.message)
      )
    );

    // 5. Public Daily Worship Songs managed by Senior Pastor
    unsubs.push(
      onSnapshot(
        query(collection(db, 'church_songs'), where('isActive', '==', true), limit(30)),
        (snap) => {
          const list: WorshipSong[] = [];
          snap.forEach((d) => list.push({ ...(d.data() as WorshipSong), id: d.id }));
          setWorshipSongs(sortDescByCreatedAt(list));
        },
        (err) => console.warn('Worship songs read skipped:', err.message)
      )
    );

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
      setMinistryReports([]);
      setChurchAssets([]);
      setChurchExpenses([]);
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
          (err) => console.warn(`Member ${activeMemberId} read skipped:`, err.message)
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
          (err) => console.warn('Direct messages read skipped:', err.message)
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
          (err) => console.warn('Member receipts read skipped:', err.message)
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
          (err) => console.warn('Admin prayers read skipped:', err.message)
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
          (err) => console.warn('Public prayers read skipped:', err.message)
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
              const raw = snap.data() as Partial<ChurchConfig>;
              const norm = (arr?: string[]) =>
                Array.isArray(arr)
                  ? arr.map((e) => String(e).trim().toLowerCase()).filter(Boolean)
                  : [];
              setChurchConfig((prev) => ({
                ...prev,
                pastorEmails: norm(raw.pastorEmails),
                financeEmails: norm(raw.financeEmails),
                membershipEmails: norm(raw.membershipEmails),
              }));
            }
          },
          (err) => console.warn('Church config read skipped:', err.message)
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
          (err) => console.warn('Department secrets read skipped:', err.message)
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
          (err) => console.warn('Members read skipped:', err.message)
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
          (err) => console.warn('Admin receipts read skipped:', err.message)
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
          (err) => console.warn('Attendance read skipped:', err.message)
        )
      );

      unsubs.push(
        onSnapshot(
          query(collection(db, 'ministry_reports'), orderBy('createdAt', 'desc')),
          (snap) => {
            const list: MinistryReport[] = [];
            snap.forEach((d) => list.push({ ...(d.data() as MinistryReport), id: d.id }));
            setMinistryReports(list);
          },
          (err) => console.warn('Ministry reports read skipped:', err.message)
        )
      );

      unsubs.push(
        onSnapshot(
          query(collection(db, 'church_assets'), orderBy('createdAt', 'desc')),
          (snap) => {
            const list: ChurchAsset[] = [];
            snap.forEach((d) => list.push({ ...(d.data() as ChurchAsset), id: d.id }));
            setChurchAssets(list);
          },
          (err) => console.warn('Church assets read skipped:', err.message)
        )
      );

      unsubs.push(
        onSnapshot(
          query(collection(db, 'church_expenses'), orderBy('createdAt', 'desc')),
          (snap) => {
            const list: ChurchExpense[] = [];
            snap.forEach((d) => list.push({ ...(d.data() as ChurchExpense), id: d.id }));
            setChurchExpenses(list);
          },
          (err) => console.warn('Church expenses read skipped:', err.message)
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
    const smartphoneCount = members.filter((m) => m.hasSmartphone !== false).length;
    const nonSmartphoneCount = members.filter((m) => m.hasSmartphone === false).length;
    const payload = {
      memberCount: members.length,
      departmentCount: departments.length,
      prayerCount: prayers.length,
      attendanceCount: attendanceRecords.length,
      verifiedReceiptsCount,
      smartphoneCount,
      nonSmartphoneCount,
    };
    const sig = JSON.stringify(payload);
    if (sig === lastSyncedStatsRef.current) return;
    lastSyncedStatsRef.current = sig;

    setDoc(doc(db, 'church_stats', 'public'), {
      ...payload,
      updatedAt: serverTimestamp(),
    }).catch((err) => console.warn('Stats sync skipped:', err));
  }, [
    attendanceRecords.length,
    departments.length,
    isAnyAdmin,
    members,
    prayers.length,
    receipts,
    user,
  ]);

  // Also stream Direct Messages when an Admin previews a specific member in Member Portal
  useEffect(() => {
    if (!authReady || !isAnyAdmin || activeMemberId || !previewMemberId) return;
    const unsub = onSnapshot(
      query(
        collection(db, 'members', previewMemberId, 'direct_messages'),
        where('memberId', '==', previewMemberId)
      ),
      (snap) => {
        const list: DirectMessage[] = [];
        snap.forEach((d) => list.push({ ...(d.data() as DirectMessage), id: d.id }));
        setDirectMessages(sortDescByCreatedAt(list));
      },
      (err) => console.warn('Preview direct messages read skipped:', err.message)
    );
    return () => unsub();
  }, [activeMemberId, authReady, isAnyAdmin, previewMemberId]);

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
        (err) => console.warn(`Dept ${deptId} messages read skipped:`, err.message)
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

      // Eagerly load member profile so badge & tabs appear immediately without lag flash
      try {
        const mSnap = await getDoc(doc(db, 'members', loginData.memberId));
        if (mSnap.exists()) {
          const mData = { ...(mSnap.data() as Member), id: mSnap.id };
          if (mData.active === false) {
            showToast('ይህ የአባልነት መግቢያ በጽህፈት ቤት ታግዷል።', true);
            return;
          }
          setCurrentMember(mData);
        }
      } catch (err) {
        console.warn('Eager member profile load skipped:', err);
      }

      // Sign out any lingering Google staff session so member stays cleanly scoped to Member Portal
      if (user) {
        await signOut(auth).catch(() => {});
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

      let allowed =
        BOOTSTRAPPED_ADMIN_EMAILS.includes(email) ||
        churchConfig.pastorEmails.includes(email) ||
        churchConfig.financeEmails.includes(email) ||
        churchConfig.membershipEmails.includes(email);

      // Fetch latest church_config/main immediately after sign-in so non-bootstrapped staff aren't falsely rejected
      if (!allowed) {
        try {
          const cfgSnap = await getDoc(doc(db, 'church_config', 'main'));
          if (cfgSnap.exists()) {
            const rawCfg = cfgSnap.data() as Partial<ChurchConfig>;
            const norm = (arr?: string[]) =>
              Array.isArray(arr)
                ? arr.map((e) => String(e).trim().toLowerCase()).filter(Boolean)
                : [];
            const normalizedCfg: ChurchConfig = {
              pastorEmails: norm(rawCfg.pastorEmails),
              financeEmails: norm(rawCfg.financeEmails),
              membershipEmails: norm(rawCfg.membershipEmails),
            };
            setChurchConfig((prev) => ({ ...prev, ...normalizedCfg }));
            allowed =
              normalizedCfg.pastorEmails.includes(email) ||
              normalizedCfg.financeEmails.includes(email) ||
              normalizedCfg.membershipEmails.includes(email);
          }
        } catch (cfgErr) {
          console.warn('Could not verify remote church_config:', cfgErr);
        }
      }

      if (!allowed) {
        await signOut(auth).catch(() => {});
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
      if (
        message.includes('popup-closed-by-user') ||
        message.includes('cancelled-popup-request')
      ) {
        return;
      }
      if (message.includes('unauthorized-domain')) {
        showToast(
          'ይህ ድረ-ገጽ በFirebase Authorized Domains ውስጥ አልተፈቀደም። እባክዎ አስተዳዳሪውን ያነጋግሩ።',
          true
        );
        return;
      }
      showToast(`የመግቢያ ስህተት፡ ${message}`, true);
    } finally {
      setSigningInGoogle(false);
    }
  };

  const handleSignOut = async () => {
    setMemberSession(null);
    setCurrentMember(null);
    setPreviewMemberId(null);
    if (user) {
      await signOut(auth);
    }
    showToast('ከሲስተሙ ወጥተዋል።');
    window.location.hash = '';
    setRoute('member');
  };

  const effectiveMember = useMemo(() => {
    if (memberSession) return currentMember;
    if (isAnyAdmin && previewMemberId) {
      return members.find((m) => m.id === previewMemberId) || null;
    }
    return null;
  }, [currentMember, isAnyAdmin, memberSession, members, previewMemberId]);

  // ================= FIRESTORE MUTATION HANDLERS =================
  const handleRequestJoinDept = async (deptId: DeptId) => {
    if (!effectiveMember) return;
    const nextStatus = {
      ...normalizeDeptStatus(effectiveMember.deptStatus),
      [deptId]: 'pending' as const,
    };
    try {
      await updateDoc(doc(db, 'members', effectiveMember.id), {
        deptStatus: nextStatus,
        updatedAt: serverTimestamp(),
      });
      showToast('የመቀላቀል ጥያቄዎ ለህብረቱ መሪ ተልኳል።');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `members/${effectiveMember.id}`);
    }
  };

  const handlePrayDailyTopic = async () => {
    try {
      await updateDoc(doc(db, 'church_content', 'pastor_post'), {
        dailyPrayerCount: increment(1),
        updatedAt: serverTimestamp(),
      });
      showToast('አሜን! የዕለቱን የጸሎት ርዕስ አብረው ስለጸለዩ እግዚአብሔር ይባርክዎ።');
    } catch (err) {
      if (err instanceof Error && err.message.toLowerCase().includes('no document to update')) {
        setPastorPost((prev) => ({ ...prev, dailyPrayerCount: (prev.dailyPrayerCount || 0) + 1 }));
        showToast('አሜን! የዕለቱን የጸሎት ርዕስ አብረው ስለጸለዩ እግዚአብሔር ይባርክዎ።');
        return;
      }
      handleFirestoreError(err, OperationType.UPDATE, 'church_content/pastor_post');
    }
  };

  const handleRsvpEvent = async (event: ChurchEvent) => {
    if (firestoreEventIds.includes(event.id)) {
      try {
        await updateDoc(doc(db, 'church_events', event.id), {
          rsvpCount: increment(1),
          updatedAt: serverTimestamp(),
        });
        showToast(`ለ"${event.title}" መገኘትዎ ተመዝግቧል! እንኳን ደህና መጡ።`);
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `church_events/${event.id}`);
      }
      return;
    }
    setChurchEvents((prev) =>
      prev.map((ev) => (ev.id === event.id ? { ...ev, rsvpCount: ev.rsvpCount + 1 } : ev))
    );
    showToast(`ለ"${event.title}" መገኘትዎ ተመዝግቧል!`);
  };

  const handleCreateEvent = async (payload: {
    title: string;
    category: EventCategory;
    dateLabel: string;
    location: string;
    speaker?: string;
  }) => {
    if (!user) return;
    try {
      const eventData: Record<string, unknown> = {
        title: payload.title.trim(),
        category: payload.category,
        dateLabel: payload.dateLabel.trim(),
        location: payload.location.trim(),
        rsvpCount: 0,
        createdByUid: user.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (payload.speaker?.trim()) {
        eventData.speaker = payload.speaker.trim();
      }
      await addDoc(collection(db, 'church_events'), eventData);
      showToast(`አዲሱ ፕሮግራም "${payload.title}" ለምዕመናን ታትሟል!`);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'church_events');
    }
  };

  const handleDeleteEvent = async (eventId: string) => {
    try {
      await deleteDoc(doc(db, 'church_events', eventId));
      showToast('ፕሮግራሙ ተሰርዟል።');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `church_events/${eventId}`);
    }
  };

  const handleCreateWorshipSong = async (payload: {
    title: string;
    artist: string;
    audioUrl: string;
    note?: string;
  }) => {
    if (!user) return;
    const cleanTitle = payload.title.trim().slice(0, VALIDATION_LIMITS.songTitleMax);
    const cleanArtist = payload.artist.trim().slice(0, VALIDATION_LIMITS.songArtistMax);
    const cleanUrl = payload.audioUrl.trim().slice(0, VALIDATION_LIMITS.songUrlMax);
    const cleanNote = (payload.note || '').trim().slice(0, VALIDATION_LIMITS.songNoteMax);

    if (cleanTitle.length < 2 || cleanArtist.length < 2) {
      showToast('እባክዎ የመዝሙሩን ርዕስ እና የዘማሪውን/ኳየሩን ስም ያስገቡ።', true);
      return;
    }
    if (!/^https?:\/\/.+/i.test(cleanUrl)) {
      showToast('የመዝሙሩ ሊንክ በ https:// ወይም http:// መጀመር አለበት።', true);
      return;
    }

    try {
      await addDoc(collection(db, 'church_songs'), {
        title: cleanTitle,
        artist: cleanArtist,
        audioUrl: cleanUrl,
        note: cleanNote,
        isActive: true,
        createdByUid: user.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      showToast(`"${cleanTitle}" ለምዕመናን በዕለቱ መዝሙር ዝርዝር ላይ ታትሟል!`);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'church_songs');
    }
  };

  const handleDeleteWorshipSong = async (songId: string) => {
    try {
      await deleteDoc(doc(db, 'church_songs', songId));
      showToast('መዝሙሩ ከዕለቱ ዝርዝር ተሰርዟል።');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `church_songs/${songId}`);
    }
  };

  const handleSubmitTithe = async (payload: {
    type: TitheReceipt['type'];
    amount: number;
    ref: string;
  }) => {
    if (!effectiveMember) return;
    const receiptPath = `receipts/${payload.ref}`;
    try {
      await setDoc(doc(db, 'receipts', payload.ref), {
        ownerUid: effectiveMember.id,
        memberId: effectiveMember.id,
        memberName: effectiveMember.fullName,
        phone: effectiveMember.phone,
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
    const authorUid = effectiveMember?.id || user?.uid;
    if (!authorUid) return;
    const memberDepts = ALL_DEPT_IDS.filter(
      (id) =>
        effectiveMember?.deptStatus?.[id] === 'approved' ||
        effectiveMember?.deptStatus?.[id] === 'pending'
    );
    try {
      await addDoc(collection(db, 'prayers'), {
        authorUid,
        sender: payload.isAnonymous
          ? 'ስሜ አይጠቀስ'
          : effectiveMember?.fullName || user?.displayName || 'ምዕመን',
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
    if (!effectiveMember) return;
    try {
      await updateDoc(doc(db, 'members', effectiveMember.id, 'direct_messages', msgId), {
        read: true,
      });
    } catch (err) {
      handleFirestoreError(
        err,
        OperationType.UPDATE,
        `members/${effectiveMember.id}/direct_messages/${msgId}`
      );
    }
  };

  const handlePublishPastorPost = async (post: Omit<PastorPost, 'updatedBy' | 'updatedAt'>) => {
    if (!user) return;
    try {
      await setDoc(doc(db, 'church_content', 'pastor_post'), {
        title: post.title,
        verse: post.verse,
        body: post.body,
        bibleReading: post.bibleReading || '',
        urgentAnnouncement: post.urgentAnnouncement || '',
        dailyPrayerCount: Number(post.dailyPrayerCount ?? pastorPost.dailyPrayerCount ?? 0),
        weeklyProgram: post.weeklyProgram,
        specialProgram: post.specialProgram,
        announcement: post.announcement,
        prayer: post.prayer,
        updatedBy: user.uid,
        updatedAt: serverTimestamp(),
      });
      showToast('የመጋቢው የዕለት መልዕክት፣ አስቸኳይ ማስታወቂያ እና የመጽሐፍ ቅዱስ ንባብ ተሰራጭተዋል!');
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
          englishName: dept.englishName || '',
          category: dept.category || 'fellowship',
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

  const handleUpdateMemberCare = async (
    member: Member,
    careStatus: CareStatus,
    pastoralNotes: string
  ) => {
    try {
      await updateDoc(doc(db, 'members', member.id), {
        careStatus,
        pastoralNotes: pastoralNotes.trim(),
        updatedAt: serverTimestamp(),
      });
      showToast(`የ${member.fullName} የእረኝነት ክትትል ሁኔታ ተዘምኗል።`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `members/${member.id}`);
    }
  };

  const handleSubmitMinistryReport = async (payload: {
    deptId: DeptId;
    deptName: string;
    leaderName: string;
    title: string;
    summary: string;
    attendanceAvg: number;
    needs: string;
  }) => {
    if (!user) return;
    try {
      await addDoc(collection(db, 'ministry_reports'), {
        deptId: payload.deptId,
        deptName: payload.deptName,
        leaderName: payload.leaderName,
        submittedByUid: user.uid,
        title: payload.title,
        summary: payload.summary,
        attendanceAvg: Math.max(0, Math.floor(payload.attendanceAvg)),
        needs: payload.needs.trim(),
        acknowledged: false,
        pastorNote: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      showToast(`የ${payload.deptName} ሪፖርት ለዋና መጋቢው ተልኳል!`);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'ministry_reports');
    }
  };

  const handleAcknowledgeReport = async (report: MinistryReport, pastorNote: string) => {
    try {
      await updateDoc(doc(db, 'ministry_reports', report.id), {
        acknowledged: true,
        pastorNote: pastorNote.trim(),
        updatedAt: serverTimestamp(),
      });
      showToast(`የ"${report.title}" ሪፖርት በመጋቢው ታይቷል ተብሎ ምልክት ተደርጓል።`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `ministry_reports/${report.id}`);
    }
  };

  const handleDecideMemberJoin = async (
    member: Member,
    deptId: DeptId,
    decision: 'approved' | 'none'
  ) => {
    try {
      await updateDoc(doc(db, 'members', member.id), {
        deptStatus: { ...normalizeDeptStatus(member.deptStatus), [deptId]: decision },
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
        const normalized = normalizeAbsences(m.absences);
        const nextAbsences = {
          ...normalized,
          [deptId]: Number(normalized[deptId] || 0) + 1,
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

  const handleCreateExpense = async (payload: {
    title: string;
    category: ExpenseCategory;
    amount: number;
    beneficiary: string;
    note: string;
  }) => {
    if (!user) return;
    try {
      await addDoc(collection(db, 'church_expenses'), {
        title: payload.title,
        category: payload.category,
        amount: payload.amount,
        beneficiary: payload.beneficiary,
        note: payload.note.trim(),
        status: 'pending_pastor',
        requestedByUid: user.uid,
        approvedByEmail: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      showToast('የወጪ / የእርዳታ ጥያቄው ለመጋቢው ማረጋገጫ ተልኳል!');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'church_expenses');
    }
  };

  const handleDecideExpense = async (
    expense: ChurchExpense,
    status: 'approved' | 'rejected'
  ) => {
    try {
      await updateDoc(doc(db, 'church_expenses', expense.id), {
        status,
        approvedByEmail: user?.email || '',
        updatedAt: serverTimestamp(),
      });
      showToast(
        status === 'approved'
          ? `የ"${expense.title}" ወጪ (${expense.amount.toLocaleString()} ብር) ጸድቋል!`
          : `የ"${expense.title}" ወጪ ውድቅ ተደርጓል።`
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `church_expenses/${expense.id}`);
    }
  };

  const handleAddChurchAsset = async (payload: {
    name: string;
    category: string;
    quantity: number;
    condition: AssetCondition;
    location: string;
    serialOrTag: string;
  }) => {
    if (!user) return;
    try {
      await addDoc(collection(db, 'church_assets'), {
        name: payload.name,
        category: payload.category,
        quantity: Math.max(1, Math.floor(payload.quantity)),
        condition: payload.condition,
        location: payload.location,
        serialOrTag: payload.serialOrTag.trim(),
        recordedByUid: user.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      showToast(`ንብረቱ (${payload.name}) በጽህፈት ቤት መዝገብ ውስጥ ተመዝግቧል!`);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'church_assets');
    }
  };

  const handleDeleteChurchAsset = async (assetId: string) => {
    try {
      await deleteDoc(doc(db, 'church_assets', assetId));
      showToast('ንብረቱ ከመዝገብ ተሰርዟል።');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `church_assets/${assetId}`);
    }
  };

  // Office registers a new member (Smartphone w/ PBKDF2 credentials OR Non-Smartphone Zone/Care record)
  const handleRegisterOfficeMember = async (payload: {
    fullName: string;
    phone: string;
    address: string;
    zone: string;
    householdName: string;
    hasSmartphone: boolean;
    baptized: boolean;
    spiritualStage: SpiritualStage;
    deptId: DeptId | '';
    photoUrl?: string;
    username?: string;
    password?: string;
  }): Promise<IssuedCredentialSlip | null> => {
    setRegistrationError(null);
    if (!user) {
      const msg = 'እባክዎ መጀመሪያ በ«የአመራር / ጽህፈት ቤት» ትር ላይ በተፈቀደው Google ኢሜይል ይግቡ።';
      setRegistrationError(msg);
      showToast(msg, true);
      return null;
    }
    if (!user.emailVerified) {
      const msg = `የገቡበት ኢሜይል (${user.email || '—'}) አልተረጋገጠም (email_verified=false)። እባክዎ በተረጋገጠ Google አካውንት ይግቡ።`;
      setRegistrationError(msg);
      showToast(msg, true);
      return null;
    }

    const memberId = generateMemberDocId();
    const badgeCode = `FGBC-OFF-${Math.floor(1000 + Math.random() * 9000)}`;
    const deptStatus = { ...EMPTY_DEPT_STATUS };
    if (payload.deptId) deptStatus[payload.deptId] = 'approved';

    const hasDigitalAccount = Boolean(
      payload.hasSmartphone && payload.username && payload.password
    );

    let failedStep = `members/${memberId}`;
    let memberDoc: Record<string, unknown> | null = null;
    let strippedNote = '';
    try {
      memberDoc = {
        id: memberId,
        badgeCode,
        ownerUid: user.uid,
        fullName: payload.fullName.trim().slice(0, VALIDATION_LIMITS.fullNameMax),
        phone: payload.phone.trim().slice(0, VALIDATION_LIMITS.phoneMax),
        address: payload.address.trim().slice(0, VALIDATION_LIMITS.addressMax),
        zone: (payload.zone || BOLE_ZONES[0]).slice(0, VALIDATION_LIMITS.zoneMax),
        householdName: (payload.householdName || '').trim().slice(0, VALIDATION_LIMITS.householdMax),
        hasSmartphone: payload.hasSmartphone,
        baptized: payload.baptized,
        spiritualStage: payload.spiritualStage,
        careStatus: 'none',
        pastoralNotes: '',
        active: true,
        hasCredentials: hasDigitalAccount,
        registrationType: payload.hasSmartphone
          ? 'Office (ጽህፈት ቤት)'
          : 'Offline (ጽህፈት ቤት)',
        deptStatus,
        absences: { ...ZERO_ABSENCES },
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };

      if (payload.photoUrl && payload.photoUrl.length <= VALIDATION_LIMITS.photoUrlMax) {
        memberDoc.photoUrl = payload.photoUrl;
      }

      if (hasDigitalAccount && payload.username) {
        memberDoc.username = payload.username;
      }

      const memberRef = doc(db, 'members', memberId);
      let loginRef: ReturnType<typeof doc> | null = null;
      let createdMember = false;
      let createdLogin = false;

      try {
        // Compute loginKey before any writes so Web Crypto errors never leave partial docs
        let loginKey: string | null = null;
        if (hasDigitalAccount && payload.username && payload.password) {
          if (!globalThis.crypto?.subtle) {
            throw new Error(
              'ይህ ብራውዘር የደህንነት ቁልፍ (Web Crypto) አይደግፍም፤ እባክዎ HTTPS ሊንክ ይጠቀሙ።'
            );
          }
          failedStep = 'deriveMemberLoginKey';
          loginKey = await deriveMemberLoginKey(payload.username, payload.password);
        }

        // Step 1: Create member document
        // Retry once with refreshed ID token, then fall back to the exact live-rule-compatible
        // schema (14 core keys + 4 original dept keys: choir, youth, deacons, children).
        failedStep = `members/${memberId}`;
        let strippedOptionalFields = false;
        const LEGACY_FOUR_DEPTS = ['choir', 'youth', 'deacons', 'children'] as const;
        const makeLegacyMaps = (selectedDept: DeptId | '') => {
          const legacyDeptStatus: Record<string, 'none' | 'approved'> = {};
          const legacyAbsences: Record<string, number> = {};
          for (const k of LEGACY_FOUR_DEPTS) {
            legacyDeptStatus[k] = selectedDept === k ? 'approved' : 'none';
            legacyAbsences[k] = 0;
          }
          return { legacyDeptStatus, legacyAbsences };
        };
        const buildCore14 = (includePhoto: boolean) => {
          const { legacyDeptStatus, legacyAbsences } = makeLegacyMaps(payload.deptId);
          const doc14: Record<string, unknown> = { ...memberDoc };
          delete doc14.baptized;
          delete doc14.careStatus;
          delete doc14.hasSmartphone;
          delete doc14.householdName;
          delete doc14.pastoralNotes;
          delete doc14.spiritualStage;
          delete doc14.zone;
          if (!includePhoto) delete doc14.photoUrl;
          doc14.deptStatus = legacyDeptStatus;
          doc14.absences = legacyAbsences;
          return doc14;
        };
        const errCodeOf = (e: unknown) =>
          typeof e === 'object' && e !== null && 'code' in e
            ? String((e as { code?: unknown }).code || '')
            : '';
        try {
          await setDoc(memberRef, memberDoc);
        } catch (firstErr) {
          if (errCodeOf(firstErr) === 'permission-denied') {
            await user.getIdTokenResult(true);
            try {
              await setDoc(memberRef, memberDoc);
            } catch (secondErr) {
              if (errCodeOf(secondErr) === 'permission-denied') {
                // Attempt 3: Try 14 core keys + 4 legacy depts + photoUrl (if present)
                const core14WithPhoto = buildCore14(Boolean(memberDoc?.photoUrl));
                try {
                  await setDoc(memberRef, core14WithPhoto);
                  strippedOptionalFields = true;
                  strippedNote = 'core14-4dept';
                } catch (thirdErr) {
                  if (
                    errCodeOf(thirdErr) === 'permission-denied' &&
                    'photoUrl' in core14WithPhoto
                  ) {
                    // Attempt 4: Exact 14 core keys + 4 legacy depts (no photoUrl)
                    const core14NoPhoto = buildCore14(false);
                    try {
                      await setDoc(memberRef, core14NoPhoto);
                      strippedOptionalFields = true;
                      strippedNote = 'core14-4dept-nophoto';
                    } catch (fourthErr) {
                      strippedNote = `core14-4dept-nophoto=FAIL(${errCodeOf(fourthErr) || 'err'})`;
                      throw fourthErr;
                    }
                  } else {
                    strippedNote = `core14-4dept=FAIL(${errCodeOf(thirdErr) || 'err'})`;
                    throw thirdErr;
                  }
                }
              } else {
                throw secondErr;
              }
            }
          } else {
            throw firstErr;
          }
        }
        createdMember = true;

        if (hasDigitalAccount && payload.username && payload.password && loginKey) {
          // Step 2: Create PBKDF2 login lookup doc
          failedStep = `member_logins/${loginKey.slice(0, 12)}...`;
          loginRef = doc(db, 'member_logins', loginKey);
          await setDoc(loginRef, {
            memberId,
            username: payload.username,
            badgeCode,
            active: true,
            issuedByUid: user.uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          createdLogin = true;

          // Step 3: Create credential rotation index doc
          failedStep = `member_auth_index/${memberId}`;
          await setDoc(doc(db, 'member_auth_index', memberId), {
            memberId,
            username: payload.username,
            loginKey,
            updatedAt: serverTimestamp(),
          });

          showToast(
            strippedOptionalFields
              ? `${payload.fullName} (@${payload.username}) ተመዝግበዋል! (${strippedNote})`
              : `${payload.fullName} (@${payload.username}) ተመዝግበዋል!`
          );
          return {
            fullName: payload.fullName,
            badgeCode,
            username: payload.username,
            password: payload.password,
          };
        }

        showToast(
          strippedOptionalFields
            ? `${payload.fullName} ተመዝግበዋል! (${strippedNote})`
            : `${payload.fullName} ለቀጠና እና የእረኝነት ክትትል ተመዝግበዋል!`
        );
        return {
          fullName: payload.fullName,
          badgeCode,
          username: '',
          password: '',
        };
      } catch (innerErr) {
        // Roll back any partial writes so no orphan member/login records remain
        if (createdLogin && loginRef) {
          await deleteDoc(loginRef).catch(() => {});
        }
        if (createdMember) {
          await deleteDoc(memberRef).catch(() => {});
        }
        throw innerErr;
      }
    } catch (err) {
      console.error(`Member registration failed at ${failedStep}:`, err);
      const errCode =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code?: unknown }).code || '')
          : '';
      const rawMsg = err instanceof Error ? err.message : 'ያልታወቀ ስህተት';
      const detail = errCode ? `[${errCode}]` : '';

      let diag = '';
      if (errCode === 'permission-denied' || rawMsg.toLowerCase().includes('permission')) {
        try {
          const tok = await user.getIdTokenResult(true);
          const tokEmail = String(tok.claims.email || 'none');
          const tokVer = String(tok.claims.email_verified ?? 'none');
          const errTag = (e: unknown) =>
            typeof e === 'object' && e !== null && 'code' in e
              ? String((e as { code?: unknown }).code || 'err')
              : 'err';

          let cfgStatus = 'unknown';
          try {
            const cfgSnap = await getDocFromServer(doc(db, 'church_config', 'main'));
            cfgStatus = cfgSnap.exists() ? 'srvCfg=OK' : 'srvCfg=OK(missing)';
          } catch (cfgErr) {
            cfgStatus = `srvCfg=FAIL(${errTag(cfgErr)})`;
          }

          let listStatus = 'unknown';
          let exDiff = '';
          try {
            const listSnap = await getDocsFromServer(query(collection(db, 'members'), limit(1)));
            listStatus = `srvList=OK(${listSnap.size})`;
            if (!listSnap.empty && memberDoc) {
              const exData = listSnap.docs[0].data() as Record<string, unknown>;
              const exId = listSnap.docs[0].id;
              const exKeys = Object.keys(exData).sort();
              const newKeys = Object.keys(memberDoc).sort();
              const onlyNew = newKeys.filter((k) => !exKeys.includes(k));
              const onlyEx = exKeys.filter((k) => !newKeys.includes(k));
              const exDept =
                exData.deptStatus && typeof exData.deptStatus === 'object'
                  ? Object.keys(exData.deptStatus as Record<string, unknown>).sort()
                  : [];
              const exAbs =
                exData.absences && typeof exData.absences === 'object'
                  ? Object.keys(exData.absences as Record<string, unknown>).sort()
                  : [];
              const exIsOffice = /^m_[a-f0-9]{32}$/.test(exId);
              const exIdEqOwner = exId === String(exData.ownerUid ?? '');
              exDiff = ` exCount=${exKeys.length} onlyNew=[${onlyNew.join(',')}] onlyEx=[${onlyEx.join(',')}] exIsOffice=${exIsOffice} exIdEqOwner=${exIdEqOwner} exDept=[${exDept.join(',')}] exAbs=[${exAbs.join(',')}] exRegLen=${String(exData.registrationType ?? '').length}`;
            }
          } catch (listErr) {
            listStatus = `srvList=FAIL(${errTag(listErr)})`;
          }

          let idxStatus = 'unknown';
          try {
            await getDocFromServer(doc(db, 'member_auth_index', memberId));
            idxStatus = 'srvIdx=OK';
          } catch (idxErr) {
            idxStatus = `srvIdx=FAIL(${errTag(idxErr)})`;
          }

          const deptBad = Object.entries(deptStatus)
            .filter(([, v]) => v !== 'none' && v !== 'pending' && v !== 'approved')
            .map(([k, v]) => `${k}=${String(v)}`);
          const absBad = Object.entries(ZERO_ABSENCES)
            .filter(([, v]) => typeof v !== 'number' || !Number.isInteger(v) || v < 0 || v > 500)
            .map(([k, v]) => `${k}=${String(v)}`);
          const host = typeof window !== 'undefined' ? window.location.host : 'unknown';
          const proj = String(db.app.options.projectId || 'none');
          const shape = [
            `v=core14-4dept`,
            `host=${host}`,
            `proj=${proj}`,
            `idMatch=${memberDoc?.id === memberId}`,
            `uidMatch=${memberDoc?.ownerUid === user.uid}`,
            `badge=${badgeCode}`,
            `nameLen=${String(memberDoc?.fullName ?? '').length}`,
            `phoneLen=${String(memberDoc?.phone ?? '').length}`,
            `addrLen=${String(memberDoc?.address ?? '').length}`,
            `zoneLen=${String(memberDoc?.zone ?? '').length}`,
            `hhLen=${String(memberDoc?.householdName ?? '').length}`,
            `stage=${String(memberDoc?.spiritualStage ?? '')}`,
            `regLen=${String(memberDoc?.registrationType ?? '').length}`,
            `deptKeys=${Object.keys(deptStatus).length}`,
            `deptBad=[${deptBad.join(',')}]`,
            `absKeys=${Object.keys(ZERO_ABSENCES).length}`,
            `absBad=[${absBad.join(',')}]`,
            `keys=${memberDoc ? Object.keys(memberDoc).length : 0}`,
            `uidLen=${user.uid.length}`,
            `photoLen=${payload.photoUrl ? payload.photoUrl.length : 0}`,
            `user=${payload.username || '-'}`,
            `dept=${payload.deptId || '-'}`,
          ].join(' ');
          diag = ` | token=${tokEmail} verified=${tokVer} ${cfgStatus} ${listStatus} ${idxStatus} ${strippedNote}${exDiff} | ${shape}`;
        } catch {
          diag = ` | photoLen=${payload.photoUrl ? payload.photoUrl.length : 0}`;
        }
      }

      const friendlyMsg =
        errCode === 'permission-denied' || rawMsg.toLowerCase().includes('permission')
          ? `ምዝገባው አልተፈቀደም ${detail} (${user.email || '—'} · ደረጃ: ${failedStep})${diag}`
          : errCode === 'resource-exhausted' || rawMsg.toLowerCase().includes('quota')
          ? `የFirebase የዕለት ገደብ (Quota) አልቋል ${detail}። ነገ ከእኩለ ሌሊት በኋላ እንደገና ይሞክሩ።`
          : `አባሉን መመዝገብ አልተቻለም ${detail} (${failedStep})፡ ${rawMsg}`;
      setRegistrationError(friendlyMsg);
      showToast(friendlyMsg, true);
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

  // Office updates an existing member profile (with automatic core-schema fallback for legacy rules)
  const handleUpdateMember = async (
    member: Member,
    payload: {
      fullName: string;
      phone: string;
      address: string;
      zone: string;
      householdName: string;
      hasSmartphone: boolean;
      baptized: boolean;
      spiritualStage: SpiritualStage;
      active: boolean;
      photoUrl?: string;
    }
  ): Promise<boolean> => {
    if (!user) return false;
    const memberRef = doc(db, 'members', member.id);
    const fullUpdate: Record<string, unknown> = {
      fullName: payload.fullName.trim(),
      phone: payload.phone.trim(),
      address: payload.address.trim(),
      zone: payload.zone,
      householdName: payload.householdName.trim(),
      hasSmartphone: payload.hasSmartphone,
      baptized: payload.baptized,
      spiritualStage: payload.spiritualStage,
      active: payload.active,
      updatedAt: serverTimestamp(),
    };
    if (payload.photoUrl !== undefined) {
      fullUpdate.photoUrl = payload.photoUrl;
    }

    try {
      try {
        await updateDoc(memberRef, fullUpdate);
      } catch (err) {
        const code =
          typeof err === 'object' && err !== null && 'code' in err
            ? String((err as { code?: unknown }).code || '')
            : '';
        if (code === 'permission-denied') {
          const coreUpdate: Record<string, unknown> = {
            fullName: payload.fullName.trim(),
            phone: payload.phone.trim(),
            address: payload.address.trim(),
            active: payload.active,
            updatedAt: serverTimestamp(),
          };
          if (payload.photoUrl) {
            coreUpdate.photoUrl = payload.photoUrl;
          }
          try {
            await updateDoc(memberRef, coreUpdate);
          } catch (coreErr) {
            delete coreUpdate.photoUrl;
            await updateDoc(memberRef, coreUpdate);
          }
        } else {
          throw err;
        }
      }
      setMembers((prev) =>
        prev.map((m) =>
          m.id === member.id
            ? {
                ...m,
                ...payload,
                photoUrl: payload.photoUrl !== undefined ? payload.photoUrl : m.photoUrl,
              }
            : m
        )
      );
      showToast(`የ${payload.fullName} መረጃ ተስተካክሏል!`);
      return true;
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `members/${member.id}`);
      showToast('የአባሉን መረጃ ማስተካከል አልተቻለም።', true);
      return false;
    }
  };

  // Office permanently deletes a member and revokes any linked login credentials
  const handleDeleteMember = async (member: Member): Promise<boolean> => {
    if (!user) return false;
    try {
      const idxRef = doc(db, 'member_auth_index', member.id);
      const idxSnap = await getDoc(idxRef).catch(() => null);
      if (idxSnap && idxSnap.exists()) {
        const oldKey = (idxSnap.data() as { loginKey?: string }).loginKey;
        if (oldKey) {
          await deleteDoc(doc(db, 'member_logins', oldKey)).catch(() => {});
        }
        await deleteDoc(idxRef).catch(() => {});
      }
      await deleteDoc(doc(db, 'members', member.id));
      setMembers((prev) => prev.filter((m) => m.id !== member.id));
      if (badgeMember?.id === member.id) {
        setBadgeMember(null);
      }
      if (previewMemberId === member.id) {
        setPreviewMemberId(null);
      }
      showToast(`${member.fullName} ከመዝገብ ተሰርዟል።`);
      return true;
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `members/${member.id}`);
      showToast('አባሉን ማጥፋት አልተቻለም።', true);
      return false;
    }
  };

  const handleCreateDemoMember = async (): Promise<
    (IssuedCredentialSlip & { memberId: string }) | null
  > => {
    if (!user) return null;
    const suffix = String(Math.floor(1000 + Math.random() * 9000));
    const fullName = `ዳዊት ተስፋዬ (ሙከራ ${suffix})`;
    const username = suggestUsername('dawit tesfaye', suffix);
    const password = generateOfficePassword(8);
    const memberId = generateMemberDocId();
    const badgeCode = `FGBC-OFF-${suffix}`;
    const deptStatus = {
      ...EMPTY_DEPT_STATUS,
      youth: 'approved' as const,
      bible_study: 'approved' as const,
    };

    let failedPath = `members/${memberId}`;
    try {
      const loginKey = await deriveMemberLoginKey(username, password);
      const demoMemberDoc: Record<string, unknown> = {
        id: memberId,
        badgeCode,
        ownerUid: user.uid,
        fullName,
        phone: '0911223344',
        address: 'ቦሌ መድኃኔዓለም',
        zone: BOLE_ZONES[0],
        householdName: 'የተስፋዬ ቤተሰብ',
        hasSmartphone: true,
        careStatus: 'none',
        pastoralNotes: '',
        username,
        active: true,
        hasCredentials: true,
        registrationType: 'Office (ጽህፈት ቤት)',
        deptStatus,
        absences: { ...ZERO_ABSENCES },
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      try {
        await setDoc(doc(db, 'members', memberId), demoMemberDoc);
      } catch (demoErr) {
        const code =
          typeof demoErr === 'object' && demoErr !== null && 'code' in demoErr
            ? String((demoErr as { code?: unknown }).code || '')
            : '';
        if (code === 'permission-denied') {
          const coreDemoDoc: Record<string, unknown> = { ...demoMemberDoc };
          delete coreDemoDoc.zone;
          delete coreDemoDoc.householdName;
          delete coreDemoDoc.hasSmartphone;
          delete coreDemoDoc.careStatus;
          delete coreDemoDoc.pastoralNotes;
          coreDemoDoc.deptStatus = {
            choir: 'none',
            youth: 'approved',
            deacons: 'none',
            children: 'none',
          };
          coreDemoDoc.absences = {
            choir: 0,
            youth: 0,
            deacons: 0,
            children: 0,
          };
          await setDoc(doc(db, 'members', memberId), coreDemoDoc);
        } else {
          throw demoErr;
        }
      }

      failedPath = `member_logins/${loginKey}`;
      await setDoc(doc(db, 'member_logins', loginKey), {
        memberId,
        username,
        badgeCode,
        active: true,
        issuedByUid: user.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      failedPath = `member_auth_index/${memberId}`;
      await setDoc(doc(db, 'member_auth_index', memberId), {
        memberId,
        username,
        loginKey,
        updatedAt: serverTimestamp(),
      });

      setPreviewMemberId(memberId);
      showToast(`የሙከራ አባል (@${username}) በተሳካ ሁኔታ ተፈጥሯል!`);
      return { memberId, fullName, badgeCode, username, password };
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, failedPath);
      return null;
    }
  };

  // 1-Click Starter Data Seeder (idempotent, deterministic IDs, restores sample data across tabs)
  const handleSeedStarterData = async () => {
    if (!user || !isAnyAdmin) return;
    const skipped: string[] = [];
    const safeSeed = async (label: string, fn: () => Promise<void>) => {
      try {
        await fn();
      } catch (err) {
        const code =
          typeof err === 'object' && err !== null && 'code' in err
            ? String((err as { code?: unknown }).code || 'err')
            : 'err';
        console.warn(`Seed step skipped (${label}):`, err);
        skipped.push(`${label}:${code}`);
      }
    };

    const seedMemberSafe = async (
      memberId: string,
      fullDoc: Record<string, unknown>,
      legacyDept: Record<string, string>,
      legacyAbs: Record<string, number>
    ) => {
      const ref = doc(db, 'members', memberId);
      const snap = await getDoc(ref);
      if (snap.exists()) return;
      try {
        await setDoc(ref, fullDoc);
      } catch (err) {
        const code =
          typeof err === 'object' && err !== null && 'code' in err
            ? String((err as { code?: unknown }).code || '')
            : '';
        if (code === 'permission-denied') {
          const coreDoc: Record<string, unknown> = { ...fullDoc };
          delete coreDoc.zone;
          delete coreDoc.householdName;
          delete coreDoc.hasSmartphone;
          delete coreDoc.baptized;
          delete coreDoc.spiritualStage;
          delete coreDoc.careStatus;
          delete coreDoc.pastoralNotes;
          coreDoc.deptStatus = legacyDept;
          coreDoc.absences = legacyAbs;
          await setDoc(ref, coreDoc);
        } else {
          throw err;
        }
      }
    };

    await user.getIdToken(true).catch(() => {});

    // 1. Pastor daily post (with core-field fallback)
    await safeSeed('pastor_post', async () => {
      const postRef = doc(db, 'church_content', 'pastor_post');
      try {
        await setDoc(postRef, {
          ...DEFAULT_PASTOR_POST,
          updatedBy: user.uid,
          updatedAt: serverTimestamp(),
        });
      } catch {
        await setDoc(postRef, {
          title: DEFAULT_PASTOR_POST.title,
          verse: DEFAULT_PASTOR_POST.verse,
          body: DEFAULT_PASTOR_POST.body,
          weeklyProgram: DEFAULT_PASTOR_POST.weeklyProgram,
          specialProgram: DEFAULT_PASTOR_POST.specialProgram,
          announcement: DEFAULT_PASTOR_POST.announcement,
          prayer: DEFAULT_PASTOR_POST.prayer,
          updatedBy: user.uid,
          updatedAt: serverTimestamp(),
        });
      }
    });

    // 2. Upcoming church events
    await safeSeed('church_events', async () => {
      for (const ev of DEFAULT_CHURCH_EVENTS) {
        const evRef = doc(db, 'church_events', ev.id);
        if (!(await getDoc(evRef)).exists()) {
          await setDoc(evRef, {
            title: ev.title,
            category: ev.category,
            dateLabel: ev.dateLabel,
            location: ev.location,
            speaker: ev.speaker || '',
            rsvpCount: ev.rsvpCount,
            createdByUid: user.uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      }
    });

    // 3. 3 representative sample members (with login bole.member / Bole@2026)
    const m1Id = 'm_00000000000000000000000000000001';
    const m2Id = 'm_00000000000000000000000000000002';
    const m3Id = 'm_00000000000000000000000000000003';

    await safeSeed('members', async () => {
      const loginKey = await deriveMemberLoginKey('bole.member', 'Bole@2026');
      await seedMemberSafe(
        m1Id,
        {
          id: m1Id,
          badgeCode: 'FGBC-OFF-2026',
          ownerUid: user.uid,
          fullName: 'ዳዊት ተስፋዬ',
          phone: '0911223344',
          address: 'ቦሌ መድኃኔዓለም',
          zone: BOLE_ZONES[0],
          householdName: 'የተስፋዬ ቤተሰብ',
          hasSmartphone: true,
          baptized: true,
          spiritualStage: 'ደቀ መዝሙር',
          careStatus: 'none',
          pastoralNotes: '',
          username: 'bole.member',
          active: true,
          hasCredentials: true,
          registrationType: 'Office (ጽህፈት ቤት)',
          deptStatus: { ...EMPTY_DEPT_STATUS, youth: 'approved', bible_study: 'approved' },
          absences: { ...ZERO_ABSENCES },
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        },
        { choir: 'none', youth: 'approved', deacons: 'none', children: 'none' },
        { choir: 0, youth: 0, deacons: 0, children: 0 }
      );
      await setDoc(doc(db, 'member_logins', loginKey), {
        memberId: m1Id,
        username: 'bole.member',
        badgeCode: 'FGBC-OFF-2026',
        active: true,
        issuedByUid: user.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await setDoc(doc(db, 'member_auth_index', m1Id), {
        memberId: m1Id,
        username: 'bole.member',
        loginKey,
        updatedAt: serverTimestamp(),
      });

      await seedMemberSafe(
        m2Id,
        {
          id: m2Id,
          badgeCode: 'FGBC-OFF-2027',
          ownerUid: user.uid,
          fullName: 'ሳራ መኮንን',
          phone: '0912457890',
          address: 'ቦሌ ሚካኤል',
          zone: BOLE_ZONES[1],
          householdName: 'የመኮንን ቤተሰብ',
          hasSmartphone: true,
          baptized: true,
          spiritualStage: 'አገልጋይ',
          careStatus: 'none',
          pastoralNotes: '',
          active: true,
          hasCredentials: false,
          registrationType: 'Office (ጽህፈት ቤት)',
          deptStatus: { ...EMPTY_DEPT_STATUS, worship_choir: 'approved', prayer: 'approved' },
          absences: { ...ZERO_ABSENCES },
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        },
        { choir: 'approved', youth: 'none', deacons: 'none', children: 'none' },
        { choir: 0, youth: 0, deacons: 0, children: 0 }
      );

      await seedMemberSafe(
        m3Id,
        {
          id: m3Id,
          badgeCode: 'FGBC-OFF-2028',
          ownerUid: user.uid,
          fullName: 'አቶ በቀለ ደምሴ',
          phone: '0913784512',
          address: 'ገርጂ ዩኒቲ አካባቢ',
          zone: BOLE_ZONES[2],
          householdName: 'የአቶ በቀለ ቤተሰብ',
          hasSmartphone: false,
          baptized: true,
          spiritualStage: 'ደቀ መዝሙር',
          careStatus: 'illness',
          pastoralNotes: 'በቦሌ ቀጠና 3 በየሳምንቱ የእረኝነት እና የጸሎት ጉብኝት ክትትል የሚደረግላቸው',
          active: true,
          hasCredentials: false,
          registrationType: 'Offline (ጽህፈት ቤት)',
          deptStatus: { ...EMPTY_DEPT_STATUS, fathers: 'approved', prayer: 'pending' },
          absences: { ...ZERO_ABSENCES },
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        },
        { choir: 'none', youth: 'none', deacons: 'approved', children: 'none' },
        { choir: 0, youth: 0, deacons: 0, children: 0 }
      );
    });

    // 4. Sample prayers
    await safeSeed('prayers', async () => {
      const p1Ref = doc(db, 'prayers', 'seed_prayer_1');
      if (!(await getDoc(p1Ref)).exists()) {
        await setDoc(p1Ref, {
          authorUid: user.uid,
          sender: 'ዳዊት ተስፋዬ',
          isAnonymous: false,
          memberDepts: ['youth'],
          text: 'በቦሌ አጥቢያ ለሚደረገው የወጣቶች የወንጌል ስርጭትና የመንፈሳዊ መነቃቃት ፕሮግራም እግዚአብሔር ጸጋውን እንዲያበዛልን እንጸልይ።',
          visibility: 'public',
          amenCount: 1,
          prayed: false,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      const p2Ref = doc(db, 'prayers', 'seed_prayer_2');
      if (!(await getDoc(p2Ref)).exists()) {
        await setDoc(p2Ref, {
          authorUid: user.uid,
          sender: 'ሳራ መኮንን',
          isAnonymous: false,
          memberDepts: ['choir'],
          text: 'ለቤተክርስቲያናችን የታመሙ ቅዱሳን ፈውስ እና ለቤተሰቦቻችን ሰላም ከልብ እንጸልይ።',
          visibility: 'public',
          amenCount: 1,
          prayed: false,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    });

    // 5. Sample tithe receipts
    await safeSeed('receipts', async () => {
      const r1Ref = doc(db, 'receipts', 'FT260410BL01');
      if (!(await getDoc(r1Ref)).exists()) {
        await setDoc(r1Ref, {
          ownerUid: m1Id,
          memberId: m1Id,
          memberName: 'ዳዊት ተስፋዬ',
          phone: '0911223344',
          method: 'CBE Mobile',
          type: 'አስራት (Tithe)',
          amount: 4500,
          ref: 'FT260410BL01',
          status: 'pending',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        await updateDoc(r1Ref, {
          status: 'verified',
          updatedAt: serverTimestamp(),
        });
      }
      const r2Ref = doc(db, 'receipts', 'TB260412BL02');
      if (!(await getDoc(r2Ref)).exists()) {
        await setDoc(r2Ref, {
          ownerUid: m2Id,
          memberId: m2Id,
          memberName: 'ሳራ መኮንን',
          phone: '0912457890',
          method: 'Telebirr',
          type: 'መባ (Offering)',
          amount: 1200,
          ref: 'TB260412BL02',
          status: 'pending',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    });

    // 6. Sample church assets
    await safeSeed('church_assets', async () => {
      const a1Ref = doc(db, 'church_assets', 'seed_asset_1');
      if (!(await getDoc(a1Ref)).exists()) {
        await setDoc(a1Ref, {
          name: 'ዋና አዳራሽ ድምጽ ማጉያ ሲስተም',
          category: 'የድምጽ እና ሚዲያ መሳሪያዎች',
          quantity: 4,
          condition: 'ጥሩ (Good)',
          location: 'ዋናው አዳራሽ',
          serialOrTag: 'BL-AUD-01',
          recordedByUid: user.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      const a2Ref = doc(db, 'church_assets', 'seed_asset_2');
      if (!(await getDoc(a2Ref)).exists()) {
        await setDoc(a2Ref, {
          name: 'የፕሮጀክተር እና LED ስክሪን',
          category: 'የድምጽ እና ሚዲያ መሳሪያዎች',
          quantity: 2,
          condition: 'አዲስ (New)',
          location: 'ሚዲያ ቡዝ',
          serialOrTag: 'BL-VID-02',
          recordedByUid: user.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    });

    // 7. Sample attendance & ministry report
    await safeSeed('attendance', async () => {
      const attRef = doc(db, 'attendance', 'seed_attendance_1');
      if (!(await getDoc(attRef)).exists()) {
        await setDoc(attRef, {
          deptId: 'youth',
          eventName: 'የቅዳሜ የወጣቶች ህብረት',
          eventDate: new Date().toISOString().slice(0, 10),
          presentCount: 64,
          absentCount: 6,
          recordedByUid: user.uid,
          createdAt: serverTimestamp(),
        });
      }
    });

    await safeSeed('ministry_reports', async () => {
      const repRef = doc(db, 'ministry_reports', 'seed_report_1');
      if (!(await getDoc(repRef)).exists()) {
        await setDoc(repRef, {
          deptId: 'youth',
          deptName: 'የወጣቶች ህብረት',
          leaderName: 'ወንድም ሳሙኤል አበበ',
          submittedByUid: user.uid,
          title: 'የወሩ የወጣቶች የቃል ጥናትና የወንጌል ስርጭት ሪፖርት',
          summary:
            'በዚህ ወር በየሳምንቱ ከ60 በላይ ወጣቶች በመጽሐፍ ቅዱስ ጥናትና በጸሎት ጊዜ ተሳትፈዋል፤ 4 አዲስ ወጣቶች ወደ ህብረቱ ተቀላቅለዋል።',
          attendanceAvg: 64,
          needs: 'ለአዲስ አማኞች የመጽሐፍ ቅዱስ ማስተማሪያ መጽሐፍት ድጋፍ',
          acknowledged: false,
          pastorNote: '',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    });

    // 8. Sample finance expense & welcome chat message
    await safeSeed('church_expenses', async () => {
      const expRef = doc(db, 'church_expenses', 'seed_expense_1');
      if (!(await getDoc(expRef)).exists()) {
        await setDoc(expRef, {
          title: 'የድምጽ መሳሪያ ጥገናና ማስተካከያ',
          category: 'የአዳራሽ ጥገና',
          amount: 2500,
          beneficiary: 'የቦሌ ሚዲያ ቡድን',
          note: 'ለእሁድ አምልኮ አገልግሎት የተዘጋጀ',
          status: 'pending_pastor',
          requestedByUid: user.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    });

    await safeSeed('chat_welcome', async () => {
      const profRef = doc(db, 'chat_profiles', user.uid);
      if (!(await getDoc(profRef)).exists()) {
        await setDoc(profRef, {
          chatId: user.uid,
          displayName: user.displayName || 'የቦሌ አጥቢያ መቆጣጠሪያ',
          roleLabel: 'መቆጣጠሪያ',
          bio: 'የቦሌ አጥቢያ የህብረት ቻት እንኳን በደህና መጡ',
          joined: true,
          allowDm: true,
          lastSeenAt: serverTimestamp(),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      const msgRef = doc(db, 'chat_group_messages', 'seed_welcome_1');
      if (!(await getDoc(msgRef)).exists()) {
        await setDoc(msgRef, {
          roomId: 'main',
          senderId: user.uid,
          senderName: user.displayName || 'የቦሌ አጥቢያ መቆጣጠሪያ',
          roleLabel: 'መቆጣጠሪያ',
          text: 'እንኳን ወደ ኢትዮጵያ ሙሉ ወንጌል አማኞች የቦሌ አጥቢያ የጋራ ህብረት ቻት በደህና መጡ! እርስ በርሳችን በፍቅርና በጸሎት እንበረታ።',
          createdAt: serverTimestamp(),
        });
      }
    });

    // 9. Update church_stats/public immediately so home counters flip from 0 to populated
    const seededStats: ChurchStats = {
      memberCount: Math.max(members.length, 3),
      departmentCount: departments.length,
      prayerCount: Math.max(prayers.length, 2),
      attendanceCount: Math.max(attendanceRecords.length, 1),
      verifiedReceiptsCount: Math.max(
        receipts.filter((r) => r.status === 'verified').length,
        1
      ),
      smartphoneCount: Math.max(
        members.filter((m) => m.hasSmartphone !== false).length,
        2
      ),
      nonSmartphoneCount: Math.max(
        members.filter((m) => m.hasSmartphone === false).length,
        1
      ),
    };
    lastSyncedStatsRef.current = JSON.stringify(seededStats);
    setPublicStats(seededStats);
    await safeSeed('church_stats', async () => {
      try {
        await setDoc(doc(db, 'church_stats', 'public'), {
          ...seededStats,
          updatedAt: serverTimestamp(),
        });
      } catch {
        await setDoc(doc(db, 'church_stats', 'public'), {
          memberCount: seededStats.memberCount,
          departmentCount: seededStats.departmentCount,
          prayerCount: seededStats.prayerCount,
          attendanceCount: seededStats.attendanceCount,
          verifiedReceiptsCount: seededStats.verifiedReceiptsCount,
          updatedAt: serverTimestamp(),
        });
      }
    });

    if (skipped.length === 0) {
      showToast('የናሙና መረጃዎች በሙሉ ተሞልተዋል! የአባል መግቢያ፡ bole.member / Bole@2026');
    } else {
      showToast(
        `አብዛኛው ናሙና ተሞልቷል፤ የታለፉ (${skipped.length})፡ ${skipped.slice(0, 4).join(', ')}`,
        true
      );
    }
  };

  const handleSaveChurchConfig = async (config: Omit<ChurchConfig, 'updatedAt'>) => {
    try {
      const norm = (arr?: string[]) =>
        Array.isArray(arr)
          ? Array.from(new Set(arr.map((e) => String(e).trim().toLowerCase()).filter(Boolean))).slice(0, 10)
          : [];
      await setDoc(doc(db, 'church_config', 'main'), {
        pastorEmails: norm(config.pastorEmails),
        financeEmails: norm(config.financeEmails),
        membershipEmails: norm(config.membershipEmails),
        updatedAt: serverTimestamp(),
      });
      showToast('የተፈቀዱ ኢሜይሎች በተሳካ ሁኔታ ተቀምጠዋል!');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'church_config/main');
    }
  };

  // ================= SUPER ADMIN FULL DATA RESET (START FRESH AT 0) =================
  const handleResetAllData = async () => {
    if (!user || !isBootstrappedAdmin) {
      showToast('ይህ እርምጃ ለዋና አስተዳዳሪ ብቻ ነው።', true);
      return;
    }
    const skipped: string[] = [];
    const safeRun = async (label: string, fn: () => Promise<void>) => {
      try {
        await fn();
      } catch (err) {
        const code =
          typeof err === 'object' && err !== null && 'code' in err
            ? String((err as { code?: unknown }).code || 'err')
            : 'err';
        console.warn(`Reset step skipped (${label}):`, err);
        skipped.push(`${label}:${code}`);
      }
    };

    try {
      await user.getIdToken(true).catch(() => {});

      const deleteCollectionDocs = async (colPath: string) => {
        const snap = await getDocs(collection(db, colPath));
        for (const d of snap.docs) {
          await deleteDoc(d.ref).catch((e) => {
            console.warn(`Delete failed (${d.ref.path}):`, e);
          });
        }
      };

      // 1. Delete members' direct_messages, then members
      await safeRun('members', async () => {
        const membersSnap = await getDocs(collection(db, 'members'));
        for (const mDoc of membersSnap.docs) {
          await getDocs(collection(db, 'members', mDoc.id, 'direct_messages'))
            .then((dmSnap) =>
              Promise.all(dmSnap.docs.map((d) => deleteDoc(d.ref).catch(() => {})))
            )
            .catch(() => {});
          await deleteDoc(mDoc.ref).catch((e) => {
            console.warn(`Member delete failed (${mDoc.id}):`, e);
          });
        }
      });

      // 2. Delete member_logins (via member_auth_index since member_logins cannot be listed) and auth index
      await safeRun('member_auth_index', async () => {
        const authIdxSnap = await getDocs(collection(db, 'member_auth_index'));
        for (const idxDoc of authIdxSnap.docs) {
          const loginKey = (idxDoc.data() as { loginKey?: string }).loginKey;
          if (loginKey) {
            await deleteDoc(doc(db, 'member_logins', loginKey)).catch(() => {});
          }
          await deleteDoc(idxDoc.ref).catch(() => {});
        }
      });

      // 3. Delete department private messages across all ministries (legacy-safe per dept)
      for (const deptId of ALL_DEPT_IDS) {
        await safeRun(`dept:${deptId}`, () =>
          deleteCollectionDocs(`departments/${deptId}/messages`)
        );
      }

      // 4. Delete chat threads + messages + group messages + profiles (safe if rules not published yet)
      await safeRun('chat_threads', async () => {
        const threadsSnap = await getDocs(collection(db, 'chat_threads'));
        for (const tDoc of threadsSnap.docs) {
          await deleteCollectionDocs(`chat_threads/${tDoc.id}/messages`).catch(() => {});
          await deleteDoc(tDoc.ref).catch(() => {});
        }
      });
      await safeRun('chat_group_messages', () => deleteCollectionDocs('chat_group_messages'));
      await safeRun('chat_profiles', () => deleteCollectionDocs('chat_profiles'));

      // 5. Delete dynamic operational collections independently
      const collectionsToWipe = [
        'prayers',
        'receipts',
        'attendance',
        'ministry_reports',
        'church_assets',
        'church_expenses',
        'church_events',
        'church_songs',
      ];
      for (const colName of collectionsToWipe) {
        await safeRun(colName, () => deleteCollectionDocs(colName));
      }

      // 6. Reset church_stats/public to 0 (with core 5-field fallback for legacy rules)
      const zeroStats: ChurchStats = {
        memberCount: 0,
        departmentCount: departments.length,
        prayerCount: 0,
        attendanceCount: 0,
        verifiedReceiptsCount: 0,
        smartphoneCount: 0,
        nonSmartphoneCount: 0,
      };
      lastSyncedStatsRef.current = JSON.stringify(zeroStats);
      await safeRun('church_stats', async () => {
        try {
          await setDoc(doc(db, 'church_stats', 'public'), {
            ...zeroStats,
            updatedAt: serverTimestamp(),
          });
        } catch {
          await setDoc(doc(db, 'church_stats', 'public'), {
            memberCount: 0,
            departmentCount: departments.length,
            prayerCount: 0,
            attendanceCount: 0,
            verifiedReceiptsCount: 0,
            updatedAt: serverTimestamp(),
          });
        }
      });

      // 7. Reset pastor_post dailyPrayerCount to 0 (with core-field fallback for legacy rules)
      await safeRun('pastor_post', async () => {
        const safeBody =
          (pastorPost.body || DEFAULT_PASTOR_POST.body).length >= 5
            ? pastorPost.body || DEFAULT_PASTOR_POST.body
            : DEFAULT_PASTOR_POST.body;
        try {
          await setDoc(doc(db, 'church_content', 'pastor_post'), {
            title: pastorPost.title || DEFAULT_PASTOR_POST.title,
            verse: pastorPost.verse || DEFAULT_PASTOR_POST.verse,
            body: safeBody,
            bibleReading: pastorPost.bibleReading || '',
            urgentAnnouncement: '',
            dailyPrayerCount: 0,
            weeklyProgram: pastorPost.weeklyProgram || DEFAULT_PASTOR_POST.weeklyProgram,
            specialProgram: pastorPost.specialProgram || DEFAULT_PASTOR_POST.specialProgram,
            announcement: pastorPost.announcement || '',
            prayer: pastorPost.prayer || DEFAULT_PASTOR_POST.prayer,
            updatedBy: user.uid,
            updatedAt: serverTimestamp(),
          });
        } catch {
          await setDoc(doc(db, 'church_content', 'pastor_post'), {
            title: pastorPost.title || DEFAULT_PASTOR_POST.title,
            verse: pastorPost.verse || DEFAULT_PASTOR_POST.verse,
            body: safeBody,
            weeklyProgram: pastorPost.weeklyProgram || DEFAULT_PASTOR_POST.weeklyProgram,
            specialProgram: pastorPost.specialProgram || DEFAULT_PASTOR_POST.specialProgram,
            announcement: pastorPost.announcement || '',
            prayer: pastorPost.prayer || DEFAULT_PASTOR_POST.prayer,
            updatedBy: user.uid,
            updatedAt: serverTimestamp(),
          });
        }
      });

      // 8. Clear local reading streak / RSVP flags
      try {
        localStorage.removeItem('bole_bible_streak');
        localStorage.removeItem('bole_rsvp_events');
        Object.keys(localStorage).forEach((k) => {
          if (k.startsWith('bole_bible_read_') || k.startsWith('bole_daily_prayed_')) {
            localStorage.removeItem(k);
          }
        });
      } catch {
        // ignore storage errors
      }

      // 9. Clear local state immediately
      setMembers([]);
      setCurrentMember(null);
      setPreviewMemberId(null);
      setDirectMessages([]);
      setPrayers([]);
      setReceipts([]);
      setAttendanceRecords([]);
      setMinistryReports([]);
      setChurchAssets([]);
      setChurchExpenses([]);
      setChurchEvents(DEFAULT_CHURCH_EVENTS);
      setFirestoreEventIds([]);
      setWorshipSongs([]);
      setDeptMessages(
        ALL_DEPT_IDS.reduce(
          (acc, id) => {
            acc[id] = [];
            return acc;
          },
          {} as Record<DeptId, DepartmentMessage[]>
        )
      );
      setPublicStats(zeroStats);
      setBlockedFraudCount(0);

      if (skipped.length === 0) {
        showToast('ሁሉም መረጃዎች በተሳካ ሁኔታ ወደ 0 ዳግም ተጀምረዋል!');
      } else {
        showToast(
          `መረጃዎች ወደ 0 ተጀምረዋል፤ ግን ${skipped.length} ቦታዎች ፈቃድ አልተገኘላቸውም (${skipped.slice(0, 4).join(', ')})። firestore.rules Publish ማድረግዎን ያረጋግጡ።`,
          true
        );
      }
    } catch (err) {
      console.error('Reset all data failed:', err);
      const message = err instanceof Error ? err.message : 'ያልታወቀ ስህተት';
      showToast(`ዳግም ማስጀመር አልተቻለም፡ ${message}`, true);
    }
  };

  // ================= STRICT CONTROL-PAGE-ONLY PORTAL VISIBILITY =================
  // Per user instruction: The portal tabs (ምዕመናን, መጋቢ, ህብረት መሪ, ፋይናንስ, ጽህፈት ቤት, መቆጣጠሪያ)
  // appear EXCLUSIVELY on the Control page (`route === 'all-admin'`), NEVER on other pages!
  const showControlPortalLinks = route === 'all-admin' && isBootstrappedAdmin;

  const controlPortalNavItems = useMemo(() => {
    if (!showControlPortalLinks) return [];
    return [
      { id: 'member' as PortalRoute, label: 'ምዕመናን', icon: <BookOpen className="w-4 h-4" /> },
      { id: 'pastor' as PortalRoute, label: 'መጋቢ', icon: <ShieldCheck className="w-4 h-4" /> },
      { id: 'leader' as PortalRoute, label: 'ህብረት መሪ', icon: <Users className="w-4 h-4" /> },
      { id: 'finance' as PortalRoute, label: 'ፋይናንስ', icon: <Wallet className="w-4 h-4" /> },
      {
        id: 'membership-admin' as PortalRoute,
        label: 'ጽህፈት ቤት',
        icon: <ClipboardList className="w-4 h-4" />,
      },
      {
        id: 'all-admin' as PortalRoute,
        label: 'መቆጣጠሪያ',
        icon: <Settings className="w-4 h-4" />,
      },
    ];
  }, [showControlPortalLinks]);

  const publicPrayers = useMemo(
    () => prayers.filter((p) => p.visibility !== 'pastor'),
    [prayers]
  );

  const myReceipts = useMemo(() => {
    if (!effectiveMember) return [];
    return receipts.filter(
      (r) => r.ownerUid === effectiveMember.id || r.memberId === effectiveMember.id
    );
  }, [effectiveMember, receipts]);

  const homeStats = useMemo<ChurchStats>(() => {
    if (isAnyAdmin) {
      return {
        memberCount: members.length,
        departmentCount: departments.length,
        prayerCount: prayers.length,
        attendanceCount: attendanceRecords.length,
        verifiedReceiptsCount: receipts.filter((r) => r.status === 'verified').length,
        smartphoneCount: members.filter((m) => m.hasSmartphone !== false).length,
        nonSmartphoneCount: members.filter((m) => m.hasSmartphone === false).length,
      };
    }
    return {
      ...publicStats,
      departmentCount: Math.max(publicStats.departmentCount, departments.length),
    };
  }, [attendanceRecords.length, departments.length, isAnyAdmin, members, prayers.length, publicStats, receipts]);

  if (!authReady) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#141917]">
        <FgbcLogo size={56} animated />
      </div>
    );
  }

  const routeTitle =
    route === 'member'
      ? 'የምዕመናን ዲጂታል ህብረት'
      : route === 'pastor'
      ? 'የዋና መጋቢው ዳሽቦርድ'
      : route === 'leader'
      ? 'የህብረት እና ትምህርት መሪዎች'
      : route === 'finance'
      ? 'የፋይናንስ እና ርህራሄ አስተዳደር'
      : route === 'membership-admin'
      ? 'የአባላት መዝገብ እና ጽህፈት ቤት'
      : 'የሲስተም መቆጣጠሪያ ማዕከል';

  return (
    <div className="relative min-h-screen text-white flex flex-col">
      {/* FULL-SCREEN HAVEN SPATIAL LIVING SANCTUARY BACKDROP */}
      <SpatialBackdrop
        ambiance={ambiance}
        darkMode={darkMode}
        brightness={roomBrightness}
        lightsOn={lightsOn}
        videoUrl={worshipVideoUrl}
        sceneVariant={route === 'leader' ? 'fellowship' : 'sanctuary'}
        parallaxRef={parallaxRef}
      />

      <SplashScreen visible={showSplash} onFinish={() => setShowSplash(false)} />

      {/* FROSTED 3-ZONE TOP BAR (shown when authenticated; HomePage uses the centered HAVEN pill bar) */}
      {isAuthenticated && (
        <header className="sticky top-0 z-40 px-3 sm:px-6 pt-3">
          <div className="glass max-w-[1440px] mx-auto px-4 sm:px-6 h-14 rounded-full flex items-center justify-between gap-4">
            {/* Zone 1: Single-line Brand Wordmark */}
            <button
              type="button"
              onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
              className="flex items-center gap-2.5 text-sm sm:text-base font-bold tracking-tight text-white whitespace-nowrap shrink-0"
            >
              <FgbcLogo size={28} />
              <span className="truncate max-w-[200px] sm:max-w-[320px]">{CHURCH_OFFICIAL_NAME}</span>
            </button>

            {/* Zone 2: Portal Navigation Links — STRICTLY ON CONTROL PAGE ONLY */}
            {showControlPortalLinks ? (
              <nav
                className="hidden md:flex items-center gap-1 p-1 rounded-full bg-white/10 border border-white/12 text-xs font-semibold"
                aria-label="ዋና ማውጫ"
              >
                {controlPortalNavItems.map((item) => {
                  const active = route === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => navigateTo(item.id)}
                      className={`px-3.5 py-1.5 rounded-full transition-all whitespace-nowrap shrink-0 ${
                        active
                          ? 'bg-white text-[#181c18] shadow-sm'
                          : 'text-white/80 hover:text-white hover:bg-white/10'
                      }`}
                    >
                      {item.label}
                    </button>
                  );
                })}
              </nav>
            ) : (
              <div className="hidden md:block text-xs font-semibold text-white/80 whitespace-nowrap">
                {routeTitle}
              </div>
            )}

            {/* Zone 3: Single Primary Action */}
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setChatOpen(true)}
                className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-[#8ef0d6]/35 bg-[#3cc4b4]/20 text-xs font-semibold text-[#8ef0d6] hover:bg-[#3cc4b4]/30 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                aria-label="የህብረት ቻት ክፈት"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                <span>ቻት</span>
              </button>
              <button
                type="button"
                onClick={() => setCommandOpen(true)}
                className="hidden sm:inline-flex min-h-[36px] items-center gap-2 px-3.5 py-1.5 rounded-full border border-white/18 bg-white/10 text-xs font-semibold text-white hover:bg-white/20 transition-colors whitespace-nowrap shrink-0"
              >
                <Command className="w-3.5 h-3.5 text-[#8ef0d6]" />
                <span>ፈልግ</span>
                <kbd className="font-mono-num text-[10px] text-white/60">⌘K</kbd>
              </button>
              <button
                type="button"
                onClick={() => setMobileMenuOpen((v) => !v)}
                className="md:hidden min-w-[40px] min-h-[40px] flex items-center justify-center rounded-full bg-white/10 border border-white/15 text-white hover:bg-white/20"
                aria-label="ማውጫ ክፈት"
              >
                {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
              </button>
            </div>
          </div>

          {/* Mobile Frosted Drawer Nav */}
          {mobileMenuOpen && (
            <div className="md:hidden mt-2 glass-strong rounded-3xl px-4 py-3 space-y-1 max-w-[1440px] mx-auto">
              {showControlPortalLinks &&
                controlPortalNavItems.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => navigateTo(item.id)}
                    className={`w-full min-h-[44px] flex items-center gap-3 px-4 py-2.5 rounded-2xl text-sm font-semibold ${
                      route === item.id
                        ? 'bg-white text-[#181c18]'
                        : 'text-white/85 hover:bg-white/10'
                    }`}
                  >
                    {item.icon}
                    <span>{item.label}</span>
                  </button>
                ))}

              <div className="pt-2 mt-2 border-t border-white/14 flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={handleToggleDark}
                  className="min-h-[44px] px-3 py-2 rounded-full text-xs font-semibold text-white/90 inline-flex items-center gap-2 hover:bg-white/10"
                >
                  {darkMode ? (
                    <Sun className="w-4 h-4 text-[#e3fbb0]" />
                  ) : (
                    <Moon className="w-4 h-4 text-[#8ef0d6]" />
                  )}
                  {darkMode ? 'ብርሃን ገጽታ' : 'ምሽት ገጽታ'}
                </button>
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="min-h-[44px] px-3 py-2 rounded-full text-xs font-semibold text-rose-300 inline-flex items-center gap-1.5 hover:bg-rose-500/20"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  ውጣ
                </button>
              </div>
            </div>
          )}
        </header>
      )}

      {/* MAIN CONTENT VIEWPORT */}
      {!isAuthenticated ? (
        <HomePage
          stats={homeStats}
          pastorPost={pastorPost}
          departments={departments}
          events={churchEvents}
          worshipSongs={worshipSongs}
          darkMode={darkMode}
          ambiance={ambiance}
          worshipVideoUrl={worshipVideoUrl}
          signingInGoogle={signingInGoogle}
          signingInMember={signingInMember}
          brightness={roomBrightness}
          lightsOn={lightsOn}
          musicPlaying={musicPlaying}
          parallaxRef={parallaxRef}
          onChangeBrightness={setRoomBrightness}
          onToggleLights={() => setLightsOn((v) => !v)}
          onToggleMusic={setMusicPlaying}
          onToggleDark={handleToggleDark}
          onChangeAmbiance={setAmbiance}
          onChangeWorshipVideoUrl={setWorshipVideoUrl}
          onMemberLogin={handleMemberLogin}
          onGoogleStaffSignIn={handleGoogleStaffSignIn}
          onRsvpEvent={handleRsvpEvent}
          onNotify={showToast}
          loginMode={
            parseHashRoute() === 'member'
              ? 'member-only'
              : parseHashRoute()
              ? 'staff-only'
              : 'both'
          }
        />
      ) : (
        <div className="relative z-10 flex-1 max-w-[1440px] w-full mx-auto px-3 sm:px-6 pt-4 pb-8 flex gap-5">
          {/* DESKTOP SLIM FROSTED SIDEBAR */}
          <aside className="hidden lg:flex flex-col w-60 shrink-0 glass rounded-[32px] p-5 justify-between self-start sticky top-20">
            <div className="space-y-5">
              {/* Motto */}
              <div className="pb-4 border-b border-white/14 space-y-1">
                <p className="text-[11px] font-semibold text-[#8ef0d6]">መሪ ቃል · ዕብራውያን 13፡8</p>
                <p className="text-xs text-white/75 leading-relaxed">
                  “ኢየሱስ ክርስቶስ ትናንትና ዛሬ እስከ ለዘላለምም ያው ነው።”
                </p>
              </div>

              {/* Portal Switcher — ONLY ON CONTROL PAGE */}
              {showControlPortalLinks && (
                <div className="space-y-1">
                  <p className="px-3 text-[11px] font-semibold text-white/50 mb-2">
                    የቤተክርስቲያን ፖርታሎች
                  </p>
                  {controlPortalNavItems.map((item) => {
                    const active = route === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => navigateTo(item.id)}
                        className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-full text-xs font-semibold transition-all ${
                          active
                            ? 'bg-white text-[#181c18] shadow-sm'
                            : 'text-white/80 hover:bg-white/10 hover:text-white'
                        }`}
                      >
                        {item.icon}
                        <span className="truncate">{item.label}</span>
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Quick Utilities */}
              <div className="pt-4 border-t border-white/14 space-y-1">
                <p className="px-3 text-[11px] font-semibold text-white/50 mb-2">ፈጣን መሳሪያዎች</p>
                {effectiveMember && (
                  <button
                    type="button"
                    onClick={() => setBadgeMember(effectiveMember)}
                    className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-full text-xs font-medium text-white/85 hover:bg-white/10 transition-colors"
                  >
                    <QrCode className="w-4 h-4 text-[#8ef0d6]" />
                    <span>ዲጂታል ባጄን ክፈት</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setPrintSheetOpen(true)}
                  className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-full text-xs font-medium text-white/85 hover:bg-white/10 transition-colors"
                >
                  <Printer className="w-4 h-4 text-[#8ef0d6]" />
                  <span>የህትመት ወረቀት (Print)</span>
                </button>
                <button
                  type="button"
                  onClick={handleToggleDark}
                  className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-full text-xs font-medium text-white/85 hover:bg-white/10 transition-colors"
                >
                  {darkMode ? (
                    <Sun className="w-4 h-4 text-[#e3fbb0]" />
                  ) : (
                    <Moon className="w-4 h-4 text-[#8ef0d6]" />
                  )}
                  <span>{darkMode ? 'ብርሃን ድባብ' : 'ምሽት ድባብ'}</span>
                </button>
                <div className="pt-2 px-1">
                  <PWAInstallButton compact />
                </div>
              </div>
            </div>

            {/* Signed-in Account Footer */}
            <div className="pt-4 mt-5 border-t border-white/14 space-y-3">
              <div className="px-2">
                <p className="text-xs font-semibold text-white truncate">
                  {currentMember?.fullName || user?.displayName || 'አባል'}
                </p>
                <p className="text-[11px] font-mono-num text-white/60 truncate mt-0.5">
                  {memberSession ? `@${memberSession.username}` : user?.email}
                </p>
              </div>
              <button
                type="button"
                onClick={handleSignOut}
                className="w-full min-h-[40px] flex items-center justify-center gap-2 px-3 py-2 rounded-full border border-white/18 bg-white/8 hover:bg-rose-500/25 hover:border-rose-300/40 text-xs font-semibold text-white/90 transition-colors"
              >
                <LogOut className="w-3.5 h-3.5" />
                ውጣ (Sign Out)
              </button>
            </div>
          </aside>

          {/* WORKSPACE MAIN PANEL */}
          <main className="flex-1 min-w-0">
            {/* Contextual Workspace Header */}
            <div className="flex flex-wrap items-center justify-between gap-3 mb-5 pb-3.5 border-b border-white/15">
              <div>
                <p className="text-[11px] font-semibold text-[#8ef0d6]">
                  የቦሌ አጥቢያ ዲጂታል ሲስተም
                </p>
                <h1 className="text-lg sm:text-xl font-bold tracking-tight text-white mt-0.5">
                  {routeTitle}
                </h1>
              </div>

              <div className="flex items-center gap-2 lg:hidden">
                <PWAInstallButton compact />
                {effectiveMember && (
                  <button
                    type="button"
                    onClick={() => setBadgeMember(effectiveMember)}
                    className="min-h-[40px] px-3 py-1.5 rounded-full border border-white/18 bg-white/10 text-xs font-semibold text-white inline-flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <QrCode className="w-3.5 h-3.5 text-[#8ef0d6]" />
                    ባጅ
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setPrintSheetOpen(true)}
                  className="min-h-[40px] px-3 py-1.5 rounded-full border border-white/18 bg-white/10 text-xs font-semibold text-white inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  <Printer className="w-3.5 h-3.5" />
                  Print
                </button>
              </div>
            </div>

            {route === 'member' && (
              <MemberPortal
                currentMember={effectiveMember}
                isStaffPreview={Boolean(isAnyAdmin && !memberSession)}
                allMembers={isAnyAdmin ? members : []}
                previewMemberId={previewMemberId}
                onSelectPreviewMember={setPreviewMemberId}
                onCreateDemoMember={isAnyAdmin ? handleCreateDemoMember : undefined}
                ambiance={ambiance}
                darkMode={darkMode}
                brightness={roomBrightness}
                lightsOn={lightsOn}
                musicPlaying={musicPlaying}
                worshipVideoUrl={worshipVideoUrl}
                onChangeBrightness={setRoomBrightness}
                onToggleLights={() => setLightsOn((v) => !v)}
                onToggleMusic={setMusicPlaying}
                onChangeAmbiance={setAmbiance}
                pastorPost={pastorPost}
                events={churchEvents}
                worshipSongs={worshipSongs}
                departments={departments}
                deptMessages={deptMessages}
                directMessages={directMessages}
                myReceipts={myReceipts}
                publicPrayers={publicPrayers}
                onRequestJoinDept={handleRequestJoinDept}
                onPrayDailyTopic={handlePrayDailyTopic}
                onRsvpEvent={handleRsvpEvent}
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
                  events={churchEvents}
                  worshipSongs={worshipSongs}
                  prayers={prayers}
                  attendanceRecords={attendanceRecords}
                  ministryReports={ministryReports}
                  expenses={churchExpenses}
                  onPublishPastorPost={handlePublishPastorPost}
                  onCreateEvent={handleCreateEvent}
                  onDeleteEvent={handleDeleteEvent}
                  onCreateWorshipSong={handleCreateWorshipSong}
                  onDeleteWorshipSong={handleDeleteWorshipSong}
                  onSeedStarterData={handleSeedStarterData}
                  onUpdateDepartmentControl={handleUpdateDepartmentControl}
                  onTogglePrayerPrayed={handleTogglePrayerPrayed}
                  onSendDirectMessage={handleSendDirectMessage}
                  onUpdateMemberCare={handleUpdateMemberCare}
                  onAcknowledgeReport={handleAcknowledgeReport}
                  onDecideExpense={handleDecideExpense}
                  onOpenPrintSheet={() => setPrintSheetOpen(true)}
                  onOpenBadge={(m) => setBadgeMember(m)}
                  onNotify={showToast}
                />
              ) : (
                <AccessDeniedPanel onSignOut={handleSignOut} />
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
                  ministryReports={ministryReports}
                  onDecideMemberJoin={handleDecideMemberJoin}
                  onSendDepartmentMessage={handleSendDepartmentMessage}
                  onSaveAttendance={handleSaveAttendance}
                  onSubmitMinistryReport={handleSubmitMinistryReport}
                  onNotify={showToast}
                />
              ) : (
                <AccessDeniedPanel onSignOut={handleSignOut} />
              ))}

            {route === 'finance' &&
              (isFinance ? (
                <FinancePortal
                  receipts={receipts}
                  expenses={churchExpenses}
                  blockedFraudCount={blockedFraudCount}
                  isPastor={isPastor}
                  onUpdateReceiptStatus={handleUpdateReceiptStatus}
                  onCreateExpense={handleCreateExpense}
                  onDecideExpense={handleDecideExpense}
                  onNotify={showToast}
                />
              ) : (
                <AccessDeniedPanel onSignOut={handleSignOut} />
              ))}

            {route === 'membership-admin' &&
              (isMembershipAdmin ? (
                <MembershipAdminPortal
                  members={members}
                  departments={departments}
                  assets={churchAssets}
                  onSeedStarterData={handleSeedStarterData}
                  onRegisterOfficeMember={handleRegisterOfficeMember}
                  registrationError={registrationError}
                  onClearRegistrationError={() => setRegistrationError(null)}
                  onResetMemberCredentials={handleResetMemberCredentials}
                  onUpdateMember={handleUpdateMember}
                  onDeleteMember={handleDeleteMember}
                  onAddChurchAsset={handleAddChurchAsset}
                  onDeleteChurchAsset={handleDeleteChurchAsset}
                  onOpenBadge={(m) => setBadgeMember(m)}
                  onNotify={showToast}
                />
              ) : (
                <AccessDeniedPanel onSignOut={handleSignOut} />
              ))}

            {route === 'all-admin' &&
              (isBootstrappedAdmin ? (
                <AllAdminPortal
                  churchConfig={churchConfig}
                  departments={departments}
                  departmentSecrets={departmentSecrets}
                  members={members}
                  userEmail={user?.email || ''}
                  onSaveConfig={handleSaveChurchConfig}
                  onNavigate={navigateTo}
                  onCreateDemoMember={handleCreateDemoMember}
                  onSeedStarterData={handleSeedStarterData}
                  onResetAllData={handleResetAllData}
                  onPreviewAsMember={(memberId) => {
                    setPreviewMemberId(memberId);
                    navigateTo('member');
                  }}
                  onNotify={showToast}
                />
              ) : (
                <AccessDeniedPanel onSignOut={handleSignOut} />
              ))}
          </main>
        </div>
      )}

      {/* QUIET FROSTED FOOTER */}
      <footer className="relative z-10 border-t border-white/12 bg-black/25 backdrop-blur-md py-3.5 px-6">
        <div className="max-w-[1440px] mx-auto flex flex-wrap items-center justify-between gap-2 text-xs text-white/70">
          <span>{CHURCH_OFFICIAL_NAME}</span>
          <span>“ኢየሱስ ክርስቶስ ትናንትና ዛሬ እስከ ለዘላለምም ያው ነው።” · ዕብ 13፡8</span>
        </div>
      </footer>

      {/* MODALS & OVERLAYS */}
      <BadgeModal
        member={badgeMember}
        departments={departments}
        onClose={() => {
          setBadgeMember(null);
          if (parseBadgeHashId()) {
            window.location.hash = isAuthenticated ? `#/${route}` : '';
          }
        }}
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
        showPortalLinks={showControlPortalLinks}
        canSearchMembers={isAnyAdmin}
        darkMode={darkMode}
        onToggleDark={handleToggleDark}
        onNavigate={navigateTo}
        onOpenBadge={() => {
          if (effectiveMember) setBadgeMember(effectiveMember);
          else showToast('የግል ባጅ ለማየት አባል ይምረጡ ወይም በአባልነት መለያዎ ይግቡ።', true);
        }}
        onOpenPrintSheet={() => setPrintSheetOpen(true)}
        members={members}
        onSelectMemberBadge={(m) => setBadgeMember(m)}
      />

      <OfflineIndicator />

      {isAuthenticated && (
        <CommunityChat
          open={chatOpen}
          onClose={() => setChatOpen(false)}
          chatId={user ? user.uid : memberSession?.memberId || ''}
          defaultDisplayName={
            user
              ? user.displayName || user.email?.split('@')[0] || 'የአመራር አባል'
              : effectiveMember?.fullName || 'አባል'
          }
          defaultRoleLabel={
            isBootstrappedAdmin
              ? 'መቆጣጠሪያ'
              : isPastor
              ? 'መጋቢ'
              : isFinance
              ? 'ፋይናንስ'
              : isMembershipAdmin
              ? 'ጽህፈት ቤት'
              : 'አባል'
          }
          defaultAvatarUrl={user ? user.photoURL || undefined : effectiveMember?.photoUrl || undefined}
          isAdmin={isAnyAdmin}
          onNotify={showToast}
        />
      )}

      {/* HAVEN GLASS TOAST */}
      {toast && <SpatialToast msg={toast.msg} isError={toast.isError} />}
    </div>
  );
}

function AccessDeniedPanel({ onSignOut }: { onSignOut: () => void }) {
  return (
    <div className="glass max-w-md mx-auto my-12 rounded-[32px] p-7 text-center space-y-3">
      <h2 className="text-base font-bold text-white">
        ይህ ገጽ ለተፈቀደላቸው የቤተክርስቲያን መሪዎች ብቻ ነው
      </h2>
      <p className="text-xs text-white/75 leading-relaxed">
        የገቡበት መለያ ለዚህ ገጽ ፈቃድ የለውም። እባክዎ ወጥተው በተፈቀደው መለያ ይግቡ።
      </p>
      <button
        type="button"
        onClick={onSignOut}
        className="spatial-mint-btn min-h-[44px] px-5 py-2.5 rounded-full text-xs"
      >
        ውጣ እና በሌላ መለያ ግባ
      </button>
    </div>
  );
}

export default function App() {
  const [standaloneBadgeId, setStandaloneBadgeId] = useState<string | null>(() =>
    parseBadgeHashId()
  );

  useEffect(() => {
    const syncBadgeRoute = () => {
      setStandaloneBadgeId(parseBadgeHashId());
    };
    window.addEventListener('hashchange', syncBadgeRoute);
    return () => window.removeEventListener('hashchange', syncBadgeRoute);
  }, []);

  if (standaloneBadgeId) {
    return (
      <ErrorBoundary>
        <StandaloneBadgeView memberId={standaloneBadgeId} />
      </ErrorBoundary>
    );
  }

  return (
    <ErrorBoundary>
      <AppContent />
    </ErrorBoundary>
  );
}
