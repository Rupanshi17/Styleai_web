# StyleAI Security Specification

## 1. Data Invariants
1. Every document in `users/{userId}` holds private PII (`email`, `city`, sizes) and is readable/writable strictly by `request.auth.uid == userId`. Collection listing on `/users` is denied.
2. Every document in `wardrobeItems`, `outfits`, `plannerEvents`, `tryOns`, `chatMessages`, and `notifications` requires `ownerId == request.auth.uid` on create, immutable `ownerId` on update, and `resource.data.ownerId == request.auth.uid` on read/list/delete.
3. All document IDs (`userId`, `itemId`, `outfitId`, `eventId`, `tryOnId`, `messageId`, `notifId`) must match `^[a-zA-Z0-9_\-]+$` and be `<= 128` chars.
4. No base64 blobs are stored in Firestore documents; `imageUrl`, `garmentImageUrl`, and `resultImageUrl` are bounded to `<= 500` chars.
5. `createdAt` must equal `request.time` on creation and remain immutable on update; `updatedAt` must equal `request.time` on create and update.
6. All standard writes require `request.auth.token.email_verified == true`.
7. Arrays (`preferredColors`, `fashionStyles`, `preferredOccasions`, `seasons`, `occasions`, `itemIds`) are strictly size-capped and first-element type checked when non-empty.

## 2. Adversarial Payloads Tested ("Dirty Dozen")
1. **Cross-user profile read**: `GET /users/victimUid` by `attackerUid` -> DENIED.
2. **Users collection scrape**: `LIST /users` by any signed-in user -> DENIED.
3. **Spoofed wardrobe owner**: `CREATE /wardrobeItems/item1` with `ownerId: "victimUid"` -> DENIED.
4. **Unscoped wardrobe list**: `LIST /wardrobeItems` without `where("ownerId", "==", uid)` -> DENIED.
5. **Shadow field injection**: `CREATE /wardrobeItems/item1` with extra `isAdmin: true` -> DENIED (`hasOnly`).
6. **ID poisoning**: `CREATE /wardrobeItems/<1500 char junk>` -> DENIED (`isValidId`).
7. **Unverified email write**: `CREATE /outfits/o1` with `email_verified: false` -> DENIED.
8. **Fake timestamp**: `CREATE /outfits/o1` with client-forged `createdAt` != `request.time` -> DENIED.
9. **Owner transfer on update**: `UPDATE /wardrobeItems/item1` modifying `ownerId` -> DENIED.
10. **Unbounded array / base64 image**: `CREATE /tryOns/t1` with 2MB data URL in `resultImageUrl` -> DENIED (`size() <= 500`).
11. **Invalid enum value**: `UPDATE /wardrobeItems/item1` with `status: "Destroyed"` -> DENIED.
12. **Chat message mutation**: `UPDATE /chatMessages/m1` -> DENIED (messages are append/delete only).
