# GiftLK – Phase 2 Step 2 Report: Marketplace Discovery (Search, Filtering, Sorting & Pagination)

## 1. Existing Architecture Inspected

- **Backend:**
  - `backend/src/routes/catalog.ts` (`GET /api/products`, `GET /api/products/:id`)
  - `backend/prisma/schema.prisma` (`Product` model and indexes)
  - `backend/src/lib/catalogHelpers.ts` (`serializeProduct`)
- **Frontend:**
  - `src/components/features/explore/ExploreClient.tsx` (previously filtered `products` from `GiftStoreContext` purely client-side)
  - `src/types/index.ts` (`Product`, `District`, `CategorySlug`)

---

## 2. Existing Functionality Reused

- Kept `GET /api/products` and `loadPublicCatalog()` intact for bootstrap/initial store hydration.
- Reused `serializeProduct()` from `backend/src/lib/catalogHelpers.ts` so search results match the exact `Product` shape (`variants`, `inStock`, `stockQuantity`, `builderCategory`).
- Reused existing Explore page layout, `AppShell`, `SearchBar`, `ProductCard`, and `Sheet` filter drawer on mobile.
- Kept Shops tab filtering client-side via `GiftStoreContext` (`shops`).

---

## 3. Files Modified

- [backend/prisma/schema.prisma](file:///Users/charu/Documents/My%20Designs/E%20commerce%20site%20/backend/prisma/schema.prisma)
- [backend/src/routes/catalog.ts](file:///Users/charu/Documents/My%20Designs/E%20commerce%20site%20/backend/src/routes/catalog.ts)
- [src/components/features/explore/ExploreClient.tsx](file:///Users/charu/Documents/My%20Designs/E%20commerce%20site%20/src/components/features/explore/ExploreClient.tsx)

---

## 4. API Changes

Added `GET /api/products/search` in [backend/src/routes/catalog.ts](file:///Users/charu/Documents/My%20Designs/E%20commerce%20site%20/backend/src/routes/catalog.ts):

- **Query Parameters (Zod-validated via `searchQuerySchema`):**
  - `q` (`string`, max 200): Case-insensitive search across `title`, `summary`, and `shopName`.
  - `type` (`"box" | "item" | "all"`, default `"all"`).
  - `categories` (`string`, comma-separated): Multi-value occasion/category filter using Prisma `hasSome`.
  - `district` (`string`, max 100): Case-insensitive exact match on `Product.district`.
  - `shopId` (`string`, max 100): Filter by shop ID.
  - `minPrice` / `maxPrice` (`int >= 0`): Price range filter in LKR.
  - `minFourStars` (`"true"`): Filters `rating >= 4.0`.
  - `sort` (`"newest" | "price-asc" | "price-desc" | "rating"`, default `"newest"`).
  - `page` (`int >= 1`, default `1`) and `limit` (`int 1..50`, default `20`).
- **Security & Visibility:**
  - Always enforces `isAvailable: true` and `shop: { status: "ACTIVE" }` so paused products and suspended shops never appear.
- **Response Shape:**
  - `{ products: Product[], total: number, page: number, totalPages: number, limit: number }`.

---

## 5. Frontend Changes

Updated [src/components/features/explore/ExploreClient.tsx](file:///Users/charu/Documents/My%20Designs/E%20commerce%20site%20/src/components/features/explore/ExploreClient.tsx):

- **Debounced Server-Side Search:** 300ms debounced `fetch("/api/products/search?...")` with `AbortController` cleanup when filters or search query change.
- **Price Range Filter:** Added `Min` and `Max` LKR inputs in the filter panel (desktop sidebar and mobile filter sheet).
- **Server-Side Pagination:** Added `Previous` / `Next` pagination controls (`Page X of Y`) with `SEARCH_PAGE_LIMIT = 20`.
- **Loading, Error & Empty States:** Added loading spinner (`Searching…`), error state with `Retry` button, and empty state with `Clear filters` button.

---

## 6. Database Performance Improvements

Added composite indexes on `Product` in [backend/prisma/schema.prisma](file:///Users/charu/Documents/My%20Designs/E%20commerce%20site%20/backend/prisma/schema.prisma) and pushed to Neon (`npx prisma db push`):
- `@@index([isAvailable, createdAt])`
- `@@index([isAvailable, price])`
- `@@index([isAvailable, rating])`

`GET /api/products/search` executes `prisma.product.findMany` and `prisma.product.count` concurrently via `Promise.all` in a single round-trip.

---

## 7. Popularity Metric Limitation

- There is no separate `popularity` or `salesCount` column on `Product`.
- `sort=rating` orders by `[{ rating: "desc" }, { reviewCount: "desc" }]` as the closest proxy for top-rated/popular products.

---

## 8. Essential Development Check Results

All essential checks ran cleanly after the final code edit and exited with code `0`:

- `npm --prefix backend run typecheck` (`tsc --noEmit`) — **PASS (0 errors)**
- `npm --prefix backend run build` (`tsc`) — **PASS (0 errors)**
- `npm run typecheck` (`tsc --noEmit`) — **PASS (0 errors)**
- `npm run lint` (`eslint`) — **PASS (0 errors, 0 warnings)**
- `npm run build` (`next build` production build) — **PASS (compiled successfully, 15/15 routes generated)**

---

## 9. Untested Items & Known Risks

- **Live HTTP / Browser E2E verification not yet run:** `GET /api/products/search` and the updated `/explore` UI (debounced typing, price range inputs, pagination buttons, mobile filter sheet) were verified via TypeScript, ESLint, and Next.js production build, not against a running server/browser.
- **District filter in `ExploreClient`:** The UI allows checking multiple districts, while `ExploreClient` currently sends `selectedDistricts[0]` to `GET /api/products/search?district=...`.
- **Stock reservation:** Still deferred to the later checkout/payment phase as documented in `PHASE_2_STEP_1_REPORT.md`.
