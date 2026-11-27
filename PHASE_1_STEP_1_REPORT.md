# GiftLK – Phase 1 Step 1: Security & Identity Integrity Report

**Date:** November 28, 2026  
**Scope:** Phase 1 Step 1 ONLY — P0 Security & Identity Integrity Fixes (`PHASE_1_AUTH_SELLER_AUDIT.md` P0-1, P0-2, P0-3 + `P2002` error handling)  
**Database / Schema Changes:** None (no schema migrations or existing DB record modifications required in Step 1)

---

## 1. Files Modified

| File | Scope | Summary |
|---|---|---|
| [`backend/src/middleware/auth.ts`](file:///Users/charu/Documents/My%20Designs/E%20commerce%20site%20/backend/src/middleware/auth.ts) | P0-1, P0-2, Phone Normalization, Sync Race Guard | Restricted phone account linking exclusively to verified JWT `claims.phone` (`phone_verified === true`), hardened `isEmailVerifiedInClaims` & `isPhoneVerifiedInClaims`, added canonical Sri Lankan phone normalization + legacy format variant lookup, guarded suspended accounts from sync mutations, and handled concurrent `P2002` create races idempotently. |
| [`backend/src/routes/admin.ts`](file:///Users/charu/Documents/My%20Designs/E%20commerce%20site%20/backend/src/routes/admin.ts) | P0-3 | Protected `ADMIN` roles and `SUSPENDED`/non-`ACTIVE` accounts during seller application approval, blocked rejecting already `APPROVED` applications, removed arbitrary `"PENDING"` status reset without audit trail, and preserved suspended seller status during idempotent re-approval. |
| [`backend/src/middleware/errorHandler.ts`](file:///Users/charu/Documents/My%20Designs/E%20commerce%20site%20/backend/src/middleware/errorHandler.ts) | Error Handling (`P2002`) | Added structured `HTTP 409 Conflict` handling for Prisma `P2002` unique constraint errors (`EMAIL_CONFLICT`, `PHONE_CONFLICT`, `USERNAME_TAKEN`, `IDENTITY_CONFLICT`, `UNIQUE_CONFLICT`) without exposing raw Prisma internals. |

*(Note: `npm --prefix backend run build` also recompiled `backend/dist/` from updated TypeScript sources.)*

---

## 2. Exact Bugs Fixed

### Bug 1 — Unverified Phone Account Linking / Account Takeover (P0-1)
- **Previous Bug:** [`syncSupabaseUserToNeon`](file:///Users/charu/Documents/My%20Designs/E%20commerce%20site%20/backend/src/middleware/auth.ts#L154-L437) populated `cleanPhone` from `profileUpdates?.phone` (user-controlled `POST /api/auth/sync-supabase` request body) and matched/updated any unlinked Neon `User` row (`supabaseId: null`, such as seeded `user-nimali`) via `prisma.user.findFirst({ where: { phone: cleanPhone } })`, linking the attacker's `supabaseId` without any phone verification.
- **Fix Applied:**
  - Added [`normalizePhoneForAuth`](file:///Users/charu/Documents/My%20Designs/E%20commerce%20site%20/backend/src/middleware/auth.ts#L79-L89) and [`getPhoneLookupVariants`](file:///Users/charu/Documents/My%20Designs/E%20commerce%20site%20/backend/src/middleware/auth.ts#L95-L109) so canonical 9-digit numbers (`771234567`) and legacy spaced/prefixed formats (`"77 123 4567"`, `"0771234567"`, `"+94771234567"`, `"+94 77 123 4567"`) are matched uniformly without modifying existing DB records.
  - Added [`isPhoneVerifiedInClaims`](file:///Users/charu/Documents/My%20Designs/E%20commerce%20site%20/backend/src/middleware/auth.ts#L130-L137).
  - Step 3 phone linking now inspects ONLY `claims.phone` (from verified JWT claims) and requires `isPhoneVerifiedInClaims(claims) === true`. Unverified `claims.phone` matching an unlinked account throws `403 PHONE_VERIFICATION_REQUIRED`. Colliding request-body `profileUpdates?.phone` throws `409 PHONE_LINK_CONFLICT` without linking to or exposing the existing user row.
  - Added `SUSPENDED` account early return at Step 1 ([`auth.ts`](file:///Users/charu/Documents/My%20Designs/E%20commerce%20site%20/backend/src/middleware/auth.ts#L186-L188)) so suspended accounts cannot mutate profile fields through `/sync-supabase`.

### Bug 2 — Email Verification Bypass in `isEmailVerifiedInClaims` (P0-2)
- **Previous Bug:** `isEmailVerifiedInClaims` returned `true` unconditionally whenever `app_metadata.provider` was `"google"` or `"email"`, and fell back to `claims.email_verified !== false` (treating `undefined` as verified).
- **Live JWT Claim Verification Performed:** Inspected the project's Supabase Auth records before editing:
  - Confirmed Email users have `email_confirmed_at != null` and `user_metadata.email_verified: true`.
  - Verified Google OAuth users (`app_metadata.provider: "google"`) have `email_confirmed_at != null` and `user_metadata.email_verified: true`.
  - Unconfirmed Email users have `email_confirmed_at == null` and `user_metadata.email_verified: false`.
  - Standard Supabase GoTrue `AccessTokenClaims` do not always set root `email_verified`; GoTrue places `email_verified` / `phone_verified` in `user_metadata` (while OIDC/custom access token hooks may expose root claims).
- **Fix Applied:** [`isEmailVerifiedInClaims`](file:///Users/charu/Documents/My%20Designs/E%20commerce%20site%20/backend/src/middleware/auth.ts#L117-L124) now requires non-empty `claims.email`, fails immediately if either root `claims.email_verified === false` or `claims.user_metadata?.email_verified === false`, and returns `true` **only** when explicit `true` is present (`claims.email_verified === true || claims.user_metadata?.email_verified === true`). Provider checks and `!== false` fallbacks were removed.

### Bug 3 — Admin Seller Application State Corruption (P0-3)
- **Previous Bugs:** In [`PATCH /api/admin/applications/:id`](file:///Users/charu/Documents/My%20Designs/E%20commerce%20site%20/backend/src/routes/admin.ts#L321-L580):
  1. Approving unconditionally updated the linked user to `{ role: "SELLER", status: "ACTIVE" }`, capable of demoting an `ADMIN` or automatically reactivating a `SUSPENDED` account (including inside the idempotent repeat-approval branch).
  2. Rejecting an already `APPROVED` application was allowed, turning `SellerApplication.status` to `REJECTED` while leaving `User.role = SELLER` and `Shop.status = ACTIVE`.
  3. Sending `status: "PENDING"` reset the application status with no validation guard and no `AdminAuditLog` entry.
- **Fix Applied:**
  - Restricted allowed target statuses in Zod validation to `z.enum(["APPROVED", "REJECTED"])` (arbitrary `PENDING` resets rejected with `400 VALIDATION_ERROR`).
  - Blocked `APPROVED -> REJECTED` transitions with `409 CANNOT_REJECT_APPROVED_APPLICATION` (`"Cannot reject an already approved seller application while a seller shop is active. Suspend the seller user or shop instead."`).
  - Inside `prisma.$transaction`, verified applicant state before approval: blocks `ADMIN` role overwrite (`409 ADMIN_ROLE_PROTECTED`), blocks `SUSPENDED` applicant approval (`409 APPLICANT_SUSPENDED`), blocks non-`ACTIVE` accounts (`409 APPLICANT_NOT_ACTIVE`), and rejects orphaned missing applicant links (`409 APPLICANT_NOT_FOUND`).
  - Only promotes `role` when `applicant.role === "CUSTOMER"`, leaving `status` intact.
  - Idempotent `APPROVED -> APPROVED` re-clicks return the committed `application` and `shop` **without** mutating `User.role` or `User.status`.
  - Rejection audit log now records `previousStatus`.

### Bug 4 — Raw Prisma `P2002` Error Leaks / 500 Responses
- **Previous Bug:** [`errorHandler`](file:///Users/charu/Documents/My%20Designs/E%20commerce%20site%20/backend/src/middleware/errorHandler.ts#L16-L104) did not catch `Prisma.PrismaClientKnownRequestError` with `code === "P2002"`, returning `500 Internal server error` on duplicate unique fields or sync races.
- **Fix Applied:**
  - Mapped `P2002` in `errorHandler.ts` to clean `HTTP 409` JSON error codes (`EMAIL_CONFLICT`, `PHONE_CONFLICT`, `USERNAME_TAKEN`, `IDENTITY_CONFLICT`, `UNIQUE_CONFLICT`) with generic safe user messages.
  - Added `P2002` catch inside `syncSupabaseUserToNeon`'s `prisma.user.create` ([`auth.ts`](file:///Users/charu/Documents/My%20Designs/E%20commerce%20site%20/backend/src/middleware/auth.ts#L405-L437)) so concurrent first-login syncs on the same `supabaseId` resolve idempotently by returning the created user, while actual field collisions throw clean `409` `HttpError`s.

---

## 3. Security Decisions Made

1. **JWT Trust Boundary on Account Linking:** Account linking (`supabaseId: null -> claims.sub`) happens strictly on cryptographically verified Supabase JWKS JWT claims. Client request-body `phone` is treated purely as untrusted profile input for *new* user registration and conflict rejection (`409`), never as an identity-linking credential.
2. **Phone Lookup Variant Matching Without Mutating Seeded Rows:** Existing Neon data uses both `"77 123 4567"` (`user-nimali`) and 9-digit `"771234567"` (`ADMIN` and `CUSTOMER` accounts). Comparing all normalized variants (`getPhoneLookupVariants`) stops prefix/spacing bypasses while preserving existing user data intact without needing a destructive migration.
3. **Fail-Closed Claim Checks with Legitimate Google Support:** In Supabase Auth, `app_metadata.provider === "google"` users receive `user_metadata.email_verified: true`. Requiring explicit `=== true` on `email_verified` or `user_metadata.email_verified` (and rejecting whenever either is `false` or both missing) stops unverified email linking while keeping verified Google sign-in functional.
4. **Preventing State Desync Instead of Silently Demoting Active Shops:** Rejecting an already-`APPROVED` seller application returns `409` rather than leaving an orphaned live `Shop` or destroying active storefront/order references; admins use dedicated user/shop suspension endpoints (`PATCH /api/admin/users/:id/status`, `PATCH /api/admin/shops/:id/status`) with full audit logs.

---

## 4. Tests Performed & Results

Executed live integration + Express + Neon PostgreSQL tests (using disposable `test-s1-*` records cleaned up completely afterward) plus full build/type/lint verification:

| Check / Test Case | Expected Outcome | Observed Result |
|---|---|---|
| Pure unit checks: phone normalization (`+94 77...`, `077...`, `77 123...`, `9477...`, `<7` digits) & variant generation | Normalized `"771234567"`, `<7` -> `null`, variant matches `"77 123 4567"` | **PASS** |
| Pure JWT claim checks: verified Google (`user_metadata.email_verified: true`), top-level `email_verified: true`, unverified `email` (`false`), missing claim on `google`, contradictory (`false` vs `true`), verified/unverified/missing phone claims | Verified pass; unverified/missing/contradictory return `false` | **PASS** |
| Attack test: new user calls `syncSupabaseUserToNeon` with `req.body.phone` matching `user-nimali` (`"77 123 4567"`, `"0771234567"`, `"+94 77 123 4567"`) | Rejected with `409 PHONE_LINK_CONFLICT`; `user-nimali.supabaseId` stays `null` | **PASS** |
| Unverified JWT email vs verified Google JWT email linking against unlinked Neon user | Unverified rejected (`403 EMAIL_VERIFICATION_REQUIRED`); verified Google links cleanly | **PASS** |
| Unverified JWT `phone_verified: false` vs verified JWT `phone_verified: true` linking against spaced `"71 888 7777"` Neon user | Unverified rejected (`403 PHONE_VERIFICATION_REQUIRED`); verified links cleanly | **PASS** |
| Admin approves application linked to `ADMIN` user via `adminRouter` | Blocked with `409 ADMIN_ROLE_PROTECTED`; `role` remains `ADMIN` | **PASS** |
| Admin approves application linked to `SUSPENDED` user via `adminRouter` | Blocked with `409 APPLICANT_SUSPENDED`; `status` remains `SUSPENDED` | **PASS** |
| Admin sends arbitrary `status: "PENDING"` to `PATCH /api/admin/applications/:id` | Rejected with `400 VALIDATION_ERROR` | **PASS** |
| Admin approves valid `PENDING` customer application | `200`, `SellerApplication.status = APPROVED`, `Shop` created (`ownerId` linked), `User.role = SELLER` | **PASS** |
| Admin rejects an already-`APPROVED` application | Blocked with `409 CANNOT_REJECT_APPROVED_APPLICATION`; app stays `APPROVED` | **PASS** |
| Idempotent repeat approval on `APPROVED` application after seller is `SUSPENDED` | Returns `200` idempotently; seller remains `SUSPENDED` | **PASS** |
| Real PostgreSQL `P2002` error on duplicate `User.email` routed through `errorHandler` | Returns `409 EMAIL_CONFLICT` with sanitized error string (no Prisma details leaked) | **PASS** |
| Post-cleanup DB verification | Original rows untouched (`4` users, `11` shops, `4` apps, `10` auditLogs) | **PASS** |
| `npm --prefix backend run typecheck && npm --prefix backend run build` | Exit `0` | **PASS** |
| `npm run typecheck && npm run lint && npm run build` | Exit `0` (`15/15` Next.js routes compiled cleanly) | **PASS** |
| Live API check (`http://localhost:4000/api/health` & `/api/admin/overview` unauth) | `{"ok":true,"db":"connected"}` & `HTTP 401` | **PASS** |

---

## 5. Any Remaining Issues (Out of Step 1 Scope — Deferred to Later Steps)

1. **GoTrue `user_metadata` Protection Note:** In Supabase Auth (without a Custom Access Token Hook), `email_verified` and `phone_verified` are delivered under `user_metadata`. While modern Supabase GoTrue manages these flags server-side, adding a Supabase Custom Access Token Hook that emits top-level verified timestamps from `auth.users.email_confirmed_at` / `phone_confirmed_at` (or checking `SUPABASE_SECRET_KEY` Admin API on first-time account linking) would remove reliance on `user_metadata` entirely if desired later.
2. **Deferred P1–P3 Items from `PHASE_1_AUTH_SELLER_AUDIT.md` (Step 2+):**
   - `submitPendingSellerDraftIfNeeded` error surfacing in `GiftStoreContext.tsx` (`P1-1`).
   - Client-side concurrent sync deduplication & `authEpochRef` logout race fix (`P1-2`, `P2-1`).
   - PKCE `getSession()`-first ordering on `/auth/callback` and `/auth/reset-password` (`P1-3`).
   - Duplicate email signup detection via `user.identities.length === 0` (`P1-4`).
   - Google OAuth `?redirect=` preservation (`P1-5`).
   - Database partial unique index for one `PENDING` `SellerApplication` per user (`P1-6`) and Prisma schema indexes (`P3-4`).
   - Enforcing `shop.status === "ACTIVE"` across remaining `seller.ts` and `catalog.ts` write routes (`P1-7`).
   - Disabling Reject button on `APPROVED` applications in Admin Console UI (`src/app/admin/page.tsx`) and remaining P2/P3 UX fixes.

---

**Step 1 complete. Waiting for your review and approval before starting Step 2.**
