import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Camera,
  Check,
  ChevronDown,
  ChevronRight,
  KeyRound,
  Mail,
  PhoneOff,
  Plus,
  RefreshCw,
  Save,
  Smartphone,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  BOLE_ZONES,
  ChildEntry,
  Department,
  DeptId,
  EducationEntry,
  Member,
  MemberExtendedProfile,
  SPIRITUAL_STAGES,
  SpiritualStage,
  VALIDATION_LIMITS,
} from '../types';
import {
  ADDIS_SUB_CITIES,
  COMMON_LANGUAGES,
  EDUCATION_LEVELS,
  EMERGENCY_RELATIONS,
  EMPLOYED_STATUS_SET,
  EMPLOYMENT_STATUSES,
  ETHIOPIA_REGIONS,
  HOME_FELLOWSHIP_TYPES,
  ID_TYPES,
  MARITAL_STATUSES,
  MARRIAGE_TYPES,
  MONTHLY_INCOME_BRACKETS,
  PERSON_TITLES,
  PREVIOUS_FAITH_OPTIONS,
  PREV_LEAVE_REASONS,
  SERVING_INTEREST_CATEGORIES,
  SUB_CITY_WOREDAS,
  parseChildrenJson,
  parseEducationJson,
} from '../data/memberFormConstants';
import { compressSquarePhoto } from '../utils/photoCompress';
import {
  generateOfficePassword,
  isValidUsername,
  normalizeUsername,
  suggestUsername,
} from '../utils/memberAuth';
import { FamilyLinkInput } from './FamilyLinkInput';
import type { IssuedCredentialSlip } from './MembershipAdminPortal';

const STEPS = [
  { num: 1, short: 'መጀመሪያ', title: 'የግል መረጃ እና አድራሻ' },
  { num: 2, short: 'ሁለተኛ', title: 'ትምህርት እና የስራ ሁኔታ' },
  { num: 3, short: 'ሦስተኛ', title: 'ጋብቻ እና ልጆች' },
  { num: 4, short: 'አራተኛ', title: 'የቀድሞ ቤ/ክ መረጃ' },
  { num: 5, short: 'አምስተኛ', title: 'ወቅታዊ ተሳትፎ እና አገልግሎት' },
] as const;

export interface ExtendedCreateSubmitPayload {
  core: {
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
  };
  extended: Partial<MemberExtendedProfile>;
}

interface ExtendedMemberFormProps {
  mode: 'create' | 'edit-profile' | 'apply';
  inline?: boolean;
  existingMember?: Member;
  initialProfile?: MemberExtendedProfile | null;
  initialCore?: {
    fullName?: string;
    phone?: string;
    zone?: string;
    address?: string;
    householdName?: string;
    hasSmartphone?: boolean;
    spiritualStage?: SpiritualStage;
    deptId?: DeptId | '';
  };
  allMembers: Member[];
  departments: Department[];
  onCreateSubmit?: (payload: ExtendedCreateSubmitPayload) => Promise<IssuedCredentialSlip | null>;
  onSaveProfile?: (profile: Partial<MemberExtendedProfile>) => Promise<boolean>;
  onApplySubmit?: (payload: ExtendedCreateSubmitPayload) => Promise<boolean>;
  onClose: () => void;
  onNotify: (msg: string, isError?: boolean) => void;
}

const inputCls =
  'w-full px-3.5 py-2.5 rounded-xl ecms-input text-base sm:text-xs transition-colors';
const labelCls = 'block text-[11px] font-semibold text-white/78 mb-1';

export const ExtendedMemberForm: React.FC<ExtendedMemberFormProps> = ({
  mode,
  inline = false,
  existingMember,
  initialProfile,
  initialCore,
  allMembers,
  departments,
  onCreateSubmit,
  onSaveProfile,
  onApplySubmit,
  onClose,
  onNotify,
}) => {
  const [step, setStep] = useState<number>(1);
  const [saving, setSaving] = useState(false);
  const [processingPhoto, setProcessingPhoto] = useState(false);
  const [processingIdPhoto, setProcessingIdPhoto] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Split existing fullName if editing without saved extended name parts
  const defaultNameParts = useMemo(() => {
    const raw = (existingMember?.fullName || initialCore?.fullName || '')
      .trim()
      .split(/\s+/)
      .filter(Boolean);
    return {
      first: initialProfile?.firstName || raw[0] || '',
      father: initialProfile?.fatherName || raw[1] || '',
      grand: initialProfile?.grandfatherName || raw.slice(2).join(' ') || '',
    };
  }, [existingMember?.fullName, initialCore?.fullName, initialProfile]);

  // Core fields (used mainly in create / apply mode)
  const [photoUrl, setPhotoUrl] = useState(existingMember?.photoUrl || '');
  const [hasSmartphone, setHasSmartphone] = useState(
    initialCore?.hasSmartphone ?? existingMember?.hasSmartphone ?? true
  );
  const [zone, setZone] = useState(initialCore?.zone || existingMember?.zone || BOLE_ZONES[0]);
  const [householdName, setHouseholdName] = useState(
    initialCore?.householdName || existingMember?.householdName || ''
  );
  const [spiritualStage, setSpiritualStage] = useState<SpiritualStage>(
    initialCore?.spiritualStage || existingMember?.spiritualStage || 'አዲስ አማኝ'
  );
  const [deptId, setDeptId] = useState<DeptId | ''>(initialCore?.deptId || '');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState(() => generateOfficePassword(8));
  const [realEmail, setRealEmail] = useState('');

  // Step 1 — Personal, Contact, Address & Emergency Contact
  const [title, setTitle] = useState(initialProfile?.title || '');
  const [firstName, setFirstName] = useState(defaultNameParts.first);
  const [fatherName, setFatherName] = useState(defaultNameParts.father);
  const [grandfatherName, setGrandfatherName] = useState(defaultNameParts.grand);
  const [gender, setGender] = useState<'ወንድ' | 'ሴት' | ''>(initialProfile?.gender || '');
  const [nationality, setNationality] = useState(initialProfile?.nationality || 'ኢትዮጵያ');
  const [motherFirstName, setMotherFirstName] = useState(initialProfile?.motherFirstName || '');
  const [motherFatherName, setMotherFatherName] = useState(initialProfile?.motherFatherName || '');
  const [motherGrandfatherName, setMotherGrandfatherName] = useState(
    initialProfile?.motherGrandfatherName || ''
  );
  const [birthCountry, setBirthCountry] = useState(initialProfile?.birthCountry || 'ኢትዮጵያ');
  const [birthRegion, setBirthRegion] = useState(initialProfile?.birthRegion || 'አዲስ አበባ');
  const [birthZone, setBirthZone] = useState(initialProfile?.birthZone || '');
  const [birthCity, setBirthCity] = useState(initialProfile?.birthCity || '');
  const [birthDate, setBirthDate] = useState(initialProfile?.birthDate || '');
  const [idType, setIdType] = useState(initialProfile?.idType || '');
  const [idNumber, setIdNumber] = useState(initialProfile?.idNumber || '');
  const [idPhotoUrl, setIdPhotoUrl] = useState(initialProfile?.idPhotoUrl || '');
  const [languages, setLanguages] = useState<string[]>(
    initialProfile?.languages?.length ? initialProfile.languages : ['አማርኛ']
  );
  const [hasPersonalPhone, setHasPersonalPhone] = useState<boolean>(
    initialProfile?.hasPersonalPhone ?? true
  );
  const [phone, setPhone] = useState(initialCore?.phone || existingMember?.phone || '');
  const [officePhone, setOfficePhone] = useState(initialProfile?.officePhone || '');
  const [email, setEmail] = useState(initialProfile?.email || '');
  const [poBox, setPoBox] = useState(initialProfile?.poBox || '');
  const [socialMedia, setSocialMedia] = useState(initialProfile?.socialMedia || '');
  const [resCountry, setResCountry] = useState(initialProfile?.resCountry || 'ኢትዮጵያ');
  const [resRegion, setResRegion] = useState(initialProfile?.resRegion || 'አዲስ አበባ');
  const [resSubCity, setResSubCity] = useState(initialProfile?.resSubCity || 'ቦሌ');
  const [resWoreda, setResWoreda] = useState(initialProfile?.resWoreda || '');
  const [resKebele, setResKebele] = useState(initialProfile?.resKebele || '');
  const [resHouseNumber, setResHouseNumber] = useState(initialProfile?.resHouseNumber || '');
  const [resLandmark, setResLandmark] = useState(
    initialProfile?.resLandmark || initialCore?.address || existingMember?.address || ''
  );
  const [emergencyName, setEmergencyName] = useState(initialProfile?.emergencyName || '');
  const [emergencyFatherName, setEmergencyFatherName] = useState(
    initialProfile?.emergencyFatherName || ''
  );
  const [emergencyGrandfatherName, setEmergencyGrandfatherName] = useState(
    initialProfile?.emergencyGrandfatherName || ''
  );
  const [emergencyPhone, setEmergencyPhone] = useState(initialProfile?.emergencyPhone || '');
  const [emergencyRelation, setEmergencyRelation] = useState(
    initialProfile?.emergencyRelation || ''
  );
  const [emergencyCountry, setEmergencyCountry] = useState(
    initialProfile?.emergencyCountry || 'ኢትዮጵያ'
  );
  const [emergencyRegion, setEmergencyRegion] = useState(
    initialProfile?.emergencyRegion || 'አዲስ አበባ'
  );
  const [emergencyZone, setEmergencyZone] = useState(initialProfile?.emergencyZone || '');
  const [emergencyCity, setEmergencyCity] = useState(initialProfile?.emergencyCity || '');

  // Step 2 — Education & Employment (conditional)
  const [educationList, setEducationList] = useState<EducationEntry[]>(() => {
    const parsed = parseEducationJson(initialProfile?.educationJson);
    return parsed.length > 0 ? parsed : [{ level: '', fieldOfStudy: '' }];
  });
  const [employmentStatus, setEmploymentStatus] = useState(initialProfile?.employmentStatus || '');
  const [profession, setProfession] = useState(initialProfile?.profession || '');
  const [workplace, setWorkplace] = useState(initialProfile?.workplace || '');
  const [monthlyIncome, setMonthlyIncome] = useState(initialProfile?.monthlyIncome || '');
  const [sideJob, setSideJob] = useState(initialProfile?.sideJob || '');

  // Step 3 — Marital Status & Children (conditional)
  const [maritalStatus, setMaritalStatus] = useState(initialProfile?.maritalStatus || '');
  const [marriageDate, setMarriageDate] = useState(initialProfile?.marriageDate || '');
  const [marriageType, setMarriageType] = useState(initialProfile?.marriageType || '');
  const [spouseIsBeliever, setSpouseIsBeliever] = useState<boolean | undefined>(
    initialProfile?.spouseIsBeliever
  );
  const [spouseSameChurch, setSpouseSameChurch] = useState<boolean | undefined>(
    initialProfile?.spouseSameChurch
  );
  const [spouseChurchName, setSpouseChurchName] = useState(initialProfile?.spouseChurchName || '');
  const [spouseFirstName, setSpouseFirstName] = useState(initialProfile?.spouseFirstName || '');
  const [spouseFatherName, setSpouseFatherName] = useState(initialProfile?.spouseFatherName || '');
  const [spouseGrandfatherName, setSpouseGrandfatherName] = useState(
    initialProfile?.spouseGrandfatherName || ''
  );
  const [spousePhone, setSpousePhone] = useState(initialProfile?.spousePhone || '');
  const [spouseBirthDate, setSpouseBirthDate] = useState(initialProfile?.spouseBirthDate || '');
  const [spouseMotherFirstName, setSpouseMotherFirstName] = useState(
    initialProfile?.spouseMotherFirstName || ''
  );
  const [spouseMotherFatherName, setSpouseMotherFatherName] = useState(
    initialProfile?.spouseMotherFatherName || ''
  );
  const [spouseMotherGrandfatherName, setSpouseMotherGrandfatherName] = useState(
    initialProfile?.spouseMotherGrandfatherName || ''
  );
  const [spouseOccupation, setSpouseOccupation] = useState(initialProfile?.spouseOccupation || '');
  const [spouseWorkplace, setSpouseWorkplace] = useState(initialProfile?.spouseWorkplace || '');
  const [hasChildren, setHasChildren] = useState<boolean>(initialProfile?.hasChildren ?? false);
  const [childrenList, setChildrenList] = useState<ChildEntry[]>(() => {
    const parsed = parseChildrenJson(initialProfile?.childrenJson);
    return parsed.length > 0 ? parsed : [{ fullName: '', gender: '', birthDate: '', note: '' }];
  });

  // Step 4 — Previous Church Info (conditional)
  const [isTransfer, setIsTransfer] = useState<boolean>(initialProfile?.isTransfer ?? false);
  const [prevChurchName, setPrevChurchName] = useState(initialProfile?.prevChurchName || '');
  const [prevChurchLeftDate, setPrevChurchLeftDate] = useState(
    initialProfile?.prevChurchLeftDate || ''
  );
  const [prevRefTitle, setPrevRefTitle] = useState(initialProfile?.prevRefTitle || '');
  const [prevRefFullName, setPrevRefFullName] = useState(initialProfile?.prevRefFullName || '');
  const [prevRefPhone, setPrevRefPhone] = useState(initialProfile?.prevRefPhone || '');
  const [prevLeaveReason, setPrevLeaveReason] = useState(initialProfile?.prevLeaveReason || '');
  const [prevLeaveReasonOther, setPrevLeaveReasonOther] = useState(
    initialProfile?.prevLeaveReasonOther || ''
  );
  const [prevTransferLetterNote, setPrevTransferLetterNote] = useState(
    initialProfile?.prevTransferLetterNote || ''
  );

  // Step 5 — Current Church Involvement & Serving Interests (conditional)
  const [previousFaith, setPreviousFaith] = useState(initialProfile?.previousFaith || '');
  const [salvationDate, setSalvationDate] = useState(initialProfile?.salvationDate || '');
  const [baptized, setBaptized] = useState<boolean>(existingMember?.baptized ?? false);
  const [baptizedChurch, setBaptizedChurch] = useState(initialProfile?.baptizedChurch || '');
  const [baptismDate, setBaptismDate] = useState(initialProfile?.baptismDate || '');
  const [membershipDate, setMembershipDate] = useState(initialProfile?.membershipDate || '');
  const [inHomeFellowship, setInHomeFellowship] = useState<boolean>(
    initialProfile?.inHomeFellowship ?? false
  );
  const [homeFellowshipType, setHomeFellowshipType] = useState(
    initialProfile?.homeFellowshipType || ''
  );
  const [homeFellowshipLeader, setHomeFellowshipLeader] = useState(
    initialProfile?.homeFellowshipLeader || ''
  );
  const [homeFellowshipJoinDate, setHomeFellowshipJoinDate] = useState(
    initialProfile?.homeFellowshipJoinDate || ''
  );
  const [currentMinistry, setCurrentMinistry] = useState(initialProfile?.currentMinistry || '');
  const [currentMinistryStartDate, setCurrentMinistryStartDate] = useState(
    initialProfile?.currentMinistryStartDate || ''
  );
  const [currentMinistryRole, setCurrentMinistryRole] = useState(
    initialProfile?.currentMinistryRole || ''
  );
  const [talentsAndGifts, setTalentsAndGifts] = useState(initialProfile?.talentsAndGifts || '');
  const [servingInterests, setServingInterests] = useState<string[]>(
    initialProfile?.servingInterests || []
  );
  const [openCategories, setOpenCategories] = useState<Record<string, boolean>>({
    spiritual: true,
  });

  const activeRegistryMembers = useMemo(
    () => allMembers.filter((m) => m.active !== false),
    [allMembers]
  );

  const isEmployed = EMPLOYED_STATUS_SET.has(employmentStatus);
  const isMarried = maritalStatus === 'ያገባ';

  const composedFullName = [firstName, fatherName, grandfatherName]
    .map((s) => s.trim())
    .filter(Boolean)
    .join(' ');

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setProcessingPhoto(true);
    try {
      const compressed = await compressSquarePhoto(file, 260, 0.72);
      setPhotoUrl(compressed);
    } catch {
      onNotify('ፎቶውን ማዘጋጀት አልተቻለም።', true);
    } finally {
      setProcessingPhoto(false);
    }
  };

  const handleIdPhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setProcessingIdPhoto(true);
    try {
      const compressed = await compressSquarePhoto(file, 320, 0.62);
      if (compressed.length > 175000) {
        onNotify('የመታወቂያው ምስል በጣም ትልቅ ነው፤ እባክዎ ቀለል ያለ ፎቶ ይምረጡ።', true);
        return;
      }
      setIdPhotoUrl(compressed);
    } catch {
      onNotify('የመታወቂያ ምስሉን ማዘጋጀት አልተቻለም።', true);
    } finally {
      setProcessingIdPhoto(false);
    }
  };

  const toggleServingInterest = (item: string) => {
    setServingInterests((prev) =>
      prev.includes(item) ? prev.filter((x) => x !== item) : [...prev, item]
    );
  };

  const toggleCategory = (catId: string) => {
    setOpenCategories((prev) => ({ ...prev, [catId]: !prev[catId] }));
  };

  const buildExtendedPayload = (): Partial<MemberExtendedProfile> => {
    const cleanEdu = educationList.filter(
      (e) => e.level.trim() !== '' || e.fieldOfStudy.trim() !== ''
    );
    const cleanChildren = hasChildren
      ? childrenList.filter((c) => c.fullName.trim() !== '')
      : [];

    return {
      title,
      firstName,
      fatherName,
      grandfatherName,
      gender,
      nationality,
      motherFirstName,
      motherFatherName,
      motherGrandfatherName,
      birthCountry,
      birthRegion,
      birthZone,
      birthCity,
      birthDate,
      idType,
      idNumber,
      idPhotoUrl: idPhotoUrl || undefined,
      languages: languages.map((l) => l.trim()).filter(Boolean),
      hasPersonalPhone,
      officePhone,
      email,
      poBox,
      socialMedia,
      resCountry,
      resRegion,
      resSubCity,
      resWoreda,
      resKebele,
      resHouseNumber,
      resLandmark,
      emergencyName,
      emergencyFatherName,
      emergencyGrandfatherName,
      emergencyPhone,
      emergencyRelation,
      emergencyCountry,
      emergencyRegion,
      emergencyZone,
      emergencyCity,
      educationJson: cleanEdu.length ? JSON.stringify(cleanEdu).slice(0, 3950) : undefined,
      employmentStatus,
      profession: isEmployed ? profession : undefined,
      workplace: isEmployed ? workplace : undefined,
      monthlyIncome: isEmployed ? monthlyIncome : undefined,
      sideJob: isEmployed ? sideJob : undefined,
      maritalStatus,
      marriageDate: isMarried ? marriageDate : undefined,
      marriageType: isMarried ? marriageType : undefined,
      spouseIsBeliever: isMarried ? spouseIsBeliever : undefined,
      spouseSameChurch: isMarried ? spouseSameChurch : undefined,
      spouseChurchName: isMarried && spouseSameChurch === false ? spouseChurchName : undefined,
      spouseFirstName: isMarried ? spouseFirstName : undefined,
      spouseFatherName: isMarried ? spouseFatherName : undefined,
      spouseGrandfatherName: isMarried ? spouseGrandfatherName : undefined,
      spousePhone: isMarried ? spousePhone : undefined,
      spouseBirthDate: isMarried ? spouseBirthDate : undefined,
      spouseMotherFirstName: isMarried ? spouseMotherFirstName : undefined,
      spouseMotherFatherName: isMarried ? spouseMotherFatherName : undefined,
      spouseMotherGrandfatherName: isMarried ? spouseMotherGrandfatherName : undefined,
      spouseOccupation: isMarried ? spouseOccupation : undefined,
      spouseWorkplace: isMarried ? spouseWorkplace : undefined,
      hasChildren,
      childrenJson: cleanChildren.length ? JSON.stringify(cleanChildren).slice(0, 5950) : undefined,
      isTransfer,
      prevChurchName: isTransfer ? prevChurchName : undefined,
      prevChurchLeftDate: isTransfer ? prevChurchLeftDate : undefined,
      prevRefTitle: isTransfer ? prevRefTitle : undefined,
      prevRefFullName: isTransfer ? prevRefFullName : undefined,
      prevRefPhone: isTransfer ? prevRefPhone : undefined,
      prevLeaveReason: isTransfer ? prevLeaveReason : undefined,
      prevLeaveReasonOther:
        isTransfer && prevLeaveReason === 'ሌሎችም' ? prevLeaveReasonOther : undefined,
      prevTransferLetterNote: isTransfer ? prevTransferLetterNote : undefined,
      previousFaith,
      salvationDate,
      baptizedChurch: baptized ? baptizedChurch : undefined,
      baptismDate: baptized ? baptismDate : undefined,
      membershipDate: baptized ? membershipDate : undefined,
      inHomeFellowship,
      homeFellowshipType: inHomeFellowship ? homeFellowshipType : undefined,
      homeFellowshipLeader: inHomeFellowship ? homeFellowshipLeader : undefined,
      homeFellowshipJoinDate: inHomeFellowship ? homeFellowshipJoinDate : undefined,
      currentMinistry,
      currentMinistryStartDate,
      currentMinistryRole,
      talentsAndGifts,
      servingInterests,
    };
  };

  const handleFinalSubmit = async () => {
    setErrorMsg(null);
    if (mode === 'edit-profile') {
      if (!onSaveProfile) return;
      setSaving(true);
      try {
        const ok = await onSaveProfile(buildExtendedPayload());
        if (ok) onClose();
      } finally {
        setSaving(false);
      }
      return;
    }

    if (mode === 'apply') {
      if (!onApplySubmit) return;
      if (!firstName.trim() || composedFullName.length < 2) {
        setStep(1);
        const msg = 'እባክዎ ቢያንስ ስምዎን እና የአባትዎን ስም በደረጃ 1 ላይ ያስገቡ።';
        setErrorMsg(msg);
        onNotify(msg, true);
        return;
      }
      const effectivePhone = (phone || officePhone || emergencyPhone).trim();
      if (!effectivePhone || effectivePhone.length < 7) {
        setStep(1);
        const msg = 'እባክዎ ትክክለኛ ስልክ ቁጥር ያስገቡ።';
        setErrorMsg(msg);
        onNotify(msg, true);
        return;
      }
      const composedAddress = [
        resSubCity,
        resWoreda,
        resHouseNumber ? `ቤት ቁ. ${resHouseNumber}` : '',
        resLandmark,
      ]
        .filter(Boolean)
        .join(' · ')
        .slice(0, VALIDATION_LIMITS.addressMax);
      setSaving(true);
      try {
        await onApplySubmit({
          core: {
            fullName: composedFullName.slice(0, VALIDATION_LIMITS.fullNameMax),
            phone: effectivePhone.slice(0, VALIDATION_LIMITS.phoneMax),
            address: composedAddress || 'ቦሌ',
            zone,
            householdName: householdName.trim().slice(0, VALIDATION_LIMITS.householdMax),
            hasSmartphone,
            baptized,
            spiritualStage,
            deptId,
          },
          extended: buildExtendedPayload(),
        });
      } finally {
        setSaving(false);
      }
      return;
    }

    if (!onCreateSubmit) return;
    if (!firstName.trim() || composedFullName.length < 2) {
      setStep(1);
      const msg = 'እባክዎ ቢያንስ የአባሉን ስም እና የአባት ስም በደረጃ 1 ላይ ያስገቡ።';
      setErrorMsg(msg);
      onNotify(msg, true);
      return;
    }
    const effectivePhone = (phone || officePhone || emergencyPhone).trim();
    if (!effectivePhone || effectivePhone.length < 7) {
      setStep(1);
      const msg = 'እባክዎ ቢያንስ የግል፣ የቢሮ ወይም የአደጋ ጊዜ ተጠሪ ስልክ ቁጥር ያስገቡ።';
      setErrorMsg(msg);
      onNotify(msg, true);
      return;
    }
    const composedAddress = [
      resSubCity,
      resWoreda,
      resHouseNumber ? `ቤት ቁ. ${resHouseNumber}` : '',
      resLandmark,
    ]
      .filter(Boolean)
      .join(' · ')
      .slice(0, VALIDATION_LIMITS.addressMax);
    if (!composedAddress) {
      setStep(1);
      const msg = 'እባክዎ የመኖሪያ አድራሻ / ልዩ ቦታ በደረጃ 1 ላይ ያስገቡ።';
      setErrorMsg(msg);
      onNotify(msg, true);
      return;
    }

    let cleanUser: string | undefined;
    let cleanPass: string | undefined;
    const effectiveRealEmail = realEmail.trim().toLowerCase();
    if (hasSmartphone) {
      const suffix = String(Math.floor(1000 + Math.random() * 9000));
      const rawUser = username.trim();
      cleanUser = rawUser
        ? normalizeUsername(rawUser)
        : suggestUsername(composedFullName, suffix);
      cleanPass = password.trim() || generateOfficePassword(8);
      if (!isValidUsername(cleanUser)) {
        setStep(1);
        const msg =
          'የተጠቃሚ ስም (Username) ከ3-32 የእንግሊዝኛ ፊደል/ቁጥር (a-z, 0-9, ., _, -) ብቻ መሆን አለበት።';
        setErrorMsg(msg);
        onNotify(msg, true);
        return;
      }
      if (cleanPass.length < 6) {
        setStep(1);
        const msg = 'የይለፍ ቃሉ (Password) ቢያንስ 6 ፊደላት/ቁጥሮች መሆን አለበት።';
        setErrorMsg(msg);
        onNotify(msg, true);
        return;
      }
      const dup = allMembers.find((m) => (m.username || '').toLowerCase() === cleanUser);
      if (dup) {
        setStep(1);
        const msg = `ይህ የተጠቃሚ ስም (@${cleanUser}) ቀድሞ ለሌላ አባል ተሰጥቷል።`;
        setErrorMsg(msg);
        onNotify(msg, true);
        return;
      }
    }

    setSaving(true);
    try {
      const slip = await onCreateSubmit({
        core: {
          fullName: composedFullName.slice(0, VALIDATION_LIMITS.fullNameMax),
          phone: effectivePhone.slice(0, VALIDATION_LIMITS.phoneMax),
          address: composedAddress,
          zone,
          householdName: householdName.trim().slice(0, VALIDATION_LIMITS.householdMax),
          hasSmartphone,
          baptized,
          spiritualStage,
          deptId,
          photoUrl: photoUrl || undefined,
          username: cleanUser,
          password: cleanPass,
          realEmail: hasSmartphone && effectiveRealEmail ? effectiveRealEmail : undefined,
        },
        extended: buildExtendedPayload(),
      });
      if (slip) onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className={
        inline
          ? 'max-w-4xl mx-auto p-3 sm:p-5'
          : 'fixed inset-0 z-50 bg-black/75 backdrop-blur-md flex items-center justify-center p-2 sm:p-4'
      }
      onClick={(e) => {
        if (!inline && e.target === e.currentTarget && !saving) onClose();
      }}
    >
      <div
        className={`glass-panel rounded-[26px] max-w-4xl w-full flex flex-col overflow-hidden shadow-2xl border border-[#7ee8d0]/28 ${
          inline ? '' : 'max-h-[94vh]'
        }`}
      >
        {/* TOP HEADER */}
        <div className="p-4 sm:p-5 border-b border-white/12 bg-white/[0.04] flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-base sm:text-lg font-bold text-white">
              {mode === 'create'
                ? 'የአባልነት መመዝገቢያ ቅጽ (ሙሉ 5 ደረጃ)'
                : mode === 'apply'
                ? 'የአባልነት ማመልከቻ ቅጽ (5 ደረጃ)'
                : `ሙሉ መረጃ ማስተካከያ — ${existingMember?.fullName || ''}`}
            </h2>
            <p className="text-[11px] sm:text-xs text-white/65 mt-0.5">
              መልስ ሲመርጡ ተያያዥ ክፍሎች በአውቶ ይከፈታሉ። ማንኛውንም ደረጃ በነጻነት ጠቅ አድርገው መዝለል ይችላሉ።
            </p>
          </div>
          {!inline && (
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="p-1.5 rounded-lg text-white/65 hover:text-white hover:bg-white/10 shrink-0"
              aria-label="ዝጋ"
            >
              <X className="w-5 h-5" />
            </button>
          )}
        </div>

        {/* 5-STEP PROGRESS CHEVRON BAR */}
        <div className="px-3 sm:px-5 py-3 border-b border-white/10 bg-black/15 overflow-x-auto">
          <div className="flex items-center gap-1.5 min-w-max">
            {STEPS.map((s) => {
              const active = step === s.num;
              const visited = s.num < step;
              return (
                <button
                  key={s.num}
                  type="button"
                  onClick={() => setStep(s.num)}
                  className={`px-3 py-2 rounded-xl text-[11px] font-semibold inline-flex items-center gap-1.5 transition-all cursor-pointer border ${
                    active
                      ? 'bg-[#3cc4b4]/25 border-[#7ee8d0]/60 text-[#8ef0d6]'
                      : visited
                      ? 'bg-white/10 border-white/15 text-white'
                      : 'bg-white/[0.04] border-white/10 text-white/55 hover:text-white/85'
                  }`}
                >
                  <span
                    className={`w-5 h-5 rounded-full text-[10px] font-bold inline-flex items-center justify-center ${
                      active
                        ? 'bg-[#8ef0d6] text-[#05333d]'
                        : visited
                        ? 'bg-emerald-400/25 text-emerald-200'
                        : 'bg-white/10 text-white/70'
                    }`}
                  >
                    {visited ? <Check className="w-3 h-3" /> : s.num}
                  </span>
                  <span>{s.short}</span>
                </button>
              );
            })}
          </div>
          <p className="text-xs font-bold text-[#8ef0d6] mt-2">
            ደረጃ {step}/5 — {STEPS[step - 1].title}
          </p>
        </div>

        {/* FORM BODY */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5">
          {errorMsg && (
            <div
              role="alert"
              className="p-3 rounded-xl bg-rose-500/20 border border-rose-300/45 text-xs text-rose-100 flex items-start justify-between gap-2"
            >
              <span>{errorMsg}</span>
              <button type="button" onClick={() => setErrorMsg(null)} className="shrink-0">
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* ================= STEP 1 ================= */}
          {step === 1 && (
            <div className="space-y-5">
              {/* Photo + Smartphone Switch */}
              {mode === 'create' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="p-3 rounded-2xl bg-white/[0.06] border border-white/12 flex items-center gap-3">
                    <div className="w-14 h-14 rounded-2xl bg-white/10 border border-white/15 overflow-hidden flex items-center justify-center shrink-0">
                      {photoUrl ? (
                        <img
                          src={photoUrl}
                          alt="ፎቶ"
                          className="w-full h-full object-cover object-top"
                        />
                      ) : (
                        <Camera className="w-5 h-5 text-[#8ef0d6]/80" />
                      )}
                    </div>
                    <div className="space-y-1.5 min-w-0">
                      <p className="text-xs font-semibold text-white">የአባሉ ፎቶ (አማራጭ)</p>
                      <div className="flex items-center gap-2">
                        <label className="px-2.5 py-1.5 rounded-lg spatial-mint-btn text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer">
                          <Upload className="w-3 h-3" />
                          {processingPhoto ? 'በማዘጋጀት...' : photoUrl ? 'ቀይር' : 'ስቀል'}
                          <input
                            type="file"
                            accept="image/*"
                            onChange={handlePhotoUpload}
                            className="sr-only"
                          />
                        </label>
                        {photoUrl && (
                          <button
                            type="button"
                            onClick={() => setPhotoUrl('')}
                            className="text-[11px] text-rose-300 hover:underline"
                          >
                            አጥፋ
                          </button>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="p-3 rounded-2xl bg-white/[0.06] border border-white/12 flex flex-col justify-center gap-2">
                    <p className="text-[11px] font-semibold text-white/75">የስልክ እና መግቢያ ሁኔታ</p>
                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        onClick={() => setHasSmartphone(true)}
                        className={`py-2 px-2 rounded-lg text-[11px] font-semibold inline-flex items-center justify-center gap-1 border cursor-pointer ${
                          hasSmartphone
                            ? 'bg-[#3cc4b4]/25 border-[#7ee8d0]/60 text-[#8ef0d6]'
                            : 'bg-white/[0.04] border-white/10 text-white/65'
                        }`}
                      >
                        <Smartphone className="w-3.5 h-3.5" />
                        ስማርት ስልክ
                      </button>
                      <button
                        type="button"
                        onClick={() => setHasSmartphone(false)}
                        className={`py-2 px-2 rounded-lg text-[11px] font-semibold inline-flex items-center justify-center gap-1 border cursor-pointer ${
                          !hasSmartphone
                            ? 'bg-rose-500/20 border-rose-300/45 text-rose-200'
                            : 'bg-white/[0.04] border-white/10 text-white/65'
                        }`}
                      >
                        <PhoneOff className="w-3.5 h-3.5" />
                        ስልክ የለውም
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* Full Name */}
              <div className="p-4 rounded-2xl bg-white/[0.05] border border-white/12 space-y-3">
                <h3 className="text-xs font-bold text-[#8ef0d6]">መሠረታዊ የግል መረጃ</h3>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  <div>
                    <label className={labelCls}>ማዕረግ</label>
                    <select
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      className={inputCls}
                    >
                      <option value="">ይምረጡ</option>
                      {PERSON_TITLES.map((t) => (
                        <option key={t} value={t}>
                          {t}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className={labelCls}>ስም *</label>
                    <input
                      type="text"
                      value={firstName}
                      onChange={(e) => setFirstName(e.target.value)}
                      placeholder="ስም"
                      className={inputCls}
                    />
                  </div>
                  <div>
                    <label className={labelCls}>የአባት ስም *</label>
                    <input
                      type="text"
                      value={fatherName}
                      onChange={(e) => setFatherName(e.target.value)}
                      placeholder="የአባት ስም"
                      className={inputCls}
                    />
                  </div>
                  <div>
                    <label className={labelCls}>የአያት ስም</label>
                    <input
                      type="text"
                      value={grandfatherName}
                      onChange={(e) => setGrandfatherName(e.target.value)}
                      placeholder="የአያት ስም"
                      className={inputCls}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div>
                    <label className={labelCls}>ጾታ</label>
                    <div className="grid grid-cols-2 gap-2">
                      {(['ወንድ', 'ሴት'] as const).map((g) => (
                        <button
                          key={g}
                          type="button"
                          onClick={() => setGender(g)}
                          className={`py-2 rounded-xl text-xs font-semibold border cursor-pointer ${
                            gender === g
                              ? 'bg-[#3cc4b4]/25 border-[#7ee8d0]/60 text-[#8ef0d6]'
                              : 'bg-white/[0.04] border-white/12 text-white/70'
                          }`}
                        >
                          {g}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div>
                    <label className={labelCls}>ዜግነት</label>
                    <input
                      type="text"
                      value={nationality}
                      onChange={(e) => setNationality(e.target.value)}
                      className={inputCls}
                    />
                  </div>
                  <div>
                    <label className={labelCls}>የትውልድ ቀን</label>
                    <input
                      type="text"
                      value={birthDate}
                      onChange={(e) => setBirthDate(e.target.value)}
                      placeholder="ለምሳሌ፡ መስከረም 12/1988"
                      className={inputCls}
                    />
                  </div>
                </div>

                {/* Mother's Full Name */}
                <div className="pt-2 border-t border-white/10">
                  <p className="text-[11px] font-semibold text-white/68 mb-2">የእናት ሙሉ ስም</p>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <input
                      type="text"
                      value={motherFirstName}
                      onChange={(e) => setMotherFirstName(e.target.value)}
                      placeholder="የእናት ስም"
                      className={inputCls}
                    />
                    <input
                      type="text"
                      value={motherFatherName}
                      onChange={(e) => setMotherFatherName(e.target.value)}
                      placeholder="የእናት አባት ስም"
                      className={inputCls}
                    />
                    <input
                      type="text"
                      value={motherGrandfatherName}
                      onChange={(e) => setMotherGrandfatherName(e.target.value)}
                      placeholder="የእናት አያት ስም"
                      className={inputCls}
                    />
                  </div>
                </div>

                {/* Birth Place */}
                <div className="pt-2 border-t border-white/10">
                  <p className="text-[11px] font-semibold text-white/68 mb-2">የትውልድ ቦታ</p>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    <input
                      type="text"
                      value={birthCountry}
                      onChange={(e) => setBirthCountry(e.target.value)}
                      placeholder="ሀገር"
                      className={inputCls}
                    />
                    <select
                      value={birthRegion}
                      onChange={(e) => setBirthRegion(e.target.value)}
                      className={inputCls}
                    >
                      <option value="">ክልል ይምረጡ</option>
                      {ETHIOPIA_REGIONS.map((r) => (
                        <option key={r} value={r}>
                          {r}
                        </option>
                      ))}
                    </select>
                    <input
                      type="text"
                      value={birthZone}
                      onChange={(e) => setBirthZone(e.target.value)}
                      placeholder="ዞን / ክፍለ ከተማ"
                      className={inputCls}
                    />
                    <input
                      type="text"
                      value={birthCity}
                      onChange={(e) => setBirthCity(e.target.value)}
                      placeholder="ከተማ / ወረዳ"
                      className={inputCls}
                    />
                  </div>
                </div>

                {/* ID & Languages */}
                <div className="pt-2 border-t border-white/10 grid grid-cols-1 sm:grid-cols-3 gap-2.5 items-end">
                  <div>
                    <label className={labelCls}>የመታወቂያ አይነት</label>
                    <select
                      value={idType}
                      onChange={(e) => setIdType(e.target.value)}
                      className={inputCls}
                    >
                      <option value="">ይምረጡ</option>
                      {ID_TYPES.map((t) => (
                        <option key={t} value={t}>
                          {t}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className={labelCls}>የመታወቂያ ቁጥር</label>
                    <input
                      type="text"
                      value={idNumber}
                      onChange={(e) => setIdNumber(e.target.value)}
                      placeholder="መታወቂያ ቁጥር"
                      className={`${inputCls} font-mono-num`}
                    />
                  </div>
                  <div className="flex items-center gap-2">
                    <label className="min-h-[40px] px-3 py-2 rounded-xl bg-white/10 hover:bg-white/16 border border-white/15 text-[11px] font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer">
                      <Upload className="w-3.5 h-3.5" />
                      {processingIdPhoto
                        ? 'በማዘጋጀት...'
                        : idPhotoUrl
                        ? 'መታወቂያ ተያይዟል ✓'
                        : 'መታወቂያ ያያይዙ'}
                      <input
                        type="file"
                        accept="image/*"
                        onChange={handleIdPhotoUpload}
                        className="sr-only"
                      />
                    </label>
                    {idPhotoUrl && (
                      <button
                        type="button"
                        onClick={() => setIdPhotoUrl('')}
                        className="text-rose-300 hover:text-rose-200 p-1"
                        title="ምስሉን አጥፋ"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Repeatable Languages */}
                <div className="pt-2 border-t border-white/10 space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="text-[11px] font-semibold text-white/75">
                      የሚናገሩት ቋንቋ(ዎች)
                    </label>
                    {languages.length < 15 && (
                      <button
                        type="button"
                        onClick={() => setLanguages((p) => [...p, ''])}
                        className="text-[11px] font-semibold text-[#8ef0d6] inline-flex items-center gap-1 hover:underline cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" /> ቋንቋ ጨምር
                      </button>
                    )}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    {languages.map((lang, idx) => (
                      <div key={idx} className="flex items-center gap-1.5">
                        <input
                          type="text"
                          list="ecms-common-languages"
                          value={lang}
                          onChange={(e) => {
                            const next = [...languages];
                            next[idx] = e.target.value;
                            setLanguages(next);
                          }}
                          placeholder="ቋንቋ ይጻፉ ወይም ይምረጡ"
                          className={inputCls}
                        />
                        {languages.length > 1 && (
                          <button
                            type="button"
                            onClick={() =>
                              setLanguages((p) => p.filter((_, i) => i !== idx))
                            }
                            className="p-2 rounded-lg text-rose-300 hover:bg-rose-500/15"
                            aria-label="ቋንቋ አጥፋ"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                  <datalist id="ecms-common-languages">
                    {COMMON_LANGUAGES.map((l) => (
                      <option key={l} value={l} />
                    ))}
                  </datalist>
                </div>
              </div>

              {/* Contact Info */}
              <div className="p-4 rounded-2xl bg-white/[0.05] border border-white/12 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-xs font-bold text-[#8ef0d6]">የመገኛ መረጃ</h3>
                  <div className="flex items-center gap-3 text-[11px] font-semibold">
                    <span className="text-white/70">የራስ ስልክ አለው?</span>
                    <label className="inline-flex items-center gap-1 cursor-pointer">
                      <input
                        type="radio"
                        checked={hasPersonalPhone}
                        onChange={() => setHasPersonalPhone(true)}
                      />
                      አዎ
                    </label>
                    <label className="inline-flex items-center gap-1 cursor-pointer">
                      <input
                        type="radio"
                        checked={!hasPersonalPhone}
                        onChange={() => setHasPersonalPhone(false)}
                      />
                      አይደለም
                    </label>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {hasPersonalPhone && (
                    <div>
                      <label className={labelCls}>የግል ስልክ (+251) *</label>
                      <input
                        type="tel"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="09..."
                        className={`${inputCls} font-mono-num`}
                      />
                    </div>
                  )}
                  <div>
                    <label className={labelCls}>የቢሮ ስልክ</label>
                    <input
                      type="tel"
                      value={officePhone}
                      onChange={(e) => setOfficePhone(e.target.value)}
                      placeholder="011..."
                      className={`${inputCls} font-mono-num`}
                    />
                  </div>
                  <div>
                    <label className={labelCls}>ኢሜይል</label>
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="name@gmail.com"
                      className={`${inputCls} font-mono-num`}
                    />
                  </div>
                  <div>
                    <label className={labelCls}>ፖ.ሳ.ቁ</label>
                    <input
                      type="text"
                      value={poBox}
                      onChange={(e) => setPoBox(e.target.value)}
                      placeholder="PO Box"
                      className={inputCls}
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className={labelCls}>ማህበራዊ ሚዲያ (Telegram / Facebook)</label>
                    <input
                      type="text"
                      value={socialMedia}
                      onChange={(e) => setSocialMedia(e.target.value)}
                      placeholder="@username"
                      className={inputCls}
                    />
                  </div>
                </div>
              </div>

              {/* Residential Address + Family Link */}
              <div className="p-4 rounded-2xl bg-white/[0.05] border border-white/12 space-y-3">
                <h3 className="text-xs font-bold text-[#8ef0d6]">የመኖሪያ አድራሻ እና የቤተሰብ ሊንክ</h3>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  <div>
                    <label className={labelCls}>ሀገር *</label>
                    <input
                      type="text"
                      value={resCountry}
                      onChange={(e) => setResCountry(e.target.value)}
                      className={inputCls}
                    />
                  </div>
                  <div>
                    <label className={labelCls}>ክልል</label>
                    <select
                      value={resRegion}
                      onChange={(e) => {
                        setResRegion(e.target.value);
                        if (e.target.value !== 'አዲስ አበባ') setResSubCity('');
                      }}
                      className={inputCls}
                    >
                      {ETHIOPIA_REGIONS.map((r) => (
                        <option key={r} value={r}>
                          {r}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className={labelCls}>
                      {resRegion === 'አዲስ አበባ' ? 'ክፍለ ከተማ' : 'ከተማ / ዞን'}
                    </label>
                    {resRegion === 'አዲስ አበባ' ? (
                      <select
                        value={resSubCity}
                        onChange={(e) => setResSubCity(e.target.value)}
                        className={inputCls}
                      >
                        <option value="">ይምረጡ</option>
                        {ADDIS_SUB_CITIES.map((sc) => (
                          <option key={sc} value={sc}>
                            {sc}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <input
                        type="text"
                        value={resSubCity}
                        onChange={(e) => setResSubCity(e.target.value)}
                        placeholder="ከተማ / ዞን"
                        className={inputCls}
                      />
                    )}
                  </div>
                  <div>
                    <label className={labelCls}>ወረዳ</label>
                    {resRegion === 'አዲስ አበባ' ? (
                      <select
                        value={resWoreda}
                        onChange={(e) => setResWoreda(e.target.value)}
                        className={inputCls}
                      >
                        <option value="">ይምረጡ</option>
                        {SUB_CITY_WOREDAS.map((w) => (
                          <option key={w} value={w}>
                            {w}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <input
                        type="text"
                        value={resWoreda}
                        onChange={(e) => setResWoreda(e.target.value)}
                        placeholder="ወረዳ"
                        className={inputCls}
                      />
                    )}
                  </div>
                  <div>
                    <label className={labelCls}>ቀበሌ</label>
                    <input
                      type="text"
                      value={resKebele}
                      onChange={(e) => setResKebele(e.target.value)}
                      placeholder="ቀበሌ"
                      className={inputCls}
                    />
                  </div>
                  <div>
                    <label className={labelCls}>የቤት ቁጥር</label>
                    <input
                      type="text"
                      value={resHouseNumber}
                      onChange={(e) => setResHouseNumber(e.target.value)}
                      placeholder="ለምሳሌ፡ 1234"
                      className={inputCls}
                    />
                  </div>
                  <div className="col-span-2">
                    <label className={labelCls}>ልዩ ቦታ (Landmark) *</label>
                    <input
                      type="text"
                      value={resLandmark}
                      onChange={(e) => setResLandmark(e.target.value)}
                      placeholder="ለምሳሌ፡ ቦሌ ቦራ አካባቢ..."
                      className={inputCls}
                    />
                  </div>
                </div>

                {(mode === 'create' || mode === 'apply') && (
                  <div className="pt-2 border-t border-white/10 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label className={labelCls}>የቦሌ አጥቢያ ቀጠና</label>
                      <select
                        value={zone}
                        onChange={(e) => setZone(e.target.value)}
                        className={inputCls}
                      >
                        {BOLE_ZONES.map((z) => (
                          <option key={z} value={z}>
                            {z}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className={labelCls}>ቤተሰብ ሊንክ (አማራጭ)</label>
                      <FamilyLinkInput
                        value={householdName}
                        onChange={setHouseholdName}
                        members={activeRegistryMembers}
                        placeholder="ስም/ቤተሰብ ይጻፉ..."
                        inputClassName={inputCls}
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* Emergency Contact */}
              <div className="p-4 rounded-2xl bg-white/[0.05] border border-white/12 space-y-3">
                <h3 className="text-xs font-bold text-[#8ef0d6]">የአደጋ ጊዜ ተጠሪ</h3>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <input
                    type="text"
                    value={emergencyName}
                    onChange={(e) => setEmergencyName(e.target.value)}
                    placeholder="ስም"
                    className={inputCls}
                  />
                  <input
                    type="text"
                    value={emergencyFatherName}
                    onChange={(e) => setEmergencyFatherName(e.target.value)}
                    placeholder="የአባት ስም"
                    className={inputCls}
                  />
                  <input
                    type="text"
                    value={emergencyGrandfatherName}
                    onChange={(e) => setEmergencyGrandfatherName(e.target.value)}
                    placeholder="የአያት ስም"
                    className={inputCls}
                  />
                  <input
                    type="tel"
                    value={emergencyPhone}
                    onChange={(e) => setEmergencyPhone(e.target.value)}
                    placeholder="ስልክ (+251)"
                    className={`${inputCls} font-mono-num`}
                  />
                  <select
                    value={emergencyRelation}
                    onChange={(e) => setEmergencyRelation(e.target.value)}
                    className={inputCls}
                  >
                    <option value="">ዝምድና ይምረጡ</option>
                    {EMERGENCY_RELATIONS.map((rel) => (
                      <option key={rel} value={rel}>
                        {rel}
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    value={emergencyCity}
                    onChange={(e) => setEmergencyCity(e.target.value)}
                    placeholder="ከተማ / ሰፈር"
                    className={inputCls}
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <input
                    type="text"
                    value={emergencyCountry}
                    onChange={(e) => setEmergencyCountry(e.target.value)}
                    placeholder="ሀገር"
                    className={inputCls}
                  />
                  <select
                    value={emergencyRegion}
                    onChange={(e) => setEmergencyRegion(e.target.value)}
                    className={inputCls}
                  >
                    <option value="">ክልል</option>
                    {ETHIOPIA_REGIONS.map((r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    value={emergencyZone}
                    onChange={(e) => setEmergencyZone(e.target.value)}
                    placeholder="ዞን / ክፍለ ከተማ"
                    className={inputCls}
                  />
                </div>
              </div>

              {/* Login Credentials (Create mode + Smartphone) */}
              {mode === 'create' && hasSmartphone && (
                <div className="p-4 rounded-2xl bg-[#3cc4b4]/10 border border-[#7ee8d0]/30 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[#8ef0d6] inline-flex items-center gap-1.5">
                      <KeyRound className="w-3.5 h-3.5" />
                      የሞባይል መግቢያ (Username &amp; Password)
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        const suffix = String(Math.floor(1000 + Math.random() * 9000));
                        setUsername(suggestUsername(composedFullName || 'member', suffix));
                        setPassword(generateOfficePassword(8));
                      }}
                      className="text-[11px] font-semibold text-white/85 hover:text-[#8ef0d6] inline-flex items-center gap-1 cursor-pointer"
                    >
                      <RefreshCw className="w-3 h-3" />
                      በራስ-ሰር ፍጠር
                    </button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <input
                      type="text"
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      placeholder="Username (ባዶ ከሆነ ይፈጠራል)"
                      className={`${inputCls} font-mono-num`}
                    />
                    <input
                      type="text"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Password *"
                      className={`${inputCls} font-mono-num`}
                    />
                    <div className="relative">
                      <Mail className="w-3.5 h-3.5 text-white/45 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="email"
                        value={realEmail}
                        onChange={(e) => setRealEmail(e.target.value)}
                        placeholder="እውነተኛ ኢሜይል (አማራጭ)"
                        className={`${inputCls} font-mono-num pl-8`}
                      />
                    </div>
                  </div>
                  <p className="text-[11px] text-white/68 leading-relaxed">
                    {realEmail.trim()
                      ? `አባሉ በUsername ሳይሆን በኢሜይሉ (${realEmail.trim().toLowerCase()}) ይገባሉ፤ ፓስወርድ ቢረሱም በራሳቸው በኢሜይል ሪሴት ማድረግ ይችላሉ።`
                      : '«እውነተኛ ኢሜይል» ባዶ ከተዉት አባሉ በUsername ይገባሉ። ኢሜይል ካስገቡ ግን በኢሜይሉ ብቻ ይገባሉ (Username ለመገለጫ ብቻ ይሆናል)።'}
                  </p>
                </div>
              )}
            </div>
          )}

          {/* ================= STEP 2 ================= */}
          {step === 2 && (
            <div className="space-y-5">
              {/* Repeatable Education */}
              <div className="p-4 rounded-2xl bg-white/[0.05] border border-white/12 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-xs font-bold text-[#8ef0d6]">የትምህርት ደረጃ</h3>
                  {educationList.length < 10 && (
                    <button
                      type="button"
                      onClick={() =>
                        setEducationList((p) => [...p, { level: '', fieldOfStudy: '' }])
                      }
                      className="text-[11px] font-semibold text-[#8ef0d6] inline-flex items-center gap-1 hover:underline cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" /> ሌላ ትምህርት ጨምር
                    </button>
                  )}
                </div>

                <div className="space-y-2.5">
                  {educationList.map((edu, idx) => (
                    <div
                      key={idx}
                      className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-end"
                    >
                      <div className="sm:col-span-6">
                        <label className={labelCls}>የትምህርት ደረጃ ምርጥ</label>
                        <select
                          value={edu.level}
                          onChange={(e) => {
                            const next = [...educationList];
                            next[idx] = { ...next[idx], level: e.target.value };
                            setEducationList(next);
                          }}
                          className={inputCls}
                        >
                          <option value="">ይምረጡ</option>
                          {EDUCATION_LEVELS.map((lvl) => (
                            <option key={lvl} value={lvl}>
                              {lvl}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="sm:col-span-5">
                        <label className={labelCls}>የትምህርት መስክ</label>
                        <input
                          type="text"
                          value={edu.fieldOfStudy}
                          onChange={(e) => {
                            const next = [...educationList];
                            next[idx] = { ...next[idx], fieldOfStudy: e.target.value };
                            setEducationList(next);
                          }}
                          placeholder="ለምሳሌ፡ መሀንዲስ / ሕክምና / አካውንቲንግ"
                          className={inputCls}
                        />
                      </div>
                      <div className="sm:col-span-1 flex justify-end">
                        {educationList.length > 1 && (
                          <button
                            type="button"
                            onClick={() =>
                              setEducationList((p) => p.filter((_, i) => i !== idx))
                            }
                            className="p-2.5 rounded-xl text-rose-300 hover:bg-rose-500/15"
                            aria-label="ትምህርት አጥፋ"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Employment Status (Conditional) */}
              <div className="p-4 rounded-2xl bg-white/[0.05] border border-white/12 space-y-4">
                <h3 className="text-xs font-bold text-[#8ef0d6]">የሥራ ሁኔታ (የሙሉ ጊዜ ሥራ)</h3>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {EMPLOYMENT_STATUSES.map((st) => (
                    <label
                      key={st}
                      className={`p-2.5 rounded-xl border text-xs font-semibold flex items-center gap-2 cursor-pointer transition-colors ${
                        employmentStatus === st
                          ? 'bg-[#3cc4b4]/25 border-[#7ee8d0]/60 text-[#8ef0d6]'
                          : 'bg-white/[0.04] border-white/12 text-white/75 hover:bg-white/[0.08]'
                      }`}
                    >
                      <input
                        type="radio"
                        name="employmentStatus"
                        checked={employmentStatus === st}
                        onChange={() => setEmploymentStatus(st)}
                      />
                      <span>{st}</span>
                    </label>
                  ))}
                </div>

                {/* AUTO-REVEAL WHEN EMPLOYED */}
                {isEmployed && (
                  <div className="pt-3 border-t border-white/10 space-y-3">
                    <p className="text-[11px] font-semibold text-[#e3fbb0]">
                      ዝርዝር የሥራ መረጃ (ተቀጣሪ / የግል ስራ ባለቤት በመሆንዎ ተከፍቷል)
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      <div>
                        <label className={labelCls}>ሙያ</label>
                        <input
                          type="text"
                          value={profession}
                          onChange={(e) => setProfession(e.target.value)}
                          placeholder="ለምሳሌ፡ ኮንትራክተር / መምህር"
                          className={inputCls}
                        />
                      </div>
                      <div>
                        <label className={labelCls}>የስራ ቦታ / መስሪያ ቤት</label>
                        <input
                          type="text"
                          value={workplace}
                          onChange={(e) => setWorkplace(e.target.value)}
                          placeholder="ለምሳሌ፡ አዲስ አበባ"
                          className={inputCls}
                        />
                      </div>
                      <div>
                        <label className={labelCls}>ወርሃዊ ገቢ / ደሞዝ</label>
                        <select
                          value={monthlyIncome}
                          onChange={(e) => setMonthlyIncome(e.target.value)}
                          className={inputCls}
                        >
                          <option value="">ይምረጡ</option>
                          {MONTHLY_INCOME_BRACKETS.map((b) => (
                            <option key={b} value={b}>
                              {b}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                    <div>
                      <label className={labelCls}>የትርፍ ግዜ ሥራ (አማራጭ)</label>
                      <input
                        type="text"
                        value={sideJob}
                        onChange={(e) => setSideJob(e.target.value)}
                        placeholder="ካለ ይግለጹ"
                        className={inputCls}
                      />
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ================= STEP 3 ================= */}
          {step === 3 && (
            <div className="space-y-5">
              {/* Marital Status (Conditional) */}
              <div className="p-4 rounded-2xl bg-white/[0.05] border border-white/12 space-y-4">
                <h3 className="text-xs font-bold text-[#8ef0d6]">የጋብቻ ሁኔታ</h3>
                <div className="flex flex-wrap gap-2">
                  {MARITAL_STATUSES.map((ms) => (
                    <label
                      key={ms}
                      className={`px-3.5 py-2.5 rounded-xl border text-xs font-semibold flex items-center gap-2 cursor-pointer transition-colors ${
                        maritalStatus === ms
                          ? 'bg-[#3cc4b4]/25 border-[#7ee8d0]/60 text-[#8ef0d6]'
                          : 'bg-white/[0.04] border-white/12 text-white/75 hover:bg-white/[0.08]'
                      }`}
                    >
                      <input
                        type="radio"
                        name="maritalStatus"
                        checked={maritalStatus === ms}
                        onChange={() => setMaritalStatus(ms)}
                      />
                      <span>{ms}</span>
                    </label>
                  ))}
                </div>

                {/* AUTO-REVEAL WHEN MARRIED */}
                {isMarried && (
                  <div className="pt-4 border-t border-white/10 space-y-4">
                    <p className="text-[11px] font-semibold text-[#e3fbb0]">
                      የትዳር እና የአጋር መረጃ (ያገባ በመሆንዎ ተከፍቷል)
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div>
                        <label className={labelCls}>የጋብቻ ቀን</label>
                        <input
                          type="text"
                          value={marriageDate}
                          onChange={(e) => setMarriageDate(e.target.value)}
                          placeholder="ለምሳሌ፡ ጥር 15/2012"
                          className={inputCls}
                        />
                      </div>
                      <div>
                        <label className={labelCls}>ጋብቻ የተፈጸመበት ሁኔታ</label>
                        <select
                          value={marriageType}
                          onChange={(e) => setMarriageType(e.target.value)}
                          className={inputCls}
                        >
                          <option value="">ይምረጡ</option>
                          {MARRIAGE_TYPES.map((mt) => (
                            <option key={mt} value={mt}>
                              {mt}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="p-3 rounded-xl bg-white/[0.04] border border-white/10 space-y-1.5">
                        <p className="text-[11px] font-semibold text-white/80">የትዳር አጋር አማኝ ነው?</p>
                        <div className="flex items-center gap-4 text-xs">
                          <label className="inline-flex items-center gap-1.5 cursor-pointer">
                            <input
                              type="radio"
                              checked={spouseIsBeliever === true}
                              onChange={() => setSpouseIsBeliever(true)}
                            />
                            አዎ
                          </label>
                          <label className="inline-flex items-center gap-1.5 cursor-pointer">
                            <input
                              type="radio"
                              checked={spouseIsBeliever === false}
                              onChange={() => setSpouseIsBeliever(false)}
                            />
                            አይደለም
                          </label>
                        </div>
                      </div>

                      <div className="p-3 rounded-xl bg-white/[0.04] border border-white/10 space-y-1.5">
                        <p className="text-[11px] font-semibold text-white/80">
                          የትዳር አጋር የዚህ ቤተክርስቲያን አባል ናቸው?
                        </p>
                        <div className="flex items-center gap-4 text-xs">
                          <label className="inline-flex items-center gap-1.5 cursor-pointer">
                            <input
                              type="radio"
                              checked={spouseSameChurch === true}
                              onChange={() => setSpouseSameChurch(true)}
                            />
                            አዎ
                          </label>
                          <label className="inline-flex items-center gap-1.5 cursor-pointer">
                            <input
                              type="radio"
                              checked={spouseSameChurch === false}
                              onChange={() => setSpouseSameChurch(false)}
                            />
                            አይደለም
                          </label>
                        </div>
                      </div>
                    </div>

                    {/* AUTO-REVEAL IF NOT SAME CHURCH */}
                    {spouseSameChurch === false && (
                      <div>
                        <label className={labelCls}>የትዳር ጓደኛ የቤተ ክርስቲያን ስም</label>
                        <input
                          type="text"
                          value={spouseChurchName}
                          onChange={(e) => setSpouseChurchName(e.target.value)}
                          placeholder="የሚሰባሰቡበት ቤተክርስቲያን"
                          className={inputCls}
                        />
                      </div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      <input
                        type="text"
                        value={spouseFirstName}
                        onChange={(e) => setSpouseFirstName(e.target.value)}
                        placeholder="የአጋር ስም"
                        className={inputCls}
                      />
                      <input
                        type="text"
                        value={spouseFatherName}
                        onChange={(e) => setSpouseFatherName(e.target.value)}
                        placeholder="የአባት ስም"
                        className={inputCls}
                      />
                      <input
                        type="text"
                        value={spouseGrandfatherName}
                        onChange={(e) => setSpouseGrandfatherName(e.target.value)}
                        placeholder="የአያት ስም"
                        className={inputCls}
                      />
                      <input
                        type="tel"
                        value={spousePhone}
                        onChange={(e) => setSpousePhone(e.target.value)}
                        placeholder="ስልክ (+251)"
                        className={`${inputCls} font-mono-num`}
                      />
                      <input
                        type="text"
                        value={spouseBirthDate}
                        onChange={(e) => setSpouseBirthDate(e.target.value)}
                        placeholder="የትውልድ ቀን"
                        className={inputCls}
                      />
                      <input
                        type="text"
                        value={spouseOccupation}
                        onChange={(e) => setSpouseOccupation(e.target.value)}
                        placeholder="የትዳር ጓደኛ ሙያ / ስራ"
                        className={inputCls}
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      <input
                        type="text"
                        value={spouseMotherFirstName}
                        onChange={(e) => setSpouseMotherFirstName(e.target.value)}
                        placeholder="የአጋር እናት ስም"
                        className={inputCls}
                      />
                      <input
                        type="text"
                        value={spouseMotherFatherName}
                        onChange={(e) => setSpouseMotherFatherName(e.target.value)}
                        placeholder="የእናት አባት ስም"
                        className={inputCls}
                      />
                      <input
                        type="text"
                        value={spouseMotherGrandfatherName}
                        onChange={(e) => setSpouseMotherGrandfatherName(e.target.value)}
                        placeholder="የእናት አያት ስም"
                        className={inputCls}
                      />
                    </div>

                    <input
                      type="text"
                      value={spouseWorkplace}
                      onChange={(e) => setSpouseWorkplace(e.target.value)}
                      placeholder="የትዳር ጓደኛ የቢሮ / ስራ ቦታ ስም"
                      className={inputCls}
                    />
                  </div>
                )}
              </div>

              {/* Children / Dependents (Conditional) */}
              <div className="p-4 rounded-2xl bg-white/[0.05] border border-white/12 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-xs font-bold text-[#8ef0d6]">
                    ልጅ ወይም ከእርስዎ በታች የሚተዳደር አካል አለ?
                  </h3>
                  <div className="flex items-center gap-4 text-xs font-semibold">
                    <label className="inline-flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="radio"
                        checked={hasChildren}
                        onChange={() => setHasChildren(true)}
                      />
                      አዎ
                    </label>
                    <label className="inline-flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="radio"
                        checked={!hasChildren}
                        onChange={() => setHasChildren(false)}
                      />
                      አይደለም
                    </label>
                  </div>
                </div>

                {hasChildren && (
                  <div className="pt-3 border-t border-white/10 space-y-2.5">
                    {childrenList.map((child, idx) => (
                      <div
                        key={idx}
                        className="p-3 rounded-xl bg-white/[0.04] border border-white/10 grid grid-cols-1 sm:grid-cols-12 gap-2 items-center"
                      >
                        <input
                          type="text"
                          value={child.fullName}
                          onChange={(e) => {
                            const next = [...childrenList];
                            next[idx] = { ...next[idx], fullName: e.target.value };
                            setChildrenList(next);
                          }}
                          placeholder="የልጅ ሙሉ ስም"
                          className={`${inputCls} sm:col-span-4`}
                        />
                        <select
                          value={child.gender}
                          onChange={(e) => {
                            const next = [...childrenList];
                            next[idx] = {
                              ...next[idx],
                              gender: e.target.value as 'ወንድ' | 'ሴት' | '',
                            };
                            setChildrenList(next);
                          }}
                          className={`${inputCls} sm:col-span-2`}
                        >
                          <option value="">ጾታ</option>
                          <option value="ወንድ">ወንድ</option>
                          <option value="ሴት">ሴት</option>
                        </select>
                        <input
                          type="text"
                          value={child.birthDate}
                          onChange={(e) => {
                            const next = [...childrenList];
                            next[idx] = { ...next[idx], birthDate: e.target.value };
                            setChildrenList(next);
                          }}
                          placeholder="ልደት / እድሜ"
                          className={`${inputCls} sm:col-span-2`}
                        />
                        <input
                          type="text"
                          value={child.note}
                          onChange={(e) => {
                            const next = [...childrenList];
                            next[idx] = { ...next[idx], note: e.target.value };
                            setChildrenList(next);
                          }}
                          placeholder="ት/ቤት / ማስታወሻ"
                          className={`${inputCls} sm:col-span-3`}
                        />
                        <div className="sm:col-span-1 flex justify-end">
                          {childrenList.length > 1 && (
                            <button
                              type="button"
                              onClick={() =>
                                setChildrenList((p) => p.filter((_, i) => i !== idx))
                              }
                              className="p-2 rounded-lg text-rose-300 hover:bg-rose-500/15"
                              aria-label="ልጅ አጥፋ"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                    {childrenList.length < 20 && (
                      <button
                        type="button"
                        onClick={() =>
                          setChildrenList((p) => [
                            ...p,
                            { fullName: '', gender: '', birthDate: '', note: '' },
                          ])
                        }
                        className="text-xs font-semibold text-[#8ef0d6] inline-flex items-center gap-1 hover:underline cursor-pointer"
                      >
                        <Plus className="w-4 h-4" /> ሌላ ልጅ / ተጠሪ ጨምር
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ================= STEP 4 ================= */}
          {step === 4 && (
            <div className="p-4 rounded-2xl bg-white/[0.05] border border-white/12 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-xs font-bold text-[#8ef0d6]">
                  ከሌላ ቤተክርስቲያን በዝውውር ነው የሚመጡት?
                </h3>
                <div className="flex items-center gap-4 text-xs font-semibold">
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="radio"
                      checked={isTransfer}
                      onChange={() => setIsTransfer(true)}
                    />
                    አዎ
                  </label>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="radio"
                      checked={!isTransfer}
                      onChange={() => setIsTransfer(false)}
                    />
                    አይደለም
                  </label>
                </div>
              </div>

              {isTransfer ? (
                <div className="pt-3 border-t border-white/10 space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label className={labelCls}>ቀድሞ ሲገለገሉበት የነበረው ቤ/ክ ስም</label>
                      <input
                        type="text"
                        value={prevChurchName}
                        onChange={(e) => setPrevChurchName(e.target.value)}
                        placeholder="የቤተክርስቲያን ስም"
                        className={inputCls}
                      />
                    </div>
                    <div>
                      <label className={labelCls}>የለቀቁበት ቀን</label>
                      <input
                        type="text"
                        value={prevChurchLeftDate}
                        onChange={(e) => setPrevChurchLeftDate(e.target.value)}
                        placeholder="ለምሳሌ፡ ሐምሌ 2016"
                        className={inputCls}
                      />
                    </div>
                  </div>

                  <div className="pt-2 border-t border-white/10 space-y-2">
                    <p className="text-[11px] font-semibold text-white/75">
                      የቀድሞ ቤተክርስቲያን ማጣሪያ ተጠሪ
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      <select
                        value={prevRefTitle}
                        onChange={(e) => setPrevRefTitle(e.target.value)}
                        className={inputCls}
                      >
                        <option value="">ማዕረግ</option>
                        {PERSON_TITLES.map((t) => (
                          <option key={t} value={t}>
                            {t}
                          </option>
                        ))}
                      </select>
                      <input
                        type="text"
                        value={prevRefFullName}
                        onChange={(e) => setPrevRefFullName(e.target.value)}
                        placeholder="ሙሉ ስም"
                        className={inputCls}
                      />
                      <input
                        type="tel"
                        value={prevRefPhone}
                        onChange={(e) => setPrevRefPhone(e.target.value)}
                        placeholder="ስልክ (+251)"
                        className={`${inputCls} font-mono-num`}
                      />
                    </div>
                  </div>

                  <div className="pt-2 border-t border-white/10 space-y-2">
                    <p className="text-[11px] font-semibold text-white/75">የለቀቁበት ምክንያት</p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {PREV_LEAVE_REASONS.map((reason) => (
                        <label
                          key={reason}
                          className={`p-2.5 rounded-xl border text-xs font-medium flex items-center gap-2 cursor-pointer ${
                            prevLeaveReason === reason
                              ? 'bg-[#3cc4b4]/25 border-[#7ee8d0]/60 text-[#8ef0d6]'
                              : 'bg-white/[0.04] border-white/12 text-white/78'
                          }`}
                        >
                          <input
                            type="radio"
                            name="prevLeaveReason"
                            checked={prevLeaveReason === reason}
                            onChange={() => setPrevLeaveReason(reason)}
                          />
                          <span>{reason}</span>
                        </label>
                      ))}
                    </div>
                    {prevLeaveReason === 'ሌሎችም' && (
                      <input
                        type="text"
                        value={prevLeaveReasonOther}
                        onChange={(e) => setPrevLeaveReasonOther(e.target.value)}
                        placeholder="ሌላ ምክንያት ካለ እዚህ ይግለጹ..."
                        className={inputCls}
                      />
                    )}
                  </div>

                  <div>
                    <label className={labelCls}>የመሸኛ ደብዳቤ ሁኔታ / ማስታወሻ</label>
                    <input
                      type="text"
                      value={prevTransferLetterNote}
                      onChange={(e) => setPrevTransferLetterNote(e.target.value)}
                      placeholder="ለምሳሌ፡ ሸኚ ደብዳቤ ገብቷል / በሂደት ላይ"
                      className={inputCls}
                    />
                  </div>
                </div>
              ) : (
                <p className="text-xs text-white/60 py-2">
                  በዝውውር ካልሆነ ወደ ቀጣዩ ደረጃ (ወቅታዊ ተሳትፎ እና አገልግሎት) መቀጠል ይችላሉ።
                </p>
              )}
            </div>
          )}

          {/* ================= STEP 5 ================= */}
          {step === 5 && (
            <div className="space-y-5">
              {/* Spiritual Life */}
              <div className="p-4 rounded-2xl bg-white/[0.05] border border-white/12 space-y-3">
                <h3 className="text-xs font-bold text-[#8ef0d6]">የመንፈሳዊ ህይወት መረጃ</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className={labelCls}>የቀድሞ እምነት</label>
                    <select
                      value={previousFaith}
                      onChange={(e) => setPreviousFaith(e.target.value)}
                      className={inputCls}
                    >
                      <option value="">ይምረጡ</option>
                      {PREVIOUS_FAITH_OPTIONS.map((f) => (
                        <option key={f} value={f}>
                          {f}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className={labelCls}>ደህንነት ያገኙበት ቀን</label>
                    <input
                      type="text"
                      value={salvationDate}
                      onChange={(e) => setSalvationDate(e.target.value)}
                      placeholder="ለምሳሌ፡ መስከረም 2010"
                      className={inputCls}
                    />
                  </div>
                </div>

                {/* Conditional Baptism */}
                <div className="pt-2 border-t border-white/10 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-white">ተጠምቀዋል?</span>
                    <div className="flex items-center gap-4 text-xs font-semibold">
                      <label className="inline-flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="radio"
                          checked={baptized}
                          onChange={() => setBaptized(true)}
                        />
                        አዎ
                      </label>
                      <label className="inline-flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="radio"
                          checked={!baptized}
                          onChange={() => setBaptized(false)}
                        />
                        አይደለም
                      </label>
                    </div>
                  </div>
                  {baptized && (
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      <input
                        type="text"
                        value={baptizedChurch}
                        onChange={(e) => setBaptizedChurch(e.target.value)}
                        placeholder="የተጠመቁበት ቤተክርስቲያን"
                        className={inputCls}
                      />
                      <input
                        type="text"
                        value={baptismDate}
                        onChange={(e) => setBaptismDate(e.target.value)}
                        placeholder="ጥምቀት የተከናወነበት ቀን"
                        className={inputCls}
                      />
                      <input
                        type="text"
                        value={membershipDate}
                        onChange={(e) => setMembershipDate(e.target.value)}
                        placeholder="አባል የሆኑበት ቀን"
                        className={inputCls}
                      />
                    </div>
                  )}
                </div>

                {mode === 'create' && (
                  <div className="pt-2 border-t border-white/10 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label className={labelCls}>መንፈሳዊ ደረጃ</label>
                      <select
                        value={spiritualStage}
                        onChange={(e) => setSpiritualStage(e.target.value as SpiritualStage)}
                        className={inputCls}
                      >
                        {SPIRITUAL_STAGES.map((st) => (
                          <option key={st} value={st}>
                            {st}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className={labelCls}>መነሻ ህብረት / ትምህርት (አማራጭ)</label>
                      <select
                        value={deptId}
                        onChange={(e) => setDeptId(e.target.value as DeptId | '')}
                        className={inputCls}
                      >
                        <option value="">አይመደብ</option>
                        {departments.map((d) => (
                          <option key={d.id} value={d.id}>
                            {d.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                )}
              </div>

              {/* Home Fellowship (Conditional) */}
              <div className="p-4 rounded-2xl bg-white/[0.05] border border-white/12 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-xs font-bold text-[#8ef0d6]">በቤት ህብረት ይሳተፋሉ?</h3>
                  <div className="flex items-center gap-4 text-xs font-semibold">
                    <label className="inline-flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="radio"
                        checked={inHomeFellowship}
                        onChange={() => setInHomeFellowship(true)}
                      />
                      አዎ
                    </label>
                    <label className="inline-flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="radio"
                        checked={!inHomeFellowship}
                        onChange={() => setInHomeFellowship(false)}
                      />
                      አይደለም
                    </label>
                  </div>
                </div>
                {inHomeFellowship && (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <select
                      value={homeFellowshipType}
                      onChange={(e) => setHomeFellowshipType(e.target.value)}
                      className={inputCls}
                    >
                      <option value="">የቤት ህብረት አይነት</option>
                      {HOME_FELLOWSHIP_TYPES.map((t) => (
                        <option key={t} value={t}>
                          {t}
                        </option>
                      ))}
                    </select>
                    <input
                      type="text"
                      value={homeFellowshipLeader}
                      onChange={(e) => setHomeFellowshipLeader(e.target.value)}
                      placeholder="የህብረቱ አስተባባሪ ስም"
                      className={inputCls}
                    />
                    <input
                      type="text"
                      value={homeFellowshipJoinDate}
                      onChange={(e) => setHomeFellowshipJoinDate(e.target.value)}
                      placeholder="ህብረቱን የተቀላቀሉበት ቀን"
                      className={inputCls}
                    />
                  </div>
                )}
              </div>

              {/* Current Ministry */}
              <div className="p-4 rounded-2xl bg-white/[0.05] border border-white/12 space-y-3">
                <h3 className="text-xs font-bold text-[#8ef0d6]">የአገልግሎት ተሳትፎ መረጃ</h3>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <input
                    type="text"
                    value={currentMinistry}
                    onChange={(e) => setCurrentMinistry(e.target.value)}
                    placeholder="በአሁኑ ሰዓት የሚያገለግሉበት ክፍል"
                    className={inputCls}
                  />
                  <input
                    type="text"
                    value={currentMinistryStartDate}
                    onChange={(e) => setCurrentMinistryStartDate(e.target.value)}
                    placeholder="አገልግሎቱን የጀመሩበት ቀን"
                    className={inputCls}
                  />
                  <input
                    type="text"
                    value={currentMinistryRole}
                    onChange={(e) => setCurrentMinistryRole(e.target.value)}
                    placeholder="ድርሻ (ለምሳሌ፡ መሪ / አባል)"
                    className={inputCls}
                  />
                </div>
                <input
                  type="text"
                  value={talentsAndGifts}
                  onChange={(e) => setTalentsAndGifts(e.target.value)}
                  placeholder="ተሰጥኦ እና ችሎታ (ለምሳሌ፡ ስዕል፣ ሙዚቃ፣ ማስተማር...)"
                  className={inputCls}
                />
              </div>

              {/* 6 Collapsible Serving Interest Accordions */}
              <div className="p-4 rounded-2xl bg-white/[0.05] border border-white/12 space-y-2.5">
                <div className="flex items-center justify-between gap-2 mb-1">
                  <h3 className="text-xs font-bold text-[#8ef0d6]">
                    ማገልገል የሚፈልጉበት የአገልግሎት ክፍል
                  </h3>
                  <span className="text-[11px] font-semibold text-white/65">
                    {servingInterests.length} ተመርጧል
                  </span>
                </div>

                {SERVING_INTEREST_CATEGORIES.map((cat) => {
                  const isOpen = Boolean(openCategories[cat.id]);
                  const selectedInCat = cat.items.filter((i) =>
                    servingInterests.includes(i)
                  ).length;
                  return (
                    <div
                      key={cat.id}
                      className="rounded-xl border border-white/12 bg-white/[0.03] overflow-hidden"
                    >
                      <button
                        type="button"
                        onClick={() => toggleCategory(cat.id)}
                        className="w-full px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs font-bold text-white hover:bg-white/[0.06] cursor-pointer"
                      >
                        <span className="inline-flex items-center gap-2">
                          {isOpen ? (
                            <ChevronDown className="w-4 h-4 text-[#8ef0d6]" />
                          ) : (
                            <ChevronRight className="w-4 h-4 text-white/60" />
                          )}
                          {cat.title}
                        </span>
                        {selectedInCat > 0 && (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-[#3cc4b4]/25 text-[#8ef0d6]">
                            {selectedInCat}
                          </span>
                        )}
                      </button>
                      {isOpen && (
                        <div className="px-3.5 pb-3 pt-1 grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                          {cat.items.map((item) => {
                            const checked = servingInterests.includes(item);
                            return (
                              <label
                                key={item}
                                className={`px-2.5 py-2 rounded-lg text-xs flex items-center gap-2 cursor-pointer transition-colors ${
                                  checked
                                    ? 'bg-[#3cc4b4]/20 text-[#8ef0d6] font-semibold'
                                    : 'text-white/80 hover:bg-white/[0.05]'
                                }`}
                              >
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={() => toggleServingInterest(item)}
                                />
                                <span>{item}</span>
                              </label>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* FOOTER NAVIGATION */}
        <div className="p-4 border-t border-white/12 bg-white/[0.04] flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            {step > 1 && (
              <button
                type="button"
                onClick={() => setStep((s) => Math.max(1, s - 1))}
                className="min-h-[42px] px-4 py-2 rounded-xl border border-white/20 hover:bg-white/10 text-xs font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
                ተመለስ
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            {step < 5 ? (
              <button
                type="button"
                onClick={() => setStep((s) => Math.min(5, s + 1))}
                className="min-h-[42px] px-5 py-2 rounded-xl bg-white/14 hover:bg-white/22 text-xs font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer"
              >
                ቀጥል
                <ArrowRight className="w-4 h-4" />
              </button>
            ) : null}

            <button
              type="button"
              onClick={handleFinalSubmit}
              disabled={saving || processingPhoto || processingIdPhoto}
              className="min-h-[42px] px-5 py-2 rounded-xl spatial-mint-btn disabled:opacity-60 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Save className="w-4 h-4" />
              {saving
                ? 'በማስቀመጥ ላይ...'
                : mode === 'create'
                ? 'ሙሉ ቅጽ መዝግብ'
                : mode === 'apply'
                ? 'ማመልከቻ ላክ'
                : 'መረጃውን አስቀምጥ'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
