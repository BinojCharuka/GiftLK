import "dotenv/config";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function main() {
  // 1. Enforce non-negative stock quantity at PostgreSQL level (idempotent)
  await prisma.$executeRawUnsafe(`
    DO $$
    BEGIN
      IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'Product_stockQuantity_nonnegative'
      ) THEN
        ALTER TABLE "Product"
        ADD CONSTRAINT "Product_stockQuantity_nonnegative"
        CHECK ("stockQuantity" >= 0);
      END IF;
    END $$;
  `);

  // 2. Link existing seeded individual item Products to matching BuilderItem records
  //    without deleting or breaking any existing CustomBox references.
  const seededLinks: Array<{
    builderItemId: string;
    productId: string;
    builderCategory: "Toys" | "Watches";
  }> = [
    {
      builderItemId: "item-teddy-20cm",
      productId: "prod-teddy-20cm",
      builderCategory: "Toys",
    },
    {
      builderItemId: "item-rose-bracelet",
      productId: "prod-rose-gold-bracelet",
      builderCategory: "Watches",
    },
  ];

  for (const link of seededLinks) {
    const [item, product] = await Promise.all([
      prisma.builderItem.findUnique({ where: { id: link.builderItemId } }),
      prisma.product.findUnique({ where: { id: link.productId } }),
    ]);
    if (item && product) {
      await prisma.product.update({
        where: { id: product.id },
        data: { builderCategory: product.builderCategory ?? link.builderCategory },
      });
      if (!item.productId) {
        await prisma.builderItem.update({
          where: { id: item.id },
          data: {
            productId: product.id,
            name: product.title,
            price: product.price,
            image: product.image,
            pastelBg: product.pastelBg,
          },
        });
      }
    }
  }

  console.log("Inventory constraint and seeded BuilderItem links applied cleanly.");
}

main()
  .catch((err) => {
    console.error("migrate-inventory failed:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
