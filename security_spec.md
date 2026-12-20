# SHADOW TRAP 4.0 — Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. **PII Isolation**: `/players/{userId}` holds only public game identity (`username`, `playerCode`, `selectedSkin`, `equippedWeapon`, `pvpRating`) and zero PII. Private cloud saves live exclusively in `/users/{userId}/private/{docId}` readable/writable ONLY by `isOwner(userId)` with verified email.
2. **Identity Integrity**: Every document created by a user must bind its owner field (`uid`, `authorUid`, `fromUid`, `userId`, `reporterUid`) strictly to `request.auth.uid`, and immutable identity/creation fields (`uid`, `authorUid`, `createdAt`) can never change on update.
3. **Strict Timestamps**: Every `createdAt` and `updatedAt` field must equal `request.time` (server timestamp).
4. **Community Level Validation**: Only levels with `validated == true`, `playCount == 0`, and `likesCount == 0` can be created; clients cannot directly increment `playCount` or inflate `likesCount` — `playCount` is updated exclusively server-side/by Admin SDK.
5. **Atomic Likes**: Incrementing/decrementing `communityLevels/{levelId}.likesCount` by +/-1 requires the matching `/likes/{uid}` document to exist/not exist after the atomic batch (`existsAfter` / `getAfter`).
6. **Friend Request Terminal State Locking**: Once a friend request transitions from `pending` to `accepted` or `rejected` (only by `toUid`), no further updates are permitted.
7. **Server-Authoritative Progression, Combat & Leaderboards**: `xp`, `playerLevel`, PvP hits, HP, match winners, ELO rating updates, Global Event rewards, and Global Leaderboard submissions are validated exclusively on the Express/WebSocket server (`server.ts`) or Admin SDK — never writable directly from client Firestore calls.
8. **Admin Registry Only**: Admin privileges are granted strictly by the existence of `/admins/{uid}` (no hardcoded email claims).

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Shadow Field Injection on Profile**: Creating `/players/u1` with an extra `isAdmin: true` ghost field -> MUST DENY (`keys().hasOnly(...)`).
2. **Identity Spoofing on Community Level**: User `u1` creating `/communityLevels/lvl1` with `authorUid: "u2"` -> MUST DENY.
3. **Private Cloud Save PII Read by Non-Owner**: User `u2` calling `get` on `/users/u1/private/cloudSave` -> MUST DENY.
4. **Unverified Email Write**: Authenticated user with `email_verified: false` attempting to publish a community level -> MUST DENY.
5. **Path ID Poisoning**: Creating `/communityLevels/` with a 200-char or invalid-char ID (`../../evil`) -> MUST DENY (`isValidId`).
6. **Inflated Initial Counts on Level Publish**: Creating `/communityLevels/lvl2` with `likesCount: 9999` or `playCount: 500` -> MUST DENY.
7. **Unvalidated Community Level Publish**: Creating `/communityLevels/lvl3` with `validated: false` -> MUST DENY.
8. **Non-Atomic Like Manipulation**: Updating `communityLevels/lvl1.likesCount` by `+1` without creating `/communityLevels/lvl1/likes/u2` in the same batch -> MUST DENY (`existsAfter`).
9. **Friend Request Self-Invite**: User `u1` creating `/friendRequests/u1_u1` with `fromUid == toUid` -> MUST DENY.
10. **Friend Request Terminal State Replay**: Updating an already `accepted` friend request back to `pending` -> MUST DENY.
11. **Client Timestamp Forgery**: Creating `/players/u1` with a backdated client `createdAt` != `request.time` -> MUST DENY.
12. **Oversized String / Denial-of-Wallet Payload**: Submitting `/contentReports/r1` with a 5,000-character `details` string or forged `status: "reviewed"` -> MUST DENY.
13. **Client Progression Forgery on Profile**: Creating `/players/u1` with `xp > 0` or `playerLevel != 1`, or updating `xp`/`playerLevel` directly from client -> MUST DENY.
14. **Direct Community Level playCount Manipulation**: Client attempting to update `/communityLevels/lvl1.playCount` directly -> MUST DENY.
15. **Hardcoded Admin Email Spoof**: User relying on an email claim without an `/admins/{uid}` document -> MUST NOT grant admin access.
