import React, { useEffect, useMemo, useState } from 'react';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  updateDoc,
} from 'firebase/firestore';
import {
  ArrowLeft,
  Briefcase,
  Camera,
  CreditCard,
  Download,
  Eye,
  FileSpreadsheet,
  MapPin,
  PhoneCall,
  Plus,
  Save,
  Search,
  Trash2,
  User,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { db } from '../firebase';
import {
  HR_EMPLOYMENT_TYPES,
  HrEmployee,
  HrEmployeeStatus,
  HrEmploymentType,
  computePayrollTotals,
} from '../types';
import { exportToCsv } from '../utils/exportCsv';
import { exportToExcel } from '../utils/exportExcel';
import { compressSquarePhoto } from '../utils/photoCompress';
import { AnimatedCounter } from './AnimatedCounter';

interface HrPayrollManagerProps {
  userUid: string;
  onNotify: (msg: string, isError?: boolean) => void;
}

type HrStep = 'personal' | 'address' | 'job' | 'bank' | 'compensation' | 'emergency';

const HR_STEPS: { id: HrStep; label: string; enLabel: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'personal', label: 'የሰራተኛ መረጃ', enLabel: 'Personal information', icon: User },
  { id: 'address', label: 'አድራሻ', enLabel: 'Address', icon: MapPin },
  { id: 'job', label: 'ስራ', enLabel: 'Job', icon: Briefcase },
  { id: 'bank', label: 'ባንክ እና ቲን', enLabel: 'Bank and TIN', icon: CreditCard },
  { id: 'compensation', label: 'ክፍያ', enLabel: 'Compensations', icon: Wallet },
  { id: 'emergency', label: 'የአደጋ ጊዜ ተጠሪ', enLabel: 'Emergency contact', icon: PhoneCall },
];

const TITLES = ['አቶ', 'ወ/ሮ', 'ወ/ት', 'መጋቢ', 'ቄስ', 'ዶ/ር', 'ኢ/ር', 'ወንድም', 'እህት'];
const MARITAL_OPTIONS: NonNullable<HrEmployee['maritalStatus']>[] = [
  'ያላገባ',
  'ያገባ',
  'የተፋታ',
  'አጋሩን በሞት የተለየ',
];

function emptyFormState(): Omit<HrEmployee, 'id' | 'fullName' | 'createdByUid' | 'createdAt' | 'updatedAt'> {
  const today = new Date().toISOString().slice(0, 10);
  return {
    employeeCode: `EMP-${String(Math.floor(100 + Math.random() * 900))}`,
    title: 'አቶ',
    firstName: '',
    fatherName: '',
    grandfatherName: '',
    gender: 'ወንድ',
    birthDate: '',
    nationality: 'ኢትዮጵያዊ',
    maritalStatus: 'ያላገባ',
    photoUrl: '',
    phone: '+251',
    email: '',
    address: '',
    jobTitle: '',
    department: '',
    hireDate: today,
    employmentType: 'FULL-TIME',
    status: 'ACTIVE',
    bankName: '',
    bankAccount: '',
    secondaryBankName: '',
    secondaryBankAccount: '',
    tinNumber: '',
    pensionId: '',
    grossSalary: 0,
    overtimeAllowance: 0,
    transportAllowance: 0,
    housingAllowance: 0,
    phoneAllowance: 0,
    bonusAllowance: 0,
    incomeTaxDeduction: 0,
    pensionDeduction: 0,
    providentFundDeduction: 0,
    penaltyOrLoanDeduction: 0,
    emergencyTitle: 'አቶ',
    emergencyFirstName: '',
    emergencyFatherName: '',
    emergencyGrandfatherName: '',
    emergencyRelationship: '',
    emergencyPhone: '+251',
    emergencyAddress: '',
  };
}

function buildEmployeeFirestorePayload(
  form: Omit<HrEmployee, 'id' | 'fullName' | 'createdByUid' | 'createdAt' | 'updatedAt'>,
  userUid: string,
  isCreate: boolean
): Record<string, unknown> {
  const cleanNum = (v: unknown) => {
    const n = Number(v ?? 0);
    if (!Number.isFinite(n) || n < 0) return 0;
    return Math.min(10000000, Math.round(n * 100) / 100);
  };
  const firstName = form.firstName.trim().slice(0, 60);
  const fatherName = form.fatherName.trim().slice(0, 60);
  const grandfatherName = (form.grandfatherName || '').trim().slice(0, 60);
  const fullName = [form.title?.trim(), firstName, fatherName, grandfatherName]
    .filter(Boolean)
    .join(' ')
    .slice(0, 180);

  const payload: Record<string, unknown> = {
    employeeCode: (form.employeeCode || 'EMP-001').trim().slice(0, 40),
    firstName,
    fatherName,
    fullName: fullName || `${firstName} ${fatherName}`.trim(),
    gender: form.gender || '',
    phone: (form.phone || '').trim().slice(0, 24),
    jobTitle: (form.jobTitle || 'ሰራተኛ').trim().slice(0, 120),
    hireDate: (form.hireDate || '').trim().slice(0, 32),
    employmentType: form.employmentType || 'FULL-TIME',
    status: form.status || 'ACTIVE',
    grossSalary: cleanNum(form.grossSalary),
    overtimeAllowance: cleanNum(form.overtimeAllowance),
    transportAllowance: cleanNum(form.transportAllowance),
    housingAllowance: cleanNum(form.housingAllowance),
    phoneAllowance: cleanNum(form.phoneAllowance),
    bonusAllowance: cleanNum(form.bonusAllowance),
    incomeTaxDeduction: cleanNum(form.incomeTaxDeduction),
    pensionDeduction: cleanNum(form.pensionDeduction),
    providentFundDeduction: cleanNum(form.providentFundDeduction),
    penaltyOrLoanDeduction: cleanNum(form.penaltyOrLoanDeduction),
    updatedAt: serverTimestamp(),
  };

  if (isCreate) {
    payload.createdByUid = userUid;
    payload.createdAt = serverTimestamp();
  }

  const optStrings: [string, string | undefined, number][] = [
    ['title', form.title, 40],
    ['grandfatherName', grandfatherName, 60],
    ['birthDate', form.birthDate, 32],
    ['nationality', form.nationality, 60],
    ['maritalStatus', form.maritalStatus, 40],
    ['photoUrl', form.photoUrl, 250000],
    ['email', form.email, 160],
    ['address', form.address, 200],
    ['department', form.department, 120],
    ['bankName', form.bankName, 100],
    ['bankAccount', form.bankAccount, 60],
    ['secondaryBankName', form.secondaryBankName, 100],
    ['secondaryBankAccount', form.secondaryBankAccount, 60],
    ['tinNumber', form.tinNumber, 40],
    ['pensionId', form.pensionId, 40],
    ['emergencyTitle', form.emergencyTitle, 40],
    ['emergencyFirstName', form.emergencyFirstName, 60],
    ['emergencyFatherName', form.emergencyFatherName, 60],
    ['emergencyGrandfatherName', form.emergencyGrandfatherName, 60],
    ['emergencyRelationship', form.emergencyRelationship, 60],
    ['emergencyPhone', form.emergencyPhone, 24],
    ['emergencyAddress', form.emergencyAddress, 200],
  ];

  for (const [key, val, max] of optStrings) {
    const clean = (val || '').trim();
    if (clean.length > 0 && clean.length <= max) {
      payload[key] = clean;
    } else if (!isCreate) {
      payload[key] = '';
    }
  }
  return payload;
}

function fmtMoney(n: number): string {
  return n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export const HrPayrollManager: React.FC<HrPayrollManagerProps> = ({ userUid, onNotify }) => {
  const [employees, setEmployees] = useState<HrEmployee[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | HrEmployeeStatus>('ALL');

  // Detail view
  const [selectedEmpId, setSelectedEmpId] = useState<string | null>(null);
  const [detailTab, setDetailTab] = useState<HrStep>('personal');
  const [editDraft, setEditDraft] = useState(emptyFormState());
  const [savingEdit, setSavingEdit] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  // Registration modal
  const [modalOpen, setModalOpen] = useState(false);
  const [modalStep, setModalStep] = useState<number>(0);
  const [form, setForm] = useState(emptyFormState());
  const [savingNew, setSavingNew] = useState(false);

  useEffect(() => {
    setLoading(true);
    const q = query(collection(db, 'hr_employees'), limit(200));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list: HrEmployee[] = [];
        snap.forEach((d) => list.push({ ...(d.data() as HrEmployee), id: d.id }));
        list.sort((a, b) => a.employeeCode.localeCompare(b.employeeCode, 'en'));
        setEmployees(list);
        setLoading(false);
      },
      (err) => {
        console.warn('hr_employees read error:', err.message);
        setLoading(false);
      }
    );
    return () => unsub();
  }, []);

  const selectedEmployee = useMemo(
    () => employees.find((e) => e.id === selectedEmpId) || null,
    [employees, selectedEmpId]
  );

  useEffect(() => {
    if (!selectedEmployee) return;
    setEditDraft({
      employeeCode: selectedEmployee.employeeCode || '',
      title: selectedEmployee.title || '',
      firstName: selectedEmployee.firstName || '',
      fatherName: selectedEmployee.fatherName || '',
      grandfatherName: selectedEmployee.grandfatherName || '',
      gender: selectedEmployee.gender || 'ወንድ',
      birthDate: selectedEmployee.birthDate || '',
      nationality: selectedEmployee.nationality || '',
      maritalStatus: selectedEmployee.maritalStatus || '',
      photoUrl: selectedEmployee.photoUrl || '',
      phone: selectedEmployee.phone || '',
      email: selectedEmployee.email || '',
      address: selectedEmployee.address || '',
      jobTitle: selectedEmployee.jobTitle || '',
      department: selectedEmployee.department || '',
      hireDate: selectedEmployee.hireDate || '',
      employmentType: selectedEmployee.employmentType || 'FULL-TIME',
      status: selectedEmployee.status || 'ACTIVE',
      bankName: selectedEmployee.bankName || '',
      bankAccount: selectedEmployee.bankAccount || '',
      secondaryBankName: selectedEmployee.secondaryBankName || '',
      secondaryBankAccount: selectedEmployee.secondaryBankAccount || '',
      tinNumber: selectedEmployee.tinNumber || '',
      pensionId: selectedEmployee.pensionId || '',
      grossSalary: Number(selectedEmployee.grossSalary || 0),
      overtimeAllowance: Number(selectedEmployee.overtimeAllowance || 0),
      transportAllowance: Number(selectedEmployee.transportAllowance || 0),
      housingAllowance: Number(selectedEmployee.housingAllowance || 0),
      phoneAllowance: Number(selectedEmployee.phoneAllowance || 0),
      bonusAllowance: Number(selectedEmployee.bonusAllowance || 0),
      incomeTaxDeduction: Number(selectedEmployee.incomeTaxDeduction || 0),
      pensionDeduction: Number(selectedEmployee.pensionDeduction || 0),
      providentFundDeduction: Number(selectedEmployee.providentFundDeduction || 0),
      penaltyOrLoanDeduction: Number(selectedEmployee.penaltyOrLoanDeduction || 0),
      emergencyTitle: selectedEmployee.emergencyTitle || '',
      emergencyFirstName: selectedEmployee.emergencyFirstName || '',
      emergencyFatherName: selectedEmployee.emergencyFatherName || '',
      emergencyGrandfatherName: selectedEmployee.emergencyGrandfatherName || '',
      emergencyRelationship: selectedEmployee.emergencyRelationship || '',
      emergencyPhone: selectedEmployee.emergencyPhone || '',
      emergencyAddress: selectedEmployee.emergencyAddress || '',
    });
  }, [selectedEmployee]);

  const stats = useMemo(() => {
    const active = employees.filter((e) => e.status === 'ACTIVE');
    const former = employees.filter((e) => e.status === 'FORMER');
    let sumGross = 0;
    let sumAllow = 0;
    let sumDeduct = 0;
    let sumNet = 0;
    for (const e of active) {
      const t = computePayrollTotals(e);
      sumGross += t.gross;
      sumAllow += t.totalAllowances;
      sumDeduct += t.totalDeductions;
      sumNet += t.netPay;
    }
    return { total: employees.length, activeCount: active.length, formerCount: former.length, sumGross, sumAllow, sumDeduct, sumNet };
  }, [employees]);

  const filteredEmployees = useMemo(() => {
    const q = search.trim().toLowerCase();
    return employees.filter((e) => {
      if (statusFilter !== 'ALL' && e.status !== statusFilter) return false;
      if (!q) return true;
      return (
        e.fullName.toLowerCase().includes(q) ||
        e.employeeCode.toLowerCase().includes(q) ||
        e.jobTitle.toLowerCase().includes(q) ||
        e.phone.toLowerCase().includes(q)
      );
    });
  }, [employees, search, statusFilter]);

  const handlePhotoUpload = async (
    file: File | undefined,
    setter: (dataUrl: string) => void
  ) => {
    if (!file) return;
    try {
      const dataUrl = await compressSquarePhoto(file, 300, 0.8);
      setter(dataUrl);
      onNotify('ፎቶው በተሳካ ሁኔታ ተዘጋጅቷል።');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'ፎቶውን ማዘጋጀት አልተቻለም።', true);
    }
  };

  const handleCreateEmployee = async () => {
    if (!form.firstName.trim() || !form.fatherName.trim()) {
      setModalStep(0);
      onNotify('እባክዎ የሰራተኛውን ስም እና የአባት ስም ያስገቡ።', true);
      return;
    }
    if (!form.jobTitle.trim()) {
      setModalStep(2);
      onNotify('እባክዎ የስራ ሃላፊነቱን (Job Title) ያስገቡ።', true);
      return;
    }
    setSavingNew(true);
    try {
      const payload = buildEmployeeFirestorePayload(form, userUid, true);
      await addDoc(collection(db, 'hr_employees'), payload);
      onNotify(`ሰራተኛው «${String(payload.fullName)}» በተሳካ ሁኔታ ተመዝግቧል!`);
      setModalOpen(false);
      setModalStep(0);
      setForm(emptyFormState());
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'ሰራተኛውን መመዝገብ አልተቻለም።', true);
    } finally {
      setSavingNew(false);
    }
  };

  const handleSaveDetailEdits = async () => {
    if (!selectedEmployee) return;
    if (!editDraft.firstName.trim() || !editDraft.fatherName.trim() || !editDraft.jobTitle.trim()) {
      onNotify('ስም፣ የአባት ስም እና የስራ ሃላፊነት ባዶ መሆን አይችሉም።', true);
      return;
    }
    setSavingEdit(true);
    try {
      const payload = buildEmployeeFirestorePayload(editDraft, userUid, false);
      await updateDoc(doc(db, 'hr_employees', selectedEmployee.id), payload);
      onNotify('የሰራተኛው መረጃ ተዘምኗል!');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'መረጃውን ማዘመን አልተቻለም።', true);
    } finally {
      setSavingEdit(false);
    }
  };

  const handleToggleEmployeeStatus = async () => {
    if (!selectedEmployee) return;
    const nextStatus: HrEmployeeStatus = selectedEmployee.status === 'ACTIVE' ? 'FORMER' : 'ACTIVE';
    try {
      await updateDoc(doc(db, 'hr_employees', selectedEmployee.id), {
        status: nextStatus,
        updatedAt: serverTimestamp(),
      });
      onNotify(
        nextStatus === 'ACTIVE'
          ? 'ሰራተኛው ወደ ስራ ላይ (ACTIVE) ተመልሷል።'
          : 'ሰራተኛው ወደ የቀድሞ (FORMER) ተቀይሯል።'
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'ሁኔታውን መቀየር አልተቻለም።', true);
    }
  };

  const handleDeleteEmployee = async () => {
    if (!selectedEmployee) return;
    setDeleting(true);
    try {
      await deleteDoc(doc(db, 'hr_employees', selectedEmployee.id));
      onNotify(`«${selectedEmployee.fullName}» ከሰራተኞች መዝገብ ተሰርዟል።`);
      setConfirmDelete(false);
      setSelectedEmpId(null);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'መሰረዝ አልተቻለም።', true);
    } finally {
      setDeleting(false);
    }
  };

  const handleExportPayroll = (format: 'csv' | 'excel') => {
    const headers = [
      'የመታወቂያ ቁጥር',
      'ሙሉ ስም',
      'የስራ ሃላፊነት',
      'የቅጥር አይነት',
      'የደመወዝ ጣራ (Gross)',
      'ጥቅማጥቅም (Allowances)',
      'ተቀናሽ (Deductions)',
      'የተጣራ (Net Pay)',
      'ሁኔታ',
      'የተቀጠረበት ቀን',
      'ባንክ',
      'አካውንት ቁጥር',
      'ቲን (TIN)',
    ];
    const rows = filteredEmployees.map((e) => {
      const t = computePayrollTotals(e);
      return [
        e.employeeCode,
        e.fullName,
        e.jobTitle,
        e.employmentType,
        fmtMoney(t.gross),
        fmtMoney(t.totalAllowances),
        fmtMoney(t.totalDeductions),
        fmtMoney(t.netPay),
        e.status,
        e.hireDate,
        e.bankName || '—',
        e.bankAccount || '—',
        e.tinNumber || '—',
      ];
    });
    if (format === 'csv') {
      exportToCsv('church-hr-payroll', headers, rows);
    } else {
      exportToExcel({
        filename: 'church-hr-payroll',
        title: 'የሰራተኞች እና የደመወዝ ክፍያ ዝርዝር (Payroll)',
        headers,
        rows,
        summaryText: `ጠቅላላ የተጣራ (Active Net): ${fmtMoney(stats.sumNet)} ETB`,
      });
    }
    onNotify(`የደመወዝ ዝርዝር (${format.toUpperCase()}) ወርዷል።`);
  };

  // Shared 6-step field renderer used by BOTH Create modal and Detail editor tabs
  const renderStepFields = (
    step: HrStep,
    data: typeof form,
    onChange: (patch: Partial<typeof form>) => void
  ) => {
    const live = computePayrollTotals(data);
    if (step === 'personal') {
      return (
        <div className="space-y-3.5">
          <div className="flex flex-wrap items-center gap-4">
            <label className="relative w-20 h-20 rounded-full border-2 border-dashed border-[#7ee8d0]/45 bg-white/[0.06] flex flex-col items-center justify-center cursor-pointer overflow-hidden shrink-0 hover:bg-white/[0.1]">
              {data.photoUrl ? (
                <img src={data.photoUrl} alt="Staff" className="w-full h-full object-cover" />
              ) : (
                <>
                  <Camera className="w-5 h-5 text-[#8ef0d6]" />
                  <span className="text-[9px] text-white/65 mt-0.5">ፎቶ</span>
                </>
              )}
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) =>
                  void handlePhotoUpload(e.target.files?.[0], (url) => onChange({ photoUrl: url }))
                }
              />
            </label>
            <div className="flex-1 min-w-[200px] grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] font-semibold text-white/75 mb-1">የመታወቂያ ቁጥር *</label>
                <input
                  type="text"
                  value={data.employeeCode}
                  onChange={(e) => onChange({ employeeCode: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl ecms-input text-xs font-mono-num"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-white/75 mb-1">ማዕረግ</label>
                <select
                  value={data.title || ''}
                  onChange={(e) => onChange({ title: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl ecms-input text-xs"
                >
                  <option value="">—</option>
                  {TITLES.map((t) => (
                    <option key={t} value={t}>{t}</option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <div>
              <label className="block text-[11px] font-semibold text-white/75 mb-1">ስም *</label>
              <input
                type="text"
                value={data.firstName}
                onChange={(e) => onChange({ firstName: e.target.value })}
                className="w-full px-3 py-2 rounded-xl ecms-input text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-white/75 mb-1">የአባት ስም *</label>
              <input
                type="text"
                value={data.fatherName}
                onChange={(e) => onChange({ fatherName: e.target.value })}
                className="w-full px-3 py-2 rounded-xl ecms-input text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-white/75 mb-1">የአያት ስም</label>
              <input
                type="text"
                value={data.grandfatherName || ''}
                onChange={(e) => onChange({ grandfatherName: e.target.value })}
                className="w-full px-3 py-2 rounded-xl ecms-input text-xs"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
            <div>
              <label className="block text-[11px] font-semibold text-white/75 mb-1">ጾታ</label>
              <select
                value={data.gender}
                onChange={(e) => onChange({ gender: e.target.value as 'ወንድ' | 'ሴት' | '' })}
                className="w-full px-3 py-2 rounded-xl ecms-input text-xs"
              >
                <option value="ወንድ">ወንድ</option>
                <option value="ሴት">ሴት</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-white/75 mb-1">የትውልድ ቀን</label>
              <input
                type="date"
                value={data.birthDate || ''}
                onChange={(e) => onChange({ birthDate: e.target.value })}
                className="w-full px-3 py-2 rounded-xl ecms-input text-xs font-mono-num"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-white/75 mb-1">ዜግነት</label>
              <input
                type="text"
                value={data.nationality || ''}
                onChange={(e) => onChange({ nationality: e.target.value })}
                className="w-full px-3 py-2 rounded-xl ecms-input text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-white/75 mb-1">የጋብቻ ሁኔታ</label>
              <select
                value={data.maritalStatus || ''}
                onChange={(e) => onChange({ maritalStatus: e.target.value as HrEmployee['maritalStatus'] })}
                className="w-full px-3 py-2 rounded-xl ecms-input text-xs"
              >
                <option value="">—</option>
                {MARITAL_OPTIONS.map((m) => (
                  <option key={m} value={m}>{m}</option>
                ))}
              </select>
            </div>
          </div>
        </div>
      );
    }

    if (step === 'address') {
      return (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-[11px] font-semibold text-white/75 mb-1">ስልክ ቁጥር *</label>
            <input
              type="tel"
              value={data.phone}
              onChange={(e) => onChange({ phone: e.target.value })}
              placeholder="+2519..."
              className="w-full px-3 py-2 rounded-xl ecms-input text-xs font-mono-num"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-white/75 mb-1">ኢሜይል</label>
            <input
              type="email"
              value={data.email || ''}
              onChange={(e) => onChange({ email: e.target.value })}
              placeholder="name@example.com"
              className="w-full px-3 py-2 rounded-xl ecms-input text-xs"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-[11px] font-semibold text-white/75 mb-1">የመኖሪያ አድራሻ</label>
            <input
              type="text"
              value={data.address || ''}
              onChange={(e) => onChange({ address: e.target.value })}
              placeholder="ክ/ከተማ፣ ወረዳ፣ ሰፈር / የቤት ቁጥር"
              className="w-full px-3 py-2 rounded-xl ecms-input text-xs"
            />
          </div>
        </div>
      );
    }

    if (step === 'job') {
      return (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-[11px] font-semibold text-white/75 mb-1">የስራ ሃላፊነት (Job Title) *</label>
            <input
              type="text"
              value={data.jobTitle}
              onChange={(e) => onChange({ jobTitle: e.target.value })}
              placeholder="ምሳሌ፡ ጽህፈት ቤት ኃላፊ / ሂሳብ ሹም / ጥበቃ"
              className="w-full px-3 py-2 rounded-xl ecms-input text-xs"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-white/75 mb-1">ክፍል / ዘርፍ</label>
            <input
              type="text"
              value={data.department || ''}
              onChange={(e) => onChange({ department: e.target.value })}
              placeholder="ምሳሌ፡ አስተዳደር / ፋይናንስ / ጥበቃ"
              className="w-full px-3 py-2 rounded-xl ecms-input text-xs"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-white/75 mb-1">የተቀጠረበት ቀን</label>
            <input
              type="date"
              value={data.hireDate}
              onChange={(e) => onChange({ hireDate: e.target.value })}
              className="w-full px-3 py-2 rounded-xl ecms-input text-xs font-mono-num"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-white/75 mb-1">የቅጥር አይነት</label>
            <select
              value={data.employmentType}
              onChange={(e) => onChange({ employmentType: e.target.value as HrEmploymentType })}
              className="w-full px-3 py-2 rounded-xl ecms-input text-xs"
            >
              {HR_EMPLOYMENT_TYPES.map((t) => (
                <option key={t.id} value={t.id}>{t.label}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-white/75 mb-1">ሁኔታ</label>
            <select
              value={data.status}
              onChange={(e) => onChange({ status: e.target.value as HrEmployeeStatus })}
              className="w-full px-3 py-2 rounded-xl ecms-input text-xs"
            >
              <option value="ACTIVE">ACTIVE (በስራ ላይ)</option>
              <option value="FORMER">FORMER (የቀድሞ)</option>
            </select>
          </div>
        </div>
      );
    }

    if (step === 'bank') {
      return (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-[11px] font-semibold text-white/75 mb-1">ዋና ባንክ ስም</label>
            <input
              type="text"
              value={data.bankName || ''}
              onChange={(e) => onChange({ bankName: e.target.value })}
              placeholder="ምሳሌ፡ የኢትዮጵያ ንግድ ባንክ (CBE)"
              className="w-full px-3 py-2 rounded-xl ecms-input text-xs"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-white/75 mb-1">ዋና ባንክ አካውንት ቁጥር</label>
            <input
              type="text"
              value={data.bankAccount || ''}
              onChange={(e) => onChange({ bankAccount: e.target.value })}
              placeholder="1000..."
              className="w-full px-3 py-2 rounded-xl ecms-input text-xs font-mono-num"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-white/75 mb-1">ተጨማሪ ባንክ ስም</label>
            <input
              type="text"
              value={data.secondaryBankName || ''}
              onChange={(e) => onChange({ secondaryBankName: e.target.value })}
              className="w-full px-3 py-2 rounded-xl ecms-input text-xs"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-white/75 mb-1">ተጨማሪ ባንክ አካውንት</label>
            <input
              type="text"
              value={data.secondaryBankAccount || ''}
              onChange={(e) => onChange({ secondaryBankAccount: e.target.value })}
              className="w-full px-3 py-2 rounded-xl ecms-input text-xs font-mono-num"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-white/75 mb-1">ቲን ቁጥር (TIN)</label>
            <input
              type="text"
              value={data.tinNumber || ''}
              onChange={(e) => onChange({ tinNumber: e.target.value })}
              className="w-full px-3 py-2 rounded-xl ecms-input text-xs font-mono-num"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-white/75 mb-1">የጡረታ / መታወቂያ ቁጥር</label>
            <input
              type="text"
              value={data.pensionId || ''}
              onChange={(e) => onChange({ pensionId: e.target.value })}
              className="w-full px-3 py-2 rounded-xl ecms-input text-xs font-mono-num"
            />
          </div>
        </div>
      );
    }

    if (step === 'compensation') {
      const numInput = (key: keyof typeof form, label: string) => (
        <div>
          <label className="block text-[11px] font-semibold text-white/75 mb-1">{label}</label>
          <input
            type="number"
            min="0"
            step="0.01"
            value={Number(data[key] ?? 0) === 0 ? '' : String(data[key])}
            onChange={(e) => onChange({ [key]: e.target.value === '' ? 0 : Number(e.target.value) } as Partial<typeof form>)}
            placeholder="0.00"
            className="w-full px-3 py-2 rounded-xl ecms-input text-xs font-mono-num"
          />
        </div>
      );
      return (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {numInput('grossSalary', 'የደመወዝ ጣራ (Gross Salary — ETB) *')}
          </div>
          <div>
            <p className="text-[11px] font-bold text-[#8ef0d6] mb-2">ተጨማሪ / ጥቅማጥቅም (Allowances)</p>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              {numInput('overtimeAllowance', 'ተጨማሪ ሰዓት')}
              {numInput('transportAllowance', 'ትራንስፖርት')}
              {numInput('housingAllowance', 'የቤት አበል')}
              {numInput('phoneAllowance', 'ስልክ አበል')}
              {numInput('bonusAllowance', 'ቦነስ')}
            </div>
          </div>
          <div>
            <p className="text-[11px] font-bold text-rose-200 mb-2">ተቀናሾች (Deductions)</p>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {numInput('incomeTaxDeduction', 'ግብር (Tax)')}
              {numInput('pensionDeduction', 'ጡረታ')}
              {numInput('providentFundDeduction', 'ፕሮቪደንት ፈንድ')}
              {numInput('penaltyOrLoanDeduction', 'ቅጣት / ብድር')}
            </div>
          </div>
          <div className="rounded-2xl bg-[#3cc4b4]/15 border border-[#7ee8d0]/35 p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="text-[11px] text-white/80 space-x-3 font-mono-num">
              <span>ጠቅላላ ደመወዝ: <strong>{fmtMoney(live.gross)}</strong></span>
              <span className="text-[#8ef0d6]">+ጥቅማጥቅም: <strong>{fmtMoney(live.totalAllowances)}</strong></span>
              <span className="text-rose-200">-ተቀናሽ: <strong>{fmtMoney(live.totalDeductions)}</strong></span>
            </div>
            <div className="text-right">
              <p className="text-[10px] text-white/65">የተጣራ ደመወዝ (Net Pay)</p>
              <p className="text-lg font-bold text-[#8ef0d6] font-mono-num">{fmtMoney(live.netPay)} ETB</p>
            </div>
          </div>
        </div>
      );
    }

    // emergency
    return (
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label className="block text-[11px] font-semibold text-white/75 mb-1">ማዕረግ</label>
          <select
            value={data.emergencyTitle || ''}
            onChange={(e) => onChange({ emergencyTitle: e.target.value })}
            className="w-full px-3 py-2 rounded-xl ecms-input text-xs"
          >
            <option value="">—</option>
            {TITLES.map((t) => (
              <option key={t} value={t}>{t}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-[11px] font-semibold text-white/75 mb-1">ዝምድና (Relationship)</label>
          <input
            type="text"
            value={data.emergencyRelationship || ''}
            onChange={(e) => onChange({ emergencyRelationship: e.target.value })}
            placeholder="ምሳሌ፡ የትዳር አጋር / ወንድም / ወላጅ"
            className="w-full px-3 py-2 rounded-xl ecms-input text-xs"
          />
        </div>
        <div>
          <label className="block text-[11px] font-semibold text-white/75 mb-1">ስም</label>
          <input
            type="text"
            value={data.emergencyFirstName || ''}
            onChange={(e) => onChange({ emergencyFirstName: e.target.value })}
            className="w-full px-3 py-2 rounded-xl ecms-input text-xs"
          />
        </div>
        <div>
          <label className="block text-[11px] font-semibold text-white/75 mb-1">የአባት ስም</label>
          <input
            type="text"
            value={data.emergencyFatherName || ''}
            onChange={(e) => onChange({ emergencyFatherName: e.target.value })}
            className="w-full px-3 py-2 rounded-xl ecms-input text-xs"
          />
        </div>
        <div>
          <label className="block text-[11px] font-semibold text-white/75 mb-1">የአያት ስም</label>
          <input
            type="text"
            value={data.emergencyGrandfatherName || ''}
            onChange={(e) => onChange({ emergencyGrandfatherName: e.target.value })}
            className="w-full px-3 py-2 rounded-xl ecms-input text-xs"
          />
        </div>
        <div>
          <label className="block text-[11px] font-semibold text-white/75 mb-1">ስልክ ቁጥር</label>
          <input
            type="tel"
            value={data.emergencyPhone || ''}
            onChange={(e) => onChange({ emergencyPhone: e.target.value })}
            placeholder="+2519..."
            className="w-full px-3 py-2 rounded-xl ecms-input text-xs font-mono-num"
          />
        </div>
        <div className="sm:col-span-2">
          <label className="block text-[11px] font-semibold text-white/75 mb-1">አድራሻ</label>
          <input
            type="text"
            value={data.emergencyAddress || ''}
            onChange={(e) => onChange({ emergencyAddress: e.target.value })}
            className="w-full px-3 py-2 rounded-xl ecms-input text-xs"
          />
        </div>
      </div>
    );
  };

  // ================= DETAIL VIEW =================
  if (selectedEmployee) {
    const totals = computePayrollTotals(selectedEmployee);
    return (
      <div className="space-y-5">
        <button
          type="button"
          onClick={() => {
            setSelectedEmpId(null);
            setConfirmDelete(false);
          }}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#8ef0d6] hover:text-white cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          ወደ ሰራተኞች ዝርዝር ተመለስ
        </button>

        {/* Header Profile Card */}
        <section className="glass-panel rounded-[24px] p-6 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex flex-wrap items-center gap-4">
              {selectedEmployee.photoUrl ? (
                <img
                  src={selectedEmployee.photoUrl}
                  alt={selectedEmployee.fullName}
                  className="w-20 h-20 rounded-full object-cover border-2 border-[#7ee8d0]/50 shadow-md"
                />
              ) : (
                <div className="w-20 h-20 rounded-full bg-gradient-to-br from-[#13747c] to-[#3cc4b4] border-2 border-white/20 text-white text-2xl font-bold flex items-center justify-center">
                  {selectedEmployee.firstName.charAt(0)}
                </div>
              )}
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-xl font-bold text-white">{selectedEmployee.fullName}</h2>
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${
                      selectedEmployee.status === 'ACTIVE'
                        ? 'bg-emerald-500/20 text-[#8ef0d6] border-[#7ee8d0]/40'
                        : 'bg-rose-500/20 text-rose-200 border-rose-300/40'
                    }`}
                  >
                    {selectedEmployee.status}
                  </span>
                </div>
                <p className="text-xs font-semibold text-[#8ef0d6]">
                  {selectedEmployee.jobTitle} · {selectedEmployee.employmentType}
                </p>
                <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-white/75 font-mono-num">
                  <span>ID: {selectedEmployee.employeeCode}</span>
                  <span>ስልክ: {selectedEmployee.phone}</span>
                  {selectedEmployee.email && <span>ኢሜይል: {selectedEmployee.email}</span>}
                  {selectedEmployee.birthDate && <span>ትውልድ: {selectedEmployee.birthDate}</span>}
                  {selectedEmployee.nationality && <span>ዜግነት: {selectedEmployee.nationality}</span>}
                  {selectedEmployee.maritalStatus && <span>{selectedEmployee.maritalStatus}</span>}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleToggleEmployeeStatus}
                className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-white/10 hover:bg-white/16 border border-white/20 text-white text-xs font-semibold cursor-pointer"
              >
                {selectedEmployee.status === 'ACTIVE' ? 'ወደ FORMER ቀይር' : 'ወደ ACTIVE መልስ'}
              </button>
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-rose-500/20 hover:bg-rose-500/35 border border-rose-300/40 text-rose-100 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Delete
              </button>
            </div>
          </div>

          {confirmDelete && (
            <div className="rounded-xl bg-rose-500/20 border border-rose-300/40 px-4 py-3 flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-semibold text-rose-100">
                ይህን ሰራተኛ በቋሚነት መሰረዝ ይፈልጋሉ?
              </p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmDelete(false)}
                  className="px-3 py-1 rounded-lg border border-white/20 text-xs text-white cursor-pointer"
                >
                  ሰርዝ
                </button>
                <button
                  type="button"
                  disabled={deleting}
                  onClick={handleDeleteEmployee}
                  className="px-3 py-1 rounded-lg bg-rose-600 text-white text-xs font-bold cursor-pointer disabled:opacity-60"
                >
                  {deleting ? 'በመሰረዝ ላይ...' : 'አዎ፣ ሰርዝ'}
                </button>
              </div>
            </div>
          )}

          {/* Payroll Snapshot Bar */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-white/12">
            <div>
              <p className="text-[10.5px] text-white/60">የደመወዝ ጣራ (Gross)</p>
              <p className="text-sm font-bold text-white font-mono-num">{fmtMoney(totals.gross)} ETB</p>
            </div>
            <div>
              <p className="text-[10.5px] text-white/60">ጥቅማጥቅም (Allowances)</p>
              <p className="text-sm font-bold text-[#8ef0d6] font-mono-num">+{fmtMoney(totals.totalAllowances)} ETB</p>
            </div>
            <div>
              <p className="text-[10.5px] text-white/60">ተቀናሽ (Deductions)</p>
              <p className="text-sm font-bold text-rose-200 font-mono-num">-{fmtMoney(totals.totalDeductions)} ETB</p>
            </div>
            <div>
              <p className="text-[10.5px] text-white/60">የተጣራ (Net Pay)</p>
              <p className="text-base font-bold text-[#e3fbb0] font-mono-num">{fmtMoney(totals.netPay)} ETB</p>
            </div>
          </div>
        </section>

        {/* Left Vertical Tabs + Editable Panel */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <aside className="lg:col-span-3 glass-panel rounded-[24px] p-3 space-y-1">
            {HR_STEPS.map((st) => {
              const Icon = st.icon;
              return (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => setDetailTab(st.id)}
                  className={`w-full px-3 py-2.5 rounded-xl text-left text-xs font-semibold flex items-center gap-2.5 transition-colors cursor-pointer ${
                    detailTab === st.id
                      ? 'bg-[#3cc4b4]/25 border border-[#7ee8d0]/45 text-[#8ef0d6]'
                      : 'text-white/75 hover:bg-white/[0.08] hover:text-white border border-transparent'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <div className="min-w-0">
                    <p className="truncate">{st.label}</p>
                    <p className="text-[10px] text-white/50 truncate">{st.enLabel}</p>
                  </div>
                </button>
              );
            })}
          </aside>

          <section className="lg:col-span-9 glass-panel rounded-[24px] p-6 space-y-5">
            <div className="flex items-center justify-between border-b border-white/12 pb-3">
              <div>
                <h3 className="text-sm font-bold text-white">
                  {HR_STEPS.find((s) => s.id === detailTab)?.label}
                </h3>
                <p className="text-[11px] text-white/55">
                  {HR_STEPS.find((s) => s.id === detailTab)?.enLabel}
                </p>
              </div>
              <button
                type="button"
                disabled={savingEdit}
                onClick={handleSaveDetailEdits}
                className="min-h-[40px] px-4 py-2 rounded-xl spatial-mint-btn text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-60 cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                {savingEdit ? 'በማስቀመጥ ላይ...' : 'ለውጦችን አስቀምጥ'}
              </button>
            </div>
            {renderStepFields(detailTab, editDraft, (patch) =>
              setEditDraft((prev) => ({ ...prev, ...patch }))
            )}
          </section>
        </div>
      </div>
    );
  }

  // ================= HR DASHBOARD LIST VIEW =================
  return (
    <div className="space-y-5">
      {/* 3 KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="glass-panel rounded-2xl p-5 flex items-center justify-between">
          <div>
            <p className="text-xs text-white/70">ጠቅላላ ሰራተኞች</p>
            <p className="text-3xl font-bold text-white font-mono-num mt-1">
              <AnimatedCounter value={stats.total} duration={650} />
            </p>
          </div>
          <div className="w-11 h-11 rounded-2xl bg-[#3cc4b4]/20 border border-[#7ee8d0]/35 flex items-center justify-center">
            <Users className="w-5 h-5 text-[#8ef0d6]" />
          </div>
        </div>
        <div className="glass-panel rounded-2xl p-5 flex items-center justify-between">
          <div>
            <p className="text-xs text-white/70">ጠቅላላ በስራ ላይ ያሉ ሰራተኞች</p>
            <p className="text-3xl font-bold text-[#8ef0d6] font-mono-num mt-1">
              <AnimatedCounter value={stats.activeCount} duration={650} />
            </p>
          </div>
          <div className="w-11 h-11 rounded-2xl bg-emerald-500/20 border border-emerald-300/35 flex items-center justify-center">
            <Briefcase className="w-5 h-5 text-emerald-200" />
          </div>
        </div>
        <div className="glass-panel rounded-2xl p-5 flex items-center justify-between">
          <div>
            <p className="text-xs text-white/70">ጠቅላላ የቀድሞ ሰራተኞች</p>
            <p className="text-3xl font-bold text-rose-200 font-mono-num mt-1">
              <AnimatedCounter value={stats.formerCount} duration={650} />
            </p>
          </div>
          <div className="w-11 h-11 rounded-2xl bg-rose-500/20 border border-rose-300/35 flex items-center justify-center">
            <Users className="w-5 h-5 text-rose-200" />
          </div>
        </div>
      </div>

      {/* Payroll Total Strip */}
      <div className="glass-panel rounded-2xl px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 text-xs">
        <span className="font-bold text-white/90">ወርሃዊ የደመወዝ ድምር (Active Staff Only)</span>
        <div className="flex flex-wrap gap-x-5 gap-y-1 font-mono-num">
          <span className="text-white/75">Gross: <strong className="text-white">{fmtMoney(stats.sumGross)}</strong></span>
          <span className="text-[#8ef0d6]">Allowances: <strong>+{fmtMoney(stats.sumAllow)}</strong></span>
          <span className="text-rose-200">Deductions: <strong>-{fmtMoney(stats.sumDeduct)}</strong></span>
          <span className="text-[#e3fbb0]">Net Pay: <strong>{fmtMoney(stats.sumNet)} ETB</strong></span>
        </div>
      </div>

      {/* Actions & Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[240px]">
          <div className="relative flex-1 min-w-[200px] max-w-sm">
            <Search className="w-4 h-4 text-white/55 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="ሰራተኛ ይፈልጉ (ስም፣ ID፣ ሃላፊነት)..."
              className="w-full pl-10 pr-4 py-2.5 rounded-xl ecms-input text-xs"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'ALL' | HrEmployeeStatus)}
            className="px-3 py-2.5 rounded-xl ecms-input text-xs"
          >
            <option value="ALL">ሁሉም</option>
            <option value="ACTIVE">ACTIVE (በስራ ላይ)</option>
            <option value="FORMER">FORMER (የቀድሞ)</option>
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => handleExportPayroll('excel')}
            className="min-h-[40px] px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/16 border border-white/20 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-[#8ef0d6]" />
            Excel
          </button>
          <button
            type="button"
            onClick={() => handleExportPayroll('csv')}
            className="min-h-[40px] px-3 py-2 rounded-xl bg-white/[0.06] hover:bg-white/12 border border-white/15 text-white/85 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            CSV
          </button>
          <button
            type="button"
            onClick={() => {
              setForm(emptyFormState());
              setModalStep(0);
              setModalOpen(true);
            }}
            className="min-h-[42px] px-5 py-2 rounded-xl spatial-mint-btn text-xs font-bold inline-flex items-center gap-2 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            ሰራተኛ ጨምር
          </button>
        </div>
      </div>

      {/* Staff & Payroll Table */}
      <section className="glass-panel rounded-[24px] overflow-hidden">
        <div className="px-5 py-3.5 bg-gradient-to-r from-[#13747c]/80 to-[#1f9b94]/70 border-b border-white/12">
          <h3 className="text-sm font-bold text-white">የሰራተኞች ዝርዝር</h3>
        </div>

        {loading ? (
          <p className="py-12 text-center text-xs text-white/65">የሰራተኞችን መረጃ በመጫን ላይ...</p>
        ) : filteredEmployees.length === 0 ? (
          <p className="py-12 text-center text-xs text-white/60">
            ገና የተመዘገበ ሰራተኛ የለም። «+ ሰራተኛ ጨምር» በመጫን ይመዝግቡ።
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-white/[0.04] border-b border-white/12 text-[#8ef0d6] whitespace-nowrap">
                  <th className="py-3 px-4">የመታወቂያ ቁጥር</th>
                  <th className="py-3 px-3">ስም</th>
                  <th className="py-3 px-3">የደመወዝ ጣራ</th>
                  <th className="py-3 px-3">ተቀናሽ</th>
                  <th className="py-3 px-3">ተጨማሪ</th>
                  <th className="py-3 px-3">የተጣራ</th>
                  <th className="py-3 px-3">ሁኔታ</th>
                  <th className="py-3 px-3">ቀን</th>
                  <th className="py-3 px-4 text-right">ክወናዎች</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/10">
                {filteredEmployees.map((emp) => {
                  const t = computePayrollTotals(emp);
                  return (
                    <tr key={emp.id} className="hover:bg-white/[0.05] whitespace-nowrap">
                      <td className="py-3 px-4 font-mono-num text-[#8ef0d6] font-semibold">
                        {emp.employeeCode}
                      </td>
                      <td className="py-3 px-3">
                        <div className="flex items-center gap-2.5">
                          {emp.photoUrl ? (
                            <img
                              src={emp.photoUrl}
                              alt={emp.fullName}
                              className="w-8 h-8 rounded-full object-cover border border-white/20 shrink-0"
                            />
                          ) : (
                            <div className="w-8 h-8 rounded-full bg-[#3cc4b4]/25 border border-[#7ee8d0]/30 text-[#8ef0d6] font-bold text-xs flex items-center justify-center shrink-0">
                              {emp.firstName.charAt(0)}
                            </div>
                          )}
                          <div>
                            <p className="font-semibold text-white">{emp.fullName}</p>
                            <p className="text-[10px] text-white/55">{emp.jobTitle}</p>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-3 font-mono-num text-white">{fmtMoney(t.gross)}</td>
                      <td className="py-3 px-3 font-mono-num text-rose-200">{fmtMoney(t.totalDeductions)}</td>
                      <td className="py-3 px-3 font-mono-num text-[#8ef0d6]">{fmtMoney(t.totalAllowances)}</td>
                      <td className="py-3 px-3 font-mono-num font-bold text-[#e3fbb0]">{fmtMoney(t.netPay)}</td>
                      <td className="py-3 px-3">
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${
                            emp.status === 'ACTIVE'
                              ? 'bg-emerald-500/20 text-[#8ef0d6] border-[#7ee8d0]/35'
                              : 'bg-rose-500/20 text-rose-200 border-rose-300/35'
                          }`}
                        >
                          {emp.status}
                        </span>
                      </td>
                      <td className="py-3 px-3 font-mono-num text-white/65">{emp.hireDate || '—'}</td>
                      <td className="py-3 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedEmpId(emp.id);
                            setDetailTab('personal');
                            setConfirmDelete(false);
                          }}
                          className="p-2 rounded-lg hover:bg-[#3cc4b4]/20 text-[#8ef0d6] inline-flex items-center gap-1 cursor-pointer"
                          title="ዝርዝር ይመልከቱ"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* 6-STEP EMPLOYEE REGISTRATION MODAL */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-md flex items-center justify-center p-4 overflow-y-auto">
          <div className="glass-panel rounded-[24px] max-w-3xl w-full overflow-hidden shadow-2xl my-auto">
            <div className="bg-gradient-to-r from-[#13747c] to-[#239c96] px-5 py-3.5 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-white">Employee Registration · የሰራተኛ መረጃ ይሙሉ</h3>
                <p className="text-[11px] text-[#c7f9ea]">
                  ደረጃ {modalStep + 1} / {HR_STEPS.length} — {HR_STEPS[modalStep].label}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="text-white/80 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Step Tabs */}
            <div className="px-4 py-2.5 bg-white/[0.04] border-b border-white/12 flex items-center gap-1.5 overflow-x-auto no-scrollbar">
              {HR_STEPS.map((st, idx) => (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => setModalStep(idx)}
                  className={`px-3 py-1.5 rounded-lg text-[11px] font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
                    modalStep === idx
                      ? 'bg-[#3cc4b4]/25 border border-[#7ee8d0]/45 text-[#8ef0d6]'
                      : 'text-white/65 hover:text-white border border-transparent'
                  }`}
                >
                  {idx + 1}. {st.label}
                </button>
              ))}
            </div>

            <div className="p-5 max-h-[60vh] overflow-y-auto">
              {renderStepFields(HR_STEPS[modalStep].id, form, (patch) =>
                setForm((prev) => ({ ...prev, ...patch }))
              )}
            </div>

            <div className="px-5 py-3.5 border-t border-white/12 bg-black/15 flex items-center justify-between gap-2">
              <button
                type="button"
                disabled={modalStep === 0}
                onClick={() => setModalStep((s) => Math.max(0, s - 1))}
                className="px-4 py-2 rounded-xl border border-white/20 text-xs font-semibold text-white/85 disabled:opacity-40 cursor-pointer"
              >
                ቀዳሚ (Previous)
              </button>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-white/20 text-xs font-semibold text-white/75 cursor-pointer"
                >
                  ሰርዝ
                </button>
                {modalStep < HR_STEPS.length - 1 ? (
                  <button
                    type="button"
                    onClick={() => setModalStep((s) => Math.min(HR_STEPS.length - 1, s + 1))}
                    className="px-5 py-2 rounded-xl spatial-mint-btn text-xs font-bold cursor-pointer"
                  >
                    ቀጣይ (Next)
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={savingNew}
                    onClick={handleCreateEmployee}
                    className="px-5 py-2 rounded-xl spatial-mint-btn text-xs font-bold disabled:opacity-60 cursor-pointer"
                  >
                    {savingNew ? 'በመመዝገብ ላይ...' : 'ሰራተኛውን መዝግብ'}
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
