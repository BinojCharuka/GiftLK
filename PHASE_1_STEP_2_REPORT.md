# GiftLK – Phase 1 Step 2: Seller Application & Admin Integrity Report

**Date:** November 28, 2026  
**Scope:** Phase 1 Step 2 ONLY — Seller Application Reliability, Google/Email Seller Signup Draft Handling, Admin Approval/Rejection Consistency, Suspended Shop Protection, and Database Indexes  
**Database Backup:** Logical full-database backup (all 18 Prisma models) captured prior to migration (`User: 4, Shop: 11, Product: 9, Order: 5, SellerApplication: 4, AdminAuditLog: 10`, etc.) at `neon-backup-before-step2.json`.

---

## 1. Files Modified

### Backend & Database
| File | Scope | Summary |
|---|---|---|
| [`backend/prisma/schema.prisma`](file:///Users/charu/Documents/My%20Designs/E%20commerce%20site%20/backend/prisma/schema.prisma) | DB Schema Indexes | Added `@@index([ownerId])` and `@@index([status])` on `Shop`; `@@index([userId, status])` and `@@index([status, createdAt])` on `SellerApplication`; `@@index([createdAt])` and `@@index([actorId])` on `AdminAuditLog`. |
| [`backend/prisma/migrate-rbac.ts`](file:///Users/charu/Documents/My%20Designs/E%20commerce%20site%20/backend/prisma/migrate-rbac.ts) | DB Partial Unique Index | Added idempotent partial unique index `SellerApplication_userId_pending_key` on `"SellerApplication" ("userId") WHERE "status" = 'PENDING' AND "userId" IS NOT NULL`. |
| [`backend/src/routes/auth.ts`](file:///Users/charu/Documents/My%20Designs/E%20commerce%20site%20/backend/src/routes/auth.ts) | Seller Application Reliability & Signup Draft Errors | Tightened `sellerApplicationBodySchema` (`shopDescription` min 5, `shopAddress` min 3, `businessContact` min 5, valid `http(s)` `shopLogo`, 9+ digits `phone`), surfaced validation and non-`P2002` persistence failures via `sellerApplicationError` on `POST /api/auth/sync-supabase`, and caught Prisma `P2002` races in `POST /api/auth/seller-application` (`409 DUPLICATE_PENDING_APPLICATION`). |
| [`backend/src/routes/seller.ts`](file:///Users/charu/Documents/My%20Designs/E%20commerce%20site%20/backend/src/routes/seller.ts) | Suspended Shop Protection | Added `requireOwnedActiveShop` (`404 SHOP_NOT_FOUND`, `403 SHOP_SUSPENDED`) on `PATCH /shop`, `POST /products`, `PATCH /products/:id`, `DELETE /products/:id`, `PATCH /orders/:id/status`, and `POST /stories/slides`, plus `invalidateUserBootstrapCache` on `PATCH /shop`. |
| [`backend/src/routes/catalog.ts`](file:///Users/charu/Documents/My%20Designs/E%20commerce%20site%20/backend/src/routes/catalog.ts) | Suspended Shop Protection (Catalog) | Enforced `user.role !== "ADMIN" && product.shop.status !== "ACTIVE"` -> `403 SHOP_SUSPENDED` on `PATCH /products/:id` and `DELETE /products/:id` while preserving `ADMIN` moderation capability. |
| [`backend/src/routes/admin.ts`](file:///Users/charu/Documents/My%20Designs/E%20commerce%20site%20/backend/src/routes/admin.ts) | Cache Consistency | Added `invalidateUserBootstrapCache(updated.ownerId)` inside `PATCH /shops/:id/status` so shop suspension/reactivation immediately reflects in bootstrap responses. |

### Frontend
| File | Scope | Summary |
|---|---|---|
| [`src/lib/api.ts`](file:///Users/charu/Documents/My%20Designs/E%20commerce%20site%20/src/lib/api.ts) | Validation Error Surfacing | Updated `request` and `uploadImageToCloudinary` error parsers to surface backend Zod `issues[]` field details cleanly instead of generic `"Validation error"`. |
| [`src/context/GiftStoreContext.tsx`](file:///Users/charu/Documents/My%20Designs/E%20commerce%20site%20/src/context/GiftStoreContext.tsx) | Draft Preservation & Error Propagation | Exported `PENDING_SELLER_APP_STORAGE_KEY` and `readPendingSellerApplicationDraft`, added `sellerApplicationError` + `clearSellerApplicationError`, updated `submitPendingSellerDraftIfNeeded` and `syncWithBackendUser` to preserve drafts on failure and propagate errors, and routed failed seller signups in `finalizeWithOutcome` to `/seller` instead of showing success. |
| [`src/components/features/auth/AuthSplitView.tsx`](file:///Users/charu/Documents/My%20Designs/E%20commerce%20site%20/src/components/features/auth/AuthSplitView.tsx) | Seller Signup Validation & Error State | Validated Sri Lankan mobile length and optional `http(s)` `shopLogo` URL before Google/Email seller signup (removing dummy phone fallback `"77 000 0000"`) and surfaced `res.sellerApplicationError` via `toast.error` + `/seller` redirect instead of success confirmation. |
| [`src/app/auth/callback/page.tsx`](file:///Users/charu/Documents/My%20Designs/E%20commerce%20site%20/src/app/auth/callback/page.tsx) | OAuth Callback Error Handling | Checked `res.sellerApplicationError` after OAuth verification to display an error toast and route to `/seller` rather than greeting with `"Signed in with Google!"`. |
| [`src/app/seller/page.tsx`](file:///Users/charu/Documents/My%20Designs/E%20commerce%20site%20/src/app/seller/page.tsx) | Draft Retry UX & Suspended Banner | Hydrated saved `PENDING_SELLER_APP_STORAGE_KEY` draft via `useSyncExternalStore` + `useMemo`, removed `"77 000 0000"` fallback, surfaced optional `businessRegNo`/`shopLogo` fields and clear retry banners, and added a warning banner when `activeShop.status === "SUSPENDED"`. |

*(Also rebuilt `backend/dist/` via `npm --prefix backend run build`.)*

---

## 2. Database & Migration Details

1. **Pre-Migration Safety Verification:**
   - Queried live Neon PostgreSQL before altering indexes: confirmed zero duplicate `PENDING` applications (`dupPending: []`, `0` pending applications, `4` `APPROVED` applications, `11` shops, `0` suspended shops).
2. **Schema & Partial Index Applied:**
   - Executed `npx prisma db push && npx prisma generate` cleanly with zero data loss.
   - Executed `npm run db:migrate-rbac` to create `"SellerApplication_userId_pending_key"` (`UNIQUE INDEX` on `"SellerApplication" ("userId") WHERE "status" = 'PENDING' AND "userId" IS NOT NULL`).
   - Verified via `pg_indexes` that all 7 new/unique indexes are active in Neon PostgreSQL.
   - **Operational Note:** Because Prisma schema syntax does not natively express PostgreSQL partial `WHERE` predicates, future `prisma db push` runs should always be followed by `npm run db:migrate-rbac` to ensure `"SellerApplication_userId_pending_key"` stays in place.

---

## 3. Verification & Test Results

### Live End-to-End Backend & Neon PostgreSQL Integration Tests
Executed against the real Express routers (`authRouter`, `catalogRouter`, `sellerRouter`, `adminRouter`, `errorHandler`), real ES256 JWKS JWT verification (`verifySupabaseJwt`), and Neon PostgreSQL (with all `test-s2-*` records cleaned up afterward):

| Scenario | Expected Outcome | Observed Result |
|---|---|---|
| 1 & 2. Normal & concurrent duplicate `PENDING` seller applications (`Promise.all` + direct `prisma.sellerApplication.create`) | One `201`, one `409 DUPLICATE_PENDING_APPLICATION`; direct duplicate insert hits `P2002` on `SellerApplication_userId_pending_key` | **PASS** |
| 3. Invalid seller application payload (`POST /api/auth/seller-application`) | Rejected with `400 VALIDATION_ERROR` and non-empty `issues[]` | **PASS** |
| 4. Google/email signup with invalid `user_metadata.pendingSellerApplication` + subsequent retry | `POST /api/auth/sync-supabase` returns `latestSellerApplication: null` with non-empty `sellerApplicationError`; retry succeeds with `201` | **PASS** |
| 5. Admin rejection (`PATCH /api/admin/applications/:id` `{ status: "REJECTED" }`) | `200`, application marked `REJECTED`, user stays `CUSTOMER`, no shop created | **PASS** |
| 6. Concurrent duplicate admin approval + Step 1 guard check | Concurrent `Promise.all` creates exactly 1 `Shop`; rejecting `APPROVED` application stays blocked with `409 CANNOT_REJECT_APPROVED_APPLICATION` | **PASS** |
| 7. Suspended shop write protection across all 8 seller/catalog write endpoints | `PATCH /seller/shop`, `POST/PATCH/DELETE /seller/products`, `PATCH /seller/orders/:id/status`, `POST /seller/stories/slides`, and non-admin `PATCH/DELETE /products/:id` all return `403 SHOP_SUSPENDED` | **PASS** |
| 8. Admin moderation on suspended shop (`PATCH/DELETE /products/:id`, `/admin/shops/:id/verify`, `/admin/shops/:id/status`) | All succeed with `200` | **PASS** |
| Post-test DB & health verification | Original counts intact (`users: 4, shops: 11, products: 9, orders: 5, apps: 4, auditLogs: 10`); `GET /api/health` -> `{"ok":true,"db":"connected"}` | **PASS** |

### Static Analysis & Production Builds
| Command | Result |
|---|---|
| `npm --prefix backend run typecheck` (`tsc --noEmit`) | **PASS** (exit `0`) |
| `npm --prefix backend run build` (`tsc`) | **PASS** (exit `0`) |
| `npm run typecheck` (`tsc --noEmit`) | **PASS** (exit `0`) |
| `npm run lint` (`eslint`) | **PASS** (`0` errors, `0` warnings) |
| `npm run build` (`next build`) | **PASS** (`15/15` routes compiled cleanly) |

*(Note: Full browser E2E interactive walkthrough of Google OAuth redirect & `/seller` form UI was verified through code paths and backend integration tests rather than a live Playwright/Chrome browser run in this step.)*

---

## 4. Remaining Issues (Out of Step 2 Scope — Deferred to Step 3+)

From `PHASE_1_AUTH_SELLER_AUDIT.md`, the following non-Step-2 items remain deferred:
1. PKCE `getSession()`-first ordering on `/auth/callback` and `/auth/reset-password`.
2. Duplicate email signup detection via empty `user.identities` check in `signupAccount`.
3. `authEpochRef` guard against logout/login race conditions in `GiftStoreContext.tsx`.
4. Preserving `?redirect=` across Google OAuth login (`AuthSplitView.tsx` -> `loginWithGoogle`).
5. Admin UI button state guards (disabling Reject action on already-`APPROVED` rows in `src/app/admin/page.tsx`) and suspended-account `/chat` UX guards.

---

**Step 2 complete. Waiting for your review and approval before starting Step 3.**
