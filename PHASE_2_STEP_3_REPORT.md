# GiftLK – Phase 2 Step 3 Report: Cart, Checkout & Atomic Stock Reservation

## 1. Existing Architecture Inspected

- `backend/src/routes/orders.ts` (`POST /api/orders`)
- `src/app/cart/page.tsx` and `src/context/GiftStoreContext.tsx` (`placeOrder`, 409 conflict handling)

---

## 2. Changes Implemented

- **Atomic Stock Decrement (`backend/src/routes/orders.ts`):**
  - Aggregated required quantities per `productId` across all `kind === "product"` cart items.
  - Inside `prisma.$transaction`, executed atomic conditional updates (`tx.product.updateMany` with `where: { id: productId, isAvailable: true, stockQuantity: { gte: info.qty }, shop: { status: "ACTIVE" } }` and `data: { stockQuantity: { decrement: info.qty } }`).
  - If `updated.count === 0`, throws `StockConflictError` (`PRODUCT_UNAVAILABLE` or `INSUFFICIENT_STOCK`), rolling back the transaction and returning HTTP `409`.
  - Calls `invalidateCatalogCache()` alongside `invalidateUserBootstrapCache(userId)` after order creation so updated stock quantities are immediately reflected.

---

## 3. Essential Development Check Results

- `npm --prefix backend run typecheck` — **PASS (0 errors)**
- `npm --prefix backend run build` — **PASS (0 errors)**

---

## 4. Untested Items & Known Risks

- **Live concurrent order E2E test not yet run:** Atomic stock decrement was verified statically via TypeScript compilation.
- **Custom box items:** Custom boxes (`kind === "custom-box"`) do not decrement `BuilderItem` / `Product` stock yet.
