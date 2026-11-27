import { Router } from "express";
import { Prisma, type User } from "@prisma/client";
import { z } from "zod";
import {
  invalidateUserAuthCache,
  invalidateUserBootstrapCache,
  setCachedAuthUser,
} from "../lib/cache";
import {
  formatSriLankaPhoneDisplay,
  isValidSriLankaPhone,
} from "../lib/phone";
import { prisma } from "../lib/prisma";
import {
  computeUserPermissions,
  requireActiveAccount,
  requireAuth,
  syncSupabaseUserToNeon,
  type AuthenticatedRequest,
} from "../middleware/auth";
import { createRateLimiter } from "../middleware/rateLimit";

export const authRouter = Router();

const availabilityRateLimiter = createRateLimiter({
  windowMs: 60_000,
  maxRequests: 25,
  message: "Too many availability checks. Please wait a minute and try again.",
});

const sellerApplicationBodySchema = z.object({
  shopName: z.string().trim().min(2, "Shop name must be at least 2 characters.").max(80),
  shopDescription: z
    .string()
    .trim()
    .min(5, "Shop description must be at least 5 characters.")
    .max(500),
  ownerName: z.string().trim().min(2).max(80).optional(),
  district: z.string().trim().min(2).max(40),
  shopAddress: z
    .string()
    .trim()
    .min(3, "Shop address must be at least 3 characters.")
    .max(240),
  businessContact: z
    .string()
    .trim()
    .min(5, "Business contact must be at least 5 characters.")
    .max(120),
  businessRegNo: z.string().trim().max(80).optional(),
  shopLogo: z
    .string()
    .trim()
    .max(500)
    .refine(
      (v) => !v || /^https?:\/\/.+/i.test(v),
      "Shop logo URL must start with http:// or https://."
    )
    .optional(),
  additionalInfo: z.string().trim().max(500).optional(),
  phone: z
    .string()
    .trim()
    .min(7, "Enter a valid mobile number.")
    .max(25)
    .refine(
      (v) => isValidSriLankaPhone(v),
      "Enter a valid Sri Lankan mobile number (at least 9 digits after 0/+94)."
    ),
  category: z.string().trim().min(2).max(60),
});

async function createPendingSellerApplication(
  user: { id: string; name: string },
  body: z.infer<typeof sellerApplicationBodySchema>
) {
  const cleanPhone =
    formatSriLankaPhoneDisplay(body.phone) || body.phone.trim();
  return prisma.sellerApplication.create({
    data: {
      userId: user.id,
      shopName: body.shopName,
      shopDescription: body.shopDescription,
      ownerName: body.ownerName || user.name,
      district: body.district,
      shopAddress: body.shopAddress,
      businessContact: body.businessContact || cleanPhone,
      businessRegNo: body.businessRegNo || null,
      shopLogo: body.shopLogo || null,
      additionalInfo: body.additionalInfo || null,
      phone: cleanPhone,
      category: body.category,
      submittedAt: new Date().toLocaleDateString("en-LK", {
        month: "short",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      }),
      status: "PENDING",
    },
  });
}

async function buildAuthPayload(userOrId: User | string) {
  const user =
    typeof userOrId === "string"
      ? await prisma.user.findUnique({ where: { id: userOrId } })
      : userOrId;
  if (!user) return null;

  const [ownedShop, latestSellerApplication] = await Promise.all([
    user.role === "SELLER"
      ? prisma.shop.findFirst({ where: { ownerId: user.id } })
      : Promise.resolve(null),
    prisma.sellerApplication.findFirst({
      where: { userId: user.id },
      orderBy: { createdAt: "desc" },
    }),
  ]);

  return {
    user: {
      id: user.id,
      username: user.username ?? undefined,
      name: user.name,
      initials: user.initials,
      phone: user.phone ?? "",
      email: user.email ?? undefined,
      role: user.role,
      status: user.status,
      avatarBg: user.avatarBg,
      language: user.language,
    },
    ownedShop,
    latestSellerApplication,
    permissions: computeUserPermissions(user),
  };
}

authRouter.get("/health", async (_req, res, next) => {
  try {
    const jwksUrl =
      process.env.SUPABASE_JWKS_URL ||
      "https://ifbacaaqosoymczsedhf.supabase.co/auth/v1/.well-known/jwks.json";
    const resp = await fetch(jwksUrl);
    if (!resp.ok) {
      res.status(502).json({ ok: false, error: "JWKS unreachable" });
      return;
    }
    const body = (await resp.json()) as { keys?: unknown[] };
    res.json({ ok: true, jwksKeys: body.keys?.length ?? 0 });
  } catch (err) {
    next(err);
  }
});

/**
 * Public pre-signup username availability check.
 * Does NOT accept email or phone (prevents account/phone enumeration).
 */
authRouter.post(
  "/check-availability",
  availabilityRateLimiter,
  async (req, res, next) => {
    try {
      const body = z
        .object({
          username: z
            .string()
            .trim()
            .min(2, "Username must be at least 2 characters.")
            .max(40),
        })
        .parse(req.body ?? {});

      const normalizedUsername = body.username
        .toLowerCase()
        .replace(/[^a-z0-9_.-]/g, "")
        .slice(0, 30);

      if (normalizedUsername.length < 3) {
        res.status(400).json({
          error:
            "Username must contain at least 3 valid characters (a-z, 0-9, _, ., -).",
          code: "INVALID_USERNAME",
        });
        return;
      }

      const takenUser = await prisma.user.findUnique({
        where: { username: normalizedUsername },
        select: { id: true },
      });

      res.json({ usernameAvailable: !takenUser });
    } catch (err) {
      next(err);
    }
  }
);

/**
 * Syncs a verified Supabase Auth identity with its Neon PostgreSQL User record.
 * NEVER accepts or promotes `role` or `status` from request body or metadata.
 */
authRouter.post(
  "/sync-supabase",
  requireAuth,
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const profileUpdates = z
        .object({
          name: z.string().max(120).optional(),
          username: z.string().max(40).optional(),
          phone: z.string().max(30).optional(),
          initialAddress: z
            .object({
              street: z.string().trim().min(3).max(200),
              city: z.string().trim().min(2).max(60).optional(),
              district: z.string().trim().min(2).max(40),
            })
            .optional(),
        })
        .parse(req.body ?? {});

      if (!req.supabaseClaims) {
        res.status(401).json({ error: "Missing verified claims" });
        return;
      }

      const synced = await syncSupabaseUserToNeon(req.supabaseClaims, {
        name: profileUpdates.name,
        username: profileUpdates.username,
        phone: profileUpdates.phone,
      });
      setCachedAuthUser(synced);

      if (profileUpdates.initialAddress && synced.status === "ACTIVE") {
        const existingAddresses = await prisma.savedAddress.count({
          where: { userId: synced.id },
        });
        if (existingAddresses === 0) {
          await prisma.savedAddress.create({
            data: {
              userId: synced.id,
              label: "Home",
              recipient: synced.name,
              phone: formatSriLankaPhoneDisplay(synced.phone),
              street: profileUpdates.initialAddress.street,
              city:
                profileUpdates.initialAddress.city ||
                profileUpdates.initialAddress.district,
              district: profileUpdates.initialAddress.district,
              isDefault: true,
            },
          });
        }
      }

      // Auto-persist seller signup draft stored in verified Supabase user_metadata
      // ONLY when the user has not submitted any prior application in Neon.
      let sellerApplicationError: string | null = null;
      const metadataDraft = req.supabaseClaims.user_metadata
        ?.pendingSellerApplication as unknown;
      if (
        metadataDraft &&
        synced.role === "CUSTOMER" &&
        synced.status === "ACTIVE"
      ) {
        const existingCount = await prisma.sellerApplication.count({
          where: { userId: synced.id },
        });
        if (existingCount === 0) {
          const parsedDraft = sellerApplicationBodySchema.safeParse(metadataDraft);
          if (!parsedDraft.success) {
            sellerApplicationError =
              parsedDraft.error.errors
                .map((e) =>
                  e.path.length ? `${e.path.join(".")}: ${e.message}` : e.message
                )
                .join("; ") ||
              "Your saved seller application details were invalid. Please review and resubmit.";
          } else {
            try {
              await createPendingSellerApplication(synced, parsedDraft.data);
              invalidateUserBootstrapCache(synced.id);
            } catch (appErr) {
              // Ignore P2002 when a concurrent signup sync request already saved the pending row
              if (
                !(
                  appErr instanceof Prisma.PrismaClientKnownRequestError &&
                  appErr.code === "P2002"
                )
              ) {
                console.error("Failed persisting seller metadata draft:", appErr);
                sellerApplicationError =
                  "Could not save your seller application automatically. Please review and retry submitting.";
              }
            }
          }
        }
      }

      const payload = await buildAuthPayload(synced);
      res.json({
        ...payload,
        ...(sellerApplicationError ? { sellerApplicationError } : {}),
      });
    } catch (err) {
      next(err);
    }
  }
);

authRouter.get(
  "/me",
  requireAuth,
  async (req: AuthenticatedRequest, res, next) => {
    try {
      if (!req.dbUser) {
        res.status(401).json({ error: "Not authenticated" });
        return;
      }
      // Explicit /me check reads live Neon User so fresh role/status updates show immediately
      invalidateUserAuthCache({
        userId: req.dbUser.id,
        supabaseId: req.dbUser.supabaseId,
      });
      const freshUser = await prisma.user.findUnique({
        where: { id: req.dbUser.id },
      });
      if (!freshUser) {
        res.status(401).json({ error: "User record not found" });
        return;
      }
      setCachedAuthUser(freshUser);
      const payload = await buildAuthPayload(freshUser);
      res.json(payload);
    } catch (err) {
      next(err);
    }
  }
);

/**
 * Submits a seller registration application for Admin approval.
 * Applicant stays CUSTOMER until an ADMIN approves the application.
 */
authRouter.post(
  "/seller-application",
  requireAuth,
  requireActiveAccount,
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const user = req.dbUser!;
      if (user.role === "SELLER") {
        res.status(409).json({
          error: "Your account is already an approved Seller.",
          code: "ALREADY_SELLER",
        });
        return;
      }
      if (user.role === "ADMIN") {
        res.status(400).json({
          error: "Admin accounts cannot submit seller applications.",
          code: "ADMIN_CANNOT_APPLY",
        });
        return;
      }

      const body = sellerApplicationBodySchema.parse(req.body);

      const existingPending = await prisma.sellerApplication.findFirst({
        where: { userId: user.id, status: "PENDING" },
      });
      if (existingPending) {
        res.status(409).json({
          error: "You already have a pending seller application under review.",
          code: "DUPLICATE_PENDING_APPLICATION",
          application: existingPending,
        });
        return;
      }

      let application;
      try {
        application = await createPendingSellerApplication(user, body);
      } catch (err) {
        if (
          err instanceof Prisma.PrismaClientKnownRequestError &&
          err.code === "P2002"
        ) {
          const racedPending = await prisma.sellerApplication.findFirst({
            where: { userId: user.id, status: "PENDING" },
          });
          res.status(409).json({
            error: "You already have a pending seller application under review.",
            code: "DUPLICATE_PENDING_APPLICATION",
            application: racedPending,
          });
          return;
        }
        throw err;
      }

      invalidateUserAuthCache({
        userId: user.id,
        supabaseId: user.supabaseId,
      });
      invalidateUserBootstrapCache(user.id);

      const payload = await buildAuthPayload(user);
      res.status(201).json({
        application,
        ...payload,
      });
    } catch (err) {
      next(err);
    }
  }
);

authRouter.patch(
  "/language",
  requireAuth,
  requireActiveAccount,
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const { language } = z
        .object({
          language: z.enum(["English", "සිංහල", "தமிழ்"]),
        })
        .parse(req.body);

      const user = await prisma.user.update({
        where: { id: req.dbUser!.id },
        data: { language },
      });
      setCachedAuthUser(user);
      res.json({ user });
    } catch (err) {
      next(err);
    }
  }
);
