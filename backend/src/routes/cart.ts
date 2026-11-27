import { Router } from "express";
import { z } from "zod";
import { invalidateUserBootstrapCache } from "../lib/cache";
import { prisma } from "../lib/prisma";
import {
  requireActiveAccount,
  requireAuth,
  requireCustomer,
  type AuthenticatedRequest,
} from "../middleware/auth";

export const cartRouter = Router();

cartRouter.use(requireAuth, requireActiveAccount, requireCustomer);

cartRouter.get("/", async (req: AuthenticatedRequest, res, next) => {
  try {
    const items = await prisma.cartItem.findMany({
      where: { userId: req.dbUser!.id },
      orderBy: { createdAt: "asc" },
    });
    res.json({
      items: items.map((i) => ({
        id: i.id,
        kind: i.kind,
        productId: i.productId ?? undefined,
        title: i.title,
        subtitle: i.subtitle,
        shopId: i.shopId,
        shopName: i.shopName,
        price: i.price,
        quantity: i.quantity,
        image: i.image,
        pastelBg: i.pastelBg,
        variantLabel: i.variantLabel ?? undefined,
        cardMessage: i.cardMessage ?? undefined,
        customBox: i.customBoxJson ?? undefined,
      })),
    });
  } catch (err) {
    next(err);
  }
});

cartRouter.post("/items", async (req: AuthenticatedRequest, res, next) => {
  try {
    const userId = req.dbUser!.id;
    const body = z
      .object({
        kind: z.enum(["product", "custom-box"]).default("product"),
        productId: z.string().optional(),
        title: z.string().min(1).max(160),
        subtitle: z.string().max(240),
        shopId: z.string().min(1),
        shopName: z.string().min(1),
        price: z.number().int().min(1),
        quantity: z.number().int().min(1).max(50).default(1),
        image: z.string().min(1),
        pastelBg: z.string().min(1).default("#F9CAD4"),
        variantLabel: z.string().max(80).optional(),
        cardMessage: z.string().max(400).optional(),
        customBox: z.unknown().optional(),
      })
      .parse(req.body);

    // Authoritative backend catalog & stock validation (never trust client price/stock)
    let resolvedTitle = body.title;
    let resolvedShopId = body.shopId;
    let resolvedShopName = body.shopName;
    let resolvedPrice = body.price;
    let resolvedPastelBg = body.pastelBg;

    if (body.kind === "product") {
      if (!body.productId) {
        res.status(400).json({
          error: "Product ID is required.",
          code: "PRODUCT_ID_REQUIRED",
        });
        return;
      }

      const dbProduct = await prisma.product.findUnique({
        where: { id: body.productId },
        include: { shop: { select: { id: true, name: true, status: true } } },
      });

      if (
        !dbProduct ||
        !dbProduct.isAvailable ||
        dbProduct.shop.status !== "ACTIVE"
      ) {
        res.status(409).json({
          error: "This product is no longer available.",
          code: "PRODUCT_UNAVAILABLE",
        });
        return;
      }

      if (dbProduct.stockQuantity <= 0) {
        res.status(409).json({
          error: `${dbProduct.title} is currently out of stock.`,
          code: "OUT_OF_STOCK",
        });
        return;
      }

      resolvedTitle = dbProduct.title;
      resolvedShopId = dbProduct.shop.id;
      resolvedShopName = dbProduct.shop.name;
      resolvedPrice = dbProduct.price;
      resolvedPastelBg = dbProduct.pastelBg;

      const existingSameProductQty = await prisma.cartItem.aggregate({
        where: { userId, kind: "product", productId: dbProduct.id },
        _sum: { quantity: true },
      });
      const currentInCart = existingSameProductQty._sum.quantity ?? 0;
      if (currentInCart + body.quantity > dbProduct.stockQuantity) {
        res.status(409).json({
          error: `Only ${dbProduct.stockQuantity} unit(s) of ${dbProduct.title} are available in stock.`,
          code: "INSUFFICIENT_STOCK",
        });
        return;
      }
    }

    const existing = await prisma.cartItem.findFirst({
      where: {
        userId,
        kind: body.kind,
        productId: body.kind === "product" ? (body.productId ?? null) : null,
        title: resolvedTitle,
        variantLabel: body.variantLabel ?? null,
        cardMessage: body.cardMessage ?? null,
      },
    });

    const saved = existing
      ? await prisma.cartItem.update({
          where: { id: existing.id },
          data: {
            quantity: existing.quantity + body.quantity,
            price: resolvedPrice,
          },
        })
      : await prisma.cartItem.create({
          data: {
            userId,
            kind: body.kind,
            productId: body.productId ?? null,
            title: resolvedTitle,
            subtitle: body.subtitle,
            shopId: resolvedShopId,
            shopName: resolvedShopName,
            price: resolvedPrice,
            quantity: body.quantity,
            image: body.image,
            pastelBg: resolvedPastelBg,
            variantLabel: body.variantLabel ?? null,
            cardMessage: body.cardMessage ?? null,
            customBoxJson: body.customBox ? (body.customBox as object) : undefined,
          },
        });

    invalidateUserBootstrapCache(userId);
    res.status(201).json({
      item: {
        id: saved.id,
        kind: saved.kind,
        productId: saved.productId ?? undefined,
        title: saved.title,
        subtitle: saved.subtitle,
        shopId: saved.shopId,
        shopName: saved.shopName,
        price: saved.price,
        quantity: saved.quantity,
        image: saved.image,
        pastelBg: saved.pastelBg,
        variantLabel: saved.variantLabel ?? undefined,
        cardMessage: saved.cardMessage ?? undefined,
        customBox: saved.customBoxJson ?? undefined,
      },
    });
  } catch (err) {
    next(err);
  }
});

cartRouter.patch("/items/:id", async (req: AuthenticatedRequest, res, next) => {
  try {
    const id = String(req.params.id);
    const { delta } = z
      .object({ delta: z.number().int().min(-20).max(20) })
      .parse(req.body);

    const existing = await prisma.cartItem.findUnique({ where: { id } });
    if (!existing) {
      res.status(404).json({ error: "Cart item not found" });
      return;
    }
    if (existing.userId !== req.dbUser!.id) {
      res.status(403).json({ error: "Forbidden: cart item belongs to another user" });
      return;
    }

    const nextQty = existing.quantity + delta;
    if (nextQty <= 0) {
      await prisma.cartItem.delete({ where: { id } });
      invalidateUserBootstrapCache(req.dbUser!.id);
      res.json({ removed: true });
      return;
    }

    if (delta > 0 && existing.kind === "product") {
      if (!existing.productId) {
        res.status(409).json({
          error: "This item is no longer available in catalog.",
          code: "PRODUCT_UNAVAILABLE",
        });
        return;
      }
      const dbProduct = await prisma.product.findUnique({
        where: { id: existing.productId },
        include: { shop: { select: { status: true } } },
      });
      if (
        !dbProduct ||
        !dbProduct.isAvailable ||
        dbProduct.shop.status !== "ACTIVE"
      ) {
        res.status(409).json({
          error: "This product is no longer available.",
          code: "PRODUCT_UNAVAILABLE",
        });
        return;
      }
      if (nextQty > dbProduct.stockQuantity) {
        res.status(409).json({
          error: `Only ${dbProduct.stockQuantity} unit(s) available in stock.`,
          code: "INSUFFICIENT_STOCK",
        });
        return;
      }
    }

    const updated = await prisma.cartItem.update({
      where: { id },
      data: { quantity: nextQty },
    });
    invalidateUserBootstrapCache(req.dbUser!.id);
    res.json({ item: updated });
  } catch (err) {
    next(err);
  }
});

cartRouter.delete(
  "/items/:id",
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const id = String(req.params.id);
      const existing = await prisma.cartItem.findUnique({ where: { id } });
      if (!existing) {
        res.status(404).json({ error: "Cart item not found" });
        return;
      }
      if (existing.userId !== req.dbUser!.id) {
        res
          .status(403)
          .json({ error: "Forbidden: cart item belongs to another user" });
        return;
      }
      await prisma.cartItem.delete({ where: { id } });
      invalidateUserBootstrapCache(req.dbUser!.id);
      res.json({ ok: true });
    } catch (err) {
      next(err);
    }
  }
);

cartRouter.delete("/", async (req: AuthenticatedRequest, res, next) => {
  try {
    await prisma.cartItem.deleteMany({ where: { userId: req.dbUser!.id } });
    invalidateUserBootstrapCache(req.dbUser!.id);
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});
