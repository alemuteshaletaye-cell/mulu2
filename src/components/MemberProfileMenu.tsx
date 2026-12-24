import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Camera,
  CheckCircle2,
  Edit3,
  Eye,
  EyeOff,
  HelpCircle,
  Info,
  KeyRound,
  Mail,
  QrCode,
  Send,
  ShieldCheck,
  Upload,
  X,
} from 'lucide-react';
import { Member, NameCorrectionRequest, VALIDATION_LIMITS } from '../types';
import { compressSquarePhoto } from '../utils/photoCompress';
import {
  changeOwnMemberPassword,
  getCurrentMemberAuthStatus,
  linkRealEmailToCurrentMember,
  sendResetEmailIfRealEmail,
} from '../utils/firebaseMemberAuth';

interface MemberProfileMenuProps {
  member: Member;
  nameRequests: NameCorrectionRequest[];
  onUpdateMyPhoto: (photoUrl: string) => Promise<boolean>;
  onRequestNameCorrection: (requestedFullName: string, reason: string) => Promise<boolean>;
  onOpenBadge: (member: Member) => void;
  onNotify: (msg: string, isError?: boolean) => void;
}

type ActiveModal = 'none' | 'name' | 'password' | 'forgot';

function getInitials(fullName: string): string {
  const parts = fullName
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'አ';
  if (parts.length === 1) return parts[0].slice(0, 1).toUpperCase();
  return `${parts[0].slice(0, 1)}${parts[1].slice(0, 1)}`.toUpperCase();
}

export const MemberProfileMenu: React.FC<MemberProfileMenuProps> = ({
  member,
  nameRequests,
  onUpdateMyPhoto,
  onRequestNameCorrection,
  onOpenBadge,
  onNotify,
}) => {
  const [menuOpen, setMenuOpen] = useState(false);
  const [activeModal, setActiveModal] = useState<ActiveModal>('none');
  const [uploadingPhoto, setUploadingPhoto] = useState(false);

  // Name correction state
  const [requestedName, setRequestedName] = useState('');
  const [nameReason, setNameReason] = useState('');
  const [sendingNameReq, setSendingNameReq] = useState(false);

  // Change password state
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrentPw, setShowCurrentPw] = useState(false);
  const [showNewPw, setShowNewPw] = useState(false);
  const [changingPw, setChangingPw] = useState(false);
  const [pwError, setPwError] = useState('');

  // Forgot password & link real email state
  const [linkEmail, setLinkEmail] = useState('');
  const [linkPassword, setLinkPassword] = useState('');
  const [linkingEmail, setLinkingEmail] = useState(false);
  const [sendingReset, setSendingReset] = useState(false);
  const [resetStatus, setResetStatus] = useState<{ ok: boolean; msg: string } | null>(null);

  const containerRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const pendingNameCount = nameRequests.filter((r) => r.status === 'pending').length;

  useEffect(() => {
    if (!menuOpen) return;
    const handlePointerDown = (e: MouseEvent | TouchEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('touchstart', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('touchstart', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [menuOpen]);

  useEffect(() => {
    if (activeModal === 'none') return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setActiveModal('none');
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [activeModal]);

  const handlePhotoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      onNotify('እባክዎ ትክክለኛ የምስል ፋይል (JPG/PNG) ይምረጡ።', true);
      return;
    }
    setUploadingPhoto(true);
    try {
      const compressed = await compressSquarePhoto(file, 320, 0.82);
      const ok = await onUpdateMyPhoto(compressed);
      if (ok) setMenuOpen(false);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'ፎቶውን ማዘመን አልተቻለም።', true);
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleNameReqSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = requestedName.trim();
    if (clean.length < 2) {
      onNotify('እባክዎ ትክክለኛውን ሙሉ ስም ያስገቡ።', true);
      return;
    }
    if (clean === member.fullName.trim()) {
      onNotify('ያስገቡት ስም ከአሁኑ ስም ጋር ተመሳሳይ ነው።', true);
      return;
    }
    setSendingNameReq(true);
    try {
      const ok = await onRequestNameCorrection(clean, nameReason.trim());
      if (ok) {
        setRequestedName('');
        setNameReason('');
      }
    } finally {
      setSendingNameReq(false);
    }
  };

  const handleChangePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwError('');
    if (!currentPassword.trim()) {
      setPwError('እባክዎ የአሁኑን ፓስወርድዎን ያስገቡ።');
      return;
    }
    if (newPassword.trim().length < 8) {
      setPwError('አዲሱ ፓስወርድ ቢያንስ 8 ፊደላት ወይም ቁጥሮች መሆን አለበት።');
      return;
    }
    if (newPassword !== confirmPassword) {
      setPwError('አዲሱ ፓስወርድ እና ማረጋገጫው አይመሳሰሉም።');
      return;
    }
    if (newPassword === currentPassword) {
      setPwError('አዲሱ ፓስወርድ ከአሁኑ ፓስወርድ የተለየ መሆን አለበት።');
      return;
    }
    setChangingPw(true);
    try {
      await changeOwnMemberPassword(currentPassword, newPassword);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setActiveModal('none');
      onNotify('ፓስወርድዎ በተሳካ ሁኔታ ተቀይሯል! በሚቀጥለው ጊዜ በአዲሱ ፓስወርድ ይግቡ።');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'ፓስወርድ መቀየር አልተቻለም።';
      setPwError(msg);
      onNotify(msg, true);
    } finally {
      setChangingPw(false);
    }
  };

  const handleSendSelfResetEmail = async () => {
    const { email, isSynthetic } = getCurrentMemberAuthStatus();
    setResetStatus(null);
    if (!email || isSynthetic) {
      setResetStatus({
        ok: false,
        msg: 'መለያዎ እውነተኛ ኢሜይል የለውም። ከታች እውነተኛ ኢሜይል ያያይዙ ወይም ጽህፈት ቤትን ያነጋግሩ።',
      });
      return;
    }
    setSendingReset(true);
    try {
      await sendResetEmailIfRealEmail(email);
      setResetStatus({
        ok: true,
        msg: `የፓስወርድ ማስጀመሪያ ሊንክ ወደ ${email} ተልኳል። እባክዎ Inbox / Spam ይፈትሹ።`,
      });
    } catch (err) {
      setResetStatus({
        ok: false,
        msg: err instanceof Error ? err.message : 'የዳግም ማስጀመሪያ ኢሜይል መላክ አልተቻለም።',
      });
    } finally {
      setSendingReset(false);
    }
  };

  const handleLinkRealEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    setResetStatus(null);
    setLinkingEmail(true);
    try {
      await linkRealEmailToCurrentMember(linkPassword, linkEmail);
      setResetStatus({
        ok: true,
        msg: `የማረጋገጫ ሊንክ ወደ ${linkEmail.trim().toLowerCase()} ተልኳል! ሊንኩን ሲነኩ ከዛ በኋላ በኢሜይልዎ መግባት እና ፓስወርድዎን በራስዎ ሪሴት ማድረግ ይችላሉ (መዝገብዎ እና ታሪክዎ አይጠፋም)።`,
      });
      setLinkEmail('');
      setLinkPassword('');
    } catch (err) {
      setResetStatus({
        ok: false,
        msg: err instanceof Error ? err.message : 'ኢሜይል ማያያዝ አልተቻለም።',
      });
    } finally {
      setLinkingEmail(false);
    }
  };

  const openModal = (modal: ActiveModal) => {
    setMenuOpen(false);
    setPwError('');
    setResetStatus(null);
    setActiveModal(modal);
  };

  const initials = getInitials(member.fullName);

  const renderModal = () => {
    if (activeModal === 'none') return null;
    return createPortal(
      <div
        className="fixed inset-0 z-[90] flex items-center justify-center p-4 bg-black/60 backdrop-blur-md"
        onClick={() => setActiveModal('none')}
      >
        <div
          className="glass-strong w-full max-w-md rounded-[28px] p-5 sm:p-6 space-y-4 border border-white/18 shadow-2xl text-white max-h-[90vh] overflow-y-auto"
          onClick={(e) => e.stopPropagation()}
        >
          {activeModal === 'name' && (
            <>
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-full bg-[#fde68a]/20 border border-[#fde68a]/35 flex items-center justify-center shrink-0">
                    <Edit3 className="w-4 h-4 text-[#fde68a]" />
                  </div>
                  <div>
                    <h3 className="text-sm sm:text-base font-bold">የስም ስህተት አስተካክል</h3>
                    <p className="text-[11px] text-white/65">
                      የተመዘገበው ስም፡ <strong className="text-white">{member.fullName}</strong>
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveModal('none')}
                  className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center shrink-0 cursor-pointer"
                  aria-label="ዝጋ"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleNameReqSubmit} className="space-y-3">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-white/85">ትክክለኛው ሙሉ ስም</label>
                  <input
                    type="text"
                    required
                    maxLength={VALIDATION_LIMITS.fullNameMax}
                    value={requestedName}
                    onChange={(e) => setRequestedName(e.target.value)}
                    placeholder="ትክክለኛው ሙሉ ስምዎ"
                    className="ecms-input w-full min-h-[44px] px-3.5 py-2 rounded-xl text-base sm:text-sm"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-white/85">ምክንያት / ማብራሪያ (አማራጭ)</label>
                  <input
                    type="text"
                    maxLength={300}
                    value={nameReason}
                    onChange={(e) => setNameReason(e.target.value)}
                    placeholder="ለምሳሌ፡ የፊደል ስህተት"
                    className="ecms-input w-full min-h-[44px] px-3.5 py-2 rounded-xl text-base sm:text-sm"
                  />
                </div>
                <button
                  type="submit"
                  disabled={sendingNameReq}
                  className="w-full min-h-[44px] px-5 py-2 rounded-full spatial-mint-btn text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer"
                >
                  <Send className="w-4 h-4" />
                  {sendingNameReq ? 'በመላክ ላይ...' : 'ወደ ጽህፈት ቤት ላክ'}
                </button>
              </form>

              {nameRequests.length > 0 && (
                <div className="pt-2 border-t border-white/12 space-y-2">
                  <p className="text-[11px] font-semibold text-white/70">የቅርብ ጊዜ ጥያቄዎችዎ</p>
                  <div className="space-y-1.5">
                    {nameRequests.slice(0, 4).map((req) => (
                      <div
                        key={req.id}
                        className="px-3 py-2 rounded-xl bg-white/[0.06] border border-white/12 flex flex-wrap items-center justify-between gap-2 text-xs"
                      >
                        <span className="text-white/90 font-medium">{req.requestedFullName}</span>
                        <span
                          className={`font-bold ${
                            req.status === 'approved'
                              ? 'text-[#8ef0d6]'
                              : req.status === 'rejected'
                              ? 'text-[#fda4cf]'
                              : 'text-[#fde68a]'
                          }`}
                        >
                          {req.status === 'approved'
                            ? 'ጸድቋል ✓'
                            : req.status === 'rejected'
                            ? `ውድቅ ተደርጓል${req.reviewNote ? ` (${req.reviewNote})` : ''}`
                            : 'በጽህፈት ቤት እየታየ ነው'}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}

          {activeModal === 'password' && (
            <>
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-full bg-[#8ef0d6]/20 border border-[#8ef0d6]/35 flex items-center justify-center shrink-0">
                    <KeyRound className="w-4 h-4 text-[#8ef0d6]" />
                  </div>
                  <div>
                    <h3 className="text-sm sm:text-base font-bold">ፓስወርድ ቀይር</h3>
                    <p className="text-[11px] text-white/65">
                      ቢያንስ 8 ፊደላት ወይም ቁጥሮች ይጠቀሙ
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveModal('none')}
                  className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center shrink-0 cursor-pointer"
                  aria-label="ዝጋ"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleChangePasswordSubmit} className="space-y-3">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-white/85">የአሁኑ ፓስወርድ</label>
                  <div className="relative">
                    <input
                      type={showCurrentPw ? 'text' : 'password'}
                      required
                      autoComplete="current-password"
                      value={currentPassword}
                      onChange={(e) => setCurrentPassword(e.target.value)}
                      placeholder="አሁን የሚጠቀሙበት ፓስወርድ"
                      className="ecms-input w-full min-h-[44px] pl-3.5 pr-11 py-2 rounded-xl text-base sm:text-sm"
                    />
                    <button
                      type="button"
                      onClick={() => setShowCurrentPw((v) => !v)}
                      className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 flex items-center justify-center text-white/65 hover:text-white cursor-pointer"
                      aria-label={showCurrentPw ? 'ፓስወርድ ደብቅ' : 'ፓስወርድ አሳይ'}
                    >
                      {showCurrentPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-white/85">አዲሱ ፓስወርድ</label>
                  <div className="relative">
                    <input
                      type={showNewPw ? 'text' : 'password'}
                      required
                      minLength={8}
                      autoComplete="new-password"
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="ቢያንስ 8 ፊደላት/ቁጥሮች"
                      className="ecms-input w-full min-h-[44px] pl-3.5 pr-11 py-2 rounded-xl text-base sm:text-sm"
                    />
                    <button
                      type="button"
                      onClick={() => setShowNewPw((v) => !v)}
                      className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 flex items-center justify-center text-white/65 hover:text-white cursor-pointer"
                      aria-label={showNewPw ? 'ፓስወርድ ደብቅ' : 'ፓስወርድ አሳይ'}
                    >
                      {showNewPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-white/85">አዲሱን ፓስወርድ ያረጋግጡ</label>
                  <input
                    type={showNewPw ? 'text' : 'password'}
                    required
                    minLength={8}
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="አዲሱን ፓስወርድ በድጋሚ ያስገቡ"
                    className="ecms-input w-full min-h-[44px] px-3.5 py-2 rounded-xl text-base sm:text-sm"
                  />
                </div>

                {pwError && (
                  <p className="text-xs text-rose-300 bg-rose-500/15 border border-rose-400/30 rounded-xl px-3 py-2 leading-relaxed">
                    {pwError}
                  </p>
                )}

                <div className="flex flex-col gap-2 pt-1">
                  <button
                    type="submit"
                    disabled={changingPw}
                    className="w-full min-h-[44px] px-5 py-2 rounded-full spatial-mint-btn text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer"
                  >
                    <ShieldCheck className="w-4 h-4" />
                    {changingPw ? 'በማዘመን ላይ...' : 'ፓስወርድ አዘምን'}
                  </button>
                  <button
                    type="button"
                    onClick={() => openModal('forgot')}
                    className="text-xs text-[#8ef0d6] hover:underline py-1 cursor-pointer"
                  >
                    ፓስወርድዎን ከረሱ እዚህ ይጫኑ
                  </button>
                </div>
              </form>
            </>
          )}

          {activeModal === 'forgot' && (() => {
            const authStatus = getCurrentMemberAuthStatus();
            const hasRealEmail = Boolean(authStatus.email && !authStatus.isSynthetic);
            return (
              <>
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <div className="w-9 h-9 rounded-full bg-sky-400/20 border border-sky-300/35 flex items-center justify-center shrink-0">
                      <HelpCircle className="w-4 h-4 text-sky-300" />
                    </div>
                    <div>
                      <h3 className="text-sm sm:text-base font-bold">ፓስወርድ ሪሴት እና ኢሜይል</h3>
                      <p className="text-[11px] text-white/65">የመለያዎ የደህንነት ሁኔታ</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveModal('none')}
                    className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center shrink-0 cursor-pointer"
                    aria-label="ዝጋ"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                {hasRealEmail ? (
                  <div className="space-y-3">
                    <div className="p-3.5 rounded-2xl bg-emerald-500/15 border border-[#8ef0d6]/30 text-xs text-white/90 leading-relaxed space-y-1.5">
                      <p className="font-bold text-[#8ef0d6] flex items-center gap-1.5">
                        <CheckCircle2 className="w-4 h-4" />
                        <span>በእውነተኛ ኢሜይል ሪሴት ነቅቷል</span>
                      </p>
                      <p className="font-mono-num text-[11px] text-white/85">{authStatus.email}</p>
                      <p className="text-[11px] text-white/70">
                        ፓስወርድዎን ቢረሱ ከመግቢያ ገጹ «የይለፍ ቃል ረስተዋል?» ብለው ወይም ከታች ሊንክ መቀበል ይችላሉ።
                      </p>
                    </div>
                    {resetStatus && (
                      <p
                        className={`text-xs rounded-xl px-3 py-2 border leading-relaxed ${
                          resetStatus.ok
                            ? 'text-[#8ef0d6] bg-[#3cc4b4]/15 border-[#8ef0d6]/30'
                            : 'text-rose-300 bg-rose-500/15 border-rose-400/30'
                        }`}
                      >
                        {resetStatus.msg}
                      </p>
                    )}
                    <button
                      type="button"
                      disabled={sendingReset}
                      onClick={handleSendSelfResetEmail}
                      className="w-full min-h-[42px] px-4 py-2 rounded-full spatial-mint-btn text-xs font-bold inline-flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer"
                    >
                      <Mail className="w-3.5 h-3.5" />
                      {sendingReset ? 'በመላክ ላይ...' : 'የማስጀመሪያ ሊንክ ወደ ኢሜይሌ ላክ'}
                    </button>
                  </div>
                ) : (
                  <>
                    <div className="p-3.5 rounded-2xl bg-white/[0.06] border border-white/14 space-y-2 text-xs text-white/85 leading-relaxed">
                      <div className="flex items-start gap-2">
                        <Info className="w-4 h-4 text-[#fde68a] shrink-0 mt-0.5" />
                        <p>
                          አሁን በ<strong className="text-white">የተጠቃሚ ስም ({member.username || member.badgeCode})</strong> ብቻ እየገቡ ነው። ኢሜይል ካልተያያዘ ፓስወርድዎን ሲረሱ ወደ <strong className="text-white">ጽህፈት ቤት</strong> ጥያቄ መላክ ያስፈልግዎታል።
                        </p>
                      </div>
                    </div>

                    <form onSubmit={handleLinkRealEmail} className="space-y-2.5 pt-1 border-t border-white/12">
                      <p className="text-xs font-semibold text-white/90 flex items-center gap-1.5">
                        <Mail className="w-3.5 h-3.5 text-[#8ef0d6]" />
                        <span>ነባር መለያዎን ወደ እውነተኛ ኢሜይል ያሳድጉ</span>
                      </p>
                      <p className="text-[11px] text-white/65 leading-relaxed">
                        የግል Gmail / ኢሜይልዎን ካያያዙ፣ <strong className="text-white">ምንም ጸሎት፣ ደረሰኝ ወይም ህብረት ሳይጠፋ</strong> ወደፊት ፓስወርድዎን በራስዎ ሪሴት ማድረግ ይችላሉ።
                      </p>
                      <input
                        type="email"
                        required
                        value={linkEmail}
                        onChange={(e) => setLinkEmail(e.target.value)}
                        placeholder="name@gmail.com"
                        className="ecms-input w-full min-h-[42px] px-3.5 py-2 rounded-xl text-base sm:text-sm"
                      />
                      <input
                        type="password"
                        required
                        autoComplete="current-password"
                        value={linkPassword}
                        onChange={(e) => setLinkPassword(e.target.value)}
                        placeholder="የአሁኑ ፓስወርድዎ (ለማረጋገጫ)"
                        className="ecms-input w-full min-h-[42px] px-3.5 py-2 rounded-xl text-base sm:text-sm"
                      />
                      {resetStatus && (
                        <p
                          className={`text-xs rounded-xl px-3 py-2 border leading-relaxed flex items-start gap-2 ${
                            resetStatus.ok
                              ? 'text-[#8ef0d6] bg-[#3cc4b4]/15 border-[#8ef0d6]/30'
                              : 'text-rose-300 bg-rose-500/15 border-rose-400/30'
                          }`}
                        >
                          {resetStatus.ok && <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />}
                          <span>{resetStatus.msg}</span>
                        </p>
                      )}
                      <button
                        type="submit"
                        disabled={linkingEmail}
                        className="w-full min-h-[42px] px-4 py-2 rounded-full bg-white/12 hover:bg-white/20 border border-white/20 text-xs font-bold text-white inline-flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer"
                      >
                        <Mail className="w-3.5 h-3.5" />
                        {linkingEmail ? 'በመላክ ላይ...' : 'ኢሜይል አያይዝ (የማረጋገጫ ሊንክ ላክ)'}
                      </button>
                    </form>
                  </>
                )}
              </>
            );
          })()}
        </div>
      </div>,
      document.body
    );
  };

  return (
    <div ref={containerRef} className="relative shrink-0">
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        disabled={uploadingPhoto}
        onChange={handlePhotoChange}
        className="sr-only"
      />

      {/* Circular Top-Right Profile Avatar Trigger */}
      <button
        type="button"
        onClick={() => setMenuOpen((v) => !v)}
        className={`relative w-9 h-9 sm:w-10 sm:h-10 rounded-full overflow-hidden border-2 transition-all shrink-0 cursor-pointer flex items-center justify-center bg-gradient-to-br from-[#3cc4b4]/45 to-[#1f5c63]/80 ${
          menuOpen
            ? 'border-[#8ef0d6] ring-2 ring-[#8ef0d6]/35'
            : 'border-white/30 hover:border-[#8ef0d6]/80'
        }`}
        aria-label="የመገለጫ ሜኑ ክፈት"
        aria-expanded={menuOpen}
        aria-haspopup="menu"
        title={member.fullName}
      >
        {member.photoUrl ? (
          <img
            src={member.photoUrl}
            alt={member.fullName}
            className="w-full h-full object-cover"
          />
        ) : (
          <span className="text-xs font-bold text-white tracking-tight select-none">
            {initials}
          </span>
        )}
        {pendingNameCount > 0 && (
          <span
            className="absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full bg-[#fde68a] border border-[#0f2426]"
            aria-hidden="true"
          />
        )}
      </button>

      {/* Dropdown Menu */}
      {menuOpen && (
        <div
          role="menu"
          className="absolute right-0 mt-2.5 w-72 max-w-[calc(100vw-1.5rem)] glass-strong rounded-[24px] p-2.5 shadow-2xl border border-white/18 z-50 space-y-1.5"
        >
          {/* Member Summary Header */}
          <div className="flex items-center gap-3 px-2.5 py-2.5 border-b border-white/14">
            <div className="relative w-12 h-12 rounded-full overflow-hidden border border-white/25 bg-gradient-to-br from-[#3cc4b4]/45 to-[#1f5c63]/80 shrink-0 flex items-center justify-center">
              {member.photoUrl ? (
                <img
                  src={member.photoUrl}
                  alt={member.fullName}
                  className="w-full h-full object-cover"
                />
              ) : (
                <span className="text-sm font-bold text-white">{initials}</span>
              )}
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-bold text-white truncate">{member.fullName}</p>
              <p className="text-[11px] text-[#8ef0d6] font-mono-num truncate">
                {member.badgeCode}
                {member.username ? ` · @${member.username}` : ''}
              </p>
            </div>
          </div>

          {/* Menu Items */}
          <div className="space-y-0.5">
            <button
              type="button"
              role="menuitem"
              disabled={uploadingPhoto}
              onClick={() => fileInputRef.current?.click()}
              className="w-full min-h-[44px] px-3 py-2 rounded-2xl text-xs font-semibold text-white/92 hover:bg-white/12 flex items-center gap-3 transition-colors disabled:opacity-60 cursor-pointer text-left"
            >
              <span className="w-8 h-8 rounded-full bg-[#3cc4b4]/20 border border-[#8ef0d6]/30 flex items-center justify-center shrink-0">
                {uploadingPhoto ? (
                  <Upload className="w-4 h-4 text-[#8ef0d6] animate-pulse" />
                ) : (
                  <Camera className="w-4 h-4 text-[#8ef0d6]" />
                )}
              </span>
              <div className="min-w-0 flex-1">
                <p className="leading-tight">
                  {uploadingPhoto
                    ? 'ፎቶ በመጫን ላይ...'
                    : member.photoUrl
                    ? 'ፎቶ ቀይር'
                    : 'ፎቶ ስቀል'}
                </p>
                <p className="text-[10px] text-white/55 font-normal">የመገለጫ እና የባጅ ፎቶ</p>
              </div>
            </button>

            <button
              type="button"
              role="menuitem"
              onClick={() => openModal('name')}
              className="w-full min-h-[44px] px-3 py-2 rounded-2xl text-xs font-semibold text-white/92 hover:bg-white/12 flex items-center gap-3 transition-colors cursor-pointer text-left"
            >
              <span className="w-8 h-8 rounded-full bg-[#fde68a]/20 border border-[#fde68a]/30 flex items-center justify-center shrink-0">
                <Edit3 className="w-4 h-4 text-[#fde68a]" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="leading-tight">የስም ስህተት አስተካክል</p>
                <p className="text-[10px] text-white/55 font-normal">ወደ ጽህፈት ቤት ጥያቄ ላክ</p>
              </div>
              {pendingNameCount > 0 && (
                <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-[#fde68a] text-[#181c18] text-[10px] font-bold inline-flex items-center justify-center tabular-nums">
                  {pendingNameCount}
                </span>
              )}
            </button>

            <button
              type="button"
              role="menuitem"
              onClick={() => openModal('password')}
              className="w-full min-h-[44px] px-3 py-2 rounded-2xl text-xs font-semibold text-white/92 hover:bg-white/12 flex items-center gap-3 transition-colors cursor-pointer text-left"
            >
              <span className="w-8 h-8 rounded-full bg-indigo-400/20 border border-indigo-300/30 flex items-center justify-center shrink-0">
                <KeyRound className="w-4 h-4 text-indigo-200" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="leading-tight">ፓስወርድ ቀይር</p>
                <p className="text-[10px] text-white/55 font-normal">የመግቢያ ቃልዎን ያዘምኑ</p>
              </div>
            </button>

            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setMenuOpen(false);
                onOpenBadge(member);
              }}
              className="w-full min-h-[44px] px-3 py-2 rounded-2xl text-xs font-semibold text-white/92 hover:bg-white/12 flex items-center gap-3 transition-colors cursor-pointer text-left"
            >
              <span className="w-8 h-8 rounded-full bg-emerald-400/20 border border-emerald-300/30 flex items-center justify-center shrink-0">
                <QrCode className="w-4 h-4 text-emerald-200" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="leading-tight">የግል ባጅ ክፈት</p>
                <p className="text-[10px] text-white/55 font-normal">ዲጂታል QR መታወቂያ</p>
              </div>
            </button>

            <div className="my-1 border-t border-white/12" />

            <button
              type="button"
              role="menuitem"
              onClick={() => openModal('forgot')}
              className="w-full min-h-[42px] px-3 py-2 rounded-2xl text-xs font-semibold text-sky-200 hover:bg-white/10 flex items-center gap-3 transition-colors cursor-pointer text-left"
            >
              <span className="w-8 h-8 rounded-full bg-sky-400/15 border border-sky-300/25 flex items-center justify-center shrink-0">
                <HelpCircle className="w-4 h-4 text-sky-300" />
              </span>
              <span className="flex-1">የይለፍ ቃል ከረሱ?</span>
            </button>
          </div>
        </div>
      )}

      {renderModal()}
    </div>
  );
};
