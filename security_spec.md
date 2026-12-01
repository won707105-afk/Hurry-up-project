# Security Specification — 허리UP! Cloud Firestore Rules

## 1. Data Invariants
1. Every document under `/users/{userId}` belongs strictly to the authenticated user whose `request.auth.uid == userId`.
2. PII (`email`, body metrics, health/posture records) is never publicly readable or readable by other signed-in users (`allow list` on `/users` is denied completely).
3. Subcollection documents (`/users/{userId}/postureRecords/{recordId}`, `/users/{userId}/workoutLogs/{logId}`, `/users/{userId}/workoutMissions/{missionId}`, `/users/{userId}/workoutBehaviorLogs/{logId}`, `/users/{userId}/customWorkouts/{workoutId}`, `/users/{userId}/seniorSimulations/{recordId}`) cannot exist without a valid parent `/users/{userId}` document owned by `request.auth.uid`, and their `uid` field must match `request.auth.uid`.
4. Immutable ownership & timestamps: `uid` and `createdAt` cannot be changed after creation; `createdAt` and `updatedAt` must equal `request.time`.
5. Strict key allowlists (`hasAll` + `hasOnly`) and bounded lengths/array sizes prevent shadow fields and payload bloat.

## 2. The "Dirty Dozen" Attack Payloads (Expected: PERMISSION_DENIED)
1. **Unauthenticated read**: `get /users/user123` with `auth == null` -> DENIED.
2. **Cross-user read (PII leak)**: `get /users/victimUid` with `auth.uid == 'attackerUid'` -> DENIED.
3. **Collection-wide user scraping**: `list /users` with `auth.uid == 'attackerUid'` -> DENIED.
4. **UID spoofing on user create**: `create /users/victimUid` with `{ uid: 'victimUid', ... }` when `auth.uid == 'attackerUid'` -> DENIED.
5. **Shadow field injection**: `create /users/attackerUid` with extra field `isAdmin: true` -> DENIED (`hasOnly` check).
6. **Privilege/Immortal field mutation**: `update /users/attackerUid` changing `uid` or `createdAt` -> DENIED.
7. **Timestamp forgery**: `create /users/attackerUid` with client-supplied `createdAt != request.time` -> DENIED.
8. **Oversized nickname/ID poisoning**: `create /users/attackerUid` with `nickname` > 40 chars or `recordId` > 128 chars or invalid regex -> DENIED.
9. **Unbounded array abuse**: `update /users/attackerUid` with `bookmarkedWorkouts` of size > 30 or `weeklyPlan` != 7 -> DENIED.
10. **Orphaned subcollection write**: `create /users/attackerUid/postureRecords/rec1` when parent `/users/attackerUid` does not exist -> DENIED (`Master Gate`).
11. **Cross-user subcollection list**: `list /users/victimUid/postureRecords` with `auth.uid == 'attackerUid'` -> DENIED.
12. **Subcollection UID mismatch**: `create /users/attackerUid/workoutLogs/log1` with `{ uid: 'victimUid', ... }` -> DENIED.
13. **Unbounded discomfortAreas / invalid enum injection**: `create /users/attackerUid/workoutBehaviorLogs/b1` with `discomfortAreas.size() > 8` or invalid `enjoymentRating` -> DENIED.
14. **Ghost field on workoutMission endSummary update**: `update /users/attackerUid/workoutMissions/m1` altering `startDateStr` or injecting unknown key -> DENIED.
15. **Oversized or non-70 targetAge seniorSimulations injection**: `create /users/attackerUid/seniorSimulations/rec1` with `targetAge != 70` or `frontImageRef` > 120,000 chars -> DENIED.

