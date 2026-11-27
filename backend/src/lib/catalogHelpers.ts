import type { Prisma } from "@prisma/client";
import { z } from "zod";

export const BUILDER_CATEGORIES = [
  "Chocolates",
  "Toys",
  "Watches",
  "Cards",
] as const;

export type BuilderCategoryType = (typeof BUILDER_CATEGORIES)[number];

export const imageRefSchema = z
  .string()
  .trim()
  .min(1, "Image URL is required.")
  .max(500)
  .refine(
    (v) => v.startsWith("/") || /^https?:\/\/.+/i.test(v),
    "Image must be a local /images path or an http(s):// URL."
  );

export const productVariantSchema = z.object({
  id: z.string().trim().min(1, "Variant ID required").max(40),
  label: z.string().trim().min(1, "Variant label required").max(40),
  image: imageRefSchema,
  swatchHex: z
    .string()
    .trim()
    .regex(
      /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/,
      "Variant swatch must be a hex color such as #F9CAD4."
    ),
});

const hexBgSchema = z
  .string()
  .trim()
  .regex(/^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/, "Invalid pastel background hex.");

export const sellerProductCreateSchema = z.object({
  title: z.string().trim().min(2, "Product title must be at least 2 characters.").max(120),
  type: z.enum(["box", "item"]).default("box"),
  price: z
    .number()
    .int("Price must be a whole LKR amount.")
    .min(100, "Price must be at least LKR 100.")
    .max(1_000_000, "Price cannot exceed LKR 1,000,000."),
  stockQuantity: z
    .number()
    .int("Stock quantity must be a whole number.")
    .min(0, "Stock quantity cannot be negative.")
    .max(100_000)
    .default(10),
  isAvailable: z.boolean().default(true),
  builderCategory: z.enum(BUILDER_CATEGORIES).nullable().optional(),
  summary: z.string().trim().min(2, "Summary is required.").max(240),
  description: z.string().trim().min(2, "Description is required.").max(2000),
  categories: z.array(z.string().trim().min(1).max(40)).min(1).max(6),
  image: imageRefSchema,
  gallery: z.array(imageRefSchema).min(1).max(8).optional(),
  pastelBg: hexBgSchema.default("#F9CAD4"),
  variants: z.array(productVariantSchema).max(12).nullable().optional(),
  deliveryFee: z.number().int().min(0).max(10_000).optional(),
  codAvailable: z.boolean().optional(),
});

export const productUpdateSchema = z
  .object({
    title: z.string().trim().min(2).max(120).optional(),
    type: z.enum(["box", "item"]).optional(),
    price: z.number().int().min(100).max(1_000_000).optional(),
    stockQuantity: z.number().int().min(0).max(100_000).optional(),
    isAvailable: z.boolean().optional(),
    builderCategory: z.enum(BUILDER_CATEGORIES).nullable().optional(),
    summary: z.string().trim().min(2).max(240).optional(),
    description: z.string().trim().min(2).max(2000).optional(),
    categories: z.array(z.string().trim().min(1).max(40)).min(1).max(6).optional(),
    image: imageRefSchema.optional(),
    gallery: z.array(imageRefSchema).min(1).max(8).optional(),
    pastelBg: hexBgSchema.optional(),
    variants: z.array(productVariantSchema).max(12).nullable().optional(),
    deliveryFee: z.number().int().min(0).max(10_000).optional(),
    codAvailable: z.boolean().optional(),
  })
  .refine(
    (payload) => Object.keys(payload).length > 0,
    "At least one field must be provided for update."
  );

export function inferBuilderCategory(
  categories: string[],
  explicit?: string | null
): BuilderCategoryType {
  if (
    explicit &&
    (BUILDER_CATEGORIES as readonly string[]).includes(explicit)
  ) {
    return explicit as BuilderCategoryType;
  }
  const joined = categories.join(" ").toLowerCase();
  if (joined.includes("choco") || joined.includes("sweet")) return "Chocolates";
  if (joined.includes("watch") || joined.includes("bracelet") || joined.includes("jewel")) {
    return "Watches";
  }
  if (joined.includes("kid") || joined.includes("toy") || joined.includes("plush")) {
    return "Toys";
  }
  return "Cards";
}

export function serializeProduct<
  T extends {
    variantsJson: unknown;
    stockQuantity: number;
    isAvailable: boolean;
    builderCategory?: string | null;
  },
>(product: T) {
  return {
    ...product,
    variants: product.variantsJson ?? undefined,
    inStock: product.isAvailable && product.stockQuantity > 0,
    builderCategory: product.builderCategory ?? null,
  };
}

export async function syncBuilderItemForProduct(
  tx: Prisma.TransactionClient,
  product: {
    id: string;
    shopId: string;
    title: string;
    type: string;
    price: number;
    categories: string[];
    builderCategory: string | null;
    image: string;
    pastelBg: string;
  }
) {
  if (product.type !== "item") {
    await tx.builderItem.deleteMany({
      where: { productId: product.id },
    });
    return;
  }

  const category = inferBuilderCategory(
    product.categories,
    product.builderCategory
  );

  await tx.builderItem.upsert({
    where: { productId: product.id },
    update: {
      shopId: product.shopId,
      name: product.title,
      price: product.price,
      category,
      image: product.image,
      pastelBg: product.pastelBg,
    },
    create: {
      productId: product.id,
      shopId: product.shopId,
      name: product.title,
      price: product.price,
      category,
      image: product.image,
      pastelBg: product.pastelBg,
    },
  });
}

export async function syncShopItemCount(
  tx: Prisma.TransactionClient,
  shopId: string
) {
  const activeCount = await tx.product.count({
    where: { shopId, isAvailable: true },
  });
  await tx.shop.update({
    where: { id: shopId },
    data: { itemCount: activeCount },
  });
}

export function resolvePublicBuilderItems<
  T extends {
    id: string;
    shopId: string;
    productId: string | null;
    name: string;
    price: number;
    category: string;
    image: string;
    pastelBg: string;
    shop?: { status: string } | null;
    product?: {
      id: string;
      shopId: string;
      title: string;
      type: string;
      price: number;
      image: string;
      pastelBg: string;
      stockQuantity: number;
      isAvailable: boolean;
      builderCategory: string | null;
      categories: string[];
    } | null;
  },
>(rows: T[]) {
  return rows
    .filter((row) => {
      if (row.shop && row.shop.status !== "ACTIVE") return false;
      if (!row.product) return true; // Legacy seeded builder items without a Product link
      return (
        row.product.type === "item" &&
        row.product.isAvailable &&
        row.product.stockQuantity > 0
      );
    })
    .map((row) => {
      if (row.product) {
        return {
          id: row.id,
          productId: row.product.id,
          shopId: row.product.shopId,
          name: row.product.title,
          price: row.product.price,
          category: inferBuilderCategory(
            row.product.categories,
            row.product.builderCategory ?? row.category
          ),
          image: row.product.image,
          pastelBg: row.product.pastelBg,
          stockQuantity: row.product.stockQuantity,
          isAvailable: true,
        };
      }
      return {
        id: row.id,
        productId: null,
        shopId: row.shopId,
        name: row.name,
        price: row.price,
        category: row.category,
        image: row.image,
        pastelBg: row.pastelBg,
        isAvailable: true,
      };
    });
}
