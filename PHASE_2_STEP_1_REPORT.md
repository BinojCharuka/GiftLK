# GiftLK – Phase 2 Step 1 Report: Product Catalog & Inventory Foundation

## 1. Existing Architecture Inspected

Before implementing changes, the existing GiftLK catalog, backend APIs, Seller Studio, Gift Builder, Cart, Orders, AI Gift Finder, and Neon PostgreSQL Prisma schema were inspected directly in source:

- **Database & Prisma:** `backend/prisma/schema.prisma`, `backend/prisma/seed.ts`, and `backend/prisma/migrate-rbac.ts` (preserving the Phase 1 `SellerApplication_userId_pending_key` unique partial index).
- **Backend Routes & Services:**
  - `backend/src/routes/bootstrap.ts` & `backend/src/lib/cache.ts` (45s public catalog cache + 25s user bootstrap cache)
  - `backend/src/routes/seller.ts` (`GET /overview`, `PATCH /shop`, `POST/PATCH/DELETE /products`)
  - `backend/src/routes/catalog.ts` (`GET /products`, `GET /products/:id`, `PATCH/DELETE /products/:id`)
  - `backend/src/routes/admin.ts` (`DELETE /products/:id`)
  - `backend/src/routes/cart.ts` & `backend/src/routes/orders.ts`
  - `backend/src/services/gift-recommendation.service.ts`
- **Frontend:** `src/types/index.ts`, `src/context/GiftStoreContext.tsx`, `src/components/shared/ProductCard.tsx`, `src/components/features/product/ProductDetailClient.tsx`, `src/components/features/builder/GiftBuilderClient.tsx`, `src/components/features/explore/ExploreClient.tsx`, and `src/app/seller/page.tsx`.

---

## 2. Existing Functionality Reused

- Preserved Supabase Auth, Prisma + Neon PostgreSQL, Cloudinary upload pipeline (`uploadImageToCloudinary`), existing shop/order/story workflows, Phase 1 RBAC + shop suspension protections (`SHOP_SUSPENDED`), and Admin moderation controls.
- Kept existing `Product` (`box` / `item`, `variantsJson`) and `BuilderItem` tables and existing seeded IDs/custom box references rather than recreating tables or breaking historical orders/custom boxes.
- Kept Seller Studio styling tokens (`bg-card`, `border-border`, `bg-primary`, `bg-primary-soft`, Dialog modals) and existing tab layout (`overview`, `orders`, `catalog`, `stories`, `shop`).

---

## 3. Files Created & Modified

### Created
- [backend/prisma/migrate-inventory.ts](file:///Users/charu/Documents/My%20Designs/E%20commerce%20site%20/backend/prisma/migrate-inventory.ts)
- [backend/src/lib/catalogHelpers.ts](file:///Users/charu/Documents/My%20Designs/E%20commerce%20site%20/backend/src/lib/catalogHelpers.ts)

### Modified
- [backend/prisma/schema.prisma](file:///Users/charu/Documents/My%20Designs/E%20commerce%20site%20/backend/prisma/schema.prisma)
- [backend/src/lib/cache.ts](file:///Users/charu/Documents/My%20Designs/E%20commerce%20site%20/backend/src/lib/cache.ts)
- [backend/src/routes/bootstrap.ts](file:///Users/charu/Documents/My%20Designs/E%20commerce%20site%20/backend/src/routes/bootstrap.ts)
- [backend/src/routes/seller.ts](file:///Users/charu/Documents/My%20Designs/E%20commerce%20site%20/backend/src/routes/seller.ts)
- [backend/src/routes/catalog.ts](file:///Users/charu/Documents/My%20Designs/E%20commerce%20site%20/backend/src/routes/catalog.ts)
- [backend/src/routes/admin.ts](file:///Users/charu/Documents/My%20Designs/E%20commerce%20site%20/backend/src/routes/admin.ts)
- [backend/src/routes/cart.ts](file:///Users/charu/Documents/My%20Designs/E%20commerce%20site%20/backend/src/routes/cart.ts)
- [backend/src/routes/orders.ts](file:///Users/charu/Documents/My%20Designs/E%20commerce%20site%20/backend/src/routes/orders.ts)
- [backend/src/services/gift-recommendation.service.ts](file:///Users/charu/Documents/My%20Designs/E%20commerce%20site%20/backend/src/services/gift-recommendation.service.ts)
- [src/types/index.ts](file:///Users/charu/Documents/My%20Designs/E%20commerce%20site%20/src/types/index.ts)
- [src/context/GiftStoreContext.tsx](file:///Users/charu/Documents/My%20Designs/E%20commerce%20site%20/src/context/GiftStoreContext.tsx)
- [src/components/shared/ProductCard.tsx](file:///Users/charu/Documents/My%20Designs/E%20commerce%20site%20/src/components/shared/ProductCard.tsx)
- [src/components/features/product/ProductDetailClient.tsx](file:///Users/charu/Documents/My%20Designs/E%20commerce%20site%20/src/components/features/product/ProductDetailClient.tsx)
- [src/components/features/builder/GiftBuilderClient.tsx](file:///Users/charu/Documents/My%20Designs/E%20commerce%20site%20/src/components/features/builder/GiftBuilderClient.tsx)
- [src/app/seller/page.tsx](file:///Users/charu/Documents/My%20Designs/E%20commerce%20site%20/src/app/seller/page.tsx)

---

## 4. Product Data Model Changes

- **`Product` model (`backend/prisma/schema.prisma`):**
  - Added `stockQuantity Int @default(15)`
  - Added `isAvailable Boolean @default(true)`
  - Added `builderCategory String?`
  - Added optional 1:1 relation `builderItem BuilderItem?`
  - Added composite indexes `@@index([shopId, type])` and `@@index([shopId, isAvailable])`
- **`BuilderItem` model (`backend/prisma/schema.prisma`):**
  - Added nullable `productId String? @unique` (`onDelete: Cascade` to `Product`) so builder add-ons stay synchronized with their authoritative `Product` record while legacy unlinked `BuilderItem` rows and `CustomBox` JSON snapshots remain intact
  - Added `@@index([shopId])`
- **Database constraint:**
  - Added PostgreSQL check constraint `Product_stockQuantity_nonnegative CHECK ("stockQuantity" >= 0)` via `migrate-inventory.ts`.

---

## 5. API Changes

- **Shared Validation & Serialization (`backend/src/lib/catalogHelpers.ts`):**
  - Enforced strict Zod schemas (`sellerProductCreateSchema`, `productUpdateSchema`, `productVariantSchema`, `imageRefSchema`) on seller & catalog product mutations.
  - Added `serializeProduct()` to expose parsed `variants` alongside computed `inStock` (`stockQuantity > 0 && isAvailable`).
  - Added `syncBuilderItemForProduct()` so `"item"` products automatically create/update/remove linked `BuilderItem` rows, and switching `"item"` → `"box"` cleans up the linked `BuilderItem`.
  - Added `syncShopItemCount()` so `Shop.itemCount` always matches active (`isAvailable: true`) product count across create, update, and delete flows (Seller, Catalog, Admin).
- **Public Catalog & Bootstrap (`bootstrap.ts`, `catalog.ts`, `cache.ts`):**
  - Public catalog queries (`loadPublicCatalog`, `GET /api/products`, `GET /api/products/:id`) filter out `isAvailable: false` listings and suspended shops, return serialized `variants`/`stockQuantity`/`inStock`, and derive linked `builderItems` pricing and stock/availability from `Product` via `resolvePublicBuilderItems()`.
  - Saved boxes still resolve item metadata using `rawBuilderItems` so previously saved custom boxes render reliably even if an item becomes paused or out of stock.
- **Seller Studio APIs (`seller.ts`, `catalog.ts`, `admin.ts`):**
  - `GET /api/seller/overview` returns serialized products plus `stats.activeProductCount` and `stats.outOfStockCount`.
  - `POST /api/seller/products`, `PATCH /api/seller/products/:id`, `DELETE /api/seller/products/:id`, and `/api/products/:id` invalidate both the public catalog cache and owner user bootstrap cache.
  - `PATCH /api/seller/shop` keeps `Product.district` synchronized when a seller updates their shop district.
- **Cart, Order & AI Recommendations Enforcement (`cart.ts`, `orders.ts`, `gift-recommendation.service.ts`):**
  - `POST /api/cart/items` verifies `productId`, `shop.status === "ACTIVE"`, `isAvailable`, `stockQuantity > 0`, and requested total quantity `<= stockQuantity` (returning `409 OUT_OF_STOCK` / `409 INSUFFICIENT_STOCK` / `404 PRODUCT_UNAVAILABLE`), while overriding client-submitted `title`, `shopId`, `shopName`, `price`, and `pastelBg` with authoritative DB values.
  - `PATCH /api/cart/items/:id` validates availability and `nextQty <= stockQuantity` on increments.
  - `POST /api/orders` validates DB product availability and stock (`stockQuantity >= item.quantity`) before creating an order. Stock decrement/reservation on checkout payment remains intentionally deferred to Step 2.
  - `gift-recommendation.service.ts` restricts candidate DB queries to `isAvailable: true` and `stockQuantity: { gt: 0 }`.

---

## 6. Seller Studio Changes

- **`src/context/GiftStoreContext.tsx`:**
  - Exposed `builderItems`, `sellerLoading`, and `sellerError` states; hydrated `builderItems` from `/api/bootstrap`; added error propagation on `refreshSellerOverview`; expanded `addSellerProduct` and `updateSellerProduct` payloads for inventory, availability, type, builder category, and variants while awaiting overview + catalog refresh.
- **`src/app/seller/page.tsx`:**
  - Replaced infinite loading placeholder with proper loading spinner and error + Retry UI (`sellerError && !sellerLoading`).
  - Enforced `SUSPENDED` shop restrictions on Add, Edit, Pause/Activate, and Delete UI actions.
  - Upgraded **New product listing** and **Edit product listing** modals with:
    - Listing type toggle (`Curated Gift Box` vs `Individual / Builder Item`)
    - Conditional Builder shelf category selector (`Chocolates`, `Toys`, `Watches`, `Cards`)
    - Stock quantity (`>= 0`), LKR price (`>= 100`), availability toggle, and COD toggle
    - Multi-select occasion categories (`Birthday`, `Anniversary`, `Valentine`, `Kids`, `Wedding`)
    - Summary, full description, Cloudinary upload + studio photo presets + compact live preview
    - Lightweight variant editor (`label`, `swatchHex` color picker, inherited/updated image) with validation
  - Upgraded **Catalog** tab with filter pills (`All`, `Gift boxes`, `Builder items`, `Paused / Out of stock`), type/stock/paused badges, quick **Pause / Activate** availability toggle, full **Edit** modal, and **Delete** confirmation modal.

---

## 7. Inventory & Variant Implementation

- Storefront cards (`ProductCard.tsx`) show an `"Out of stock"` badge when `product.inStock === false || product.stockQuantity === 0`.
- Product detail page (`ProductDetailClient.tsx`) displays live stock status (`In stock · X available` vs `Out of stock`), blocks `handleAddToCart` and `handleBuyNow`, and disables both desktop and mobile `Add to cart` / `Buy now` buttons when unavailable or out of stock.
- Custom Gift Box Builder (`GiftBuilderClient.tsx` and `selectBuilderShop` in `GiftStoreContext.tsx`) now reads dynamic `builderItems` from `GiftStoreContext` and excludes unavailable or zero-stock items.
- Variant arrays are Zod-validated on write, stored cleanly in `Product.variantsJson`, parsed via `serializeProduct()`, and editable inside Seller Studio.

---

## 8. Database Migration Details

### Initial Step 1 Migration
- Full pre-Step-1 logical Neon backup written to `/Users/charu/.gemini/antigravity/brain/7c7ef2b7-2595-43a2-abf0-728b6eca53da/scratch/neon-backup-before-phase2-step1.json`.
- Pushed Prisma schema (`npx prisma db push --accept-data-loss`, `npx prisma generate`), ran `npx tsx prisma/migrate-inventory.ts`, and re-verified `npm run db:migrate-rbac` to preserve `SellerApplication_userId_pending_key`.
- Verified live Neon database state after Step 1 initial implementation:
  - `products: 9`
  - `builderItems: 6`
  - `linkedBuilderItems: 2` (`item-teddy-20cm -> prod-teddy-20cm`, `item-rose-bracelet -> prod-rose-gold-bracelet`)
  - PostgreSQL constraint `Product_stockQuantity_nonnegative` present (`checkConstraintCount: 1`).

### Step 1 Refinements: BuilderItem Linking Migration

After the initial Step 1 implementation, 4 `BuilderItem` records remained orphaned (no linked `Product`). A second idempotent migration was created and executed:

**File:** `backend/prisma/migrate-link-builder-items.ts`

**Orphaned items resolved:**

| BuilderItem ID | Product ID Created | Name | Category |
|---|---|---|---|
| `item-dairy-choco` | `prod-dairy-choco-set` | Dairy Milk Chocolate Set | Chocolates |
| `item-greeting-card` | `prod-greeting-card` | Floral Greeting Card | Cards |
| `item-mini-frame` | `prod-mini-photo-frame` | Mini Photo Frame | Watches (decorative) |
| `item-scented-candle` | `prod-scented-candle` | Scented Soy Candle – Sage | Chocolates (candle shelf) |

**Post-refinement verified Neon state:**
- `products: 13` (9 original + 4 newly created)
- `builderItems: 6` (all 6 now linked)
- `linkedBuilderItems: 6`
- `shop-bloombox.itemCount: 7`

**Migration safety:**
- Migration is fully idempotent — uses Prisma `upsert` with deterministic IDs + early exit if product already exists and is already linked.
- `--accept-data-loss` flag was required only for the nullable-unique `BuilderItem.productId` column; no actual data was lost (counts confirmed unchanged after the initial db push).
- Post-refinement backend typecheck: **PASS (0 errors)**.

### Stock Quantity Defaults

> [!IMPORTANT]
> `stockQuantity = 15` for ALL 13 products (9 original seeded + 4 newly created) is a **placeholder value only**. It was applied by PostgreSQL's column default when the column was added via `prisma db push`. It does **NOT** represent physically verified inventory. Sellers must update stock via Seller Studio. Products are shown as available (`isAvailable = true`) but may not reflect actual inventory.

### Order Creation: Stock Validation vs. Reservation

> [!NOTE]
> `POST /api/orders` performs **stock VALIDATION ONLY** — it checks `isAvailable`, `shop.status === "ACTIVE"`, and `stockQuantity >= item.quantity` before creating the order, but does **NOT decrement `Product.stockQuantity`**. This means concurrent orders can technically oversell stock (race condition). Atomic stock decrement/reservation is intentionally deferred to the later checkout/payment phase (Phase 2 or later).

---

## 9. Essential Development Check Results

All essential checks ran cleanly after the final code edit and exited with code `0`:

- `rm -rf backend/dist && npm --prefix backend run typecheck` (`tsc --noEmit`) — **PASS (0 errors)**
- `npm --prefix backend run build` (`tsc`) — **PASS (0 errors)**
- `npm run typecheck` (`tsc --noEmit`) — **PASS (0 errors)**
- `npm run lint` (`eslint`) — **PASS (0 errors, 0 warnings)**
- `npm run build` (`next build` production build) — **PASS (compiled successfully, 15/15 routes generated)**

---

## 10. Untested Items & Known Risks

- **Live end-to-end HTTP / UI CRUD smoke test not yet run:** Product creation (`box` & `item`), variant editing, Pause/Activate toggle, Builder synchronization, `409 OUT_OF_STOCK` / `409 INSUFFICIENT_STOCK` cart & order rejections, and Cloudinary uploads in `/seller` were verified statically (`tsc`, `eslint`, `next build`) rather than via browser automation or live API requests.
- **Stock decrement & payment reservation (deferred):** `POST /api/orders` currently validates product availability and stock before order creation without decrementing `Product.stockQuantity`; atomic inventory decrement/reservation belongs to Step 2 (Cart & Checkout workflow).
- **Variant-level inventory & SKU matrix:** Variants store `id`, `label`, `image`, and `swatchHex` under product-level `stockQuantity` rather than per-variant SKU stock counts.
- **Seeded `Shop.itemCount` drift on untouched shops:** Until each existing shop adds, updates, or deletes a product (triggering `syncShopItemCount`), untouched seeded shops retain their legacy display `itemCount` values (e.g., seeded display counts).
- **Browser/device responsive QA:** Mobile and desktop Seller Studio modals, catalog filters, and out-of-stock buttons have not been visually inspected in Chrome yet.
