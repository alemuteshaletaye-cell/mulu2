import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, User as FirebaseUser } from 'firebase/auth';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  DocumentData,
  getDoc,
  getDocFromServer,
  getDocs,
  getDocsFromServer,
  increment,
  limit,
  onSnapshot,
  orderBy,
  query,
  QueryDocumentSnapshot,
  serverTimestamp,
  setDoc,
  startAfter,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  AlertCircle,
  ClipboardList,
  Command,
  Eye,
  EyeOff,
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
  DepartmentRosterEntry,
  DepartmentSecret,
  DeptId,
  DeptStatusValue,
  DirectMessage,
  EMPTY_DEPT_STATUS,
  EventCategory,
  ExpenseCategory,
  Member,
  MemberApplication,
  MemberLoginDoc,
  MemberSession,
  MinistryReport,
  NameCorrectionRequest,
  PasswordResetRequest,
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
import firebaseConfig from '../firebase-applet-config.json';
import {
  completeFirstLoginPasswordChange,
  createMemberAccountWithoutAdminLogout,
  deleteOrphanMemberAuthAccount,
  isPasswordChangeError,
  isSyntheticMemberEmail,
  isValidRealEmail,
  signInMemberWithId,
} from './utils/firebaseMemberAuth';
import { RETENTION_MS, isExpired, useNowTick } from './utils/retention';
import {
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
import { MemberProfileMenu } from './components/MemberProfileMenu';
import { PastorPortal } from './components/PastorPortal';
import { LeaderPortal } from './components/LeaderPortal';
import { FinancePortal } from './components/FinancePortal';
import {
  IssuedCredentialSlip,
  MembershipAdminPortal,
} from './components/MembershipAdminPortal';
import { saveExtendedProfile } from './utils/extendedProfile';
import type { MemberExtendedProfile } from './types';
import { AllAdminPortal } from './components/AllAdminPortal';
import { OfflineIndicator, PWAInstallButton } from './components/PWAControls';
import { SpatialBackdrop } from './components/spatial/SpatialBackdrop';
import { SpatialToast } from './components/spatial/SpatialWidgets';
import { StandaloneBadgeView } from './components/StandaloneBadgeView';
import { PublicApplicationView } from './components/PublicApplicationView';
import { CommunityChat } from './components/CommunityChat';
import { toMillis, useAppIconBadge, useSeenTimestamp } from './hooks/useAppNotifications';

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

const PAGE_SIZE = 20;

const mergeUniqueById = <T extends { id: string; createdAt?: unknown }>(
  primary: T[],
  secondary: T[]
): T[] => {
  const map = new Map<string, T>();
  secondary.forEach((item) => map.set(item.id, item));
  primary.forEach((item) => map.set(item.id, item));
  return sortDescByCreatedAt(Array.from(map.values()));
};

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
  const [explicitHashRoute, setExplicitHashRoute] = useState<PortalRoute | null>(() =>
    parseHashRoute()
  );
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
  const [memberLoginError, setMemberLoginError] = useState<string | null>(null);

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
  const [leaderDeptIds, setLeaderDeptIds] = useState<DeptId[]>([]);
  const [deptMessages, setDeptMessages] = useState<Record<DeptId, DepartmentMessage[]>>(() =>
    ALL_DEPT_IDS.reduce(
      (acc, id) => {
        acc[id] = [];
        return acc;
      },
      {} as Record<DeptId, DepartmentMessage[]>
    )
  );
  const [deptRoster, setDeptRoster] = useState<Record<DeptId, DepartmentRosterEntry[]>>(() =>
    ALL_DEPT_IDS.reduce(
      (acc, id) => {
        acc[id] = [];
        return acc;
      },
      {} as Record<DeptId, DepartmentRosterEntry[]>
    )
  );
  const [memberRosterStatus, setMemberRosterStatus] = useState<
    Partial<Record<DeptId, DeptStatusValue>>
  >({});
  const [memberRosterAbsences, setMemberRosterAbsences] = useState<
    Partial<Record<DeptId, number>>
  >({});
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
  const [nameRequests, setNameRequests] = useState<NameCorrectionRequest[]>([]);
  const [passwordResetRequests, setPasswordResetRequests] = useState<PasswordResetRequest[]>([]);
  const [memberApplications, setMemberApplications] = useState<MemberApplication[]>([]);
  const [myNameRequests, setMyNameRequests] = useState<NameCorrectionRequest[]>([]);
  const [myPrivatePrayers, setMyPrivatePrayers] = useState<PrayerRequest[]>([]);
  const [olderDirectMessages, setOlderDirectMessages] = useState<DirectMessage[]>([]);
  const [hasMoreDirectMessages, setHasMoreDirectMessages] = useState(false);
  const [loadingMoreDirectMessages, setLoadingMoreDirectMessages] = useState(false);
  const directMsgCursorRef = useRef<QueryDocumentSnapshot<DocumentData> | null>(null);

  const [olderPrayers, setOlderPrayers] = useState<PrayerRequest[]>([]);
  const [hasMorePrayers, setHasMorePrayers] = useState(false);
  const [loadingMorePrayers, setLoadingMorePrayers] = useState(false);
  const prayerCursorRef = useRef<QueryDocumentSnapshot<DocumentData> | null>(null);

  const [olderPrivatePrayers, setOlderPrivatePrayers] = useState<PrayerRequest[]>([]);
  const [hasMorePrivatePrayers, setHasMorePrivatePrayers] = useState(false);
  const [loadingMorePrivatePrayers, setLoadingMorePrivatePrayers] = useState(false);
  const privatePrayerCursorRef = useRef<QueryDocumentSnapshot<DocumentData> | null>(null);

  const [olderDeptMessages, setOlderDeptMessages] = useState<Record<DeptId, DepartmentMessage[]>>(() =>
    ALL_DEPT_IDS.reduce(
      (acc, id) => {
        acc[id] = [];
        return acc;
      },
      {} as Record<DeptId, DepartmentMessage[]>
    )
  );
  const [hasMoreDeptMessages, setHasMoreDeptMessages] = useState<Partial<Record<DeptId, boolean>>>({});
  const [loadingMoreDeptMessages, setLoadingMoreDeptMessages] = useState(false);
  const deptMsgCursorsRef = useRef<Partial<Record<DeptId, QueryDocumentSnapshot<DocumentData> | null>>>({});

  const [myAmenPrayerIds, setMyAmenPrayerIds] = useState<Record<string, boolean>>({});
  const [chatUnreadTimestamps, setChatUnreadTimestamps] = useState<{
    group: number[];
    dmA: number[];
    dmB: number[];
  }>({ group: [], dmA: [], dmB: [] });
  const [blockedFraudCount, setBlockedFraudCount] = useState(0);

  const lastSyncedStatsRef = useRef<string>('');
  const initialStaffRoutedRef = useRef(false);
  const verifyingMemberLoginRef = useRef(false);
  const checkedAmenIdsRef = useRef<Set<string>>(new Set());
  const togglingAmenRef = useRef<Set<string>>(new Set());

  const showToast = useCallback((msg: string, isError = false) => {
    setToast({ msg, isError });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), toast.isError ? 8000 : 3800);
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
      setExplicitHashRoute(next);
      if (next) setRoute(next);
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, [authReady, openBadgeByHashId]);

  const navigateTo = useCallback((nextRoute: PortalRoute) => {
    setRoute(nextRoute);
    setExplicitHashRoute(nextRoute);
    setMobileMenuOpen(false);
    window.location.hash = `#/${nextRoute}`;
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  // Firebase Auth listener (Leadership / Staff AND Firebase-Auth Members)
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setAuthReady(true);
      if (!firebaseUser) {
        initialStaffRoutedRef.current = false;
        setMemberSession(null);
        setCurrentMember(null);
      } else {
        const emailLower = (firebaseUser.email || '').toLowerCase();
        const isLikelyStaff =
          BOOTSTRAPPED_ADMIN_EMAILS.includes(emailLower) && Boolean(firebaseUser.emailVerified);
        if (!isLikelyStaff && (isSyntheticMemberEmail(firebaseUser.email) || !firebaseUser.emailVerified)) {
          // Wait for handleMemberLogin to verify members/{uid} when signing in manually
          if (verifyingMemberLoginRef.current) return;
          const derivedUsername = (firebaseUser.email || '').split('@')[0] || 'member';
          getDoc(doc(db, 'members', firebaseUser.uid))
            .then((snap) => {
              if (!snap.exists()) {
                signOut(auth).catch(() => {});
                setMemberSession(null);
                setCurrentMember(null);
                return;
              }
              const mData = { ...(snap.data() as Member), id: snap.id };
              if (mData.active === false) {
                signOut(auth).catch(() => {});
                setMemberSession(null);
                setCurrentMember(null);
                return;
              }
              setCurrentMember(mData);
              setMemberSession((prev) =>
                prev && prev.memberId === firebaseUser.uid
                  ? prev
                  : {
                      memberId: firebaseUser.uid,
                      username: mData.username || derivedUsername,
                      badgeCode: mData.badgeCode || '',
                      loginKey: 'firebase-auth',
                    }
              );
            })
            .catch((err) => {
              const code =
                typeof err === 'object' && err !== null && 'code' in err
                  ? String((err as { code?: unknown }).code || '')
                  : '';
              console.warn('Could not verify persisted member session:', err);
              // Do NOT sign the member out on transient offline / unavailable errors
              if (code === 'unavailable' || code === 'failed-precondition') {
                return;
              }
              signOut(auth).catch(() => {});
              setMemberSession(null);
              setCurrentMember(null);
            });
        }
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
  const isDeptLeader = leaderDeptIds.length > 0;

  // Smart default landing route for authenticated staff / leaders / members
  useEffect(() => {
    if (memberSession && !user) {
      if (route !== 'member') navigateTo('member');
      return;
    }
    if (!authReady || !user || (!isAnyAdmin && !isDeptLeader) || initialStaffRoutedRef.current) return;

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
    isDeptLeader,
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
              deptId: dept.id,
              leaderEmail: '',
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
          } else {
            setPastorPost(DEFAULT_PASTOR_POST);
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
      setNameRequests([]);
      setMyNameRequests([]);
      setMyPrivatePrayers([]);
      setOlderDirectMessages([]);
      setHasMoreDirectMessages(false);
      directMsgCursorRef.current = null;
      setOlderPrayers([]);
      setHasMorePrayers(false);
      prayerCursorRef.current = null;
      setOlderPrivatePrayers([]);
      setHasMorePrivatePrayers(false);
      privatePrayerCursorRef.current = null;
      setMyAmenPrayerIds({});
      checkedAmenIdsRef.current.clear();
      setChatUnreadTimestamps({ group: [], dmA: [], dmB: [] });
      setLeaderDeptIds([]);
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

      let dmFallbackUnsub: (() => void) | null = null;
      setOlderDirectMessages([]);
      directMsgCursorRef.current = null;
      setHasMoreDirectMessages(false);
      unsubs.push(
        onSnapshot(
          query(
            collection(db, 'members', activeMemberId, 'direct_messages'),
            where('memberId', '==', activeMemberId),
            orderBy('createdAt', 'desc'),
            limit(PAGE_SIZE)
          ),
          (snap) => {
            const list: DirectMessage[] = [];
            snap.forEach((d) => list.push({ ...(d.data() as DirectMessage), id: d.id }));
            setDirectMessages(sortDescByCreatedAt(list));
            if (snap.docs.length === PAGE_SIZE) {
              directMsgCursorRef.current = directMsgCursorRef.current || snap.docs[snap.docs.length - 1];
              setHasMoreDirectMessages(true);
            } else {
              setHasMoreDirectMessages(false);
            }
          },
          (err) => {
            console.warn('Direct messages ordered read fallback:', err.message);
            dmFallbackUnsub = onSnapshot(
              query(
                collection(db, 'members', activeMemberId, 'direct_messages'),
                where('memberId', '==', activeMemberId),
                limit(PAGE_SIZE)
              ),
              (snap) => {
                const list: DirectMessage[] = [];
                snap.forEach((d) => list.push({ ...(d.data() as DirectMessage), id: d.id }));
                setDirectMessages(sortDescByCreatedAt(list));
                setHasMoreDirectMessages(false);
              },
              (fbErr) => console.warn('Direct messages read skipped:', fbErr.message)
            );
          }
        )
      );
      unsubs.push(() => {
        if (dmFallbackUnsub) dmFallbackUnsub();
      });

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

      unsubs.push(
        onSnapshot(
          query(
            collection(db, 'name_correction_requests'),
            where('requesterUid', '==', activeMemberId),
            limit(20)
          ),
          (snap) => {
            const list: NameCorrectionRequest[] = [];
            snap.forEach((d) =>
              list.push({ ...(d.data() as NameCorrectionRequest), id: d.id })
            );
            setMyNameRequests(sortDescByCreatedAt(list));
          },
          (err) => console.warn('My name requests read skipped:', err.message)
        )
      );

      let privPrayerFallbackUnsub: (() => void) | null = null;
      setOlderPrivatePrayers([]);
      privatePrayerCursorRef.current = null;
      setHasMorePrivatePrayers(false);
      unsubs.push(
        onSnapshot(
          query(
            collection(db, 'prayers'),
            where('authorUid', '==', activeMemberId),
            orderBy('createdAt', 'desc'),
            limit(PAGE_SIZE)
          ),
          (snap) => {
            const list: PrayerRequest[] = [];
            snap.forEach((d) => {
              const data = d.data() as PrayerRequest;
              if (data.visibility === 'pastor') {
                list.push({ ...data, id: d.id });
              }
            });
            setMyPrivatePrayers(sortDescByCreatedAt(list));
            if (snap.docs.length === PAGE_SIZE) {
              privatePrayerCursorRef.current =
                privatePrayerCursorRef.current || snap.docs[snap.docs.length - 1];
              setHasMorePrivatePrayers(true);
            } else {
              setHasMorePrivatePrayers(false);
            }
          },
          (err) => {
            console.warn('My private prayers ordered read fallback:', err.message);
            privPrayerFallbackUnsub = onSnapshot(
              query(
                collection(db, 'prayers'),
                where('authorUid', '==', activeMemberId),
                limit(PAGE_SIZE)
              ),
              (snap) => {
                const list: PrayerRequest[] = [];
                snap.forEach((d) => {
                  const data = d.data() as PrayerRequest;
                  if (data.visibility === 'pastor') {
                    list.push({ ...data, id: d.id });
                  }
                });
                setMyPrivatePrayers(sortDescByCreatedAt(list));
                setHasMorePrivatePrayers(false);
              },
              (fbErr) => console.warn('My private prayers read skipped:', fbErr.message)
            );
          }
        )
      );
      unsubs.push(() => {
        if (privPrayerFallbackUnsub) privPrayerFallbackUnsub();
      });
    } else {
      setMyNameRequests([]);
      setMyPrivatePrayers([]);
      setOlderPrivatePrayers([]);
      privatePrayerCursorRef.current = null;
      setHasMorePrivatePrayers(false);
    }

    // 2. Prayers (Latest 20 live + cursor pagination; Admins/Pastors see all; Members see public only)
    setOlderPrayers([]);
    prayerCursorRef.current = null;
    setHasMorePrayers(false);
    let prayersFallbackUnsub: (() => void) | null = null;
    if (isAnyAdmin) {
      unsubs.push(
        onSnapshot(
          query(collection(db, 'prayers'), orderBy('createdAt', 'desc'), limit(PAGE_SIZE)),
          (snap) => {
            const list: PrayerRequest[] = [];
            snap.forEach((d) => list.push({ ...(d.data() as PrayerRequest), id: d.id }));
            setPrayers(sortDescByCreatedAt(list));
            if (snap.docs.length === PAGE_SIZE) {
              prayerCursorRef.current = prayerCursorRef.current || snap.docs[snap.docs.length - 1];
              setHasMorePrayers(true);
            } else {
              setHasMorePrayers(false);
            }
          },
          (err) => {
            console.warn('Admin prayers ordered read fallback:', err.message);
            prayersFallbackUnsub = onSnapshot(
              query(collection(db, 'prayers'), limit(PAGE_SIZE)),
              (snap) => {
                const list: PrayerRequest[] = [];
                snap.forEach((d) => list.push({ ...(d.data() as PrayerRequest), id: d.id }));
                setPrayers(sortDescByCreatedAt(list));
                setHasMorePrayers(false);
              },
              (fbErr) => console.warn('Admin prayers read skipped:', fbErr.message)
            );
          }
        )
      );
    } else {
      unsubs.push(
        onSnapshot(
          query(
            collection(db, 'prayers'),
            where('visibility', '==', 'public'),
            orderBy('createdAt', 'desc'),
            limit(PAGE_SIZE)
          ),
          (snap) => {
            const list: PrayerRequest[] = [];
            snap.forEach((d) => list.push({ ...(d.data() as PrayerRequest), id: d.id }));
            setPrayers(sortDescByCreatedAt(list));
            if (snap.docs.length === PAGE_SIZE) {
              prayerCursorRef.current = prayerCursorRef.current || snap.docs[snap.docs.length - 1];
              setHasMorePrayers(true);
            } else {
              setHasMorePrayers(false);
            }
          },
          (err) => {
            console.warn('Public prayers ordered read fallback:', err.message);
            prayersFallbackUnsub = onSnapshot(
              query(
                collection(db, 'prayers'),
                where('visibility', '==', 'public'),
                limit(PAGE_SIZE)
              ),
              (snap) => {
                const list: PrayerRequest[] = [];
                snap.forEach((d) => list.push({ ...(d.data() as PrayerRequest), id: d.id }));
                setPrayers(sortDescByCreatedAt(list));
                setHasMorePrayers(false);
              },
              (fbErr) => console.warn('Public prayers read skipped:', fbErr.message)
            );
          }
        )
      );
    }
    unsubs.push(() => {
      if (prayersFallbackUnsub) prayersFallbackUnsub();
    });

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
          collection(db, 'members'),
          (snap) => {
            const list: Member[] = [];
            snap.forEach((d) => list.push({ ...(d.data() as Member), id: d.id }));
            setMembers(sortDescByCreatedAt(list));
          },
          (err) => console.warn('Members read skipped:', err.message)
        )
      );

      unsubs.push(
        onSnapshot(
          collection(db, 'receipts'),
          (snap) => {
            const list: TitheReceipt[] = [];
            snap.forEach((d) => list.push({ ...(d.data() as TitheReceipt), id: d.id }));
            setReceipts(sortDescByCreatedAt(list));
          },
          (err) => console.warn('Admin receipts read skipped:', err.message)
        )
      );

      unsubs.push(
        onSnapshot(
          collection(db, 'attendance'),
          (snap) => {
            const list: AttendanceRecord[] = [];
            snap.forEach((d) => list.push({ ...(d.data() as AttendanceRecord), id: d.id }));
            setAttendanceRecords(sortDescByCreatedAt(list));
          },
          (err) => console.warn('Attendance read skipped:', err.message)
        )
      );

      unsubs.push(
        onSnapshot(
          collection(db, 'ministry_reports'),
          (snap) => {
            const list: MinistryReport[] = [];
            snap.forEach((d) => list.push({ ...(d.data() as MinistryReport), id: d.id }));
            setMinistryReports(sortDescByCreatedAt(list));
          },
          (err) => console.warn('Ministry reports read skipped:', err.message)
        )
      );

      unsubs.push(
        onSnapshot(
          collection(db, 'church_assets'),
          (snap) => {
            const list: ChurchAsset[] = [];
            snap.forEach((d) => list.push({ ...(d.data() as ChurchAsset), id: d.id }));
            setChurchAssets(sortDescByCreatedAt(list));
          },
          (err) => console.warn('Church assets read skipped:', err.message)
        )
      );

      unsubs.push(
        onSnapshot(
          collection(db, 'church_expenses'),
          (snap) => {
            const list: ChurchExpense[] = [];
            snap.forEach((d) => list.push({ ...(d.data() as ChurchExpense), id: d.id }));
            setChurchExpenses(sortDescByCreatedAt(list));
          },
          (err) => console.warn('Church expenses read skipped:', err.message)
        )
      );

      unsubs.push(
        onSnapshot(
          query(collection(db, 'name_correction_requests'), limit(100)),
          (snap) => {
            const list: NameCorrectionRequest[] = [];
            snap.forEach((d) =>
              list.push({ ...(d.data() as NameCorrectionRequest), id: d.id })
            );
            setNameRequests(sortDescByCreatedAt(list));
          },
          (err) => console.warn('Name correction requests read skipped:', err.message)
        )
      );

      unsubs.push(
        onSnapshot(
          query(collection(db, 'password_reset_requests'), limit(100)),
          (snap) => {
            const list: PasswordResetRequest[] = [];
            snap.forEach((d) =>
              list.push({ ...(d.data() as PasswordResetRequest), id: d.id })
            );
            setPasswordResetRequests(sortDescByCreatedAt(list));
          },
          (err) => console.warn('Password reset requests read skipped:', err.message)
        )
      );

      unsubs.push(
        onSnapshot(
          query(collection(db, 'member_applications'), limit(100)),
          (snap) => {
            const list: MemberApplication[] = [];
            snap.forEach((d) =>
              list.push({ ...(d.data() as MemberApplication), id: d.id })
            );
            setMemberApplications(sortDescByCreatedAt(list));
          },
          (err) => console.warn('Member applications read skipped:', err.message)
        )
      );
    } else if (user?.emailVerified && user.email) {
      const normalizedEmail = user.email.trim().toLowerCase();
      unsubs.push(
        onSnapshot(
          query(collection(db, 'department_secrets'), where('leaderEmail', '==', normalizedEmail)),
          (snap) => {
            const assigned: DeptId[] = [];
            const next = { ...DEFAULT_DEPARTMENT_SECRETS };
            snap.forEach((d) => {
              const id = d.id as DeptId;
              assigned.push(id);
              next[id] = {
                ...(d.data() as DepartmentSecret),
                deptId: id,
              };
            });
            setLeaderDeptIds(assigned);
            setDepartmentSecrets(next);
          },
          (err) => {
            setLeaderDeptIds([]);
            console.warn('Leader assignment check skipped:', err.message);
          }
        )
      );
    } else {
      setLeaderDeptIds([]);
    }

    // Lightweight unread chat watcher — STRICTLY for Member portal sessions (never staff/admin portals)
    if (activeMemberId) {
      let groupFallbackUnsub: (() => void) | null = null;
      const collectGroupTs = (snap: { forEach: (cb: (d: { data: () => unknown }) => void) => void }) => {
        const groupTs: number[] = [];
        snap.forEach((d) => {
          const data = d.data() as { senderId?: string; createdAt?: unknown };
          if (data.senderId && data.senderId !== activeMemberId) {
            const ms = toMillis(data.createdAt);
            if (ms > 0) groupTs.push(ms);
          }
        });
        setChatUnreadTimestamps((prev) => ({ ...prev, group: groupTs }));
      };
      unsubs.push(
        onSnapshot(
          query(
            collection(db, 'chat_group_messages'),
            where('roomId', '==', 'main'),
            orderBy('createdAt', 'desc'),
            limit(PAGE_SIZE)
          ),
          collectGroupTs,
          (err) => {
            console.warn('Chat group ordered badge read fallback:', err.message);
            groupFallbackUnsub = onSnapshot(
              query(
                collection(db, 'chat_group_messages'),
                where('roomId', '==', 'main'),
                limit(PAGE_SIZE)
              ),
              collectGroupTs,
              (fbErr) => console.warn('Chat group badge read skipped:', fbErr.message)
            );
          }
        )
      );
      unsubs.push(() => {
        if (groupFallbackUnsub) groupFallbackUnsub();
      });
      unsubs.push(
        onSnapshot(
          query(collection(db, 'chat_threads'), where('idA', '==', activeMemberId), limit(25)),
          (snap) => {
            const ts: number[] = [];
            snap.forEach((d) => {
              const data = d.data() as { lastSenderId?: string; updatedAt?: unknown };
              if (data.lastSenderId && data.lastSenderId !== activeMemberId) {
                const ms = toMillis(data.updatedAt);
                if (ms > 0) ts.push(ms);
              }
            });
            setChatUnreadTimestamps((prev) => ({ ...prev, dmA: ts }));
          },
          (err) => console.warn('Chat dmA badge read skipped:', err.message)
        )
      );
      unsubs.push(
        onSnapshot(
          query(collection(db, 'chat_threads'), where('idB', '==', activeMemberId), limit(25)),
          (snap) => {
            const ts: number[] = [];
            snap.forEach((d) => {
              const data = d.data() as { lastSenderId?: string; updatedAt?: unknown };
              if (data.lastSenderId && data.lastSenderId !== activeMemberId) {
                const ms = toMillis(data.updatedAt);
                if (ms > 0) ts.push(ms);
              }
            });
            setChatUnreadTimestamps((prev) => ({ ...prev, dmB: ts }));
          },
          (err) => console.warn('Chat dmB badge read skipped:', err.message)
        )
      );
    } else {
      setChatUnreadTimestamps({ group: [], dmA: [], dmB: [] });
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

  // Subscribe to ALL 10 of the logged-in member's own fixed roster docs (single source of truth for Member view & revocation)
  useEffect(() => {
    if (!authReady || !activeMemberId) {
      setMemberRosterStatus({});
      setMemberRosterAbsences({});
      return;
    }
    const unsubs = ALL_DEPT_IDS.map((deptId) =>
      onSnapshot(
        doc(db, 'departments', deptId, 'roster', activeMemberId),
        (snap) => {
          if (snap.exists()) {
            const data = snap.data() as Partial<DepartmentRosterEntry>;
            const st = data.status;
            setMemberRosterStatus((prev) => ({
              ...prev,
              [deptId]: st === 'approved' || st === 'pending' ? st : 'none',
            }));
            setMemberRosterAbsences((prev) => ({
              ...prev,
              [deptId]: Math.max(0, Math.floor(Number(data.absences || 0))),
            }));
          } else {
            setMemberRosterStatus((prev) => ({ ...prev, [deptId]: 'none' }));
            setMemberRosterAbsences((prev) => ({ ...prev, [deptId]: 0 }));
          }
        },
        (err) => console.warn(`Roster status check (${deptId}) skipped:`, err.message)
      )
    );
    return () => {
      unsubs.forEach((fn) => fn());
    };
  }, [activeMemberId, authReady]);

  // Subscribe to PII-free department roster for ALL 10 depts when Admin (Pastor/Admin/Leader views), or assigned depts for leaders
  const rosterWatchKey = useMemo(() => {
    if (!authReady || !user) return '';
    if (isAnyAdmin) return ALL_DEPT_IDS.join(',');
    return leaderDeptIds.join(',');
  }, [authReady, isAnyAdmin, leaderDeptIds, user]);

  useEffect(() => {
    if (!authReady || !user || !rosterWatchKey) return;
    const deptIds = rosterWatchKey.split(',').filter(Boolean) as DeptId[];
    const unsubs = deptIds.map((deptId) =>
      onSnapshot(
        query(collection(db, 'departments', deptId, 'roster'), where('deptId', '==', deptId)),
        (snap) => {
          const list: DepartmentRosterEntry[] = [];
          snap.forEach((d) =>
            list.push({ ...(d.data() as DepartmentRosterEntry), memberId: d.id, deptId })
          );
          setDeptRoster((prev) => ({
            ...prev,
            [deptId]: list.sort((a, b) => a.fullName.localeCompare(b.fullName)),
          }));
        },
        (err) => console.warn(`Dept ${deptId} roster read skipped:`, err.message)
      )
    );
    return () => {
      unsubs.forEach((fn) => fn());
    };
  }, [authReady, rosterWatchKey, user]);

  // For non-admin department leaders: subscribe to attendance & ministry_reports scoped strictly to their deptId(s)
  const leaderDeptKey = useMemo(() => leaderDeptIds.join(','), [leaderDeptIds]);
  useEffect(() => {
    if (!authReady || !user || isAnyAdmin || !leaderDeptKey) return;
    const deptIds = leaderDeptKey.split(',').filter(Boolean) as DeptId[];
    const attByDept: Partial<Record<DeptId, AttendanceRecord[]>> = {};
    const repByDept: Partial<Record<DeptId, MinistryReport[]>> = {};
    const unsubs: (() => void)[] = [];

    deptIds.forEach((deptId) => {
      unsubs.push(
        onSnapshot(
          query(collection(db, 'attendance'), where('deptId', '==', deptId)),
          (snap) => {
            const list: AttendanceRecord[] = [];
            snap.forEach((d) => list.push({ ...(d.data() as AttendanceRecord), id: d.id }));
            attByDept[deptId] = list;
            const merged = Object.values(attByDept).flat() as AttendanceRecord[];
            setAttendanceRecords(sortDescByCreatedAt(merged));
          },
          (err) => console.warn(`Leader attendance (${deptId}) read skipped:`, err.message)
        )
      );
      unsubs.push(
        onSnapshot(
          query(collection(db, 'ministry_reports'), where('deptId', '==', deptId)),
          (snap) => {
            const list: MinistryReport[] = [];
            snap.forEach((d) => list.push({ ...(d.data() as MinistryReport), id: d.id }));
            repByDept[deptId] = list;
            const merged = Object.values(repByDept).flat() as MinistryReport[];
            setMinistryReports(sortDescByCreatedAt(merged));
          },
          (err) => console.warn(`Leader reports (${deptId}) read skipped:`, err.message)
        )
      );
    });

    return () => {
      unsubs.forEach((fn) => fn());
    };
  }, [authReady, isAnyAdmin, leaderDeptKey, user]);

  // Subscribe ONLY to department messages where roster.status == 'approved', assigned leader, or Admin
  const approvedDeptKey = useMemo(() => {
    if (!isAuthenticated) return '';
    if (isAnyAdmin) return ALL_DEPT_IDS.join(',');
    const approved = ALL_DEPT_IDS.filter((id) => memberRosterStatus[id] === 'approved');
    return Array.from(new Set([...approved, ...leaderDeptIds])).join(',');
  }, [isAnyAdmin, isAuthenticated, leaderDeptIds, memberRosterStatus]);

  useEffect(() => {
    if (!authReady || !isAuthenticated) return;
    const allowedSet = new Set(approvedDeptKey.split(',').filter(Boolean) as DeptId[]);
    // Immediately clear messages for any department the user no longer has access to (e.g. removed by leader)
    setDeptMessages((prev) => {
      let changed = false;
      const next = { ...prev };
      ALL_DEPT_IDS.forEach((id) => {
        if (!allowedSet.has(id) && next[id].length > 0) {
          next[id] = [];
          changed = true;
        }
      });
      return changed ? next : prev;
    });
    setOlderDeptMessages((prev) => {
      let changed = false;
      const next = { ...prev };
      ALL_DEPT_IDS.forEach((id) => {
        if (!allowedSet.has(id) && next[id].length > 0) {
          next[id] = [];
          delete deptMsgCursorsRef.current[id];
          changed = true;
        }
      });
      return changed ? next : prev;
    });
    if (allowedSet.size === 0) return;
    const fallbacks: Array<() => void> = [];
    const unsubs = Array.from(allowedSet).map((deptId) =>
      onSnapshot(
        query(
          collection(db, 'departments', deptId, 'messages'),
          where('deptId', '==', deptId),
          orderBy('createdAt', 'desc'),
          limit(PAGE_SIZE)
        ),
        (snap) => {
          const list: DepartmentMessage[] = [];
          snap.forEach((d) => list.push({ ...(d.data() as DepartmentMessage), id: d.id }));
          setDeptMessages((prev) => ({ ...prev, [deptId]: sortDescByCreatedAt(list) }));
          if (snap.docs.length === PAGE_SIZE) {
            deptMsgCursorsRef.current[deptId] =
              deptMsgCursorsRef.current[deptId] || snap.docs[snap.docs.length - 1];
            setHasMoreDeptMessages((prev) => ({ ...prev, [deptId]: true }));
          } else {
            setHasMoreDeptMessages((prev) => ({ ...prev, [deptId]: false }));
          }
        },
        (err) => {
          console.warn(`Dept ${deptId} ordered messages read fallback:`, err.message);
          const fbUnsub = onSnapshot(
            query(
              collection(db, 'departments', deptId, 'messages'),
              where('deptId', '==', deptId),
              limit(PAGE_SIZE)
            ),
            (snap) => {
              const list: DepartmentMessage[] = [];
              snap.forEach((d) => list.push({ ...(d.data() as DepartmentMessage), id: d.id }));
              setDeptMessages((prev) => ({ ...prev, [deptId]: sortDescByCreatedAt(list) }));
              setHasMoreDeptMessages((prev) => ({ ...prev, [deptId]: false }));
            },
            (fbErr) => console.warn(`Dept ${deptId} messages read skipped:`, fbErr.message)
          );
          fallbacks.push(fbUnsub);
        }
      )
    );
    return () => {
      unsubs.forEach((fn) => fn());
      fallbacks.forEach((fn) => fn());
    };
  }, [approvedDeptKey, authReady, isAuthenticated]);

  // ================= AUTH HANDLERS =================
  const handleMemberLogin = async (rawIdentifier: string, rawPassword: string) => {
    setMemberLoginError(null);
    const trimmed = rawIdentifier.trim();
    // Only treat as email when '@' separates a local part and domain (so "@abebe.k" is still handled as a username)
    const isEmailAttempt = /^[^\s@]+@[^\s@]+$/.test(trimmed);
    const cleanId = isEmailAttempt ? trimmed.toLowerCase() : normalizeUsername(trimmed);
    const validId = isEmailAttempt ? isValidRealEmail(cleanId) : isValidUsername(cleanId);
    if (!validId || rawPassword.length < 6) {
      const msg = isEmailAttempt
        ? 'እባክዎ ትክክለኛ ኢሜይል እና የይለፍ ቃል (ቢያንስ 6 ፊደላት/ቁጥሮች) ያስገቡ።'
        : 'የተሳሳተ የተጠቃሚ ስም ወይም የይለፍ ቃል ነው (ቢያንስ 6 ፊደላት/ቁጥሮች)።';
      setMemberLoginError(msg);
      showToast(msg, true);
      return;
    }
    setSigningInMember(true);
    verifyingMemberLoginRef.current = true;
    try {
      // Authenticate via real Firebase Authentication (either REAL email OR synthetic `<username>@members.bolefgbc.app`)
      let cred;
      try {
        cred = await signInMemberWithId(cleanId, rawPassword);
      } catch (firstAuthErr) {
        const firstCode =
          typeof firstAuthErr === 'object' && firstAuthErr !== null && 'code' in firstAuthErr
            ? String((firstAuthErr as { code?: unknown }).code || '')
            : '';
        // Retry once with trimmed password if user accidentally pasted trailing/leading whitespace
        if (
          (firstCode === 'auth/invalid-credential' || firstCode === 'auth/wrong-password') &&
          rawPassword.trim() !== rawPassword &&
          rawPassword.trim().length >= 6
        ) {
          cred = await signInMemberWithId(cleanId, rawPassword.trim());
        } else {
          throw firstAuthErr;
        }
      }
      const memberUid = cred.user.uid;

      let badgeCode = '';
      try {
        let mSnap;
        try {
          mSnap = await getDoc(doc(db, 'members', memberUid));
        } catch (readErr) {
          const readCode =
            typeof readErr === 'object' && readErr !== null && 'code' in readErr
              ? String((readErr as { code?: unknown }).code || '')
              : '';
          // Retry once after token refresh on transient permission/connectivity delays right after sign-in
          if (
            readCode === 'permission-denied' ||
            readCode === 'unavailable' ||
            readCode === 'failed-precondition'
          ) {
            await cred.user.getIdToken(true).catch(() => {});
            await new Promise((r) => setTimeout(r, 400));
            mSnap = await getDocFromServer(doc(db, 'members', memberUid));
          } else {
            throw readErr;
          }
        }
        if (!mSnap.exists()) {
          await signOut(auth).catch(() => {});
          setMemberSession(null);
          setCurrentMember(null);
          const msg = `በ「${cleanId}」 መግባት ተችሏል፤ ግን የአባልነት መዝገቡ (members/${memberUid.slice(0, 8)}…) በዳታቤዝ አልተገኘም። መለያው ተሰርዞ ወይም የቀድሞ ምዝገባው ተቋርጦ ሊሆን ይችላል — ጽህፈት ቤት ያነጋግሩ።`;
          setMemberLoginError(msg);
          showToast(msg, true);
          return;
        }
        const mData = { ...(mSnap.data() as Member), id: mSnap.id };
        if (mData.active === false) {
          await signOut(auth).catch(() => {});
          setMemberSession(null);
          setCurrentMember(null);
          const msg = 'ይህ የአባልነት መግቢያ በጽህፈት ቤት ታግዷል።';
          setMemberLoginError(msg);
          showToast(msg, true);
          return;
        }
        badgeCode = mData.badgeCode || '';
        setCurrentMember(mData);
      } catch (err) {
        const errCode =
          typeof err === 'object' && err !== null && 'code' in err
            ? String((err as { code?: unknown }).code || '')
            : '';
        await signOut(auth).catch(() => {});
        setMemberSession(null);
        setCurrentMember(null);
        console.warn('Member profile load after Firebase Auth login failed:', err);
        const msg =
          errCode === 'unavailable'
            ? 'የኢንተርኔት ወይም የFirestore ግንኙነት ለጊዜው ተቋርጧል (unavailable)። እባክዎ ትንሽ ቆይተው እንደገና ይሞክሩ።'
            : `መገለጫዎን ማንበብ አልተቻለም (${errCode || 'unknown'})። እባክዎ እንደገና ይሞክሩ።`;
        setMemberLoginError(msg);
        showToast(msg, true);
        return;
      }

      setMemberLoginError(null);
      setMemberSession({
        memberId: memberUid,
        username: isEmailAttempt ? cleanId : cleanId,
        badgeCode,
        loginKey: 'firebase-auth',
      });
      navigateTo('member');
      showToast(`እንኳን ደህና መጡ ${isEmailAttempt ? cleanId : `@${cleanId}`}!`);
    } catch (err) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code?: unknown }).code || '')
          : '';
      let msg: string;
      if (code === 'auth/operation-not-allowed') {
        msg =
          'በFirebase Console → Authentication → Sign-in method ውስጥ Email/Password መብራት አለበት። (auth/operation-not-allowed)';
      } else if (
        code === 'auth/invalid-credential' ||
        code === 'auth/wrong-password' ||
        code === 'auth/user-not-found'
      ) {
        msg = isEmailAttempt
          ? `ኢሜይሉ ወይም የይለፍ ቃሉ አልተዛመደም። እባክዎ በምዝገባ ጊዜ የተሰጠውን ኢሜይልና ፓስወርድ ያረጋግጡ። (${code})`
          : `የተጠቃሚ ስም ወይም ኮድ አልተዛመደም። 1) በምዝገባ ወቅት Gmail/ኢሜይል ከተሰጠዎት በUsername ሳይሆን በኢሜይልዎ ይግቡ። 2) የድሮ (m_...) መለያ ከሆነ በጽህፈት ቤት ገጽ «ወደ Auth አዛውር»ን ይጫኑ። (${code})`;
      } else if (code === 'auth/too-many-requests') {
        msg = `በተደጋጋሚ የተሳሳተ ሙከራ ተደርጓል። ትንሽ ቆይተው እንደገና ይሞክሩ። (${code})`;
      } else if (code === 'auth/network-request-failed') {
        msg = `የኢንተርኔት ግንኙነት ችግር ተከስቷል። እባክዎ ኔትዎርክዎን አረጋግጠው እንደገና ይሞክሩ። (${code})`;
      } else {
        const message = err instanceof Error ? err.message : 'መግባት አልተቻለም።';
        msg = `የመግቢያ ስህተት (${code || 'unknown'})፡ ${message}`;
      }
      setMemberLoginError(msg);
      showToast(msg, true);
    } finally {
      verifyingMemberLoginRef.current = false;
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
    try {
      if (auth.currentUser) {
        await signOut(auth);
      }
    } catch (err) {
      console.warn('Sign out warning:', err);
    }
    showToast('ከሲስተሙ ወጥተዋል።');
    window.location.hash = '';
    setExplicitHashRoute(null);
    setRoute('member');
  };

  // Single source of truth for Pastor/Admin/Member UI: overlay roster status & absences onto member records
  const rosterByDeptAndMember = useMemo(() => {
    const map = new Map<string, DepartmentRosterEntry>();
    ALL_DEPT_IDS.forEach((deptId) => {
      (deptRoster[deptId] || []).forEach((r) => {
        map.set(`${deptId}__${r.memberId}`, r);
      });
    });
    return map;
  }, [deptRoster]);

  const membersWithRoster = useMemo<Member[]>(() => {
    if (!isAnyAdmin) return members;
    return members.map((m) => {
      const deptStatus: Partial<Record<DeptId, DeptStatusValue>> = {};
      const absences: Partial<Record<DeptId, number>> = {};
      ALL_DEPT_IDS.forEach((deptId) => {
        const entry = rosterByDeptAndMember.get(`${deptId}__${m.id}`);
        deptStatus[deptId] = entry?.status || 'none';
        absences[deptId] = entry?.absences ?? 0;
      });
      return { ...m, deptStatus, absences };
    });
  }, [isAnyAdmin, members, rosterByDeptAndMember]);

  // Count legacy members.deptStatus entries ('approved'|'pending') missing from roster (for pre-publish backfill awareness)
  const unsyncedRosterCount = useMemo(() => {
    if (!isAnyAdmin) return 0;
    let count = 0;
    members.forEach((m) => {
      ALL_DEPT_IDS.forEach((deptId) => {
        const legacySt = m.deptStatus?.[deptId];
        if (legacySt === 'approved' || legacySt === 'pending') {
          if (!rosterByDeptAndMember.has(`${deptId}__${m.id}`)) {
            count += 1;
          }
        }
      });
    });
    return count;
  }, [isAnyAdmin, members, rosterByDeptAndMember]);

  const effectiveMember = useMemo(() => {
    if (memberSession && currentMember) {
      const deptStatus: Partial<Record<DeptId, DeptStatusValue>> = {};
      const absences: Partial<Record<DeptId, number>> = {};
      ALL_DEPT_IDS.forEach((deptId) => {
        deptStatus[deptId] = memberRosterStatus[deptId] || 'none';
        absences[deptId] = memberRosterAbsences[deptId] ?? 0;
      });
      return { ...currentMember, deptStatus, absences };
    }
    return null;
  }, [
    currentMember,
    memberRosterAbsences,
    memberRosterStatus,
    memberSession,
  ]);

  // ================= FIRESTORE MUTATION HANDLERS =================
  const reportMutationError = useCallback(
    (err: unknown, opType: OperationType, path: string, actionLabel: string) => {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code?: unknown }).code || '')
          : '';
      const rawMsg = err instanceof Error ? err.message : String(err);
      console.error(`Firestore ${opType} failed (${path}):`, err);
      if (code === 'permission-denied' || rawMsg.toLowerCase().includes('permission')) {
        showToast(
          `${actionLabel} አልተቻለም — ፈቃድ ተከልክሏል። የተጠቃሚ ሚናዎን ወይም የመረጃውን መስክ ያረጋግጡ። (${path})`,
          true
        );
      } else if (code === 'unavailable' || rawMsg.toLowerCase().includes('offline')) {
        showToast(`${actionLabel} አልተቻለም — የኢንተርኔት ግንኙነትዎን ያረጋግጡ።`, true);
      } else {
        showToast(`${actionLabel} አልተቻለም፡ ${rawMsg.slice(0, 120)}`, true);
      }
    },
    [showToast]
  );

  const handleRequestJoinDept = async (deptId: DeptId): Promise<boolean> => {
    if (!effectiveMember) {
      showToast('ህብረት ለመጠየቅ እባክዎ በአባልነት መለያዎ ይግቡ።', true);
      return false;
    }
    const deptName = departments.find((d) => d.id === deptId)?.name || deptId;
    const rosterRef = doc(db, 'departments', deptId, 'roster', effectiveMember.id);
    const safeName = (effectiveMember.fullName || 'አባል').trim().slice(0, 120);
    const currentStatus = memberRosterStatus[deptId] || 'none';
    const currentAbs = Math.min(500, Math.max(0, Math.floor(Number(memberRosterAbsences[deptId] || 0))));
    try {
      if (currentStatus === 'approved') {
        showToast(`ቀድሞውኑ የ${deptName} ጸደቀ አባል ነዎት።`);
        return true;
      }
      if (currentStatus === 'pending') {
        showToast(`የ${deptName} ጥያቄዎ ቀድሞ ተልኳል።`);
        return true;
      }
      // Single source of truth: write join request strictly to departments/{deptId}/roster/{uid}
      const existingSnap = await getDoc(rosterRef).catch(() => null);
      if (existingSnap && existingSnap.exists()) {
        await updateDoc(rosterRef, {
          status: 'pending',
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(rosterRef, {
          memberId: effectiveMember.id,
          deptId,
          fullName: safeName,
          status: 'pending',
          absences: currentAbs,
          updatedAt: serverTimestamp(),
        });
      }
      setMemberRosterStatus((prev) => ({ ...prev, [deptId]: 'pending' }));
      showToast(`ወደ ${deptName} የመቀላቀል ጥያቄዎ ለህብረቱ መሪ ተልኳል!`);
      return true;
    } catch (err) {
      reportMutationError(
        err,
        OperationType.WRITE,
        `departments/${deptId}/roster/${effectiveMember.id}`,
        `ወደ ${deptName} የመቀላቀል ጥያቄ`
      );
      return false;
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
      reportMutationError(err, OperationType.UPDATE, 'church_content/pastor_post', 'የዕለቱ ጸሎት ምዝገባ');
    }
  };

  const handleRsvpEvent = async (
    event: ChurchEvent,
    response: 'attending' | 'declined' = 'attending'
  ) => {
    const field = response === 'declined' ? 'declinedCount' : 'rsvpCount';
    const toastMsg =
      response === 'declined'
        ? `ለ"${event.title}" አልገኝም የሚል ምላሽዎ ተመዝግቧል።`
        : `ለ"${event.title}" መገኘትዎ ተመዝግቧል! እንኳን ደህና መጡ።`;
    if (firestoreEventIds.includes(event.id)) {
      try {
        await updateDoc(doc(db, 'church_events', event.id), {
          [field]: increment(1),
          updatedAt: serverTimestamp(),
        });
        showToast(toastMsg);
      } catch (err) {
        reportMutationError(err, OperationType.UPDATE, `church_events/${event.id}`, 'የመገኘት ምዝገባ');
      }
      return;
    }
    setChurchEvents((prev) =>
      prev.map((ev) =>
        ev.id === event.id
          ? {
              ...ev,
              rsvpCount: response === 'attending' ? ev.rsvpCount + 1 : ev.rsvpCount,
              declinedCount:
                response === 'declined' ? Number(ev.declinedCount || 0) + 1 : Number(ev.declinedCount || 0),
            }
          : ev
      )
    );
    showToast(toastMsg);
  };

  const handleCreateEvent = async (payload: {
    title: string;
    programType?: 'weekly' | 'special';
    category: EventCategory;
    dateLabel: string;
    location: string;
    speaker?: string;
    wordMinister?: string;
    programLeader?: string;
    prayerLeader?: string;
    worshipTeam?: string;
    specialService?: string;
    description?: string;
    allowRsvp?: boolean;
  }) => {
    if (!user) return;
    try {
      const eventData: Record<string, unknown> = {
        title: payload.title.trim().slice(0, 160),
        programType: payload.programType === 'weekly' ? 'weekly' : 'special',
        category: payload.category,
        dateLabel: payload.dateLabel.trim().slice(0, 120),
        location: (payload.location.trim() || 'ዋናው አዳራሽ — ቦሌ').slice(0, 160),
        rsvpCount: 0,
        declinedCount: 0,
        allowRsvp: payload.allowRsvp !== false,
        createdByUid: user.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (payload.speaker?.trim()) eventData.speaker = payload.speaker.trim().slice(0, 120);
      if (payload.wordMinister?.trim()) eventData.wordMinister = payload.wordMinister.trim().slice(0, 120);
      if (payload.programLeader?.trim()) eventData.programLeader = payload.programLeader.trim().slice(0, 120);
      if (payload.prayerLeader?.trim()) eventData.prayerLeader = payload.prayerLeader.trim().slice(0, 120);
      if (payload.worshipTeam?.trim()) eventData.worshipTeam = payload.worshipTeam.trim().slice(0, 120);
      if (payload.specialService?.trim()) eventData.specialService = payload.specialService.trim().slice(0, 160);
      if (payload.description?.trim()) eventData.description = payload.description.trim().slice(0, 600);
      await addDoc(collection(db, 'church_events'), eventData);
      showToast(`አዲሱ ፕሮግራም "${payload.title}" ለምዕመናን ታትሟል!`);
    } catch (err) {
      reportMutationError(err, OperationType.CREATE, 'church_events', 'ፕሮግራም መፍጠር');
    }
  };

  const handleDeleteEvent = async (eventId: string) => {
    if (!firestoreEventIds.includes(eventId)) {
      setChurchEvents((prev) => prev.filter((ev) => ev.id !== eventId));
      showToast('የናሙና ፕሮግራሙ ከዝርዝሩ ተወግዷል።');
      return;
    }
    try {
      await deleteDoc(doc(db, 'church_events', eventId));
      showToast('ፕሮግራሙ ተሰርዟል።');
    } catch (err) {
      reportMutationError(err, OperationType.DELETE, `church_events/${eventId}`, 'ፕሮግራም መሰረዝ');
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
      reportMutationError(err, OperationType.CREATE, 'church_songs', 'መዝሙር መጨመር');
    }
  };

  const handleDeleteWorshipSong = async (songId: string) => {
    try {
      await deleteDoc(doc(db, 'church_songs', songId));
      showToast('መዝሙሩ ከዕለቱ ዝርዝር ተሰርዟል።');
    } catch (err) {
      reportMutationError(err, OperationType.DELETE, `church_songs/${songId}`, 'መዝሙር መሰረዝ');
    }
  };

  const handleSubmitTithe = async (payload: {
    type: TitheReceipt['type'];
    amount: number;
    ref: string;
  }) => {
    if (!effectiveMember) return;
    const cleanRef = payload.ref.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
    const receiptPath = `receipts/${cleanRef}`;
    try {
      await setDoc(doc(db, 'receipts', cleanRef), {
        ownerUid: effectiveMember.id,
        memberId: effectiveMember.id,
        memberName: effectiveMember.fullName,
        phone: effectiveMember.phone,
        method: cleanRef.startsWith('FT') ? 'CBE Mobile' : 'Telebirr',
        type: payload.type,
        amount: payload.amount,
        ref: cleanRef,
        status: 'pending',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      showToast('ደረሰኝዎ በተሳካ ሁኔታ ወደ ፋይናንስ ክፍል ተልኳል!');
    } catch (err) {
      if (err instanceof Error && err.message.toLowerCase().includes('permission')) {
        setBlockedFraudCount((c) => c + 1);
        showToast(
          `ማስጠንቀቂያ! የትራንዛክሽን ቁጥር (${cleanRef}) ቀድሞ ተመዝግቧል ወይም አልተፈቀደም።`,
          true
        );
        return;
      }
      reportMutationError(err, OperationType.CREATE, receiptPath, 'ደረሰኝ መላክ');
    }
  };

  const handleSubmitPrayer = async (payload: {
    text: string;
    visibility: 'public' | 'pastor';
    isAnonymous: boolean;
  }) => {
    const authorUid = effectiveMember?.id || user?.uid;
    if (!authorUid) {
      showToast('ጸሎት ለመላክ እባክዎ በመለያዎ ይግቡ።', true);
      return;
    }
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
        amenCount: 0,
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
      reportMutationError(err, OperationType.CREATE, 'prayers', 'የጸሎት ርዕስ መላክ');
    }
  };

  const handleJoinPrayer = async (prayer: PrayerRequest) => {
    const myUid = activeMemberId || user?.uid;
    if (!myUid) {
      showToast('አሜን ለመምረጥ እባክዎ በመለያዎ ይግቡ።', true);
      return;
    }
    if (prayer.visibility !== 'public') return;
    if (togglingAmenRef.current.has(prayer.id)) return;
    togglingAmenRef.current.add(prayer.id);

    const amenRef = doc(db, 'prayers', prayer.id, 'amens', myUid);
    const prayerRef = doc(db, 'prayers', prayer.id);

    try {
      const currentlyLiked = Boolean(myAmenPrayerIds[prayer.id]);
      const batch = writeBatch(db);
      if (currentlyLiked) {
        batch.delete(amenRef);
        batch.update(prayerRef, {
          amenCount: increment(-1),
          updatedAt: serverTimestamp(),
        });
      } else {
        batch.set(amenRef, {
          prayerId: prayer.id,
          uid: myUid,
          createdAt: serverTimestamp(),
        });
        batch.update(prayerRef, {
          amenCount: increment(1),
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
      setMyAmenPrayerIds((prev) => ({ ...prev, [prayer.id]: !currentlyLiked }));
      checkedAmenIdsRef.current.add(prayer.id);
      if (!currentlyLiked) {
        showToast('አሜን! አብረው ስለጸለዩ እግዚአብሔር ይባርክዎ።');
      } else {
        showToast('የአሜን ምልክትዎ ተነስቷል።');
      }
    } catch (err) {
      // Reconcile state with server if the user already voted on another device/tab
      const snap = await getDoc(amenRef).catch(() => null);
      if (snap) {
        setMyAmenPrayerIds((prev) => ({ ...prev, [prayer.id]: snap.exists() }));
        checkedAmenIdsRef.current.add(prayer.id);
        showToast(
          snap.exists()
            ? 'ቀድሞውኑ አሜን ብለዋል — እንደገና ሲነኩ ማንሳት ይችላሉ።'
            : 'ምልክትዎን ማዘመን አልተቻለም። እባክዎ እንደገና ይሞክሩ።',
          !snap.exists()
        );
        return;
      }
      reportMutationError(err, OperationType.UPDATE, `prayers/${prayer.id}`, 'አሜን መመዝገብ');
    } finally {
      togglingAmenRef.current.delete(prayer.id);
    }
  };

  const handleMarkDirectMessageRead = async (msgId: string) => {
    if (!effectiveMember) return;
    try {
      await updateDoc(doc(db, 'members', effectiveMember.id, 'direct_messages', msgId), {
        read: true,
      });
    } catch (err) {
      reportMutationError(
        err,
        OperationType.UPDATE,
        `members/${effectiveMember.id}/direct_messages/${msgId}`,
        'መልዕክት ምልክት ማድረግ'
      );
    }
  };

  const handleUpdateMyPhoto = async (photoUrl: string): Promise<boolean> => {
    if (!memberSession || !currentMember) {
      showToast('ፎቶ ለመቀየር እባክዎ በአባልነት መለያዎ ይግቡ።', true);
      return false;
    }
    try {
      await updateDoc(doc(db, 'members', memberSession.memberId), {
        photoUrl,
        updatedAt: serverTimestamp(),
      });
      setCurrentMember((prev) => (prev ? { ...prev, photoUrl } : prev));
      showToast('የመገለጫ ፎቶዎ በተሳካ ሁኔታ ተዘምኗል!');
      return true;
    } catch (err) {
      reportMutationError(
        err,
        OperationType.UPDATE,
        `members/${memberSession.memberId}`,
        'ፎቶ ማዘመን'
      );
      return false;
    }
  };

  const handleRequestNameCorrection = async (
    requestedFullName: string,
    reason: string
  ): Promise<boolean> => {
    if (!memberSession || !currentMember) {
      showToast('የስም ማስተካከያ ጥያቄ ለመላክ በአባልነት መለያዎ ይግቡ።', true);
      return false;
    }
    const cleanName = requestedFullName.trim().slice(0, VALIDATION_LIMITS.fullNameMax);
    if (cleanName.length < 2) {
      showToast('እባክዎ ትክክለኛውን ሙሉ ስም ያስገቡ።', true);
      return false;
    }
    if (cleanName === currentMember.fullName.trim()) {
      showToast('ያስገቡት ስም ከነባሩ ስም ጋር ተመሳሳይ ነው።', true);
      return false;
    }
    const cleanReason = reason.trim().slice(0, 300);
    try {
      const reqPayload: Record<string, unknown> = {
        memberId: memberSession.memberId,
        requesterUid: memberSession.memberId,
        currentFullName: currentMember.fullName.trim().slice(0, 120),
        requestedFullName: cleanName,
        status: 'pending',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (cleanReason) {
        reqPayload.reason = cleanReason;
      }
      await addDoc(collection(db, 'name_correction_requests'), reqPayload);
      showToast('የስም ማስተካከያ ጥያቄዎ ወደ ጽህፈት ቤት ተልኳል!');
      return true;
    } catch (err) {
      reportMutationError(
        err,
        OperationType.CREATE,
        'name_correction_requests',
        'የስም ማስተካከያ ጥያቄ'
      );
      return false;
    }
  };

  const handleDecideNameRequest = async (
    req: NameCorrectionRequest,
    decision: 'approved' | 'rejected',
    note?: string
  ) => {
    if (!user || !isMembershipAdmin) return;
    const cleanNote = (note || '').trim().slice(0, 300);
    try {
      if (decision === 'approved') {
        const targetMember = members.find((m) => m.id === req.memberId);
        await updateDoc(doc(db, 'members', req.memberId), {
          fullName: req.requestedFullName.trim().slice(0, 120),
          updatedAt: serverTimestamp(),
        });
        const safeName = req.requestedFullName.trim().slice(0, 120);
        for (const deptId of ALL_DEPT_IDS) {
          const st = targetMember?.deptStatus?.[deptId];
          if (st === 'approved' || st === 'pending') {
            await updateDoc(doc(db, 'departments', deptId, 'roster', req.memberId), {
              fullName: safeName,
              updatedAt: serverTimestamp(),
            }).catch(() => {});
          }
        }
        setMembers((prev) =>
          prev.map((m) => (m.id === req.memberId ? { ...m, fullName: safeName } : m))
        );
      }

      const updatePayload: Record<string, unknown> = {
        status: decision,
        reviewedByEmail: (user.email || '').trim().toLowerCase(),
        updatedAt: serverTimestamp(),
      };
      if (cleanNote) {
        updatePayload.reviewNote = cleanNote;
      }
      await updateDoc(doc(db, 'name_correction_requests', req.id), updatePayload);
      showToast(
        decision === 'approved'
          ? `የስም ማስተካከያ ጥያቄው ጸድቆ ወደ "${req.requestedFullName}" ተቀይሯል!`
          : 'የስም ማስተካከያ ጥያቄው ውድቅ ተደርጓል።'
      );
    } catch (err) {
      reportMutationError(
        err,
        OperationType.UPDATE,
        `name_correction_requests/${req.id}`,
        'የስም ማስተካከያ ውሳኔ'
      );
    }
  };

  const handleSubmitPasswordResetRequest = async (payload: {
    fullName: string;
    identifier: string;
    phone: string;
    note?: string;
  }): Promise<boolean> => {
    const cleanName = payload.fullName.trim().slice(0, 120);
    const cleanId = payload.identifier.trim().slice(0, 120);
    const cleanPhone = payload.phone.trim().slice(0, 40);
    const cleanNote = (payload.note || '').trim().slice(0, 300);
    if (cleanName.length < 2 || cleanId.length < 2 || cleanPhone.length < 6) {
      showToast('እባክዎ ሙሉ ስም፣ የተጠቃሚ ስም/ባጅ እና ስልክ ቁጥር በትክክል ያስገቡ።', true);
      return false;
    }
    try {
      const reqDoc: Record<string, unknown> = {
        fullName: cleanName,
        identifier: cleanId,
        phone: cleanPhone,
        status: 'pending',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (cleanNote) reqDoc.note = cleanNote;
      await addDoc(collection(db, 'password_reset_requests'), reqDoc);
      showToast('የፓስወርድ ዳግም ማስጀመር ጥያቄዎ ወደ ጽህፈት ቤት ተልኳል! ጽህፈት ቤቱ በስልክ ያነጋግርዎታል።');
      return true;
    } catch (err) {
      reportMutationError(
        err,
        OperationType.CREATE,
        'password_reset_requests',
        'የፓስወርድ ዳግም ማስጀመር ጥያቄ'
      );
      return false;
    }
  };

  const handleDecidePasswordResetRequest = async (
    req: PasswordResetRequest,
    status: 'resolved' | 'dismissed'
  ) => {
    if (!user || !isMembershipAdmin) return;
    try {
      await updateDoc(doc(db, 'password_reset_requests', req.id), {
        status,
        reviewedByEmail: (user.email || '').trim().toLowerCase(),
        updatedAt: serverTimestamp(),
      });
      showToast(
        status === 'resolved'
          ? 'ጥያቄው እንደተስተካከለ ተመዝግቧል ✓'
          : 'ጥያቄው ተዘግቷል።'
      );
    } catch (err) {
      reportMutationError(
        err,
        OperationType.UPDATE,
        `password_reset_requests/${req.id}`,
        'የፓስወርድ ጥያቄ ሁኔታ'
      );
    }
  };

  const handleDecideApplication = async (
    app: MemberApplication,
    status: 'approved' | 'rejected',
    note?: string
  ) => {
    if (!user || !isMembershipAdmin) return;
    try {
      const payload: Record<string, unknown> = {
        status,
        reviewedByEmail: (user.email || '').trim().toLowerCase(),
        updatedAt: serverTimestamp(),
      };
      if (note && note.trim()) {
        payload.reviewNote = note.trim().slice(0, 500);
      }
      await updateDoc(doc(db, 'member_applications', app.id), payload);
      showToast(
        status === 'approved'
          ? `የ${app.fullName} ማመልከቻ ጸድቋል ✓`
          : `የ${app.fullName} ማመልከቻ ውድቅ ተደርጓል።`
      );
    } catch (err) {
      reportMutationError(
        err,
        OperationType.UPDATE,
        `member_applications/${app.id}`,
        'የአባልነት ማመልከቻ ሁኔታ'
      );
    }
  };

  const handleDeleteApplication = async (appId: string) => {
    if (!user || !isMembershipAdmin) return;
    try {
      await deleteDoc(doc(db, 'member_applications', appId));
      showToast('ማመልከቻው ተሰርዟል።');
    } catch (err) {
      reportMutationError(
        err,
        OperationType.DELETE,
        `member_applications/${appId}`,
        'የአባልነት ማመልከቻ ስረዛ'
      );
    }
  };

  const handleMarkMemberMustChangePassword = async (member: Member): Promise<boolean> => {
    if (!user || !isMembershipAdmin) return false;
    try {
      await updateDoc(doc(db, 'members', member.id), {
        mustChangePassword: true,
        updatedAt: serverTimestamp(),
      });
      setMembers((prev) =>
        prev.map((m) => (m.id === member.id ? { ...m, mustChangePassword: true } : m))
      );
      showToast(`${member.fullName} በሚቀጥለው ጊዜ ሲገቡ ፓስወርድ እንዲቀይሩ ተዘጋጅቷል!`);
      return true;
    } catch (err) {
      reportMutationError(
        err,
        OperationType.UPDATE,
        `members/${member.id}`,
        'ፓስወርድ መቀየሪያ ማብራት'
      );
      return false;
    }
  };

  const handlePublishPastorPost = async (post: Omit<PastorPost, 'updatedBy' | 'updatedAt'>) => {
    if (!user) return;
    const cleanTitle = (post.title || '').trim().slice(0, 160);
    const cleanVerse = (post.verse || '').trim().slice(0, 240);
    const cleanBody = (post.body || '').trim().slice(0, 3000);
    if (cleanTitle.length < 2 || cleanVerse.length < 2 || cleanBody.length < 5) {
      showToast('እባክዎ ርዕስ (ቢያንስ 2 ፊደል)፣ ጥቅስ (ቢያንስ 2 ፊደል) እና መልዕክት (ቢያንስ 5 ፊደል) ያስገቡ።', true);
      return;
    }
    const safePrayerCount = Math.max(
      0,
      Math.floor(Number(post.dailyPrayerCount ?? pastorPost.dailyPrayerCount ?? 0) || 0)
    );
    try {
      try {
        await setDoc(doc(db, 'church_content', 'pastor_post'), {
          title: cleanTitle,
          verse: cleanVerse,
          body: cleanBody,
          bibleReading: (post.bibleReading || '').trim().slice(0, 400),
          urgentAnnouncement: (post.urgentAnnouncement || '').trim().slice(0, 500),
          dailyPrayerCount: safePrayerCount,
          weeklyProgram: (post.weeklyProgram || '').trim().slice(0, 600),
          specialProgram: (post.specialProgram || '').trim().slice(0, 600),
          announcement: (post.announcement || '').trim().slice(0, 800),
          prayer: (post.prayer || '').trim().slice(0, 800),
          updatedBy: user.uid,
          updatedAt: serverTimestamp(),
        });
      } catch (firstErr) {
        const code =
          typeof firstErr === 'object' && firstErr !== null && 'code' in firstErr
            ? String((firstErr as { code?: unknown }).code || '')
            : '';
        if (code === 'permission-denied') {
          await setDoc(doc(db, 'church_content', 'pastor_post'), {
            title: cleanTitle,
            verse: cleanVerse,
            body: cleanBody,
            weeklyProgram: (post.weeklyProgram || '').trim().slice(0, 600),
            specialProgram: (post.specialProgram || '').trim().slice(0, 600),
            announcement: (post.announcement || '').trim().slice(0, 800),
            prayer: (post.prayer || '').trim().slice(0, 800),
            updatedBy: user.uid,
            updatedAt: serverTimestamp(),
          });
        } else {
          throw firstErr;
        }
      }
      showToast('የመጋቢው የዕለት መልዕክት፣ አስቸኳይ ማስታወቂያ እና የመጽሐፍ ቅዱስ ንባብ ተሰራጭተዋል!');
    } catch (err) {
      reportMutationError(err, OperationType.WRITE, 'church_content/pastor_post', 'የዕለቱ መልዕክት ማተም');
    }
  };

  const handleUpdateDepartmentControl = async (
    deptId: DeptId,
    leader: string,
    leaderEmail: string
  ) => {
    const dept = departments.find((d) => d.id === deptId);
    if (!dept) return;
    const cleanEmail = leaderEmail.trim().toLowerCase();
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
        leaderEmail: cleanEmail,
        updatedAt: serverTimestamp(),
      });
      showToast(
        cleanEmail
          ? `የ${dept.name} መሪ እና የFirebase Auth ኢሜይል (${cleanEmail}) ተዘምኗል!`
          : `የ${dept.name} መሪ መረጃ ተዘምኗል (የመሪ ኢሜይል አልተመደበም)።`
      );
    } catch (err) {
      reportMutationError(err, OperationType.WRITE, `departments/${deptId}`, 'የዘርፍ መሪ መረጃ ማዘመን');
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
      reportMutationError(err, OperationType.UPDATE, `prayers/${prayer.id}`, 'የጸሎት ሁኔታ ማዘመን');
    }
  };

  const handleSendDirectMessage = async (member: Member, text: string) => {
    if (!user) {
      showToast('መልዕክት ለመላክ እባክዎ በመጋቢ/አስተዳዳሪ መለያዎ ይግቡ።', true);
      return;
    }
    const cleanText = text.trim().slice(0, 1500);
    if (!cleanText) {
      showToast('እባክዎ የሚላከውን መልዕክት ይጻፉ።', true);
      return;
    }
    try {
      await addDoc(collection(db, 'members', member.id, 'direct_messages'), {
        memberId: member.id,
        senderUid: user.uid,
        senderName: 'ዋና መጋቢ (Senior Pastor)',
        text: cleanText,
        read: false,
        createdAt: serverTimestamp(),
      });
      showToast(`ቀጥታ የእረኝነት መልዕክት ለ ${member.fullName} ተልኳል!`);
    } catch (err) {
      reportMutationError(
        err,
        OperationType.CREATE,
        `members/${member.id}/direct_messages`,
        'የእረኝነት መልዕክት መላክ'
      );
    }
  };

  const handleUpdateMemberCare = async (
    member: Member,
    careStatus: CareStatus,
    pastoralNotes: string
  ) => {
    if (!user) {
      showToast('የእረኝነት ማስታወሻ ለማስቀመጥ እባክዎ በመጋቢ/አስተዳዳሪ መለያዎ ይግቡ።', true);
      return;
    }
    const allowedStatuses: CareStatus[] = [
      'none',
      'illness',
      'bereavement',
      'new_birth',
      'wedding',
      'follow_up',
    ];
    const safeStatus: CareStatus = allowedStatuses.includes(careStatus) ? careStatus : 'none';
    const safeNotes = pastoralNotes.trim().slice(0, 1000);
    try {
      await updateDoc(doc(db, 'members', member.id), {
        careStatus: safeStatus,
        pastoralNotes: safeNotes,
        updatedAt: serverTimestamp(),
      });
      showToast(`የ${member.fullName} የእረኝነት ክትትል ሁኔታ ተዘምኗል።`);
    } catch (err) {
      reportMutationError(err, OperationType.UPDATE, `members/${member.id}`, 'የእረኝነት ክትትል ማዘመን');
    }
  };

  const allDirectMessages = useMemo(
    () => mergeUniqueById(directMessages, olderDirectMessages),
    [directMessages, olderDirectMessages]
  );

  const allPrayers = useMemo(
    () => mergeUniqueById(prayers, olderPrayers),
    [olderPrayers, prayers]
  );

  const allPrivatePrayers = useMemo(
    () => mergeUniqueById(myPrivatePrayers, olderPrivatePrayers),
    [myPrivatePrayers, olderPrivatePrayers]
  );

  const allDeptMessages = useMemo(() => {
    const out = {} as Record<DeptId, DepartmentMessage[]>;
    ALL_DEPT_IDS.forEach((id) => {
      out[id] = mergeUniqueById(deptMessages[id] || [], olderDeptMessages[id] || []);
    });
    return out;
  }, [deptMessages, olderDeptMessages]);

  const hasAnyMoreDeptMessages = useMemo(
    () => Object.values(hasMoreDeptMessages).some(Boolean),
    [hasMoreDeptMessages]
  );

  const handleLoadMoreDirectMessages = useCallback(async () => {
    if (!activeMemberId || !directMsgCursorRef.current || loadingMoreDirectMessages) return;
    setLoadingMoreDirectMessages(true);
    try {
      const snap = await getDocs(
        query(
          collection(db, 'members', activeMemberId, 'direct_messages'),
          where('memberId', '==', activeMemberId),
          orderBy('createdAt', 'desc'),
          startAfter(directMsgCursorRef.current),
          limit(PAGE_SIZE)
        )
      );
      const batch: DirectMessage[] = [];
      snap.forEach((d) => batch.push({ ...(d.data() as DirectMessage), id: d.id }));
      setOlderDirectMessages((prev) => mergeUniqueById(prev, batch));
      if (snap.docs.length < PAGE_SIZE) {
        setHasMoreDirectMessages(false);
        directMsgCursorRef.current = null;
      } else {
        directMsgCursorRef.current = snap.docs[snap.docs.length - 1];
      }
    } catch (err) {
      console.warn('Load more direct messages failed:', err);
      showToast('የቆዩ መልዕክቶችን ማምጣት አልተቻለም።', true);
    } finally {
      setLoadingMoreDirectMessages(false);
    }
  }, [activeMemberId, loadingMoreDirectMessages, showToast]);

  const handleLoadMorePrayers = useCallback(async () => {
    if (!prayerCursorRef.current || loadingMorePrayers) return;
    setLoadingMorePrayers(true);
    try {
      const q = isAnyAdmin
        ? query(
            collection(db, 'prayers'),
            orderBy('createdAt', 'desc'),
            startAfter(prayerCursorRef.current),
            limit(PAGE_SIZE)
          )
        : query(
            collection(db, 'prayers'),
            where('visibility', '==', 'public'),
            orderBy('createdAt', 'desc'),
            startAfter(prayerCursorRef.current),
            limit(PAGE_SIZE)
          );
      const snap = await getDocs(q);
      const batch: PrayerRequest[] = [];
      snap.forEach((d) => batch.push({ ...(d.data() as PrayerRequest), id: d.id }));
      setOlderPrayers((prev) => mergeUniqueById(prev, batch));
      if (snap.docs.length < PAGE_SIZE) {
        setHasMorePrayers(false);
        prayerCursorRef.current = null;
      } else {
        prayerCursorRef.current = snap.docs[snap.docs.length - 1];
      }
    } catch (err) {
      console.warn('Load more prayers failed:', err);
      showToast('የቆዩ የጸሎት ርዕሶችን ማምጣት አልተቻለም።', true);
    } finally {
      setLoadingMorePrayers(false);
    }
  }, [isAnyAdmin, loadingMorePrayers, showToast]);

  const handleLoadMorePrivatePrayers = useCallback(async () => {
    if (!activeMemberId || !privatePrayerCursorRef.current || loadingMorePrivatePrayers) return;
    setLoadingMorePrivatePrayers(true);
    try {
      const snap = await getDocs(
        query(
          collection(db, 'prayers'),
          where('authorUid', '==', activeMemberId),
          orderBy('createdAt', 'desc'),
          startAfter(privatePrayerCursorRef.current),
          limit(PAGE_SIZE)
        )
      );
      const batch: PrayerRequest[] = [];
      snap.forEach((d) => {
        const data = d.data() as PrayerRequest;
        if (data.visibility === 'pastor') {
          batch.push({ ...data, id: d.id });
        }
      });
      setOlderPrivatePrayers((prev) => mergeUniqueById(prev, batch));
      if (snap.docs.length < PAGE_SIZE) {
        setHasMorePrivatePrayers(false);
        privatePrayerCursorRef.current = null;
      } else {
        privatePrayerCursorRef.current = snap.docs[snap.docs.length - 1];
      }
    } catch (err) {
      console.warn('Load more private prayers failed:', err);
      showToast('የቆዩ የግል ጸሎቶችን ማምጣት አልተቻለም።', true);
    } finally {
      setLoadingMorePrivatePrayers(false);
    }
  }, [activeMemberId, loadingMorePrivatePrayers, showToast]);

  const handleLoadMoreDeptMessages = useCallback(async () => {
    if (loadingMoreDeptMessages) return;
    const deptIds = (Object.keys(hasMoreDeptMessages) as DeptId[]).filter(
      (id) => hasMoreDeptMessages[id] && deptMsgCursorsRef.current[id]
    );
    if (deptIds.length === 0) return;
    setLoadingMoreDeptMessages(true);
    try {
      const nextOlder: Partial<Record<DeptId, DepartmentMessage[]>> = {};
      const nextHasMore: Partial<Record<DeptId, boolean>> = {};
      await Promise.all(
        deptIds.map(async (deptId) => {
          const cursor = deptMsgCursorsRef.current[deptId];
          if (!cursor) return;
          const snap = await getDocs(
            query(
              collection(db, 'departments', deptId, 'messages'),
              where('deptId', '==', deptId),
              orderBy('createdAt', 'desc'),
              startAfter(cursor),
              limit(PAGE_SIZE)
            )
          );
          const batch: DepartmentMessage[] = [];
          snap.forEach((d) => batch.push({ ...(d.data() as DepartmentMessage), id: d.id }));
          nextOlder[deptId] = batch;
          if (snap.docs.length < PAGE_SIZE) {
            nextHasMore[deptId] = false;
            deptMsgCursorsRef.current[deptId] = null;
          } else {
            nextHasMore[deptId] = true;
            deptMsgCursorsRef.current[deptId] = snap.docs[snap.docs.length - 1];
          }
        })
      );
      setOlderDeptMessages((prev) => {
        const merged = { ...prev };
        (Object.keys(nextOlder) as DeptId[]).forEach((id) => {
          merged[id] = mergeUniqueById(prev[id] || [], nextOlder[id] || []);
        });
        return merged;
      });
      setHasMoreDeptMessages((prev) => ({ ...prev, ...nextHasMore }));
    } catch (err) {
      console.warn('Load more dept messages failed:', err);
      showToast('የቆዩ ማስታወቂያዎችን ማምጣት አልተቻለም።', true);
    } finally {
      setLoadingMoreDeptMessages(false);
    }
  }, [hasMoreDeptMessages, loadingMoreDeptMessages, showToast]);

  const handleCleanupExpiredData = useCallback(async () => {
    if (!user || (!isPastor && !isAnyAdmin)) return;
    const now = Date.now();
    let deletedCount = 0;
    try {
      // 1. Expired prayers (1-year retention) + their amens subcollection (bounded batch of 25)
      const expiredPrayers = allPrayers
        .filter((p) => isExpired(p.createdAt, RETENTION_MS.prayer, now))
        .slice(0, 25);
      for (const p of expiredPrayers) {
        try {
          const amenSnap = await getDocs(query(collection(db, 'prayers', p.id, 'amens'), limit(40)));
          await Promise.all(amenSnap.docs.map((d) => deleteDoc(d.ref).catch(() => {})));
          await deleteDoc(doc(db, 'prayers', p.id));
          deletedCount += 1;
        } catch {
          // skip individual unauthorized doc
        }
      }

      // 2. Expired group chat messages (1-year retention, bounded to 30)
      try {
        const chatSnap = await getDocs(
          query(collection(db, 'chat_group_messages'), where('roomId', '==', 'main'), limit(50))
        );
        const expiredChats = chatSnap.docs
          .filter((d) => isExpired(d.data().createdAt, RETENTION_MS.groupChat, now))
          .slice(0, 30);
        await Promise.all(
          expiredChats.map(async (d) => {
            await deleteDoc(d.ref).catch(() => {});
            deletedCount += 1;
          })
        );
      } catch {
        // chat cleanup skipped if unavailable
      }

      // 3. Expired department messages (1-year retention, bounded per dept)
      for (const deptId of Object.keys(deptMessages) as DeptId[]) {
        const expiredMsgs = (deptMessages[deptId] || [])
          .filter((m) => isExpired(m.createdAt, RETENTION_MS.departmentMessage, now))
          .slice(0, 10);
        for (const m of expiredMsgs) {
          try {
            await deleteDoc(doc(db, 'departments', deptId, 'messages', m.id));
            deletedCount += 1;
          } catch {
            // skip individual unauthorized doc
          }
        }
      }

      if (deletedCount === 0) {
        showToast('በአሁኑ ጊዜ ጊዜያቸው ያለፈባቸው መልዕክቶች የሉም — ዳታቤዙ ንጹህ ነው!');
      } else {
        showToast(`${deletedCount} ጊዜያቸው ያለፈባቸው መልዕክቶች/ጸሎቶች ተጸድተዋል!`);
      }
    } catch (err) {
      reportMutationError(err, OperationType.DELETE, 'expired_cleanup', 'ጊዜ ያለፈባቸውን መልዕክቶች ማጽዳት');
    }
  }, [allPrayers, deptMessages, isAnyAdmin, isPastor, reportMutationError, showToast, user]);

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
      reportMutationError(err, OperationType.CREATE, 'ministry_reports', 'ሪፖርት መላክ');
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
      reportMutationError(err, OperationType.UPDATE, `ministry_reports/${report.id}`, 'ሪፖርት ማጽደቅ');
    }
  };

  const handleDecideMemberJoin = async (
    target: { id: string; fullName: string; deptStatus?: Member['deptStatus']; absences?: Member['absences'] },
    deptId: DeptId,
    decision: 'approved' | 'none'
  ) => {
    const rosterRef = doc(db, 'departments', deptId, 'roster', target.id);
    const existingRoster = (deptRoster[deptId] || []).find((r) => r.memberId === target.id);
    try {
      const safeAbsences = Math.min(
        500,
        Math.max(0, Math.floor(Number(existingRoster?.absences ?? 0)))
      );

      // Single source of truth: update departments/{deptId}/roster/{memberId} ONLY
      if (existingRoster) {
        await updateDoc(rosterRef, {
          status: decision,
          absences: safeAbsences,
          updatedAt: serverTimestamp(),
        });
      } else if (isAnyAdmin) {
        await setDoc(rosterRef, {
          memberId: target.id,
          deptId,
          fullName: (target.fullName || 'አባል').trim().slice(0, 120),
          status: decision,
          absences: safeAbsences,
          updatedAt: serverTimestamp(),
        });
      } else {
        throw new Error('የአባሉ የዘርፍ መዝገብ አልተገኘም። እባክዎ ጽህፈት ቤት ዝርዝሩን እንዲያስምር ይጠይቁ።');
      }

      setDeptRoster((prev) => ({
        ...prev,
        [deptId]: (prev[deptId] || []).map((r) =>
          r.memberId === target.id ? { ...r, status: decision } : r
        ),
      }));

      showToast(
        decision === 'approved'
          ? `የ${target.fullName} የህብረት ጥያቄ ጸድቋል!`
          : `የ${target.fullName} ከዘርፉ ተወግዷል / ጥያቄው ውድቅ ተደርጓል።`
      );
    } catch (err) {
      reportMutationError(
        err,
        OperationType.UPDATE,
        `departments/${deptId}/roster/${target.id}`,
        'የህብረት ጥያቄ መወሰን'
      );
    }
  };

  const handleSendDepartmentMessage = async (
    deptId: DeptId,
    title: string,
    eventTime: string,
    body: string
  ): Promise<boolean> => {
    if (!user) return false;
    const cleanTitle = title.trim();
    const cleanBody = body.trim();
    if (cleanTitle.length < 2 || cleanBody.length < 2) {
      showToast('እባክዎ ርዕስ እና መልዕክት (ቢያንስ 2 ፊደል) ያስገቡ።', true);
      return false;
    }
    const dept =
      departments.find((d) => d.id === deptId) ||
      DEFAULT_DEPARTMENTS.find((d) => d.id === deptId);
    try {
      // Only admins may create a missing parent departments/{deptId} doc; never attempt setDoc for non-admin leaders
      const deptRef = doc(db, 'departments', deptId);
      const deptSnap = await getDoc(deptRef);
      if (!deptSnap.exists()) {
        if (!isAnyAdmin || !dept) {
          showToast(
            'ይህ የዘርፍ ሰነድ በዳታቤዝ ላይ ገና አልተፈጠረም። እባክዎ መቆጣጠሪያ/ዋና መጋቢው አንድ ጊዜ እንዲገቡ ይጠይቁ።',
            true
          );
          return false;
        }
        await setDoc(deptRef, {
          id: dept.id,
          name: (dept.name || dept.id).trim().slice(0, 120),
          englishName: (dept.englishName || '').trim().slice(0, 120),
          category: dept.category === 'education' ? 'education' : 'fellowship',
          leader: (dept.leader || 'የህብረት መሪ').trim().slice(0, 120),
          description: (dept.description || '').trim().slice(0, 400),
          schedule: (dept.schedule || '').trim().slice(0, 200),
          updatedAt: serverTimestamp(),
        });
      }

      const payload: Record<string, unknown> = {
        deptId,
        title: cleanTitle.slice(0, 160),
        body: cleanBody.slice(0, 2000),
        authorUid: user.uid,
        authorName: (dept?.leader || user.displayName || 'የህብረት መሪ').trim().slice(0, 120),
        createdAt: serverTimestamp(),
      };
      if (eventTime.trim()) payload.eventTime = eventTime.trim().slice(0, 120);
      await addDoc(collection(db, 'departments', deptId, 'messages'), payload);
      showToast(`መልዕክቱ ለተፈቀደላቸው የ${dept?.name || deptId} አባላት ተልኳል!`);
      return true;
    } catch (err) {
      reportMutationError(
        err,
        OperationType.CREATE,
        `departments/${deptId}/messages`,
        'የህብረት መልዕክት መላክ'
      );
      return false;
    }
  };

  const handleSaveAttendance = async (
    deptId: DeptId,
    eventName: string,
    eventDate: string,
    presentTargets: Array<{
      id: string;
      fullName: string;
      rosterPresentCount?: number;
      rosterAbsences?: number;
    }>,
    absentTargets: Array<{
      id: string;
      fullName: string;
      absences?: Member['absences'];
      rosterAbsences?: number;
      rosterPresentCount?: number;
    }>,
    options?: {
      sendToPastor?: boolean;
      leaderNote?: string;
    }
  ) => {
    if (!user) return;
    const sendToPastor = Boolean(options?.sendToPastor);
    const cleanNote = (options?.leaderNote || '').trim().slice(0, 600);
    const safeDate = (eventDate || new Date().toISOString().slice(0, 10)).slice(0, 20);
    try {
      // Update present members in roster (increment presentCount + update lastStatus/lastAttendedDate)
      for (const m of presentTargets) {
        const existingRoster = (deptRoster[deptId] || []).find((r) => r.memberId === m.id);
        const currentPresent = Math.max(
          0,
          Math.floor(Number(existingRoster?.presentCount ?? m.rosterPresentCount ?? 0))
        );
        const nextPresent = Math.min(500, currentPresent + 1);
        const currentAbs = Math.max(
          0,
          Math.floor(Number(existingRoster?.absences ?? m.rosterAbsences ?? 0))
        );
        const rosterRef = doc(db, 'departments', deptId, 'roster', m.id);
        if (existingRoster) {
          await updateDoc(rosterRef, {
            status: existingRoster.status === 'none' ? 'none' : 'approved',
            absences: currentAbs,
            presentCount: nextPresent,
            lastStatus: 'present',
            lastAttendedDate: safeDate,
            updatedAt: serverTimestamp(),
          });
        } else if (isAnyAdmin) {
          await setDoc(rosterRef, {
            memberId: m.id,
            deptId,
            fullName: (m.fullName || 'አባል').trim().slice(0, 120),
            status: 'approved',
            absences: currentAbs,
            presentCount: nextPresent,
            lastStatus: 'present',
            lastAttendedDate: safeDate,
            updatedAt: serverTimestamp(),
          });
        }
      }

      // Update absent members in roster (increment absences + update lastStatus/lastAttendedDate)
      for (const m of absentTargets) {
        const existingRoster = (deptRoster[deptId] || []).find((r) => r.memberId === m.id);
        const currentAbs = Math.max(
          0,
          Math.floor(Number(existingRoster?.absences ?? m.rosterAbsences ?? m.absences?.[deptId] ?? 0))
        );
        const nextAbs = Math.min(500, currentAbs + 1);
        const currentPresent = Math.max(
          0,
          Math.floor(Number(existingRoster?.presentCount ?? m.rosterPresentCount ?? 0))
        );

        const rosterRef = doc(db, 'departments', deptId, 'roster', m.id);
        if (existingRoster) {
          await updateDoc(rosterRef, {
            status: existingRoster.status === 'none' ? 'none' : 'approved',
            absences: nextAbs,
            presentCount: currentPresent,
            lastStatus: 'absent',
            lastAttendedDate: safeDate,
            updatedAt: serverTimestamp(),
          });
        } else if (isAnyAdmin) {
          await setDoc(rosterRef, {
            memberId: m.id,
            deptId,
            fullName: (m.fullName || 'አባል').trim().slice(0, 120),
            status: 'approved',
            absences: nextAbs,
            presentCount: currentPresent,
            lastStatus: 'absent',
            lastAttendedDate: safeDate,
            updatedAt: serverTimestamp(),
          });
        }
      }

      // Optimistically reflect present/absent stats in local state
      setDeptRoster((prev) => {
        const currentList = prev[deptId] || [];
        const presentSet = new Set(presentTargets.map((x) => x.id));
        const absentSet = new Set(absentTargets.map((x) => x.id));
        return {
          ...prev,
          [deptId]: currentList.map((entry) => {
            if (presentSet.has(entry.memberId)) {
              return {
                ...entry,
                presentCount: Math.min(500, Number(entry.presentCount || 0) + 1),
                lastStatus: 'present' as const,
                lastAttendedDate: safeDate,
              };
            }
            if (absentSet.has(entry.memberId)) {
              return {
                ...entry,
                absences: Math.min(500, Number(entry.absences || 0) + 1),
                lastStatus: 'absent' as const,
                lastAttendedDate: safeDate,
              };
            }
            return entry;
          }),
        };
      });

      const presentNames = presentTargets
        .map((m) => m.fullName)
        .filter(Boolean)
        .join('፣ ')
        .slice(0, 2000);
      const absentNames = absentTargets
        .map((m) => m.fullName)
        .filter(Boolean)
        .join('፣ ')
        .slice(0, 2000);

      const attPayload: Record<string, unknown> = {
        deptId,
        eventName: eventName.slice(0, 160),
        eventDate: safeDate,
        presentCount: presentTargets.length,
        absentCount: absentTargets.length,
        sentToPastor: sendToPastor,
        pastorSeen: false,
        recordedByUid: user.uid,
        createdAt: serverTimestamp(),
      };
      if (presentNames) attPayload.presentNames = presentNames;
      if (absentNames) attPayload.absentNames = absentNames;
      if (cleanNote) attPayload.leaderNote = cleanNote;

      await addDoc(collection(db, 'attendance'), attPayload);

      showToast(
        sendToPastor
          ? `የ"${eventName}" አቴንዳንስ ተመዝግቦ ለመጋቢው ተልኳል! (✓ ${presentTargets.length} · ✗ ${absentTargets.length})`
          : `የ"${eventName}" መገኘት ተመዝግቧል! (✓ ${presentTargets.length} · ✗ ${absentTargets.length})`
      );
    } catch (err) {
      reportMutationError(err, OperationType.CREATE, 'attendance', 'የመገኘት መዝገብ ማስቀመጥ');
    }
  };

  const handleMarkAttendanceSeen = async (record: AttendanceRecord) => {
    if (!user) return;
    try {
      await updateDoc(doc(db, 'attendance', record.id), {
        pastorSeen: true,
        updatedAt: serverTimestamp(),
      });
      setAttendanceRecords((prev) =>
        prev.map((r) => (r.id === record.id ? { ...r, pastorSeen: true } : r))
      );
      showToast('የአቴንዳንስ ሪፖርቱ ታይቷል ተብሎ ተመዝግቧል ✓');
    } catch (err) {
      reportMutationError(err, OperationType.UPDATE, `attendance/${record.id}`, 'አቴንዳንስ ማየት');
    }
  };

  // Explicit Admin-only CREATE-ONLY backfill: migrates legacy members.deptStatus -> departments/{deptId}/roster
  // without ever overwriting newer decisions already recorded in roster!
  const handleSyncDepartmentRoster = async () => {
    if (!isAnyAdmin || !user) return;
    try {
      let added = 0;
      let skippedExisting = 0;
      for (const m of members) {
        if (!m.id || !m.fullName || m.fullName.trim().length < 2) continue;
        const safeName = m.fullName.trim().slice(0, 120);
        for (const deptId of ALL_DEPT_IDS) {
          const status = m.deptStatus?.[deptId];
          if (status === 'approved' || status === 'pending') {
            const rosterRef = doc(db, 'departments', deptId, 'roster', m.id);
            const existingSnap = await getDoc(rosterRef);
            if (existingSnap.exists()) {
              skippedExisting += 1;
              continue;
            }
            const absences = Math.min(500, Math.max(0, Math.floor(Number(m.absences?.[deptId] || 0))));
            await setDoc(rosterRef, {
              memberId: m.id,
              deptId,
              fullName: safeName,
              status,
              absences,
              updatedAt: serverTimestamp(),
            });
            added += 1;
          }
        }
      }
      showToast(
        `Roster ማስመር ተጠናቅቋል፦ ${added} አዲስ ተዛውረዋል፣ ${skippedExisting} ቀድሞ የነበሩ አልተነኩም።`
      );
    } catch (err) {
      reportMutationError(err, OperationType.WRITE, 'departments/*/roster', 'የዘርፍ ዝርዝር ማስመር');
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
      reportMutationError(err, OperationType.UPDATE, `receipts/${receipt.id}`, 'የደረሰኝ ሁኔታ ማዘመን');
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
      reportMutationError(err, OperationType.CREATE, 'church_expenses', 'የወጪ ጥያቄ መላክ');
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
      reportMutationError(err, OperationType.UPDATE, `church_expenses/${expense.id}`, 'የወጪ ውሳኔ ማዘመን');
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
      reportMutationError(err, OperationType.CREATE, 'church_assets', 'ንብረት መመዝገብ');
    }
  };

  const handleDeleteChurchAsset = async (assetId: string) => {
    try {
      await deleteDoc(doc(db, 'church_assets', assetId));
      showToast('ንብረቱ ከመዝገብ ተሰርዟል።');
    } catch (err) {
      reportMutationError(err, OperationType.DELETE, `church_assets/${assetId}`, 'ንብረት መሰረዝ');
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
    realEmail?: string;
    extendedProfile?: Partial<MemberExtendedProfile>;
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

    const hasDigitalAccount = Boolean(
      payload.hasSmartphone && payload.username && payload.password
    );

    // For digital accounts, create the real Firebase Auth user FIRST via a secondary
    // Firebase App so the office admin is NEVER signed out.
    let memberId = generateMemberDocId();
    let ownerUid = user.uid;
    let createdAuthEmail = '';
    if (hasDigitalAccount && payload.username && payload.password) {
      try {
        const authRes = await createMemberAccountWithoutAdminLogout(
          firebaseConfig,
          payload.username,
          payload.password,
          payload.realEmail
        );
        memberId = authRes.uid;
        ownerUid = authRes.uid;
        createdAuthEmail = authRes.authEmail;
      } catch (authErr) {
        const code =
          typeof authErr === 'object' && authErr !== null && 'code' in authErr
            ? String((authErr as { code?: unknown }).code || '')
            : '';
        const cleanReal = (payload.realEmail || '').trim().toLowerCase();
        const msg =
          code === 'auth/email-already-in-use'
            ? cleanReal
              ? `ይህ ኢሜይል (${cleanReal}) ቀድሞውኑ በFirebase Auth ተመዝግቧል። እባክዎ ሌላ የአባሉን ኢሜይል ያስገቡ ወይም ባዶ ይተዉት።`
              : `ይህ የተጠቃሚ ስም (@${payload.username}) ቀድሞውኑ ተመዝግቧል። እባክዎ ሌላ ስም ይምረጡ።`
            : code === 'auth/operation-not-allowed'
            ? 'በFirebase Console → Authentication → Sign-in method ውስጥ Email/Password መብራት አለበት።'
            : authErr instanceof Error
            ? authErr.message
            : 'የFirebase Auth አካውንት መፍጠር አልተቻለም።';
        setRegistrationError(msg);
        showToast(msg, true);
        return null;
      }
    }

    const badgeCode = `FGBC-OFF-${Math.floor(1000 + Math.random() * 9000)}`;
    // Keep legacy members.deptStatus empty — departments/{deptId}/roster is the single source of truth
    const deptStatus = { ...EMPTY_DEPT_STATUS };

    let failedStep = `members/${memberId}`;
    let memberDoc: Record<string, unknown> | null = null;
    let strippedNote = '';
    try {
      memberDoc = {
        id: memberId,
        badgeCode,
        ownerUid,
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
        mustChangePassword: hasDigitalAccount,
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
      const loginRef: ReturnType<typeof doc> | null = null;
      let createdMember = false;
      const createdLogin = false;

      try {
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

        // Seed PII-free department roster entry when an initial department is assigned
        if (payload.deptId) {
          await setDoc(doc(db, 'departments', payload.deptId, 'roster', memberId), {
            memberId,
            deptId: payload.deptId,
            fullName: payload.fullName.trim().slice(0, 120),
            status: 'approved',
            absences: 0,
            updatedAt: serverTimestamp(),
          }).catch((rErr) => console.warn('Initial roster sync skipped:', rErr));
        }

        // Persist optional 5-step conditional extended profile in PII-isolated subcollection
        if (payload.extendedProfile) {
          await saveExtendedProfile(memberId, payload.extendedProfile).catch((extErr) => {
            console.warn('Extended profile save skipped:', extErr);
            showToast(
              'አባሉ ተመዝግበዋል፤ ነገር ግን ዝርዝር 5-ደረጃ መረጃውን ለማስቀመጥ የfirestore.rules መታደስን ያረጋግጡ።',
              true
            );
          });
        }

        if (hasDigitalAccount && payload.username && payload.password) {
          showToast(
            strippedOptionalFields
              ? `${payload.fullName} (@${payload.username}) በFirebase Auth ተመዝግበዋል! (${strippedNote})`
              : `${payload.fullName} (@${payload.username}) በFirebase Auth ተመዝግበዋል!`
          );
          return {
            fullName: payload.fullName,
            badgeCode,
            username: payload.username,
            password: payload.password,
            loginEmail:
              createdAuthEmail && !isSyntheticMemberEmail(createdAuthEmail)
                ? createdAuthEmail
                : undefined,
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
        if (hasDigitalAccount && createdAuthEmail && payload.password) {
          await deleteOrphanMemberAuthAccount(firebaseConfig, createdAuthEmail, payload.password);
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

  // Office migrates an existing legacy (m_...) member into Firebase Auth WITHOUT deleting old data
  // and WITHOUT logging out the office admin.
  const handleResetMemberCredentials = async (
    member: Member,
    username: string,
    password: string,
    realEmail?: string
  ): Promise<IssuedCredentialSlip | null> => {
    if (!user) return null;
    const isLegacyOfficeId = member.id.startsWith('m_');
    if (!isLegacyOfficeId) {
      showToast(
        'ይህ አባል ቀድሞውኑ Firebase Auth አካውንት አለው። በነጻ እቅድ (Spark) ከብራውዘር ላይ ሌላ ሰው ፓስወርድ መቀየር አይቻልም (Admin SDK ወይም እውነተኛ ኢሜይል ያስፈልጋል)።',
        true
      );
      return null;
    }

    const alreadyMigrated = members.find(
      (m) => m.migratedFromId === member.id && !m.id.startsWith('m_')
    );
    if (alreadyMigrated) {
      showToast(
        `${member.fullName} ቀድሞውኑ ወደ Firebase Auth (@${alreadyMigrated.username || '—'}) ተዛውረዋል።`,
        true
      );
      return null;
    }

    const wasOffline = member.hasSmartphone === false;
    let createdAuthUid = '';
    let createdAuthEmail = '';
    try {
      const authRes = await createMemberAccountWithoutAdminLogout(
        firebaseConfig,
        username,
        password,
        realEmail
      );
      const newUid = authRes.uid;
      createdAuthUid = newUid;
      createdAuthEmail = authRes.authEmail;

      // Build migrated document explicitly using ONLY fields allowed by firestore.rules isValidMember()
      const rawBadge = String(member.badgeCode || '')
        .trim()
        .toUpperCase()
        .replace(/[^A-Z0-9_-]/g, '');
      const safeBadge =
        rawBadge.length >= 2 && rawBadge.length <= 40
          ? rawBadge
          : `FGBC-MIG-${Math.floor(1000 + Math.random() * 9000)}`;
      const safeName = (member.fullName || 'አባል').trim().slice(0, VALIDATION_LIMITS.fullNameMax);
      const safePhone = String(member.phone || '').trim().slice(0, VALIDATION_LIMITS.phoneMax);
      const safeAddress = String(member.address || '').trim().slice(0, VALIDATION_LIMITS.addressMax);
      const safeZone = String(member.zone || BOLE_ZONES[0]).trim().slice(0, VALIDATION_LIMITS.zoneMax);
      const safeHousehold = String(member.householdName || '').trim().slice(0, VALIDATION_LIMITS.householdMax);
      const safeNotes = String(member.pastoralNotes || '').trim().slice(0, 1000);
      const validCareStatuses: CareStatus[] = [
        'none',
        'illness',
        'bereavement',
        'new_birth',
        'wedding',
        'follow_up',
      ];
      const safeCare: CareStatus =
        member.careStatus && validCareStatuses.includes(member.careStatus)
          ? member.careStatus
          : 'none';
      const validStages: SpiritualStage[] = [
        'አዲስ አማኝ',
        'የድህነት ትምህርት',
        'ደቀ መዝሙር',
        'አገልጋይ',
      ];
      const safeStage: SpiritualStage =
        member.spiritualStage && validStages.includes(member.spiritualStage)
          ? member.spiritualStage
          : 'አዲስ አማኝ';
      const safeRegType =
        member.registrationType && member.registrationType.trim().length >= 1
          ? member.registrationType.trim().slice(0, 80)
          : 'Office (ጽህፈት ቤት)';

      const migratedDoc: Record<string, unknown> = {
        id: newUid,
        badgeCode: safeBadge,
        ownerUid: newUid,
        migratedFromId: member.id,
        fullName: safeName.length >= 2 ? safeName : 'አባል',
        phone: safePhone,
        address: safeAddress,
        username: normalizeUsername(username),
        active: true,
        hasCredentials: true,
        mustChangePassword: true,
        hasSmartphone: true,
        zone: safeZone,
        householdName: safeHousehold,
        careStatus: safeCare,
        pastoralNotes: safeNotes,
        baptized: Boolean(member.baptized),
        spiritualStage: safeStage,
        registrationType: wasOffline ? 'Office (ጽህፈት ቤት)' : safeRegType,
        deptStatus: { ...EMPTY_DEPT_STATUS },
        absences: { ...ZERO_ABSENCES },
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (member.photoUrl && member.photoUrl.length <= VALIDATION_LIMITS.photoUrlMax) {
        migratedDoc.photoUrl = member.photoUrl;
      }

      await setDoc(doc(db, 'members', newUid), migratedDoc);

      // Copy existing department roster statuses to the new Firebase Auth UID (without deleting old records)
      const deptEntries = ALL_DEPT_IDS.map((deptId) => ({
        deptId,
        status: member.deptStatus?.[deptId] || 'none',
        absences: Math.min(500, Math.max(0, Math.floor(Number(member.absences?.[deptId] || 0)))),
      })).filter((entry) => entry.status === 'approved' || entry.status === 'pending');

      await Promise.all(
        deptEntries.map((entry) =>
          setDoc(doc(db, 'departments', entry.deptId, 'roster', newUid), {
            memberId: newUid,
            deptId: entry.deptId,
            fullName: (safeName.length >= 2 ? safeName : 'አባል').slice(0, 120),
            status: entry.status,
            absences: entry.absences,
            updatedAt: serverTimestamp(),
          }).catch((rErr) => console.warn('Migrated roster copy skipped:', rErr))
        )
      );

      // Copy existing direct pastoral messages (bounded) from old offline record to new Auth UID
      let transferredMsgCount = 0;
      try {
        const oldMsgsSnap = await getDocs(
          query(collection(db, 'members', member.id, 'direct_messages'), limit(30))
        );
        if (!oldMsgsSnap.empty) {
          await Promise.all(
            oldMsgsSnap.docs.map((d) => {
              const data = d.data() as DirectMessage;
              const safeText = String(data.text || '').trim().slice(0, 1500);
              if (!safeText) return Promise.resolve();
              transferredMsgCount += 1;
              return setDoc(doc(db, 'members', newUid, 'direct_messages', d.id), {
                memberId: newUid,
                senderUid: user.uid,
                senderName: String(data.senderName || 'ጽህፈት ቤት').trim().slice(0, 120),
                text: safeText,
                read: false,
                createdAt: serverTimestamp(),
              }).catch((mErr) => console.warn('Direct message copy skipped:', mErr));
            })
          );
        }
      } catch (msgErr) {
        console.warn('Direct message transfer check skipped:', msgErr);
      }

      // Mark old offline/legacy record cleanly with a transfer note (never delete historical data)
      const transferTag = wasOffline
        ? `[ወደ ስማርት ስልክ ተዛውሯል → @${normalizeUsername(username)}]`
        : `[ወደ Firebase Auth ተዛውሯል → @${normalizeUsername(username)}]`;
      const updatedOldNote = safeNotes.includes(transferTag)
        ? safeNotes
        : `${transferTag}${safeNotes ? ` ${safeNotes}` : ''}`.slice(0, 1000);
      await updateDoc(doc(db, 'members', member.id), {
        pastoralNotes: updatedOldNote,
        updatedAt: serverTimestamp(),
      }).catch((oldErr) => console.warn('Old record transfer tag skipped:', oldErr));

      const msgNote = transferredMsgCount > 0 ? ` · ${transferredMsgCount} መልእክቶች ተላልፈዋል` : '';
      showToast(
        wasOffline
          ? `${member.fullName} ወደ ስማርት ስልክ (@${normalizeUsername(username)}) ተዘምነዋል! ሁሉም መረጃ ተላልፏል${msgNote}።`
          : `የ${member.fullName} አካውንት (@${normalizeUsername(username)}) ወደ Firebase Auth ተዛውሯል! (የድሮ መረጃ አልተሰረዘም)`
      );
      return {
        fullName: member.fullName,
        badgeCode: safeBadge,
        username: normalizeUsername(username),
        password,
        loginEmail:
          createdAuthEmail && !isSyntheticMemberEmail(createdAuthEmail)
            ? createdAuthEmail
            : undefined,
      };
    } catch (err) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code?: unknown }).code || '')
          : '';
      const rawMsg = err instanceof Error ? err.message : String(err || '');
      const cleanReal = (realEmail || '').trim().toLowerCase();
      if (code === 'auth/email-already-in-use') {
        showToast(
          cleanReal
            ? `ይህ ኢሜይል (${cleanReal}) ቀድሞውኑ በFirebase Auth ተመዝግቧል። እባክዎ ሌላ የአባሉን ኢሜይል ያስገቡ ወይም ባዶ ይተዉት።`
            : `ይህ የተጠቃሚ ስም (@${username}) ቀድሞውኑ በFirebase Auth ተመዝግቧል። እባክዎ ሌላ Username ይምረጡ።`,
          true
        );
      } else if (code === 'auth/operation-not-allowed') {
        showToast(
          'በFirebase Console → Authentication → Sign-in method ውስጥ Email/Password መብራት አለበት።',
          true
        );
      } else if (createdAuthUid) {
        const rolledBack = createdAuthEmail
          ? await deleteOrphanMemberAuthAccount(firebaseConfig, createdAuthEmail, password)
          : false;
        showToast(
          rolledBack
            ? `ዳታቤዝ ላይ መጻፍ ስላልተቻለ (@${username}) ጊዜያዊ አካውንቱ ተሰርዟል (${code || rawMsg})። እባክዎ እንደገና ይሞክሩ።`
            : `Firebase Auth ተፈጥሯል (@${username})፣ ግን ዳታቤዝ ላይ መጻፍ አልተቻለም (${code || rawMsg})።`,
          true
        );
        console.error('Migration Firestore write failed after Auth create:', {
          createdAuthUid,
          memberId: member.id,
          rolledBack,
          code,
          rawMsg,
          err,
        });
      } else {
        reportMutationError(err, OperationType.UPDATE, `members/${member.id}`, 'ወደ Firebase Auth ማዛወር');
      }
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
      if (payload.fullName.trim() !== member.fullName.trim()) {
        const safeName = payload.fullName.trim().slice(0, 120);
        for (const deptId of ALL_DEPT_IDS) {
          const st = member.deptStatus?.[deptId];
          if (st === 'approved' || st === 'pending') {
            await setDoc(
              doc(db, 'departments', deptId, 'roster', member.id),
              {
                memberId: member.id,
                deptId,
                fullName: safeName,
                status: st,
                absences: Math.min(500, Math.max(0, Math.floor(Number(member.absences?.[deptId] || 0)))),
                updatedAt: serverTimestamp(),
              }
            ).catch(() => {});
          }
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
      showToast(`${member.fullName} ከመዝገብ ተሰርዟል።`);
      return true;
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `members/${member.id}`);
      showToast('አባሉን ማጥፋት አልተቻለም።', true);
      return false;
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
      reportMutationError(err, OperationType.WRITE, 'church_config/main', 'የተፈቀዱ ኢሜይሎች ማስቀመጥ');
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

      // 5. Delete prayers (+ amens subcollections) and dynamic operational collections independently
      await safeRun('prayers', async () => {
        const prayersSnap = await getDocs(collection(db, 'prayers'));
        for (const pDoc of prayersSnap.docs) {
          await deleteCollectionDocs(`prayers/${pDoc.id}/amens`).catch(() => {});
          await deleteDoc(pDoc.ref).catch(() => {});
        }
      });
      const collectionsToWipe = [
        'receipts',
        'attendance',
        'ministry_reports',
        'church_assets',
        'church_expenses',
        'church_events',
        'church_songs',
        'name_correction_requests',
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

      // 7. Delete pastor_post so the system returns cleanly to 0 / empty state
      await safeRun('pastor_post', async () => {
        await deleteDoc(doc(db, 'church_content', 'pastor_post')).catch(() => {});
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
      setPastorPost(DEFAULT_PASTOR_POST);
      setNameRequests([]);
      setMyNameRequests([]);
      setChatUnreadTimestamps({ group: [], dmA: [], dmB: [] });
      setOlderDirectMessages([]);
      setHasMoreDirectMessages(false);
      directMsgCursorRef.current = null;
      setOlderPrayers([]);
      setHasMorePrayers(false);
      prayerCursorRef.current = null;
      setOlderPrivatePrayers([]);
      setHasMorePrivatePrayers(false);
      privatePrayerCursorRef.current = null;
      setOlderDeptMessages(
        ALL_DEPT_IDS.reduce(
          (acc, id) => {
            acc[id] = [];
            return acc;
          },
          {} as Record<DeptId, DepartmentMessage[]>
        )
      );
      setHasMoreDeptMessages({});
      deptMsgCursorsRef.current = {};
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
  // Per user instruction: Admin portal tabs (መጋቢ, ህብረት መሪ, ፋይናንስ, ጽህፈት ቤት, መቆጣጠሪያ)
  // appear EXCLUSIVELY on the Control page (`route === 'all-admin'`), NEVER on other pages.
  // The Member portal (#/member) is intentionally NOT linked from Control and strictly requires member login.
  // Chat is STRICTLY visible inside the Member portal (#/member when signed in as a member),
  // NEVER on Control, Pastor, Leader, Finance, or Secretariat admin portals.
  const isMemberPortalActive = route === 'member' && Boolean(memberSession);
  const activeChatUid = isMemberPortalActive ? memberSession?.memberId || '' : '';
  const [chatSeenAt, markChatSeen] = useSeenTimestamp(
    activeChatUid ? `bole_chat_seen_${activeChatUid}` : 'bole_chat_seen_guest'
  );

  const latestChatMessageMs = useMemo(() => {
    const allTs = [
      ...chatUnreadTimestamps.group,
      ...chatUnreadTimestamps.dmA,
      ...chatUnreadTimestamps.dmB,
    ];
    return allTs.length > 0 ? Math.max(...allTs) : 0;
  }, [chatUnreadTimestamps]);

  useEffect(() => {
    if (!isMemberPortalActive && chatOpen) {
      setChatOpen(false);
    }
  }, [isMemberPortalActive, chatOpen]);

  useEffect(() => {
    if (chatOpen && isMemberPortalActive) {
      markChatSeen(Math.max(Date.now(), latestChatMessageMs));
    }
  }, [chatOpen, isMemberPortalActive, latestChatMessageMs, markChatSeen]);

  const chatUnreadCount = useMemo(() => {
    if (!isMemberPortalActive || chatOpen) return 0;
    const allTs = [
      ...chatUnreadTimestamps.group,
      ...chatUnreadTimestamps.dmA,
      ...chatUnreadTimestamps.dmB,
    ];
    return allTs.filter((ms) => ms > chatSeenAt).length;
  }, [chatOpen, chatSeenAt, chatUnreadTimestamps, isMemberPortalActive]);

  const pastorBadgeCount = useMemo(
    () =>
      prayers.filter((p) => !p.prayed).length +
      ministryReports.filter((r) => !r.acknowledged).length +
      churchExpenses.filter((e) => e.status === 'pending_pastor').length,
    [churchExpenses, ministryReports, prayers]
  );

  const leaderBadgeCount = useMemo(
    () =>
      ALL_DEPT_IDS.reduce(
        (sum, id) => sum + (deptRoster[id] || []).filter((r) => r.status === 'pending').length,
        0
      ),
    [deptRoster]
  );

  const financeBadgeCount = useMemo(
    () =>
      receipts.filter((r) => r.status === 'pending').length +
      churchExpenses.filter((e) => e.status === 'pending_pastor').length,
    [churchExpenses, receipts]
  );

  const secretariatBadgeCount = useMemo(
    () =>
      nameRequests.filter((r) => r.status === 'pending').length +
      passwordResetRequests.filter((r) => r.status === 'pending').length,
    [nameRequests, passwordResetRequests]
  );

  const nowTick = useNowTick(60000);

  const memberUnreadDmCount = useMemo(
    () =>
      allDirectMessages.filter(
        (m) => !m.read && !isExpired(m.createdAt, RETENTION_MS.directMessage, nowTick)
      ).length,
    [allDirectMessages, nowTick]
  );

  const publicPrayers = useMemo(
    () =>
      allPrayers.filter(
        (p) =>
          p.visibility !== 'pastor' && !isExpired(p.createdAt, RETENTION_MS.prayer, nowTick)
      ),
    [allPrayers, nowTick]
  );

  // Hydrate per-member Amen vote state once per visible public prayer (quota-efficient)
  useEffect(() => {
    const myUid = activeMemberId || user?.uid;
    if (!authReady || !myUid || publicPrayers.length === 0) return;
    const toCheck = publicPrayers
      .filter((p) => !checkedAmenIdsRef.current.has(p.id))
      .slice(0, 40);
    if (toCheck.length === 0) return;

    toCheck.forEach((p) => checkedAmenIdsRef.current.add(p.id));
    Promise.all(
      toCheck.map(async (p) => {
        try {
          const snap = await getDoc(doc(db, 'prayers', p.id, 'amens', myUid));
          return [p.id, snap.exists()] as const;
        } catch {
          checkedAmenIdsRef.current.delete(p.id);
          return null;
        }
      })
    ).then((results) => {
      const updates: Record<string, boolean> = {};
      results.forEach((r) => {
        if (r) updates[r[0]] = r[1];
      });
      if (Object.keys(updates).length > 0) {
        setMyAmenPrayerIds((prev) => ({ ...prev, ...updates }));
      }
    });
  }, [activeMemberId, authReady, publicPrayers, user?.uid]);

  const [prayerSeenAt, markPrayerSeen] = useSeenTimestamp(
    activeMemberId ? `bole_seen_prayer_${activeMemberId}` : 'bole_seen_prayer_guest'
  );

  const memberPrayerUnreadCount = useMemo(() => {
    if (!isMemberPortalActive) return 0;
    return publicPrayers.filter(
      (p) => p.authorUid !== activeMemberId && toMillis(p.createdAt) > prayerSeenAt
    ).length;
  }, [activeMemberId, isMemberPortalActive, prayerSeenAt, publicPrayers]);

  const handleMarkPrayersSeen = useCallback(() => {
    const latest = publicPrayers.reduce(
      (max, p) => Math.max(max, toMillis(p.createdAt)),
      Date.now()
    );
    markPrayerSeen(latest);
  }, [markPrayerSeen, publicPrayers]);

  const totalAppBadgeCount = useMemo(() => {
    if (!isAuthenticated) return 0;
    if (isMemberPortalActive) {
      return memberUnreadDmCount + chatUnreadCount + memberPrayerUnreadCount;
    }
    let total = 0;
    if (isPastor) total += pastorBadgeCount;
    if (isFinance) total += financeBadgeCount;
    if (isMembershipAdmin) total += secretariatBadgeCount;
    if (isAnyAdmin || isDeptLeader) total += leaderBadgeCount;
    return total;
  }, [
    chatUnreadCount,
    financeBadgeCount,
    isAnyAdmin,
    isAuthenticated,
    isDeptLeader,
    isFinance,
    isMemberPortalActive,
    isMembershipAdmin,
    isPastor,
    leaderBadgeCount,
    memberPrayerUnreadCount,
    memberUnreadDmCount,
    pastorBadgeCount,
    secretariatBadgeCount,
  ]);

  useAppIconBadge(totalAppBadgeCount);

  const showControlPortalLinks = route === 'all-admin' && isBootstrappedAdmin;

  const controlPortalNavItems = useMemo(() => {
    if (!showControlPortalLinks) return [];
    return [
      {
        id: 'pastor' as PortalRoute,
        label: 'መጋቢ',
        icon: <ShieldCheck className="w-4 h-4" />,
        badge: pastorBadgeCount,
      },
      {
        id: 'leader' as PortalRoute,
        label: 'ህብረት መሪ',
        icon: <Users className="w-4 h-4" />,
        badge: leaderBadgeCount,
      },
      {
        id: 'finance' as PortalRoute,
        label: 'ፋይናንስ',
        icon: <Wallet className="w-4 h-4" />,
        badge: financeBadgeCount,
      },
      {
        id: 'membership-admin' as PortalRoute,
        label: 'ጽህፈት ቤት',
        icon: <ClipboardList className="w-4 h-4" />,
        badge: secretariatBadgeCount,
      },
      {
        id: 'all-admin' as PortalRoute,
        label: 'መቆጣጠሪያ',
        icon: <Settings className="w-4 h-4" />,
        badge: 0,
      },
    ];
  }, [
    financeBadgeCount,
    leaderBadgeCount,
    pastorBadgeCount,
    secretariatBadgeCount,
    showControlPortalLinks,
  ]);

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

  const showMemberLoginGate = route === 'member' && !memberSession;
  const showHomeView = !isAuthenticated || showMemberLoginGate;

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
      {!showHomeView && (
        <header className="sticky top-0 z-40 px-3 sm:px-6 pt-3">
          <div className="glass max-w-[1440px] mx-auto px-4 sm:px-6 h-14 rounded-full flex items-center justify-between gap-4">
            {/* Zone 1: Single-line Brand Wordmark */}
            <button
              type="button"
              onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
              className="flex items-center gap-2.5 text-sm sm:text-base font-bold tracking-tight text-white whitespace-nowrap shrink-0"
            >
              <FgbcLogo size={28} />
              <span className="truncate max-w-[140px] sm:max-w-[320px]">{CHURCH_OFFICIAL_NAME}</span>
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
                      className={`px-3.5 py-1.5 rounded-full transition-all whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 ${
                        active
                          ? 'bg-white text-[#181c18] shadow-sm'
                          : 'text-white/80 hover:text-white hover:bg-white/10'
                      }`}
                    >
                      <span>{item.label}</span>
                      {item.badge > 0 && (
                        <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-rose-500 text-white text-[10px] font-bold inline-flex items-center justify-center tabular-nums">
                          {item.badge > 99 ? '99+' : item.badge}
                        </span>
                      )}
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
              {isMemberPortalActive && (
                <button
                  type="button"
                  onClick={() => {
                    markChatSeen(Math.max(Date.now(), latestChatMessageMs));
                    setChatOpen(true);
                  }}
                  className="relative min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-[#8ef0d6]/35 bg-[#3cc4b4]/20 text-xs font-semibold text-[#8ef0d6] hover:bg-[#3cc4b4]/30 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  aria-label="የህብረት ቻት ክፈት"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  <span>ቻት</span>
                  {chatUnreadCount > 0 && (
                    <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-rose-500 text-white text-[10px] font-bold inline-flex items-center justify-center tabular-nums">
                      {chatUnreadCount > 99 ? '99+' : chatUnreadCount}
                    </span>
                  )}
                </button>
              )}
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
              {isMemberPortalActive && currentMember && memberSession && (
                <MemberProfileMenu
                  member={currentMember}
                  nameRequests={myNameRequests}
                  onUpdateMyPhoto={handleUpdateMyPhoto}
                  onRequestNameCorrection={handleRequestNameCorrection}
                  onOpenBadge={(m) => setBadgeMember(m)}
                  onNotify={showToast}
                />
              )}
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
                    <span className="flex-1 text-left">{item.label}</span>
                    {item.badge > 0 && (
                      <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-rose-500 text-white text-[10px] font-bold inline-flex items-center justify-center tabular-nums">
                        {item.badge > 99 ? '99+' : item.badge}
                      </span>
                    )}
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
      {showHomeView ? (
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
          memberLoginError={memberLoginError}
          onClearMemberLoginError={() => setMemberLoginError(null)}
          onSubmitPasswordResetRequest={handleSubmitPasswordResetRequest}
          onGoogleStaffSignIn={handleGoogleStaffSignIn}
          onRsvpEvent={handleRsvpEvent}
          onNotify={showToast}
          loginMode={
            explicitHashRoute === 'member'
              ? 'member-only'
              : explicitHashRoute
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
                        <span className="truncate flex-1 text-left">{item.label}</span>
                        {item.badge > 0 && (
                          <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-rose-500 text-white text-[10px] font-bold inline-flex items-center justify-center tabular-nums">
                            {item.badge > 99 ? '99+' : item.badge}
                          </span>
                        )}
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

            {route === 'member' && memberSession && (
              <MemberPortal
                currentMember={effectiveMember}
                isStaffPreview={false}
                allMembers={[]}
                previewMemberId={null}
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
                deptMessages={allDeptMessages}
                directMessages={allDirectMessages}
                myReceipts={myReceipts}
                publicPrayers={publicPrayers}
                myPrivatePrayers={allPrivatePrayers}
                myAmenPrayerIds={myAmenPrayerIds}
                prayerUnreadCount={memberPrayerUnreadCount}
                hasMoreDeptMessages={hasAnyMoreDeptMessages}
                loadingMoreDeptMessages={loadingMoreDeptMessages}
                onLoadMoreDeptMessages={handleLoadMoreDeptMessages}
                hasMoreDirectMessages={hasMoreDirectMessages}
                loadingMoreDirectMessages={loadingMoreDirectMessages}
                onLoadMoreDirectMessages={handleLoadMoreDirectMessages}
                hasMorePublicPrayers={hasMorePrayers}
                loadingMorePublicPrayers={loadingMorePrayers}
                onLoadMorePublicPrayers={handleLoadMorePrayers}
                hasMorePrivatePrayers={hasMorePrivatePrayers}
                loadingMorePrivatePrayers={loadingMorePrivatePrayers}
                onLoadMorePrivatePrayers={handleLoadMorePrivatePrayers}
                onMarkPrayersSeen={handleMarkPrayersSeen}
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
                  members={membersWithRoster}
                  departments={departments}
                  departmentSecrets={departmentSecrets}
                  pastorPost={pastorPost}
                  events={churchEvents}
                  worshipSongs={worshipSongs}
                  prayers={allPrayers}
                  attendanceRecords={attendanceRecords}
                  deptRoster={deptRoster}
                  ministryReports={ministryReports}
                  expenses={churchExpenses}
                  onPublishPastorPost={handlePublishPastorPost}
                  onCreateEvent={handleCreateEvent}
                  onDeleteEvent={handleDeleteEvent}
                  onCreateWorshipSong={handleCreateWorshipSong}
                  onDeleteWorshipSong={handleDeleteWorshipSong}
                  hasMorePrayers={hasMorePrayers}
                  loadingMorePrayers={loadingMorePrayers}
                  onLoadMorePrayers={handleLoadMorePrayers}
                  onUpdateDepartmentControl={handleUpdateDepartmentControl}
                  onTogglePrayerPrayed={handleTogglePrayerPrayed}
                  onSendDirectMessage={handleSendDirectMessage}
                  onUpdateMemberCare={handleUpdateMemberCare}
                  onAcknowledgeReport={handleAcknowledgeReport}
                  onMarkAttendanceSeen={handleMarkAttendanceSeen}
                  onDecideExpense={handleDecideExpense}
                  onOpenPrintSheet={() => setPrintSheetOpen(true)}
                  onOpenBadge={(m) => setBadgeMember(m)}
                  onCleanupExpiredData={handleCleanupExpiredData}
                  onNotify={showToast}
                />
              ) : (
                <AccessDeniedPanel onSignOut={handleSignOut} />
              ))}

            {route === 'leader' &&
              (isAnyAdmin || isDeptLeader ? (
                <LeaderPortal
                  isSuperAdmin={isBootstrappedAdmin || isPastor}
                  isAdminView={isAnyAdmin}
                  userEmail={user?.email || ''}
                  assignedDeptIds={leaderDeptIds}
                  departments={departments}
                  departmentSecrets={departmentSecrets}
                  deptMessages={allDeptMessages}
                  deptRoster={deptRoster}
                  members={isAnyAdmin ? membersWithRoster : []}
                  prayers={allPrayers}
                  attendanceRecords={attendanceRecords}
                  ministryReports={ministryReports}
                  onDecideMemberJoin={handleDecideMemberJoin}
                  onSendDepartmentMessage={handleSendDepartmentMessage}
                  onSaveAttendance={handleSaveAttendance}
                  onSubmitMinistryReport={handleSubmitMinistryReport}
                  onSyncRoster={isAnyAdmin ? handleSyncDepartmentRoster : undefined}
                  unsyncedRosterCount={unsyncedRosterCount}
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
                  userUid={user?.uid || ''}
                  onNotify={showToast}
                />
              ) : (
                <AccessDeniedPanel onSignOut={handleSignOut} />
              ))}

            {route === 'membership-admin' &&
              (isMembershipAdmin ? (
                <MembershipAdminPortal
                  members={membersWithRoster}
                  departments={departments}
                  deptRoster={deptRoster}
                  assets={churchAssets}
                  nameRequests={nameRequests}
                  passwordResetRequests={passwordResetRequests}
                  memberApplications={memberApplications}
                  userUid={user?.uid || ''}
                  userEmail={user?.email || ''}
                  onDecideApplication={handleDecideApplication}
                  onDeleteApplication={handleDeleteApplication}
                  onRegisterOfficeMember={handleRegisterOfficeMember}
                  registrationError={registrationError}
                  onClearRegistrationError={() => setRegistrationError(null)}
                  onResetMemberCredentials={handleResetMemberCredentials}
                  onUpdateMember={handleUpdateMember}
                  onDeleteMember={handleDeleteMember}
                  onAddChurchAsset={handleAddChurchAsset}
                  onDeleteChurchAsset={handleDeleteChurchAsset}
                  onDecideNameRequest={handleDecideNameRequest}
                  onDecidePasswordResetRequest={handleDecidePasswordResetRequest}
                  onMarkMemberMustChangePassword={handleMarkMemberMustChangePassword}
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
                  userEmail={user?.email || ''}
                  userUid={user?.uid || ''}
                  onSaveConfig={handleSaveChurchConfig}
                  onNavigate={navigateTo}
                  onResetAllData={handleResetAllData}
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

      {isMemberPortalActive && memberSession && (
        <CommunityChat
          open={chatOpen}
          onClose={() => {
            markChatSeen(Math.max(Date.now(), latestChatMessageMs));
            setChatOpen(false);
          }}
          chatId={memberSession.memberId}
          defaultDisplayName={effectiveMember?.fullName || 'አባል'}
          defaultRoleLabel="አባል"
          defaultAvatarUrl={effectiveMember?.photoUrl || undefined}
          isAdmin={false}
          onSeenLatest={(ms) => markChatSeen(ms)}
          onNotify={showToast}
        />
      )}

      {memberSession && currentMember?.mustChangePassword && (
        <ForcePasswordChangeModal
          memberDocId={currentMember.id}
          username={memberSession.username}
          onSuccess={(message?: string) => {
            setCurrentMember((prev) => (prev ? { ...prev, mustChangePassword: false } : prev));
            showToast(message || 'አዲሱ የይለፍ ቃልዎ በተሳካ ሁኔታ ተቀይሯል!');
          }}
          onSignOut={handleSignOut}
          onNotify={showToast}
        />
      )}

      {/* HAVEN GLASS TOAST */}
      {toast && <SpatialToast msg={toast.msg} isError={toast.isError} />}
    </div>
  );
}

function ForcePasswordChangeModal({
  memberDocId,
  username,
  onSuccess,
  onSignOut,
  onNotify,
}: {
  memberDocId: string;
  username: string;
  onSuccess: (message?: string) => void;
  onSignOut: () => void;
  onNotify: (msg: string, isError?: boolean) => void;
}) {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPasswords, setShowPasswords] = useState(false);
  const [needsReauth, setNeedsReauth] = useState(false);
  const [passwordAlreadyChanged, setPasswordAlreadyChanged] = useState(false);
  const [inlineError, setInlineError] = useState<{ msg: string; code?: string } | null>(null);
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setInlineError(null);

    if (passwordAlreadyChanged) {
      setSaving(true);
      try {
        await completeFirstLoginPasswordChange(memberDocId, newPassword, {
          skipAuthUpdate: true,
        });
        onSuccess();
      } catch (err) {
        if (isPasswordChangeError(err)) {
          if (err.passwordAlreadyChanged) setPasswordAlreadyChanged(true);
          setInlineError({ msg: err.message, code: err.code });
          onNotify(err.message, true);
        } else {
          const msg = err instanceof Error ? err.message : 'ሁኔታውን ማዘመን አልተቻለም።';
          setInlineError({ msg });
          onNotify(msg, true);
        }
      } finally {
        setSaving(false);
      }
      return;
    }

    if (needsReauth && !currentPassword) {
      const msg = 'እባክዎ መጀመሪያ የአሁኑን ጊዜያዊ ፓስወርድዎን ያስገቡ።';
      setInlineError({ msg });
      onNotify(msg, true);
      return;
    }

    if (newPassword.trim().length < 8) {
      const msg = 'አዲሱ ፓስወርድ ቢያንስ 8 ፊደላት ወይም ቁጥሮች መሆን አለበት።';
      setInlineError({ msg });
      onNotify(msg, true);
      return;
    }

    if (newPassword !== confirmPassword) {
      const msg = 'ሁለቱ አዲስ ፓስወርዶች አይመሳሰሉም።';
      setInlineError({ msg });
      onNotify(msg, true);
      return;
    }

    setSaving(true);
    try {
      await completeFirstLoginPasswordChange(memberDocId, newPassword, {
        currentPassword: needsReauth ? currentPassword : undefined,
      });
      onSuccess();
    } catch (err) {
      if (isPasswordChangeError(err)) {
        if (err.needsReauth) setNeedsReauth(true);
        if (err.passwordAlreadyChanged) setPasswordAlreadyChanged(true);
        setInlineError({ msg: err.message, code: err.code });
        onNotify(err.message, true);
      } else {
        const msg = err instanceof Error ? err.message : 'ፓስወርድ መቀየር አልተቻለም።';
        setInlineError({ msg });
        onNotify(msg, true);
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4 overflow-y-auto">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-md glass-panel rounded-[28px] p-6 space-y-4 border border-white/20 text-white my-auto"
      >
        <div className="space-y-1">
          <h2 className="text-base font-bold">አዲስ የይለፍ ቃል (Password) ይቀይሩ</h2>
          <p className="text-xs text-white/75 leading-relaxed">
            ሰላም <strong>@{username}</strong>! ለደህንነትዎ ሲባል በጽህፈት ቤት የተሰጠዎትን ጊዜያዊ ኮድ በራስዎ አዲስ ፓስወርድ መቀየር አለብዎት።
          </p>
        </div>

        {inlineError && (
          <div className="rounded-2xl border border-rose-400/45 bg-rose-500/15 p-3.5 text-xs text-rose-100 flex items-start gap-2.5 leading-relaxed">
            <AlertCircle className="w-4 h-4 text-rose-300 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <p>{inlineError.msg}</p>
              {inlineError.code && (
                <p className="text-[10px] font-mono text-rose-200/80">
                  ኮድ: {inlineError.code}
                </p>
              )}
            </div>
          </div>
        )}

        {!passwordAlreadyChanged && (
          <div className="space-y-3">
            {needsReauth && (
              <div>
                <label className="block text-[11px] font-semibold text-amber-200 mb-1">
                  የአሁኑ ጊዜያዊ ፓስወርድ
                </label>
                <input
                  type={showPasswords ? 'text' : 'password'}
                  required
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  placeholder="ጽህፈት ቤት የሰጠዎት ኮድ"
                  className="w-full px-3.5 py-2.5 rounded-xl ecms-input text-sm"
                />
              </div>
            )}

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-[11px] font-semibold text-white/75">
                  አዲስ ፓስወርድ (ቢያንስ 8 ፊደል/ቁጥር)
                </label>
                <button
                  type="button"
                  onClick={() => setShowPasswords((v) => !v)}
                  className="inline-flex items-center gap-1 text-[11px] text-[#7ee8d0] hover:underline cursor-pointer"
                >
                  {showPasswords ? (
                    <>
                      <EyeOff className="w-3.5 h-3.5" /> ደብቅ
                    </>
                  ) : (
                    <>
                      <Eye className="w-3.5 h-3.5" /> አሳይ
                    </>
                  )}
                </button>
              </div>
              <input
                type={showPasswords ? 'text' : 'password'}
                required
                minLength={8}
                autoComplete="new-password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl ecms-input text-sm"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-white/75 mb-1">
                አዲሱን ፓስወርድ ይድገሙ
              </label>
              <input
                type={showPasswords ? 'text' : 'password'}
                required
                minLength={8}
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl ecms-input text-sm"
              />
            </div>
          </div>
        )}

        <div className="space-y-2.5 pt-1">
          <button
            type="submit"
            disabled={saving}
            className="w-full min-h-[44px] rounded-full spatial-mint-btn text-xs font-bold disabled:opacity-60 cursor-pointer"
          >
            {saving
              ? 'በመቀየር ላይ...'
              : passwordAlreadyChanged
              ? 'ዳታቤዝ ላይ ድጋሚ ሞክር'
              : 'አዲስ ፓስወርድ አስቀምጥ'}
          </button>

          {passwordAlreadyChanged && (
            <button
              type="button"
              onClick={() =>
                onSuccess(
                  'አዲሱ ፓስወርድዎ ተቀይሯል! በሚቀጥለው ጊዜ በአዲሱ ፓስወርድ ይግቡ።'
                )
              }
              className="w-full min-h-[40px] rounded-full border border-[#7ee8d0]/45 bg-[#7ee8d0]/12 hover:bg-[#7ee8d0]/20 text-xs font-semibold text-[#7ee8d0] cursor-pointer"
            >
              በአዲሱ ፓስወርድ ወደ አፑ ቀጥል
            </button>
          )}

          <button
            type="button"
            onClick={onSignOut}
            className="w-full min-h-[40px] rounded-full border border-white/20 bg-white/5 hover:bg-white/10 text-xs font-semibold text-white/80 inline-flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" /> ውጣ (Sign Out)
          </button>
        </div>
      </form>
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
  const [isPublicApplyRoute, setIsPublicApplyRoute] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return (
      new URLSearchParams(window.location.search).get('apply') === '1' ||
      window.location.hash === '#/apply' ||
      window.location.hash.startsWith('#/apply?')
    );
  });

  useEffect(() => {
    const syncBadgeRoute = () => {
      setStandaloneBadgeId(parseBadgeHashId());
      setIsPublicApplyRoute(
        new URLSearchParams(window.location.search).get('apply') === '1' ||
          window.location.hash === '#/apply' ||
          window.location.hash.startsWith('#/apply?')
      );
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

  if (isPublicApplyRoute) {
    return (
      <ErrorBoundary>
        <PublicApplicationView />
      </ErrorBoundary>
    );
  }

  return (
    <ErrorBoundary>
      <AppContent />
    </ErrorBoundary>
  );
}
