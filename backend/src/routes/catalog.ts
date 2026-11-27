import { Prisma } from "@prisma/client";
import { Router } from "express";
import { z } from "zod";import {
  invalidateCatalogCache,
  invalidateUserBootstrapCache,
} from "../lib/cache";
import {
  productUpdateSchema,
  serializeProduct,
  syncBuilderItemForProduct,
  syncShopItemCount,
} from "../lib/catalogHelpers";
import { formatSriLankaPhoneDisplay } from "../lib/phone";
import { prisma } from "../lib/prisma";
import { loadPublicCatalog } from "./bootstrap";
import {
  requireActiveAccount,
  requireAuth,
  requireCustomer,
  type AuthenticatedRequest,
} from "../middleware/auth";

export const catalogRouter = Router();

// Public product browsing (reuses cached public catalog)
catalogRouter.get("/products", async (_req, res, next) => {
  try {
    const { products } = await loadPublicCatalog();
    res.json({
      products,
    });
  } catch (err) {
    next(err);
  }
});

// Server-side product search with filtering, sorting, and pagination
// Does NOT use the cache — performs a fresh Prisma query so filters apply server-side.
const searchQuerySchema = z.object({
  q: z.string().max(200).optional(),
  type: z.enum(["box", "item", "all"]).default("all"),
  categories: z
    .string()
    .optional()
    .transform((v) => (v ? v.split(",").map((s) => s.trim()).filter(Boolean) : [])),
  district: z.string().max(100).optional(),
  shopId: z.string().max(100).optional(),
  minPrice: z.coerce.number().int().min(0).optional(),
  maxPrice: z.coerce.number().int().min(0).optional(),
  minFourStars: z
    .string()
    .optional()
    .transform((v) => v === "true"),
  sort: z.enum(["newest", "price-asc", "price-desc", "rating"]).default("newest"),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

catalogRouter.get("/products/search", async (req, res, next) => {
  try {
    const parsed = searchQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      res.status(400).json({ error: "Invalid query parameters", details: parsed.error.flatten() });
      return;
    }

    const { q, type, categories, district, shopId, minPrice, maxPrice, minFourStars, sort, page, limit } =
      parsed.data;

    const where: Prisma.ProductWhereInput = {
      isAvailable: true,
      shop: { status: "ACTIVE" },
    };

    // Type filter
    if (type !== "all") {
      where.type = type;
    }

    // Full-text search across title and summary
    if (q && q.trim().length > 0) {
      const term = q.trim();
      where.OR = [
        { title: { contains: term, mode: "insensitive" } },
        { summary: { contains: term, mode: "insensitive" } },
        { shopName: { contains: term, mode: "insensitive" } },
      ];
    }

    // Category/occasion multi-select filter
    if (categories.length > 0) {
      where.categories = { hasSome: categories };
    }

    // District filter
    if (district && district.trim().length > 0) {
      where.district = { equals: district.trim(), mode: "insensitive" };
    }

    // Shop filter
    if (shopId && shopId.trim().length > 0) {
      where.shopId = shopId.trim();
    }

    // Price range filter
    if (minPrice !== undefined || maxPrice !== undefined) {
      where.price = {};
      if (minPrice !== undefined) where.price.gte = minPrice;
      if (maxPrice !== undefined) where.price.lte = maxPrice;
    }

    // 4-star minimum filter
    if (minFourStars) {
      where.rating = { gte: 4.0 };
    }

    // Sorting
    let orderBy: Prisma.ProductOrderByWithRelationInput | Prisma.ProductOrderByWithRelationInput[];
    if (sort === "price-asc") {
      orderBy = { price: "asc" };
    } else if (sort === "price-desc") {
      orderBy = { price: "desc" };
    } else if (sort === "rating") {
      // Note: "popularity" is not a separate metric — rating is used as the best proxy.
      orderBy = [{ rating: "desc" }, { reviewCount: "desc" }];
    } else {
      orderBy = { createdAt: "desc" };
    }

    const skip = (page - 1) * limit;

    // Single DB round-trip via Promise.all
    const [rawProducts, total] = await Promise.all([
      prisma.product.findMany({
        where,
        orderBy,
        skip,
        take: limit,
        include: { reviews: true },
      }),
      prisma.product.count({ where }),
    ]);

    const products = rawProducts.map((p) => serializeProduct(p));

    const totalPages = Math.max(1, Math.ceil(total / limit));

    res.json({
      products,
      total,
      page,
      totalPages,
      limit,
    });
  } catch (err) {
    next(err);
  }
});

catalogRouter.get("/products/:id", async (req, res, next) => {
  try {
    const product = await prisma.product.findUnique({
      where: { id: String(req.params.id) },
      include: {
        reviews: true,
        shop: { select: { status: true } },
      },
    });
    if (!product || product.shop.status !== "ACTIVE") {
      res.status(404).json({ error: "Product not found" });
      return;
    }
    const { shop: _shop, ...productData } = product;
    void _shop;
    res.json({
      product: serializeProduct(productData),
    });
  } catch (err) {
    next(err);
  }
});

// Submit a product review (authenticated active customer)
catalogRouter.post(
  "/products/:id/reviews",
  requireAuth,
  requireActiveAccount,
  requireCustomer,
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const productId = String(req.params.id);
      const body = z
        .object({
          rating: z.number().int().min(1).max(5),
          comment: z.string().trim().min(3).max(600),
        })
        .parse(req.body);

      const product = await prisma.product.findUnique({
        where: { id: productId },
        include: { shop: { select: { status: true } } },
      });
      if (!product || product.shop.status !== "ACTIVE") {
        res.status(404).json({ error: "Product not found" });
        return;
      }

      const author = req.dbUser!.name;
      const result = await prisma.$transaction(async (tx) => {
        const review = await tx.review.create({
          data: {
            productId,
            author,
            rating: body.rating,
            comment: body.comment,
          },
        });

        const agg = await tx.review.aggregate({
          where: { productId },
          _avg: { rating: true },
          _count: { id: true },
        });
        const nextCount = agg._count.id;
        const nextRating = Number((agg._avg.rating ?? body.rating).toFixed(1));

        await tx.product.update({
          where: { id: productId },
          data: {
            rating: nextRating,
            reviewCount: nextCount,
          },
        });

        return { review, rating: nextRating, reviewCount: nextCount };
      });

      invalidateCatalogCache();
      res.status(201).json(result);
    } catch (err) {
      next(err);
    }
  }
);

// Product updates/deletes via /api/products/:id enforce owning seller or ADMIN
catalogRouter.patch(
  "/products/:id",
  requireAuth,
  requireActiveAccount,
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const product = await prisma.product.findUnique({
        where: { id: String(req.params.id) },
        include: { shop: true },
      });
      if (!product) {
        res.status(404).json({ error: "Product not found" });
        return;
      }

      const user = req.dbUser!;
      const isOwner =
        user.role === "SELLER" && product.shop.ownerId === user.id;
      if (user.role !== "ADMIN" && !isOwner) {
        res.status(403).json({ error: "Forbidden: you do not own this product" });
        return;
      }
      if (user.role !== "ADMIN" && product.shop.status !== "ACTIVE") {
        res.status(403).json({
          error: "Your shop is currently suspended. Contact GiftLK support.",
          code: "SHOP_SUSPENDED",
        });
        return;
      }

      const body = productUpdateSchema.parse(req.body);
      const nextType = body.type ?? product.type;

      const updated = await prisma.$transaction(
        async (tx) => {
          const saved = await tx.product.update({
            where: { id: product.id },
            data: {
              ...(body.title !== undefined ? { title: body.title } : {}),
              ...(body.type !== undefined ? { type: body.type } : {}),
              ...(body.price !== undefined ? { price: body.price } : {}),
              ...(body.stockQuantity !== undefined
                ? { stockQuantity: body.stockQuantity }
                : {}),
              ...(body.isAvailable !== undefined
                ? { isAvailable: body.isAvailable }
                : {}),
              ...(nextType !== "item"
                ? { builderCategory: null }
                : body.builderCategory !== undefined
                ? { builderCategory: body.builderCategory }
                : {}),
              ...(body.summary !== undefined ? { summary: body.summary } : {}),
              ...(body.description !== undefined
                ? { description: body.description }
                : {}),
              ...(body.categories !== undefined
                ? { categories: body.categories }
                : {}),
              ...(body.image !== undefined
                ? {
                    image: body.image,
                    gallery: body.gallery ?? [body.image],
                  }
                : body.gallery !== undefined
                ? { gallery: body.gallery }
                : {}),
              ...(body.pastelBg !== undefined ? { pastelBg: body.pastelBg } : {}),
              ...(body.deliveryFee !== undefined
                ? { deliveryFee: body.deliveryFee }
                : {}),
              ...(body.codAvailable !== undefined
                ? { codAvailable: body.codAvailable }
                : {}),
              ...(body.variants !== undefined
                ? {
                    variantsJson:
                      body.variants && body.variants.length > 0
                        ? (body.variants as Prisma.InputJsonValue)
                        : Prisma.DbNull,
                  }
                : {}),
            },
            include: { reviews: true },
          });

          await syncBuilderItemForProduct(tx, saved);
          await syncShopItemCount(tx, product.shopId);
          return saved;
        },
        { maxWait: 10000, timeout: 20000 }
      );

      invalidateCatalogCache();
      if (product.shop.ownerId) {
        invalidateUserBootstrapCache(product.shop.ownerId);
      }
      if (user.id !== product.shop.ownerId) {
        invalidateUserBootstrapCache(user.id);
      }
      res.json({ product: serializeProduct(updated) });
    } catch (err) {
      next(err);
    }
  }
);

catalogRouter.delete(
  "/products/:id",
  requireAuth,
  requireActiveAccount,
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const product = await prisma.product.findUnique({
        where: { id: String(req.params.id) },
        include: { shop: true },
      });
      if (!product) {
        res.status(404).json({ error: "Product not found" });
        return;
      }

      const user = req.dbUser!;
      const isOwner =
        user.role === "SELLER" && product.shop.ownerId === user.id;
      if (user.role !== "ADMIN" && !isOwner) {
        res.status(403).json({ error: "Forbidden: you do not own this product" });
        return;
      }
      if (user.role !== "ADMIN" && product.shop.status !== "ACTIVE") {
        res.status(403).json({
          error: "Your shop is currently suspended. Contact GiftLK support.",
          code: "SHOP_SUSPENDED",
        });
        return;
      }

      await prisma.$transaction(
        async (tx) => {
          await tx.product.delete({ where: { id: product.id } });
          await syncShopItemCount(tx, product.shopId);
        },
        { maxWait: 10000, timeout: 20000 }
      );
      invalidateCatalogCache();
      if (product.shop.ownerId) {
        invalidateUserBootstrapCache(product.shop.ownerId);
      }
      if (user.id !== product.shop.ownerId) {
        invalidateUserBootstrapCache(user.id);
      }
      res.json({ ok: true });
    } catch (err) {
      next(err);
    }
  }
);

catalogRouter.post("/stories/:storyId/viewed", async (req, res, next) => {
  try {
    await prisma.shopStory.update({
      where: { id: req.params.storyId },
      data: { viewed: true },
    });
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

catalogRouter.post(
  "/wishlist/toggle",
  requireAuth,
  requireActiveAccount,
  requireCustomer,
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const userId = req.dbUser!.id;
      const { productId } = z
        .object({ productId: z.string().min(1) })
        .parse(req.body);

      const existing = await prisma.wishlistItem.findUnique({
        where: { userId_productId: { userId, productId } },
      });

      if (existing) {
        await prisma.wishlistItem.delete({
          where: { userId_productId: { userId, productId } },
        });
        invalidateUserBootstrapCache(userId);
        res.json({ wishlisted: false });
        return;
      }

      await prisma.wishlistItem.create({ data: { userId, productId } });
      invalidateUserBootstrapCache(userId);
      res.json({ wishlisted: true });
    } catch (err) {
      next(err);
    }
  }
);

catalogRouter.post(
  "/shops/follow-toggle",
  requireAuth,
  requireActiveAccount,
  requireCustomer,
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const userId = req.dbUser!.id;
      const { shopId } = z.object({ shopId: z.string().min(1) }).parse(req.body);

      const existing = await prisma.shopFollow.findUnique({
        where: { userId_shopId: { userId, shopId } },
      });

      if (existing) {
        await prisma.$transaction([
          prisma.shopFollow.delete({
            where: { userId_shopId: { userId, shopId } },
          }),
          prisma.shop.update({
            where: { id: shopId },
            data: { followersCount: { decrement: 1 } },
          }),
        ]);
        invalidateCatalogCache();
        invalidateUserBootstrapCache(userId);
        res.json({ following: false });
        return;
      }

      await prisma.$transaction([
        prisma.shopFollow.create({ data: { userId, shopId } }),
        prisma.shop.update({
          where: { id: shopId },
          data: { followersCount: { increment: 1 } },
        }),
      ]);
      invalidateCatalogCache();
      invalidateUserBootstrapCache(userId);
      res.json({ following: true });
    } catch (err) {
      next(err);
    }
  }
);

catalogRouter.post(
  "/custom-boxes",
  requireAuth,
  requireActiveAccount,
  requireCustomer,
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const userId = req.dbUser!.id;
      const body = z
        .object({
          shopId: z.string().min(1),
          shopName: z.string().min(1),
          sizeId: z.enum(["small", "medium", "large"]),
          itemIds: z.array(z.string()),
          ribbonColor: z.enum(["Crimson", "Blush", "Gold", "Sage"]),
          cardMessage: z.string(),
        })
        .parse(req.body);

      const created = await prisma.customBox.create({
        data: {
          userId,
          shopId: body.shopId,
          shopName: body.shopName,
          sizeId: body.sizeId,
          itemIds: body.itemIds,
          ribbonColor: body.ribbonColor,
          cardMessage: body.cardMessage,
        },
      });
      invalidateUserBootstrapCache(userId);
      res.status(201).json({ customBox: created });
    } catch (err) {
      next(err);
    }
  }
);

catalogRouter.post(
  "/addresses",
  requireAuth,
  requireActiveAccount,
  requireCustomer,
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const userId = req.dbUser!.id;
      const body = z
        .object({
          label: z.string().min(1),
          recipient: z.string().min(1),
          phone: z.string().min(5),
          street: z.string().min(1),
          city: z.string().min(1),
          district: z.string().min(1),
          isDefault: z.boolean().default(false),
        })
        .parse(req.body);

      if (body.isDefault) {
        await prisma.savedAddress.updateMany({
          where: { userId },
          data: { isDefault: false },
        });
      }

      const formattedPhone =
        formatSriLankaPhoneDisplay(body.phone) || body.phone.trim();

      const address = await prisma.savedAddress.create({
        data: { ...body, phone: formattedPhone, userId },
      });
      invalidateUserBootstrapCache(userId);
      res.status(201).json({ address });
    } catch (err) {
      next(err);
    }
  }
);

catalogRouter.patch(
  "/addresses/:id/default",
  requireAuth,
  requireActiveAccount,
  requireCustomer,
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const userId = req.dbUser!.id;
      const address = await prisma.savedAddress.findUnique({
        where: { id: String(req.params.id) },
      });
      if (!address) {
        res.status(404).json({ error: "Address not found" });
        return;
      }
      if (address.userId !== userId) {
        res.status(403).json({ error: "Forbidden: address belongs to another user" });
        return;
      }

      await prisma.$transaction([
        prisma.savedAddress.updateMany({
          where: { userId },
          data: { isDefault: false },
        }),
        prisma.savedAddress.update({
          where: { id: address.id },
          data: { isDefault: true },
        }),
      ]);
      invalidateUserBootstrapCache(userId);
      res.json({ ok: true });
    } catch (err) {
      next(err);
    }
  }
);
