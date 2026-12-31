export type DeptId =
  | 'children'
  | 'youth'
  | 'fathers'
  | 'mothers'
  | 'prayer'
  | 'choir'
  | 'worship_choir'
  | 'bible_study'
  | 'discipleship'
  | 'salvation';

export type MinistryCategory = 'fellowship' | 'education';
export type DeptStatusValue = 'none' | 'pending' | 'approved';
export type PortalRoute = 'member' | 'pastor' | 'leader' | 'finance' | 'membership-admin' | 'all-admin';
export type LanguageMode = 'am' | 'en';
export type AmbianceTheme = 'morning' | 'evening' | 'crisp';
export type CareStatus = 'none' | 'illness' | 'bereavement' | 'new_birth' | 'wedding' | 'follow_up';

export type DeptStatusMap = Partial<Record<DeptId, DeptStatusValue>>;
export type AbsencesMap = Partial<Record<DeptId, number>>;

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
  smartphoneCount?: number;
  nonSmartphoneCount?: number;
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
  bibleReading?: string;
  urgentAnnouncement?: string;
  dailyPrayerCount?: number;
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
  englishName?: string;
  category: MinistryCategory;
  leader: string;
  description?: string;
  schedule?: string;
  updatedAt?: unknown;
}

export interface DepartmentSecret {
  deptId: DeptId;
  leaderEmail: string;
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

export interface DepartmentRosterEntry {
  memberId: string;
  deptId: DeptId;
  fullName: string;
  status: DeptStatusValue;
  absences: number;
  presentCount?: number;
  lastStatus?: 'present' | 'absent';
  lastAttendedDate?: string;
  updatedAt?: unknown;
}

export type SpiritualStage = 'አዲስ አማኝ' | 'የድህነት ትምህርት' | 'ደቀ መዝሙር' | 'አገልጋይ';

export type EventCategory =
  | 'አምልኮ (Worship)'
  | 'ጸሎት (Prayer)'
  | 'ትምህርት (Teaching)'
  | 'ኮንፈረንስ (Conference)'
  | 'ህብረት (Fellowship)';

export interface ChurchEvent {
  id: string;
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
  rsvpCount: number;
  declinedCount?: number;
  createdByUid?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface NameCorrectionRequest {
  id: string;
  memberId: string;
  requesterUid: string;
  currentFullName: string;
  requestedFullName: string;
  reason?: string;
  status: 'pending' | 'approved' | 'rejected';
  reviewedByEmail?: string;
  reviewNote?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PasswordResetRequest {
  id: string;
  fullName: string;
  identifier: string;
  phone: string;
  note?: string;
  status: 'pending' | 'resolved' | 'dismissed';
  reviewedByEmail?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface WorshipSong {
  id: string;
  title: string;
  artist: string;
  audioUrl: string;
  note?: string;
  isActive: boolean;
  createdByUid?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface MemberApplication {
  id: string;
  fullName: string;
  gender?: 'ወንድ' | 'ሴት' | '';
  phone: string;
  email?: string;
  zone?: string;
  address?: string;
  householdName?: string;
  hasSmartphone?: boolean;
  baptized?: boolean;
  spiritualStage?: SpiritualStage;
  deptId?: string;
  status: 'pending' | 'approved' | 'rejected';
  reviewedByEmail?: string;
  reviewNote?: string;
  profileJson?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface MessageTemplate {
  id: string;
  title: string;
  body: string;
  category?: string;
  createdByUid: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface BroadcastLog {
  id: string;
  subject: string;
  body: string;
  channel: 'in_app' | 'department' | 'share_link' | 'negarit_sms';
  status: 'sent' | 'draft' | 'scheduled';
  recipientType: 'members' | 'departments' | 'partners' | 'mixed';
  recipientCount: number;
  recipientSummary: string;
  recipientIdsJson?: string;
  scheduledFor?: string;
  sentByUid: string;
  sentByEmail?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export const CHURCH_OFFICIAL_NAME = 'ኢትዮጵያ ሙሉ ወንጌል አማኞች የቦሌ አጥቢያ';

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
  mustChangePassword?: boolean;
  migratedFromId?: string;
  hasSmartphone?: boolean;
  zone?: string;
  householdName?: string;
  careStatus?: CareStatus;
  pastoralNotes?: string;
  baptized?: boolean;
  spiritualStage?: SpiritualStage;
  registrationType: 'Office (ጽህፈት ቤት)' | 'Online' | 'Offline (ጽህፈት ቤት)';
  deptStatus: DeptStatusMap;
  absences: AbsencesMap;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface EducationEntry {
  level: string;
  fieldOfStudy: string;
}

export interface ChildEntry {
  fullName: string;
  gender: 'ወንድ' | 'ሴት' | '';
  birthDate: string;
  note: string;
}

export interface MemberExtendedProfile {
  memberId: string;
  // Step 1: Personal, Contact, Address & Emergency Contact
  title?: string;
  firstName?: string;
  fatherName?: string;
  grandfatherName?: string;
  gender?: 'ወንድ' | 'ሴት' | '';
  nationality?: string;
  motherFirstName?: string;
  motherFatherName?: string;
  motherGrandfatherName?: string;
  birthCountry?: string;
  birthRegion?: string;
  birthZone?: string;
  birthCity?: string;
  birthDate?: string;
  idType?: string;
  idNumber?: string;
  idPhotoUrl?: string;
  languages?: string[];
  hasPersonalPhone?: boolean;
  officePhone?: string;
  email?: string;
  poBox?: string;
  socialMedia?: string;
  resCountry?: string;
  resRegion?: string;
  resSubCity?: string;
  resWoreda?: string;
  resKebele?: string;
  resHouseNumber?: string;
  resLandmark?: string;
  emergencyName?: string;
  emergencyFatherName?: string;
  emergencyGrandfatherName?: string;
  emergencyPhone?: string;
  emergencyRelation?: string;
  emergencyCountry?: string;
  emergencyRegion?: string;
  emergencyZone?: string;
  emergencyCity?: string;
  // Step 2: Education & Employment
  educationJson?: string;
  employmentStatus?: string;
  profession?: string;
  workplace?: string;
  monthlyIncome?: string;
  sideJob?: string;
  // Step 3: Marital Status & Children
  maritalStatus?: string;
  marriageDate?: string;
  marriageType?: string;
  spouseIsBeliever?: boolean;
  spouseSameChurch?: boolean;
  spouseChurchName?: string;
  spouseFirstName?: string;
  spouseFatherName?: string;
  spouseGrandfatherName?: string;
  spousePhone?: string;
  spouseBirthDate?: string;
  spouseMotherFirstName?: string;
  spouseMotherFatherName?: string;
  spouseMotherGrandfatherName?: string;
  spouseOccupation?: string;
  spouseWorkplace?: string;
  hasChildren?: boolean;
  childrenJson?: string;
  // Step 4: Previous Church Info
  isTransfer?: boolean;
  prevChurchName?: string;
  prevChurchLeftDate?: string;
  prevRefTitle?: string;
  prevRefFullName?: string;
  prevRefPhone?: string;
  prevLeaveReason?: string;
  prevLeaveReasonOther?: string;
  prevTransferLetterNote?: string;
  // Step 5: Current Involvement & Serving Interests
  previousFaith?: string;
  salvationDate?: string;
  baptizedChurch?: string;
  baptismDate?: string;
  membershipDate?: string;
  inHomeFellowship?: boolean;
  homeFellowshipType?: string;
  homeFellowshipLeader?: string;
  homeFellowshipJoinDate?: string;
  currentMinistry?: string;
  currentMinistryStartDate?: string;
  currentMinistryRole?: string;
  talentsAndGifts?: string;
  servingInterests?: string[];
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
  sentToPastor?: boolean;
  presentNames?: string;
  absentNames?: string;
  leaderNote?: string;
  pastorSeen?: boolean;
  recordedByUid: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface MinistryReport {
  id: string;
  deptId: DeptId;
  deptName: string;
  leaderName: string;
  submittedByUid: string;
  title: string;
  summary: string;
  attendanceAvg: number;
  needs?: string;
  acknowledged: boolean;
  pastorNote?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type AssetCondition = 'አዲስ (New)' | 'ጥሩ (Good)' | 'ጥገና ይፈልጋል (Needs Repair)';

export interface ChurchAsset {
  id: string;
  name: string;
  category: string;
  quantity: number;
  condition: AssetCondition;
  location: string;
  serialOrTag?: string;
  recordedByUid: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type ExpenseCategory =
  | 'የአገልግሎት ወጪ'
  | 'የርህራሄ እና እርዳታ (Charity)'
  | 'የህንፃ እና ጥገና'
  | 'የቢሮ እና መገልገያ'
  | 'ልዩ ወጪ';

export interface ChurchExpense {
  id: string;
  title: string;
  category: ExpenseCategory;
  amount: number;
  beneficiary: string;
  note?: string;
  status: 'pending_pastor' | 'approved' | 'rejected';
  requestedByUid: string;
  approvedByEmail?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export const BOOTSTRAPPED_ADMIN_EMAILS = [
  'alemuteshaletaye@gmail.com',
  'teshaletayealemu@gmail.com',
];

export const ALL_DEPT_IDS: DeptId[] = [
  'children',
  'youth',
  'fathers',
  'mothers',
  'prayer',
  'choir',
  'worship_choir',
  'bible_study',
  'discipleship',
  'salvation',
];

export const BOLE_ZONES: string[] = [
  'ቀጠና 1 — ቦሌ መድኃኔዓለም',
  'ቀጠና 2 — ቦሌ ሚካኤል',
  'ቀጠና 3 — ገርጂ',
  'ቀጠና 4 — ሃያ ሁለት / ጎላጎል',
  'ቀጠና 5 — ቦሌ ቡልቡላ',
  'ቀጠና 6 — ሲኤምሲ / አያት',
  'ቀጠና 7 — ጃክሮስ / ጎሮ',
];

export const CARE_STATUS_LABELS: Record<CareStatus, string> = {
  none: 'መደበኛ (Normal)',
  illness: 'ሕመም / ጤና ክትትል',
  bereavement: 'ሀዘን / ማጽናናት',
  new_birth: 'አዲስ ልደት / ምስጋና',
  wedding: 'ጋብቻ / ሠርግ',
  follow_up: 'ልዩ የእረኝነት ጉብኝት',
};

export const EMPTY_DEPT_STATUS: Record<DeptId, DeptStatusValue> = {
  children: 'none',
  youth: 'none',
  fathers: 'none',
  mothers: 'none',
  prayer: 'none',
  choir: 'none',
  worship_choir: 'none',
  bible_study: 'none',
  discipleship: 'none',
  salvation: 'none',
};

export const ZERO_ABSENCES: Record<DeptId, number> = {
  children: 0,
  youth: 0,
  fathers: 0,
  mothers: 0,
  prayer: 0,
  choir: 0,
  worship_choir: 0,
  bible_study: 0,
  discipleship: 0,
  salvation: 0,
};

export function normalizeDeptStatus(raw?: DeptStatusMap): Record<DeptId, DeptStatusValue> {
  const result: Record<DeptId, DeptStatusValue> = { ...EMPTY_DEPT_STATUS };
  if (!raw) return result;
  for (const id of ALL_DEPT_IDS) {
    const val = raw[id];
    if (val === 'approved' || val === 'pending' || val === 'none') {
      result[id] = val;
    }
  }
  return result;
}

export function normalizeAbsences(raw?: AbsencesMap): Record<DeptId, number> {
  const result: Record<DeptId, number> = { ...ZERO_ABSENCES };
  if (!raw) return result;
  for (const id of ALL_DEPT_IDS) {
    const val = Number(raw[id] || 0);
    result[id] = Number.isFinite(val) && val >= 0 ? Math.min(500, Math.floor(val)) : 0;
  }
  return result;
}

export const DEFAULT_CHURCH_STATS: ChurchStats = {
  memberCount: 0,
  departmentCount: 10,
  prayerCount: 0,
  attendanceCount: 0,
  verifiedReceiptsCount: 0,
  smartphoneCount: 0,
  nonSmartphoneCount: 0,
};

export const DEFAULT_PASTOR_POST: PastorPost = {
  title: '',
  verse: '',
  body: '',
  bibleReading: '',
  urgentAnnouncement: '',
  dailyPrayerCount: 0,
  weeklyProgram: '',
  specialProgram: '',
  announcement: '',
  prayer: '',
  updatedBy: 'none',
};

export const SAMPLE_PASTOR_POST: PastorPost = {
  title: 'በጸሎት እና በአንድነት የምንጸናበት ወቅት',
  verse: '1ኛ ቆሮንቶስ 16፡13 — በእምነት ጸንታችሁ ቁሙ፤ ጎልምሱ፤ ጠንክሩ።',
  body: 'የተወደዳችሁ የቦሌ አጥቢያ ቅዱሳን፣ በዚህ ሳምንት በየቤታችን እና በየህብረታችን በአንድ ልብ ሆነን ስለ ቤተክርስቲያናችን መንፈሳዊ መነቃቃት እና ስለ ሀገራችን ሰላም እንድንጸልይ አሳስባለሁ። አርብ ምሽት 11፡30 ላይ በዋናው አዳራሽ ልዩ የጸሎት ጊዜ ይኖረናል።',
  bibleReading: 'መዝሙረ ዳዊት 91፡1-16 እና ፊልጵስዩስ 4፡4-9 — በእግዚአብሔር ጥበቃና ሰላም መኖር',
  urgentAnnouncement:
    'አስቸኳይ ማስታወቂያ፦ እሁድ ጠዋት 2:30 ጀምሮ የጌታ እራት እና የህብረት ምስጋና ስርዓት ስለሚኖር ሁሉም ምዕመናን በሰዓቱ እንድትገኙ እናሳስባለን።',
  dailyPrayerCount: 0,
  weeklyProgram: 'ረቡዕ 11:30 የቃል ጥናት · አርብ 11:30 የጸሎት ጊዜ · እሁድ 2:30 ዋናው አምልኮ',
  specialProgram: 'የወሩ መጨረሻ ቅዳሜ ከጠዋቱ 3:00 ጀምሮ ልዩ የአገልጋዮች እና የቤተሰብ ኮንፈረንስ',
  announcement: 'የአዲስ አባላት እና የደቀ መዛሙርት ትምህርት ምዝገባ በጽህፈት ቤት እና በመተግበሪያው ተጀምሯል።',
  prayer: 'ለአዲስ አማኞች መጽናት፣ ለታመሙ ቅዱሳን ፈውስ እና ለወጣቶች መንፈሳዊ እድገት እንጸልይ።',
  updatedBy: 'sample',
};

export const DEFAULT_DEPARTMENTS: Department[] = [
  {
    id: 'children',
    name: 'የህጻናት ህብረት',
    englishName: "Children's Fellowship",
    category: 'fellowship',
    leader: 'እህት ሰላማዊት ታደሰ',
    description: 'የህጻናት የመጽሐፍ ቅዱስ ትምህርት፣ መዝሙር እና ክብካቤ',
    schedule: 'እሁድ 2:30',
  },
  {
    id: 'youth',
    name: 'የወጣቶች ህብረት',
    englishName: 'Youth Fellowship',
    category: 'fellowship',
    leader: 'ወንድም ሳሙኤል አበበ',
    description: 'የወጣቶች መንፈሳዊ እድገት፣ የቃል ጥናት እና ህብረት',
    schedule: 'ቅዳሜ 10:00',
  },
  {
    id: 'fathers',
    name: 'የአባቶች ህብረት',
    englishName: "Fathers' Fellowship",
    category: 'fellowship',
    leader: 'አቶ ታደሰ በቀለ',
    description: 'የአባቶች የጸሎት፣ የቤተሰብ መሪነት እና የእረኝነት ህብረት',
    schedule: 'ቅዳሜ 2:00',
  },
  {
    id: 'mothers',
    name: 'የእናቶች ህብረት',
    englishName: "Mothers' Fellowship",
    category: 'fellowship',
    leader: 'ወ/ሮ ትዕግሥት ገብሬ',
    description: 'የእናቶች የምልጃ ጸሎት፣ የቤተሰብ ምክር እና የርህራሄ አገልግሎት',
    schedule: 'ሐሙስ 9:00',
  },
  {
    id: 'prayer',
    name: 'የጸሎት ህብረት',
    englishName: 'Prayer Fellowship',
    category: 'fellowship',
    leader: 'ወንድም ዮናስ ከበደ',
    description: 'የምልጃ ጸሎት፣ የጾም ፕሮግራሞች እና የቤተክርስቲያን ጠባቂዎች',
    schedule: 'ማክሰኞ እና አርብ 11:30',
  },
  {
    id: 'choir',
    name: 'የዘማሪያን ህብረት',
    englishName: 'Choir / Singers Fellowship',
    category: 'fellowship',
    leader: 'ወንድም ዳንኤል ግርማ',
    description: 'የመዘምራን የዝማሬ ዝግጅት እና የአምልኮ አገልግሎት',
    schedule: 'ሐሙስ 11:30 · ቅዳሜ 8:00',
  },
  {
    id: 'worship_choir',
    name: 'የኳየር ህብረት',
    englishName: 'Worship Choir Fellowship',
    category: 'fellowship',
    leader: 'እህት ቤተልሔም አለሙ',
    description: 'የዋና አምልኮ መሪነት፣ ሙዚቃ እና የኳየር አገልግሎት',
    schedule: 'ረቡዕ 10:00 · ቅዳሜ 9:30',
  },
  {
    id: 'bible_study',
    name: 'የመጽሐፍ ቅዱስ ጥናት',
    englishName: 'Bible Study',
    category: 'education',
    leader: 'መምህር ኤፍሬም ተስፋዬ',
    description: 'ጥልቅ የመጽሐፍ ቅዱስ መጽሐፍ በመጽሐፍ ጥናት እና ውይይት',
    schedule: 'ረቡዕ 11:30',
  },
  {
    id: 'discipleship',
    name: 'የደቀ መዛሙርት ትምህርት',
    englishName: 'Discipleship Training',
    category: 'education',
    leader: 'መጋቢ ቢኒያም መኮንን',
    description: 'ለበሳል ክርስቲያናዊ ሕይወት እና ለአገልግሎት የሚያዘጋጅ ስልጠና',
    schedule: 'ቅዳሜ 8:30',
  },
  {
    id: 'salvation',
    name: 'የድህነት ትምህርት',
    englishName: 'Salvation / New Believers Class',
    category: 'education',
    leader: 'ወንድም ናሆም ጌታቸው',
    description: 'ለአዲስ አማኞች የመሠረታዊ ክርስትና እና የጥምቀት ዝግጅት ትምህርት',
    schedule: 'እሁድ 6:00',
  },
];

export const DEFAULT_DEPARTMENT_SECRETS: Record<DeptId, DepartmentSecret> = {
  children: { deptId: 'children', leaderEmail: '' },
  youth: { deptId: 'youth', leaderEmail: '' },
  fathers: { deptId: 'fathers', leaderEmail: '' },
  mothers: { deptId: 'mothers', leaderEmail: '' },
  prayer: { deptId: 'prayer', leaderEmail: '' },
  choir: { deptId: 'choir', leaderEmail: '' },
  worship_choir: { deptId: 'worship_choir', leaderEmail: '' },
  bible_study: { deptId: 'bible_study', leaderEmail: '' },
  discipleship: { deptId: 'discipleship', leaderEmail: '' },
  salvation: { deptId: 'salvation', leaderEmail: '' },
};

export const CHURCH_SOCIAL_CHANNELS = [
  { name: 'YouTube', handle: 'የቦሌ አጥቢያ ቲቪ', url: 'https://youtube.com', accent: '#DC2626' },
  { name: 'Telegram', handle: '@BoleChurchECMS', url: 'https://t.me', accent: '#0284C7' },
  { name: 'TikTok', handle: '@BoleWorship', url: 'https://tiktok.com', accent: '#0F172A' },
  { name: 'Facebook', handle: 'የቦሌ አጥቢያ ገጽ', url: 'https://facebook.com', accent: '#1B6CA8' },
];

export const SPIRITUAL_STAGES: SpiritualStage[] = [
  'አዲስ አማኝ',
  'የድህነት ትምህርት',
  'ደቀ መዝሙር',
  'አገልጋይ',
];

export const DEFAULT_CHURCH_EVENTS: ChurchEvent[] = [];

export const SAMPLE_CHURCH_EVENTS: ChurchEvent[] = [
  {
    id: 'evt_sunday_worship',
    title: 'የእሁድ ዋና የአምልኮ እና የጌታ እራት ፕሮግራም',
    category: 'አምልኮ (Worship)',
    dateLabel: 'እሁድ · ጠዋት 2:30 — 6:00',
    location: 'ዋናው አዳራሽ — ቦሌ መድኃኔዓለም',
    speaker: 'ዋና መጋቢ እና የኳየር ህብረት',
    description: 'ሁሉም ምዕመናን በሰዓቱ እንድትገኙ በፍቅር እንጋብዛለን።',
    allowRsvp: true,
    rsvpCount: 0,
    declinedCount: 0,
  },
  {
    id: 'evt_wednesday_word',
    title: 'የረቡዕ የምሽት የመጽሐፍ ቅዱስ ጥናትና የቃል ጊዜ',
    category: 'ትምህርት (Teaching)',
    dateLabel: 'ረቡዕ · ምሽት 11:30 — 1:30',
    location: 'ዋናው አዳራሽ — ቦሌ',
    speaker: 'መምህር ኤፍሬም ተስፋዬ',
    description: 'የመጽሐፍ ቅዱስ ጥናት እና የጥያቄና መልስ ጊዜ።',
    allowRsvp: true,
    rsvpCount: 0,
    declinedCount: 0,
  },
  {
    id: 'evt_friday_prayer',
    title: 'የአርብ የምልጃ ጸሎትና የመንፈሳዊ መነቃቃት ምሽት',
    category: 'ጸሎት (Prayer)',
    dateLabel: 'አርብ · ምሽት 11:30 — 2:00',
    location: 'የጸሎት ቤት አዳራሽ',
    speaker: 'ወንድም ዮናስ ከበደ',
    description: 'ለአጥቢያችን እና ለሀገራችን በአንድ ልብ የምንጸልይበት ምሽት።',
    allowRsvp: true,
    rsvpCount: 0,
    declinedCount: 0,
  },
];

// Blueprint-synchronized validation constants
export const VALIDATION_LIMITS = {
  fullNameMax: 120,
  phoneMax: 24,
  addressMax: 160,
  zoneMax: 80,
  householdMax: 120,
  pastoralNotesMax: 1000,
  usernameMax: 32,
  photoUrlMax: 250000,
  prayerTextMax: 1000,
  chatMessageMax: 500,
  directMsgMax: 1500,
  deptMsgTitleMax: 160,
  deptMsgBodyMax: 2000,
  reportTitleMax: 160,
  reportSummaryMax: 2000,
  assetNameMax: 140,
  expenseTitleMax: 160,
  eventTitleMax: 160,
  songTitleMax: 140,
  songArtistMax: 120,
  songUrlMax: 600,
  songNoteMax: 300,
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

// ================= CHURCH GROUPS MODULE (Cell Groups, Ministries, Committees) =================
export type ChurchGroupType = 'cell_group' | 'ministry' | 'committee';
export type ChurchGroupRole = 'member' | 'chairperson' | 'vice_chairperson' | 'secretary';
export type ChurchGroupMemberStatus = 'active' | 'former' | 'pending';

export interface ChurchGroup {
  id: string;
  name: string;
  type: ChurchGroupType;
  parentGroupId?: string;
  parentGroupName?: string;
  description?: string;
  memberCount: number;
  createdByUid: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ChurchGroupMember {
  id: string;
  groupId: string;
  memberId: string;
  fullName: string;
  gender?: 'ወንድ' | 'ሴት' | '';
  phone?: string;
  email?: string;
  photoUrl?: string;
  role: ChurchGroupRole;
  status: ChurchGroupMemberStatus;
  addedByUid: string;
  joinedAt?: unknown;
  updatedAt?: unknown;
}

export const CHURCH_GROUP_TYPES: {
  id: ChurchGroupType;
  title: string;
  englishLabel: string;
  description: string;
}[] = [
  {
    id: 'cell_group',
    title: 'Cell Group',
    englishLabel: 'የህዋስ / የቤት ህብረት ቡድን',
    description: 'ለህብረት፣ ለጸሎት እና ለመንፈሳዊ እድገት በየሳምንቱ የሚሰባሰቡ ትንንሽ የቤተክርስቲያን ቡድኖች።',
  },
  {
    id: 'ministry',
    title: 'Ministry',
    englishLabel: 'የአገልግሎት ክፍል',
    description: 'በአንድ ልዩ ተልዕኮ እና የአገልግሎት መስክ ላይ ያተኮሩ የቤተክርስቲያን አገልግሎት ክፍሎች።',
  },
  {
    id: 'committee',
    title: 'Committee / Leadership',
    englishLabel: 'ኮሚቴ / አመራር ቡድን',
    description: 'የቤተክርስቲያን አስተዳደር፣ የሽማግሌዎች እና ልዩ የሥራ ኮሚቴዎች።',
  },
];

export const CHURCH_GROUP_ROLES: {
  id: ChurchGroupRole;
  label: string;
  shortLabel: string;
}[] = [
  { id: 'member', label: 'አባል', shortLabel: 'MEMBER' },
  { id: 'chairperson', label: 'ሰብሳቢ', shortLabel: 'ሰብሳቢ' },
  { id: 'vice_chairperson', label: 'ምክትል ሰብሳቢ', shortLabel: 'ም/ሰብሳቢ' },
  { id: 'secretary', label: 'ጸሃፊ', shortLabel: 'ጸሃፊ' },
];

// ================= HR / STAFF & PAYROLL MODULE =================
export type HrEmploymentType =
  | 'FULL-TIME'
  | 'PART-TIME'
  | 'TEMPORARY'
  | 'CONTRACT'
  | 'VOLUNTEER';

export type HrEmployeeStatus = 'ACTIVE' | 'FORMER';

export interface HrEmployee {
  id: string;
  employeeCode: string;
  // Step 1: Personal
  title?: string;
  firstName: string;
  fatherName: string;
  grandfatherName?: string;
  fullName: string;
  gender: 'ወንድ' | 'ሴት' | '';
  birthDate?: string;
  nationality?: string;
  maritalStatus?: 'ያላገባ' | 'ያገባ' | 'የተፋታ' | 'አጋሩን በሞት የተለየ' | '';
  photoUrl?: string;
  // Step 2: Address
  phone: string;
  email?: string;
  address?: string;
  // Step 3: Job
  jobTitle: string;
  department?: string;
  hireDate: string;
  employmentType: HrEmploymentType;
  status: HrEmployeeStatus;
  // Step 4: Bank & TIN
  bankName?: string;
  bankAccount?: string;
  secondaryBankName?: string;
  secondaryBankAccount?: string;
  tinNumber?: string;
  pensionId?: string;
  // Step 5: Compensations / Payroll
  grossSalary: number;
  overtimeAllowance?: number;
  transportAllowance?: number;
  housingAllowance?: number;
  phoneAllowance?: number;
  bonusAllowance?: number;
  incomeTaxDeduction?: number;
  pensionDeduction?: number;
  providentFundDeduction?: number;
  penaltyOrLoanDeduction?: number;
  // Step 6: Emergency Contact
  emergencyTitle?: string;
  emergencyFirstName?: string;
  emergencyFatherName?: string;
  emergencyGrandfatherName?: string;
  emergencyRelationship?: string;
  emergencyPhone?: string;
  emergencyAddress?: string;
  // Audit
  createdByUid: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export const HR_EMPLOYMENT_TYPES: { id: HrEmploymentType; label: string }[] = [
  { id: 'FULL-TIME', label: 'ሙሉ ጊዜ (FULL-TIME)' },
  { id: 'PART-TIME', label: 'ትርፍ ጊዜ (PART-TIME)' },
  { id: 'CONTRACT', label: 'ኮንትራት (CONTRACT)' },
  { id: 'TEMPORARY', label: 'ጊዜያዊ (TEMPORARY)' },
  { id: 'VOLUNTEER', label: 'በጎ ፈቃደኛ (VOLUNTEER)' },
];

export function computePayrollTotals(emp: Partial<HrEmployee>): {
  gross: number;
  totalAllowances: number;
  totalDeductions: number;
  netPay: number;
} {
  const num = (v: unknown) => {
    const n = Number(v ?? 0);
    return Number.isFinite(n) && n >= 0 ? n : 0;
  };
  const gross = num(emp.grossSalary);
  const totalAllowances =
    num(emp.overtimeAllowance) +
    num(emp.transportAllowance) +
    num(emp.housingAllowance) +
    num(emp.phoneAllowance) +
    num(emp.bonusAllowance);
  const totalDeductions =
    num(emp.incomeTaxDeduction) +
    num(emp.pensionDeduction) +
    num(emp.providentFundDeduction) +
    num(emp.penaltyOrLoanDeduction);
  const netPay = gross + totalAllowances - totalDeductions;
  return { gross, totalAllowances, totalDeductions, netPay };
}

