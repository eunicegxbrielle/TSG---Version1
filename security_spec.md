# Firestore Security Specification — The Shuttle Games

## Data Invariants
1. Document IDs across all collections must match `^[a-zA-Z0-9_.\-]+$` (max 128 chars) to prevent ID poisoning.
2. Every string and list field has an explicit size bound (no unbounded blobs or denial-of-wallet payloads).
3. Required and allowed keys are strictly validated via `hasAll` + `hasOnly` on create/update to block shadow fields.
4. `players` never stores `passwordHash` — hashed credentials live exclusively in `/credentials/{usernameKey}`.
5. `sessions` never stores base64 `qrCodeUrl` blobs — QR images are rendered dynamically client-side from the session URL.
6. `sessions/{sessionId}` tracks `tributesPresent` and `attendedPlayerIds` with bounded arrays (`<= 200`), updated atomically via `arrayUnion` on check-in so simultaneous phone scans never overwrite each other.
7. `queue/{playerId}` is keyed by `playerId` for idempotency so a player joining twice cannot duplicate their entry.
8. Unknown collections/paths fall through to the global default-deny catch-all (`allow read, write: if false;`).

## Adversarial Test Payloads ("Dirty Dozen")
1. **Shadow field on Player create**: `{ id: 'p-1', ..., isAdmin: true }` → rejected by `hasOnly`.
2. **Oversized Player name**: `{ name: 'A'.repeat(200) }` → rejected by `name.size() <= 120`.
3. **Invalid Player category**: `{ category: 'Champion' }` → rejected by enum allowlist.
4. **Oversized ID poisoning**: `/players/` + `'x'.repeat(200)` → rejected by `isValidId`.
5. **Shadow field on Credential create**: `{ usernameKey: 'alice', playerId: 'p-1', passwordHash: '...', role: 'admin' }` → rejected by `hasOnly`.
6. **Password hash leak on Player doc**: `{ ..., passwordHash: 'abc' }` → rejected by `hasOnly`.
7. **Invalid Session month**: `{ month: 'November' }` → rejected by `^\d{4}-\d{2}$`.
8. **Unbounded Session attendee array**: `attendedPlayerIds` length 250 → rejected by `.size() <= 200`.
9. **Invalid Court status**: `{ status: 'hacked' }` → rejected by enum allowlist.
10. **Invalid Queue playerId mismatch**: doc ID `p-1` with body `playerId: 'p-2'` → rejected by `incoming().playerId == playerId`.
11. **Shadow field on AppState**: `{ activeSessionId: 'S1', updatedAt: 1, hijack: true }` → rejected by `hasOnly`.
12. **Write to unknown collection**: `/admins/attacker` → rejected by default-deny catch-all.

## Deployment Note on Authentication
The current app uses Tribute username/password accounts and a Gamemaker portal passcode (not Google Sign-In) so players on separate phones can scan a QR code and join immediately without extra OAuth steps. Before sharing the app broadly outside your badminton club, consider migrating account authentication to Firebase Authentication (Google Sign-In or Email/Password) so Firestore rules can restrict writes to `request.auth.uid` and verified Gamemaker admins.
