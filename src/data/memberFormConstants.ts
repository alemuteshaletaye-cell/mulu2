import { ChildEntry, EducationEntry, MemberExtendedProfile } from '../types';

export const ETHIOPIA_REGIONS: string[] = [
  'አዲስ አበባ',
  'ኦሮሚያ',
  'አማራ',
  'ትግራይ',
  'ሲዳማ',
  'ደቡብ ኢትዮጵያ',
  'ማዕከላዊ ኢትዮጵያ',
  'ደቡብ ምዕራብ ኢትዮጵያ',
  'ሶማሌ',
  'አፋር',
  'ቤኒሻንጉል ጉሙዝ',
  'ጋምቤላ',
  'ሐረሪ',
  'ድሬዳዋ',
];

export const ADDIS_SUB_CITIES: string[] = [
  'ቦሌ',
  'የካ',
  'ለሚ ኩራ',
  'ቂርቆስ',
  'አራዳ',
  'ልደታ',
  'ንፋስ ስልክ ላፍቶ',
  'ኮልፌ ቀራኒዮ',
  'አዲስ ከተማ',
  'አቃቂ ቃሊቲ',
  'ጉለሌ',
];

export const SUB_CITY_WOREDAS: string[] = Array.from({ length: 15 }, (_, i) => `ወረዳ ${i + 1}`);

export const PERSON_TITLES: string[] = [
  'አቶ',
  'ወ/ሮ',
  'ወ/ት',
  'ወንድም',
  'እህት',
  'መጋቢ',
  'መምህር',
  'ወንጌላዊ',
  'ዶ/ር',
  'ኢ/ር',
  'ዲያቆን',
];

export const ID_TYPES: string[] = [
  'የቀበሌ / የከተማ መታወቂያ',
  'ፋይዳ (National ID)',
  'ፓስፖርት',
  'የመንጃ ፈቃድ',
  'የተማሪ መታወቂያ',
  'ሌላ',
];

export const COMMON_LANGUAGES: string[] = [
  'አማርኛ',
  'አፋን ኦሮሞ',
  'ትግርኛ',
  'ወላይትኛ',
  'ሲዳሙኛ',
  'ጉራጊኛ',
  'ሃዲይኛ',
  'ከንባትኛ',
  'ሶማሊኛ',
  'አፋርኛ',
  'እንግሊዝኛ',
  'ፈረንሳይኛ',
  'ዓረብኛ',
];

export const EDUCATION_LEVELS: string[] = [
  'ማንበብ እና መጻፍ የማይችል',
  'ማንበብ እና መጻፍ የሚችል',
  '1-6',
  '7-10',
  '11-12',
  'ቴክኒክ እና ሙያ',
  'ዲፕሎማ',
  'የመጀመሪያ ዲግሪ ተማሪ',
  'የመጀመሪያ ዲግሪ',
  'የድህረ ምረቃ ተማሪ',
  'የማስተርስ ዲግሪ',
  'የዶክትሬት ዲግሪ',
];

export const EMPLOYMENT_STATUSES: string[] = [
  'ተማሪ',
  'የመንግስት',
  'መንግስታዊ ያልሆነ',
  'የግል ድርጅት ተቀጣሪ',
  'የግል ስራ ባለቤት',
  'ስራ ፈላጊ',
  'የቤት እመቤት',
  'ጡረተኛ',
];

export const EMPLOYED_STATUS_SET = new Set<string>([
  'የመንግስት',
  'መንግስታዊ ያልሆነ',
  'የግል ድርጅት ተቀጣሪ',
  'የግል ስራ ባለቤት',
]);

export const MONTHLY_INCOME_BRACKETS: string[] = [
  'ከ 5,000 ETB በታች',
  '5,000 - 10,000 ETB',
  '10,001 - 15,000 ETB',
  '15,001 - 25,000 ETB',
  '25,001 - 35,000 ETB',
  '35,001 - 50,000 ETB',
  '50,001 - 80,000 ETB',
  'ከ 80,000 ETB በላይ',
  'መግለጽ አልፈልግም',
];

export const MARITAL_STATUSES: string[] = [
  'ያላገባ',
  'ያገባ',
  'የተፋታ',
  'የተለያየ',
  'አጋሩን በሞት የተለየ',
];

export const MARRIAGE_TYPES: string[] = [
  'በቤተክርስቲያን ቡራኬ (በቃል ኪዳን)',
  'በማዘጋጃ ቤት / ሲቪል',
  'በባህላዊ ስርዓት',
  'ሌላ',
];

export const EMERGENCY_RELATIONS: string[] = [
  'የትዳር አጋር',
  'እናት / አባት',
  'ወንድም / እህት',
  'ልጅ',
  'ዘመድ',
  'ጓደኛ',
  'ጎረቤት',
  'ሌላ',
];

export const PREV_LEAVE_REASONS: string[] = [
  'በመኖሪያ አድራሻ ለውጥ ምክንያት',
  'በስራ ቦታ ለውጥ ምክንያት',
  'በግል ጉዳይ ምክንያት',
  'ባለመግባባት ምክንያት',
  'በጋብቻ ምክንያት',
  'በትምህርት ቤት ለውጥ ምክንያት',
  'ሌሎችም',
];

export const PREVIOUS_FAITH_OPTIONS: string[] = [
  'አዲስ',
  'ኦርቶዶክስ',
  'ካቶሊክ',
  'አድቬንቲስት',
  'ሙስሊም',
  'ሌሎች ባህላዊ እምነቶች',
];

export const HOME_FELLOWSHIP_TYPES: string[] = [
  'መጽሐፍ ቅዱስ ጥናት',
  'የጸሎት ህብረት',
  'የቤተሰብ ህብረት',
  'የወጣቶች ህብረት',
  'የሴቶች/እናቶች ህብረት',
  'የአባቶች ህብረት',
  'ሌላ',
];

export interface ServingCategory {
  id: string;
  title: string;
  items: string[];
}

export const SERVING_INTEREST_CATEGORIES: ServingCategory[] = [
  {
    id: 'spiritual',
    title: 'መንፈሳዊ ዘርፍ',
    items: [
      'ጸሎት',
      'ማስተማር',
      'እረኝነት',
      'መስበክ',
      'የህጻናት አስተማሪ',
      'ወንጌል',
      'ድቁና',
      'ማማከር',
      'ጋብቻና ቤተሰብ ማማከር',
      'የመጽሐፍ ቅዱስ ጥናት አስተባባሪ',
    ],
  },
  {
    id: 'professional',
    title: 'ሙያዊ',
    items: [
      'የድምጽ ቅንጅት ባለሙያ',
      'የመብራት ባለሙያ',
      'የአዳራሽ ማስዋብ ባለሙያ',
      'የጄነሬተር ባለሙያ',
      'መስተንግዶ',
      'ጽዳት',
      'የፕሮጀክተር ባለሙያ',
      'የኤሌክትሪክ ባለሙያ',
      'የቧንቧ ጥገና ባለሙያ',
      'የግቢ ውበት አትክልት ተንከባካቢ',
      'መርሃግብር አቀናጅ',
      'አይቲ',
    ],
  },
  {
    id: 'arts',
    title: 'ስነጥበብ',
    items: [
      'ስነጽሁፍ',
      'ድራማ',
      'የህትመት አዘጋጅ',
      'የአምልኮ መሪ',
      'ዘማሪ',
      'የመዝሙር ግጥም አዘጋጅ',
      'ስዕል',
      'ኮሪግራፊ',
      'አምልኮ እና ሙዚቃ',
      'ኮየር',
      'ሙዚቃ መሳሪያ ተጫዋች',
    ],
  },
  {
    id: 'media',
    title: 'ሚዲያ',
    items: [
      'ቪዲዮ መቅረጽ',
      'ቪዲዮ እና ድምጽ አርታኢ',
      'ዳይሬክተር',
      'ድምጽ መቅረጽ',
      'ፎቶግራፈር',
    ],
  },
  {
    id: 'digital',
    title: 'ዲጂታል',
    items: [
      'የማህበራዊ ሚዲያ አስተዳዳሪ',
      'የጽሁፍ አዘጋጅ',
      'የድህረገጽ አስተዳዳሪ',
      'የኦንላይን ጽሁፍ አዘጋጅ',
      'የምስል አቀናጅ',
      'የኦንላይን አማካሪ',
      'የመረጃ ቋት አስተዳዳሪ',
    ],
  },
  {
    id: 'leadership',
    title: 'መሪነት እና አስተዳደር',
    items: [
      'ጸሃፊ',
      'የወጣቶች መሪ',
      'የበጎ ፍቃደኞች አስተባባሪ',
      'ሂሳብ ሰራተኛ',
      'የአስተዳደር ስራ',
    ],
  },
];

export const EXTENDED_PROFILE_LIMITS = {
  title: 40,
  firstName: 60,
  fatherName: 60,
  grandfatherName: 60,
  nationality: 60,
  motherFirstName: 60,
  motherFatherName: 60,
  motherGrandfatherName: 60,
  birthCountry: 60,
  birthRegion: 80,
  birthZone: 80,
  birthCity: 80,
  birthDate: 32,
  idType: 60,
  idNumber: 60,
  idPhotoUrl: 180000,
  officePhone: 24,
  email: 160,
  poBox: 40,
  socialMedia: 200,
  resCountry: 60,
  resRegion: 80,
  resSubCity: 80,
  resWoreda: 60,
  resKebele: 60,
  resHouseNumber: 40,
  resLandmark: 160,
  emergencyName: 60,
  emergencyFatherName: 60,
  emergencyGrandfatherName: 60,
  emergencyPhone: 24,
  emergencyRelation: 60,
  emergencyCountry: 60,
  emergencyRegion: 80,
  emergencyZone: 80,
  emergencyCity: 80,
  educationJson: 4000,
  employmentStatus: 80,
  profession: 120,
  workplace: 120,
  monthlyIncome: 60,
  sideJob: 160,
  maritalStatus: 60,
  marriageDate: 32,
  marriageType: 80,
  spouseChurchName: 120,
  spouseFirstName: 60,
  spouseFatherName: 60,
  spouseGrandfatherName: 60,
  spousePhone: 24,
  spouseBirthDate: 32,
  spouseMotherFirstName: 60,
  spouseMotherFatherName: 60,
  spouseMotherGrandfatherName: 60,
  spouseOccupation: 120,
  spouseWorkplace: 120,
  childrenJson: 6000,
  prevChurchName: 160,
  prevChurchLeftDate: 32,
  prevRefTitle: 40,
  prevRefFullName: 120,
  prevRefPhone: 24,
  prevLeaveReason: 120,
  prevLeaveReasonOther: 240,
  prevTransferLetterNote: 300,
  previousFaith: 80,
  salvationDate: 32,
  baptizedChurch: 160,
  baptismDate: 32,
  membershipDate: 32,
  homeFellowshipType: 120,
  homeFellowshipLeader: 120,
  homeFellowshipJoinDate: 32,
  currentMinistry: 120,
  currentMinistryStartDate: 32,
  currentMinistryRole: 80,
  talentsAndGifts: 400,
} as const;

export function parseEducationJson(raw?: string): EducationEntry[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((x) => x && typeof x === 'object')
      .map((x) => ({
        level: String(x.level || '').slice(0, 80),
        fieldOfStudy: String(x.fieldOfStudy || '').slice(0, 120),
      }));
  } catch {
    return [];
  }
}

export function parseChildrenJson(raw?: string): ChildEntry[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((x) => x && typeof x === 'object')
      .map((x) => ({
        fullName: String(x.fullName || '').slice(0, 120),
        gender: x.gender === 'ወንድ' || x.gender === 'ሴት' ? x.gender : '',
        birthDate: String(x.birthDate || '').slice(0, 32),
        note: String(x.note || '').slice(0, 160),
      }));
  } catch {
    return [];
  }
}

const cleanStr = (v: unknown, max: number): string | undefined => {
  if (typeof v !== 'string') return undefined;
  const trimmed = v.trim().slice(0, max);
  return trimmed.length > 0 ? trimmed : undefined;
};

/**
 * Guarantees outgoing MemberExtendedProfile matches firebase-blueprint.json & firestore.rules exactly.
 */
export function sanitizeExtendedProfile(
  raw: Partial<MemberExtendedProfile>,
  memberId: string
): Record<string, unknown> {
  const out: Record<string, unknown> = { memberId };

  const stringKeys = Object.keys(EXTENDED_PROFILE_LIMITS) as Array<keyof typeof EXTENDED_PROFILE_LIMITS>;
  for (const k of stringKeys) {
    const cleaned = cleanStr(raw[k], EXTENDED_PROFILE_LIMITS[k]);
    if (cleaned !== undefined) {
      out[k] = cleaned;
    }
  }

  if (raw.gender === 'ወንድ' || raw.gender === 'ሴት') {
    out.gender = raw.gender;
  }

  const boolKeys: Array<keyof MemberExtendedProfile> = [
    'hasPersonalPhone',
    'spouseIsBeliever',
    'spouseSameChurch',
    'hasChildren',
    'isTransfer',
    'inHomeFellowship',
  ];
  for (const bk of boolKeys) {
    if (typeof raw[bk] === 'boolean') {
      out[bk] = raw[bk];
    }
  }

  if (Array.isArray(raw.languages)) {
    const langs = raw.languages
      .map((l) => String(l || '').trim().slice(0, 40))
      .filter(Boolean)
      .slice(0, 15);
    if (langs.length > 0) out.languages = langs;
  }

  if (Array.isArray(raw.servingInterests)) {
    const interests = Array.from(
      new Set(
        raw.servingInterests
          .map((s) => String(s || '').trim().slice(0, 80))
          .filter(Boolean)
      )
    ).slice(0, 60);
    if (interests.length > 0) out.servingInterests = interests;
  }

  return out;
}
