import { Router } from "express";
import { z } from "zod";
import {
  invalidateCatalogCache,
  invalidateUserBootstrapCache,
} from "../lib/cache";
import { prisma } from "../lib/prisma";
import {
  requireActiveAccount,
  requireAuth,
  requireCustomer,
  type AuthenticatedRequest,
} from "../middleware/auth";

export const ordersRouter = Router();

ordersRouter.use(requireAuth, requireActiveAccount);

ordersRouter.get("/mine", async (req: AuthenticatedRequest, res, next) => {
  try {
    const orders = await prisma.order.findMany({
      where: { userId: req.dbUser!.id },
      orderBy: { createdAt: "desc" },
    });
    res.json({
      orders: orders.map((o) => ({
        ...o,
        createdAt: o.createdAt.toISOString(),
      })),
    });
  } catch (err) {
    next(err);
  }
});

ordersRouter.get("/:id", async (req: AuthenticatedRequest, res, next) => {
  try {
    const order = await prisma.order.findUnique({
      where: { id: String(req.params.id) },
      include: { shop: true },
    });
    if (!order) {
      res.status(404).json({ error: "Order not found" });
      return;
    }

    const user = req.dbUser!;
    const isBuyer = order.userId === user.id;
    const isSellerOwner =
      user.role === "SELLER" && order.shop.ownerId === user.id;
    if (!isBuyer && !isSellerOwner && user.role !== "ADMIN") {
      res.status(403).json({ error: "Forbidden: cannot access this order" });
      return;
    }

    res.json({
      order: {
        ...order,
        createdAt: order.createdAt.toISOString(),
      },
    });
  } catch (err) {
    next(err);
  }
});

ordersRouter.post(
  "/",
  requireCustomer,
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const userId = req.dbUser!.id;
      const body = z
        .object({
          title: z.string().min(1),
          shopId: z.string().min(1),
          customerName: z.string().min(1),
          district: z.string().min(1),
          deliveryAddress: z.string().min(1),
          paymentMethod: z.enum(["cod", "card", "bank"]),
          subtotal: z.number().int().nonnegative(),
          deliveryFee: z.number().int().nonnegative(),
          image: z.string().min(1),
          pastelBg: z.string().min(1),
        })
        .parse(req.body);

      const shop = await prisma.shop.findUnique({ where: { id: body.shopId } });
      if (!shop || shop.status !== "ACTIVE") {
        res.status(404).json({ error: "Shop not found or inactive" });
        return;
      }

      // Enforce DB availability & stock for cart products before creating an order
      const cartItems = await prisma.cartItem.findMany({
        where: { userId },
      });
      const productCartItems = cartItems.filter(
        (item) => item.kind === "product"
      );
      if (productCartItems.length > 0) {
        const productIds = Array.from(
          new Set(
            productCartItems
              .map((i) => i.productId)
              .filter((id): id is string => Boolean(id))
          )
        );
        const dbProducts = await prisma.product.findMany({
          where: { id: { in: productIds } },
          include: { shop: { select: { status: true } } },
        });
        const productById = new Map(dbProducts.map((p) => [p.id, p]));

        for (const item of productCartItems) {
          const prod = item.productId ? productById.get(item.productId) : null;
          if (!prod || !prod.isAvailable || prod.shop.status !== "ACTIVE") {
            res.status(409).json({
              error: `${item.title} is no longer available for purchase.`,
              code: "PRODUCT_UNAVAILABLE",
            });
            return;
          }
          if (prod.stockQuantity < item.quantity || prod.stockQuantity <= 0) {
            res.status(409).json({
              error: `${prod.title} does not have enough stock available (${prod.stockQuantity} left).`,
              code: "INSUFFICIENT_STOCK",
            });
            return;
          }
        }
      }

      // Aggregate required quantities per productId for atomic reservation
      const qtyByProductId = new Map<string, { qty: number; title: string }>();
      for (const item of productCartItems) {
        if (!item.productId) continue;
        const prev = qtyByProductId.get(item.productId);
        qtyByProductId.set(item.productId, {
          qty: (prev?.qty ?? 0) + item.quantity,
          title: item.title,
        });
      }

      const existingCount = await prisma.order.count();
      const orderNumber = String(
        1045 + existingCount + Math.floor(Math.random() * 100)
      );
      const total = body.subtotal + body.deliveryFee;

      class StockConflictError extends Error {
        code: "PRODUCT_UNAVAILABLE" | "INSUFFICIENT_STOCK";
        constructor(
          message: string,
          code: "PRODUCT_UNAVAILABLE" | "INSUFFICIENT_STOCK"
        ) {
          super(message);
          this.code = code;
        }
      }

      let order;
      try {
        order = await prisma.$transaction(
          async (tx) => {
            // Atomically decrement stockQuantity for each product in the cart
            for (const [productId, info] of qtyByProductId.entries()) {
              const updated = await tx.product.updateMany({
                where: {
                  id: productId,
                  isAvailable: true,
                  stockQuantity: { gte: info.qty },
                  shop: { status: "ACTIVE" },
                },
                data: {
                  stockQuantity: { decrement: info.qty },
                },
              });

              if (updated.count === 0) {
                const latest = await tx.product.findUnique({
                  where: { id: productId },
                  include: { shop: { select: { status: true } } },
                });
                if (
                  !latest ||
                  !latest.isAvailable ||
                  latest.shop.status !== "ACTIVE"
                ) {
                  throw new StockConflictError(
                    `${info.title} is no longer available for purchase.`,
                    "PRODUCT_UNAVAILABLE"
                  );
                }
                throw new StockConflictError(
                  `${latest.title} does not have enough stock available (${latest.stockQuantity} left).`,
                  "INSUFFICIENT_STOCK"
                );
              }
            }

            const created = await tx.order.create({
              data: {
                orderNumber,
                title: body.title,
                subtitle: `Order #${orderNumber} · Pending`,
                shopId: shop.id,
                shopName: shop.name,
                userId,
                customerName: body.customerName,
                district: body.district,
                deliveryAddress: body.deliveryAddress,
                paymentMethod: body.paymentMethod,
                status: "Pending",
                subtotal: body.subtotal,
                deliveryFee: body.deliveryFee,
                total,
                image: body.image,
                pastelBg: body.pastelBg,
              },
            });

            await tx.cartItem.deleteMany({ where: { userId } });
            return created;
          },
          { maxWait: 10000, timeout: 20000 }
        );
      } catch (err) {
        if (err instanceof StockConflictError) {
          res.status(409).json({ error: err.message, code: err.code });
          return;
        }
        throw err;
      }

      invalidateCatalogCache();
      invalidateUserBootstrapCache(userId);
      res.status(201).json({
        order: {
          ...order,
          createdAt: order.createdAt.toISOString(),
        },
      });
    } catch (err) {
      next(err);
    }
  }
);

ordersRouter.patch("/:id/status", async (req: AuthenticatedRequest, res, next) => {
  try {
    const { status } = z
      .object({
        status: z.enum(["Pending", "Packed", "Shipped", "Delivered"]),
      })
      .parse(req.body);

    const current = await prisma.order.findUnique({
      where: { id: String(req.params.id) },
      include: { shop: true },
    });
    if (!current) {
      res.status(404).json({ error: "Order not found" });
      return;
    }

    const user = req.dbUser!;
    const isSellerOwner =
      user.role === "SELLER" && current.shop.ownerId === user.id;
    if (!isSellerOwner && user.role !== "ADMIN") {
      res.status(403).json({
        error:
          "Forbidden: only the shop owner or admin can update order status",
      });
      return;
    }

    const updated = await prisma.order.update({
      where: { id: current.id },
      data: {
        status,
        subtitle: `Order #${current.orderNumber} · ${status}`,
      },
    });
    if (updated.userId) {
      invalidateUserBootstrapCache(updated.userId);
    }
    res.json({
      order: {
        ...updated,
        createdAt: updated.createdAt.toISOString(),
      },
    });
  } catch (err) {
    next(err);
  }
});
