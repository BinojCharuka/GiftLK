# GiftLK – Phase 1 Step 4: Remaining Authentication & UX Improvements Report

**Date:** November 28, 2026  
**Scope:** Phase 1 Step 4 ONLY — Remaining P2 and P3 items from `PHASE_1_AUTH_SELLER_AUDIT.md` (`P2-3`, `P2-4`, `P2-5`, `P2-8`, `P3-1`, `P3-2`, `P3-5`, `P3-6`)  
**Database / Schema Changes:** None (all database records verified intact at `users: 4, shops: 11, products: 9, orders: 5, apps: 4, auditLogs: 10`)

---

## 1. Files Created & Modified

### Shared Utilities & Backend
| File | Finding | Summary |
|---|---|---|
| [`backend/src/lib/phone.ts`](file:///Users/charu/Documents/My%20Designs/E%20commerce%20site%20/backend/src/lib/phone.ts) | P2-5 | Added centralized Sri Lankan phone normalization (`normalizeSriLankaPhoneDigits`), variant matching (`getPhoneLookupVariants`), display formatting (`formatSriLankaPhoneDisplay`), and validation (`isValidSriLankaPhone`). Handles `0771234567`, `771234567`, `+94771234567`, `77 123 4567`, `+94 077...`, and `0094...` consistently without producing `+94 077...`. |
| [`src/lib/phone.ts`](file:///Users/charu/Documents/My%20Designs/E%20commerce%20site%20/src/lib/phone.ts) | P2-5 | Added matching frontend phone normalization, validation, and display utilities (`normalizeSriLankaPhoneDigits`, `formatSriLankaPhoneDisplay`, `isValidSriLankaPhone`). |
| [`backend/src/middleware/auth.ts`](file:///Users/charu/Documents/My%20Designs/E%20commerce%20site%20/backend/src/middleware/auth.ts) | P2-5, P2-8 | Delegated `normalizePhoneForAuth` and `getPhoneLookupVariants` to `backend/src/lib/phone.ts` (keeping Step 1 verified-phone linking rules intact), enforced generic non-enumerating `409 PHONE_LINK_CONFLICT` messages (`"Unable to use that mobile number with this account. Please enter a different number."`), and fixed `bySupabaseId` lookup inside `syncSupabaseUserToNeon` so explicitly requested colliding `profileUpdates.username` throws `409 USERNAME_TAKEN` instead of being silently dropped after `requireAuth`. |
| [`backend/src/routes/auth.ts`](file:///Users/charu/Documents/My%20Designs/E%20commerce%20site%20/backend/src/routes/auth.ts) | P2-5, P2-8 | Added rate-limited `POST /api/auth/check-availability` (`25 req/min`, username-only validation returning `{ usernameAvailable }`; rejects phone-only checks and never reveals email or phone existence), updated `sellerApplicationBodySchema.phone` with `isValidSriLankaPhone`, replaced `formatSriLankaPhone` with `formatSriLankaPhoneDisplay`, and replaced `"+94 77 000 0000"` dummy `SavedAddress.phone` fallback in `/sync-supabase` with `formatSriLankaPhoneDisplay(synced.phone)`. |
| [`backend/src/routes/catalog.ts`](file:///Users/charu/Documents/My%20Designs/E%20commerce%20site%20/backend/src/routes/catalog.ts) | P2-5 | Normalized `POST /api/addresses` phone numbers cleanly using `formatSriLankaPhoneDisplay`. |

### Frontend
| File | Finding | Summary |
|---|---|---|
| [`src/components/shared/PromoBanner.tsx`](file:///Users/charu/Documents/My%20Designs/E%20commerce%20site%20/src/components/shared/PromoBanner.tsx) | P2-3 | Converted to client component (`useSellerCtaState`) routing authenticated `CUSTOMER` -> `/seller`, `SELLER` -> `/seller` ("Seller Studio" / "Open Studio"), `ADMIN` -> `/admin` ("Admin Console"), `PENDING` applicants -> `/seller` ("View application"), and guests -> `/auth/signup?role=seller`. |
| [`src/components/features/auth/AuthSplitView.tsx`](file:///Users/charu/Documents/My%20Designs/E%20commerce%20site%20/src/components/features/auth/AuthSplitView.tsx) | P2-3, P2-5 | Hid the new-account registration `<form>` and Google signup button whenever an already-authenticated user (`CUSTOMER`, `SELLER`, or `ADMIN`) opens `/auth/signup?role=seller`, showing role-appropriate navigation plus a `"Sign out to use another account"` button; updated signup/seller phone checks to use `isValidSriLankaPhone` and `normalizeSriLankaPhoneDigits`. |
| [`src/components/features/profile/ProfileClient.tsx`](file:///Users/charu/Documents/My%20Designs/E%20commerce%20site%20/src/components/features/profile/ProfileClient.tsx) | P2-4, P2-5 | Replaced unconditional `<BecomeSellerStrip />` in the Orders tab with `PENDING` / `REJECTED` seller application status cards linking to `/seller`; added an editable validated Sri Lankan phone input (`newPhoneDraft`) to `handleAddAddress`; and formatted profile/address phone displays consistently with `formatSriLankaPhoneDisplay`. |
| [`src/app/seller/page.tsx`](file:///Users/charu/Documents/My%20Designs/E%20commerce%20site%20/src/app/seller/page.tsx) | P2-5 | Fixed the `#apply-phone` input snap-back bug (`value={appPhone}` using nullish `appPhoneDraft ?? hydratedDraft?.phone ?? user.phone ?? ""`) so clearing or editing the field no longer snaps back to `user.phone`; enforced `isValidSriLankaPhone` + normalized submission digits. |
| [`src/app/cart/page.tsx`](file:///Users/charu/Documents/My%20Designs/E%20commerce%20site%20/src/app/cart/page.tsx) | P2-5 | Validated and normalized checkout mobile phone numbers via `isValidSriLankaPhone` and `normalizeSriLankaPhoneDigits`. |
| [`src/app/admin/page.tsx`](file:///Users/charu/Documents/My%20Designs/E%20commerce%20site%20/src/app/admin/page.tsx) | P2-5 | Formatted user directory phone numbers cleanly via `formatSriLankaPhoneDisplay`. |
| [`src/lib/api.ts`](file:///Users/charu/Documents/My%20Designs/E%20commerce%20site%20/src/lib/api.ts) | P3-1 | Implemented single-flight Supabase session refresh (`refreshAccessTokenSingleFlight`) and one-time retry (`executeFetchWithAuthRetry`) on recoverable `401` responses for authenticated requests across both `request` and `uploadImageToCloudinary` (never retrying `403` errors or looping). |
| [`src/context/GiftStoreContext.tsx`](file:///Users/charu/Documents/My%20Designs/E%20commerce%20site%20/src/context/GiftStoreContext.tsx) | P2-5, P2-8, P3-5 | Added `lastSyncedEpochRef` to skip duplicate `onAuthStateChange("SIGNED_IN")` syncs in the same auth epoch; cleared `PENDING_CUSTOMER_PROFILE_KEY` on `USERNAME_TAKEN` / `PHONE_LINK_CONFLICT` so retries cannot loop; integrated `/auth/check-availability` pre-check and normalized phone handling into `signupAccount` plus same-email un-synced session recovery so users can fix conflicting details and finish syncing without getting stuck. |

---

## 2. Verification & Audit Status per Step 4 Requirement

1. **P2-3 (Logged-in Customer Seller Registration UX):** Verified across `PromoBanner.tsx` and `AuthSplitView.tsx` — logged-in `CUSTOMER` users route straight to `/seller`, `SELLER`/`ADMIN` see studio/console links, and authenticated visitors on `/auth/signup?role=seller` no longer see duplicate account creation forms.
2. **P2-4 (Pending Seller Application Status in Profile):** Verified across Orders tab, Mobile Overview, and Desktop Sidebar in `ProfileClient.tsx` — pending applications show status + `/seller` link instead of `<BecomeSellerStrip />`.
3. **P2-5 (Sri Lankan Phone Consistency):** Verified zero remaining `77 000 0000` dummy fallbacks in `src/` and `backend/src/`, consistent parsing/formatting across all formats (`077...`, `77...`, `+9477...`, `77 123 4567`, `+94 077...`), and resolved seller phone clear/snap-back bug.
4. **P2-8 (Signup Availability & Conflict Recovery):** `POST /api/auth/check-availability` live-verified against Neon PostgreSQL (`username` + spaced/local/+94 `phone` lookup variants, boolean-only output, zero email acceptance); uncovered and fixed `syncSupabaseUserToNeon` silently ignoring colliding `username` after `requireAuth`.
5. **P3-1 (API Access Token Refresh & Retry):** Implemented single-flight `401`-only single retry in `src/lib/api.ts` (typechecked, linted, and built cleanly).
6. **P3-2 (Admin `PENDING` Transition Integrity):** Inspected [`backend/src/routes/admin.ts`](file:///Users/charu/Documents/My%20Designs/E%20commerce%20site%20/backend/src/routes/admin.ts) (`grep` confirmed only read/count references to `PENDING`) and verified `PATCH /api/admin/applications/:id` with `{ status: "PENDING" }` returns `400 VALIDATION_ERROR` with no state mutation (preserving Step 1 & Step 2 transaction + audit guards).
7. **P3-5 (Reduce Duplicate Auth & Bootstrap Requests):** Inspected `GiftStoreContext.tsx` Step 3 `init()` sequence (`getSession()` first -> single `syncWithBackendUser()` -> single `loadBootstrap(requestEpoch)`) and added `lastSyncedEpochRef` guard to stop redundant `SIGNED_IN` event re-syncs within an already-synced epoch.
8. **P3-6 (Backend Build Artifact Cleanup):** Deleted stale `backend/dist` (removing orphaned `backend/dist/src/routes/sellerAdmin.js` and `.DS_Store`), rebuilt via `npm --prefix backend run build`, and verified output matches current backend TypeScript sources.

---

## 3. Checks Executed & Results

| Check | Outcome | Result |
|---|---|---|
| `npm --prefix backend run typecheck && npm --prefix backend run build` | Exit `0`, clean `backend/dist/` output without `sellerAdmin.js` | **PASS** |
| `npm run typecheck && npm run lint && npm run build` (prior to final `auth.ts` backend-only fix; no frontend edits afterward) | Exit `0`, `eslint`: `0` errors/warnings, `15/15` Next.js routes compiled | **PASS** |
| `test-step4.ts` Test 1: Frontend & Backend Phone Normalization/Formatting Parity | `0771234567`, `771234567`, `+94771234567`, `77 123 4567`, `+94 077...`, `0094...` all -> `771234567` & `+94 77 123 4567`; invalid 8-digit rejected | **PASS** |
| `test-step4.ts` Test 2: Live `POST /api/auth/check-availability` | Detects taken `username` and spaced `"77 555 4433"` phone (`0775554433`), returns booleans only, ignores `email`, validates bad phones (`400`) | **PASS** |
| `test-step4.ts` Test 3: Conflict Recovery + OAuth/Signup `SavedAddress.phone` | Colliding `username` returns `409 USERNAME_TAKEN`; retry succeeds `200` with `+94 77 555 4422`; OAuth no-phone address stores `""` (not `+94 77 000 0000`) | **PASS** |
| `test-step4.ts` Test 4: Admin Reset `REJECTED -> PENDING` (`P3-2`) | Blocked with `400 VALIDATION_ERROR` | **PASS** |
| Post-cleanup DB & live API checks | `DB_COUNTS: { users: 4, shops: 11, products: 9, orders: 5, apps: 4, auditLogs: 10 }`; `sellerAdmin.js` absent; zero `77 000 0000` in source; live `POST http://localhost:4000/api/auth/check-availability` returned `{"usernameAvailable":true,"phoneAvailable":false}` | **PASS** |

---

**Phase 1 Step 4 (and all of Phase 1 Steps 1–4) is complete and verified. Ready for your review.**
