import React, { useState } from 'react';
import { addDoc, collection, serverTimestamp } from 'firebase/firestore';
import { CheckCircle2, Home } from 'lucide-react';
import { db } from '../firebase';
import {
  CHURCH_OFFICIAL_NAME,
  DEFAULT_DEPARTMENTS,
  MemberExtendedProfile,
  VALIDATION_LIMITS,
} from '../types';
import { sanitizeExtendedProfile } from '../data/memberFormConstants';
import { ExtendedMemberForm } from './ExtendedMemberForm';
import { FgbcLogo } from './FgbcLogo';

export const PublicApplicationView: React.FC = () => {
  const [submittedName, setSubmittedName] = useState<string | null>(null);
  const [toast, setToast] = useState<{ msg: string; isError: boolean } | null>(null);

  const showToast = (msg: string, isError = false) => {
    setToast({ msg, isError });
    window.setTimeout(() => setToast(null), 4000);
  };

  const handleBackHome = () => {
    const cleanUrl = window.location.origin + window.location.pathname;
    window.location.href = cleanUrl;
  };

  const handleApplySubmit = async (payload: {
    core: {
      fullName: string;
      phone: string;
      address: string;
      zone: string;
      householdName: string;
      hasSmartphone: boolean;
      baptized: boolean;
      spiritualStage: string;
      deptId: string;
    };
    extended: Partial<MemberExtendedProfile>;
  }): Promise<boolean> => {
    try {
      // Strip large base64 images from public applications to keep docs light & strictly within rules
      const sanitizedExt = sanitizeExtendedProfile(payload.extended, 'application');
      delete sanitizedExt.idPhotoUrl;
      const profileJson = JSON.stringify(sanitizedExt).slice(0, 24900);

      const appDoc: Record<string, unknown> = {
        fullName: payload.core.fullName.trim().slice(0, VALIDATION_LIMITS.fullNameMax),
        phone: payload.core.phone.trim().slice(0, VALIDATION_LIMITS.phoneMax),
        status: 'pending',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (payload.extended.gender === 'ወንድ' || payload.extended.gender === 'ሴት') {
        appDoc.gender = payload.extended.gender;
      }
      if (payload.extended.email?.trim()) {
        appDoc.email = payload.extended.email.trim().slice(0, 160);
      }
      if (payload.core.zone) appDoc.zone = payload.core.zone.slice(0, 80);
      if (payload.core.address) appDoc.address = payload.core.address.slice(0, 160);
      if (payload.core.householdName?.trim()) {
        appDoc.householdName = payload.core.householdName.trim().slice(0, 120);
      }
      appDoc.hasSmartphone = Boolean(payload.core.hasSmartphone);
      appDoc.baptized = Boolean(payload.core.baptized);
      if (payload.core.spiritualStage) appDoc.spiritualStage = payload.core.spiritualStage;
      if (payload.core.deptId) appDoc.deptId = payload.core.deptId.slice(0, 40);
      appDoc.profileJson = profileJson;

      await addDoc(collection(db, 'member_applications'), appDoc);
      setSubmittedName(payload.core.fullName);
      return true;
    } catch (err) {
      showToast(
        err instanceof Error
          ? `ማመልከቻውን መላክ አልተቻለም፡ ${err.message}`
          : 'ማመልከቻውን መላክ አልተቻለም፤ እባክዎ ቆይተው ይሞክሩ።',
        true
      );
      return false;
    }
  };

  if (submittedName) {
    return (
      <div className="min-h-screen bg-[#0c1a18] text-white flex items-center justify-center p-4">
        <div className="glass-panel rounded-3xl max-w-md w-full p-8 text-center space-y-4">
          <div className="w-16 h-16 rounded-full bg-emerald-500/20 border border-emerald-300/40 flex items-center justify-center mx-auto">
            <CheckCircle2 className="w-9 h-9 text-[#8ef0d6]" />
          </div>
          <h1 className="text-xl font-extrabold text-white">ማመልከቻዎ ተልኳል!</h1>
          <p className="text-xs text-white/80 leading-relaxed">
            <strong>{submittedName}</strong>፣ የአባልነት ማመልከቻዎ በ{CHURCH_OFFICIAL_NAME} ጽህፈት ቤት ደርሷል። ጽህፈት ቤቱ መረጃዎን አረጋግጦ ሲያጸድቅልዎ ያሳውቅዎታል።
          </p>
          <button
            type="button"
            onClick={handleBackHome}
            className="min-h-[44px] px-5 py-2.5 rounded-xl spatial-mint-btn text-xs font-bold inline-flex items-center gap-2 cursor-pointer"
          >
            <Home className="w-4 h-4" />
            ወደ ዋናው ገጽ ተመለስ
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#0c1a18] text-white">
      <div className="max-w-4xl mx-auto px-4 pt-5 pb-2 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <FgbcLogo size={40} />
          <div>
            <p className="text-sm font-bold text-white">{CHURCH_OFFICIAL_NAME}</p>
            <p className="text-[11px] text-[#8ef0d6]">የኦንላይን አባልነት ማመልከቻ ቅጽ</p>
          </div>
        </div>
        <button
          type="button"
          onClick={handleBackHome}
          className="px-3 py-2 rounded-xl border border-white/20 text-xs font-semibold hover:bg-white/10 cursor-pointer"
        >
          ዋና ገጽ
        </button>
      </div>

      <ExtendedMemberForm
        mode="apply"
        inline
        allMembers={[]}
        departments={DEFAULT_DEPARTMENTS}
        onApplySubmit={handleApplySubmit}
        onClose={handleBackHome}
        onNotify={showToast}
      />

      {toast && (
        <div
          role="alert"
          className={`fixed bottom-5 right-5 z-[60] max-w-sm px-4 py-3 rounded-2xl text-xs font-semibold shadow-2xl border ${
            toast.isError
              ? 'bg-rose-900/95 border-rose-300/40 text-rose-100'
              : 'bg-[#0f3d37]/95 border-[#8ef0d6]/40 text-white'
          }`}
        >
          {toast.msg}
        </div>
      )}
    </div>
  );
};
