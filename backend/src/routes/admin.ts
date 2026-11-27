import { Router, type Request } from "express";
import { z } from "zod";
import {
  invalidateCatalogCache,
  invalidateUserAuthCache,
  invalidateUserBootstrapCache,
} from "../lib/cache";
import { syncShopItemCount } from "../lib/catalogHelpers";
import { prisma } from "../lib/prisma";
import {
  requireActiveAccount,
  requireAdmin,
  requireAuth,
  type AuthenticatedRequest,
} from "../middleware/auth";
import { HttpError } from "../middleware/errorHandler";

export const adminRouter = Router();

adminRouter.use(requireAuth, requireActiveAccount, requireAdmin);

const SHOP_PASTELS = ["#F9CAD4", "#FBE3B5", "#D9E8D5", "#D6DEF3", "#F3CFC2"];
const TX_OPTIONS = { maxWait: 10000, timeout: 20000 } as const;

function buildInitials(name: string): string {
  return (
    name
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() ?? "")
      .join("") || "GL"
  );
}

function extractClientIp(req: Request): string | null {
  const forwarded = req.headers["x-forwarded-for"];
  if (typeof forwarded === "string") {
    return forwarded.split(",")[0]?.trim() || req.ip || null;
  }
  return req.ip || null;
}

adminRouter.get("/overview", async (_req, res, next) => {
  try {
    const [users, sellerApplications, shops, products, orders, auditLogs] =
      await Promise.all([
        prisma.user.findMany({
          orderBy: { createdAt: "desc" },
          include: {
            _count: { select: { orders: true, shops: true } },
          },
        }),
        prisma.sellerApplication.findMany({
          orderBy: { createdAt: "desc" },
          include: {
            user: {
              select: {
                id: true,
                name: true,
                email: true,
                phone: true,
                role: true,
                status: true,
              },
            },
            shop: {
              select: {
                id: true,
                name: true,
                slug: true,
                verified: true,
                status: true,
              },
            },
            reviewedBy: {
              select: {
                id: true,
                name: true,
                email: true,
              },
            },
          },
        }),
        prisma.shop.findMany({
          orderBy: { createdAt: "desc" },
          include: {
            owner: { select: { id: true, name: true, email: true } },
          },
        }),
        prisma.product.findMany({
          include: { reviews: true },
          orderBy: { createdAt: "desc" },
        }),
        prisma.order.findMany({
          orderBy: { createdAt: "desc" },
        }),
        prisma.adminAuditLog.findMany({
          orderBy: { createdAt: "desc" },
          take: 100,
          include: {
            actor: { select: { id: true, name: true, email: true } },
          },
        }),
      ]);

    const totalGmv = orders.reduce((sum, o) => sum + o.total, 0);
    const pendingApplications = sellerApplications.filter(
      (a) => a.status === "PENDING"
    ).length;
    const customerCount = users.filter((u) => u.role === "CUSTOMER").length;
    const sellerCount = users.filter((u) => u.role === "SELLER").length;
    const totalReviews = products.reduce((sum, p) => sum + p.reviews.length, 0);

    const districtRevenueMap = new Map<string, number>();
    for (const o of orders) {
      districtRevenueMap.set(
        o.district,
        (districtRevenueMap.get(o.district) ?? 0) + o.total
      );
    }
    const districtBreakdown = Array.from(districtRevenueMap.entries()).map(
      ([district, revenue]) => ({ district, revenue })
    );

    res.json({
      stats: {
        totalGmv,
        totalOrders: orders.length,
        totalUsers: users.length,
        customerCount,
        sellerCount,
        activeShops: shops.filter((s) => s.status === "ACTIVE").length,
        pendingApplications,
        liveListings: products.length,
        totalReviews,
        districtBreakdown,
      },
      users,
      sellerApplications: sellerApplications.map((app) => ({
        ...app,
        reviewedAt: app.reviewedAt ? app.reviewedAt.toISOString() : null,
        createdAt: app.createdAt.toISOString(),
        updatedAt: app.updatedAt.toISOString(),
      })),
      shops,
      products: products.map((p) => ({
        ...p,
        variants: p.variantsJson ?? undefined,
      })),
      orders: orders.map((o) => ({
        ...o,
        createdAt: o.createdAt.toISOString(),
      })),
      auditLogs: auditLogs.map((log) => ({
        ...log,
        createdAt: log.createdAt.toISOString(),
      })),
    });
  } catch (err) {
    next(err);
  }
});

adminRouter.get("/applications", async (req, res, next) => {
  try {
    const rawStatus =
      typeof req.query.status === "string" ? req.query.status.toUpperCase() : "";
    const statusFilter =
      rawStatus === "PENDING" ||
      rawStatus === "APPROVED" ||
      rawStatus === "REJECTED"
        ? rawStatus
        : undefined;

    const [applications, allStatuses] = await Promise.all([
      prisma.sellerApplication.findMany({
        where: statusFilter ? { status: statusFilter } : undefined,
        orderBy: { createdAt: "desc" },
        include: {
          user: {
            select: {
              id: true,
              name: true,
              email: true,
              phone: true,
              role: true,
              status: true,
            },
          },
          shop: {
            select: {
              id: true,
              name: true,
              slug: true,
              verified: true,
              status: true,
            },
          },
          reviewedBy: {
            select: {
              id: true,
              name: true,
              email: true,
            },
          },
        },
      }),
      prisma.sellerApplication.groupBy({
        by: ["status"],
        _count: { status: true },
      }),
    ]);

    const counts = {
      total: 0,
      pending: 0,
      approved: 0,
      rejected: 0,
    };
    for (const row of allStatuses) {
      counts.total += row._count.status;
      if (row.status === "PENDING") counts.pending = row._count.status;
      if (row.status === "APPROVED") counts.approved = row._count.status;
      if (row.status === "REJECTED") counts.rejected = row._count.status;
    }

    res.json({
      applications: applications.map((app) => ({
        ...app,
        reviewedAt: app.reviewedAt ? app.reviewedAt.toISOString() : null,
        createdAt: app.createdAt.toISOString(),
        updatedAt: app.updatedAt.toISOString(),
      })),
      counts,
    });
  } catch (err) {
    next(err);
  }
});

adminRouter.get("/users", async (_req, res, next) => {
  try {
    const users = await prisma.user.findMany({
      orderBy: { createdAt: "desc" },
    });
    res.json({ users });
  } catch (err) {
    next(err);
  }
});

adminRouter.patch(
  "/users/:id/status",
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const { status } = z
        .object({
          status: z.enum(["ACTIVE", "SUSPENDED"]),
        })
        .parse(req.body);

      const targetId = String(req.params.id);
      if (targetId === req.dbUser!.id && status === "SUSPENDED") {
        res
          .status(400)
          .json({ error: "Admins cannot suspend their own account." });
        return;
      }

      const target = await prisma.user.findUnique({
        where: { id: targetId },
      });
      if (!target) {
        res.status(404).json({ error: "User not found" });
        return;
      }

      const updated = await prisma.$transaction(async (tx) => {
        const user = await tx.user.update({
          where: { id: target.id },
          data: { status },
        });
        if (target.role === "SELLER") {
          await tx.shop.updateMany({
            where: { ownerId: target.id },
            data: { status },
          });
        }
        await tx.adminAuditLog.create({
          data: {
            actorId: req.dbUser!.id,
            action:
              status === "SUSPENDED" ? "SUSPEND_USER" : "REACTIVATE_USER",
            targetType: "User",
            targetId: target.id,
            detailsJson: {
              email: target.email,
              previousStatus: target.status,
              newStatus: status,
            },
            ipAddress: extractClientIp(req),
          },
        });
        return user;
      }, TX_OPTIONS);

      invalidateUserAuthCache({ userId: updated.id, supabaseId: updated.supabaseId });
      invalidateUserBootstrapCache(updated.id);
      if (target.role === "SELLER") invalidateCatalogCache();
      res.json({ user: updated });
    } catch (err) {
      next(err);
    }
  }
);

/**
 * Approves or rejects a seller application inside a database transaction.
 * Repeated approvals are idempotent and never create duplicate shops.
 * Writes an AdminAuditLog entry for accountability.
 */
adminRouter.patch(
  "/applications/:id",
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const { status, rejectionReason } = z
        .object({
          status: z.enum(["APPROVED", "REJECTED"]),
          rejectionReason: z.string().trim().max(300).optional(),
        })
        .parse(req.body);

      const appId = String(req.params.id);
      const ipAddress = extractClientIp(req);

      const result = await prisma.$transaction(async (tx) => {
        const app = await tx.sellerApplication.findUnique({
          where: { id: appId },
        });
        if (!app) {
          return { notFound: true as const };
        }

        if (status === "REJECTED") {
          if (app.status === "APPROVED") {
            throw new HttpError(
              409,
              "Cannot reject an already approved seller application while a seller shop is active. Suspend the seller user or shop instead.",
              "CANNOT_REJECT_APPROVED_APPLICATION"
            );
          }

          const reason =
            rejectionReason ||
            "Application could not be verified at this time.";
          const updatedApp = await tx.sellerApplication.update({
            where: { id: app.id },
            data: {
              status: "REJECTED",
              rejectionReason: reason,
              reviewedById: req.dbUser!.id,
              reviewedAt: new Date(),
            },
          });

          await tx.adminAuditLog.create({
            data: {
              actorId: req.dbUser!.id,
              action: "REJECT_SELLER_APPLICATION",
              targetType: "SellerApplication",
              targetId: app.id,
              detailsJson: {
                shopName: app.shopName,
                applicantUserId: app.userId,
                previousStatus: app.status,
                rejectionReason: reason,
              },
              ipAddress,
            },
          });

          return {
            notFound: false as const,
            application: updatedApp,
            shop: null,
          };
        }

        // Handle already-approved applications idempotently without mutating user role or suspended status
        if (app.status === "APPROVED") {
          const existingShop = app.shopId
            ? await tx.shop.findUnique({ where: { id: app.shopId } })
            : app.userId
            ? await tx.shop.findFirst({ where: { ownerId: app.userId } })
            : null;
          if (existingShop) {
            return {
              notFound: false as const,
              application: app,
              shop: existingShop,
            };
          }
        }

        const applicant = app.userId
          ? await tx.user.findUnique({
              where: { id: app.userId },
              select: { id: true, role: true, status: true },
            })
          : null;

        if (app.userId && !applicant) {
          throw new HttpError(
            409,
            "Cannot approve application because the applicant account no longer exists.",
            "APPLICANT_NOT_FOUND"
          );
        }
        if (applicant?.role === "ADMIN") {
          throw new HttpError(
            409,
            "Administrator accounts cannot be overwritten or converted to Seller role.",
            "ADMIN_ROLE_PROTECTED"
          );
        }
        if (applicant?.status === "SUSPENDED") {
          throw new HttpError(
            409,
            "Cannot approve a seller application for a suspended user. Reactivate the user account first.",
            "APPLICANT_SUSPENDED"
          );
        }
        if (applicant && applicant.status !== "ACTIVE") {
          throw new HttpError(
            409,
            "Applicant account must be ACTIVE before seller approval.",
            "APPLICANT_NOT_ACTIVE"
          );
        }

        // Row-level atomic lock prevents duplicate shop creation if Admin clicks twice
        const claimed = await tx.sellerApplication.updateMany({
          where: { id: app.id, status: { not: "APPROVED" } },
          data: { status: "APPROVED" },
        });

        if (claimed.count === 0) {
          const freshApp = await tx.sellerApplication.findUnique({
            where: { id: app.id },
          });
          const existingShop = freshApp?.shopId
            ? await tx.shop.findUnique({ where: { id: freshApp.shopId } })
            : freshApp?.userId
            ? await tx.shop.findFirst({ where: { ownerId: freshApp.userId } })
            : null;

          if (freshApp?.status === "APPROVED" && existingShop) {
            return {
              notFound: false as const,
              application: freshApp,
              shop: existingShop,
            };
          }
        }

        let shop = app.shopId
          ? await tx.shop.findUnique({ where: { id: app.shopId } })
          : null;

        if (!shop && app.userId) {
          shop = await tx.shop.findFirst({ where: { ownerId: app.userId } });
        }

        if (!shop) {
          const baseSlug = app.shopName
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, "-")
            .replace(/(^-|-$)/g, "");
          const existingSlug = await tx.shop.findUnique({
            where: { slug: baseSlug || `shop-${Date.now()}` },
          });
          const finalSlug = existingSlug
            ? `${baseSlug}-${app.id.slice(-5)}`
            : baseSlug || `shop-${app.id.slice(-5)}`;

          const pastelBg =
            SHOP_PASTELS[app.shopName.length % SHOP_PASTELS.length];
          const initials = buildInitials(app.shopName);

          shop = await tx.shop.create({
            data: {
              slug: finalSlug,
              ownerId: app.userId ?? null,
              name: app.shopName,
              initials,
              pastelBg,
              district: app.district,
              address: app.shopAddress || null,
              businessContact: app.businessContact || app.phone,
              businessRegNo: app.businessRegNo || null,
              logoUrl: app.shopLogo || null,
              rating: 5.0,
              reviewCount: 0,
              itemCount: 0,
              verified: true,
              status: "ACTIVE",
              followersCount: 0,
              tagline:
                app.shopDescription.trim() ||
                `${app.category} gift studio in ${app.district}`,
              deliveryFee: app.district === "Colombo" ? 300 : 350,
              codAvailable: true,
            },
          });

          await tx.shopStory.create({
            data: {
              shopId: shop.id,
              shopName: shop.name,
              initials: shop.initials,
              pastelBg: shop.pastelBg,
              viewed: true,
            },
          });
        } else if (app.userId && shop.ownerId !== app.userId) {
          shop = await tx.shop.update({
            where: { id: shop.id },
            data: { ownerId: app.userId, status: "ACTIVE" },
          });
        }

        if (applicant && applicant.role === "CUSTOMER") {
          await tx.user.update({
            where: { id: applicant.id },
            data: { role: "SELLER" },
          });
        }

        const updatedApp = await tx.sellerApplication.update({
          where: { id: app.id },
          data: {
            status: "APPROVED",
            shopId: shop.id,
            rejectionReason: null,
            reviewedById: req.dbUser!.id,
            reviewedAt: new Date(),
          },
        });

        await tx.adminAuditLog.create({
          data: {
            actorId: req.dbUser!.id,
            action: "APPROVE_SELLER_APPLICATION",
            targetType: "SellerApplication",
            targetId: app.id,
            detailsJson: {
              shopId: shop.id,
              shopName: shop.name,
              applicantUserId: app.userId,
              previousStatus: app.status,
            },
            ipAddress,
          },
        });

        return { notFound: false as const, application: updatedApp, shop };
      }, TX_OPTIONS);

      if (result.notFound) {
        res.status(404).json({ error: "Seller application not found" });
        return;
      }

      if (result.application?.userId) {
        invalidateUserAuthCache({ userId: result.application.userId });
        invalidateUserBootstrapCache(result.application.userId);
      }
      if (result.shop) {
        invalidateCatalogCache();
      }

      res.json({ application: result.application, shop: result.shop });
    } catch (err) {
      next(err);
    }
  }
);

adminRouter.patch(
  "/shops/:id/verify",
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const shopId = String(req.params.id);
      const shop = await prisma.shop.findUnique({ where: { id: shopId } });
      if (!shop) {
        res.status(404).json({ error: "Shop not found" });
        return;
      }
      const nextVerified = !shop.verified;
      const updated = await prisma.$transaction(async (tx) => {
        const s = await tx.shop.update({
          where: { id: shop.id },
          data: { verified: nextVerified },
        });
        await tx.adminAuditLog.create({
          data: {
            actorId: req.dbUser!.id,
            action: nextVerified ? "VERIFY_SHOP" : "UNVERIFY_SHOP",
            targetType: "Shop",
            targetId: shop.id,
            detailsJson: { shopName: shop.name, verified: nextVerified },
            ipAddress: extractClientIp(req),
          },
        });
        return s;
      }, TX_OPTIONS);
      invalidateCatalogCache();
      if (updated.ownerId) {
        invalidateUserBootstrapCache(updated.ownerId);
      }
      res.json({ shop: updated });
    } catch (err) {
      next(err);
    }
  }
);

adminRouter.patch(
  "/shops/:id/status",
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const shopId = String(req.params.id);
      const { status } = z
        .object({ status: z.enum(["ACTIVE", "SUSPENDED"]) })
        .parse(req.body);
      const shop = await prisma.shop.findUnique({ where: { id: shopId } });
      if (!shop) {
        res.status(404).json({ error: "Shop not found" });
        return;
      }

      const updated = await prisma.$transaction(async (tx) => {
        const s = await tx.shop.update({
          where: { id: shop.id },
          data: { status },
        });
        await tx.adminAuditLog.create({
          data: {
            actorId: req.dbUser!.id,
            action:
              status === "SUSPENDED" ? "SUSPEND_SHOP" : "REACTIVATE_SHOP",
            targetType: "Shop",
            targetId: shop.id,
            detailsJson: { shopName: shop.name, newStatus: status },
            ipAddress: extractClientIp(req),
          },
        });
        return s;
      }, TX_OPTIONS);

      invalidateCatalogCache();
      if (updated.ownerId) {
        invalidateUserBootstrapCache(updated.ownerId);
      }
      res.json({ shop: updated });
    } catch (err) {
      next(err);
    }
  }
);

adminRouter.delete(
  "/products/:id",
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const productId = String(req.params.id);
      const product = await prisma.product.findUnique({
        where: { id: productId },
        include: { shop: { select: { ownerId: true } } },
      });
      if (!product) {
        res.status(404).json({ error: "Product not found" });
        return;
      }
      await prisma.$transaction(async (tx) => {
        await tx.product.delete({ where: { id: product.id } });
        await syncShopItemCount(tx, product.shopId);
        await tx.adminAuditLog.create({
          data: {
            actorId: req.dbUser!.id,
            action: "DELETE_PRODUCT",
            targetType: "Product",
            targetId: product.id,
            detailsJson: { title: product.title, shopId: product.shopId },
            ipAddress: extractClientIp(req),
          },
        });
      }, TX_OPTIONS);
      invalidateCatalogCache();
      if (product.shop.ownerId) {
        invalidateUserBootstrapCache(product.shop.ownerId);
      }
      res.json({ ok: true });
    } catch (err) {
      next(err);
    }
  }
);

adminRouter.delete(
  "/reviews/:id",
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const reviewId = String(req.params.id);
      const review = await prisma.review.findUnique({
        where: { id: reviewId },
      });
      if (!review) {
        res.status(404).json({ error: "Review not found" });
        return;
      }

      await prisma.$transaction(async (tx) => {
        await tx.review.delete({ where: { id: review.id } });
        const remaining = await tx.review.findMany({
          where: { productId: review.productId },
        });
        const avg =
          remaining.length > 0
            ? Number(
                (
                  remaining.reduce((sum, r) => sum + r.rating, 0) /
                  remaining.length
                ).toFixed(1)
              )
            : 4.8;
        await tx.product.update({
          where: { id: review.productId },
          data: {
            reviewCount: remaining.length,
            rating: avg,
          },
        });
        await tx.adminAuditLog.create({
          data: {
            actorId: req.dbUser!.id,
            action: "DELETE_REVIEW",
            targetType: "Review",
            targetId: review.id,
            detailsJson: {
              productId: review.productId,
              author: review.author,
            },
            ipAddress: extractClientIp(req),
          },
        });
      }, TX_OPTIONS);

      invalidateCatalogCache();
      res.json({ ok: true });
    } catch (err) {
      next(err);
    }
  }
);
