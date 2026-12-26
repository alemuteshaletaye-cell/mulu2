import React, { useCallback, useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Award,
  Camera,
  Check,
  Columns,
  Copy,
  Download,
  Eye,
  FileText,
  Home,
  Info,
  KeyRound,
  Link2,
  Mail,
  MessageSquare,
  Package,
  Pencil,
  PhoneOff,
  Printer,
  QrCode,
  RefreshCw,
  Search,
  Share2,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Trash2,
  Upload,
  User,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import {
  ALL_DEPT_IDS,
  AssetCondition,
  BOLE_ZONES,
  ChurchAsset,
  Department,
  DepartmentRosterEntry,
  DeptId,
  Member,
  MemberApplication,
  MemberExtendedProfile,
  NameCorrectionRequest,
  PasswordResetRequest,
  SPIRITUAL_STAGES,
  SpiritualStage,
  VALIDATION_LIMITS,
  formatTimestamp,
} from '../types';
import { parseChildrenJson } from '../data/memberFormConstants';
import { compressSquarePhoto } from '../utils/photoCompress';
import { exportToCsv } from '../utils/exportCsv';
import { exportToExcel, printTableAsPdf } from '../utils/exportExcel';
import { exportToWord } from '../utils/exportWord';
import {
  generateOfficePassword,
  isValidUsername,
  normalizeUsername,
  suggestUsername,
} from '../utils/memberAuth';
import { AnimatedCounter } from './AnimatedCounter';
import { ExtendedMemberForm } from './ExtendedMemberForm';
import { FamilyLinkInput } from './FamilyLinkInput';
import { FgbcLogo } from './FgbcLogo';
import { MemberInfoModal } from './MemberInfoModal';
import { MessagingHub, PartnerContact } from './MessagingHub';
import { PrintableMembershipForms } from './PrintableMembershipForms';
import { loadExtendedProfile, saveExtendedProfile } from '../utils/extendedProfile';

export interface IssuedCredentialSlip {
  fullName: string;
  badgeCode: string;
  username: string;
  password: string;
  loginEmail?: string;
}

type CertificateType = 'baptism' | 'marriage' | 'dedication' | 'transfer';

interface MembershipAdminPortalProps {
  members: Member[];
  departments: Department[];
  deptRoster?: Record<DeptId, DepartmentRosterEntry[]>;
  assets: ChurchAsset[];
  nameRequests?: NameCorrectionRequest[];
  passwordResetRequests?: PasswordResetRequest[];
  memberApplications?: MemberApplication[];
  userUid?: string;
  userEmail?: string;
  onDecideApplication?: (
    app: MemberApplication,
    status: 'approved' | 'rejected',
    note?: string
  ) => Promise<void>;
  onDeleteApplication?: (appId: string) => Promise<void>;
  onSeedStarterData?: () => Promise<void>;
  onRegisterOfficeMember: (payload: {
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
  }) => Promise<IssuedCredentialSlip | null>;
  registrationError?: string | null;
  onClearRegistrationError?: () => void;
  onResetMemberCredentials: (
    member: Member,
    username: string,
    password: string,
    realEmail?: string
  ) => Promise<IssuedCredentialSlip | null>;
  onUpdateMember: (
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
  ) => Promise<boolean>;
  onDeleteMember: (member: Member) => Promise<boolean>;
  onAddChurchAsset: (payload: {
    name: string;
    category: string;
    quantity: number;
    condition: AssetCondition;
    location: string;
    serialOrTag: string;
  }) => Promise<void>;
  onDeleteChurchAsset: (assetId: string) => Promise<void>;
  onDecideNameRequest?: (
    req: NameCorrectionRequest,
    decision: 'approved' | 'rejected',
    note?: string
  ) => Promise<void>;
  onDecidePasswordResetRequest?: (
    req: PasswordResetRequest,
    status: 'resolved' | 'dismissed'
  ) => Promise<void>;
  onMarkMemberMustChangePassword?: (member: Member) => Promise<boolean>;
  onOpenBadge: (member: Member) => void;
  onNotify: (msg: string, isError?: boolean) => void;
}

const CERTIFICATE_META: Record<
  CertificateType,
  { title: string; subtitle: string; bodyIntro: string; secondaryLabel: string }
> = {
  baptism: {
    title: 'የጥምቀት ምስክር ወረቀት',
    subtitle: 'Certificate of Water Baptism',
    bodyIntro:
      'ጌታችንና መድኃኒታችን ኢየሱስ ክርስቶስን እንደ ግል አዳኝ በመቀበል በአብ፣ በወልድ እና በመንፈስ ቅዱስ ስም በውኃ መጠመቃቸውን ቤተክርስቲያናችን በደስታ ትመሰክራለች።',
    secondaryLabel: 'የጥምቀት ቀን እና ያጠመቁ መጋቢ',
  },
  marriage: {
    title: 'የጋብቻ ምስክር ወረቀት',
    subtitle: 'Certificate of Christian Marriage',
    bodyIntro:
      'በእግዚአብሔር ፊት እና በቤተክርስቲያን ምስክርነት ቅዱስ ጋብቻቸውን በጸሎትና በቡራኬ መፈጸማቸውን ይህ የምስክር ወረቀት ያረጋግጣል።',
    secondaryLabel: 'የተጋቢዋ / የተጋቢው ሙሉ ስም',
  },
  dedication: {
    title: 'የህጻናት ምርቃት ወረቀት',
    subtitle: 'Certificate of Child Dedication',
    bodyIntro:
      'ይህ ህጻን በቤተክርስቲያን ጉባኤ ፊት ለእግዚአብሔር መሰጠቱንና በጸሎት መባረኩን በደስታ እንመሰክራለን።',
    secondaryLabel: 'የወላጆች ሙሉ ስም',
  },
  transfer: {
    title: 'የዝውውር ሸኚ ደብዳቤ',
    subtitle: 'Official Church Membership Transfer Letter',
    bodyIntro:
      'ከዚህ በታች ስማቸው የተጠቀሰው የቤተክርስቲያናችን ታማኝ አባል የነበሩ ሲሆን፣ በመልካም ክርስቲያናዊ ምስክርነት ወደ ሚሄዱበት አጥቢያ ቤተክርስቲያን በፍቅር ሸኝተናቸዋል።',
    secondaryLabel: 'የሚዛወሩበት ቤተክርስቲያን / ከተማ',
  },
};

export const MembershipAdminPortal: React.FC<MembershipAdminPortalProps> = ({
  members,
  departments,
  deptRoster = {} as Record<DeptId, DepartmentRosterEntry[]>,
  assets,
  nameRequests = [],
  passwordResetRequests = [],
  memberApplications = [],
  userUid = '',
  userEmail = '',
  onDecideApplication,
  onDeleteApplication,
  onSeedStarterData,
  onRegisterOfficeMember,
  registrationError,
  onClearRegistrationError,
  onResetMemberCredentials,
  onUpdateMember,
  onDeleteMember,
  onAddChurchAsset,
  onDeleteChurchAsset,
  onDecideNameRequest,
  onDecidePasswordResetRequest,
  onMarkMemberMustChangePassword,
  onOpenBadge,
  onNotify,
}) => {
  const [deskTab, setDeskTab] = useState<'registry' | 'messaging' | 'requests' | 'assets' | 'certificates'>('registry');
  const [decidingReqId, setDecidingReqId] = useState<string | null>(null);
  const [decidingResetId, setDecidingResetId] = useState<string | null>(null);
  const pendingApplications = useMemo(
    () => memberApplications.filter((a) => a.status === 'pending'),
    [memberApplications]
  );
  const pendingNameRequests = useMemo(
    () => nameRequests.filter((r) => r.status === 'pending'),
    [nameRequests]
  );
  const pendingResetRequests = useMemo(
    () => passwordResetRequests.filter((r) => r.status === 'pending'),
    [passwordResetRequests]
  );
  const totalPendingRequests = pendingNameRequests.length + pendingResetRequests.length;
  const [seedingStarter, setSeedingStarter] = useState(false);

  // Batch 2 Members Hub state (Sub-tabs, Application Options, Printable Forms, Share Link, Bulk CSV, Export, Columns)
  const [memberSubTab, setMemberSubTab] = useState<'applications' | 'active' | 'former' | 'children' | 'partners'>('active');
  const [showAppOptions, setShowAppOptions] = useState(false);
  const [printableFormType, setPrintableFormType] = useState<'member' | 'child' | null>(null);
  const [showShareLinkModal, setShowShareLinkModal] = useState(false);
  const [copiedAppLink, setCopiedAppLink] = useState(false);
  const [viewAppTarget, setViewAppTarget] = useState<MemberApplication | null>(null);
  const [approvingApp, setApprovingApp] = useState<MemberApplication | null>(null);

  const [showExportModal, setShowExportModal] = useState(false);
  const [exportFormat, setExportFormat] = useState<'excel' | 'pdf' | 'csv' | 'word'>('excel');
  const [exportOrientation, setExportOrientation] = useState<'landscape' | 'portrait'>('landscape');

  const [showImportModal, setShowImportModal] = useState(false);
  const [importRows, setImportRows] = useState<Array<{ fullName: string; phone: string; zone: string; address: string; householdName: string }>>([]);
  const [importingCsv, setImportingCsv] = useState(false);

  const [showColumnsMenu, setShowColumnsMenu] = useState(false);
  const [visibleCols, setVisibleCols] = useState({
    gender: false,
    team: false,
    email: false,
    dob: false,
    country: false,
    region: false,
    city: false,
    idType: false,
  });

  // On-demand extended profile cache (ZERO per-member onSnapshot listeners!)
  const [extProfilesCache, setExtProfilesCache] = useState<Record<string, MemberExtendedProfile | null>>({});
  const [loadingExtProfiles, setLoadingExtProfiles] = useState(false);
  const [extCacheLoaded, setExtCacheLoaded] = useState(false);

  // New member registration state
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [zone, setZone] = useState(BOLE_ZONES[0]);
  const [householdName, setHouseholdName] = useState('');
  const [hasSmartphone, setHasSmartphone] = useState(true);
  const [baptized, setBaptized] = useState(true);
  const [spiritualStage, setSpiritualStage] = useState<SpiritualStage>('አዲስ አማኝ');
  const [deptId, setDeptId] = useState<DeptId | ''>('');
  const [photoUrl, setPhotoUrl] = useState<string>('');
  const [processingPhoto, setProcessingPhoto] = useState(false);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState(() => generateOfficePassword(8));
  const [realEmail, setRealEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  // One-time credential slip modal
  const [credentialSlip, setCredentialSlip] = useState<IssuedCredentialSlip | null>(null);
  const [copiedSlip, setCopiedSlip] = useState(false);

  // Reset / issue login modal
  const [resetTarget, setResetTarget] = useState<Member | null>(null);
  const [resetUsername, setResetUsername] = useState('');
  const [resetPassword, setResetPassword] = useState('');
  const [resetRealEmail, setResetRealEmail] = useState('');
  const [resetting, setResetting] = useState(false);

  // Edit member modal
  const [editTarget, setEditTarget] = useState<Member | null>(null);
  const [editFullName, setEditFullName] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editAddress, setEditAddress] = useState('');
  const [editZone, setEditZone] = useState(BOLE_ZONES[0]);
  const [editHousehold, setEditHousehold] = useState('');
  const [editStage, setEditStage] = useState<SpiritualStage>('አዲስ አማኝ');
  const [editBaptized, setEditBaptized] = useState(false);
  const [editSmartphone, setEditSmartphone] = useState(true);
  const [editActive, setEditActive] = useState(true);
  const [editPhotoUrl, setEditPhotoUrl] = useState('');
  const [editProcessingPhoto, setEditProcessingPhoto] = useState(false);
  const [savingEdit, setSavingEdit] = useState(false);

  // Delete member confirmation modal
  const [deleteTarget, setDeleteTarget] = useState<Member | null>(null);
  const [deletingMember, setDeletingMember] = useState(false);

  // Member full info modal (linked family + attendance activity)
  const [infoTarget, setInfoTarget] = useState<Member | null>(null);
  const [showExtendedCreate, setShowExtendedCreate] = useState(false);
  const [extendedEditTarget, setExtendedEditTarget] = useState<{
    member: Member;
    profile: MemberExtendedProfile | null;
  } | null>(null);

  // Directory filters
  const [search, setSearch] = useState('');
  const [phoneFilter, setPhoneFilter] = useState<'all' | 'smartphone' | 'offline'>('all');
  const [zoneFilter, setZoneFilter] = useState<string>('all');

  // Church Assets form state
  const [assetName, setAssetName] = useState('');
  const [assetCategory, setAssetCategory] = useState('የድምፅ እና ሙዚቃ መሳሪያ');
  const [assetQty, setAssetQty] = useState('1');
  const [assetCondition, setAssetCondition] = useState<AssetCondition>('ጥሩ (Good)');
  const [assetLocation, setAssetLocation] = useState('ዋናው አዳራሽ');
  const [assetTag, setAssetTag] = useState('');
  const [savingAsset, setSavingAsset] = useState(false);

  // Printable Amharic Certificates state
  const [certType, setCertType] = useState<CertificateType>('baptism');
  const [certRecipient, setCertRecipient] = useState('');
  const [certSecondary, setCertSecondary] = useState('');
  const [certDate, setCertDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [certRef] = useState(() => `ECMS-BL-${Math.floor(10000 + Math.random() * 90000)}`);
  const [certNotes, setCertNotes] = useState('');

  const migratedOldIds = useMemo(() => {
    const ids = new Set<string>();
    members.forEach((m) => {
      if (m.migratedFromId && !m.id.startsWith('m_')) {
        ids.add(m.migratedFromId);
      }
    });
    return ids;
  }, [members]);

  const activeRegistryMembers = useMemo(
    () => members.filter((m) => !migratedOldIds.has(m.id)),
    [members, migratedOldIds]
  );

  const stats = useMemo(() => {
    const smartphone = activeRegistryMembers.filter((m) => m.hasSmartphone !== false).length;
    const offline = activeRegistryMembers.filter((m) => m.hasSmartphone === false).length;
    const households = new Set(
      activeRegistryMembers.map((m) => (m.householdName || '').trim()).filter(Boolean)
    ).size;
    return { total: activeRegistryMembers.length, smartphone, offline, households };
  }, [activeRegistryMembers]);

  const zoneChartData = useMemo(() => {
    return BOLE_ZONES.map((z) => {
      const inZone = activeRegistryMembers.filter((m) => m.zone === z);
      return {
        name: z.split('—')[0].trim(),
        ስማርት: inZone.filter((m) => m.hasSmartphone !== false).length,
        ስልክ_የሌለው: inZone.filter((m) => m.hasSmartphone === false).length,
      };
    });
  }, [activeRegistryMembers]);

  const loadAllExtendedProfilesOnDemand = useCallback(async () => {
    if (loadingExtProfiles) return;
    const missing = activeRegistryMembers.filter((m) => !(m.id in extProfilesCache) && !m.id.startsWith('m_'));
    if (missing.length === 0) {
      setExtCacheLoaded(true);
      return;
    }
    setLoadingExtProfiles(true);
    try {
      const next: Record<string, MemberExtendedProfile | null> = {};
      const batchSize = 10;
      for (let i = 0; i < Math.min(missing.length, 150); i += batchSize) {
        const chunk = missing.slice(i, i + batchSize);
        const results = await Promise.all(
          chunk.map(async (m) => {
            try {
              return [m.id, await loadExtendedProfile(m.id)] as const;
            } catch {
              return [m.id, null] as const;
            }
          })
        );
        results.forEach(([id, prof]) => {
          next[id] = prof;
        });
      }
      setExtProfilesCache((prev) => ({ ...prev, ...next }));
      setExtCacheLoaded(true);
    } finally {
      setLoadingExtProfiles(false);
    }
  }, [activeRegistryMembers, extProfilesCache, loadingExtProfiles]);

  const derivedChildren = useMemo(() => {
    const rows: Array<{
      key: string;
      fullName: string;
      gender: string;
      birthDate: string;
      note: string;
      parentId: string;
      parentName: string;
      parentPhone: string;
    }> = [];
    activeRegistryMembers.forEach((m) => {
      const prof = extProfilesCache[m.id];
      if (!prof?.childrenJson) return;
      parseChildrenJson(prof.childrenJson).forEach((child, idx) => {
        if (!child.fullName.trim()) return;
        rows.push({
          key: `${m.id}-c-${idx}`,
          fullName: child.fullName,
          gender: child.gender || '-',
          birthDate: child.birthDate || '-',
          note: child.note || '-',
          parentId: m.id,
          parentName: m.fullName,
          parentPhone: m.phone,
        });
      });
    });
    return rows;
  }, [activeRegistryMembers, extProfilesCache]);

  const derivedPartners = useMemo<PartnerContact[]>(() => {
    const list: PartnerContact[] = [];
    activeRegistryMembers.forEach((m) => {
      const prof = extProfilesCache[m.id];
      if (!prof) return;
      const spouseFull = [prof.spouseFirstName, prof.spouseFatherName, prof.spouseGrandfatherName]
        .filter(Boolean)
        .join(' ')
        .trim();
      if (!spouseFull && !prof.spousePhone) return;
      list.push({
        key: `${m.id}-sp`,
        name: spouseFull || 'ያልተገለጸ ስም',
        phone: prof.spousePhone || '',
        relationLabel: 'የትዳር አጋር',
        memberId: m.id,
        memberName: m.fullName,
      });
    });
    return list;
  }, [activeRegistryMembers, extProfilesCache]);

  const growthChartData = useMemo(() => {
    const monthNames = ['ጃንዋሪ', 'ፌብ', 'ማርች', 'ኤፕሪል', 'ሜይ', 'ጁን', 'ጁላይ', 'ኦገስት', 'ሴፕ', 'ኦክት', 'ኖቭ', 'ዲሴ'];
    const now = new Date();
    const buckets: Array<{ key: string; name: string; የተጨመሩ: number; የለቀቁ: number }> = [];
    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      buckets.push({
        key: `${d.getFullYear()}-${d.getMonth()}`,
        name: monthNames[d.getMonth()],
        የተጨመሩ: 0,
        የለቀቁ: 0,
      });
    }
    const bucketMap = new Map(buckets.map((b) => [b.key, b]));
    activeRegistryMembers.forEach((m) => {
      const ts = m.createdAt as { toDate?: () => Date } | number | undefined;
      let dt: Date | null = null;
      if (ts && typeof ts === 'object' && typeof ts.toDate === 'function') dt = ts.toDate();
      else if (typeof ts === 'number') dt = new Date(ts);
      if (!dt) return;
      const key = `${dt.getFullYear()}-${dt.getMonth()}`;
      const bucket = bucketMap.get(key);
      if (!bucket) return;
      bucket.የተጨመሩ += 1;
      if (m.active === false) bucket.የለቀቁ += 1;
    });
    return buckets;
  }, [activeRegistryMembers]);

  const formerMembers = useMemo(
    () => members.filter((m) => m.active === false || migratedOldIds.has(m.id)),
    [members, migratedOldIds]
  );

  const filteredMembers = useMemo(() => {
    const source =
      memberSubTab === 'former'
        ? formerMembers
        : activeRegistryMembers.filter((m) => m.active !== false);
    const q = search.trim().toLowerCase();
    return source.filter((m) => {
      const matchText =
        !q ||
        m.fullName.toLowerCase().includes(q) ||
        m.phone.toLowerCase().includes(q) ||
        m.address.toLowerCase().includes(q) ||
        (m.zone || '').toLowerCase().includes(q) ||
        (m.householdName || '').toLowerCase().includes(q) ||
        m.badgeCode.toLowerCase().includes(q) ||
        (m.username || '').toLowerCase().includes(q);
      if (!matchText) return false;
      if (phoneFilter === 'smartphone' && m.hasSmartphone === false) return false;
      if (phoneFilter === 'offline' && m.hasSmartphone !== false) return false;
      if (zoneFilter !== 'all' && m.zone !== zoneFilter) return false;
      return true;
    });
  }, [activeRegistryMembers, formerMembers, memberSubTab, phoneFilter, search, zoneFilter]);

  const hasAnyExtColEnabled = Object.entries(visibleCols).some(
    ([k, v]) => v && k !== 'team'
  );

  const shareableApplyUrl = useMemo(() => {
    const base = window.location.origin + window.location.pathname;
    return `${base}?apply=1`;
  }, []);

  const handleAutoFillCredentials = () => {
    const suffix = String(Math.floor(1000 + Math.random() * 9000));
    setUsername(suggestUsername(fullName, suffix));
    setPassword(generateOfficePassword(8));
  };

  const handlePhotoFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      onNotify('እባክዎ ትክክለኛ የምስል ፋይል (JPG/PNG) ይምረጡ።', true);
      return;
    }
    setProcessingPhoto(true);
    try {
      const dataUrl = await compressSquarePhoto(file, 320, 0.82);
      setPhotoUrl(dataUrl);
      onNotify('ፎቶው ተዘጋጅቷል! ምዝገባውን ሲያጠናቅቁ አብሮ ይቀመጣል።');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'ፎቶውን መጫን አልተቻለም።', true);
    } finally {
      setProcessingPhoto(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    onClearRegistrationError?.();
    if (fullName.trim().length < 2 || phone.trim().length < 7 || address.trim().length < 2) {
      const msg = 'እባክዎ ሙሉ ስም (ቢያንስ 2 ፊደል)፣ ስልክ ቁጥር (ቢያንስ 7 አሃዝ) እና መኖሪያ አድራሻ በትክክል ያስገቡ።';
      setLocalError(msg);
      onNotify(msg, true);
      return;
    }

    let cleanUser: string | undefined;
    let cleanPass: string | undefined;

    if (hasSmartphone) {
      const rawUser = username.trim();
      const suffix = String(Math.floor(1000 + Math.random() * 9000));
      cleanUser = rawUser
        ? normalizeUsername(rawUser)
        : suggestUsername(fullName, suffix);
      cleanPass = password.trim() || generateOfficePassword(8);
      if (!isValidUsername(cleanUser)) {
        const msg =
          'የተጠቃሚ ስም (Username) ከ3-32 የእንግሊዝኛ ፊደል/ቁጥር (a-z, 0-9, ., _, -) ብቻ መሆን አለበት። ባዶ ከተዉት ራሱ ይፈጥረዋል።';
        setLocalError(msg);
        onNotify(msg, true);
        return;
      }
      if (cleanPass.length < 6) {
        const msg = 'የይለፍ ቃሉ (Password) ቢያንስ 6 ፊደላት/ቁጥሮች መሆን አለበት።';
        setLocalError(msg);
        onNotify(msg, true);
        return;
      }
      const duplicate = members.find((m) => (m.username || '').toLowerCase() === cleanUser);
      if (duplicate) {
        const msg = `ይህ የተጠቃሚ ስም (@${cleanUser}) ቀድሞ ለሌላ አባል ተሰጥቷል! እባክዎ ሌላ ይምረጡ ወይም «በራስ-ሰር ፍጠር» ይጫኑ።`;
        setLocalError(msg);
        onNotify(msg, true);
        return;
      }
      if (!rawUser) setUsername(cleanUser);
    }

    setSubmitting(true);
    try {
      const slip = await onRegisterOfficeMember({
        fullName: fullName.trim().slice(0, VALIDATION_LIMITS.fullNameMax),
        phone: phone.trim().slice(0, VALIDATION_LIMITS.phoneMax),
        address: address.trim().slice(0, VALIDATION_LIMITS.addressMax),
        zone,
        householdName: householdName.trim().slice(0, VALIDATION_LIMITS.householdMax),
        hasSmartphone,
        baptized,
        spiritualStage,
        deptId,
        photoUrl: photoUrl || undefined,
        username: cleanUser,
        password: cleanPass,
        realEmail: hasSmartphone && realEmail.trim() ? realEmail.trim().toLowerCase() : undefined,
      });
      if (slip === null) {
        // Registration failed — keep inputs intact so admin can retry
        return;
      }
      if (slip.username) {
        setCredentialSlip(slip);
        setCopiedSlip(false);
      }
      setFullName('');
      setPhone('');
      setAddress('');
      setHouseholdName('');
      setDeptId('');
      setPhotoUrl('');
      setUsername('');
      setRealEmail('');
      setPassword(generateOfficePassword(8));
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'ምዝገባው አልተሳካም፤ እባክዎ ደግመው ይሞክሩ።';
      onNotify(msg, true);
    } finally {
      setSubmitting(false);
    }
  };

  const handleSeedClick = async () => {
    if (!onSeedStarterData) return;
    setSeedingStarter(true);
    try {
      await onSeedStarterData();
    } finally {
      setSeedingStarter(false);
    }
  };

  const openResetModal = (m: Member) => {
    const suffix = m.badgeCode.slice(-4) || String(Math.floor(1000 + Math.random() * 9000));
    setResetTarget(m);
    setResetUsername(m.username || suggestUsername(m.fullName, suffix));
    setResetPassword(generateOfficePassword(8));
    setResetRealEmail('');
  };

  const handleResetSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetTarget) return;
    const cleanUser = normalizeUsername(resetUsername);
    if (!isValidUsername(cleanUser) || resetPassword.trim().length < 8) {
      onNotify('ትክክለኛ Username እና ቢያንስ 8 ፊደል/ቁጥር Password ያስገቡ።', true);
      return;
    }
    const duplicate = members.find(
      (m) => m.id !== resetTarget.id && (m.username || '').toLowerCase() === cleanUser
    );
    if (duplicate) {
      onNotify(`ይህ የተጠቃሚ ስም (@${cleanUser}) ቀድሞ ተይዟል!`, true);
      return;
    }
    setResetting(true);
    try {
      const slip = await onResetMemberCredentials(
        resetTarget,
        cleanUser,
        resetPassword.trim(),
        resetRealEmail.trim() ? resetRealEmail.trim().toLowerCase() : undefined
      );
      if (slip) {
        setResetTarget(null);
        setResetRealEmail('');
        setCredentialSlip(slip);
        setCopiedSlip(false);
      }
    } finally {
      setResetting(false);
    }
  };

  const handleAddAssetSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (assetName.trim().length < 2) return;
    setSavingAsset(true);
    try {
      await onAddChurchAsset({
        name: assetName.trim().slice(0, VALIDATION_LIMITS.assetNameMax),
        category: assetCategory,
        quantity: Math.max(1, Math.floor(Number(assetQty || 1))),
        condition: assetCondition,
        location: assetLocation.trim() || 'ዋናው ህንፃ',
        serialOrTag: assetTag.trim(),
      });
      setAssetName('');
      setAssetQty('1');
      setAssetTag('');
    } finally {
      setSavingAsset(false);
    }
  };

  const handlePrintCertificate = () => {
    document.body.classList.add('print-cert-mode');
    window.print();
    setTimeout(() => document.body.classList.remove('print-cert-mode'), 500);
  };

  const copySlipText = () => {
    if (!credentialSlip) return;
    const emailLine = credentialSlip.loginEmail ? `\nመግቢያ ኢሜይል: ${credentialSlip.loginEmail}` : '';
    const text = `የቦሌ አጥቢያ አባል መግቢያ\nስም: ${credentialSlip.fullName}\nባጅ: ${credentialSlip.badgeCode}\nUsername: ${credentialSlip.username}${emailLine}\nPassword: ${credentialSlip.password}`;
    navigator.clipboard?.writeText(text);
    setCopiedSlip(true);
    onNotify('የአባሉ የመግቢያ መረጃ ተቀድቷል!');
  };

  const handleExportCsv = () => {
    exportToCsv(
      `bole-ecms-secretariat-members-${new Date().toISOString().slice(0, 10)}.csv`,
      ['መለያ ባጅ', 'ሙሉ ስም', 'ስማርት ስልክ', 'Username', 'ስልክ', 'ቀጠና', 'ቤተሰብ', 'አድራሻ'],
      filteredMembers.map((m) => [
        m.badgeCode,
        m.fullName,
        m.hasSmartphone === false ? 'የለውም (Offline)' : 'አለው (App)',
        m.username || '-',
        m.phone,
        m.zone || '-',
        m.householdName || '-',
        m.address,
      ])
    );
    onNotify('የአባላት መዝገብ በExcel/CSV ወርዷል!');
  };

  const handleExportWord = () => {
    exportToWord({
      filename: `bole-ecms-secretariat-members-${new Date().toISOString().slice(0, 10)}.doc`,
      title: 'የቤተክርስቲያን አባላት መዝገብ',
      subtitle: 'የጽህፈት ቤት ይፋዊ ሪፖርት',
      headers: ['መለያ ባጅ', 'ሙሉ ስም', 'ስማርት ስልክ', 'ስልክ', 'ቀጠና', 'ቤተሰብ', 'አድራሻ'],
      rows: filteredMembers.map((m) => [
        m.badgeCode,
        m.fullName,
        m.hasSmartphone === false ? 'የለውም' : 'አለው',
        m.phone,
        m.zone || '-',
        m.householdName || '-',
        m.address,
      ]),
      summaryText: `ጠቅላላ አባላት፡ ${filteredMembers.length}`,
      orientation: 'landscape',
    });
    onNotify('የአባላት መዝገብ በWord (.doc) ወርዷል!');
  };

  const getMemberTeamsLabel = (m: Member): string => {
    const joined: string[] = [];
    ALL_DEPT_IDS.forEach((did) => {
      const st = m.deptStatus?.[did];
      const onRoster = (deptRoster[did] || []).some((e) => e.memberId === m.id);
      if (st === 'approved' || onRoster) {
        const dName = departments.find((d) => d.id === did)?.name || did;
        joined.push(dName);
      }
    });
    return joined.join(', ') || '-';
  };

  const buildExportTable = (): { headers: string[]; rows: (string | number)[][] } => {
    const headers: string[] = ['መለያ ባጅ', 'ሙሉ ስም', 'ስማርት ስልክ', 'Username', 'ስልክ', 'ቀጠና', 'ቤተሰብ', 'አድራሻ'];
    if (visibleCols.gender) headers.push('ጾታ');
    if (visibleCols.team) headers.push('የአገልግሎት ቡድን');
    if (visibleCols.email) headers.push('ኢሜይል');
    if (visibleCols.dob) headers.push('የትውልድ ቀን');
    if (visibleCols.country) headers.push('ሀገር');
    if (visibleCols.region) headers.push('ክልል');
    if (visibleCols.city) headers.push('ክፍለ ከተማ');
    if (visibleCols.idType) headers.push('የመታወቂያ አይነት');

    const rows = filteredMembers.map((m) => {
      const prof = extProfilesCache[m.id];
      const row: (string | number)[] = [
        m.badgeCode,
        m.fullName,
        m.hasSmartphone === false ? 'የለውም (Offline)' : 'አለው (App)',
        m.username || '-',
        m.phone,
        m.zone || '-',
        m.householdName || '-',
        m.address,
      ];
      if (visibleCols.gender) row.push(prof?.gender || '-');
      if (visibleCols.team) row.push(getMemberTeamsLabel(m));
      if (visibleCols.email) row.push(prof?.email || '-');
      if (visibleCols.dob) row.push(prof?.birthDate || '-');
      if (visibleCols.country) row.push(prof?.resCountry || '-');
      if (visibleCols.region) row.push(prof?.resRegion || '-');
      if (visibleCols.city) row.push(prof?.resSubCity || '-');
      if (visibleCols.idType) row.push(prof?.idType || '-');
      return row;
    });
    return { headers, rows };
  };

  const handleRunExport = () => {
    const { headers, rows } = buildExportTable();
    const stamp = new Date().toISOString().slice(0, 10);
    const title = memberSubTab === 'former' ? 'የቀድሞ አባላት መዝገብ' : 'የቤተክርስቲያን አባላት መዝገብ';
    if (exportFormat === 'excel') {
      exportToExcel({
        filename: `bole-ecms-members-${stamp}.xls`,
        title,
        subtitle: 'የጽህፈት ቤት ይፋዊ ሪፖርት',
        headers,
        rows,
        summaryText: `ጠቅላላ፡ ${rows.length}`,
      });
      onNotify('የአባላት መዝገብ በExcel (.xls) ወርዷል!');
    } else if (exportFormat === 'pdf') {
      printTableAsPdf({
        filename: `bole-ecms-members-${stamp}.pdf`,
        title,
        subtitle: 'የጽህፈት ቤት ይፋዊ ሪፖርት',
        headers,
        rows,
        summaryText: `ጠቅላላ፡ ${rows.length}`,
        orientation: exportOrientation,
      });
      onNotify('ለPDF ማተሚያ ገጽ ተዘጋጅቷል — "Save as PDF" ይምረጡ።');
    } else if (exportFormat === 'csv') {
      exportToCsv(`bole-ecms-members-${stamp}.csv`, headers, rows);
      onNotify('የአባላት መዝገብ በCSV ወርዷል!');
    } else {
      exportToWord({
        filename: `bole-ecms-members-${stamp}.doc`,
        title,
        subtitle: 'የጽህፈት ቤት ይፋዊ ሪፖርት',
        headers,
        rows,
        summaryText: `ጠቅላላ፡ ${rows.length}`,
        orientation: exportOrientation,
      });
      onNotify('የአባላት መዝገብ በWord (.doc) ወርዷል!');
    }
    setShowExportModal(false);
  };

  const parseCsvLine = (line: string): string[] => {
    const cols: string[] = [];
    let cur = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        if (inQuotes && line[i + 1] === '"') {
          cur += '"';
          i++;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (ch === ',' && !inQuotes) {
        cols.push(cur.trim());
        cur = '';
      } else {
        cur += ch;
      }
    }
    cols.push(cur.trim());
    return cols;
  };

  const handleDownloadSampleCsv = () => {
    exportToCsv(
      'bole-members-sample-template.csv',
      ['FullName', 'Phone', 'Zone', 'Address', 'Household'],
      [
        ['አበበ ከበደ ታደሰ', '0911223344', BOLE_ZONES[0], 'ቦሌ ሚካኤል ወረዳ 03', 'የከበደ ቤተሰብ'],
        ['ሰላማዊት ተስፋዬ', '0922334455', BOLE_ZONES[1] || BOLE_ZONES[0], 'ቦሌ ሩዋንዳ', ''],
      ]
    );
    onNotify('የናሙና CSV ቅጽ ወርዷል!');
  };

  const handleCsvFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = (await file.text()).replace(/^\uFEFF/, '');
      const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
      if (lines.length < 2) {
        onNotify('ፋይሉ ከርዕስ መስመር በተጨማሪ ቢያንስ 1 አባል መያዝ አለበት።', true);
        return;
      }
      const parsed: Array<{ fullName: string; phone: string; zone: string; address: string; householdName: string }> = [];
      for (let i = 1; i < lines.length && parsed.length < 100; i++) {
        const cols = parseCsvLine(lines[i]);
        const rowName = (cols[0] || '').trim();
        const rowPhone = (cols[1] || '').trim();
        if (!rowName || !rowPhone) continue;
        parsed.push({
          fullName: rowName.slice(0, VALIDATION_LIMITS.fullNameMax),
          phone: rowPhone.slice(0, VALIDATION_LIMITS.phoneMax),
          zone: (cols[2] || BOLE_ZONES[0]).trim().slice(0, VALIDATION_LIMITS.zoneMax) || BOLE_ZONES[0],
          address: (cols[3] || 'ቦሌ አጥቢያ').trim().slice(0, VALIDATION_LIMITS.addressMax) || 'ቦሌ አጥቢያ',
          householdName: (cols[4] || '').trim().slice(0, VALIDATION_LIMITS.householdMax),
        });
      }
      if (parsed.length === 0) {
        onNotify('ትክክለኛ የስም እና የስልክ መረጃ አልተገኘም።', true);
        return;
      }
      setImportRows(parsed);
    } catch {
      onNotify('CSV ፋይሉን ማንበብ አልተቻለም።', true);
    }
  };

  const handleBulkImportCsv = async () => {
    if (importRows.length === 0 || importingCsv) return;
    setImportingCsv(true);
    let okCount = 0;
    let failCount = 0;
    try {
      for (const row of importRows) {
        const slip = await onRegisterOfficeMember({
          fullName: row.fullName,
          phone: row.phone,
          zone: row.zone,
          address: row.address,
          householdName: row.householdName,
          hasSmartphone: false,
          baptized: false,
          spiritualStage: 'አዲስ አማኝ',
          deptId: '',
        });
        if (slip) okCount++;
        else failCount++;
      }
      if (okCount > 0) {
        onNotify(`${okCount} አባላት በተሳካ ሁኔታ ተመዝግበዋል${failCount > 0 ? ` (${failCount} አልተሳኩም)` : ''}።`);
      } else {
        onNotify('አባላቱን በጅምላ ማስገባት አልተቻለም።', true);
      }
      if (okCount > 0) {
        setImportRows([]);
        setShowImportModal(false);
      }
    } finally {
      setImportingCsv(false);
    }
  };

  const parseAppProfileJson = (jsonStr?: string): Partial<MemberExtendedProfile> | null => {
    if (!jsonStr) return null;
    try {
      const parsed = JSON.parse(jsonStr);
      return parsed && typeof parsed === 'object' ? (parsed as Partial<MemberExtendedProfile>) : null;
    } catch {
      return null;
    }
  };

  const certMeta = CERTIFICATE_META[certType];

  return (
    <div className="space-y-6">
      {members.length === 0 && onSeedStarterData && (
        <div className="rounded-3xl border border-[#7ee8d0]/30 bg-white/10 p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-xs">
          <div className="space-y-1">
            <p className="text-sm font-bold text-white flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#8ef0d6] shrink-0" />
              የአባላት እና የንብረት መዝገብ ባዶ ነው
            </p>
            <p className="text-xs text-white/72 leading-relaxed">
              በአንድ ጠቅታ የቦሌ አጥቢያ ናሙና አባላትን (bole.member)፣ ቀጠናዎችን እና ንብረቶችን ወደ ሲስተሙ ያስገቡ።
            </p>
          </div>
          <button
            type="button"
            disabled={seedingStarter}
            onClick={handleSeedClick}
            className="min-h-[44px] px-4 py-2.5 rounded-xl spatial-mint-btn disabled:opacity-60 text-xs font-semibold inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 shadow-xs"
          >
            <Sparkles className="w-4 h-4" />
            {seedingStarter ? 'መረጃ በመጫን ላይ...' : 'ጅማሬ ናሙና መረጃ አስገባ'}
          </button>
        </div>
      )}

      {/* ARCHITECTURAL SECRETARIAT KPI STRIP */}
      <div className="glass-panel rounded-3xl overflow-hidden grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-white/12">
        <div className="glass-hero-banner text-white p-5 sm:p-6">
          <div className="flex items-center justify-between text-xs text-[#8ef0d6] mb-2">
            <span>ጠቅላላ አባላት</span>
            <Users className="w-4 h-4 text-[#e3fbb0]" />
          </div>
          <p className="text-3xl font-bold tracking-tight tabular-nums">
            <AnimatedCounter value={stats.total} duration={1000} />
          </p>
          <p className="text-xs text-white/80 mt-1.5">በጽህፈት ቤት የተመዘገቡ</p>
        </div>

        <div className="p-5 sm:p-6">
          <div className="flex items-center justify-between text-xs text-white/62 mb-2">
            <span>ስማርት ስልክ ያላቸው</span>
            <Smartphone className="w-4 h-4 text-[#8ef0d6]" />
          </div>
          <p className="text-3xl font-bold text-[#8ef0d6] tracking-tight tabular-nums">
            <AnimatedCounter value={stats.smartphone} duration={950} />
          </p>
          <p className="text-xs text-white/62 mt-1.5">
            በሞባይል አፕ መለያ የሚጠቀሙ
          </p>
        </div>

        <div className="p-5 sm:p-6">
          <div className="flex items-center justify-between text-xs text-white/62 mb-2">
            <span>ስማርት ስልክ የሌላቸው</span>
            <PhoneOff className="w-4 h-4 text-brand-rose" />
          </div>
          <p className="text-3xl font-bold text-brand-rose tracking-tight tabular-nums">
            <AnimatedCounter value={stats.offline} duration={900} />
          </p>
          <p className="text-xs text-white/62 mt-1.5">
            በስልክ እና በቀጠና የሚከታተሉ
          </p>
        </div>

        <div className="p-5 sm:p-6">
          <div className="flex items-center justify-between text-xs text-white/62 mb-2">
            <span>ቤተሰቦች እና ንብረቶች</span>
            <Home className="w-4 h-4 text-emerald-600" />
          </div>
          <p className="text-3xl font-bold text-[#8ef0d6] tracking-tight tabular-nums">
            <AnimatedCounter value={stats.households} duration={850} />
          </p>
          <p className="text-xs text-white/62 mt-1.5">
            ቤተሰቦች · {assets.length} የቤተክርስቲያን ንብረቶች
          </p>
        </div>
      </div>

      {/* CLEAN SECRETARIAT SWITCHER WITH NUMERIC BADGE */}
      <div className="flex items-center gap-1 p-1 rounded-[24px] bg-white/[0.08] border border-white/12 w-full sm:w-fit overflow-x-auto no-scrollbar">
        {(
          [
            ['registry', 'አባላት እና ማመልከቻዎች', pendingApplications.length],
            ['messaging', 'መልዕክት (Messaging)', 0],
            ['requests', 'የስም እና ፓስወርድ ጥያቄዎች', totalPendingRequests],
            ['assets', `የቤተክርስቲያን ንብረት (${assets.length})`, 0],
            ['certificates', 'የምስክር ወረቀቶች እና ደብዳቤዎች', 0],
          ] as const
        ).map(([id, label, badgeCount]) => (
          <button
            key={id}
            type="button"
            onClick={() => setDeskTab(id)}
            className={`min-h-[42px] px-4 py-2 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 cursor-pointer ${
              deskTab === id
                ? 'bg-white text-[#0c2b27] shadow-sm'
                : 'text-white/72 hover:text-white'
            }`}
          >
            {id === 'messaging' && <MessageSquare className="w-3.5 h-3.5" />}
            <span>{label}</span>
            {badgeCount > 0 && (
              <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-rose-500 text-white text-[10px] font-bold font-mono-num inline-flex items-center justify-center">
                {badgeCount > 99 ? '99+' : badgeCount}
              </span>
            )}
          </button>
        ))}
      </div>

      {/* TAB 1: MEMBER REGISTRATION (SMARTPHONE vs NON-SMARTPHONE) + ZONES + DIRECTORY */}
      {deskTab === 'registry' && (
        <div className="space-y-6">
          {/* Batch 2 Top Members Hub Action Bar */}
          <div className="glass-panel rounded-2xl p-3.5 flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setShowAppOptions(true)}
                className="min-h-[40px] px-4 py-2 rounded-xl spatial-mint-btn text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <FileText className="w-4 h-4" />
                የማመልከቻ ቅጽ
              </button>
              <button
                type="button"
                onClick={() => {
                  setImportRows([]);
                  setShowImportModal(true);
                }}
                className="min-h-[40px] px-3.5 py-2 rounded-xl border border-white/20 hover:bg-white/10 text-xs font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5 text-[#8ef0d6]" />
                የአባላትን መረጃ በጅምላ አስገባ
              </button>
              <button
                type="button"
                onClick={() => setShowExportModal(true)}
                className="min-h-[40px] px-3.5 py-2 rounded-xl border border-white/20 hover:bg-white/10 text-xs font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 text-[#8ef0d6]" />
                የአባላትን መረጃ አስወጣ
              </button>
            </div>
            <button
              type="button"
              onClick={() => setDeskTab('messaging')}
              className="min-h-[40px] px-3.5 py-2 rounded-xl bg-sky-500/18 hover:bg-sky-500/28 border border-sky-300/35 text-sky-100 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <MessageSquare className="w-3.5 h-3.5" />
              ለአባላት / ቡድኖች / አጋሮች መልዕክት ላክ
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Registration Form (5 cols) */}
            <section className="lg:col-span-5 glass-panel rounded-3xl p-6 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h2 className="text-base font-bold text-white flex items-center gap-2">
                    <UserPlus className="w-4 h-4 text-[#8ef0d6]" />
                    አዲስ አባል ምዝገባ (ጽህፈት ቤት)
                  </h2>
                  <p className="text-xs text-white/62 mt-1">
                    ስማርት ስልክ ያላቸውን በUsername/Password፣ የሌላቸውን ደግሞ ለቀጠና እና የእረኝነት ክትትል ይመዝግቡ።
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowExtendedCreate(true)}
                  className="min-h-[36px] px-3 py-1.5 rounded-xl bg-[#3cc4b4]/18 hover:bg-[#3cc4b4]/28 border border-[#7ee8d0]/45 text-[#8ef0d6] text-[11px] font-bold inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
                >
                  <FileText className="w-3.5 h-3.5" />
                  ሙሉ 5-ደረጃ ቅጽ
                </button>
              </div>

              <form onSubmit={handleSubmit} className="space-y-3.5">
                {/* Smartphone vs Non-Smartphone Category Switch */}
                <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-white/[0.09]">
                  <button
                    type="button"
                    onClick={() => setHasSmartphone(true)}
                    className={`py-2 px-2.5 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-all ${
                      hasSmartphone
                        ? 'glass-panel text-[#8ef0d6] shadow-sm'
                        : 'text-white/68'
                    }`}
                  >
                    <Smartphone className="w-3.5 h-3.5" />
                    ስማርት ስልክ ያለው
                  </button>
                  <button
                    type="button"
                    onClick={() => setHasSmartphone(false)}
                    className={`py-2 px-2.5 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-all ${
                      !hasSmartphone
                        ? 'glass-panel text-[#D14B72] shadow-sm'
                        : 'text-white/68'
                    }`}
                  >
                    <PhoneOff className="w-3.5 h-3.5" />
                    ስማርት ስልክ የሌለው
                  </button>
                </div>

                {/* Member Photo Upload (Compressed Square Avatar for Badge & Directory) */}
                <div className="p-3 rounded-2xl bg-white/[0.07] border border-white/14 flex items-center gap-3.5">
                  <div className="w-16 h-16 rounded-2xl bg-white/12 border border-white/20 overflow-hidden flex items-center justify-center shrink-0">
                    {photoUrl ? (
                      <img
                        src={photoUrl}
                        alt="የአባሉ ፎቶ ቅድመ-ዕይታ"
                        className="w-full h-full object-cover object-top"
                      />
                    ) : (
                      <Camera className="w-6 h-6 text-[#8ef0d6]/80" />
                    )}
                  </div>
                  <div className="flex-1 min-w-0 space-y-1.5">
                    <p className="text-xs font-semibold text-white">
                      የአባሉ ፎቶ (ለባጅ እና መዝገብ · አማራጭ)
                    </p>
                    <div className="flex flex-wrap items-center gap-2">
                      <label className="min-h-[36px] px-3 py-1.5 rounded-xl spatial-mint-btn text-[11px] font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap">
                        <Upload className="w-3.5 h-3.5" />
                        {processingPhoto ? 'በማዘጋጀት ላይ...' : photoUrl ? 'ፎቶ ቀይር' : 'ፎቶ ምረጥ / አንሳ'}
                        <input
                          type="file"
                          accept="image/*"
                          disabled={processingPhoto}
                          onChange={handlePhotoFileChange}
                          className="sr-only"
                        />
                      </label>
                      {photoUrl && (
                        <button
                          type="button"
                          onClick={() => setPhotoUrl('')}
                          className="min-h-[36px] px-2.5 py-1.5 rounded-xl border border-rose-300/35 bg-rose-500/15 text-rose-200 text-[11px] font-semibold inline-flex items-center gap-1"
                        >
                          <X className="w-3.5 h-3.5" />
                          አስወግድ
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="ሙሉ ስም *"
                  className="w-full px-3.5 py-2.5 rounded-xl ecms-input text-base sm:text-xs"
                />

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <input
                    type="tel"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="ስልክ ቁጥር (09...) *"
                    className="px-3.5 py-2.5 rounded-xl ecms-input text-base sm:text-xs font-mono-num"
                  />
                  <FamilyLinkInput
                    value={householdName}
                    onChange={setHouseholdName}
                    members={activeRegistryMembers}
                    placeholder="ቤተሰብ ሊንክ (ስም/ቤተሰብ ይጻፉ)"
                    inputClassName="w-full px-3.5 py-2.5 rounded-xl ecms-input text-base sm:text-xs"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <select
                    value={zone}
                    onChange={(e) => setZone(e.target.value)}
                    className="px-3 py-2.5 rounded-xl ecms-input text-base sm:text-xs"
                  >
                    {BOLE_ZONES.map((z) => (
                      <option key={z} value={z}>
                        {z}
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    required
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    placeholder="ዝርዝር ሰፈር / የቤት ቁጥር *"
                    className="px-3.5 py-2.5 rounded-xl ecms-input text-base sm:text-xs"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <select
                    value={spiritualStage}
                    onChange={(e) => setSpiritualStage(e.target.value as SpiritualStage)}
                    className="px-3 py-2.5 rounded-xl ecms-input text-base sm:text-xs"
                  >
                    {SPIRITUAL_STAGES.map((st) => (
                      <option key={st} value={st}>
                        ደረጃ፡ {st}
                      </option>
                    ))}
                  </select>

                  <label className="min-h-[42px] px-3 py-2 rounded-xl ecms-input flex items-center gap-2 text-xs font-semibold cursor-pointer">
                    <input
                      type="checkbox"
                      checked={baptized}
                      onChange={(e) => setBaptized(e.target.checked)}
                      className="w-4 h-4 rounded text-[#8ef0d6]"
                    />
                    <span>በውኃ ተጠምቀዋል (Baptized)</span>
                  </label>
                </div>

                <select
                  value={deptId}
                  onChange={(e) => setDeptId(e.target.value as DeptId | '')}
                  className="w-full px-3 py-2.5 rounded-xl ecms-input text-base sm:text-xs"
                >
                  <option value="">መነሻ ህብረት / ትምህርት (አማራጭ)</option>
                  {departments.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                    </option>
                  ))}
                </select>

                {/* Credentials Box ONLY when Smartphone Holder */}
                {hasSmartphone ? (
                  <div className="p-3.5 rounded-xl bg-white/[0.07] border border-white/14 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-[#8ef0d6] inline-flex items-center gap-1.5">
                        <KeyRound className="w-3.5 h-3.5" />
                        የሞባይል መግቢያ (Username &amp; Password)
                      </span>
                      <button
                        type="button"
                        onClick={handleAutoFillCredentials}
                        className="text-xs font-semibold text-brand-rose hover:underline inline-flex items-center gap-1"
                      >
                        <RefreshCw className="w-3 h-3" />
                        በራስ-ሰር ፍጠር
                      </button>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <input
                        type="text"
                        value={username}
                        onChange={(e) => setUsername(e.target.value)}
                        placeholder="Username (ባዶ ከሆነ በራስ-ሰር ይፈጠራል)"
                        className="px-3 py-2 rounded-lg ecms-input text-base sm:text-xs font-mono-num"
                      />
                      <input
                        type="text"
                        required
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Password"
                        className="px-3 py-2 rounded-lg ecms-input text-base sm:text-xs font-mono-num"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[11px] font-semibold text-white/75 flex items-center gap-1">
                        <Mail className="w-3 h-3 text-[#8ef0d6]" />
                        <span>እውነተኛ ኢሜይል (አማራጭ — ፓስወርድ በራስ ሪሴት እንዲያደርጉ)</span>
                      </label>
                      <input
                        type="email"
                        value={realEmail}
                        onChange={(e) => setRealEmail(e.target.value)}
                        placeholder="name@gmail.com (ባዶ ከሆነ በUsername ብቻ ይገባሉ)"
                        className="w-full px-3 py-2 rounded-lg ecms-input text-base sm:text-xs font-mono-num"
                      />
                    </div>
                  </div>
                ) : (
                  <div className="p-3 rounded-xl bg-rose-500/16 border border-[#fda4cf]/30 text-xs text-[#fda4cf] leading-relaxed">
                    ስማርት ስልክ የሌላቸው አባላት የመግቢያ Password አያስፈልጋቸውም፤ በቀጠና እና በቤተሰብ ተሳስረው ለስልክ እና ለእረኝነት ጉብኝት ይመዘገባሉ። ወደፊት ስማርት ስልክ ሲያገኙ መለያ መስጠት ይቻላል።
                  </div>
                )}

                {(localError || registrationError) && (
                  <div
                    role="alert"
                    className="p-3 rounded-xl bg-rose-500/20 border border-rose-300/45 text-xs text-rose-100 leading-relaxed flex items-start justify-between gap-2"
                  >
                    <span className="break-words min-w-0">{localError || registrationError}</span>
                    <button
                      type="button"
                      onClick={() => {
                        setLocalError(null);
                        onClearRegistrationError?.();
                      }}
                      className="p-0.5 text-rose-200 hover:text-white shrink-0"
                      aria-label="መልዕክቱን ዝጋ"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={submitting || processingPhoto}
                  className="w-full min-h-[44px] py-2.5 rounded-xl spatial-mint-btn disabled:opacity-60 text-xs font-semibold transition-colors"
                >
                  {submitting
                    ? 'በመመዝገብ ላይ...'
                    : processingPhoto
                    ? 'ፎቶ በማዘጋጀት ላይ...'
                    : hasSmartphone
                    ? 'አባሉን መዝግብ እና መግቢያ ስጥ'
                    : 'አባሉን ለቀጠና ክትትል መዝግብ'}
                </button>
              </form>
            </section>

            {/* Zone & Smartphone Comparison Chart + Directory (7 cols) */}
            <div className="lg:col-span-7 space-y-6">
              <section className="glass-panel rounded-[24px] p-5">
                <h3 className="text-sm font-bold text-white mb-1">
                  የቀጠና እና የስማርት ስልክ ንጽጽር (Zones Breakdown)
                </h3>
                <p className="text-xs text-white/62 mb-3">
                  በእያንዳንዱ ቀጠና ያሉ ስማርት ስልክ ያላቸው እና የሌላቸው አባላት ብዛት
                </p>
                <div className="h-44 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={zoneChartData} margin={{ top: 6, right: 8, left: -18, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" opacity={0.45} />
                      <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                      <Tooltip />
                      <Bar dataKey="ስማርት" fill="#1B6CA8" radius={[5, 5, 0, 0]} />
                      <Bar dataKey="ስልክ_የሌለው" fill="#D14B72" radius={[5, 5, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </section>

              {/* Member Growth Status Chart (Batch 2) */}
              <section className="glass-panel rounded-[24px] p-5">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                  <div>
                    <h3 className="text-sm font-bold text-white">
                      የአባላት እድገት ሁኔታ (Member Growth Status)
                    </h3>
                    <p className="text-xs text-white/62">ባለፉት 6 ወራት የተጨመሩ እና የለቀቁ አባላት</p>
                  </div>
                  <div className="flex items-center gap-2 text-[11px] font-bold">
                    <span className="px-2.5 py-1 rounded-lg bg-[#3cc4b4]/20 border border-[#7ee8d0]/35 text-[#8ef0d6]">
                      የተጨመሩ: {activeRegistryMembers.filter((m) => m.active !== false).length}
                    </span>
                    <span className="px-2.5 py-1 rounded-lg bg-rose-500/20 border border-rose-300/35 text-rose-200">
                      የለቀቁ: {activeRegistryMembers.filter((m) => m.active === false).length}
                    </span>
                  </div>
                </div>
                <div className="h-44 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={growthChartData} margin={{ top: 6, right: 12, left: -18, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" opacity={0.25} />
                      <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#cbd5e1' }} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#cbd5e1' }} />
                      <Tooltip />
                      <Legend wrapperStyle={{ fontSize: 11 }} />
                      <Line type="monotone" dataKey="የተጨመሩ" stroke="#3cc4b4" strokeWidth={2.5} dot={{ r: 3 }} />
                      <Line type="monotone" dataKey="የለቀቁ" stroke="#f472b6" strokeWidth={2} dot={{ r: 3 }} />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </section>

              <section className="glass-panel rounded-[24px] overflow-hidden">
                {/* Batch 2 5 Sub-Tabs */}
                <div className="p-2.5 bg-[#0f766e]/25 border-b border-white/12 flex items-center gap-1 overflow-x-auto no-scrollbar">
                  {(
                    [
                      ['applications', `የማመልከቻ ጥያቄ (${pendingApplications.length})`],
                      ['active', `አባላት (${activeRegistryMembers.filter((m) => m.active !== false).length})`],
                      ['former', `የቀድሞ አባላት (${formerMembers.length})`],
                      ['children', `ልጆች (${derivedChildren.length})`],
                      ['partners', `አጋሮች (${derivedPartners.length})`],
                    ] as const
                  ).map(([id, lbl]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => {
                        setMemberSubTab(id);
                        if ((id === 'children' || id === 'partners') && !extCacheLoaded) {
                          void loadAllExtendedProfilesOnDemand();
                        }
                      }}
                      className={`px-3 py-2 rounded-lg text-[11px] font-bold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                        memberSubTab === id
                          ? 'bg-white text-[#0c2b27] shadow-sm'
                          : 'text-white/80 hover:bg-white/10'
                      }`}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>

                {(memberSubTab === 'active' || memberSubTab === 'former') && (
                <div className="p-4 border-b border-white/12 flex flex-wrap items-center justify-between gap-2.5">
                  <div className="relative flex-1 min-w-[180px]">
                    <Search className="w-3.5 h-3.5 text-white/55 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder="በስም፣ ስልክ፣ ቤተሰብ ወይም ባጅ ፈልግ..."
                      className="w-full pl-8 pr-3 py-2 rounded-lg ecms-input text-base sm:text-xs"
                    />
                  </div>

                  <select
                    value={zoneFilter}
                    onChange={(e) => setZoneFilter(e.target.value)}
                    className="px-2.5 py-2 rounded-lg ecms-input text-base sm:text-xs"
                  >
                    <option value="all">ሁሉም ቀጠናዎች</option>
                    {BOLE_ZONES.map((z) => (
                      <option key={z} value={z}>
                        {z.split('—')[0].trim()}
                      </option>
                    ))}
                  </select>

                  <div className="flex items-center gap-1 p-1 rounded-lg bg-white/[0.09]">
                    {(
                      [
                        ['all', 'ሁሉም'],
                        ['smartphone', 'ስማርት'],
                        ['offline', 'Offline'],
                      ] as const
                    ).map(([k, lbl]) => (
                      <button
                        key={k}
                        type="button"
                        onClick={() => setPhoneFilter(k)}
                        className={`px-2 py-1 rounded text-[11px] font-semibold cursor-pointer ${
                          phoneFilter === k
                            ? 'bg-white text-[#0c2b27] shadow-sm'
                            : 'text-white/62'
                        }`}
                      >
                        {lbl}
                      </button>
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={() => setShowColumnsMenu((v) => !v)}
                    className="px-2.5 py-1.5 rounded-lg border border-white/20 hover:bg-white/10 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Columns className="w-3.5 h-3.5 text-[#8ef0d6]" />
                    ዕይታ
                  </button>

                  <button
                    type="button"
                    onClick={handleExportCsv}
                    className="px-2.5 py-1.5 rounded-lg border border-white/20 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    CSV
                  </button>
                  <button
                    type="button"
                    onClick={handleExportWord}
                    className="px-2.5 py-1.5 rounded-lg bg-[#3cc4b4]/20 hover:bg-[#3cc4b4]/30 border border-[#7ee8d0]/40 text-[#e3fbb0] text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <FileText className="w-3.5 h-3.5" />
                    Word
                  </button>
                </div>
                )}

                {/* Column Visibility Picker */}
                {(memberSubTab === 'active' || memberSubTab === 'former') && showColumnsMenu && (
                  <div className="px-4 py-3 bg-white/[0.04] border-b border-white/12 flex flex-wrap items-center gap-3 text-[11px]">
                    <span className="font-bold text-[#8ef0d6]">የሚታዩ ዓምዶች፡</span>
                    {(
                      [
                        ['gender', 'ጾታ'],
                        ['team', 'ህብረት'],
                        ['email', 'ኢሜይል'],
                        ['dob', 'የትውልድ ቀን'],
                        ['country', 'ሀገር'],
                        ['region', 'ክልል'],
                        ['city', 'ከተማ'],
                        ['idType', 'መታወቂያ አይነት'],
                      ] as const
                    ).map(([k, lbl]) => (
                      <label key={k} className="inline-flex items-center gap-1.5 cursor-pointer text-white/85">
                        <input
                          type="checkbox"
                          checked={visibleCols[k]}
                          onChange={(e) => {
                            const checked = e.target.checked;
                            setVisibleCols((prev) => ({ ...prev, [k]: checked }));
                            if (checked && k !== 'team' && !extCacheLoaded) {
                              void loadAllExtendedProfilesOnDemand();
                            }
                          }}
                        />
                        {lbl}
                      </label>
                    ))}
                    <button
                      type="button"
                      onClick={() =>
                        setVisibleCols({
                          gender: false,
                          team: false,
                          email: false,
                          dob: false,
                          country: false,
                          region: false,
                          city: false,
                          idType: false,
                        })
                      }
                      className="text-rose-200 hover:underline ml-auto cursor-pointer"
                    >
                      ዳግም አስጀምር
                    </button>
                  </div>
                )}

                {/* PENDING APPLICATIONS SUB-TAB */}
                {memberSubTab === 'applications' && (
                  <div className="divide-y divide-white/10 max-h-[420px] overflow-y-auto">
                    {memberApplications.length === 0 ? (
                      <div className="py-10 px-4 text-center space-y-2">
                        <p className="text-xs text-white/65">ገና የገባ የኦንላይን ማመልከቻ የለም።</p>
                        <button
                          type="button"
                          onClick={() => setShowShareLinkModal(true)}
                          className="px-3.5 py-2 rounded-xl bg-[#3cc4b4]/20 border border-[#7ee8d0]/40 text-[#8ef0d6] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <Link2 className="w-3.5 h-3.5" />
                          የቅጽ አገናኝ ፍጠር / አጋራ
                        </button>
                      </div>
                    ) : (
                      memberApplications.map((app) => (
                        <div key={app.id} className="p-4 flex flex-wrap items-center justify-between gap-3 hover:bg-white/[0.04]">
                          <div className="space-y-0.5 min-w-0">
                            <div className="flex flex-wrap items-center gap-2 text-xs">
                              <span className="font-bold text-white">{app.fullName}</span>
                              {app.gender && <span className="text-white/60">{app.gender}</span>}
                              <span
                                className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${
                                  app.status === 'approved'
                                    ? 'bg-emerald-500/20 text-[#8ef0d6]'
                                    : app.status === 'rejected'
                                    ? 'bg-rose-500/20 text-rose-200'
                                    : 'bg-amber-500/20 text-[#fde68a]'
                                }`}
                              >
                                {app.status === 'approved'
                                  ? 'ጸድቋል'
                                  : app.status === 'rejected'
                                  ? 'ውድቅ'
                                  : 'pending'}
                              </span>
                            </div>
                            <p className="text-[11px] text-white/65 font-mono-num">
                              {app.phone} {app.email ? `· ${app.email}` : ''} · {formatTimestamp(app.createdAt)}
                            </p>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => setViewAppTarget(app)}
                              className="p-2 rounded-lg border border-white/20 hover:bg-white/10 text-[#8ef0d6] cursor-pointer"
                              title="ዝርዝር እይ"
                            >
                              <Eye className="w-3.5 h-3.5" />
                            </button>
                            {app.status === 'pending' && (
                              <button
                                type="button"
                                onClick={() => setApprovingApp(app)}
                                className="px-3 py-1.5 rounded-lg spatial-mint-btn text-[11px] font-bold cursor-pointer"
                              >
                                አጽድቅ እና መዝግብ
                              </button>
                            )}
                            {app.status === 'pending' && onDecideApplication && (
                              <button
                                type="button"
                                onClick={() => onDecideApplication(app, 'rejected')}
                                className="px-2.5 py-1.5 rounded-lg bg-rose-500/20 border border-rose-300/30 text-rose-200 text-[11px] font-semibold cursor-pointer"
                              >
                                ውድቅ
                              </button>
                            )}
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                )}

                {/* CHILDREN SUB-TAB */}
                {memberSubTab === 'children' && (
                  <div className="max-h-[420px] overflow-y-auto">
                    {loadingExtProfiles ? (
                      <p className="py-10 text-center text-xs text-white/65">የልጆች መረጃ ከ5-ደረጃ ቅጾች በመጫን ላይ...</p>
                    ) : derivedChildren.length === 0 ? (
                      <div className="py-10 px-4 text-center space-y-2">
                        <p className="text-xs text-white/65">በ5-ደረጃው ቅጽ የተመዘገቡ ልጆች እዚህ በራስ-ሰር ይታያሉ።</p>
                        <button
                          type="button"
                          onClick={() => void loadAllExtendedProfilesOnDemand()}
                          className="px-3 py-1.5 rounded-lg border border-white/20 text-xs text-[#8ef0d6] cursor-pointer"
                        >
                          መረጃ አድስ
                        </button>
                      </div>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs border-collapse">
                          <thead>
                            <tr className="bg-white/[0.04] border-b border-white/12 text-white/65">
                              <th className="py-2.5 px-3">የልጅ ስም</th>
                              <th className="py-2.5 px-3">ጾታ</th>
                              <th className="py-2.5 px-3">የትውልድ ቀን</th>
                              <th className="py-2.5 px-3">ወላጅ / ስልክ</th>
                              <th className="py-2.5 px-3">ማስታወሻ</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-white/10">
                            {derivedChildren.map((c) => (
                              <tr key={c.key} className="hover:bg-white/[0.04]">
                                <td className="py-2.5 px-3 font-bold text-white">{c.fullName}</td>
                                <td className="py-2.5 px-3 text-white/80">{c.gender}</td>
                                <td className="py-2.5 px-3 font-mono-num text-white/75">{c.birthDate}</td>
                                <td className="py-2.5 px-3 text-white/80">
                                  {c.parentName} <span className="font-mono-num text-white/55">({c.parentPhone})</span>
                                </td>
                                <td className="py-2.5 px-3 text-white/65">{c.note}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                )}

                {/* PARTNERS / SPOUSES SUB-TAB */}
                {memberSubTab === 'partners' && (
                  <div className="max-h-[420px] overflow-y-auto">
                    {loadingExtProfiles ? (
                      <p className="py-10 text-center text-xs text-white/65">የአጋሮች መረጃ ከ5-ደረጃ ቅጾች በመጫን ላይ...</p>
                    ) : derivedPartners.length === 0 ? (
                      <div className="py-10 px-4 text-center space-y-2">
                        <p className="text-xs text-white/65">በ5-ደረጃው ቅጽ (ደረጃ 3) የተመዘገቡ የትዳር አጋሮች እዚህ በራስ-ሰር ይታያሉ።</p>
                        <button
                          type="button"
                          onClick={() => void loadAllExtendedProfilesOnDemand()}
                          className="px-3 py-1.5 rounded-lg border border-white/20 text-xs text-[#8ef0d6] cursor-pointer"
                        >
                          መረጃ አድስ
                        </button>
                      </div>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs border-collapse">
                          <thead>
                            <tr className="bg-white/[0.04] border-b border-white/12 text-white/65">
                              <th className="py-2.5 px-3">የአጋር ስም</th>
                              <th className="py-2.5 px-3">ስልክ</th>
                              <th className="py-2.5 px-3">የተያያዘ አባል</th>
                              <th className="py-2.5 px-3 text-right">እርምጃ</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-white/10">
                            {derivedPartners.map((p) => (
                              <tr key={p.key} className="hover:bg-white/[0.04]">
                                <td className="py-2.5 px-3 font-bold text-white">{p.name}</td>
                                <td className="py-2.5 px-3 font-mono-num text-white/80">{p.phone || '-'}</td>
                                <td className="py-2.5 px-3 text-white/80">{p.memberName}</td>
                                <td className="py-2.5 px-3 text-right">
                                  <button
                                    type="button"
                                    onClick={() => setDeskTab('messaging')}
                                    className="px-2.5 py-1 rounded-lg bg-sky-500/20 border border-sky-300/30 text-sky-100 text-[10.5px] font-semibold cursor-pointer"
                                  >
                                    መልዕክት ላክ
                                  </button>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                )}

                {(memberSubTab === 'active' || memberSubTab === 'former') && hasAnyExtColEnabled && (
                  <div className="px-4 py-2 bg-white/[0.03] border-b border-white/10 flex flex-wrap gap-3 text-[10.5px] text-[#8ef0d6]">
                    {loadingExtProfiles ? 'ተጨማሪ ዓምዶች በመጫን ላይ...' : 'የተመረጡ ተጨማሪ መረጃዎች በእያንዳንዱ አባል ስር ይታያሉ።'}
                  </div>
                )}

                {(memberSubTab === 'active' || memberSubTab === 'former') && (
                <div className="divide-y divide-white/12 max-h-[420px] overflow-y-auto">
                  {filteredMembers.length === 0 ? (
                    <p className="py-10 text-center text-xs text-white/62">
                      በዚህ ማጣሪያ የተገኘ አባል የለም።
                    </p>
                  ) : (
                    filteredMembers.map((m) => (
                      <div
                        key={m.id}
                        className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-white/[0.07]"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-10 h-10 rounded-xl bg-white/12 border border-white/15 overflow-hidden flex items-center justify-center shrink-0">
                            {m.photoUrl ? (
                              <img
                                src={m.photoUrl}
                                alt={m.fullName}
                                className="w-full h-full object-cover object-top"
                              />
                            ) : (
                              <User className="w-4 h-4 text-[#8ef0d6]/80" />
                            )}
                          </div>
                          <div className="min-w-0 space-y-0.5">
                            {m.householdName && (
                              <div className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#3cc4b4]/15 border border-[#7ee8d0]/30 text-[10px] font-semibold text-[#8ef0d6] mb-0.5">
                                <Home className="w-3 h-3 shrink-0" />
                                <span className="truncate">ቤተሰብ፡ {m.householdName}</span>
                              </div>
                            )}
                            <div className="flex flex-wrap items-center gap-2">
                              <button
                                type="button"
                                onClick={() => setInfoTarget(m)}
                                className="text-xs font-bold text-white hover:text-[#8ef0d6] transition-colors cursor-pointer text-left"
                              >
                                {m.fullName}
                              </button>
                              <span className="text-[11px] font-mono-num text-white/62">
                                {m.badgeCode}
                              </span>
                              <span className="text-white/75">·</span>
                              <span
                                className={`text-[11px] font-semibold ${
                                  m.hasSmartphone === false ? 'text-[#D14B72]' : 'text-[#8ef0d6]'
                                }`}
                              >
                                {m.hasSmartphone === false
                                  ? 'ስማርት ስልክ የለውም'
                                  : m.username
                                  ? `@${m.username}`
                                  : 'ስማርት ስልክ'}
                              </span>
                              {(() => {
                                const isLegacy = m.id.startsWith('m_');
                                const migratedTo = isLegacy
                                  ? members.find((x) => x.migratedFromId === m.id && !x.id.startsWith('m_'))
                                  : undefined;
                                if (migratedTo) {
                                  return (
                                    <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-md border border-sky-400/40 bg-sky-500/15 text-sky-200">
                                      ወደ ስማርት ስልክ ተዛውሯል (@{migratedTo.username || 'Auth'}) ✓
                                    </span>
                                  );
                                }
                                if (m.hasSmartphone === false) return null;
                                return (
                                  <span
                                    className={`text-[10px] font-semibold px-1.5 py-0.5 rounded-md border ${
                                      isLegacy
                                        ? 'border-amber-400/45 bg-amber-500/15 text-amber-200'
                                        : 'border-[#7ee8d0]/35 bg-[#7ee8d0]/12 text-[#8ef0d6]'
                                    }`}
                                  >
                                    {isLegacy ? 'የድሮ መለያ (Auth የለውም)' : 'Firebase Auth'}
                                  </span>
                                );
                              })()}
                            </div>
                            <p className="text-[11px] text-white/62">
                              {m.phone} · {m.zone || m.address}
                              {(() => {
                                let presentSum = 0;
                                let absentSum = 0;
                                ALL_DEPT_IDS.forEach((did) => {
                                  const r = (deptRoster[did] || []).find((e) => e.memberId === m.id);
                                  presentSum += Number(r?.presentCount ?? 0);
                                  absentSum += Number(r?.absences ?? m.absences?.[did] ?? 0);
                                });
                                if (presentSum === 0 && absentSum === 0) return null;
                                return (
                                  <span className="ml-1.5 font-mono-num">
                                    · <span className="text-emerald-300">✓ {presentSum}</span>{' '}
                                    <span className="text-rose-300">✗ {absentSum}</span>
                                  </span>
                                );
                              })()}
                            </p>
                            {Object.values(visibleCols).some(Boolean) && (() => {
                              const prof = extProfilesCache[m.id];
                              const chips: string[] = [];
                              if (visibleCols.gender && prof?.gender) chips.push(`ጾታ፡ ${prof.gender}`);
                              if (visibleCols.team) {
                                const t = getMemberTeamsLabel(m);
                                if (t !== '-') chips.push(`ቡድን፡ ${t}`);
                              }
                              if (visibleCols.email && prof?.email) chips.push(`ኢሜይል፡ ${prof.email}`);
                              if (visibleCols.dob && prof?.birthDate) chips.push(`ልደት፡ ${prof.birthDate}`);
                              if (visibleCols.country && prof?.resCountry) chips.push(`ሀገር፡ ${prof.resCountry}`);
                              if (visibleCols.region && prof?.resRegion) chips.push(`ክልል፡ ${prof.resRegion}`);
                              if (visibleCols.city && prof?.resSubCity) chips.push(`ክ/ከተማ፡ ${prof.resSubCity}`);
                              if (visibleCols.idType && prof?.idType) chips.push(`መታወቂያ፡ ${prof.idType}`);
                              if (chips.length === 0) return null;
                              return (
                                <div className="flex flex-wrap gap-1 pt-1">
                                  {chips.map((c) => (
                                    <span
                                      key={c}
                                      className="px-1.5 py-0.5 rounded bg-white/8 border border-white/12 text-[10px] text-white/78"
                                    >
                                      {c}
                                    </span>
                                  ))}
                                </div>
                              );
                            })()}
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
                          <button
                            type="button"
                            onClick={() => setInfoTarget(m)}
                            className="px-2 py-1.5 rounded-lg border border-[#7ee8d0]/35 bg-[#3cc4b4]/15 hover:bg-[#3cc4b4]/25 text-[#8ef0d6] text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                            title="የአባሉ ሙሉ መረጃ፣ ቤተሰብ እና አቴንዳንስ"
                          >
                            <Info className="w-3.5 h-3.5" />
                            መረጃ
                          </button>
                          {!(
                            m.id.startsWith('m_') &&
                            members.some((x) => x.migratedFromId === m.id && !x.id.startsWith('m_'))
                          ) && (
                            <button
                              type="button"
                              onClick={() => openResetModal(m)}
                              className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer ${
                                m.id.startsWith('m_') && m.hasSmartphone === false
                                  ? 'bg-[#3cc4b4]/20 hover:bg-[#3cc4b4]/30 border border-[#7ee8d0]/45 text-[#8ef0d6]'
                                  : 'border border-white/20 hover:bg-white/12'
                              }`}
                            >
                              {m.id.startsWith('m_') && m.hasSmartphone === false ? (
                                <Smartphone className="w-3 h-3 text-[#8ef0d6]" />
                              ) : (
                                <KeyRound className="w-3 h-3 text-[#8ef0d6]" />
                              )}
                              {m.id.startsWith('m_') && m.hasSmartphone === false
                                ? 'ወደ ስማርት ስልክ አዘምን'
                                : m.id.startsWith('m_')
                                ? 'ወደ Auth አዛውር'
                                : m.username
                                ? 'መግቢያ አድስ'
                                : 'መግቢያ ስጥ'}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onOpenBadge(m)}
                            className="p-1.5 rounded-lg border border-white/20 hover:bg-white/12 cursor-pointer"
                            aria-label="ባጅ ክፈት"
                            title="ባጅ ክፈት"
                          >
                            <QrCode className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setEditTarget(m);
                              setEditFullName(m.fullName || '');
                              setEditPhone(m.phone || '');
                              setEditAddress(m.address || '');
                              setEditZone(m.zone || BOLE_ZONES[0]);
                              setEditHousehold(m.householdName || '');
                              setEditStage(m.spiritualStage || 'አዲስ አማኝ');
                              setEditBaptized(Boolean(m.baptized));
                              setEditSmartphone(m.hasSmartphone !== false);
                              setEditActive(m.active !== false);
                              setEditPhotoUrl(m.photoUrl || '');
                            }}
                            className="p-1.5 rounded-lg border border-white/20 hover:bg-white/12 text-[#8ef0d6] cursor-pointer"
                            aria-label="አባሉን አስተካክል"
                            title="አስተካክል"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(m)}
                            className="p-1.5 rounded-lg border border-rose-300/30 hover:bg-rose-500/20 text-rose-300 cursor-pointer"
                            aria-label="አባሉን አጥፋ"
                            title="አጥፋ"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
                )}
              </section>
            </div>
          </div>
        </div>
      )}

      {/* TAB: CONNECTED MESSAGING HUB */}
      {deskTab === 'messaging' && (
        <MessagingHub
          members={activeRegistryMembers}
          departments={departments}
          partners={derivedPartners}
          onEnsurePartnersLoaded={() => {
            if (!extCacheLoaded) void loadAllExtendedProfilesOnDemand();
          }}
          loadingPartners={loadingExtProfiles}
          userUid={userUid}
          userEmail={userEmail}
          onNotify={onNotify}
        />
      )}

      {/* TAB 2: CHURCH ASSETS & INVENTORY TRACKER */}
      {deskTab === 'assets' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <section className="lg:col-span-4 glass-panel rounded-[24px] p-6 space-y-4">
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <Package className="w-4 h-4 text-[#8ef0d6]" />
              አዲስ የቤተክርስቲያን ንብረት መዝግብ
            </h3>
            <form onSubmit={handleAddAssetSubmit} className="space-y-3">
              <input
                type="text"
                required
                value={assetName}
                onChange={(e) => setAssetName(e.target.value)}
                placeholder="የንብረቱ ስም (ምሳሌ: Yamaha Mixer, ፕሮጀክተር...)"
                className="w-full px-3 py-2.5 rounded-xl ecms-input text-base sm:text-xs"
              />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <select
                  value={assetCategory}
                  onChange={(e) => setAssetCategory(e.target.value)}
                  className="px-3 py-2.5 rounded-xl ecms-input text-base sm:text-xs"
                >
                  <option value="የድምፅ እና ሙዚቃ መሳሪያ">የድምፅ እና ሙዚቃ</option>
                  <option value="ሚዲያ እና ካሜራ">ሚዲያ እና ካሜራ</option>
                  <option value="የአዳራሽ ወንበር እና ዕቃ">የአዳራሽ ዕቃ</option>
                  <option value="የጽህፈት ቤት ኮምፒውተር">የቢሮ ዕቃ</option>
                  <option value="ተሽከርካሪ / ጄኔሬተር">ተሽከርካሪ / ኃይል</option>
                </select>
                <input
                  type="number"
                  min={1}
                  required
                  value={assetQty}
                  onChange={(e) => setAssetQty(e.target.value)}
                  placeholder="ብዛት"
                  className="px-3 py-2.5 rounded-xl ecms-input text-base sm:text-xs font-mono-num"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <select
                  value={assetCondition}
                  onChange={(e) => setAssetCondition(e.target.value as AssetCondition)}
                  className="px-3 py-2.5 rounded-xl ecms-input text-base sm:text-xs"
                >
                  <option value="አዲስ (New)">አዲስ (New)</option>
                  <option value="ጥሩ (Good)">ጥሩ (Good)</option>
                  <option value="ጥገና ይፈልጋል (Needs Repair)">ጥገና ይፈልጋል</option>
                </select>
                <input
                  type="text"
                  required
                  value={assetLocation}
                  onChange={(e) => setAssetLocation(e.target.value)}
                  placeholder="የሚገኝበት ቦታ"
                  className="px-3 py-2.5 rounded-xl ecms-input text-base sm:text-xs"
                />
              </div>
              <input
                type="text"
                value={assetTag}
                onChange={(e) => setAssetTag(e.target.value)}
                placeholder="መለያ ቁጥር / Serial Tag (አማራጭ)"
                className="w-full px-3 py-2.5 rounded-xl ecms-input text-base sm:text-xs font-mono-num"
              />
              <button
                type="submit"
                disabled={savingAsset}
                className="w-full min-h-[44px] py-2.5 rounded-xl spatial-mint-btn text-xs font-semibold"
              >
                {savingAsset ? 'በመመዝገብ ላይ...' : 'ንብረቱን መዝግብ'}
              </button>
            </form>
          </section>

          <section className="lg:col-span-8 glass-panel rounded-[24px] overflow-hidden">
            <div className="p-5 border-b border-white/12 flex items-center justify-between">
              <h3 className="text-sm font-bold text-white">
                የቤተክርስቲያን ቋሚ ንብረት መዝገብ ({assets.length})
              </h3>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    exportToCsv(
                      `bole-ecms-assets-${new Date().toISOString().slice(0, 10)}.csv`,
                      ['ንብረት', 'ምድብ', 'ብዛት', 'ሁኔታ', 'ቦታ', 'መለያ'],
                      assets.map((a) => [a.name, a.category, a.quantity, a.condition, a.location, a.serialOrTag || '-'])
                    );
                    onNotify('የንብረት መዝገብ በExcel/CSV ወርዷል!');
                  }}
                  className="min-h-[38px] px-3 py-1.5 rounded-lg border border-white/20 text-xs font-semibold text-white/90 inline-flex items-center gap-1"
                >
                  <Download className="w-3.5 h-3.5" />
                  Excel/CSV
                </button>
                <button
                  type="button"
                  onClick={() => {
                    exportToWord({
                      filename: `bole-ecms-assets-${new Date().toISOString().slice(0, 10)}.doc`,
                      title: 'የቤተክርስቲያን ቋሚ ንብረት መዝገብ',
                      subtitle: 'የጽህፈት ቤት ንብረት ቆጠራ ሪፖርት',
                      headers: ['ንብረት', 'ምድብ', 'ብዛት', 'ሁኔታ', 'ቦታ', 'መለያ'],
                      rows: assets.map((a) => [a.name, a.category, a.quantity, a.condition, a.location, a.serialOrTag || '-']),
                      summaryText: `ጠቅላላ የተመዘገቡ ንብረቶች፡ ${assets.length}`,
                    });
                    onNotify('የንብረት መዝገብ በWord (.doc) ወርዷል!');
                  }}
                  className="min-h-[38px] px-3 py-1.5 rounded-lg bg-[#3cc4b4]/20 hover:bg-[#3cc4b4]/30 border border-[#7ee8d0]/40 text-[#e3fbb0] text-xs font-semibold inline-flex items-center gap-1"
                >
                  <FileText className="w-3.5 h-3.5" />
                  Word
                </button>
              </div>
            </div>
            {assets.length === 0 ? (
              <p className="py-12 text-center text-xs text-white/62">
                ገና የተመዘገበ ንብረት የለም — የመጀመሪያውን ንብረት ከግራ በኩል ይመዝግቡ።
              </p>
            ) : (
              <>
                {/* Mobile Stacked Cards */}
                <div className="md:hidden divide-y divide-white/12">
                  {assets.map((a) => (
                    <div key={a.id} className="p-4 flex items-start justify-between gap-3">
                      <div className="space-y-1 min-w-0">
                        <p className="text-sm font-bold text-white truncate">
                          {a.name}
                        </p>
                        <p className="text-xs text-white/72">
                          {a.category} · ብዛት፡ <strong className="font-mono-num">{a.quantity}</strong> · {a.location}
                        </p>
                        <p className="text-xs font-semibold text-[#8ef0d6]">
                          {a.condition} {a.serialOrTag ? `· ${a.serialOrTag}` : ''}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => onDeleteChurchAsset(a.id)}
                        className="min-h-[42px] min-w-[42px] p-2 rounded-lg text-rose-600 hover:bg-rose-500/20 inline-flex items-center justify-center shrink-0"
                        aria-label="ሰርዝ"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>

                {/* Desktop Table */}
                <div className="hidden md:block overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-white/12 text-white/68 bg-white/[0.04]">
                        <th className="py-3 px-4 font-semibold">ንብረት / መለያ</th>
                        <th className="py-3 px-4 font-semibold">ምድብ</th>
                        <th className="py-3 px-4 font-semibold text-right">ብዛት</th>
                        <th className="py-3 px-4 font-semibold">ሁኔታ</th>
                        <th className="py-3 px-4 font-semibold">ቦታ</th>
                        <th className="py-3 px-4 font-semibold text-right">እርምጃ</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/12">
                      {assets.map((a) => (
                        <tr key={a.id}>
                          <td className="py-3 px-4">
                            <p className="font-bold text-white">{a.name}</p>
                            {a.serialOrTag && (
                              <p className="font-mono-num text-[11px] text-white/62">{a.serialOrTag}</p>
                            )}
                          </td>
                          <td className="py-3 px-4 text-white/80">{a.category}</td>
                          <td className="py-3 px-4 text-right font-mono-num font-bold text-white">{a.quantity}</td>
                          <td className="py-3 px-4">
                            <span
                              className={`font-semibold ${
                                a.condition.includes('ጥገና')
                                  ? 'text-rose-600'
                                  : a.condition.includes('አዲስ')
                                  ? 'text-emerald-600'
                                  : 'text-[#8ef0d6]'
                              }`}
                            >
                              {a.condition}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-white/80">{a.location}</td>
                          <td className="py-3 px-4 text-right">
                            <button
                              type="button"
                              onClick={() => onDeleteChurchAsset(a.id)}
                              className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-500/20"
                              aria-label="ሰርዝ"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </section>
        </div>
      )}

      {/* TAB 3: PRINTABLE OFFICIAL AMHARIC CERTIFICATES & LETTERS */}
      {deskTab === 'certificates' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Controls (5 cols) */}
          <section className="lg:col-span-5 glass-panel rounded-[24px] p-6 space-y-4">
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <Award className="w-4 h-4 text-[#D14B72]" />
              ይፋዊ የምስክር ወረቀት እና ሸኚ ደብዳቤ ማዘጋጃ
            </h3>

            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  ['baptism', 'የጥምቀት ወረቀት'],
                  ['marriage', 'የጋብቻ ወረቀት'],
                  ['dedication', 'የህጻናት ምርቃት'],
                  ['transfer', 'የዝውውር ሸኚ ደብዳቤ'],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setCertType(id)}
                  className={`py-2 px-3 rounded-xl border text-xs font-semibold transition-colors ${
                    certType === id
                      ? 'bg-white text-[#0c2b27] shadow-sm border-[#7ee8d0]'
                      : 'border-white/20 text-white/80 hover:bg-white/10'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <div>
              <label className="block text-xs font-semibold text-white/72 mb-1">
                ከተመዘገቡ አባላት ይምረጡ (አማራጭ)
              </label>
              <select
                onChange={(e) => {
                  const found = members.find((m) => m.id === e.target.value);
                  if (found) setCertRecipient(found.fullName);
                }}
                defaultValue=""
                className="w-full px-3 py-2.5 rounded-xl ecms-input text-base sm:text-xs"
              >
                <option value="">— አባል ይምረጡ ወይም ከታች ይጻፉ —</option>
                {members.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.fullName} ({m.badgeCode})
                  </option>
                ))}
              </select>
            </div>

            <input
              type="text"
              value={certRecipient}
              onChange={(e) => setCertRecipient(e.target.value)}
              placeholder="የባለቤቱ / የተቀባዩ ሙሉ ስም"
              className="w-full px-3.5 py-2.5 rounded-xl ecms-input text-base sm:text-xs"
            />

            <input
              type="text"
              value={certSecondary}
              onChange={(e) => setCertSecondary(e.target.value)}
              placeholder={certMeta.secondaryLabel}
              className="w-full px-3.5 py-2.5 rounded-xl ecms-input text-base sm:text-xs"
            />

            <input
              type="date"
              value={certDate}
              onChange={(e) => setCertDate(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl ecms-input text-base sm:text-xs font-mono-num"
            />

            <textarea
              rows={2}
              value={certNotes}
              onChange={(e) => setCertNotes(e.target.value)}
              placeholder="ተጨማሪ ማስታወሻ ወይም ጥቅስ (አማራጭ)"
              className="w-full px-3.5 py-2.5 rounded-xl ecms-input text-base sm:text-xs"
            />

            <button
              type="button"
              onClick={handlePrintCertificate}
              className="w-full min-h-[44px] py-2.5 rounded-xl spatial-mint-btn text-xs font-semibold inline-flex items-center justify-center gap-2"
            >
              <Printer className="w-4 h-4" />
              ወረቀቱን / ደብዳቤውን አትም (Print / Save PDF)
            </button>
          </section>

          {/* Live Printable Certificate Preview (7 cols) — Upgraded Graphic Design */}
          <div className="lg:col-span-7">
            <div
              id="printable-certificate-area"
              className="relative bg-gradient-to-b from-[#FFFEFA] via-white to-[#F6FAFF] text-[#07223B] rounded-2xl border-[3px] border-[#0E76BC] p-3 sm:p-4 shadow-xl overflow-hidden"
            >
              {/* Ornate Inner Double Gold Frame */}
              <div className="relative border-2 border-[#C89B3C] rounded-xl p-6 sm:p-9 space-y-6">
                {/* Corner Ornamental Accents */}
                <div className="pointer-events-none absolute top-2 left-2 w-7 h-7 border-t-[3px] border-l-[3px] border-[#0E76BC] rounded-tl-md" />
                <div className="pointer-events-none absolute top-2 right-2 w-7 h-7 border-t-[3px] border-r-[3px] border-[#0E76BC] rounded-tr-md" />
                <div className="pointer-events-none absolute bottom-2 left-2 w-7 h-7 border-b-[3px] border-l-[3px] border-[#0E76BC] rounded-bl-md" />
                <div className="pointer-events-none absolute bottom-2 right-2 w-7 h-7 border-b-[3px] border-r-[3px] border-[#0E76BC] rounded-br-md" />

                {/* Faint Centered Emblem Watermark */}
                <div className="pointer-events-none absolute inset-0 flex items-center justify-center opacity-[0.045]">
                  <FgbcLogo size={260} />
                </div>

                {/* Official Header */}
                <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b-2 border-[#C89B3C]/45 pb-5">
                  <div className="flex items-center gap-4">
                    <div className="p-1 rounded-full bg-white shadow-sm border border-[#0E76BC]/25">
                      <FgbcLogo size={66} />
                    </div>
                    <div>
                      <p className="text-base sm:text-lg font-extrabold text-[#07223B] tracking-tight">
                        ኢትዮጵያ ሙሉ ወንጌል አማኞች የቦሌ አጥቢያ
                      </p>
                      <p className="text-[11px] font-bold text-[#0E76BC] tracking-wide uppercase">
                        Ethiopian Full Gospel Believers&apos; Church · Bole Local Church
                      </p>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        ጽህፈት ቤት · Addis Ababa, Ethiopia
                      </p>
                    </div>
                  </div>
                  <div className="text-left sm:text-right text-[11px] font-mono-num text-slate-600 bg-[#F8FAFC] border border-slate-200 rounded-lg px-3 py-2 shrink-0">
                    <p>ቁጥር: <strong className="text-[#07223B]">{certRef}</strong></p>
                    <p>ቀን: <strong className="text-[#07223B]">{certDate}</strong></p>
                  </div>
                </div>

                {/* Title Banner */}
                <div className="relative z-10 text-center space-y-2 py-2">
                  <div className="inline-flex items-center gap-2 px-4 py-1 rounded-full bg-[#0E76BC]/10 border border-[#0E76BC]/25 text-[10px] font-bold text-[#0E76BC] tracking-wider uppercase">
                    Official Church Certificate
                  </div>
                  <h2 className="text-2xl sm:text-3xl font-extrabold text-[#07223B] tracking-tight">
                    {certMeta.title}
                  </h2>
                  <p className="text-xs font-bold text-[#DB437A] tracking-wide">
                    {certMeta.subtitle}
                  </p>
                  <div className="w-28 h-[3px] mx-auto rounded-full bg-gradient-to-r from-[#0E76BC] via-[#C89B3C] to-[#DB437A]" />
                </div>

                {/* Recipient Body */}
                <div className="relative z-10 space-y-4 text-center max-w-xl mx-auto">
                  <p className="text-sm text-slate-700 leading-relaxed font-medium">
                    {certMeta.bodyIntro}
                  </p>
                  <div className="py-4 px-5 rounded-xl bg-gradient-to-r from-[#0E76BC]/[0.04] via-[#C89B3C]/[0.07] to-[#0E76BC]/[0.04] border-y-2 border-[#C89B3C]/60 space-y-1.5">
                    <p className="text-xl sm:text-2xl font-extrabold text-[#07223B]">
                      {certRecipient || '___________________________'}
                    </p>
                    {certSecondary && (
                      <p className="text-xs font-bold text-[#0E76BC]">
                        {certMeta.secondaryLabel}: {certSecondary}
                      </p>
                    )}
                  </div>
                  {certNotes && (
                    <p className="text-xs text-slate-600 italic leading-relaxed px-2">
                      “{certNotes}”
                    </p>
                  )}
                </div>

                {/* Official Seal + Signature Row */}
                <div className="relative z-10 grid grid-cols-3 gap-4 items-end pt-8 text-xs text-center">
                  <div className="space-y-2">
                    <div className="border-b-2 border-[#07223B]/60 h-8" />
                    <p className="font-bold text-[#07223B]">ዋና መጋቢ</p>
                    <p className="text-[10px] text-slate-500">Senior Pastor · ፊርማ</p>
                  </div>
                  <div className="flex flex-col items-center justify-center">
                    <div className="w-16 h-16 rounded-full border-2 border-dashed border-[#C89B3C] bg-[#FFFDF2] flex flex-col items-center justify-center text-[9px] font-bold text-[#9A7223] leading-tight shadow-inner">
                      <Award className="w-4 h-4 text-[#C89B3C] mb-0.5" />
                      <span>ኦፊሴላዊ</span>
                      <span>ማኅተም</span>
                    </div>
                  </div>
                  <div className="space-y-2">
                    <div className="border-b-2 border-[#07223B]/60 h-8" />
                    <p className="font-bold text-[#07223B]">የጽህፈት ቤት ኃላፊ</p>
                    <p className="text-[10px] text-slate-500">Secretariat · ፊርማ እና ቀን</p>
                  </div>
                </div>

                <p className="relative z-10 text-center text-[10px] font-semibold text-slate-500 pt-2 border-t border-slate-200/80">
                  “ኢየሱስ ክርስቶስ ትናንትና ዛሬ እስከ ለዘላለምም ያው ነው።” · ዕብራውያን 13፡8
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2B: MEMBER NAME CORRECTION REQUESTS (SUBMITTED BY MEMBERS) */}
      {deskTab === 'requests' && (
        <section className="glass-panel rounded-[24px] p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-white/12">
            <div>
              <h2 className="text-base font-bold text-white flex items-center gap-2">
                <Pencil className="w-4 h-4 text-[#fde68a]" />
                የአባላት ስም ማስተካከያ ጥያቄዎች
              </h2>
              <p className="text-xs text-white/65 mt-0.5">
                አባላት በስማቸው ላይ የፊደል ስህተት ሲያገኙ የላኩትን ጥያቄ እዚህ ያጽድቁ ወይም ውድቅ ያድርጉ።
              </p>
            </div>
            <span className="text-xs font-mono-num font-bold text-[#fde68a]">
              {pendingNameRequests.length} በመጠባበቅ ላይ
            </span>
          </div>

          {nameRequests.length === 0 ? (
            <p className="py-10 text-center text-xs text-white/60">
              እስካሁን የቀረበ የስም ማስተካከያ ጥያቄ የለም።
            </p>
          ) : (
            <div className="space-y-3">
              {nameRequests.map((req) => (
                <div
                  key={req.id}
                  className="p-4 rounded-2xl bg-white/[0.06] border border-white/14 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="text-white/65 line-through">{req.currentFullName}</span>
                      <span className="text-[#8ef0d6]">→</span>
                      <span className="font-bold text-white">{req.requestedFullName}</span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          req.status === 'approved'
                            ? 'bg-emerald-500/20 text-[#8ef0d6]'
                            : req.status === 'rejected'
                            ? 'bg-rose-500/20 text-[#fda4cf]'
                            : 'bg-amber-500/20 text-[#fde68a]'
                        }`}
                      >
                        {req.status === 'approved'
                          ? 'ጸድቋል'
                          : req.status === 'rejected'
                          ? 'ውድቅ ተደርጓል'
                          : 'አዲስ ጥያቄ'}
                      </span>
                    </div>
                    {req.reason && (
                      <p className="text-xs text-white/75 leading-relaxed">ምክንያት፡ {req.reason}</p>
                    )}
                    <p className="text-[11px] text-white/55 font-mono-num">
                      {formatTimestamp(req.createdAt)}
                      {req.reviewedByEmail ? ` · ገምጋሚ፡ ${req.reviewedByEmail}` : ''}
                    </p>
                  </div>

                  {req.status === 'pending' && onDecideNameRequest && (
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={decidingReqId === req.id}
                        onClick={async () => {
                          setDecidingReqId(req.id);
                          try {
                            await onDecideNameRequest(req, 'approved');
                          } finally {
                            setDecidingReqId(null);
                          }
                        }}
                        className="min-h-[38px] px-3.5 py-1.5 rounded-xl spatial-mint-btn text-xs font-bold inline-flex items-center gap-1 disabled:opacity-60"
                      >
                        <Check className="w-3.5 h-3.5" />
                        አጽድቅ
                      </button>
                      <button
                        type="button"
                        disabled={decidingReqId === req.id}
                        onClick={async () => {
                          setDecidingReqId(req.id);
                          try {
                            await onDecideNameRequest(req, 'rejected');
                          } finally {
                            setDecidingReqId(null);
                          }
                        }}
                        className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-rose-500/20 hover:bg-rose-500/30 border border-rose-300/30 text-rose-200 text-xs font-bold inline-flex items-center gap-1 disabled:opacity-60"
                      >
                        <X className="w-3.5 h-3.5" />
                        ውድቅ
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}

          {/* PASSWORD RESET REQUESTS SECTION */}
          <div className="pt-5 border-t border-white/14 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-white flex items-center gap-2">
                  <KeyRound className="w-4 h-4 text-[#8ef0d6]" />
                  የፓስወርድ ዳግም ማስጀመር ጥያቄዎች
                </h2>
                <p className="text-xs text-white/65 mt-0.5 leading-relaxed">
                  ኢሜይል የሌላቸው አባላት ፓስወርድ ሲረሱ የሚልኩት ጥያቄ። እውነተኛ ኢሜይል ያላቸው ግን ከመግቢያ ገጹ እራሳቸው ሪሴት ያደርጋሉ።
                </p>
              </div>
              <span className="text-xs font-mono-num font-bold text-[#8ef0d6]">
                {pendingResetRequests.length} በመጠባበቅ ላይ
              </span>
            </div>

            <div className="p-3 rounded-xl bg-amber-500/12 border border-amber-300/25 text-[11px] text-amber-100/90 leading-relaxed">
              በነጻው (Spark/Starter Tier) ከብራውዘር ላይ የሌላ Firebase Auth አባል ፓስወርድ በቀጥታ መቀየር አይፈቀድም። አባሉን በስልክ አረጋግጠው ጊዜያዊ ኮድ በAdmin SDK/የራስዎ Firebase ፕሮጀክት ከሰጡት በኋላ እዚህ <strong>«የግድ ፓስወርድ ይቀይር»</strong> የሚለውን ይጫኑ፤ አባሉ ሲገባ አዲስ ፓስወርድ እንዲያስገባ ይገደዳል። (የድሮ <code className="font-mono-num">m_...</code> መለያ ከሆነ በምዝገባ ገጽ «መግቢያ ስጥ» ይጠቀሙ።)
            </div>

            {passwordResetRequests.length === 0 ? (
              <p className="py-6 text-center text-xs text-white/60">
                እስካሁን የቀረበ የፓስወርድ ዳግም ማስጀመር ጥያቄ የለም።
              </p>
            ) : (
              <div className="space-y-3">
                {passwordResetRequests.map((req) => {
                  const idLow = req.identifier.trim().toLowerCase();
                  const matchedMember = members.find(
                    (m) =>
                      (m.username || '').toLowerCase() === idLow ||
                      (m.badgeCode || '').toLowerCase() === idLow
                  );
                  return (
                    <div
                      key={req.id}
                      className="p-4 rounded-2xl bg-white/[0.06] border border-white/14 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span className="font-bold text-white">{req.fullName}</span>
                          <span className="font-mono-num text-[#8ef0d6]">({req.identifier})</span>
                          <span className="font-mono-num text-white/75">· {req.phone}</span>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                              req.status === 'resolved'
                                ? 'bg-emerald-500/20 text-[#8ef0d6]'
                                : req.status === 'dismissed'
                                ? 'bg-rose-500/20 text-[#fda4cf]'
                                : 'bg-amber-500/20 text-[#fde68a]'
                            }`}
                          >
                            {req.status === 'resolved'
                              ? 'ተስተካክሏል ✓'
                              : req.status === 'dismissed'
                              ? 'ተዘግቷል'
                              : 'አዲስ ጥያቄ'}
                          </span>
                        </div>
                        {req.note && (
                          <p className="text-xs text-white/75 leading-relaxed">ማብራሪያ፡ {req.note}</p>
                        )}
                        <p className="text-[11px] text-white/55 font-mono-num">
                          {formatTimestamp(req.createdAt)}
                          {matchedMember
                            ? ` · ተዛማጅ መዝገብ፡ ${matchedMember.fullName} (${matchedMember.badgeCode})`
                            : ' · በመዝገብ ውስጥ በትክክል አልተዛመደም'}
                          {req.reviewedByEmail ? ` · ገምጋሚ፡ ${req.reviewedByEmail}` : ''}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        {matchedMember && !matchedMember.id.startsWith('m_') && onMarkMemberMustChangePassword && (
                          <button
                            type="button"
                            disabled={decidingResetId === req.id}
                            onClick={async () => {
                              setDecidingResetId(req.id);
                              try {
                                await onMarkMemberMustChangePassword(matchedMember);
                              } finally {
                                setDecidingResetId(null);
                              }
                            }}
                            className="min-h-[36px] px-3 py-1.5 rounded-xl bg-amber-400/20 hover:bg-amber-400/30 border border-amber-300/35 text-[#fde68a] text-[11px] font-bold disabled:opacity-60"
                          >
                            የግድ ፓስወርድ ይቀይር
                          </button>
                        )}
                        {matchedMember && matchedMember.id.startsWith('m_') && (
                          <button
                            type="button"
                            onClick={() => openResetModal(matchedMember)}
                            className="min-h-[36px] px-3 py-1.5 rounded-xl bg-[#3cc4b4]/20 hover:bg-[#3cc4b4]/30 border border-[#8ef0d6]/35 text-[#8ef0d6] text-[11px] font-bold"
                          >
                            መግቢያ ስጥ
                          </button>
                        )}
                        {req.status === 'pending' && onDecidePasswordResetRequest && (
                          <>
                            <button
                              type="button"
                              disabled={decidingResetId === req.id}
                              onClick={async () => {
                                setDecidingResetId(req.id);
                                try {
                                  await onDecidePasswordResetRequest(req, 'resolved');
                                } finally {
                                  setDecidingResetId(null);
                                }
                              }}
                              className="min-h-[36px] px-3 py-1.5 rounded-xl spatial-mint-btn text-[11px] font-bold inline-flex items-center gap-1 disabled:opacity-60"
                            >
                              <Check className="w-3.5 h-3.5" />
                              ተስተካክሏል
                            </button>
                            <button
                              type="button"
                              disabled={decidingResetId === req.id}
                              onClick={async () => {
                                setDecidingResetId(req.id);
                                try {
                                  await onDecidePasswordResetRequest(req, 'dismissed');
                                } finally {
                                  setDecidingResetId(null);
                                }
                              }}
                              className="min-h-[36px] px-3 py-1.5 rounded-xl bg-rose-500/20 hover:bg-rose-500/30 border border-rose-300/30 text-rose-200 text-[11px] font-bold inline-flex items-center gap-1 disabled:opacity-60"
                            >
                              <X className="w-3.5 h-3.5" />
                              ዝጋ
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </section>
      )}

      {/* ONE-TIME CREDENTIAL HANDOFF SLIP MODAL */}
      {credentialSlip && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-md flex items-center justify-center p-4">
          <div className="glass-panel rounded-[24px] max-w-md w-full p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#8ef0d6] flex items-center gap-2">
                <ShieldCheck className="w-4 h-4" />
                የአባሉ የመግቢያ ካርድ ተዘጋጅቷል
              </h3>
              <button
                type="button"
                onClick={() => setCredentialSlip(null)}
                className="p-1 text-white/55 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 rounded-xl bg-white/[0.07] space-y-2 text-xs font-mono-num">
              <p>
                <span className="text-white/62 font-sans">ሙሉ ስም፡ </span>
                <strong className="font-sans">{credentialSlip.fullName}</strong>
              </p>
              <p>
                <span className="text-white/62 font-sans">ባጅ፡ </span>
                <strong>{credentialSlip.badgeCode}</strong>
              </p>
              <p>
                <span className="text-white/62 font-sans">Username: </span>
                <strong className="text-[#8ef0d6]">{credentialSlip.username}</strong>
              </p>
              {credentialSlip.loginEmail && (
                <p>
                  <span className="text-white/62 font-sans">መግቢያ ኢሜይል፡ </span>
                  <strong className="text-emerald-200">{credentialSlip.loginEmail}</strong>
                </p>
              )}
              <p>
                <span className="text-white/62 font-sans">Password: </span>
                <strong className="text-[#D14B72]">{credentialSlip.password}</strong>
              </p>
            </div>
            <p className="text-[11px] text-white/62 leading-relaxed">
              {credentialSlip.loginEmail
                ? 'አባሉ በኢሜይላቸው ገብተው ፓስወርድ ቢረሱ እራሳቸው በኢሜይል ሪሴት ማድረግ ይችላሉ። ይህንን መረጃ አሁን ቀድተው ለአባሉ ይስጡ።'
                : 'አባሉ በUsername ይገባሉ፤ የይለፍ ቃሉ በደህንነት ስለሚቀመጥ እንደገና አይታይም። እባክዎ አሁን ቀድተው ለአባሉ ይስጡ።'}
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={copySlipText}
                className="flex-1 py-2.5 rounded-xl spatial-mint-btn text-xs font-semibold inline-flex items-center justify-center gap-1.5"
              >
                {copiedSlip ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                {copiedSlip ? 'ተቀድቷል ✓' : 'መረጃውን ቅዳ'}
              </button>
              <button
                type="button"
                onClick={() => setCredentialSlip(null)}
                className="px-4 py-2.5 rounded-xl border border-white/20 text-xs font-semibold"
              >
                ዝጋ
              </button>
            </div>
          </div>
        </div>
      )}

      {/* RESET / ISSUE LOGIN MODAL */}
      {resetTarget && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-md flex items-center justify-center p-4">
          <form
            onSubmit={handleResetSubmit}
            className="glass-panel rounded-[24px] max-w-md w-full p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                {resetTarget.id.startsWith('m_') && resetTarget.hasSmartphone === false ? (
                  <Smartphone className="w-4 h-4 text-[#8ef0d6]" />
                ) : (
                  <KeyRound className="w-4 h-4 text-[#8ef0d6]" />
                )}
                <span>
                  {resetTarget.id.startsWith('m_') && resetTarget.hasSmartphone === false
                    ? `ወደ ስማርት ስልክ አዘምን — ${resetTarget.fullName}`
                    : `መግቢያ ስጥ / አድስ — ${resetTarget.fullName}`}
                </span>
              </h3>
              <button
                type="button"
                onClick={() => setResetTarget(null)}
                className="p-1 text-white/55 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {resetTarget.id.startsWith('m_') && (
              <div className="text-[11px] text-[#8ef0d6]/95 bg-[#3cc4b4]/14 border border-[#7ee8d0]/30 rounded-xl px-3.5 py-2.5 leading-relaxed space-y-1">
                <p className="font-bold text-white">
                  {resetTarget.hasSmartphone === false
                    ? 'ሁሉም የድሮ መረጃዎች በንጽሕና ይተላለፋሉ!'
                    : 'የድሮ መለያ ወደ Firebase Auth ይዛወራል'}
                </p>
                <p className="text-white/80">
                  ስም፣ ስልክ፣ ቀጠና፣ ቤተሰብ፣ ፎቶ፣ ጥምቀት፣ መንፈሳዊ ደረጃ፣ ህብረቶች፣ የቀሩ ቀናት እና የእረኝነት መልእክቶች ሳይጠፉ ይተላለፋሉ። የድሮው መዝገብ <strong className="text-sky-200">«ተዛውሯል»</strong> ተብሎ ይመዘገባል፤ አባሉም መጀመሪያ ሲገቡ <strong className="text-white">የራሳቸውን ፓስወርድ እንዲፈጥሩ</strong> ይጠየቃሉ።
                </p>
              </div>
            )}
            <div className="space-y-1">
              <label className="text-[11px] font-semibold text-white/75">የተጠቃሚ ስም (Username)</label>
              <input
                type="text"
                required
                value={resetUsername}
                onChange={(e) => setResetUsername(e.target.value)}
                placeholder="Username"
                className="w-full px-3.5 py-2.5 rounded-xl ecms-input text-base sm:text-xs font-mono-num"
              />
            </div>
            <div className="space-y-1">
              <label className="text-[11px] font-semibold text-white/75">ጊዜያዊ ፓስወርድ (መጀመሪያ ሲገቡ ይቀይሩታል)</label>
              <input
                type="text"
                required
                minLength={8}
                value={resetPassword}
                onChange={(e) => setResetPassword(e.target.value)}
                placeholder="New Password (ቢያንስ 8 ፊደል/ቁጥር)"
                className="w-full px-3.5 py-2.5 rounded-xl ecms-input text-base sm:text-xs font-mono-num"
              />
            </div>
            {resetTarget.id.startsWith('m_') && (
              <div className="space-y-1">
                <label className="text-[11px] font-semibold text-white/75 flex items-center gap-1">
                  <Mail className="w-3 h-3 text-[#8ef0d6]" />
                  <span>እውነተኛ ኢሜይል (አማራጭ — በራስ ሪሴት እንዲያደርጉ)</span>
                </label>
                <input
                  type="email"
                  value={resetRealEmail}
                  onChange={(e) => setResetRealEmail(e.target.value)}
                  placeholder="name@gmail.com (ባዶ ከሆነ በUsername ብቻ ይገባሉ)"
                  className="w-full px-3.5 py-2.5 rounded-xl ecms-input text-base sm:text-xs font-mono-num"
                />
              </div>
            )}
            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setResetTarget(null)}
                className="min-h-[42px] px-4 py-2 rounded-xl border border-white/20 text-xs font-semibold text-white/90"
              >
                ሰርዝ
              </button>
              <button
                type="submit"
                disabled={resetting}
                className="min-h-[42px] px-4 py-2 rounded-xl spatial-mint-btn shadow-sm text-xs font-bold disabled:opacity-60"
              >
                {resetting
                  ? 'በማስተላለፍ ላይ...'
                  : resetTarget.id.startsWith('m_') && resetTarget.hasSmartphone === false
                  ? 'አዘምን እና መረጃ አስተላልፍ'
                  : 'አስቀምጥ'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* EDIT MEMBER MODAL */}
      {editTarget && (
        <div
          className="fixed inset-0 z-50 bg-black/65 backdrop-blur-md flex items-center justify-center p-4 overflow-y-auto"
          onClick={(e) => {
            if (e.target === e.currentTarget && !savingEdit) setEditTarget(null);
          }}
        >
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!editTarget || savingEdit) return;
              const cleanName = editFullName.trim();
              if (cleanName.length < 2) {
                onNotify('እባክዎ ትክክለኛ ሙሉ ስም ያስገቡ።', true);
                return;
              }
              setSavingEdit(true);
              try {
                const ok = await onUpdateMember(editTarget, {
                  fullName: cleanName,
                  phone: editPhone.trim(),
                  address: editAddress.trim(),
                  zone: editZone,
                  householdName: editHousehold.trim(),
                  hasSmartphone: editSmartphone,
                  baptized: editBaptized,
                  spiritualStage: editStage,
                  active: editActive,
                  photoUrl: editPhotoUrl || undefined,
                });
                if (ok) setEditTarget(null);
              } finally {
                setSavingEdit(false);
              }
            }}
            className="glass-panel rounded-[24px] max-w-lg w-full p-6 space-y-4 shadow-2xl my-6"
          >
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-white">
                  የአባል መረጃ አስተካክል
                </h3>
                <p className="text-[11px] font-mono-num text-[#8ef0d6]">
                  {editTarget.badgeCode}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditTarget(null)}
                className="p-1.5 rounded-full text-white/65 hover:text-white hover:bg-white/10 cursor-pointer"
                aria-label="ዝጋ"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex items-center gap-3">
              <div className="w-14 h-14 rounded-2xl bg-white/10 border border-white/20 overflow-hidden flex items-center justify-center shrink-0">
                {editPhotoUrl ? (
                  <img
                    src={editPhotoUrl}
                    alt={editFullName}
                    className="w-full h-full object-cover object-top"
                  />
                ) : (
                  <User className="w-6 h-6 text-[#8ef0d6]" />
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <label className="px-3 py-1.5 rounded-lg border border-white/20 hover:bg-white/12 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer">
                  <Camera className="w-3.5 h-3.5 text-[#8ef0d6]" />
                  {editProcessingPhoto ? 'በማዘጋጀት ላይ...' : 'ፎቶ ቀይር'}
                  <input
                    type="file"
                    accept="image/*"
                    className="sr-only"
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      e.target.value = '';
                      if (!file || !file.type.startsWith('image/')) return;
                      setEditProcessingPhoto(true);
                      try {
                        const dataUrl = await compressSquarePhoto(file, 320, 0.82);
                        setEditPhotoUrl(dataUrl);
                      } catch (err) {
                        onNotify(err instanceof Error ? err.message : 'ፎቶ መቀየር አልተቻለም።', true);
                      } finally {
                        setEditProcessingPhoto(false);
                      }
                    }}
                  />
                </label>
                {editPhotoUrl && (
                  <button
                    type="button"
                    onClick={() => setEditPhotoUrl('')}
                    className="px-2.5 py-1.5 rounded-lg border border-rose-300/30 text-xs text-rose-200 hover:bg-rose-500/20 cursor-pointer"
                  >
                    ፎቶ አስወግድ
                  </button>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="sm:col-span-2">
                <label className="block text-[11px] text-white/75 mb-1">ሙሉ ስም</label>
                <input
                  type="text"
                  required
                  value={editFullName}
                  onChange={(e) => setEditFullName(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl ecms-input text-base sm:text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] text-white/75 mb-1">ስልክ ቁጥር</label>
                <input
                  type="text"
                  required
                  value={editPhone}
                  onChange={(e) => setEditPhone(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl ecms-input text-base sm:text-xs font-mono-num"
                />
              </div>
              <div>
                <label className="block text-[11px] text-white/75 mb-1">ሰፈር / አድራሻ</label>
                <input
                  type="text"
                  required
                  value={editAddress}
                  onChange={(e) => setEditAddress(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl ecms-input text-base sm:text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] text-white/75 mb-1">ዞን / ቀጠና</label>
                <select
                  value={editZone}
                  onChange={(e) => setEditZone(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl ecms-input text-base sm:text-xs"
                >
                  {BOLE_ZONES.map((z) => (
                    <option key={z} value={z}>
                      {z}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] text-white/75 mb-1">የቤተሰብ ስም (ሊንክ)</label>
                <FamilyLinkInput
                  value={editHousehold}
                  onChange={setEditHousehold}
                  members={activeRegistryMembers}
                  excludeMemberId={editTarget?.id}
                  placeholder="ስም ወይም ቤተሰብ ይጻፉ..."
                  inputClassName="w-full px-3.5 py-2.5 rounded-xl ecms-input text-base sm:text-xs"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-[11px] text-white/75 mb-1">መንፈሳዊ ደረጃ</label>
                <select
                  value={editStage}
                  onChange={(e) => setEditStage(e.target.value as SpiritualStage)}
                  className="w-full px-3 py-2.5 rounded-xl ecms-input text-base sm:text-xs"
                >
                  {SPIRITUAL_STAGES.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex flex-wrap gap-4 text-xs text-white/90 pt-1">
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={editSmartphone}
                  onChange={(e) => setEditSmartphone(e.target.checked)}
                />
                ስማርት ስልክ አለው
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={editBaptized}
                  onChange={(e) => setEditBaptized(e.target.checked)}
                />
                የተጠመቀ/ች
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={editActive}
                  onChange={(e) => setEditActive(e.target.checked)}
                />
                ንቁ አባል
              </label>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditTarget(null)}
                disabled={savingEdit}
                className="min-h-[42px] px-4 py-2 rounded-xl border border-white/20 text-xs font-semibold text-white/90 cursor-pointer"
              >
                ሰርዝ
              </button>
              <button
                type="submit"
                disabled={savingEdit || editProcessingPhoto}
                className="min-h-[42px] px-5 py-2 rounded-xl spatial-mint-btn text-xs font-bold disabled:opacity-60 cursor-pointer"
              >
                {savingEdit ? 'በማስቀመጥ ላይ...' : 'ለውጦችን አስቀምጥ'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* DELETE MEMBER CONFIRMATION MODAL */}
      {deleteTarget && (
        <div
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-md flex items-center justify-center p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget && !deletingMember) setDeleteTarget(null);
          }}
        >
          <div className="glass-panel rounded-[24px] max-w-sm w-full p-6 space-y-4 shadow-2xl border border-rose-300/25">
            <div className="space-y-1.5">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <Trash2 className="w-4 h-4 text-rose-300" />
                አባሉን ከመዝገብ ማጥፋት
              </h3>
              <p className="text-xs text-white/80 leading-relaxed">
                <strong>{deleteTarget.fullName}</strong> ({deleteTarget.badgeCode}) እና የመግቢያ መለያውን በቋሚነት ማጥፋት ይፈልጋሉ? ይህ እርምጃ አይመለስም።
              </p>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                disabled={deletingMember}
                className="min-h-[42px] px-4 py-2 rounded-xl border border-white/20 text-xs font-semibold text-white/90 cursor-pointer"
              >
                ተመለስ
              </button>
              <button
                type="button"
                disabled={deletingMember}
                onClick={async () => {
                  if (!deleteTarget || deletingMember) return;
                  setDeletingMember(true);
                  try {
                    const ok = await onDeleteMember(deleteTarget);
                    if (ok) setDeleteTarget(null);
                  } finally {
                    setDeletingMember(false);
                  }
                }}
                className="min-h-[42px] px-4 py-2 rounded-xl bg-rose-500 hover:bg-rose-600 text-white text-xs font-bold disabled:opacity-60 cursor-pointer"
              >
                {deletingMember ? 'በማጥፋት ላይ...' : 'አዎ፣ አጥፋ'}
              </button>
            </div>
          </div>
        </div>
      )}
      {infoTarget && (
        <MemberInfoModal
          member={infoTarget}
          allMembers={activeRegistryMembers}
          departments={departments}
          deptRoster={deptRoster}
          onClose={() => setInfoTarget(null)}
          onSelectMember={(next) => setInfoTarget(next)}
          onOpenBadge={onOpenBadge}
          onEditExtendedProfile={(m, profile) => {
            setInfoTarget(null);
            setExtendedEditTarget({ member: m, profile });
          }}
        />
      )}
      {showExtendedCreate && (
        <ExtendedMemberForm
          mode="create"
          allMembers={activeRegistryMembers}
          departments={departments}
          onClose={() => setShowExtendedCreate(false)}
          onNotify={onNotify}
          onCreateSubmit={async ({ core, extended }) => {
            const slip = await onRegisterOfficeMember({
              ...core,
              extendedProfile: extended,
            });
            if (slip && slip.username) {
              setCredentialSlip(slip);
              setCopiedSlip(false);
            }
            return slip;
          }}
        />
      )}
      {extendedEditTarget && (
        <ExtendedMemberForm
          mode="edit-profile"
          existingMember={extendedEditTarget.member}
          initialProfile={extendedEditTarget.profile}
          allMembers={activeRegistryMembers}
          departments={departments}
          onClose={() => setExtendedEditTarget(null)}
          onNotify={onNotify}
          onSaveProfile={async (profile) => {
            try {
              await saveExtendedProfile(extendedEditTarget.member.id, profile);
              onNotify(`የ${extendedEditTarget.member.fullName} ዝርዝር 5-ደረጃ መረጃ ተቀምጧል!`);
              return true;
            } catch (err) {
              const msg =
                err instanceof Error ? err.message : 'ዝርዝር መረጃውን ማስቀመጥ አልተቻለም።';
              onNotify(msg, true);
              return false;
            }
          }}
        />
      )}

      {/* BATCH 2 MODAL 1: APPLICATION FORM OPTIONS */}
      {showAppOptions && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-md flex items-center justify-center p-4">
          <div className="w-full max-w-md glass-panel rounded-[26px] border border-white/20 p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-white/12 pb-3">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <UserPlus className="w-4 h-4 text-[#8ef0d6]" />
                የማመልከቻ ቅጽ አማራጮች
              </h3>
              <button
                type="button"
                onClick={() => setShowAppOptions(false)}
                className="p-1.5 rounded-lg hover:bg-white/10 text-white/70 cursor-pointer"
                aria-label="ዝጋ"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-2.5">
              <button
                type="button"
                onClick={() => {
                  setShowAppOptions(false);
                  setShowExtendedCreate(true);
                }}
                className="w-full py-3 px-4 rounded-xl spatial-mint-btn text-xs font-bold flex items-center justify-center gap-2 cursor-pointer"
              >
                <UserPlus className="w-4 h-4" />
                አባል መዝግብ (5-ደረጃ ቅጽ)
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowAppOptions(false);
                  setPrintableFormType('member');
                }}
                className="w-full py-3 px-4 rounded-xl bg-white/10 hover:bg-white/16 border border-white/18 text-white text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer"
              >
                <Printer className="w-4 h-4 text-[#8ef0d6]" />
                የአባልነት ቅጽ ያትሙ (ባዶ A4)
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowAppOptions(false);
                  setPrintableFormType('child');
                }}
                className="w-full py-3 px-4 rounded-xl bg-white/10 hover:bg-white/16 border border-white/18 text-white text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer"
              >
                <Printer className="w-4 h-4 text-[#8ef0d6]" />
                የሕፃን ቅጽ ያትሙ (ባዶ A4)
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowAppOptions(false);
                  setShowShareLinkModal(true);
                }}
                className="w-full py-3 px-4 rounded-xl bg-[#3cc4b4]/20 hover:bg-[#3cc4b4]/30 border border-[#7ee8d0]/40 text-[#8ef0d6] text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer"
              >
                <Share2 className="w-4 h-4" />
                የቅጽ አገናኝ ይፍጠሩ እና ያጋሩ
              </button>
            </div>
          </div>
        </div>
      )}

      {/* BATCH 2 MODAL 2: PRINTABLE BLANK FORMS (MEMBER / CHILD) */}
      {printableFormType && (
        <PrintableMembershipForms
          formType={printableFormType}
          onClose={() => setPrintableFormType(null)}
        />
      )}

      {/* BATCH 2 MODAL 3: SHAREABLE PUBLIC APPLICATION LINK */}
      {showShareLinkModal && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-md flex items-center justify-center p-4">
          <div className="w-full max-w-md glass-panel rounded-[26px] border border-white/20 p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-white/12 pb-3">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <Link2 className="w-4 h-4 text-[#8ef0d6]" />
                የማመልከቻ ቅጽ አገናኝ
              </h3>
              <button
                type="button"
                onClick={() => setShowShareLinkModal(false)}
                className="p-1.5 rounded-lg hover:bg-white/10 text-white/70 cursor-pointer"
                aria-label="ዝጋ"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-white/72 leading-relaxed">
              አዲስ አመልካቾች በስልካቸው እንዲሞሉ ይህን አገናኝ ያጋሩ። የላኩት ማመልከቻ በቀጥታ «የማመልከቻ ጥያቄ» ውስጥ ይደርሳል።
            </p>
            <div className="flex items-center gap-2">
              <input
                type="text"
                readOnly
                value={shareableApplyUrl}
                className="flex-1 min-w-0 px-3 py-2.5 rounded-xl ecms-input text-xs font-mono-num"
              />
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(shareableApplyUrl);
                  setCopiedAppLink(true);
                  onNotify('የማመልከቻ ቅጽ አገናኝ ተቀድቷል!');
                  setTimeout(() => setCopiedAppLink(false), 2000);
                }}
                className="px-3.5 py-2.5 rounded-xl spatial-mint-btn text-xs font-bold inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
              >
                {copiedAppLink ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                {copiedAppLink ? 'ተቀድቷል' : 'ቅዳ'}
              </button>
            </div>
            <div className="grid grid-cols-3 gap-2 pt-1">
              <a
                href={`mailto:?subject=${encodeURIComponent('የቦሌ አጥቢያ የአባልነት ማመልከቻ ቅጽ')}&body=${encodeURIComponent(`እባክዎ የአባልነት ማመልከቻ ቅጹን በዚህ አገናኝ ይሙሉ፡\n${shareableApplyUrl}`)}`}
                className="py-2.5 rounded-xl bg-white/10 hover:bg-white/16 border border-white/15 text-xs font-semibold text-white flex items-center justify-center gap-1.5"
              >
                <Mail className="w-3.5 h-3.5 text-[#8ef0d6]" />
                ኢሜይል
              </a>
              <a
                href={`https://t.me/share/url?url=${encodeURIComponent(shareableApplyUrl)}&text=${encodeURIComponent('የቦሌ አጥቢያ የአባልነት ማመልከቻ ቅጽ')}`}
                target="_blank"
                rel="noopener noreferrer"
                className="py-2.5 rounded-xl bg-sky-500/20 hover:bg-sky-500/30 border border-sky-300/30 text-xs font-semibold text-sky-100 flex items-center justify-center gap-1.5"
              >
                <MessageSquare className="w-3.5 h-3.5" />
                Telegram
              </a>
              <a
                href={`https://wa.me/?text=${encodeURIComponent(`የቦሌ አጥቢያ የአባልነት ማመልከቻ ቅጽ፡ ${shareableApplyUrl}`)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="py-2.5 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-300/30 text-xs font-semibold text-emerald-100 flex items-center justify-center gap-1.5"
              >
                <Share2 className="w-3.5 h-3.5" />
                WhatsApp
              </a>
            </div>
          </div>
        </div>
      )}

      {/* BATCH 2 MODAL 4: APPLICATION PREVIEW */}
      {viewAppTarget && (() => {
        const parsedProf = parseAppProfileJson(viewAppTarget.profileJson);
        const deptName = viewAppTarget.deptId
          ? departments.find((d) => d.id === viewAppTarget.deptId)?.name || viewAppTarget.deptId
          : '-';
        return (
          <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-md flex items-center justify-center p-4 overflow-y-auto">
            <div className="w-full max-w-lg glass-panel rounded-[26px] border border-white/20 p-6 space-y-4 my-4">
              <div className="flex items-center justify-between border-b border-white/12 pb-3">
                <div>
                  <h3 className="text-sm font-bold text-white">{viewAppTarget.fullName}</h3>
                  <p className="text-[11px] text-white/65">
                    የማመልከቻ ዝርዝር · {formatTimestamp(viewAppTarget.createdAt)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setViewAppTarget(null)}
                  className="p-1.5 rounded-lg hover:bg-white/10 text-white/70 cursor-pointer"
                  aria-label="ዝጋ"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="grid grid-cols-2 gap-3 text-xs bg-white/[0.04] rounded-2xl p-4 border border-white/10">
                <div>
                  <p className="text-[10px] text-white/55">ስልክ</p>
                  <p className="font-semibold text-white font-mono-num">{viewAppTarget.phone}</p>
                </div>
                <div>
                  <p className="text-[10px] text-white/55">ጾታ</p>
                  <p className="font-semibold text-white">{viewAppTarget.gender || parsedProf?.gender || '-'}</p>
                </div>
                <div>
                  <p className="text-[10px] text-white/55">ኢሜይል</p>
                  <p className="font-semibold text-white truncate">{viewAppTarget.email || parsedProf?.email || '-'}</p>
                </div>
                <div>
                  <p className="text-[10px] text-white/55">ቀጠና</p>
                  <p className="font-semibold text-white">{viewAppTarget.zone || '-'}</p>
                </div>
                <div className="col-span-2">
                  <p className="text-[10px] text-white/55">አድራሻ</p>
                  <p className="font-semibold text-white">{viewAppTarget.address || '-'}</p>
                </div>
                <div>
                  <p className="text-[10px] text-white/55">ቤተሰብ</p>
                  <p className="font-semibold text-white">{viewAppTarget.householdName || '-'}</p>
                </div>
                <div>
                  <p className="text-[10px] text-white/55">የአገልግሎት ምርጫ</p>
                  <p className="font-semibold text-white">{deptName}</p>
                </div>
                {parsedProf?.birthDate && (
                  <div>
                    <p className="text-[10px] text-white/55">የትውልድ ቀን</p>
                    <p className="font-semibold text-white">{parsedProf.birthDate}</p>
                  </div>
                )}
                {parsedProf?.maritalStatus && (
                  <div>
                    <p className="text-[10px] text-white/55">የጋብቻ ሁኔታ</p>
                    <p className="font-semibold text-white">{parsedProf.maritalStatus}</p>
                  </div>
                )}
                {parsedProf?.employmentStatus && (
                  <div className="col-span-2">
                    <p className="text-[10px] text-white/55">ስራ / ሙያ</p>
                    <p className="font-semibold text-white">
                      {parsedProf.employmentStatus}
                      {parsedProf.profession ? ` — ${parsedProf.profession}` : ''}
                    </p>
                  </div>
                )}
                {parsedProf?.emergencyName && (
                  <div className="col-span-2">
                    <p className="text-[10px] text-white/55">የአደጋ ጊዜ ተጠሪ</p>
                    <p className="font-semibold text-white">
                      {parsedProf.emergencyName} {parsedProf.emergencyPhone ? `(${parsedProf.emergencyPhone})` : ''}
                    </p>
                  </div>
                )}
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                {onDeleteApplication ? (
                  <button
                    type="button"
                    onClick={async () => {
                      await onDeleteApplication(viewAppTarget.id);
                      setViewAppTarget(null);
                    }}
                    className="px-3 py-2 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-300/30 text-rose-200 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    አጥፋ
                  </button>
                ) : <span />}
                <div className="flex items-center gap-2">
                  {viewAppTarget.status === 'pending' && onDecideApplication && (
                    <button
                      type="button"
                      onClick={async () => {
                        await onDecideApplication(viewAppTarget, 'rejected');
                        setViewAppTarget(null);
                      }}
                      className="px-3.5 py-2 rounded-xl bg-rose-500/20 border border-rose-300/30 text-rose-200 text-xs font-semibold cursor-pointer"
                    >
                      ውድቅ አድርግ
                    </button>
                  )}
                  {viewAppTarget.status === 'pending' && (
                    <button
                      type="button"
                      onClick={() => {
                        const target = viewAppTarget;
                        setViewAppTarget(null);
                        setApprovingApp(target);
                      }}
                      className="px-4 py-2 rounded-xl spatial-mint-btn text-xs font-bold cursor-pointer"
                    >
                      አጽድቅ እና መዝግብ
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* BATCH 2 MODAL 5: APPROVE APPLICATION -> 5-STEP REGISTRATION WIZARD */}
      {approvingApp && (
        <ExtendedMemberForm
          mode="create"
          initialCore={{
            fullName: approvingApp.fullName,
            phone: approvingApp.phone,
            zone: approvingApp.zone || BOLE_ZONES[0],
            address: approvingApp.address || '',
            householdName: approvingApp.householdName || '',
            hasSmartphone: approvingApp.hasSmartphone ?? true,
            spiritualStage: approvingApp.spiritualStage || 'አዲስ አማኝ',
            deptId: (approvingApp.deptId as DeptId | '') || '',
          }}
          initialProfile={parseAppProfileJson(approvingApp.profileJson) as MemberExtendedProfile | null}
          allMembers={activeRegistryMembers}
          departments={departments}
          onClose={() => setApprovingApp(null)}
          onNotify={onNotify}
          onCreateSubmit={async ({ core, extended }) => {
            const slip = await onRegisterOfficeMember({
              ...core,
              extendedProfile: extended,
            });
            if (slip) {
              if (onDecideApplication) {
                await onDecideApplication(approvingApp, 'approved');
              }
              setApprovingApp(null);
              if (slip.username) {
                setCredentialSlip(slip);
                setCopiedSlip(false);
              }
            }
            return slip;
          }}
        />
      )}

      {/* BATCH 2 MODAL 6: BULK CSV IMPORT */}
      {showImportModal && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-md flex items-center justify-center p-4 overflow-y-auto">
          <div className="w-full max-w-2xl glass-panel rounded-[26px] border border-white/20 p-6 space-y-4 my-4">
            <div className="flex items-center justify-between border-b border-white/12 pb-3">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <Upload className="w-4 h-4 text-[#8ef0d6]" />
                አባላትን በጅምላ አስገባ (CSV)
              </h3>
              <button
                type="button"
                onClick={() => {
                  if (!importingCsv) setShowImportModal(false);
                }}
                className="p-1.5 rounded-lg hover:bg-white/10 text-white/70 cursor-pointer"
                aria-label="ዝጋ"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-white/72 leading-relaxed">
              የCSV ፋይልዎ እነዚህን ዓምዶች መያዝ አለበት፡ <span className="font-mono-num text-[#8ef0d6]">FullName, Phone, Zone, Address, Household</span>። በጅምላ የሚገቡ አባላት «ስማርት ስልክ የሌላቸው» ሆነው ይመዘገባሉ፤ በኋላ መግቢያ መስጠት ይችላሉ።
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleDownloadSampleCsv}
                className="px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/16 border border-white/18 text-xs font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 text-[#8ef0d6]" />
                የናሙና CSV አውርድ
              </button>
              <label className="px-3.5 py-2 rounded-xl bg-[#3cc4b4]/20 hover:bg-[#3cc4b4]/30 border border-[#7ee8d0]/40 text-xs font-semibold text-[#8ef0d6] inline-flex items-center gap-1.5 cursor-pointer">
                <Upload className="w-3.5 h-3.5" />
                CSV ፋይል ምረጥ
                <input
                  type="file"
                  accept=".csv,text/csv"
                  onChange={handleCsvFileChange}
                  className="hidden"
                />
              </label>
            </div>
            {importRows.length > 0 && (
              <div className="space-y-2">
                <p className="text-xs font-semibold text-[#8ef0d6]">
                  ለማስገባት የተዘጋጁ ({importRows.length}) አባላት ቅድመ እይታ፡
                </p>
                <div className="max-h-56 overflow-y-auto rounded-xl border border-white/12">
                  <table className="w-full text-left text-[11px]">
                    <thead className="bg-white/10 text-white/75">
                      <tr>
                        <th className="px-3 py-2">ሙሉ ስም</th>
                        <th className="px-3 py-2">ስልክ</th>
                        <th className="px-3 py-2">ቀጠና</th>
                        <th className="px-3 py-2">ቤተሰብ</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/10 text-white/85">
                      {importRows.map((r, i) => (
                        <tr key={`${r.phone}-${i}`}>
                          <td className="px-3 py-1.5">{r.fullName}</td>
                          <td className="px-3 py-1.5 font-mono-num">{r.phone}</td>
                          <td className="px-3 py-1.5">{r.zone}</td>
                          <td className="px-3 py-1.5">{r.householdName || '-'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={importingCsv}
                onClick={() => setShowImportModal(false)}
                className="px-4 py-2 rounded-xl border border-white/20 text-xs text-white/80 cursor-pointer"
              >
                ተው
              </button>
              <button
                type="button"
                disabled={importingCsv || importRows.length === 0}
                onClick={handleBulkImportCsv}
                className="px-4 py-2 rounded-xl spatial-mint-btn text-xs font-bold disabled:opacity-50 cursor-pointer"
              >
                {importingCsv ? 'በማስገባት ላይ...' : `${importRows.length} አባላትን አስገባ`}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* BATCH 2 MODAL 7: EXPORT MODAL (EXCEL / PDF / CSV / WORD) */}
      {showExportModal && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-md flex items-center justify-center p-4">
          <div className="w-full max-w-md glass-panel rounded-[26px] border border-white/20 p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-white/12 pb-3">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <Download className="w-4 h-4 text-[#8ef0d6]" />
                የአባላት መረጃ አስወጣ
              </h3>
              <button
                type="button"
                onClick={() => setShowExportModal(false)}
                className="p-1.5 rounded-lg hover:bg-white/10 text-white/70 cursor-pointer"
                aria-label="ዝጋ"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-3">
              <div>
                <label className="block text-[11px] font-semibold text-white/75 mb-1">የፋይል አይነት</label>
                <select
                  value={exportFormat}
                  onChange={(e) => setExportFormat(e.target.value as 'excel' | 'pdf' | 'csv' | 'word')}
                  className="w-full px-3 py-2.5 rounded-xl ecms-input text-xs"
                >
                  <option value="excel">Excel (.xls — የአማርኛ ፊደል ድጋፍ)</option>
                  <option value="pdf">PDF (A4 ማተሚያ / Save as PDF)</option>
                  <option value="csv">CSV (.csv)</option>
                  <option value="word">Word (.doc)</option>
                </select>
              </div>
              {(exportFormat === 'pdf' || exportFormat === 'word') && (
                <div>
                  <label className="block text-[11px] font-semibold text-white/75 mb-1">የገጽ አቀማመጥ</label>
                  <select
                    value={exportOrientation}
                    onChange={(e) => setExportOrientation(e.target.value as 'landscape' | 'portrait')}
                    className="w-full px-3 py-2.5 rounded-xl ecms-input text-xs"
                  >
                    <option value="landscape">በአግድም (Landscape)</option>
                    <option value="portrait">በቁም (Portrait)</option>
                  </select>
                </div>
              )}
              <p className="text-[11px] text-white/62">
                አሁን በተመረጠው ማጣሪያ ({filteredMembers.length} አባላት) እና በ«ዕይታ» የተመረጡ ዓምዶች ይካተታሉ።
              </p>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowExportModal(false)}
                className="px-4 py-2 rounded-xl border border-white/20 text-xs text-white/80 cursor-pointer"
              >
                ተው
              </button>
              <button
                type="button"
                onClick={handleRunExport}
                className="px-4 py-2 rounded-xl spatial-mint-btn text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                አውርድ / አትም
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
