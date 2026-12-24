import { deleteApp, FirebaseOptions, initializeApp } from 'firebase/app';
import {
  createUserWithEmailAndPassword,
  getAuth,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut,
  updatePassword,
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
  return password.trim().length >= 8;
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
  temporaryPassword: string
): Promise<CreateMemberAuthResult> {
  if (!isValidTempPassword(temporaryPassword)) {
    throw new Error('ጊዜያዊ ኮዱ ቢያንስ 8 ፊደላት ወይም ቁጥሮች መሆን አለበት።');
  }

  const authEmail = memberIdToAuthEmail(memberIdOrUsername);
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
 * Signs a member in using their Member ID / Username + Password.
 */
export async function signInMemberWithId(
  memberIdOrUsername: string,
  password: string
) {
  const authEmail = memberIdToAuthEmail(memberIdOrUsername);
  return signInWithEmailAndPassword(auth, authEmail, password);
}

/**
 * Forces a newly logged-in member to replace their office-issued temporary code,
 * then clears `mustChangePassword` on their own `members/{uid}` document.
 */
export async function completeFirstLoginPasswordChange(
  memberDocId: string,
  newPassword: string
): Promise<void> {
  if (!auth.currentUser) {
    throw new Error('እባክዎ መጀመሪያ በመለያዎ ይግቡ።');
  }
  if (!isValidTempPassword(newPassword)) {
    throw new Error('አዲሱ ፓስወርድ ቢያንስ 8 ፊደላት ወይም ቁጥሮች መሆን አለበት።');
  }

  await updatePassword(auth.currentUser, newPassword);
  await updateDoc(doc(db, 'members', memberDocId), {
    mustChangePassword: false,
    updatedAt: serverTimestamp(),
  });
}

/**
 * Works on Spark (Free) plan ONLY for members who registered a REAL email address.
 */
export async function sendResetEmailIfRealEmail(realEmail: string): Promise<void> {
  const clean = realEmail.trim().toLowerCase();
  if (!clean || clean.endsWith(`@${SYNTHETIC_EMAIL_DOMAIN}`)) {
    throw new Error(
      'ኢሜይል ለሌላቸው አባላት በነጻ እቅድ (Spark) ከብራውዘር ላይ ፓስወርድ ዳግም ማስጀመር አይቻልም፤ እውነተኛ ኢሜይል ወይም የጽህፈት ቤት Admin SDK ስክሪፕት ያስፈልጋል።'
    );
  }
  await sendPasswordResetEmail(auth, clean);
}
