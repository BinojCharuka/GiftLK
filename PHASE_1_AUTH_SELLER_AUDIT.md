# GiftLK – Phase 1: Authentication & Seller Verification Audit

**Audit Date:** November 28, 2026  
**Scope:** Phase 1 ONLY — Authentication, Role-Based Access Control (RBAC), Seller Application & Verification Workflow, and Admin Security  
**Mode:** Audit-only (zero source code, schema, environment, or database modifications performed)

---

## 1. Executive Summary

GiftLK already implements a **genuine, server-authoritative RBAC and identity architecture** combining Supabase Auth (ES256/RS256 JWKS JWT verification via `jose`), Neon PostgreSQL + Prisma (`UserRole`, `AccountStatus`, `SellerApplicationStatus` enums), an Express API server, and a Next.js App Router frontend backed by `GiftStoreContext`.

Live read-only verification confirms:
- Backend health checks (`/api/health` -> `{"ok":true,"db":"connected"}`, `/api/auth/health` -> `{"ok":true,"jwksKeys":1}`) are operational.
- Unauthenticated calls to `/api/admin/overview`, `/api/seller/overview`, and `/api/auth/me` strictly return `HTTP 401`.
- Neon currently contains 4 users (`1 ADMIN`, `1 SELLER`, `2 CUSTOMER`, all `ACTIVE`), `11` shops, `4` seller applications (all currently `APPROVED`, including 1 user-linked application `charulk` for the active `SELLER` account and 3 seeded unlinked applications), and `10` admin audit log records.
- Baseline typechecks (`tsc --noEmit` on root and `backend`) and ESLint (`npm run lint`) pass cleanly.

Despite the solid foundation, **deep code inspection revealed several P0–P3 security, concurrency, error-hiding, and workflow bugs** across authentication, seller onboarding, and admin state transitions:

| Priority | Count | Key Issues |
|---|---|---|
| **P0 (Critical Security / Integrity)** | 3 | (1) Unverified phone-based account linking/hijacking in `syncSupabaseUserToNeon`; (2) `isEmailVerifiedInClaims` returns `true` for unverified email accounts; (3) Admin rejecting an `APPROVED` application marks it `REJECTED` without revoking `User.role = SELLER` or suspending the `Shop`, and approving an old application can reactivate a `SUSPENDED` user or demote an `ADMIN`. |
| **P1 (Core Auth / Seller Workflow Failure)** | 7 | (1) `submitPendingSellerDraftIfNeeded` silently swallows non-409 submission errors (hiding seller application failures after Google/email signup); (2) Concurrent `/sync-supabase` + `/bootstrap` + `SIGNED_IN` race can throw unhandled Prisma `P2002` (HTTP 500) or create duplicate seller applications/addresses; (3) PKCE `exchangeCodeForSession` conflict with `detectSessionInUrl: true` on `/auth/callback` and `/auth/reset-password`; (4) Duplicate email signup returns success ("Confirmation email sent...") instead of detecting `identities.length === 0`; (5) Google OAuth drops `?redirect=` URL query param on direct `/auth/login?redirect=...` flows; (6) Non-atomic pending seller application check + missing partial unique DB constraint; (7) Suspended shop (`Shop.status = SUSPENDED`) not enforced across seller edit/delete/order/story endpoints or `catalog.ts`. |
| **P2 (Functional / UX Issue)** | 8 | (1) Auth/bootstrap stale-response resurrection race on `logout()`; (2) `SellerDashboardPage` hangs on infinite `"Loading your Seller Studio..."` when `/seller/overview` fails; (3) Logged-in `CUSTOMER` clicking `"Open your shop"` / `"Become a seller"` lands on `/auth/signup?role=seller` which still shows full account-creation inputs; (4) `ProfileClient` Orders tab still renders `BecomeSellerStrip` even when `PENDING` seller application exists; (5) Phone formatting mismatch (`+94 `, leading `0`, spaces) across `User.phone`, `SellerApplication.phone`, and `SavedAddress.phone`; (6) `handleManualRefresh` in Admin Console toasts `"Admin data refreshed"` even when API errors occur; (7) `/seller` and `/cart` login links drop `?redirect=`; (8) Suspended users visiting `/chat` see interactive composer and optimistic messages silently fail. |
| **P3 (Minor Improvement / Hygiene)** | 6 | `api.ts` cached token staleness after long tab idle; `PATCH /api/admin/applications/:id` allows setting `PENDING` without audit log; `sanitizeReturnPath` backslash hardening; missing Prisma `@@index` on RBAC/application/audit columns; duplicate startup auth+bootstrap roundtrips; stale `backend/dist/src/routes/sellerAdmin.js` leftover build file. |

---

## 2. Current Architecture

### Tech Stack & Auth Boundaries
- **Identity Provider:** Supabase Auth (`@supabase/supabase-js` v2.119.2 on frontend with `persistSession: true`, `autoRefreshToken: true`, `detectSessionInUrl: true` in [`src/lib/supabase.ts`](file:///Users/charu/Documents/My%20Designs/E%20commerce%20site%20/src/lib/supabase.ts#L16-L22)). Both `.env.local` and `backend/.env` point to the same Supabase project host (`https://ifbacaaqosoymczsedhf.supabase.co`).
- **Database & ORM:** Neon PostgreSQL via Prisma (`backend/prisma/schema.prisma`), defining enums `UserRole` (`CUSTOMER`, `SELLER`, `ADMIN`), `AccountStatus` (`ACTIVE`, `PENDING`, `SUSPENDED`), and `SellerApplicationStatus` (`PENDING`, `APPROVED`, `REJECTED`).
- **API Authorization:** Express backend (`backend/src/index.ts`) verifies Bearer JWTs via Supabase JWKS (`jose.createRemoteJWKSet` + `jwtVerify` checking `issuer` and `audience: "authenticated"` in [`backend/src/middleware/auth.ts`](file:///Users/charu/Documents/My%20Designs/E%20commerce%20site%20/backend/src/middleware/auth.ts#L51-L62)), then resolves `req.dbUser` from Neon PostgreSQL (`prisma.user`). Client-supplied roles or Supabase metadata roles are never used for RBAC checks.
- **Frontend State & Routing:** Next.js 16 App Router (`src/app/**`). There is **no Next.js server middleware (`src/middleware.ts`)**; frontend route protection for `/seller`, `/admin`, `/chat`, `/profile`, and `/cart` is handled client-side via `GiftStoreContext` (`isAuthenticated`, `user`, `permissions`, `authLoading`), while **all security enforcement lives on the Express API**.
- **Admin Provisioning:** Strictly via CLI script [`backend/prisma/bootstrap-admin.ts`](file:///Users/charu/Documents/My%20Designs/E%20commerce%20site%20/backend/prisma/bootstrap-admin.ts) requiring Supabase Admin `SUPABASE_SECRET_KEY` and direct DB access.

### Confirmed Working Components
- **JWT Signature & Claims Verification:** `verifySupabaseJwt` enforces cryptographic JWKS verification, issuer, audience, and non-empty `sub`. JWKS keys are prewarmed at server boot (`backend/src/index.ts:76`).
- **Authoritative DB Role/Status Lookup:** `requireRole("ADMIN")`, `requireRole("SELLER")`, `requireRole("CUSTOMER", "SELLER", "ADMIN")`, and `requireActiveAccount` derive access strictly from Neon `User.role` and `User.status`.
- **No Client-Controlled Role Escalation:** `POST /api/auth/sync-supabase` validates input with Zod (`name`, `username`, `phone`, `initialAddress`) and hardcodes `role: "CUSTOMER", status: "ACTIVE"` on new user creation (`backend/src/middleware/auth.ts:269-270`). No self-service endpoint updates `User.role` or `User.status`.
- **Single-Admin Seller Approval Transaction & Audit Trail:** `PATCH /api/admin/applications/:id` executes inside `prisma.$transaction`, uses row-level conditional update (`updateMany` where `status: { not: "APPROVED" }`) to prevent duplicate shop creation under double-clicks, promotes user to `SELLER`, creates `Shop` + `ShopStory`, creates `AdminAuditLog`, and invalidates user auth/bootstrap/catalog caches (`backend/src/routes/admin.ts:334-540`).
- **Cross-Tenant Ownership Checks in Seller Studio & Orders:** `seller.ts` resolves `shop` by `ownerId: req.dbUser!.id` and verifies `product.shopId === shop.id` and `order.shopId === shop.id`; `orders.ts` checks `isBuyer || isSellerOwner || ADMIN` on `GET /api/orders/:id` and `PATCH /api/orders/:id/status`.
- **Upload Folder Guard:** `POST /api/upload/image` allows `giftlk/products` and `giftlk/stories` only for `SELLER` or `ADMIN` (`backend/src/routes/upload.ts:63-73`).

---

## 3. Authentication Workflow Findings (Part 1)

| # | Workflow | Current Implementation | Status | Issues / Notes |
|---|---|---|---|---|
| 1 | **Customer registration** | `AuthSplitView` -> `signupAccount` (`supabase.auth.signUp`) -> `syncWithBackendUser(profileDraft)` -> `POST /api/auth/sync-supabase` -> `SavedAddress` created if provided. | **PARTIAL / BUGGY** | (a) Duplicate email signup with confirm-email ON yields `error: null, session: null, user.identities: []`, falsely showing `"Confirmation email sent..."` (`GiftStoreContext.tsx:1179-1192`); (b) Neon `username` (409) / `phone` (`P2002` -> 500) collision happens *after* Supabase account creation, stranding user in half-registered state; (c) Race between `onAuthStateChange("SIGNED_IN")` and `syncWithBackendUser(profileDraft)`. |
| 2 | **Email & password login (+ Email/Phone OTP)** | `AuthSplitView` -> `loginWithEmailPassword` / `verifyEmailOtp` / `verifyPhoneOtp` -> `syncWithBackendUser` -> `finalizeWithOutcome`. | **WORKING** (with edge cases) | `loginWithEmailPassword` deduplicates with `onAuthStateChange("SIGNED_IN")` via `syncInFlightRef`. Phone OTP `verifyOtp` passes unnormalized `phone` (`profileUpdates.phone`). Email OTP uses `shouldCreateUser: true` (`GiftStoreContext.tsx:973`), silently creating new `CUSTOMER` accounts on unknown emails. |
| 3 | **Google OAuth login & callback** | `loginWithGoogle` -> Supabase Google OAuth -> `/auth/callback` (`exchangeCodeForSession`) -> `finalizeAuthenticatedRedirect`. | **BROKEN (edge cases)** | (a) Drops `?redirect=` query param when user navigates to `/auth/login?redirect=...` without `pendingAuthIntent` (`AuthSplitView.tsx:338`); (b) PKCE race with `detectSessionInUrl: true`: `/auth/callback` calls `exchangeCodeForSession(code)` even when `GiftStoreProvider`'s `getSession()` already consumed the verifier, and only ignores errors containing `"already"` (`callback/page.tsx:64`); (c) Google seller signup hides submission failures (see Part 3). |
| 4 | **Password reset** | `"Forgot password?"` -> `resetPasswordForEmail` (`redirectTo: /auth/reset-password`) -> `ResetPasswordPage` -> `updatePassword`. | **BROKEN (PKCE race)** | `src/app/auth/reset-password/page.tsx:34-39` calls `exchangeCodeForSession(code)` **without** checking `getSession()` first and **without** tolerating `"already"` errors when `detectSessionInUrl: true` (`src/lib/supabase.ts:20`) exchanges the `?code=` first. Also stale localStorage drafts can trigger during `syncWithBackendUser()` at line 1051. |
| 5 | **Logout** | `logout()` clears `api.ts` cached token, `localStorage` drafts, `pendingAuthIntent`, React state, and calls `supabase.auth.signOut({ scope: "local" })`. | **PARTIAL** | Works cleanly in steady state, but lacks an auth epoch guard: an in-flight `loadBootstrap()` or `syncWithBackendUser()` that finishes *after* `logout()` will call `setIsAuthenticated(true)` again (`GiftStoreContext.tsx:436-450`). Multi-tab logout works via `onAuthStateChange("SIGNED_OUT")`. |
| 6 | **Session persistence & restoration** | `GiftStoreProvider` `useEffect` loads `bootstrap` + `supabase.auth.getSession()` + `syncWithBackendUser()` on mount; subscribes to `onAuthStateChange`. | **PARTIAL** | (a) Fires duplicate `/bootstrap` -> `/sync-supabase` -> `/bootstrap` calls on every authenticated page load; (b) `src/lib/api.ts:41-45` caches `cachedAccessToken` indefinitely in memory without expiry check or 401 refresh-retry, risking transient 401s after long backgrounded tabs. |
| 7 | **Supabase -> Neon user sync** | `syncSupabaseUserToNeon` (`backend/src/middleware/auth.ts:96-275`) looks up by `supabaseId`, then verified `email` (when `supabaseId: null`), then `phone` (when `supabaseId: null`), else inserts `CUSTOMER + ACTIVE`. | **CRITICAL BUG** | (a) **P0 Account Hijacking:** Phone lookup (lines 222-243) links unattached Neon rows (`supabaseId: null`, e.g., seeded `user-nimali`) using unverified `req.body.phone` without checking `claims.phone_verified === true`; (b) **P0 Email Claim Guard Bypass:** `isEmailVerifiedInClaims` (line 78) returns `true` for any `provider === "email"`, bypassing `EMAIL_VERIFICATION_REQUIRED`; (c) Concurrent calls race on `prisma.user.create` throwing unhandled `P2002` (500). |
| 8 | **Login redirect & return URL handling** | `sanitizeReturnPath` blocks external/`//`/`/auth/*`; `resolvePostAuthRedirect` enforces `ADMIN -> /admin`, `SELLER -> /seller`, `PENDING -> /seller`, else sanitized return URL. | **PARTIAL** | Working for Email & OTP logins; broken for Google OAuth on direct `?redirect=` links; missing `?redirect=` on `/cart` (`cart/page.tsx:565`) and `/seller` (`seller/page.tsx:170`) login links. `sanitizeReturnPath` does not explicitly reject backslashes (`/\evil.com`). |
| 9 | **Pending actions after login** | `savePendingAuthIntent` stores `returnTo` and `action` (`addToCart`, `wishlist`, `follow`, `chat`) in `sessionStorage` (`30m` TTL). `GiftAIPromptSection` stores `giftlk_ai_prompt_draft_v1` in `sessionStorage`. | **WORKING** (mostly) | Resumes cleanly on email/OTP login and same-tab Google OAuth (`GiftStoreContext.tsx:825-865`), skipped if role is `SELLER`/`ADMIN` or `PENDING` seller app exists. Note: email confirmation opened in a *new browser tab* loses tab-scoped `sessionStorage` pending actions. |
| 10 | **Duplicate account & email handling** | Neon enforces `@unique` on `supabaseId`, `email`, `phone`, `username`. `syncSupabaseUserToNeon` throws `409 ACCOUNT_LINK_CONFLICT` if email belongs to a different `supabaseId`. | **PARTIAL** | Works when same Supabase UUID links identities or different UUID collides on exact email; fails cleanly with 409 on `username` collision (though after Supabase user exists). However, unnormalized phone spacing/leading-zero differences bypass `@unique` deduplication, and `P2002` from concurrent/duplicate `phone` inserts returns HTTP 500 instead of 409. |

---

## 4. Role-Based Access Control (RBAC) Findings (Part 2)

### Role & Status Enforcement Matrix

- **Roles (`UserRole`):** `CUSTOMER`, `SELLER`, `ADMIN` (plus frontend-only `GUEST` before auth).
- **Statuses (`AccountStatus`):** `ACTIVE`, `PENDING`, `SUSPENDED`.

| Surface / Endpoint | Auth Required | Status Check | Role Check | Trust Source | Finding |
|---|---|---|---|---|---|
| `POST /api/auth/sync-supabase` | `requireAuth` | Sync allowed (must be `ACTIVE` for initialAddress / metadata seller draft) | Any authenticated | Neon `User` | **Minor gap:** Still allows updating `name`/`username`/`phone` on `SUSPENDED` account (`middleware/auth.ts:123-179`). |
| `GET /api/auth/me` | `requireAuth` | None (intentionally returns `SUSPENDED` status to UI) | Any authenticated | Live Neon `User` (cache invalidated first) | **WORKING.** |
| `POST /api/auth/seller-application` | `requireAuth` | `requireActiveAccount` (`status === "ACTIVE"`) | Rejects `SELLER` (409) & `ADMIN` (400) | Neon `User` | **WORKING.** |
| `/api/admin/*` (all 10 endpoints) | `requireAuth` | `requireActiveAccount` | `requireAdmin` (`ADMIN` only) | Neon `User` | **WORKING** (see Part 4 & bug list for shop/application state edge cases). |
| `/api/seller/*` (all 7 endpoints) | `requireAuth` | `requireActiveAccount` | `requireSeller` (`SELLER` only) + `shop.ownerId === dbUser.id` | Neon `User` + `Shop` | **P1 Bug:** Only `POST /seller/products` checks `shop.status !== "ACTIVE"`. Suspended shops can still edit shop settings, edit/delete products, update orders, and post stories. |
| `/api/catalog` (`PATCH/DELETE /products/:id`) | `requireAuth` | `requireActiveAccount` | Owning `SELLER` or `ADMIN` | Neon `User` + `Product.shop` | **P1 Bug:** Suspended shop check missing; `DELETE /products/:id` also omits `Shop.itemCount` decrement. |
| `/api/upload/image` | `requireAuth` | `requireActiveAccount` | `products`/`stories` folders restricted to `SELLER`/`ADMIN` | Neon `User` | **WORKING.** (`giftlk/avatars` allowed for active customers). |
| `/api/cart/*`, `/api/orders`, `/api/chat/*`, `/api/wishlist/toggle`, `/api/shops/follow-toggle`, `/api/custom-boxes`, `/api/addresses` | `requireAuth` | `requireActiveAccount` (`403 ACCOUNT_SUSPENDED` / `ACCOUNT_PENDING`) | `requireCustomer` (`CUSTOMER`, `SELLER`, `ADMIN`) or participant ownership | Neon `User` | **WORKING** on backend. On frontend `/chat`, suspended users are not blocked UI-side (`ChatClient.tsx:79`). |
| `POST /api/stories/:storyId/viewed` | **NONE** | **NONE** | Public | N/A | Mutates global `ShopStory.viewed` unauthenticated (`catalog.ts:144`). (Out of Phase 1 auth core, tracked in general audit). |
| Frontend `/admin` (`src/app/admin/page.tsx`) | Client gate (`isAuthenticated`) | `permissions.canAccessAdmin` (`status === "ACTIVE"`) | `user.role === "ADMIN"` | `/auth/sync-supabase` & `/auth/me` | **WORKING.** Non-admins see `"Admin access denied"`. |
| Frontend `/seller` (`src/app/seller/page.tsx`) | Client gate (`isAuthenticated`) | Checks `permissions.isSuspended` (note: misses `PENDING` `AccountStatus` check!) | Checks `user.role === "SELLER"` & `user.role === "ADMIN"` | `/auth/sync-supabase` & `/auth/me` | **WORKING** for `CUSTOMER` -> shows pending/apply form; `SELLER` -> Seller Studio (missing error fallback if `/seller/overview` fails). |

### Self-Modification & Privilege Escalation Verification
- Users **cannot** change their own `User.role` or `User.status` via any API route (`sync-supabase` Zod schema excludes them; `PATCH /api/auth/language` updates only `language`; `requireAdmin` gates `/admin/users/:id/status` and `/admin/applications/:id`).
- Verified bug exception: **P0 `syncSupabaseUserToNeon` phone/email linking** lets an attacker claim an existing unlinked (`supabaseId: null`) Neon record, inheriting whatever role/data that unlinked row holds.

---

## 5. Seller Application Workflow Findings (Part 3)

### End-to-End Flow Trace

There are **4 submission paths** into Neon `SellerApplication` and 1 Admin review path:

1. **Logged-in Customer Inline Form (`/seller` -> `POST /api/auth/seller-application`):**
   - `SellerDashboardPage` (`src/app/seller/page.tsx:241-270`) collects shop fields and calls `submitSellerApplication` (`GiftStoreContext.tsx:1064-1097`).
   - Backend (`backend/src/routes/auth.ts:245-294`) verifies JWT + `ACTIVE` status, rejects `SELLER`/`ADMIN`, checks `findFirst({ where: { userId, status: "PENDING" } })`, inserts `SellerApplication` (`status: "PENDING"`, `userId: user.id`), invalidates user auth + bootstrap cache, and returns `201`.
   - **Verified working in Neon:** Live DB shows user `cmwz3zc8e000orgz3wwl5ekhs` submitted `charulk`, later approved and converted to `SELLER` + `Shop`.
   - **Gaps found:** (a) Non-atomic duplicate check (`findFirst` then `create` without lock/partial unique index) allows race duplicates; (b) `appPhone || user.phone` falls back silently to `"77 000 0000"`; (c) `appPhone || user.phone` value binding prevents clearing a pre-filled phone (`src/app/seller/page.tsx:492`).

2. **New Seller Signup via Email/Password (Immediate Session / Email Confirm OFF):**
   - `signupAccount` (`GiftStoreContext.tsx:1099-1201`) writes `PENDING_CUSTOMER_PROFILE_KEY` and `PENDING_SELLER_APP_STORAGE_KEY` to `localStorage`, AND embeds `pendingSellerApplication` inside Supabase `user_metadata` (`signUp` line 1173).
   - If Supabase returns `data.session` immediately, `onAuthStateChange("SIGNED_IN")` calls `syncWithBackendUser()` **concurrently** with `signupAccount` calling `syncWithBackendUser(profileDraft)`.
   - **Root cause of failures / missing apps under race:**
     - Both calls hit `POST /api/auth/sync-supabase` at once for a brand-new `supabaseId`. One succeeds, the second can hit Prisma `P2002` (500). If `signupAccount`'s call fails with 500, frontend sets `authError` and `res.ok = false` even though Supabase & one Neon write occurred; or both calls pass `existingCount === 0` (`auth.ts:193-196`) before commit and insert duplicate `SellerApplication` rows.

3. **New Seller Signup via Email/Password (Email Confirm ON -> `/auth/callback`):**
   - User verifies email -> `/auth/callback` runs `syncWithBackendUser()` -> `POST /api/auth/sync-supabase` reads `claims.user_metadata.pendingSellerApplication` (`auth.ts:184-201`).
   - **Root cause where application silently fails to appear in Admin Console:**
     - `backend/src/routes/auth.ts:191`: Uses `sellerApplicationBodySchema.safeParse(metadataDraft)`. If validation fails for any field (e.g., invalid/short phone or boundary mismatch), backend **silently skips creating the application** without warning!
     - `backend/src/routes/auth.ts:193-196`: Checks `existingCount === 0` across **all statuses**, so if a previously **REJECTED** user somehow retains old `pendingSellerApplication` in Supabase `user_metadata`, it is skipped properly; however, when signup happened on an *already registered* email (`identities: []`), confirmation mail isn't sent cleanly and drafts remain stuck in `localStorage`.

4. **New Seller Signup via Google OAuth (`/auth/signup?role=seller` -> `Continue with Google` -> `/auth/callback`):**
   - `AuthSplitView.tsx:317-355` validates 4 shop fields (does **NOT** validate `signupName` or `signupPhone`, silently substituting `"77 000 0000"` on line 313!) and stores `PENDING_SELLER_APP_STORAGE_KEY` in `localStorage` (NOT in Supabase `user_metadata`, because OAuth doesn't accept custom `signUp` metadata on client).
   - After Google returns to `/auth/callback`, `syncWithBackendUser()` calls `submitPendingSellerDraftIfNeeded(res)` (`GiftStoreContext.tsx:539-584`).
   - **CRITICAL ROOT CAUSE — Silent Failure / Missing Application in Admin Console:**
     - Look at [`GiftStoreContext.tsx:569-580`](file:///Users/charu/Documents/My%20Designs/E%20commerce%20site%20/src/context/GiftStoreContext.tsx#L569-L580): if `POST /auth/seller-application` fails with ANY error other than `409` (e.g., `400 VALIDATION_ERROR` if `phone` was `< 7` chars, `429 RATE_LIMITED`, `500`/`503`, `403`, or network timeout), the `catch` block **swallows the error completely** and returns `authMe` with `latestSellerApplication: null`!
     - `AuthCallbackPage` then toasts `"Signed in with Google!"` and redirects the seller applicant to `/` — **no application was created in Neon, nothing appears in Admin Console, and the user received no error message!**
     - Additionally, `localStorage` is origin/browser-bound; if user completes OAuth in a different browser context, `localStorage` draft is lost.

5. **Admin Retrieval, Display & Approval/Rejection (`admin.ts` & `src/app/admin/page.tsx`):**
   - `GET /api/admin/overview` (`admin.ts:51-81`) and `GET /api/admin/applications` (`admin.ts:162-237`) query all `SellerApplication` rows ordered by `createdAt: "desc"` including `user`, `shop`, and `reviewedBy` without filtering out `PENDING`.
   - `src/app/admin/page.tsx` renders badge counts, `ALL`/`PENDING`/`APPROVED`/`REJECTED` filter chips, `"Refresh applications"` button, full `"Review"` inspection modal (`shopAddress`, `businessContact`, `businessRegNo`, `shopDescription`, `shopLogo`, `additionalInfo`, email, submitted timestamp), Approve button, and Reject + reason input.
   - **Bugs in Admin Review & State Sync:**
     - **P0 State Corruption on Rejecting an Approved Application:** In `src/app/admin/page.tsx:843`, the **Reject** button is active even when `app.status === "APPROVED"`. On the backend (`admin.ts:480-514`), rejecting an already-`APPROVED` application sets `SellerApplication.status = "REJECTED"` **without demoting `User.role` back to `CUSTOMER` or suspending `Shop.status`**!
     - **P0 Unsafe Role/Status Overwrite on Approval:** `admin.ts:440-448` unconditionally sets `User.role = "SELLER", User.status = "ACTIVE"` on approval — if the applicant is `SUSPENDED` or `ADMIN`, approving an application bypasses suspension or demotes an `ADMIN`!
     - **P2 Misleading Toast on Refresh Error:** `handleManualRefresh` (`src/app/admin/page.tsx:167-172`) always calls `toast.success("Admin data refreshed")` even when `refreshAdminOverview` / `refreshAdminApplications` fail and set `adminError`.

---

## 6. Admin Security Findings (Part 4)

| Security Requirement | Verification Result | Evidence / Gap |
|---|---|---|
| Only `ADMIN` can access Admin Console UI | **PASS** | `src/app/admin/page.tsx:184-238` blocks guests (prompts sign-in) and non-admins (`!permissions.canAccessAdmin \|\| user.role !== "ADMIN"`). |
| Backend admin endpoints reject non-admin users | **PASS** | `backend/src/routes/admin.ts:18` applies `adminRouter.use(requireAuth, requireActiveAccount, requireAdmin)` globally across all routes in `adminRouter`. Confirmed `401` unauthenticated. |
| Admin role obtained from trusted DB records | **PASS** | `requireAuth` resolves `dbUser` from Neon `prisma.user` via verified Supabase `sub`; JWT `user_metadata` is ignored for roles. Admin accounts can only be promoted via CLI `bootstrap-admin.ts` or direct DB access. |
| Self-suspension prevented | **PASS** | `admin.ts:261-266` rejects admin suspending their own `id` with `HTTP 400`. |
| Important admin actions recorded in `AdminAuditLog` | **MOSTLY PASS (1 Gap)** | `APPROVE_SELLER_APPLICATION`, `REJECT_SELLER_APPLICATION`, `SUSPEND_USER`, `REACTIVATE_USER`, `VERIFY_SHOP`, `UNVERIFY_SHOP`, `SUSPEND_SHOP`, `REACTIVATE_SHOP`, `DELETE_PRODUCT`, `DELETE_REVIEW` all record `actorId`, `targetType`, `targetId`, `detailsJson`, `ipAddress` inside `$transaction`. **Gap:** `PATCH /api/admin/applications/:id` with `status: "PENDING"` (`admin.ts:516-519`) mutates DB status without an `AdminAuditLog` record. |
| Shop suspension propagates to seller capabilities | **FAIL (P1)** | `PATCH /api/admin/shops/:id/status` suspends `Shop.status = "SUSPENDED"`, but `seller.ts` only checks `shop.status !== "ACTIVE"` on `POST /products` (omitted on `PATCH /shop`, `PATCH/DELETE /products/:id`, `PATCH /orders/:id/status`, `POST /stories/slides`, and `catalog.ts` `PATCH/DELETE /products/:id`). |
| Rejection of non-pending application / Admin safety | **FAIL (P0)** | `PATCH /api/admin/applications/:id` allows rejecting `APPROVED` applications (desyncing `User.role`/`Shop.status`) and blindly overwrites `ADMIN`/`SUSPENDED` user role/status on `APPROVE`. |
| Unmounted legacy build artifact | **HYGIENE (P3)** | `backend/dist/src/routes/sellerAdmin.js` (unprotected legacy compiled artifact) remains in `backend/dist/` although absent from `src/` and unmounted in `index.ts`. |

---

## 7. Confirmed Bugs and Root Causes

All items below are **VERIFIED** directly in source code unless explicitly marked otherwise.

### P0 — Critical Security or Data Integrity Issues

1. **P0-1: Account Takeover / Unverified Linking via `req.body.phone` in `syncSupabaseUserToNeon`**
   - **Location:** [`backend/src/middleware/auth.ts:102-107`](file:///Users/charu/Documents/My%20Designs/E%20commerce%20site%20/backend/src/middleware/auth.ts#L102-L107), [`backend/src/middleware/auth.ts:221-243`](file:///Users/charu/Documents/My%20Designs/E%20commerce%20site%20/backend/src/middleware/auth.ts#L221-L243)
   - **Root Cause:** `syncSupabaseUserToNeon` accepts client-supplied `profileUpdates.phone` (unverified body input on `POST /api/auth/sync-supabase`) and looks up any Neon `User` matching `cleanPhone` where `supabaseId: null` (lines 223-242) **without checking `claims.phone_verified === true`**. Any authenticated user can register a new email account with an unlinked user's phone number (such as seeded `user-nimali` `"77 123 4567"`) and claim that existing Neon account and its orders/addresses/profile.
   - **Recommended Fix:** Never link an existing `User` row using `profileUpdates.phone`. Only perform phone-based `supabaseId` linking when `claims.phone` is present AND `claims.phone_verified === true` (real Supabase SMS OTP verification), using normalized phone comparison.

2. **P0-2: `isEmailVerifiedInClaims` Bypasses Email Verification Gate**
   - **Location:** [`backend/src/middleware/auth.ts:74-80`](file:///Users/charu/Documents/My%20Designs/E%20commerce%20site%20/backend/src/middleware/auth.ts#L74-L80), [`backend/src/middleware/auth.ts:198-204`](file:///Users/charu/Documents/My%20Designs/E%20commerce%20site%20/backend/src/middleware/auth.ts#L198-L204)
   - **Root Cause:** Line 78 returns `true` unconditionally whenever `provider === "email"` or `"google"`, and line 79 returns `claims.email_verified !== false` (treating `undefined` as verified). If email verification is optional/pending on a token, an unverified email claim passes `isEmailVerifiedInClaims` and links an unattached Neon row (`supabaseId: null`).
   - **Recommended Fix:** Require explicit verification (`claims.email_verified === true || claims.user_metadata?.email_verified === true`), never trusting `provider === "email"` or `undefined`.

3. **P0-3: Admin Application State Desync (`REJECTED` after `APPROVED` leaves `SELLER`/`Shop` active; `APPROVED` overwrites `ADMIN`/`SUSPENDED`)**
   - **Location:** [`backend/src/routes/admin.ts:440-448`](file:///Users/charu/Documents/My%20Designs/E%20commerce%20site%20/backend/src/routes/admin.ts#L440-L448), [`backend/src/routes/admin.ts:480-524`](file:///Users/charu/Documents/My%20Designs/E%20commerce%20site%20/backend/src/routes/admin.ts#L480-L524), [`src/app/admin/page.tsx:841-857`](file:///Users/charu/Documents/My%20Designs/E%20commerce%20site%20/src/app/admin/page.tsx#L841-L857)
   - **Root Cause:**
     - Approving (`status === "APPROVED"`) unconditionally updates `User` to `{ role: "SELLER", status: "ACTIVE" }`, which can silently reactivate a `SUSPENDED` account or demote an `ADMIN`.
     - Rejecting (`status === "REJECTED"`) an already-`APPROVED` application is permitted by both UI and API, changing `SellerApplication.status` to `"REJECTED"` while leaving `User.role = "SELLER"` and `Shop.status = "ACTIVE"`.
   - **Recommended Fix:** Inside the transaction: guard against overwriting `ADMIN` or un-suspending `SUSPENDED` accounts (require reactivating user first or preserve status / reject approval with `409`); reject attempts to transition `APPROVED -> REJECTED` (or require using user/shop suspension controls, and disable Reject on `APPROVED` apps in Admin UI); reject arbitrary resets to `PENDING` (or require explicit audit logging).

---

### P1 — Core Authentication or Seller Workflow Failures

4. **P1-1: Silent Error Swallowing in `submitPendingSellerDraftIfNeeded` (Lost Seller Applications)**
   - **Location:** [`src/context/GiftStoreContext.tsx:539-584`](file:///Users/charu/Documents/My%20Designs/E%20commerce%20site%20/src/context/GiftStoreContext.tsx#L539-L584), [`backend/src/routes/auth.ts:191-200`](file:///Users/charu/Documents/My%20Designs/E%20commerce%20site%20/backend/src/routes/auth.ts#L191-L200)
   - **Root Cause:** When submitting the localStorage seller draft after Google OAuth or login, non-409 errors (`400 VALIDATION_ERROR`, `429`, `500`, network errors) are caught silently (`catch` returns `authMe` unchanged), causing the user to be redirected to `/` with a `"Signed in with Google!"` toast even though no `SellerApplication` was saved in Neon. Likewise, `backend/src/routes/auth.ts:191` `safeParse` silently drops malformed `user_metadata.pendingSellerApplication`.
   - **Recommended Fix:** Propagate/surface seller application submission errors clearly via `AuthActionResult` (and redirect to `/seller` with draft preserved + visible error toast/alert so user can retry immediately), validate all Google seller signup fields (including `signupName` if needed and `signupPhone` >= 7 chars without `"77 000 0000"` dummy fallback), and log/surface `metadataDraft` validation failures.

5. **P1-2: Concurrent `/sync-supabase` & `onAuthStateChange("SIGNED_IN")` Race + Unhandled Prisma `P2002` (HTTP 500)**
   - **Location:** [`src/context/GiftStoreContext.tsx:596`](file:///Users/charu/Documents/My%20Designs/E%20commerce%20site%20/src/context/GiftStoreContext.tsx#L596), [`src/context/GiftStoreContext.tsx:695-745`](file:///Users/charu/Documents/My%20Designs/E%20commerce%20site%20/src/context/GiftStoreContext.tsx#L695-L745), [`src/context/GiftStoreContext.tsx:1187-1190`](file:///Users/charu/Documents/My%20Designs/E%20commerce%20site%20/src/context/GiftStoreContext.tsx#L1187-L1190), [`backend/src/middleware/errorHandler.ts:43-58`](file:///Users/charu/Documents/My%20Designs/E%20commerce%20site%20/backend/src/middleware/errorHandler.ts#L43-L58)
   - **Root Cause:** When `signupAccount` returns an immediate session, `onAuthStateChange("SIGNED_IN")` calls `syncWithBackendUser()` while `signupAccount` calls `syncWithBackendUser(profileDraft)`, bypassing `syncInFlightRef` because `profileUpdates` is defined. Similarly on initial mount, `loadBootstrap()` (`optionalAuth`) and `syncWithBackendUser()` hit `syncSupabaseUserToNeon` simultaneously for brand-new users. Concurrent `prisma.user.create` or `SavedAddress` / `SellerApplication` creation triggers `P2002` unique violations (which `errorHandler.ts` maps to HTTP 500!) or duplicate `SellerApplication` rows (`existingCount === 0` race).
   - **Recommended Fix:** (a) Share/serialize per-user sync promises in `GiftStoreContext` even when `profileUpdates` is present (and avoid firing authenticated `/bootstrap` concurrently before `sync-supabase` finishes during signup); (b) Make `syncSupabaseUserToNeon` + `metadataDraft` persistence idempotent inside transactions/upsert-catch for `P2002` on `supabaseId` and return clean `409` messages on `P2002` in `errorHandler.ts`.

6. **P1-3: PKCE `exchangeCodeForSession` Conflict on `/auth/callback` and `/auth/reset-password`**
   - **Location:** [`src/lib/supabase.ts:20`](file:///Users/charu/Documents/My%20Designs/E%20commerce%20site%20/src/lib/supabase.ts#L20), [`src/app/auth/callback/page.tsx:60-68`](file:///Users/charu/Documents/My%20Designs/E%20commerce%20site%20/src/app/auth/callback/page.tsx#L60-L68), [`src/app/auth/reset-password/page.tsx:32-44`](file:///Users/charu/Documents/My%20Designs/E%20commerce%20site%20/src/app/auth/reset-password/page.tsx#L32-L44)
   - **Root Cause:** `supabase.ts` enables `detectSessionInUrl: true`. When `GiftStoreProvider` initializes `getSupabaseClient()` on `/auth/callback?code=...` or `/auth/reset-password?code=...`, Supabase automatically consumes the PKCE code verifier and establishes the session. Calling `exchangeCodeForSession(code)` unconditionally afterward can fail (especially in `/auth/reset-password`, which lacks even an `"already"` guard), falsely displaying a broken link error.
   - **Recommended Fix:** Call `supabase.auth.getSession()` first; only invoke `exchangeCodeForSession(code)` when `!session && code`, and still re-check `getSession()` before surfacing an error.

7. **P1-4: Duplicate Email Signup False Positive (`identities: []`)**
   - **Location:** [`src/context/GiftStoreContext.tsx:1179-1192`](file:///Users/charu/Documents/My%20Designs/E%20commerce%20site%20/src/context/GiftStoreContext.tsx#L1179-L1192), [`src/components/features/auth/AuthSplitView.tsx:420-428`](file:///Users/charu/Documents/My%20Designs/E%20commerce%20site%20/src/components/features/auth/AuthSplitView.tsx#L420-L428)
   - **Root Cause:** When Supabase email confirmation is enabled, `supabase.auth.signUp` on an already-registered email returns `error: null`, `data.session: null`, and `data.user.identities: []` (anti-enumeration behavior). `signupAccount` treats this as `needsVerification: true`, telling the user a confirmation email was sent and leaving `PENDING_*` localStorage drafts behind.
   - **Recommended Fix:** Detect `Array.isArray(data.user?.identities) && data.user.identities.length === 0`, clear `localStorage` drafts, and return `{ ok: false, code: "EMAIL_EXISTS", error: "An account with this email already exists. Please log in instead." }`.

8. **P1-5: Google OAuth Drops Direct `?redirect=` Return Path**
   - **Location:** [`src/context/GiftStoreContext.tsx:1203-1249`](file:///Users/charu/Documents/My%20Designs/E%20commerce%20site%20/src/context/GiftStoreContext.tsx#L1203-L1249), [`src/components/features/auth/AuthSplitView.tsx:317-355`](file:///Users/charu/Documents/My%20Designs/E%20commerce%20site%20/src/components/features/auth/AuthSplitView.tsx#L317-L355)
   - **Root Cause:** `handleGoogleAuth` never forwards `safeReturnTo` to `loginWithGoogle`. When visiting `/auth/login?redirect=/chat` (or `/admin`, `/cart`, `/seller`) directly via `<Link>` without clicking a `savePendingAuthIntent`-backed button, Google OAuth redirects back to `/auth/callback` and lands on `/` instead of `safeReturnTo`.
   - **Recommended Fix:** Pass `safeReturnTo` to `loginWithGoogle`, and persist it via `savePendingAuthIntent({ returnTo: safeReturnTo })` (only overwriting `returnTo` if no active `action` is already stored, or merging cleanly) before redirecting to Google.

9. **P1-6: Non-Atomic Duplicate Pending Seller Application Check + Missing DB Partial Unique Constraint**
   - **Location:** [`backend/src/routes/auth.ts:267-278`](file:///Users/charu/Documents/My%20Designs/E%20commerce%20site%20/backend/src/routes/auth.ts#L267-L278), [`backend/prisma/schema.prisma:244-269`](file:///Users/charu/Documents/My%20Designs/E%20commerce%20site%20/backend/prisma/schema.prisma#L244-L269)
   - **Root Cause:** `POST /api/auth/seller-application` performs a non-transactional `findFirst` then `create`, and `auth.ts:193-197` performs `count` then `create`. No DB constraint prevents >1 `PENDING` row per `userId` under double-submission or `/sync-supabase` races.
   - **Recommended Fix:** Enforce a PostgreSQL partial unique index (`CREATE UNIQUE INDEX "SellerApplication_userId_pending_unique" ON "SellerApplication" ("userId") WHERE status = 'PENDING'`) and handle `P2002` cleanly as `409 Conflict`, plus wrap `metadataDraft` creation cleanly.

10. **P1-7: Shop Suspension (`Shop.status = SUSPENDED`) Not Enforced Across Most Seller & Catalog Mutations**
    - **Location:** [`backend/src/routes/seller.ts:83-397`](file:///Users/charu/Documents/My%20Designs/E%20commerce%20site%20/backend/src/routes/seller.ts#L83-L397), [`backend/src/routes/catalog.ts:55-142`](file:///Users/charu/Documents/My%20Designs/E%20commerce%20site%20/backend/src/routes/catalog.ts#L55-L142), [`backend/src/routes/admin.ts:583-622`](file:///Users/charu/Documents/My%20Designs/E%20commerce%20site%20/backend/src/routes/admin.ts#L583-L622)
    - **Root Cause:** Only `POST /api/seller/products` checks `if (shop.status !== "ACTIVE")`. `PATCH /seller/shop`, `PATCH/DELETE /seller/products/:id`, `PATCH /seller/orders/:id/status`, `POST /seller/stories/slides`, and `PATCH/DELETE /products/:id` in `catalog.ts` omit the `shop.status !== "ACTIVE"` check. Also `GET /seller/overview` and Seller UI show no suspended-shop notice.
    - **Recommended Fix:** Add `requireActiveShop` / `shop.status !== "ACTIVE"` check (`403 SHOP_SUSPENDED`) to all seller write endpoints and non-admin `catalog.ts` product write endpoints, and surface shop suspension state in Seller Studio.

---

### P2 — Functional or UX Issues

11. **P2-1: Auth Epoch Race on Logout (`loadBootstrap()` / `syncWithBackendUser()` Can Re-Authenticate Signed-Out State)**
    - **Location:** [`src/context/GiftStoreContext.tsx:457-464`](file:///Users/charu/Documents/My%20Designs/E%20commerce%20site%20/src/context/GiftStoreContext.tsx#L457-L464), [`src/context/GiftStoreContext.tsx:1255-1270`](file:///Users/charu/Documents/My%20Designs/E%20commerce%20site%20/src/context/GiftStoreContext.tsx#L1255-L1270)
    - **Root Cause:** If `logout()` executes while an authenticated `/bootstrap` or `/auth/sync-supabase` HTTP request is in flight, its late resolution calls `applyBootstrapData` / `setIsAuthenticated(true)` and re-populates user state.
    - **Recommended Fix:** Track an incrementing `authEpochRef` (bumped on `logout()` and `SIGNED_OUT`) and ignore stale responses whose captured epoch differs.

12. **P2-2: `SellerDashboardPage` Infinite Loading State When `/seller/overview` Fails**
    - **Location:** [`src/context/GiftStoreContext.tsx:466-473`](file:///Users/charu/Documents/My%20Designs/E%20commerce%20site%20/src/context/GiftStoreContext.tsx#L466-L473), [`src/app/seller/page.tsx:534-542`](file:///Users/charu/Documents/My%20Designs/E%20commerce%20site%20/src/app/seller/page.tsx#L534-L542)
    - **Root Cause:** `refreshSellerOverview` catches errors and sets `sellerOverview = null` without storing an error message, causing Seller Studio to display `"Loading your Seller Studio..."` indefinitely on `404` (e.g. Seller missing linked Shop) or API errors.
    - **Recommended Fix:** Add `sellerError` + `sellerLoading` state in `GiftStoreContext` and render an error + retry UI in `/seller` mirroring `/admin`.

13. **P2-3: Logged-In Customer on `/auth/signup?role=seller` Still Sees Full New-Account Registration Form**
    - **Location:** [`src/components/features/auth/AuthSplitView.tsx:841-873`](file:///Users/charu/Documents/My%20Designs/E%20commerce%20site%20/src/components/features/auth/AuthSplitView.tsx#L841-L873), [`src/components/shared/PromoBanner.tsx:81-112`](file:///Users/charu/Documents/My%20Designs/E%20commerce%20site%20/src/components/shared/PromoBanner.tsx#L81-L112)
    - **Root Cause:** Home `OpenShopBanner` and Profile `BecomeSellerStrip` link directly to `/auth/signup?role=seller` even for logged-in Customers; `AuthSplitView` shows a helper banner linking to `/seller`, but continues rendering Email/Password/Name inputs below it, tempting users to create a duplicate account.
    - **Recommended Fix:** Direct authenticated Customers from `OpenShopBanner` / `BecomeSellerStrip` to `/seller` (if Customer or Seller), and on `AuthSplitView` replace or hide the duplicate account-creation form when `isAuthenticated && signupIntent === "seller"` (pointing straight to `/seller` or offering sign-out-to-register-new-account).

14. **P2-4: `ProfileClient` Orders Tab Shows `"Become a seller"` Strip Even When Seller Application is `PENDING`**
    - **Location:** [`src/components/features/profile/ProfileClient.tsx:171-175`](file:///Users/charu/Documents/My%20Designs/E%20commerce%20site%20/src/components/features/profile/ProfileClient.tsx#L171-L175), [`src/components/features/profile/ProfileClient.tsx:551-572`](file:///Users/charu/Documents/My%20Designs/E%20commerce%20site%20/src/components/features/profile/ProfileClient.tsx#L551-L572)
    - **Root Cause:** Line 171 renders `<BecomeSellerStrip />` for all `CUSTOMER` users regardless of `latestSellerApplication`.
    - **Recommended Fix:** Show the seller application status link card (`/seller`) instead of `<BecomeSellerStrip />` when `latestSellerApplication?.status === "PENDING"`.

15. **P2-5: Sri Lankan Phone Normalization Inconsistency & Fake `"77 000 0000"` Fallbacks**
    - **Location:** [`backend/src/middleware/auth.ts:107`](file:///Users/charu/Documents/My%20Designs/E%20commerce%20site%20/backend/src/middleware/auth.ts#L107), [`backend/src/routes/auth.ts:34-39`](file:///Users/charu/Documents/My%20Designs/E%20commerce%20site%20/backend/src/routes/auth.ts#L34-L39), [`backend/src/routes/auth.ts:170`](file:///Users/charu/Documents/My%20Designs/E%20commerce%20site%20/backend/src/routes/auth.ts#L170), [`src/components/features/auth/AuthSplitView.tsx:313`](file:///Users/charu/Documents/My%20Designs/E%20commerce%20site%20/src/components/features/auth/AuthSplitView.tsx#L313), [`src/app/seller/page.tsx:253`](file:///Users/charu/Documents/My%20Designs/E%20commerce%20site%20/src/app/seller/page.tsx#L253), [`src/app/seller/page.tsx:492`](file:///Users/charu/Documents/My%20Designs/E%20commerce%20site%20/src/app/seller/page.tsx#L492)
    - **Root Cause:** Inputs mix `077...`, `77 123 4567`, and `+9477...`; `SavedAddress` can produce `+94 077...`; dummy `"77 000 0000"` hides missing phone validation on Google/inline seller applications; `value={appPhone || user.phone}` snaps back when user backspaces.
    - **Recommended Fix:** Normalize Sri Lankan numbers consistently (`normalizeLocalPhone` strips `+94`, spaces, and leading `0` for canonical storage/comparison; format display cleanly), require valid 9+ digit phone on seller forms instead of `"77 000 0000"`, and initialize `appPhone` state cleanly with an effect/placeholder.

16. **P2-6: Misleading Success Toast on Admin Manual Refresh Failure**
    - **Location:** [`src/app/admin/page.tsx:167-172`](file:///Users/charu/Documents/My%20Designs/E%20commerce%20site%20/src/app/admin/page.tsx#L167-L172)
    - **Root Cause:** `refreshAdminOverview` and `refreshAdminApplications` swallow exceptions into `adminError`, so `handleManualRefresh` displays `toast.success("Admin data refreshed")` even when requests failed.
    - **Recommended Fix:** Return boolean `ok` from refresh helpers and toast `error` vs `success` accordingly.

17. **P2-7: Missing `?redirect=` Preservation on `/seller`, `/cart`, and `ProfileClient` Login Links; Suspended UI Check in `/chat` & `/seller`**
    - **Location:** [`src/app/seller/page.tsx:170`](file:///Users/charu/Documents/My%20Designs/E%20commerce%20site%20/src/app/seller/page.tsx#L170), [`src/app/cart/page.tsx:565`](file:///Users/charu/Documents/My%20Designs/E%20commerce%20site%20/src/app/cart/page.tsx#L565), [`src/components/features/chat/ChatClient.tsx:79-105`](file:///Users/charu/Documents/My%20Designs/E%20commerce%20site%20/src/components/features/chat/ChatClient.tsx#L79-L105)
    - **Root Cause:** `/seller` and `/cart` login `<Link>` targets omit `?redirect=`; `ChatClient` does not check `permissions.isSuspended`, so suspended users see a working chat UI whose optimistic sends fail silently on 403.
    - **Recommended Fix:** Add `?redirect=%2Fseller` and `?redirect=%2Fcart`, and show suspended notice on `/chat` (plus treat `AccountStatus === "PENDING"` consistently in frontend guards).

18. **P2-8: Signup Pre-Check Missing Before Creating Supabase Auth User**
    - **Location:** [`src/context/GiftStoreContext.tsx:1120-1193`](file:///Users/charu/Documents/My%20Designs/E%20commerce%20site%20/src/context/GiftStoreContext.tsx#L1120-L1193)
    - **Root Cause:** Username/phone uniqueness is only validated in Neon *after* `supabase.auth.signUp` creates the Supabase account. If `username` is taken, retry keeps failing on the saved draft until cleared.
    - **Recommended Fix:** Either expose an unauthenticated lightweight availability/pre-check (`GET /api/auth/check-availability`) or handle `USERNAME_TAKEN` on retry by prompting/allowing fallback without blocking account sync permanently.

---

### P3 — Minor Improvements & Hygiene

19. **P3-1: `api.ts` Cached Access Token Refresh/Retry on 401** (`src/lib/api.ts:38-88`) — Add 401 recovery (`supabase.auth.getSession()` check + single retry if a newer token was issued) so long-idle browser tabs recover seamlessly.
20. **P3-2: Audit Log & Guard for `status: "PENDING"` on `PATCH /api/admin/applications/:id`** (`backend/src/routes/admin.ts:326, 516-524`) — Reject resetting `APPROVED`/`REJECTED` apps back to `PENDING` or explicitly clear `reviewedById`/`reviewedAt` and log an `AdminAuditLog` entry.
21. **P3-3: Backslash Hardening in `sanitizeReturnPath`** (`src/lib/pendingAction.ts:18-24`) — Reject `trimmed.includes("\\")` alongside `//` to block browser backslash-protocol tricks.
22. **P3-4: Prisma Indexes on Auth/Seller/Admin Tables** (`backend/prisma/schema.prisma`) — Add `@@index([userId, status])` and `@@index([status, createdAt])` on `SellerApplication`, `@@index([ownerId])` and `@@index([status])` on `Shop`, and `@@index([createdAt])` / `@@index([actorId])` on `AdminAuditLog`.
23. **P3-5: Duplicate Auth + Bootstrap Roundtrips on Page Mount** (`src/context/GiftStoreContext.tsx:695-720, 632`) — Authenticated page load triggers `GET /bootstrap`, then `POST /auth/sync-supabase`, then `GET /bootstrap` again. Calling `loadBootstrap()` once *after* initial session check/sync avoids wasted roundtrips.
24. **P3-6: Stale Build Artifact `backend/dist/src/routes/sellerAdmin.js`** — Old unmounted route file left in `backend/dist/`. Clean rebuild (`rm -rf backend/dist && npm --prefix backend run build`) removes stale compiled files.

---

## 8. Prioritized Fixes & Implementation Plan

### Database / Schema Changes Required (Minimal & Safe)
1. **Indexes in `backend/prisma/schema.prisma`:**
   - `SellerApplication`: `@@index([userId, status])`, `@@index([status, createdAt])`
   - `Shop`: `@@index([ownerId])`, `@@index([status])`
   - `AdminAuditLog`: `@@index([createdAt])`, `@@index([actorId])`
2. **Partial Unique Index for Pending Seller Applications:**
   - Add an idempotent step (e.g., inside `backend/prisma/migrate-rbac.ts` or SQL migration script) creating:
     `CREATE UNIQUE INDEX IF NOT EXISTS "SellerApplication_userId_pending_key" ON "SellerApplication" ("userId") WHERE "status" = 'PENDING';`
   - Confirmed safe on live Neon DB: currently `0` `PENDING` applications exist and all 4 applications are `APPROVED`.

### Ordered Implementation Plan (Phase 1 Only)

1. **Step 1 — Security & Identity Integrity (P0 Backend Auth):**
   - Fix `isEmailVerifiedInClaims` (`backend/src/middleware/auth.ts`) to strictly require `email_verified === true`.
   - Remove unverified `profileUpdates.phone` account linking from `syncSupabaseUserToNeon`; only allow phone-linking via verified `claims.phone` (`claims.phone_verified === true`).
   - Normalize Sri Lankan phones consistently across `auth.ts` middleware & routes; wrap user creation + `P2002` handling safely in `syncSupabaseUserToNeon` and `errorHandler.ts` (map `P2002` to `409 Conflict` instead of `500`).
2. **Step 2 — Seller Application Atomic Integrity & Admin State Guards (P0/P1 Backend):**
   - Apply Prisma indexes + partial unique index for one `PENDING` application per user; handle `P2002` cleanly on `POST /api/auth/seller-application`.
   - Harden `POST /api/auth/sync-supabase` `metadataDraft` creation against concurrent races (atomic check + `P2002` catch) and make `sellerApplicationBodySchema` consistently validate required shop fields.
   - Fix `PATCH /api/admin/applications/:id`: guard against `ADMIN` demotion / `SUSPENDED` auto-reactivation; block `APPROVED -> REJECTED` desync (require suspension or handle consistently); require audit logs or reject `PENDING` downgrade.
   - Enforce `shop.status !== "ACTIVE"` check across all seller write endpoints (`seller.ts`) and non-admin `catalog.ts` product updates/deletes; clean rebuild of `backend/dist`.
3. **Step 3 — Frontend Auth Flows, Google OAuth, Password Reset & Pending Seller Error Surfacing (P1/P2):**
   - Fix `GiftStoreContext.tsx`: serialize sync calls (`syncInFlightRef` keyed by operation cleanly), add `authEpochRef` to prevent post-logout stale resurrection, detect duplicate email signup (`identities.length === 0`), **stop swallowing non-409 seller application errors** (surface error & redirect to `/seller` with draft preserved), pass/persist `preferredReturnTo` in `loginWithGoogle`, and add `sellerError`/`sellerLoading` state + return `ok` booleans on admin refreshers.
   - Fix `AuthCallbackPage` and `ResetPasswordPage`: check `getSession()` before `exchangeCodeForSession(code)` to eliminate PKCE race with `detectSessionInUrl: true`.
   - Fix `AuthSplitView.tsx`: validate `signupPhone` (and seller fields) before Google seller signup instead of `"77 000 0000"` placeholder; hide duplicate registration form when already signed in on `/auth/signup?role=seller`.
   - Fix `src/lib/api.ts` (401 single-retry after session refresh check) and `src/lib/pendingAction.ts` (backslash guard).
4. **Step 4 — UI Role Consistency & Navigation Polish (P2):**
   - Update `src/app/admin/page.tsx`: disable Reject on `APPROVED` apps, toast error accurately on refresh failure.
   - Update `src/app/seller/page.tsx`: show `sellerError` + retry state, show warning banner if `activeShop.status === "SUSPENDED"`, fix `appPhone` state initialization & `/auth/login?redirect=%2Fseller`.
   - Update `ProfileClient.tsx`, `PromoBanner.tsx`, `CartPage`, `ChatClient`: fix `/cart` login redirect, route logged-in Customers cleanly, replace `BecomeSellerStrip` when application is `PENDING`, block `/chat` composer for `SUSPENDED` accounts.

---

## 9. Files Requiring Modification

| Layer | File | Summary of Changes |
|---|---|---|
| Schema / Migration | [`backend/prisma/schema.prisma`](file:///Users/charu/Documents/My%20Designs/E%20commerce%20site%20/backend/prisma/schema.prisma) | Add indexes on `SellerApplication`, `Shop`, `AdminAuditLog` |
| Schema / Migration | [`backend/prisma/migrate-rbac.ts`](file:///Users/charu/Documents/My%20Designs/E%20commerce%20site%20/backend/prisma/migrate-rbac.ts) | Add idempotent partial unique index for pending seller application per `userId` |
| Backend Middleware | [`backend/src/middleware/auth.ts`](file:///Users/charu/Documents/My%20Designs/E%20commerce%20site%20/backend/src/middleware/auth.ts) | Fix `isEmailVerifiedInClaims`, remove unverified `req.body.phone` account linking, normalize phones, handle `P2002` create race |
| Backend Middleware | [`backend/src/middleware/errorHandler.ts`](file:///Users/charu/Documents/My%20Designs/E%20commerce%20site%20/backend/src/middleware/errorHandler.ts) | Map Prisma `P2002` cleanly to `409 Conflict` |
| Backend Routes | [`backend/src/routes/auth.ts`](file:///Users/charu/Documents/My%20Designs/E%20commerce%20site%20/backend/src/routes/auth.ts) | Atomic/P2002-safe `seller-application` + `metadataDraft`, consistent validation & phone formatting |
| Backend Routes | [`backend/src/routes/admin.ts`](file:///Users/charu/Documents/My%20Designs/E%20commerce%20site%20/backend/src/routes/admin.ts) | Guard `APPROVE` against `ADMIN`/`SUSPENDED` overwrite, block `APPROVED -> REJECTED` desync, audit-log or reject `PENDING` transition |
| Backend Routes | [`backend/src/routes/seller.ts`](file:///Users/charu/Documents/My%20Designs/E%20commerce%20site%20/backend/src/routes/seller.ts) | Enforce `shop.status === "ACTIVE"` across all seller write endpoints |
| Backend Routes | [`backend/src/routes/catalog.ts`](file:///Users/charu/Documents/My%20Designs/E%20commerce%20site%20/backend/src/routes/catalog.ts) | Enforce `product.shop.status === "ACTIVE"` for non-admin seller product edits/deletes |
| Frontend Lib | [`src/lib/api.ts`](file:///Users/charu/Documents/My%20Designs/E%20commerce%20site%20/src/lib/api.ts) | Optional 401 session re-read retry + expiry safety |
| Frontend Lib | [`src/lib/pendingAction.ts`](file:///Users/charu/Documents/My%20Designs/E%20commerce%20site%20/src/lib/pendingAction.ts) | Backslash check in `sanitizeReturnPath` |
| Frontend Context | [`src/context/GiftStoreContext.tsx`](file:///Users/charu/Documents/My%20Designs/E%20commerce%20site%20/src/context/GiftStoreContext.tsx) | Serialize sync calls, `authEpochRef`, duplicate email `identities` check, surface seller draft errors instead of swallowing, preserve `returnTo` in `loginWithGoogle`, `sellerError` state, reduce mount duplicate bootstrap |
| Frontend Auth UI | [`src/components/features/auth/AuthSplitView.tsx`](file:///Users/charu/Documents/My%20Designs/E%20commerce%20site%20/src/components/features/auth/AuthSplitView.tsx) | Forward `safeReturnTo` to `loginWithGoogle`, validate phone on Google seller signup (no fake `77 000 0000`), hide duplicate account form when signed in |
| Frontend Auth Pages | [`src/app/auth/callback/page.tsx`](file:///Users/charu/Documents/My%20Designs/E%20commerce%20site%20/src/app/auth/callback/page.tsx) | Check `getSession()` before `exchangeCodeForSession(code)` |
| Frontend Auth Pages | [`src/app/auth/reset-password/page.tsx`](file:///Users/charu/Documents/My%20Designs/E%20commerce%20site%20/src/app/auth/reset-password/page.tsx) | Check `getSession()` before `exchangeCodeForSession(code)` |
| Frontend Portals | [`src/app/seller/page.tsx`](file:///Users/charu/Documents/My%20Designs/E%20commerce%20site%20/src/app/seller/page.tsx) | Error/retry state for `sellerOverview`, suspended-shop banner, fix phone input & login redirect |
| Frontend Portals | [`src/app/admin/page.tsx`](file:///Users/charu/Documents/My%20Designs/E%20commerce%20site%20/src/app/admin/page.tsx) | Disable Reject on `APPROVED` apps, accurate refresh toast |
| Frontend Portals | [`src/components/features/profile/ProfileClient.tsx`](file:///Users/charu/Documents/My%20Designs/E%20commerce%20site%20/src/components/features/profile/ProfileClient.tsx), [`src/components/shared/PromoBanner.tsx`](file:///Users/charu/Documents/My%20Designs/E%20commerce%20site%20/src/components/shared/PromoBanner.tsx), [`src/app/cart/page.tsx`](file:///Users/charu/Documents/My%20Designs/E%20commerce%20site%20/src/app/cart/page.tsx), [`src/components/features/chat/ChatClient.tsx`](file:///Users/charu/Documents/My%20Designs/E%20commerce%20site%20/src/components/features/chat/ChatClient.tsx) | Pending app visibility in Orders tab, authenticated seller link target, `/cart` `?redirect=`, suspended guard in `/chat` |

---

## 10. Testing Plan (14 Real DB + API + UI Scenarios)

Once Phase 1 fixes are approved and implemented, execute the following verification suite against real Neon PostgreSQL + Supabase Auth + Express API + Next.js build (`typecheck`, `lint`, `build`, API integration tests, and UI verification, cleaning up disposable test records afterward if created):

1. **New customer signup:** Submit email/password/name/phone/address -> verify `User` (`role: CUSTOMER, status: ACTIVE`, valid `supabaseId`) + `SavedAddress` created in Neon; verify duplicate email triggers clear error (`identities.length === 0`); verify invalid/taken username cannot leave silent loop.
2. **Existing customer login:** Sign in with email/password -> verify JWT passes `POST /api/auth/sync-supabase`, returns `CUSTOMER`, restores cart/wishlist/orders. Verify unverified phone in `/sync-supabase` body **cannot** link another user's Neon record (`user-nimali` stays untouched).
3. **Google OAuth callback:** Start from `/auth/login?redirect=/cart` -> click Google OAuth -> verify `/auth/callback` handles `getSession()` + `exchangeCodeForSession` without PKCE error and returns user to `/cart`. Repeat with seller signup intent (`?role=seller`) -> verify `SellerApplication` created or error surfaced cleanly.
4. **Password reset:** Request reset link -> open `/auth/reset-password?code=...` -> confirm `detectSessionInUrl` + recovery works without `"invalid or expired"` error -> update password -> sign in with new password.
5. **Logout & session restoration:** Reload page while signed in -> verify session restores cleanly without duplicate user errors -> click Logout -> verify UI state, cached token, and storage reset and no late `/bootstrap` response restores session.
6. **Customer attempting to access Seller Studio:** Navigate to `/seller` as `CUSTOMER` (no application) -> verify `"Open your GiftLK shop"` form shows and Seller Studio tabs are absent; directly call `GET /api/seller/overview` and `POST /api/seller/products` with customer JWT -> assert `HTTP 403 FORBIDDEN_ROLE`.
7. **Customer submitting a seller application:** Submit inline form on `/seller` (and test signup seller flow) -> verify `201` response, `SellerApplication` saved in Neon with `status: PENDING`, `userId` linked to applicant, and applicant still has `role: CUSTOMER`.
8. **Seller application appearing in Admin Console:** Open `/admin` as `ADMIN` -> verify `GET /api/admin/overview` & `GET /api/admin/applications` include the newly submitted `PENDING` application with applicant email, shop name, district, category, address, business contact, timestamp; test `"Refresh applications"`.
9. **Admin approving an application:** Click `Approve` in Admin Console -> verify `SellerApplication.status = APPROVED`, `Shop` + `ShopStory` created (`ownerId = applicant.id`, `verified: true`), `User.role = SELLER`, `AdminAuditLog` entry written; verify double-click approval stays idempotent (1 shop only); verify approving `SUSPENDED` / `ADMIN` edge cases are blocked safely.
10. **Approved seller accessing Seller Studio:** As newly approved user, click `"Refresh status"` on `/seller` (or reload) -> verify `GET /api/auth/me` returns `SELLER` and Seller Studio unlocks with their owned `Shop`; publish a product & verify it persists in Neon.
11. **Admin rejecting an application:** Submit application from another customer -> Admin rejects with reason -> verify `status = REJECTED`, `rejectionReason` stored, `AdminAuditLog` recorded, applicant stays `CUSTOMER` and sees rejection reason + re-apply form on `/seller`. Verify Admin cannot reject an `APPROVED` application to desync state.
12. **Suspended account login & protected APIs:** Admin suspends test user -> verify suspended user login redirects to `/profile` with suspended banner, `/seller` & `/chat` block actions, and API calls (`/cart`, `/orders`, `/chat`, `/ai/gift-recommendations`, `/seller/overview`, `/admin/overview`) all return `HTTP 403 ACCOUNT_SUSPENDED`. Also verify suspending a `Shop` blocks all seller mutations (`403`).
13. **Customer (and Seller) attempting to access admin endpoints:** Navigate to `/admin` as `CUSTOMER` and `SELLER` -> verify UI shows `"Admin access denied"`; call `GET /api/admin/overview`, `GET /api/admin/applications`, `PATCH /api/admin/applications/:id`, `PATCH /api/admin/users/:id/status` with non-admin JWT -> assert `HTTP 403 FORBIDDEN_ROLE`.
14. **Duplicate seller application submission:** Send concurrent double `POST /api/auth/seller-application` requests with same `CUSTOMER` JWT -> verify exactly ONE `PENDING` row exists in Neon and second request returns `409`.

---

## Readiness Statement

**Phase 1 is READY FOR IMPLEMENTATION.**

No source files, database records, schemas, or environment configurations were modified during this audit. Please review these findings and reply with approval to proceed with **Phase 1 implementation only**.
