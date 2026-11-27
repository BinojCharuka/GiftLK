# GiftLK — Multi-Vendor Curated Gift Marketplace (Sri Lanka)

GiftLK is a full-stack Sri Lankan multi-vendor gifting marketplace where shoppers discover curated gift boxes, assemble custom hampers in a 4-step box builder, use an AI Gift Finder powered by Google Gemini, message local sellers directly, and checkout across Sri Lankan districts with Cash on Delivery, Card/PayHere UI, or Bank Transfer. Verified sellers manage listings, orders, and 24-hour shop stories in Seller Studio, while administrators govern seller onboarding, users, moderation, and audit logs in the Admin Console.

---

## 1. Architecture & Technology Stack

### Frontend
- **Framework:** Next.js `16.4.6` (App Router + Turbopack)
- **UI & Language:** React `19.3.0`, TypeScript `^5`
- **Styling & Design System:** Tailwind CSS `4.3.3`, shadcn/ui (`^4.23.1`) + `@base-ui/react` (`^1.9.0`), `lucide-react` (`^1.81.0`), `framer-motion` (`^14.14.0`), `sonner` (`^2.0.8`), `tw-animate-css` (`^1.4.0`), Poppins webfont
- **Auth Client:** `@supabase/supabase-js` (`^2.119.2`)
- **State Management:** Single React Context store (`src/context/GiftStoreContext.tsx`) syncing Supabase session tokens, backend `/api/bootstrap` state, cart/wishlist/shop-follow optimistic mutations, and pending post-auth intents

### Backend API
- **Runtime & Server:** Node.js, Express `^4.21.2`, TypeScript `^5.8.2` (`tsx ^4.19.3` in dev)
- **Database & ORM:** Neon PostgreSQL (`postgresql`), Prisma ORM (`@prisma/client` / `prisma` `^6.6.0`)
- **Validation & Security:** Zod `^3.24.2`, Helmet `^8.1.0`, CORS `^2.8.5`, `jose` (`^6.2.18`) for Supabase JWKS verification, `jsonwebtoken` (`^9.0.2`), custom in-memory IP + user rate limiters
- **Media & AI Services:** Cloudinary SDK (`cloudinary ^2.11.0`) + Multer (`^2.5.0`), Google Gemini REST API (`gemini-flash-lite-latest` primary / `gemini-3.1-flash-lite` fallback)

### Authentication & Identity Model
- **Identity Provider:** Supabase Auth (Email + Password, Google OAuth, Email 6-digit OTP, Password Reset; Phone OTP client hooks present)
- **Application RBAC Source of Truth:** Neon PostgreSQL `User` table (`role`: `CUSTOMER` | `SELLER` | `ADMIN`, `status`: `ACTIVE` | `PENDING` | `SUSPENDED`), synchronized via `supabaseId` and normalized email (`syncSupabaseUserToNeon()`)

---

## 2. Project Directory Structure

```text
.
├── next.config.ts                     # Image optimization (AVIF/WebP, Cloudinary, package imports)
├── .env.example                       # Frontend env template
├── src/
│   ├── app/
│   │   ├── layout.tsx                 # Root metadata, Viewport config, Poppins font, ClientProviders
│   │   ├── globals.css                # GiftLK pastel design tokens, responsive tables, content-visibility
│   │   ├── page.tsx                   # Homepage (Stories, AI Gift Finder, Category pills, Product grids)
│   │   ├── explore/page.tsx           # Search, filter (type, district, rating), sort, Boxes/Items/Shops
│   │   ├── products/[id]/page.tsx     # Product detail wrapper route
│   │   ├── build/page.tsx             # 4-step Custom Gift Box Builder wrapper
│   │   ├── cart/page.tsx              # Cart list, quantity controls & multi-stage checkout
│   │   ├── chat/page.tsx              # Buyer <-> Seller messaging wrapper
│   │   ├── profile/page.tsx           # Account profile, orders, addresses, wishlist, saved boxes
│   │   ├── seller/page.tsx            # Seller application status + Seller Studio dashboard
│   │   ├── admin/page.tsx             # Admin Governance Console (10 tabs + audit logs)
│   │   └── auth/
│   │       ├── login/page.tsx         # Split-screen login entry
│   │       ├── signup/page.tsx        # Buyer / Seller split-screen signup (?role=seller)
│   │       ├── callback/page.tsx      # Supabase OAuth / magic-link callback handler
│   │       └── reset-password/page.tsx# Recovery code exchange & password reset form
│   ├── components/
│   │   ├── features/
│   │   │   ├── ai-gift-finder/        # GiftAIPromptSection.tsx, PromptBar.tsx, PromptBar.css
│   │   │   ├── auth/                  # AuthSplitView.tsx
│   │   │   ├── builder/               # GiftBuilderClient.tsx
│   │   │   ├── chat/                  # ChatClient.tsx
│   │   │   ├── explore/               # ExploreClient.tsx
│   │   │   ├── product/               # ProductDetailClient.tsx
│   │   │   ├── profile/               # ProfileClient.tsx
│   │   │   └── stories/               # StoryViewerModal.tsx
│   │   ├── motion/                    # MotionPrimitives.tsx (FadeIn, PressableCard, StepTransition)
│   │   ├── shared/                    # AppShell, DesktopHeader, MobileTopBar, MobileBottomNav,
│   │   │                              # Footer, SearchBar, CategoryPills, ProductCard, PromoBanner,
│   │   │                              # StoryAvatarRow, PriceText, GiftImage, ClientProviders
│   │   └── ui/                        # shadcn / Base UI primitives
│   ├── context/
│   │   └── GiftStoreContext.tsx       # Central client store & backend API synchronization
│   ├── data/
│   │   └── mockData.ts                # Constants (DISTRICTS, CATEGORIES, formatRs) + guest/fallback seeds
│   ├── lib/
│   │   ├── api.ts                     # HTTP client, sync access token cache, Cloudinary upload helper
│   │   ├── supabase.ts                # Singleton browser Supabase client
│   │   ├── pendingAction.ts           # SessionStorage pending auth intent + open-redirect sanitizer
│   │   └── utils.ts                   # cn() utility
│   └── types/
│       ├── index.ts                   # Core domain TypeScript interfaces
│       └── ai.ts                      # AI Gift Finder request/response interfaces
└── backend/
    ├── .env.example                   # Backend env template
    ├── prisma/
    │   ├── schema.prisma              # 18 PostgreSQL models & 3 enums
    │   ├── seed.ts                    # Marketplace catalog, shops, stories, sample users/orders
    │   ├── bootstrap-admin.ts         # Script to provision/promote initial Admin account
    │   └── migrate-rbac.ts            # RBAC data migration utility
    └── src/
        ├── index.ts                   # Express app setup, Helmet, CORS, rate limiters, prewarm
        ├── lib/
        │   ├── prisma.ts              # Prisma client (tuned connection_limit=4, idle event suppression)
        │   ├── cache.ts               # In-memory TTL + in-flight coalesced caches (catalog/auth/bootstrap)
        │   └── cloudinary.ts          # Cloudinary upload stream & health check
        ├── middleware/
        │   ├── auth.ts                # Supabase JWKS + JWT verification, user sync, RBAC guards
        │   ├── rateLimit.ts           # Fixed-window per-IP rate limiter
        │   └── errorHandler.ts        # Zod / Prisma / HTTP JSON error handler
        ├── routes/
        │   ├── auth.ts                # Session sync, /me, /seller-application, /language
        │   ├── bootstrap.ts           # /health + public/authenticated /bootstrap SQL aggregator
        │   ├── catalog.ts             # Products, story views, wishlist, follows, saved boxes, addresses
        │   ├── cart.ts                # User cart CRUD
        │   ├── orders.ts              # Order listing, detail, checkout creation, status updates
        │   ├── chat.ts                # Conversations, read receipts, message posting
        │   ├── seller.ts              # Seller Studio overview, shop settings, products, orders, stories
        │   ├── admin.ts               # Admin overview, seller applications, user/shop/catalog moderation
        │   ├── upload.ts              # Cloudinary health & authenticated multipart image upload
        │   └── ai.ts                  # AI Gift Finder endpoints & per-user rate limiting
        ├── schemas/
        │   └── gift-recommendation.schema.ts
        └── services/
            ├── gemini.service.ts      # Gemini REST structured extraction + deterministic fallback
            └── gift-recommendation.service.ts # Catalog filtering, scoring & seller diversity ranking
```

---

## 3. Core User Functionality

### A. Marketplace Discovery (`/`, `/explore`, `/products/[id]`)
- **Shop Stories:** Circular story tray (`StoryAvatarRow`) with lazy-loaded `StoryViewerModal` supporting multi-slide playback, keyboard shortcuts (`ArrowLeft`, `ArrowRight`, `Space`, `Escape`), drag-to-close on mobile, pause/resume, and shop/catalog CTA links.
- **GiftLK AI Gift Finder:** Always-visible ChatGPT-style prompt bar (`PromptBar` inside `GiftAIPromptSection`) on `/` supporting free-text gifting queries plus optional structured filters (recipient, occasion, max LKR budget, age, delivery district, extra notes). Unauthenticated submissions preserve the prompt draft and return to `/?ai=run` after login. Includes "Relax budget & retry" when zero matches fit a strict budget.
- **Home & Explore Catalog:**
  - Category pill filters (`Birthday`, `Anniversary`, `Valentine`, `Kids`, `Wedding`).
  - `/explore` tabs for **Boxes**, **Items**, and **Shops**, with client-side keyword search, type checkboxes, district filters (`Colombo`, `Kandy`, `Galle`), minimum rating (`4★+`), sort cycling (`Newest`, `Price Low-High`, `Price High-Low`, `Top rated`), and shop Follow toggles.
- **Product Detail (`/products/[id]`):** Multi-image gallery (desktop 4-thumb grid + mobile thumb strip), product variants (updating active image/label), custom gift card note input, delivery fee & Cash-on-Delivery preview for the user's default district, wishlist toggle, seller card with Follow & Chat buttons, and customer reviews list.

### B. 4-Step Custom Gift Box Builder (`/build`)
1. **Step 1 — Choose Shop:** Pick a single participating Sri Lankan shop (supports `?shop=<id>` deep linking).
2. **Step 2 — Choose Box Size:** Select packaging size (`maxItems` cap, dimensions, and box fee).
3. **Step 3 — Add Items:** Filter items by category (`Chocolates`, `Toys`, `Watches`, `Cards`), add/remove items with live slot tray indicator (desktop sticky sidebar & mobile slot tray), enforcing item limit per box size.
4. **Step 4 — Personalize & Save:** Pick ribbon colour (`Crimson`, `Blush`, `Gold`, `Sage`), write a greeting card message, add the custom box directly to Cart (`kind: "custom-box"`), or save it to **Profile → Saved custom boxes**.

### C. Cart, Checkout & Profile (`/cart`, `/profile`)
- **Cart (`/cart`):** Supports both standard gift products/items and custom-built boxes with quantity increment/decrement, deletion, optimistic updates with API rollback on failure, and district delivery fee summary (`Rs. 300` for Colombo, `Rs. 350` for other districts).
- **Checkout Flow:** Saved address quick-fill pills, recipient/phone/district/address form, and payment method UI (`COD`, `Card / PayHere` UI fields, `Bank Transfer` reference UI), creating an `Order` in Neon and clearing the database cart atomically.
- **Profile (`/profile`):** Mobile drill-down / desktop split navigation for **My orders**, **Saved addresses** (list, add, set default), **Following shops**, **Wishlist**, **Saved custom boxes** (re-add to cart), **Language** preference (`English`, `සිංහල`, `தமிழ்`), and **Help & policies**, plus role-gated links to `/seller` and `/admin`.

### D. Messaging (`/chat`)
- Buyer–seller conversation threads (`all`, `unread`, `orders` filters), auto-scroll to latest message, unread badge tracking in top/bottom nav, and `"Chat with Seller"` initiation directly from product pages.

### E. Seller Onboarding & Seller Studio (`/seller`)
- **Onboarding & Approval Gate:**
  - Customers can apply during registration (`/auth/signup?role=seller`) or from `/seller` once logged in (`POST /api/auth/seller-application`).
  - Duplicate `PENDING` applications for the same user are blocked.
  - Pending applicants see application status & a `"Refresh status"` check; rejected applicants see the Admin `rejectionReason` and may re-apply.
  - Only `ACTIVE` users with `role === "SELLER"` can unlock Seller Studio.
- **Seller Studio Tabs (`/seller`):**
  - **Overview:** Shop KPI strip (total sales, shop orders, rating, story slide count) & recent orders.
  - **Orders:** Accessible table / stacked mobile cards allowing sellers to update order status (`Pending` → `Packed` → `Shipped` → `Delivered`).
  - **Catalog:** Create new gift box listings (`POST /api/seller/products`) with Cloudinary image upload or presets, edit title/price/summary, or delete listings.
  - **Stories:** Upload or choose preset imagery and compose new 24h shop story slides (`POST /api/seller/stories/slides`).
  - **Shop Settings:** Update shop name, tagline, district, delivery fee, and Cash on Delivery toggle (`PATCH /api/seller/shop`).

### F. Admin Console (`/admin`)
Accessible only to active users with `role === "ADMIN"` (backend enforced via `requireAuth`, `requireActiveAccount`, `requireAdmin`):
- **KPI Strip:** Platform GMV, customer/seller counts, pending seller approvals, active shops & total orders.
- **10 Management Tabs:**
  1. `Overview` (pending applications queue + recent admin audit logs)
  2. `Applications` (filter `ALL` / `PENDING` / `APPROVED` / `REJECTED`, inspect full details modal, approve atomically upgrading user role to `SELLER` + creating/activating `Shop`, or reject with custom reason)
  3. `Customers` (search & Suspend/Reactivate accounts)
  4. `Sellers` (search & Suspend/Reactivate accounts)
  5. `Shops` (toggle `verified` badge & `ACTIVE`/`SUSPENDED` status)
  6. `Products` (moderation delete across any shop + automatic `Shop.itemCount` decrement)
  7. `Orders` (platform-wide order visibility)
  8. `Reviews` (moderation delete + automatic recalculation of product `rating` and `reviewCount`)
  9. `Audit logs` (full `AdminAuditLog` trail showing actor, action, target, timestamp, and JSON details)
  10. `Analytics` (revenue breakdown by district + platform inventory summary)

---

## 4. Database Schema Summary (`backend/prisma/schema.prisma`)

18 Prisma models on Neon PostgreSQL with 3 enums (`UserRole`, `AccountStatus`, `SellerApplicationStatus`):

| Model | Purpose | Key Relations / Fields |
| --- | --- | --- |
| `User` | App user & RBAC identity | `supabaseId`, `email`, `phone`, `username`, `role`, `status`, `language` |
| `Shop` | Multi-vendor storefront | `ownerId -> User`, `slug`, `district`, `verified`, `status`, `deliveryFee`, `codAvailable`, `itemCount` |
| `Product` | Gift boxes & individual items | `shopId -> Shop`, `type` (`"box"` \| `"item"`), `price`, `categories[]`, `image`, `gallery[]`, `variantsJson` |
| `Review` | Product reviews | `productId -> Product`, `author`, `rating`, `comment` |
| `BuilderBoxSize` | Custom box tiers | `id`, `name`, `shortLabel`, `maxItems`, `price`, `dimensions` |
| `BuilderItem` | Items for custom box builder | `shopId -> Shop`, `name`, `price`, `category`, `image` |
| `CustomBox` | Saved user custom box configs | `userId -> User`, `shopId`, `sizeId`, `itemIds[]`, `ribbonColor`, `cardMessage` |
| `CartItem` | Persistent DB shopping cart | `userId -> User`, `kind` (`"product"` \| `"custom-box"`), `productId`, `quantity`, `customBoxJson` |
| `Order` | Submitted customer orders | `orderNumber`, `shopId -> Shop`, `userId -> User`, `paymentMethod`, `status`, `subtotal`, `deliveryFee`, `total` |
| `SavedAddress` | Customer delivery addresses | `userId -> User`, `label`, `recipient`, `phone`, `street`, `city`, `district`, `isDefault` |
| `WishlistItem` | Saved favorite products | Composite PK `(userId, productId)` |
| `ShopFollow` | User-to-shop follow links | Composite PK `(userId, shopId)` |
| `Conversation` | Buyer–seller chat thread header | `shopId -> Shop`, `userId -> User`, `subject`, `unreadCount`, `isOrderRelated` |
| `Message` | Individual chat messages | `conversationId -> Conversation`, `sender` (`"buyer"` \| `"seller"`), `text`, `timestamp` |
| `ShopStory` | Shop story container | `shopId -> Shop` (`@unique`), `viewed` |
| `StorySlide` | Individual story media slides | `storyId -> ShopStory`, `image`, `caption`, `ctaLabel`, `ctaHref` |
| `SellerApplication` | Seller onboarding & review record | `userId -> User`, `shopId -> Shop`, `reviewedById -> User`, `status`, `rejectionReason` |
| `AdminAuditLog` | Compliance audit log for admin actions | `actorId -> User`, `action`, `targetType`, `targetId`, `detailsJson` |

---

## 5. Backend API Reference (`/api/*`)

All `/api/*` routes are mounted under `apiRateLimiter`, with `/api/auth` protected by `authRateLimiter`.

### Health & Bootstrap
| Method | Endpoint | Auth Guard | Description |
| --- | --- | --- | --- |
| `GET` | `/api/health` | Public | Runs `SELECT 1` against Neon DB |
| `GET` | `/api/bootstrap` | `optionalAuth` | Returns public catalog (45s cached) + single-roundtrip raw SQL authenticated user bundle (`25s` cached) |

### Authentication & Account (`/api/auth`)
| Method | Endpoint | Auth Guard | Description |
| --- | --- | --- | --- |
| `GET` | `/api/auth/health` | Public | Reports Supabase Auth integration readiness |
| `POST` | `/api/auth/sync-supabase` | `requireAuth` | Syncs Supabase JWT identity into Neon `User` (+ optional `SellerApplication` / `SavedAddress`), resolves RBAC role |
| `GET` | `/api/auth/me` | `requireAuth` | Returns current Neon user profile, computed permissions, `ownedShop`, and `latestSellerApplication` |
| `POST` | `/api/auth/seller-application` | `requireAuth` + `requireActiveAccount` | Submits a `PENDING` seller shop application (blocks Admin or duplicate pending applications) |
| `PATCH` | `/api/auth/language` | `requireAuth` + `requireActiveAccount` | Persists `"English" \| "සිංහල" \| "தமிழ்"` on `User` |

### Public Catalog & Customer Actions (`/api`)
| Method | Endpoint | Auth Guard | Description |
| --- | --- | --- | --- |
| `GET` | `/api/products` | Public | Returns active cached product catalog |
| `GET` | `/api/products/:id` | Public | Returns single product with reviews |
| `PATCH` | `/api/products/:id` | `requireAuth` + `requireActiveAccount` | Seller owner or Admin updates product fields |
| `DELETE` | `/api/products/:id` | `requireAuth` + `requireActiveAccount` | Seller owner or Admin deletes product |
| `POST` | `/api/stories/:storyId/viewed` | Public | Marks `ShopStory.viewed = true` |
| `POST` | `/api/wishlist/toggle` | Customer (`requireCustomer`) | Adds/removes `WishlistItem` |
| `POST` | `/api/shops/follow-toggle` | Customer (`requireCustomer`) | Toggles `ShopFollow` and atomically updates `Shop.followersCount` |
| `POST` | `/api/custom-boxes` | Customer (`requireCustomer`) | Saves `CustomBox` configuration |
| `POST` | `/api/addresses` | Customer (`requireCustomer`) | Creates `SavedAddress` (supports `isDefault` switch) |
| `PATCH` | `/api/addresses/:id/default` | Customer (`requireCustomer`) | Sets default delivery address |

### Cart, Orders & Chat (`/api/cart`, `/api/orders`, `/api/chat`)
| Method | Endpoint | Auth Guard | Description |
| --- | --- | --- | --- |
| `GET` | `/api/cart` | Customer | Lists user's `CartItem[]` |
| `POST` | `/api/cart/items` | Customer | Adds or increments cart item |
| `PATCH` | `/api/cart/items/:id` | Customer | Adjusts quantity by `delta` (`-20..20`); deletes if `<= 0` |
| `DELETE` | `/api/cart/items/:id` | Customer | Removes a single cart item |
| `DELETE` | `/api/cart` | Customer | Empties user cart |
| `GET` | `/api/orders/mine` | Active User | Lists user's orders |
| `GET` | `/api/orders/:id` | Active User | Fetches single order (enforces buyer, shop owner, or admin access) |
| `POST` | `/api/orders` | Customer | Creates `Order` in transaction & clears `CartItem` rows |
| `PATCH` | `/api/orders/:id/status` | Seller / Admin | Updates order status (`Pending` \| `Packed` \| `Shipped` \| `Delivered`) |
| `GET` | `/api/chat/conversations` | Active User | Lists buyer & owned-shop seller conversations |
| `POST` | `/api/chat/conversations` | Active User | Opens or returns existing shop conversation |
| `PATCH` | `/api/chat/conversations/:id/read` | Active User | Resets `unreadCount` to `0` |
| `POST` | `/api/chat/conversations/:id/messages` | Active User | Posts chat message as `"buyer"` or `"seller"` |

### Media Upload, AI Gift Finder, Seller Studio & Admin Console
| Method | Endpoint | Auth Guard | Description |
| --- | --- | --- | --- |
| `GET` | `/api/upload/health` | Public | Pings Cloudinary API |
| `POST` | `/api/upload/image` | Active User (Seller/Admin for product/story folders) | Uploads JPEG/PNG/WebP/AVIF (<= 5 MB) to Cloudinary |
| `POST` | `/api/ai/gift-recommendations` | Active User (`12 req/min` user + IP limit) | Hybrid Gemini intent extraction + Neon catalog recommendation engine |
| `GET` | `/api/ai/usage` | Active User | Returns recommendation cache stats & Gemini token/latency telemetry |
| `GET` | `/api/seller/overview` | Active Seller | Owned shop stats, orders, products, active story slides |
| `PATCH` | `/api/seller/shop` | Active Seller | Updates owned shop details & COD settings |
| `POST` | `/api/seller/products` | Active Seller | Creates product + increments `Shop.itemCount` |
| `PATCH` | `/api/seller/products/:id` | Active Seller | Updates owned product |
| `DELETE` | `/api/seller/products/:id` | Active Seller | Deletes owned product + decrements `Shop.itemCount` |
| `PATCH` | `/api/seller/orders/:id/status` | Active Seller | Updates order status for owned shop |
| `POST` | `/api/seller/stories/slides` | Active Seller | Appends slide to owned shop's `ShopStory` |
| `GET` | `/api/admin/overview` | Active Admin | Platform GMV, district breakdown, users, apps, shops, products, orders, audit logs |
| `GET` | `/api/admin/applications` | Active Admin | Lists seller applications filtered by status |
| `GET` | `/api/admin/users` | Active Admin | Lists users |
| `PATCH` | `/api/admin/users/:id/status` | Active Admin | Suspends or reactivates user + logs `AdminAuditLog` |
| `PATCH` | `/api/admin/applications/:id` | Active Admin | Approves (creates/activates `Shop` + promotes user to `SELLER`) or Rejects application + audit log |
| `PATCH` | `/api/admin/shops/:id/verify` | Active Admin | Toggles `Shop.verified` + audit log |
| `PATCH` | `/api/admin/shops/:id/status` | Active Admin | Suspends or activates `Shop` + audit log |
| `DELETE` | `/api/admin/products/:id` | Active Admin | Removes any product, decrements `itemCount`, logs audit |
| `DELETE` | `/api/admin/reviews/:id` | Active Admin | Deletes review, recalculates `Product.rating`/`reviewCount`, logs audit |

---

## 6. Performance & Responsiveness Features

- **Backend Latency Optimizations:**
  - Single-roundtrip PostgreSQL `json_build_object` raw SQL query in `/api/bootstrap` for authenticated user collections.
  - In-memory TTL + in-flight promise-coalescing caches (`backend/src/lib/cache.ts`) with targeted write-through invalidation (`45s` public catalog, `20s` resolved auth user, `25s` per-user bootstrap).
  - Startup prewarming of Supabase JWKS (`prewarmSupabaseJwks()`) and public catalog (`loadPublicCatalog()`), plus `pgbouncer=true` flag removal and `connection_limit=4` pool tuning in `prisma.ts`.
  - Dirty-check short-circuit in `syncSupabaseUserToNeon` avoiding redundant `prisma.user.update` writes on read requests.
- **Frontend Speed & Image Lazy Loading:**
  - Synchronous `cachedAccessToken` via `supabase.auth.onAuthStateChange` + non-blocking background `loadBootstrap()` during sign-in/account switch + `signOut({ scope: "local" })` for instant logouts + optimistic `addToCart`.
  - Next.js Image Optimization configured for `image/avif` and `image/webp`, paired with `GiftImage.tsx` enforcing `fetchPriority="high"` + `loading="eager"` strictly for 1–2 primary LCP images, native `loading="lazy"` + `decoding="async"` below the fold, warm SVG `blurDataURL` placeholders, and fallback error recovery.
  - Below-the-fold `content-visibility: auto` + `contain-intrinsic-size` (`.gift-defer-section`, `.gift-defer-card`) and dynamic loading of `StoryViewerModal` via `next/dynamic`.
- **Responsive UI (`320px` to `1280px+`):**
  - Mobile-first cards/bottom-nav + tablet-safe `DesktopHeader` + `@container (inline-size < 580px)` responsive stacked data tables (`.gift-table-wrap` with keyboard `tabIndex={0}` scroll regions) in Seller Studio and Admin Console.

---

## 7. Known Gaps, Limitations & Improvements Needed (`Adupadu` / Roadmap)

The following verified gaps and improvement opportunities exist in the current codebase:

1. **No Real Payment Gateway or Server-Side Order Pricing Verification (High Priority)**
   - **Cart Checkout (`src/app/cart/page.tsx` & `backend/src/routes/orders.ts`):** Card/PayHere (`cardNumber`, `cardExpiry`, `cardCvc`) and Bank Transfer (`bankRef`) fields only perform basic client-side validation and are never submitted to a payment gateway (e.g. PayHere SDK/webhooks) or verified on the backend.
   - **Client-Trusted Totals:** `POST /api/orders` currently accepts `subtotal`, `deliveryFee`, `title`, and `shopId` directly from `req.body` instead of recomputing prices from database `CartItem`/`Product`/`Shop` records server-side.
   - **Flat `Order` Model & Multi-Shop Carts:** `Order` has no normalized `OrderItem[]` line-item table. Ordering when a cart contains items from multiple sellers places a single `Order` against one shop and deletes all `CartItem` rows.
   - **Order Number Collisions:** `orderNumber` uses `1045 + existingCount + Math.floor(Math.random() * 100)` which is not collision-safe under concurrent orders (`@unique` failure risk).

2. **Custom Gift Box Builder Still Uses Static `mockData.ts` Catalog (`src/components/features/builder/GiftBuilderClient.tsx`)**
   - `GiftBuilderClient` reads `BUILDER_BOX_SIZES` and `BUILDER_ITEMS` directly from `src/data/mockData.ts` rather than consuming live `boxSizes` and `builderItems` returned from Neon via `/api/bootstrap`.
   - `Seller Studio` only supports creating `"box"` products; there is no Seller UI to create/manage `"item"` listings, `BuilderItem` inventory, or `Product.variantsJson` color/size options.

3. **No Customer Review Submission Endpoint or UI (`backend/src/routes/catalog.ts`, `ProductDetailClient.tsx`)**
   - While `Review` exists in Prisma and Admins can moderate/delete reviews (`DELETE /api/admin/reviews/:id`), customers cannot submit new product reviews or ratings from the storefront yet.

4. **Global Story Viewed Flag Instead of Per-User Tracking (`ShopStory.viewed`)**
   - `POST /api/stories/:storyId/viewed` is unauthenticated and updates a single boolean `viewed` on `ShopStory` for all visitors instead of tracking viewed story IDs per user or browser session.

5. **Real-Time Messaging & Notification Center Incomplete**
   - Buyer–seller chat (`ChatClient.tsx`) persists to Postgres via REST calls, but has no WebSockets/Supabase Realtime subscriptions or Seller Studio inline chat drawer; incoming messages require page/bootstrap refresh.
   - `MobileTopBar` notifications popover only previews the latest 2 orders and unread message count rather than persistent event notifications.

6. **Incomplete Multi-Language UI Translation (i18n)**
   - Users can save `"English" | "සිංහල" | "தமிழ்"` in Profile (`PATCH /api/auth/language`), but frontend UI text does not yet localize based on the selected language.

7. **Scalability Limits: In-Memory Caching, Rate Limiting & Unpaginated Catalog**
   - `backend/src/lib/cache.ts`, `rateLimit.ts`, `ai.ts`, and `gift-recommendation.service.ts` store caches and rate-limit buckets in local Node process `Map`s — not shared across horizontal replicas (Redis/Upstash needed for multi-instance production).
   - `/api/bootstrap` and `/api/products` fetch and filter the entire product catalog client-side without server pagination, cursoring, or PostgreSQL full-text search indexes.

8. **SEO / Dynamic Metadata & SSR Product Pages (`src/app/products/[id]/page.tsx`)**
   - Product detail pages render purely via client context state without server-side product fetching or dynamic `generateMetadata` OpenGraph tags. Also if a guest visits `/products/<unknown-id>` directly before bootstrap finishes, it temporarily falls back to `products[0]`.

9. **Catalog Route Inconsistencies**
   - `DELETE /api/products/:id` in `backend/src/routes/catalog.ts` deletes the product without decrementing `Shop.itemCount` (unlike `seller.ts` and `admin.ts`), and `PATCH /api/products/:id` only invalidates `invalidateCatalogCache()` without calling `invalidateUserBootstrapCache()`.
   - Product stock/inventory quantity (`stockCount`, out-of-stock prevention) and order cancellation/refund workflows are not modeled yet.

10. **AI Gift Finder Guest Gating & Multi-Turn Refinement**
    - `POST /api/ai/gift-recommendations` enforces authentication (`requireAuth`), redirecting guest shoppers to login before showing AI recommendations on `/`.
    - AI search handles single-turn extraction well, but has no multi-turn conversational follow-up memory or analytics/feedback loop on clicked recommendations.

11. **No Automated Test Suite or Live Browser CI**
    - Neither `package.json` nor `backend/package.json` includes `test` scripts (Jest/Vitest for unit/API integration tests, or Playwright E2E/visual regression checks across viewports).
    - Phone SMS OTP login requires configuring an external SMS provider in Supabase Auth before it works in production.

---

## 8. Setup, Environment Variables & Commands

### Environment Variables
Create `.env.local` in root (from `.env.example`):
```env
NEXT_PUBLIC_API_URL=http://localhost:4000/api
NEXT_PUBLIC_SUPABASE_URL=https://YOUR_PROJECT.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_YOUR_KEY
```

Create `backend/.env` (from `backend/.env.example`):
```env
DATABASE_URL="postgresql://USER:PASSWORD@HOST/neondb?sslmode=require&channel_binding=require"
JWT_SECRET="replace-with-strong-random-secret"
CLOUDINARY_URL="cloudinary://API_KEY:API_SECRET@CLOUD_NAME"
SUPABASE_URL="https://YOUR_PROJECT.supabase.co"
SUPABASE_PUBLISHABLE_KEY="sb_publishable_YOUR_KEY"
SUPABASE_SECRET_KEY="sb_secret_YOUR_SECRET"
SUPABASE_JWKS_URL="https://YOUR_PROJECT.supabase.co/auth/v1/.well-known/jwks.json"
PORT=4000
CORS_ORIGIN="http://localhost:3000"
GEMINI_API_KEY=""
GEMINI_MODEL="gemini-flash-lite-latest"
```

### Development & Build Scripts
```bash
# Install dependencies (frontend & backend)
npm install
npm --prefix backend install

# Database push & initial seed
npm --prefix backend run db:generate
npm --prefix backend run db:push
npm --prefix backend run db:seed
npm --prefix backend run bootstrap:admin   # optional: promote/create admin user

# Run backend (:4000) and frontend (:3000) together
npm run dev:all

# Typecheck, lint & production builds
npm --prefix backend run typecheck && npm --prefix backend run build
npm run typecheck && npm run lint && npm run build
```
# GiftLK
