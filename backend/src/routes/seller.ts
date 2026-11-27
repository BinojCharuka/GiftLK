import { Prisma } from "@prisma/client";
import { Router, type Response } from "express";
import { z } from "zod";
import {
  invalidateCatalogCache,
  invalidateUserBootstrapCache,
} from "../lib/cache";
import {
  productUpdateSchema,
  sellerProductCreateSchema,
  serializeProduct,
  syncBuilderItemForProduct,
  syncShopItemCount,
} from "../lib/catalogHelpers";
import { prisma } from "../lib/prisma";
import {
  requireActiveAccount,
  requireAuth,
  requireSeller,
  type AuthenticatedRequest,
} from "../middleware/auth";

export const sellerRouter = Router();

sellerRouter.use(requireAuth, requireActiveAccount, requireSeller);

async function getOwnedShop(userId: string) {
  return prisma.shop.findFirst({
    where: { ownerId: userId },
  });
}

async function requireOwnedActiveShop(userId: string, res: Response) {
  const shop = await getOwnedShop(userId);
  if (!shop) {
    res.status(404).json({
      error: "Seller shop not found",
      code: "SHOP_NOT_FOUND",
    });
    return null;
  }
  if (shop.status !== "ACTIVE") {
    res.status(403).json({
      error: "Your shop is currently suspended. Contact GiftLK support.",
      code: "SHOP_SUSPENDED",
    });
    return null;
  }
  return shop;
}

sellerRouter.get("/overview", async (req: AuthenticatedRequest, res, next) => {
  try {
    const shop = await getOwnedShop(req.dbUser!.id);
    if (!shop) {
      res.status(404).json({
        error: "No shop is linked to your seller account yet. Contact support.",
      });
      return;
    }

    const [products, orders, story, conversations] = await Promise.all([
      prisma.product.findMany({
        where: { shopId: shop.id },
        include: { reviews: true },
        orderBy: { createdAt: "desc" },
      }),
      prisma.order.findMany({
        where: { shopId: shop.id },
        orderBy: { createdAt: "desc" },
      }),
      prisma.shopStory.findUnique({
        where: { shopId: shop.id },
        include: { slides: { orderBy: { createdAt: "desc" } } },
      }),
      prisma.conversation.findMany({
        where: { shopId: shop.id },
        include: { messages: { orderBy: { createdAt: "asc" } } },
        orderBy: { updatedAt: "desc" },
      }),
    ]);

    const totalRevenue = orders.reduce((sum, o) => sum + o.total, 0);
    const pendingOrdersCount = orders.filter(
      (o) => o.status === "Pending" || o.status === "Packed"
    ).length;
    const activeProductCount = products.filter((p) => p.isAvailable).length;
    const outOfStockCount = products.filter((p) => p.stockQuantity <= 0).length;

    res.json({
      shop,
      products: products.map(serializeProduct),
      orders: orders.map((o) => ({
        ...o,
        createdAt: o.createdAt.toISOString(),
      })),
      story,
      conversations,
      stats: {
        totalRevenue,
        totalOrders: orders.length,
        pendingOrdersCount,
        productCount: products.length,
        activeProductCount,
        outOfStockCount,
        followersCount: shop.followersCount,
      },
    });
  } catch (err) {
    next(err);
  }
});

sellerRouter.patch("/shop", async (req: AuthenticatedRequest, res, next) => {
  try {
    const shop = await requireOwnedActiveShop(req.dbUser!.id, res);
    if (!shop) return;

    const body = z
      .object({
        name: z.string().trim().min(2).max(80).optional(),
        tagline: z.string().trim().min(3).max(200).optional(),
        district: z.string().trim().min(2).max(40).optional(),
        deliveryFee: z.number().int().min(0).max(5000).optional(),
        codAvailable: z.boolean().optional(),
      })
      .parse(req.body);

    const updated = await prisma.shop.update({
      where: { id: shop.id },
      data: body,
    });

    if (body.name || body.district) {
      await prisma.product.updateMany({
        where: { shopId: shop.id },
        data: {
          ...(body.name ? { shopName: body.name } : {}),
          ...(body.district ? { district: body.district } : {}),
        },
      });
    }

    invalidateCatalogCache();
    invalidateUserBootstrapCache(req.dbUser!.id);
    res.json({ shop: updated });
  } catch (err) {
    next(err);
  }
});

sellerRouter.post("/products", async (req: AuthenticatedRequest, res, next) => {
  try {
    const shop = await requireOwnedActiveShop(req.dbUser!.id, res);
    if (!shop) return;

    const body = sellerProductCreateSchema.parse(req.body);

    const slug = `${body.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "") || "gift"}-${Date.now()}`;

    const product = await prisma.$transaction(
      async (tx) => {
        const gallery =
          body.gallery && body.gallery.length > 0 ? body.gallery : [body.image];
        const created = await tx.product.create({
          data: {
            title: body.title,
            type: body.type,
            price: body.price,
            stockQuantity: body.stockQuantity,
            isAvailable: body.isAvailable,
            builderCategory:
              body.type === "item" ? (body.builderCategory ?? null) : null,
            shopId: shop.id,
            shopName: shop.name,
            district: shop.district,
            summary: body.summary,
            description: body.description,
            categories: body.categories,
            image: body.image,
            gallery,
            pastelBg: body.pastelBg,
            variantsJson:
              body.variants && body.variants.length > 0
                ? (body.variants as Prisma.InputJsonValue)
                : undefined,
            deliveryFee: body.deliveryFee ?? shop.deliveryFee,
            codAvailable: body.codAvailable ?? shop.codAvailable,
            slug,
            rating: 5.0,
            reviewCount: 0,
            isNewArrival: true,
          },
          include: { reviews: true },
        });

        await syncBuilderItemForProduct(tx, created);
        await syncShopItemCount(tx, shop.id);

        return created;
      },
      { maxWait: 10000, timeout: 20000 }
    );

    invalidateCatalogCache();
    invalidateUserBootstrapCache(req.dbUser!.id);
    res.status(201).json({ product: serializeProduct(product) });
  } catch (err) {
    next(err);
  }
});

sellerRouter.patch(
  "/products/:id",
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const shop = await requireOwnedActiveShop(req.dbUser!.id, res);
      if (!shop) return;

      const product = await prisma.product.findUnique({
        where: { id: String(req.params.id) },
      });
      if (!product) {
        res.status(404).json({ error: "Product not found" });
        return;
      }
      if (product.shopId !== shop.id) {
        res
          .status(403)
          .json({ error: "Forbidden: you can only edit your own shop products." });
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
          await syncShopItemCount(tx, shop.id);
          return saved;
        },
        { maxWait: 10000, timeout: 20000 }
      );

      invalidateCatalogCache();
      invalidateUserBootstrapCache(req.dbUser!.id);
      res.json({ product: serializeProduct(updated) });
    } catch (err) {
      next(err);
    }
  }
);

sellerRouter.delete(
  "/products/:id",
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const shop = await requireOwnedActiveShop(req.dbUser!.id, res);
      if (!shop) return;

      const product = await prisma.product.findUnique({
        where: { id: String(req.params.id) },
      });
      if (!product) {
        res.status(404).json({ error: "Product not found" });
        return;
      }
      if (product.shopId !== shop.id) {
        res
          .status(403)
          .json({ error: "Forbidden: you can only delete your own products." });
        return;
      }

      await prisma.$transaction(
        async (tx) => {
          await tx.product.delete({ where: { id: product.id } });
          await syncShopItemCount(tx, shop.id);
        },
        { maxWait: 10000, timeout: 20000 }
      );

      invalidateCatalogCache();
      invalidateUserBootstrapCache(req.dbUser!.id);
      res.json({ ok: true });
    } catch (err) {
      next(err);
    }
  }
);

sellerRouter.patch(
  "/orders/:id/status",
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const shop = await requireOwnedActiveShop(req.dbUser!.id, res);
      if (!shop) return;

      const { status } = z
        .object({
          status: z.enum(["Pending", "Packed", "Shipped", "Delivered"]),
        })
        .parse(req.body);

      const order = await prisma.order.findUnique({
        where: { id: String(req.params.id) },
      });
      if (!order) {
        res.status(404).json({ error: "Order not found" });
        return;
      }
      if (order.shopId !== shop.id) {
        res
          .status(403)
          .json({ error: "Forbidden: order belongs to another shop." });
        return;
      }

      const updated = await prisma.order.update({
        where: { id: order.id },
        data: {
          status,
          subtitle: `Order #${order.orderNumber} · ${status}`,
        },
      });
      res.json({
        order: {
          ...updated,
          createdAt: updated.createdAt.toISOString(),
        },
      });
    } catch (err) {
      next(err);
    }
  }
);

sellerRouter.post(
  "/stories/slides",
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const shop = await requireOwnedActiveShop(req.dbUser!.id, res);
      if (!shop) return;

      const body = z
        .object({
          image: z.string().min(1),
          caption: z.string().trim().min(1).max(240),
          ctaLabel: z.string().trim().min(1).max(60).optional(),
          ctaHref: z.string().trim().min(1).max(200).optional(),
        })
        .parse(req.body);

      let story = await prisma.shopStory.findUnique({
        where: { shopId: shop.id },
      });

      if (!story) {
        story = await prisma.shopStory.create({
          data: {
            shopId: shop.id,
            shopName: shop.name,
            initials: shop.initials,
            pastelBg: shop.pastelBg,
            viewed: false,
          },
        });
      }

      const slide = await prisma.storySlide.create({
        data: {
          storyId: story.id,
          image: body.image,
          caption: body.caption,
          ctaLabel: body.ctaLabel || `Explore ${shop.name}`,
          ctaHref: body.ctaHref || `/explore?shop=${encodeURIComponent(shop.name)}`,
          postedAt: "Just now",
        },
      });

      await prisma.shopStory.update({
        where: { id: story.id },
        data: { viewed: false },
      });

      invalidateCatalogCache();
      res.status(201).json({ slide });
    } catch (err) {
      next(err);
    }
  }
);
