import { deleteApp, FirebaseOptions, initializeApp } from 'firebase/app';
import {
  EmailAuthProvider,
  createUserWithEmailAndPassword,
  deleteUser,
  getAuth,
  reauthenticateWithCredential,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut,
  updatePassword,
  verifyBeforeUpdateEmail,
} from 'firebase/auth';
import { doc, serverTimestamp, updateDoc } from 'firebase/firestore';
import { auth, db } from '../firebase';

/**
 * Free-tier (Spark) Firebase Authentication helpers for email-less church members.
 *
 * How it works without Blaze / Cloud Functions:
 * 1. Members enter their Member Username / Badge ID + Password (no email needed).
 * 2. Internally, the ID is mapped deterministically to a synthetic email:
 *    `<normalizedId>@members.bolefgbc.app`
 * 3. When the Secretariat creates a new member account (or migrates an existing
 *    legacy member who does not yet have a Firebase Auth account), we spin up a
 *    temporary SECONDARY Firebase App instance, create the user there, sign the
 *    secondary instance out, and delete it. The admin's primary `auth` session
 *    is NEVER signed out!
 * 4. NOTE (Spark limitation): If an already-migrated email-less member forgets
 *    their password, a browser client CANNOT reset another user's password in
 *    Firebase Auth without Firebase Admin SDK (or a real email address for
 *    `sendPasswordResetEmail`).
 *
 * Status: Staged helper module — NOT wired to live App.tsx yet until approved
 * against a separate test Firebase project.
 */

export const SYNTHETIC_EMAIL_DOMAIN = 'members.bolefgbc.app';

export function isSyntheticMemberEmail(email?: string | null): boolean {
  return Boolean(email && email.trim().toLowerCase().endsWith(`@${SYNTHETIC_EMAIL_DOMAIN}`));
}

export function isValidRealEmail(email?: string | null): boolean {
  if (!email) return false;
  const clean = email.trim().toLowerCase();
  if (clean.length < 5 || clean.length > 200) return false;
  if (isSyntheticMemberEmail(clean)) return false;
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean);
}

export function getCurrentMemberAuthStatus(): { email: string | null; isSynthetic: boolean } {
  const email = auth.currentUser?.email || null;
  return { email, isSynthetic: isSyntheticMemberEmail(email) };
}

export function memberIdToAuthEmail(memberIdOrUsername: string): string {
  const clean = memberIdOrUsername
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9._-]/g, '');
  if (clean.length < 3) {
    throw new Error('የአባል መለያ ስም/ቁጥር ቢያንስ 3 ፊደላት ወይም ቁጥሮች መሆን አለበት።');
  }
  return `${clean}@${SYNTHETIC_EMAIL_DOMAIN}`;
}

export function isValidTempPassword(password: string): boolean {
  return password.length >= 8 && password.trim().length >= 8;
}

export interface CreateMemberAuthResult {
  uid: string;
  authEmail: string;
}

/**
 * Creates a Firebase Auth account for a new or not-yet-migrated member
 * WITHOUT signing out the currently logged-in office admin.
 */
export async function createMemberAccountWithoutAdminLogout(
  firebaseConfig: FirebaseOptions,
  memberIdOrUsername: string,
  temporaryPassword: string,
  realEmail?: string
): Promise<CreateMemberAuthResult> {
  if (!isValidTempPassword(temporaryPassword)) {
    throw new Error('ጊዜያዊ ኮዱ ቢያንስ 8 ፊደላት ወይም ቁጥሮች መሆን አለበት።');
  }

  const trimmedReal = (realEmail || '').trim().toLowerCase();
  if (trimmedReal && !isValidRealEmail(trimmedReal)) {
    throw new Error('እባክዎ ትክክለኛ የኢሜይል አድራሻ (ለምሳሌ name@gmail.com) ያስገቡ ወይም ባዶ ይተውት።');
  }

  const authEmail = trimmedReal ? trimmedReal : memberIdToAuthEmail(memberIdOrUsername);
  const secondaryAppName = `member-creator-${Date.now()}`;
  const secondaryApp = initializeApp(firebaseConfig, secondaryAppName);
  const secondaryAuth = getAuth(secondaryApp);

  try {
    const cred = await createUserWithEmailAndPassword(
      secondaryAuth,
      authEmail,
      temporaryPassword
    );
    const uid = cred.user.uid;
    await signOut(secondaryAuth);
    return { uid, authEmail };
  } finally {
    await deleteApp(secondaryApp).catch(() => {});
  }
}

/**
 * Deletes a newly created orphan member Auth account via a temporary secondary app
 * (used strictly on rollback when the matching Firestore `members/{uid}` write fails).
 * Never signs out the primary admin session.
 */
export async function deleteOrphanMemberAuthAccount(
  firebaseConfig: FirebaseOptions,
  authEmail: string,
  temporaryPassword: string
): Promise<boolean> {
  if (!authEmail || !temporaryPassword) return false;
  const secondaryApp = initializeApp(firebaseConfig, `member-rollback-${Date.now()}`);
  const secondaryAuth = getAuth(secondaryApp);
  try {
    const cred = await signInWithEmailAndPassword(secondaryAuth, authEmail, temporaryPassword);
    await deleteUser(cred.user);
    return true;
  } catch (err) {
    console.warn('Orphan Auth rollback skipped:', err);
    return false;
  } finally {
    await signOut(secondaryAuth).catch(() => {});
    await deleteApp(secondaryApp).catch(() => {});
  }
}

/**
 * Signs a member in using EITHER their Member Username (`@members.bolefgbc.app`)
 * OR their registered REAL email address (e.g. Gmail).
 */
export async function signInMemberWithId(
  memberIdOrEmail: string,
  password: string
) {
  const raw = memberIdOrEmail.trim().toLowerCase();
  const authEmail = raw.includes('@') ? raw : memberIdToAuthEmail(raw);
  return signInWithEmailAndPassword(auth, authEmail, password);
}

export class PasswordChangeError extends Error {
  code: string;
  step: 'validation' | 'auth' | 'firestore';
  passwordAlreadyChanged: boolean;
  needsReauth: boolean;

  constructor(
    message: string,
    opts: {
      code?: string;
      step: 'validation' | 'auth' | 'firestore';
      passwordAlreadyChanged?: boolean;
      needsReauth?: boolean;
    }
  ) {
    super(message);
    Object.setPrototypeOf(this, new.target.prototype);
    this.name = 'PasswordChangeError';
    this.code = opts.code || 'unknown';
    this.step = opts.step;
    this.passwordAlreadyChanged = Boolean(opts.passwordAlreadyChanged);
    this.needsReauth = Boolean(opts.needsReauth);
  }
}

export function isPasswordChangeError(err: unknown): err is PasswordChangeError {
  return (
    err instanceof PasswordChangeError ||
    (typeof err === 'object' &&
      err !== null &&
      'step' in err &&
      'passwordAlreadyChanged' in err &&
      'needsReauth' in err &&
      'message' in err)
  );
}

function getFirebaseErrorCode(err: unknown): string {
  if (typeof err === 'object' && err !== null && 'code' in err) {
    return String((err as { code?: unknown }).code || '');
  }
  return '';
}

function mapAuthPasswordError(err: unknown, isSelfChange = false): PasswordChangeError {
  const code = getFirebaseErrorCode(err);
  if (code === 'auth/requires-recent-login') {
    return new PasswordChangeError(
      isSelfChange
        ? 'ለደህንነት ሲባል የአሁኑን ፓስወርድዎን እንደገና ያስገቡና ይቀጥሉ።'
        : 'ለደህንነት ሲባል የአሁኑን ጊዜያዊ ፓስወርድዎን እንደገና ያስገቡና ይቀጥሉ።',
      { code, step: 'auth', needsReauth: true }
    );
  }
  if (
    code === 'auth/wrong-password' ||
    code === 'auth/invalid-credential'
  ) {
    return new PasswordChangeError(
      isSelfChange
        ? 'ያስገቡት የአሁኑ ፓስወርድ ትክክል አይደለም።'
        : 'ያስገቡት የአሁኑ ጊዜያዊ ፓስወርድ ትክክል አይደለም።',
      { code, step: 'auth', needsReauth: true }
    );
  }
  if (
    code === 'auth/weak-password' ||
    code === 'auth/password-does-not-meet-requirements'
  ) {
    return new PasswordChangeError(
      'አዲሱ ፓስወርድ ጠንካራ አይደለም። ቢያንስ 8 ፊደላት፣ ትልቅ/ትንሽ ፊደል፣ ቁጥር እና ልዩ ምልክት (ለምሳሌ !@#) ይጠቀሙ።',
      { code, step: 'auth' }
    );
  }
  if (code === 'auth/network-request-failed') {
    return new PasswordChangeError(
      'የኢንተርኔት ግንኙነት ችግር ተከስቷል። እባክዎ ኔትዎርክዎን አረጋግጠው እንደገና ይሞክሩ።',
      { code, step: 'auth' }
    );
  }
  if (code === 'auth/too-many-requests') {
    return new PasswordChangeError(
      'ብዙ ጊዜ ስለሞከሩ ለጥቂት ደቂቃዎች ጠብቀው እንደገና ይሞክሩ።',
      { code, step: 'auth' }
    );
  }
  if (code === 'auth/user-token-expired' || code === 'auth/user-disabled') {
    return new PasswordChangeError(
      'የመግቢያ ጊዜዎ አልቋል ወይም አካውንቱ ታግዷል። እባክዎ ወጥተው በድጋሚ ይግቡ።',
      { code, step: 'auth' }
    );
  }
  const fallback = err instanceof Error ? err.message : 'ፓስወርድ መቀየር አልተቻለም።';
  return new PasswordChangeError(`ፓስወርድ መቀየር አልተቻለም፡ ${fallback}`, {
    code: code || 'auth/unknown',
    step: 'auth',
  });
}

export async function clearMustChangePasswordFlag(memberDocId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'members', memberDocId), {
      mustChangePassword: false,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    const code = getFirebaseErrorCode(err);
    const raw = err instanceof Error ? err.message : String(err || '');
    console.error('clearMustChangePasswordFlag failed:', { memberDocId, code, raw, err });
    if (code === 'permission-denied') {
      throw new PasswordChangeError(
        `አዲሱ ፓስወርድዎ ተቀይሯል! ነገር ግን "mustChangePassword"ን ዳታቤዝ ላይ ማዘመን ተከልክሏል (${raw || code})። በሚቀጥለው ጊዜ በአዲሱ ፓስወርድ ይግቡ።`,
        { code, step: 'firestore', passwordAlreadyChanged: true }
      );
    }
    throw new PasswordChangeError(
      `አዲሱ ፓስወርድዎ ተቀይሯል፣ ነገር ግን ዳታቤዝ ላይ ማዘመን አልተቻለም፡ ${raw || code || 'unknown'}`,
      { code: code || 'firestore/unknown', step: 'firestore', passwordAlreadyChanged: true }
    );
  }
}

/**
 * Forces a newly logged-in member to replace their office-issued temporary code,
 * then clears `mustChangePassword` on their own `members/{uid}` document.
 *
 * Supports optional `currentPassword` so if Firebase Auth requires recent login,
 * the user can re-authenticate seamlessly inside the modal.
 */
export async function completeFirstLoginPasswordChange(
  memberDocId: string,
  newPassword: string,
  options?: { currentPassword?: string; skipAuthUpdate?: boolean }
): Promise<void> {
  const user = auth.currentUser;
  if (!user) {
    throw new PasswordChangeError('እባክዎ መጀመሪያ በመለያዎ ይግቡ።', {
      code: 'auth/no-current-user',
      step: 'auth',
    });
  }

  if (options?.skipAuthUpdate) {
    await clearMustChangePasswordFlag(memberDocId);
    return;
  }

  if (!isValidTempPassword(newPassword)) {
    throw new PasswordChangeError(
      'አዲሱ ፓስወርድ ቢያንስ 8 ፊደላት ወይም ቁጥሮች መሆን አለበት።',
      { code: 'validation/too-short', step: 'validation' }
    );
  }

  if (options?.currentPassword && user.email) {
    try {
      const credential = EmailAuthProvider.credential(user.email, options.currentPassword);
      await reauthenticateWithCredential(user, credential);
    } catch (err) {
      throw mapAuthPasswordError(err);
    }
  }

  try {
    await updatePassword(user, newPassword);
  } catch (err) {
    throw mapAuthPasswordError(err);
  }

  await clearMustChangePasswordFlag(memberDocId);
}

/**
 * Allows an already signed-in member to change their own password anytime
 * using their current password for re-authentication (no Firestore write needed).
 */
export async function changeOwnMemberPassword(
  currentPassword: string,
  newPassword: string
): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.email) {
    throw new PasswordChangeError('እባክዎ መጀመሪያ በመለያዎ ይግቡ።', {
      code: 'auth/no-current-user',
      step: 'auth',
    });
  }
  if (!currentPassword.trim()) {
    throw new PasswordChangeError('እባክዎ የአሁኑን ፓስወርድዎን ያስገቡ።', {
      code: 'validation/missing-current',
      step: 'validation',
    });
  }
  if (!isValidTempPassword(newPassword)) {
    throw new PasswordChangeError(
      'አዲሱ ፓስወርድ ቢያንስ 8 ፊደላት ወይም ቁጥሮች መሆን አለበት።',
      { code: 'validation/too-short', step: 'validation' }
    );
  }
  if (newPassword === currentPassword) {
    throw new PasswordChangeError('አዲሱ ፓስወርድ ከአሁኑ ፓስወርድ የተለየ መሆን አለበት።', {
      code: 'validation/same-password',
      step: 'validation',
    });
  }

  try {
    const credential = EmailAuthProvider.credential(user.email, currentPassword);
    await reauthenticateWithCredential(user, credential);
  } catch (err) {
    throw mapAuthPasswordError(err, true);
  }

  try {
    await updatePassword(user, newPassword);
  } catch (err) {
    throw mapAuthPasswordError(err, true);
  }
}

/**
 * Works on Spark (Free) plan ONLY for members who registered a REAL email address.
 */
export async function sendResetEmailIfRealEmail(realEmail: string): Promise<void> {
  const clean = realEmail.trim().toLowerCase();
  if (!isValidRealEmail(clean)) {
    throw new Error(
      'እባክዎ ትክክለኛ የኢሜይል አድራሻ (ለምሳሌ Gmail) ያስገቡ። ኢሜይል ለሌላቸው አባላት ወደ ጽህፈት ቤት ጥያቄ መላክ ይችላሉ።'
    );
  }
  await sendPasswordResetEmail(auth, clean);
}

/**
 * Upgrades an existing synthetic-email member account IN PLACE (keeping the exact
 * same UID and 100% of prayers/receipts/departments) to a real email address.
 * Firebase sends a verification link to the new email before completing the switch.
 */
export async function linkRealEmailToCurrentMember(
  currentPassword: string,
  newRealEmail: string
): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.email) {
    throw new PasswordChangeError('እባክዎ መጀመሪያ በመለያዎ ይግቡ።', {
      code: 'auth/no-current-user',
      step: 'auth',
    });
  }
  const clean = newRealEmail.trim().toLowerCase();
  if (!isValidRealEmail(clean)) {
    throw new PasswordChangeError('እባክዎ ትክክለኛ የኢሜይል አድራሻ (ለምሳሌ name@gmail.com) ያስገቡ።', {
      code: 'validation/invalid-email',
      step: 'validation',
    });
  }
  if (!currentPassword.trim()) {
    throw new PasswordChangeError('ለደህንነት ሲባል የአሁኑን ፓስወርድዎን ያስገቡ።', {
      code: 'validation/missing-current',
      step: 'validation',
    });
  }
  try {
    const credential = EmailAuthProvider.credential(user.email, currentPassword);
    await reauthenticateWithCredential(user, credential);
  } catch (err) {
    throw mapAuthPasswordError(err, true);
  }
  try {
    await verifyBeforeUpdateEmail(user, clean);
  } catch (err) {
    const code = getFirebaseErrorCode(err);
    if (code === 'auth/email-already-in-use') {
      throw new PasswordChangeError('ይህ ኢሜይል ቀድሞውኑ በሌላ መለያ ተመዝግቧል።', {
        code,
        step: 'auth',
      });
    }
    if (code === 'auth/operation-not-allowed') {
      throw new PasswordChangeError(
        'ኢሜይል ማያያዝ በFirebase Console ውስጥ መብራት አለበት (auth/operation-not-allowed)።',
        { code, step: 'auth' }
      );
    }
    if (code === 'auth/invalid-email') {
      throw new PasswordChangeError('ያስገቡት የኢሜይል አድራሻ ትክክል አይደለም።', {
        code,
        step: 'auth',
      });
    }
    throw mapAuthPasswordError(err, true);
  }
}
