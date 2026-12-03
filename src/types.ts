export type DeptId = 'choir' | 'youth' | 'deacons' | 'children';
export type DeptStatusValue = 'none' | 'pending' | 'approved';
export type PortalRoute = 'member' | 'pastor' | 'leader' | 'finance' | 'membership-admin' | 'all-admin';
export type LanguageMode = 'am' | 'en';

export type DeptStatusMap = Record<DeptId, DeptStatusValue>;
export type AbsencesMap = Record<DeptId, number>;

export interface AdminRoleDoc {
  uid: string;
  email: string;
  role: 'pastor' | 'finance' | 'membership' | 'leader';
  deptId?: string;
  displayName?: string;
  createdAt?: unknown;
}

export interface ChurchConfig {
  pastorEmails: string[];
  financeEmails: string[];
  membershipEmails: string[];
  updatedAt?: unknown;
}

export interface ChurchStats {
  memberCount: number;
  departmentCount: number;
  prayerCount: number;
  attendanceCount: number;
  verifiedReceiptsCount: number;
  updatedAt?: unknown;
}

export interface MemberLoginDoc {
  memberId: string;
  username: string;
  badgeCode: string;
  active: boolean;
  issuedByUid: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface MemberSession {
  memberId: string;
  username: string;
  badgeCode: string;
  loginKey: string;
}

export interface PastorPost {
  title: string;
  verse: string;
  body: string;
  weeklyProgram: string;
  specialProgram: string;
  announcement: string;
  prayer: string;
  updatedBy: string;
  updatedAt?: unknown;
}

export interface Department {
  id: DeptId;
  name: string;
  leader: string;
  description?: string;
  schedule?: string;
  updatedAt?: unknown;
}

export interface DepartmentSecret {
  deptId: DeptId;
  leaderEmail: string;
  accessCode: string;
  updatedAt?: unknown;
}

export interface DepartmentMessage {
  id: string;
  deptId: DeptId;
  title: string;
  eventTime?: string;
  body: string;
  authorUid: string;
  authorName: string;
  createdAt?: unknown;
}

export interface Member {
  id: string;
  badgeCode: string;
  ownerUid: string;
  fullName: string;
  phone: string;
  address: string;
  photoUrl?: string;
  username?: string;
  active?: boolean;
  hasCredentials?: boolean;
  registrationType: 'Office (ጽህፈት ቤት)' | 'Online' | 'Offline (ጽህፈት ቤት)';
  deptStatus: DeptStatusMap;
  absences: AbsencesMap;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface DirectMessage {
  id: string;
  memberId: string;
  senderUid: string;
  senderName: string;
  text: string;
  read: boolean;
  createdAt?: unknown;
}

export interface PrayerRequest {
  id: string;
  authorUid: string;
  sender: string;
  isAnonymous: boolean;
  memberDepts: DeptId[];
  text: string;
  visibility: 'public' | 'pastor';
  amenCount: number;
  prayed: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface TitheReceipt {
  id: string;
  ownerUid: string;
  memberId: string;
  memberName: string;
  phone: string;
  method: 'CBE Mobile' | 'Telebirr' | 'Bank Transfer';
  type: 'አስራት (Tithe)' | 'መባ (Offering)' | 'የህንፃ ግንባታ';
  amount: number;
  ref: string;
  status: 'pending' | 'verified' | 'flagged';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AttendanceRecord {
  id: string;
  deptId: DeptId;
  eventName: string;
  eventDate: string;
  presentCount: number;
  absentCount: number;
  recordedByUid: string;
  createdAt?: unknown;
}

export const BOOTSTRAPPED_ADMIN_EMAILS = [
  'alemuteshaletaye@gmail.com',
  'teshaletayealemu@gmail.com',
];

export const ALL_DEPT_IDS: DeptId[] = ['choir', 'youth', 'deacons', 'children'];

export const EMPTY_DEPT_STATUS: DeptStatusMap = {
  choir: 'none',
  youth: 'none',
  deacons: 'none',
  children: 'none',
};

export const ZERO_ABSENCES: AbsencesMap = {
  choir: 0,
  youth: 0,
  deacons: 0,
  children: 0,
};

export const DEFAULT_CHURCH_STATS: ChurchStats = {
  memberCount: 0,
  departmentCount: 4,
  prayerCount: 0,
  attendanceCount: 0,
  verifiedReceiptsCount: 0,
};

export const DEFAULT_PASTOR_POST: PastorPost = {
  title: 'በጸሎት እና በአንድነት የምንጸናበት ወቅት',
  verse: '1ኛ ቆሮንቶስ 16፡13 — በእምነት ጸንታችሁ ቁሙ፤ ጎልምሱ፤ ጠንክሩ።',
  body: 'የተወደዳችሁ የቦሌ አጥብያ ቅዱሳን፣ በዚህ ሳምንት በየቤታችን እና በየህብረታችን በአንድ ልብ ሆነን ስለ ቤተክርስቲያናችን መንፈሳዊ መነቃቃት እና ስለ ሀገራችን ሰላም እንድንጸልይ አሳስባለሁ። አርብ ምሽት 11፡30 ላይ በዋናው አዳራሽ ልዩ የጸሎት ጊዜ ይኖረናል።',
  weeklyProgram: 'ረቡዕ 11:30 የቃል ጥናት · አርብ 11:30 የጸሎት ጊዜ · እሁድ 2:30 ዋናው አምልኮ',
  specialProgram: 'የወሩ መጨረሻ ቅዳሜ ከጠዋቱ 3:00 ጀምሮ ልዩ የአገልጋዮች እና የቤተሰብ ኮንፈረንስ',
  announcement: 'እሁድ ጠዋት 2:30 ጀምሮ የጌታ እራት ስርዓት ስለሚኖር ሁላችንም በሰዓቱ እንገኝ።',
  prayer: 'ለአዲስ አማኞች መጽናት እና ለወጣቶች መንፈሳዊ እድገት እንጸልይ።',
  updatedBy: 'system',
};

export const DEFAULT_DEPARTMENTS: Department[] = [
  {
    id: 'choir',
    name: 'የመዘምራን አገልግሎት',
    leader: 'ወንድም ዳንኤል ግርማ',
    description: 'የዝማሬ እና የአምልኮ አገልግሎት ህብረት',
    schedule: 'ሐሙስ 11:30 · ቅዳሜ 8:00',
  },
  {
    id: 'youth',
    name: 'የወጣቶች ህብረት',
    leader: 'ወንድም ሳሙኤል አበበ',
    description: 'የወጣቶች መንፈሳዊ እድገት፣ የቃል ጥናት እና ህብረት',
    schedule: 'ቅዳሜ 10:00',
  },
  {
    id: 'deacons',
    name: 'የዲያቆናት ህብረት',
    leader: 'ዲያቆን ዮሐንስ ተስፋዬ',
    description: 'የቤተክርስቲያን እንግዳ አቀባበል፣ ስርዓት እና እረኝነት አገልግሎት',
    schedule: 'ማክሰኞ 11:30',
  },
  {
    id: 'children',
    name: 'የህፃናት አገልግሎት',
    leader: 'እህት ሰላማዊት ታደሰ',
    description: 'የህፃናት የመጽሐፍ ቅዱስ ትምህርት እና ክብካቤ',
    schedule: 'እሁድ 2:30',
  },
];

export const DEFAULT_DEPARTMENT_SECRETS: Record<DeptId, DepartmentSecret> = {
  choir: { deptId: 'choir', leaderEmail: 'choir@bolefgbc.org', accessCode: 'CH-101' },
  youth: { deptId: 'youth', leaderEmail: 'youth@bolefgbc.org', accessCode: 'YT-202' },
  deacons: { deptId: 'deacons', leaderEmail: 'deacons@bolefgbc.org', accessCode: 'DC-303' },
  children: { deptId: 'children', leaderEmail: 'children@bolefgbc.org', accessCode: 'KD-404' },
};

// Blueprint-synchronized validation constants
export const VALIDATION_LIMITS = {
  fullNameMax: 120,
  phoneMax: 24,
  addressMax: 160,
  usernameMax: 32,
  photoUrlMax: 250000,
  prayerTextMax: 1200,
  directMsgMax: 1500,
  deptMsgTitleMax: 160,
  deptMsgBodyMax: 2000,
  refPattern: /^[A-Z0-9_-]{4,40}$/,
};

export function formatTimestamp(ts: unknown): string {
  if (!ts) return 'አሁን';
  try {
    if (
      typeof ts === 'object' &&
      ts !== null &&
      'toDate' in ts &&
      typeof (ts as { toDate: () => Date }).toDate === 'function'
    ) {
      const d = (ts as { toDate: () => Date }).toDate();
      return d.toLocaleDateString('am-ET', {
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
    }
    if (typeof ts === 'number') {
      return new Date(ts).toLocaleDateString('am-ET', { month: 'short', day: 'numeric' });
    }
  } catch {
    return 'አሁን';
  }
  return 'አሁን';
}
