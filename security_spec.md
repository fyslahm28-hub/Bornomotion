# BornoMotion Firebase Security Specification

## 1. Data Invariants
1. **Owner Sovereignty**: Only the verified Project Owner (`foysalahamad102@gmail.com`, FOYSAL AHAMAD) can create, update, or delete `/admins/{adminId}` or `/app_settings/{settingId}`. Regular users cannot self-promote to admin.
2. **Hashed Keys Only**: `/licenses/{licenseId}` stores `licenseKeyHash` and `licenseKeyMasked` — never plaintext license keys.
3. **Strict User & Device Isolation**: A regular user can only read their own `/users/{uid}` document and their own `/licenses/{licenseId}` or `/devices/{deviceId}` where `resource.data.userId == request.auth.uid`, and can never modify license status, expiration, deviceLimit, or feature permissions.
4. **Immutable Audit Trail**: `/license_logs/{logId}` and `/owner_audit_logs/{logId}` entries cannot be updated or deleted by any client (only created by verified admins/owner or Cloud Functions).
5. **Server Timestamp Enforcement**: Every `createdAt` and `updatedAt` write through client rules must equal `request.time` (Firebase Server Time).
6. **Admin Key vs User Key Separation**: `admins` records and `licenses.keyScope` keep admin authorization strictly separate from studio user license keys.

## 2. The "Dirty Dozen" Attack Payloads (Must Return PERMISSION_DENIED)
1. **Unauthenticated read on `/licenses/lic-1`** -> Rejected by default deny & `isSignedIn()`.
2. **Self-promotion write to `/admins/{attackerUid}`** -> Rejected (`only isOwner()` may write `/admins`).
3. **Email spoofing without `email_verified: true`** -> Rejected (`email_verified == true` mandated).
4. **Cross-user read on `/users/{victimUid}`** -> Rejected (PII strictly restricted to `isOwnerUser(userId) || isAdmin()`).
5. **User modifying own `/licenses/{id}` `expiresAt` or `status`** -> Rejected (only `isAdmin()` can create/update/delete `/licenses`).
6. **Shadow/ghost field injection (`isAdmin: true`) on `/users/{uid}` create/update** -> Rejected by `keys().hasOnly(...)` and `affectedKeys().hasOnly(...)`.
7. **Forged client timestamp (`createdAt: '2099-01-01'`)** -> Rejected (`createdAt == request.time`).
8. **ID Poisoning (1KB junk doc ID in `/licenses/{badId}`)** -> Rejected by `isValidId()` regex & size limit.
9. **Blanket list query on `/licenses` by non-admin without `userId == request.auth.uid`** -> Rejected by `allow list: if isAdmin() || resource.data.userId == request.auth.uid`.
10. **Mutation or deletion of `/license_logs/{logId}`** -> Rejected (`allow update, delete: if false`).
11. **Non-admin modifying `/license_plans/30d` durationDays** -> Rejected (admin-only writes).
12. **Non-admin modifying `/app_settings/license_policy`** -> Rejected (owner-only writes).
