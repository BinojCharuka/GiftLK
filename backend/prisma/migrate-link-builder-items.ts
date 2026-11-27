/**
 * migrate-link-builder-items.ts
 *
 * Links the 4 remaining standalone BuilderItem records to Product records.
 * Each of these items was seeded before the Product ↔ BuilderItem 1:1 link existed.
 * This script is fully IDEMPOTENT — safe to re-run any number of times.
 *
 * Items linked:
 *   item-dairy-choco   → prod-dairy-choco-set   (new Product)
 *   item-greeting-card → prod-greeting-card      (new Product)
 *   item-mini-frame    → prod-mini-photo-frame   (new Product)
 *   item-scented-candle→ prod-scented-candle     (new Product)
 *
 * Stock NOTE:
 *   stockQuantity = 15 is a PLACEHOLDER. Actual inventory is unknown.
 *   Sellers must update this via Seller Studio before relying on stock enforcement.
 *   isAvailable = true lets items appear on storefront and in the builder.
 */
import "dotenv/config";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

const SHOP_ID = "shop-bloombox";
const SHOP_NAME = "Bloombox";
const DISTRICT = "Colombo";

const ITEMS_TO_LINK = [
  {
    builderId: "item-dairy-choco",
    productId: "prod-dairy-choco-set",
    slug: "dairy-chocolate-set-bloombox",
    title: "Dairy Chocolate Set",
    type: "item" as const,
    builderCategory: "Chocolates" as const,
    price: 600,
    summary: "Handcrafted Sri Lankan milk and dark chocolates",
    description:
      "A curated selection of handcrafted Sri Lankan milk and dark chocolates — perfect as a standalone gift or as a builder add-on.",
    categories: ["Birthday", "Anniversary"],
    image: "/images/products/dairy-chocolate-set.jpg",
    pastelBg: "#FBE3B5",
  },
  {
    builderId: "item-greeting-card",
    productId: "prod-greeting-card",
    slug: "greeting-card-bloombox",
    title: "Greeting Card",
    type: "item" as const,
    builderCategory: "Cards" as const,
    price: 250,
    summary: "Personalised thick-cotton greeting card",
    description:
      "A thick-cotton greeting card — personalise with your own message for any occasion.",
    categories: ["Birthday", "Anniversary", "Valentine"],
    image: "/images/products/greeting-card.jpg",
    pastelBg: "#F9CAD4",
  },
  {
    builderId: "item-mini-frame",
    productId: "prod-mini-photo-frame",
    slug: "mini-photo-frame-bloombox",
    title: "Mini Photo Frame",
    type: "item" as const,
    builderCategory: "Cards" as const,
    price: 1100,
    summary: "Brushed brass mini photo frame",
    description:
      "A brushed brass mini photo frame — a timeless keepsake for any occasion.",
    categories: ["Birthday", "Anniversary"],
    image: "/images/products/mini-photo-frame.jpg",
    pastelBg: "#FBE3B5",
  },
  {
    builderId: "item-scented-candle",
    productId: "prod-scented-candle",
    slug: "scented-candle-bloombox",
    title: "Scented Candle",
    type: "item" as const,
    builderCategory: "Chocolates" as const, // "Chocolates" maps to this shelf in the builder
    price: 900,
    summary: "Hand-poured soy scented candle",
    description:
      "A hand-poured soy scented candle — calming and aromatic, ideal for self-care or celebration.",
    categories: ["Birthday", "Anniversary"],
    image: "/images/products/scented-candle.jpg",
    pastelBg: "#D9E8D5",
  },
];

async function main() {
  for (const item of ITEMS_TO_LINK) {
    const builderItem = await prisma.builderItem.findUnique({
      where: { id: item.builderId },
    });
    if (!builderItem) {
      console.warn(`BuilderItem ${item.builderId} not found — skipping.`);
      continue;
    }
    if (builderItem.productId) {
      console.log(
        `BuilderItem ${item.builderId} already linked to ${builderItem.productId} — skipping.`
      );
      continue;
    }

    // Upsert the Product (create if absent, skip if already exists)
    await prisma.product.upsert({
      where: { id: item.productId },
      update: {}, // Do not overwrite any manually-updated product fields
      create: {
        id: item.productId,
        slug: item.slug,
        title: item.title,
        type: item.type,
        builderCategory: item.builderCategory,
        shopId: SHOP_ID,
        shopName: SHOP_NAME,
        district: DISTRICT,
        price: item.price,
        // PLACEHOLDER: 15 is a default, NOT a verified physical stock count.
        // Sellers must update this via Seller Studio.
        stockQuantity: 15,
        isAvailable: true,
        summary: item.summary,
        description: item.description,
        categories: item.categories,
        image: item.image,
        gallery: [item.image],
        pastelBg: item.pastelBg,
        isNewArrival: false,
        deliveryFee: 350,
        codAvailable: true,
      },
    });

    // Link the BuilderItem to its authoritative Product record
    await prisma.builderItem.update({
      where: { id: item.builderId },
      data: {
        productId: item.productId,
        // Keep name/price/image authoritative from Product (sync at read time)
        name: item.title,
        price: item.price,
        image: item.image,
        pastelBg: item.pastelBg,
      },
    });

    console.log(`✓ Linked ${item.builderId} → ${item.productId} (${item.title})`);
  }

  // Sync Shop.itemCount for shop-bloombox to reflect all active products
  const activeCount = await prisma.product.count({
    where: { shopId: SHOP_ID, isAvailable: true },
  });
  await prisma.shop.update({
    where: { id: SHOP_ID },
    data: { itemCount: activeCount },
  });

  console.log(`✓ shop-bloombox itemCount updated to ${activeCount}`);
  console.log("BuilderItem → Product linking complete.");
}

main()
  .catch((err) => {
    console.error("migrate-link-builder-items failed:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
