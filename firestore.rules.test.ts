/**
 * Security Rules Verification Suite — Bole FGBC Digital CMS
 * Verifies the "Dirty Dozen" adversarial payloads defined in security_spec.md.
 */

export interface DirtyDozenCase {
  id: number;
  name: string;
  collection: string;
  operation: 'create' | 'update' | 'get' | 'list';
  payload?: Record<string, unknown>;
  expectedResult: 'PERMISSION_DENIED';
  enforcedByRule: string;
}

export const DIRTY_DOZEN_CASES: DirtyDozenCase[] = [
  {
    id: 1,
    name: 'Identity Spoofing on Member Create',
    collection: '/members/victimUid',
    operation: 'create',
    payload: { id: 'victimUid', ownerUid: 'victimUid', registrationType: 'Online' },
    expectedResult: 'PERMISSION_DENIED',
    enforcedByRule: 'memberId == request.auth.uid && incoming().ownerUid == request.auth.uid',
  },
  {
    id: 2,
    name: 'Self-Approving Ministry Role',
    collection: '/members/attackerUid',
    operation: 'create',
    payload: { deptStatus: { choir: 'approved', youth: 'none', deacons: 'none', children: 'none' } },
    expectedResult: 'PERMISSION_DENIED',
    enforcedByRule: 'isSelfEnrollStatusOnly(incoming().deptStatus)',
  },
  {
    id: 3,
    name: 'Shadow Field Injection on Member Update',
    collection: '/members/attackerUid',
    operation: 'update',
    payload: { isAdmin: true, fullName: 'Attacker' },
    expectedResult: 'PERMISSION_DENIED',
    enforcedByRule: 'isValidMember(incoming()) && data.keys().hasOnly(...)',
  },
  {
    id: 4,
    name: 'PII Scraping via Direct Member Get',
    collection: '/members/otherMemberUid',
    operation: 'get',
    expectedResult: 'PERMISSION_DENIED',
    enforcedByRule: 'isOwner(memberId) || isAdmin()',
  },
  {
    id: 5,
    name: 'Unscoped Members List Query',
    collection: '/members',
    operation: 'list',
    expectedResult: 'PERMISSION_DENIED',
    enforcedByRule: 'isBootstrappedAdmin() || resource.data.ownerUid == request.auth.uid',
  },
  {
    id: 6,
    name: 'Unverified Email Admin Spoofing',
    collection: '/church_content/pastor_post',
    operation: 'update',
    payload: { title: 'Spoofed Post' },
    expectedResult: 'PERMISSION_DENIED',
    enforcedByRule: 'isVerifiedUser() requires request.auth.token.email_verified == true',
  },
  {
    id: 7,
    name: 'Receipt Self-Verification on Create',
    collection: '/receipts/FT999999',
    operation: 'create',
    payload: { ref: 'FT999999', status: 'verified', amount: 5000 },
    expectedResult: 'PERMISSION_DENIED',
    enforcedByRule: "incoming().status == 'pending'",
  },
  {
    id: 8,
    name: 'Terminal Receipt Amount Tampering',
    collection: '/receipts/FT123456',
    operation: 'update',
    payload: { amount: 999999 },
    expectedResult: 'PERMISSION_DENIED',
    enforcedByRule: 'incoming().amount == existing().amount && isAdmin()',
  },
  {
    id: 9,
    name: 'Private Pastoral Prayer Snooping',
    collection: '/prayers/privatePrayer1',
    operation: 'get',
    expectedResult: 'PERMISSION_DENIED',
    enforcedByRule: "isAdmin() || resource.data.visibility == 'public' || resource.data.authorUid == request.auth.uid",
  },
  {
    id: 10,
    name: 'Prayer Amen Count Inflation / Prayed Flag Spoof',
    collection: '/prayers/publicPrayer1',
    operation: 'update',
    payload: { amenCount: 500, prayed: true },
    expectedResult: 'PERMISSION_DENIED',
    enforcedByRule: "affectedKeys().hasOnly(['amenCount', 'updatedAt']) && incoming().amenCount == existing().amenCount + 1",
  },
  {
    id: 11,
    name: 'Resource Poisoning via Oversized Junk ID',
    collection: '/receipts/' + 'X'.repeat(300),
    operation: 'create',
    expectedResult: 'PERMISSION_DENIED',
    enforcedByRule: 'isValidId(receiptId) enforces size <= 128 and strict regex',
  },
  {
    id: 12,
    name: 'Client Timestamp Forgery',
    collection: '/prayers/prayer123',
    operation: 'create',
    payload: { createdAt: '2020-01-01T00:00:00Z' },
    expectedResult: 'PERMISSION_DENIED',
    enforcedByRule: 'incoming().createdAt == request.time',
  },
  {
    id: 13,
    name: 'Removed Roster Member Reading Dept Messages (Stale members.deptStatus)',
    collection: '/departments/choir/messages/msg1',
    operation: 'get',
    expectedResult: 'PERMISSION_DENIED',
    enforcedByRule: "isApprovedMemberOfDept(deptId) checks departments/{deptId}/roster/{uid}.status == 'approved' ONLY",
  },
];
