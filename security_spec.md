# Security Specification — Bole FGBC Digital CMS

## 1. Data Invariants
1. **Default Deny**: All unmatched paths are strictly denied (`allow read, write: if false;`).
2. **Email Verification Mandate**: Every write operation requires `request.auth != null && request.auth.token.email_verified == true`.
3. **PII Isolation**: `/members/{memberId}` contains phone numbers and residential addresses; reads (`get` and `list`) are restricted exclusively to the document owner (`memberId == request.auth.uid` / `resource.data.ownerUid == request.auth.uid`) or verified church admins.
4. **No Self-Approval of Ministries**: During self-registration or profile updates, a member may only set a department status to `'none'` or `'pending'` (or retain an already-`'approved'` status). Only verified church admins / leaders can transition a department status to `'approved'`.
5. **Financial Integrity & Anti-Fraud**: Receipts in `/receipts/{receiptId}` must use the normalized Transaction Reference (`ref`) as the document ID, preventing duplicate reference submissions atomically. Only verified Finance/Pastor admins can transition a receipt from `'pending'` to `'verified'` or `'flagged'`, and once `'verified'` it is terminally locked against member modification.
6. **Private Prayer Isolation**: Prayers with `visibility == 'pastor'` can only be read by the author or verified church admins; public prayers (`visibility == 'public'`) allow congregants to increment `amenCount` by exactly `+1` without touching any other fields.
7. **Temporal Integrity**: All `createdAt` and `updatedAt` timestamps on writes are strictly validated against `request.time`, and `createdAt` / `ownerUid` / `authorUid` are immutable on updates.

## 2. The "Dirty Dozen" Attack Payloads (Must Return PERMISSION_DENIED)
1. **Identity Spoofing on Member Create**: User A tries to create `/members/userB` with `ownerUid: "userB"`.
2. **Self-Approving Ministry Role**: Member creates `/members/{uid}` with `deptStatus.choir = "approved"`.
3. **Shadow Field Injection (Member)**: Member updates profile adding ghost field `isAdmin: true`.
4. **PII Scraping (`get`)**: Member A attempts to `get(/members/memberB)`.
5. **Unscoped List Query (`list`)**: Member A attempts `list(/members)` without scoping to `ownerUid == request.auth.uid`.
6. **Email Spoofing**: Unverified token (`email_verified: false`) matching admin email attempts to write `/church_content/pastor_post`.
7. **Receipt Status Tampering**: Member creates `/receipts/FT123456` with `status: "verified"` directly.
8. **Terminal Receipt Override**: Member tries to update an already-`verified` receipt to change `amount`.
9. **Private Prayer Snooping**: Member B attempts to read a prayer where `visibility == "pastor"` and `authorUid == "memberA"`.
10. **Prayer Amen Manipulation**: Member increments `amenCount` by `+500` or flips `prayed: true` on a public prayer.
11. **Resource Poisoning (ID)**: Attacker tries to create a receipt with a 500-character junk document ID containing invalid characters.
12. **Client Timestamp Forgery**: Member creates a prayer with `createdAt` set to a fabricated client date instead of `serverTimestamp()`.
