/**
 * Firestore Rules Verification Script — Single Source of Truth (roster)
 *
 * Verifies that after a department leader removes a member
 * (departments/{deptId}/roster/{uid}.status -> 'none'), the member can
 * NO LONGER read departments/{deptId}/messages — even if legacy
 * members/{uid}.deptStatus.{deptId} still says 'approved'.
 *
 * Requires Java 11+ and @firebase/rules-unit-testing installed locally:
 *   npm i -D @firebase/rules-unit-testing
 *   firebase emulators:exec --config firebase.emulator.json --only firestore "node scripts/test-roster-revocation.mjs"
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
} from '@firebase/rules-unit-testing';
import { doc, getDoc, getDocs, collection, query, where, setDoc, updateDoc, serverTimestamp } from 'firebase/firestore';

const PROJECT_ID = 'bole-fgbc-rules-test';
const rules = fs.readFileSync('firestore.rules', 'utf8');

const testEnv = await initializeTestEnvironment({
  projectId: PROJECT_ID,
  firestore: { rules, host: '127.0.0.1', port: 8080 },
});

try {
  // Seed test data bypassing rules
  await testEnv.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await setDoc(doc(db, 'departments', 'choir'), {
      id: 'choir',
      name: 'Choir',
      leader: 'Leader',
      updatedAt: new Date(),
    });
    await setDoc(doc(db, 'department_secrets', 'choir'), {
      deptId: 'choir',
      leaderEmail: 'leader@bolefgbc.test',
      updatedAt: new Date(),
    });
    await setDoc(doc(db, 'members', 'memberA'), {
      fullName: 'Abebe Bekele',
      active: true,
      // Deliberately stale legacy 'approved' value — MUST be ignored by rules!
      deptStatus: { choir: 'approved' },
      updatedAt: new Date(),
    });
    await setDoc(doc(db, 'departments', 'choir', 'roster', 'memberA'), {
      memberId: 'memberA',
      deptId: 'choir',
      fullName: 'Abebe Bekele',
      status: 'approved',
      absences: 0,
      updatedAt: new Date(),
    });
    await setDoc(doc(db, 'departments', 'choir', 'messages', 'm1'), {
      deptId: 'choir',
      title: 'Rehearsal',
      body: 'Saturday 9:00',
      authorUid: 'leaderUid',
      authorName: 'Leader',
      createdAt: new Date(),
    });
  });

  const memberDb = testEnv.authenticatedContext('memberA', { email: 'membera@members.bolefgbc.app', email_verified: false }).firestore();
  const leaderDb = testEnv.authenticatedContext('leaderUid', { email: 'leader@bolefgbc.test', email_verified: true }).firestore();

  // 1. While roster.status == 'approved', member CAN read dept messages
  await assertSucceeds(getDoc(doc(memberDb, 'departments', 'choir', 'messages', 'm1')));
  await assertSucceeds(getDocs(query(collection(memberDb, 'departments', 'choir', 'messages'), where('deptId', '==', 'choir'))));

  // 2. Non-admin leader CANNOT read members/{memberA} (PII protected)
  await assertFails(getDoc(doc(leaderDb, 'members', 'memberA')));

  // 3. Leader removes member via roster.status = 'none'
  await assertSucceeds(updateDoc(doc(leaderDb, 'departments', 'choir', 'roster', 'memberA'), {
    status: 'none',
    absences: 0,
    updatedAt: serverTimestamp(),
  }));

  // 4. After removal, member CANNOT get or list dept messages (even with stale members.deptStatus.choir == 'approved')
  await assertFails(getDoc(doc(memberDb, 'departments', 'choir', 'messages', 'm1')));
  await assertFails(getDocs(query(collection(memberDb, 'departments', 'choir', 'messages'), where('deptId', '==', 'choir'))));

  // 5. Member CANNOT re-approve themselves on roster
  await assertFails(updateDoc(doc(memberDb, 'departments', 'choir', 'roster', 'memberA'), {
    status: 'approved',
    absences: 0,
    updatedAt: serverTimestamp(),
  }));

  assert.ok(true);
  console.log('ALL_ROSTER_REVOCATION_TESTS_PASSED');
} finally {
  await testEnv.cleanup();
}
