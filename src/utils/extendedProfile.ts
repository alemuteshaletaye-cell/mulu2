import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import { db } from '../firebase';
import { MemberExtendedProfile } from '../types';
import { sanitizeExtendedProfile } from '../data/memberFormConstants';

/**
 * Fetches the PII-isolated extended 5-step profile for a single member using a one-time getDoc.
 * Returns null if no extended profile has been saved yet (legacy members stay unaffected).
 */
export async function loadExtendedProfile(
  memberId: string
): Promise<MemberExtendedProfile | null> {
  if (!memberId) return null;
  const snap = await getDoc(doc(db, 'members', memberId, 'profile', 'details'));
  if (!snap.exists()) return null;
  return snap.data() as MemberExtendedProfile;
}

/**
 * Saves/updates /members/{memberId}/profile/details after sanitizing against blueprint limits.
 */
export async function saveExtendedProfile(
  memberId: string,
  profile: Partial<MemberExtendedProfile>
): Promise<void> {
  if (!memberId) throw new Error('Member ID ያስፈልጋል።');
  const payload = sanitizeExtendedProfile(profile, memberId);
  await setDoc(doc(db, 'members', memberId, 'profile', 'details'), {
    ...payload,
    updatedAt: serverTimestamp(),
  });
}
