import type { NextFunction, Request, Response } from "express";
import { Prisma, type AccountStatus, type User, type UserRole } from "@prisma/client";
import { createRemoteJWKSet, jwtVerify, type JWTPayload } from "jose";
import { prisma } from "../lib/prisma";
import {
  getCachedAuthUser,
  setCachedAuthUser,
} from "../lib/cache";
import {
  getPhoneLookupVariants,
  normalizeSriLankaPhoneDigits,
} from "../lib/phone";
import { HttpError } from "./errorHandler";

const SUPABASE_URL =
  process.env.SUPABASE_URL || "https://ifbacaaqosoymczsedhf.supabase.co";
const SUPABASE_JWKS_URL =
  process.env.SUPABASE_JWKS_URL ||
  `${SUPABASE_URL}/auth/v1/.well-known/jwks.json`;

const JWKS = createRemoteJWKSet(new URL(SUPABASE_JWKS_URL));

export function prewarmSupabaseJwks() {
  fetch(SUPABASE_JWKS_URL, { signal: AbortSignal.timeout(5000) }).catch(
    () => undefined
  );
}

export interface VerifiedSupabaseClaims extends JWTPayload {
  sub: string;
  email?: string;
  email_verified?: boolean;
  phone?: string;
  phone_verified?: boolean;
  app_metadata?: {
    provider?: string;
    providers?: string[];
  };
  user_metadata?: {
    full_name?: string;
    name?: string;
    email_verified?: boolean;
    phone_verified?: boolean;
    avatar_url?: string;
    picture?: string;
    phone?: string;
    pendingSellerApplication?: unknown;
  };
}

export interface AuthenticatedRequest extends Request {
  supabaseClaims?: VerifiedSupabaseClaims;
  dbUser?: User;
}

export async function verifySupabaseJwt(
  token: string
): Promise<VerifiedSupabaseClaims> {
  const { payload } = await jwtVerify(token, JWKS, {
    issuer: `${SUPABASE_URL}/auth/v1`,
    audience: "authenticated",
  });
  if (!payload.sub) {
    throw new HttpError(401, "Token missing subject claim", "INVALID_TOKEN");
  }
  return payload as VerifiedSupabaseClaims;
}

function buildInitials(name: string): string {
  return (
    name
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() ?? "")
      .join("") || "GL"
  );
}

export { getPhoneLookupVariants };

/**
 * Normalizes Sri Lankan (+94 / 0XX) and numeric phone values into canonical digits
 * so spacing/prefix variations cannot bypass uniqueness checks.
 */
export function normalizePhoneForAuth(rawPhone?: string | null): string | null {
  return normalizeSriLankaPhoneDigits(rawPhone);
}

/**
 * Checks whether the verified Supabase JWT explicitly marks the email as verified.
 * Supabase GoTrue embeds `email_verified` in `user_metadata` (and custom hooks/OIDC may
 * expose root `email_verified`); missing or `false` claims are never trusted, and
 * `app_metadata.provider` alone never bypasses verification.
 */
export function isEmailVerifiedInClaims(claims: VerifiedSupabaseClaims): boolean {
  if (!claims.email?.trim()) return false;
  if (claims.email_verified === false) return false;
  if (claims.user_metadata?.email_verified === false) return false;
  if (claims.email_verified === true) return true;
  if (claims.user_metadata?.email_verified === true) return true;
  return false;
}

/**
 * Checks whether the verified Supabase JWT explicitly marks `claims.phone` as verified.
 * Request-body or unverified metadata phone values NEVER satisfy this check.
 */
export function isPhoneVerifiedInClaims(claims: VerifiedSupabaseClaims): boolean {
  if (!claims.phone?.trim()) return false;
  if (claims.phone_verified === false) return false;
  if (claims.user_metadata?.phone_verified === false) return false;
  if (claims.phone_verified === true) return true;
  if (claims.user_metadata?.phone_verified === true) return true;
  return false;
}

/**
 * Resolves the authoritative Neon User for a verified Supabase JWT.
 *
 * SECURITY:
 * - Never trusts client-supplied or Supabase metadata roles.
 * - New accounts ALWAYS start as CUSTOMER + ACTIVE.
 * - Lookup order:
 *   1. Exact match by `supabaseId` (fast path; preserves ADMIN/SELLER/CUSTOMER role).
 *   2. Case-insensitive email match ONLY when unlinked (`supabaseId: null`) AND explicitly verified.
 *      If an account with that email is already linked to a *different* `supabaseId`,
 *      throws `409 ACCOUNT_LINK_CONFLICT` instead of creating a duplicate CUSTOMER ghost user.
 *   3. Unlinked phone match (`supabaseId: null`) ONLY when phone comes from verified JWT
 *      `claims.phone` AND `phone_verified === true` (never from unverified request body).
 *   4. Otherwise creates a fresh CUSTOMER + ACTIVE Neon User (rejecting colliding phones with 409).
 */
export async function syncSupabaseUserToNeon(
  claims: VerifiedSupabaseClaims,
  profileUpdates?: { name?: string; phone?: string; username?: string }
): Promise<User> {
  const supabaseId = claims.sub;
  const normalizedEmail = claims.email?.trim().toLowerCase() || null;

  const verifiedClaimsPhone = isPhoneVerifiedInClaims(claims)
    ? normalizePhoneForAuth(claims.phone)
    : null;
  const requestedProfilePhone = normalizePhoneForAuth(
    profileUpdates?.phone ?? claims.user_metadata?.phone
  );
  const cleanPhone = verifiedClaimsPhone ?? requestedProfilePhone;

  const rawName =
    profileUpdates?.name?.trim() ||
    claims.user_metadata?.full_name?.trim() ||
    claims.user_metadata?.name?.trim() ||
    (normalizedEmail ? normalizedEmail.split("@")[0] : "GiftLK Member");
  const cleanUsername = profileUpdates?.username
    ?.trim()
    .toLowerCase()
    .replace(/[^a-z0-9_.-]/g, "");

  // 1. Primary lookup by unique Supabase UUID
  const bySupabaseId = await prisma.user.findUnique({
    where: { supabaseId },
  });

  if (bySupabaseId) {
    // Do not allow profile mutations through sync on suspended accounts
    if (bySupabaseId.status === "SUSPENDED") {
      return bySupabaseId;
    }

    const nextName =
      profileUpdates?.name?.trim() &&
      (!bySupabaseId.name ||
        bySupabaseId.name === "GiftLK Member" ||
        bySupabaseId.name === normalizedEmail?.split("@")[0])
        ? profileUpdates.name.trim()
        : bySupabaseId.name;

    let nextUsername = bySupabaseId.username;
    if (cleanUsername && !bySupabaseId.username) {
      const taken = await prisma.user.findUnique({
        where: { username: cleanUsername },
      });
      if (taken) {
        if (profileUpdates?.username) {
          throw new HttpError(
            409,
            "That username is already taken. Please choose another.",
            "USERNAME_TAKEN"
          );
        }
      } else {
        nextUsername = cleanUsername;
      }
    }

    // Also normalize email casing if needed without violating uniqueness
    let nextEmail = bySupabaseId.email;
    if (!nextEmail && normalizedEmail && isEmailVerifiedInClaims(claims)) {
      const emailOwner = await prisma.user.findFirst({
        where: {
          email: { equals: normalizedEmail, mode: "insensitive" },
          id: { not: bySupabaseId.id },
        },
      });
      if (!emailOwner) nextEmail = normalizedEmail;
    }

    let nextPhone = bySupabaseId.phone;
    if (!nextPhone && cleanPhone) {
      const phoneOwner = await prisma.user.findFirst({
        where: {
          phone: { in: getPhoneLookupVariants(cleanPhone) },
          id: { not: bySupabaseId.id },
        },
      });
      if (phoneOwner) {
        if (profileUpdates?.phone) {
          throw new HttpError(
            409,
            "Unable to use that mobile number with this account. Please enter a different number.",
            "PHONE_LINK_CONFLICT"
          );
        }
      } else {
        nextPhone = cleanPhone;
      }
    }

    const nextInitials = buildInitials(nextName);
    const hasChanges =
      nextName !== bySupabaseId.name ||
      nextInitials !== bySupabaseId.initials ||
      nextUsername !== bySupabaseId.username ||
      nextEmail !== bySupabaseId.email ||
      nextPhone !== bySupabaseId.phone;

    if (!hasChanges) {
      return bySupabaseId;
    }

    return prisma.user.update({
      where: { id: bySupabaseId.id },
      data: {
        name: nextName,
        initials: nextInitials,
        username: nextUsername,
        email: nextEmail,
        phone: nextPhone,
      },
    });
  }

  // 2. Email lookup (case-insensitive) to link unattached Neon rows or reject conflicting identities
  if (normalizedEmail) {
    const byEmail = await prisma.user.findFirst({
      where: {
        email: { equals: normalizedEmail, mode: "insensitive" },
      },
    });

    if (byEmail) {
      if (byEmail.supabaseId && byEmail.supabaseId !== supabaseId) {
        throw new HttpError(
          409,
          "An account with this email is already linked to a different sign-in identity. Sign in using your original method or contact GiftLK support.",
          "ACCOUNT_LINK_CONFLICT"
        );
      }

      if (!isEmailVerifiedInClaims(claims)) {
        throw new HttpError(
          403,
          "Verify your email address before linking it to an existing GiftLK account.",
          "EMAIL_VERIFICATION_REQUIRED"
        );
      }

      let nextLinkedPhone = byEmail.phone;
      if (!nextLinkedPhone && cleanPhone) {
        const phoneOwner = await prisma.user.findFirst({
          where: {
            phone: { in: getPhoneLookupVariants(cleanPhone) },
            id: { not: byEmail.id },
          },
        });
        if (!phoneOwner) {
          nextLinkedPhone = cleanPhone;
        }
      }

      const nextName =
        profileUpdates?.name?.trim() || byEmail.name || rawName;
      return prisma.user.update({
        where: { id: byEmail.id },
        data: {
          supabaseId,
          email: normalizedEmail,
          name: nextName,
          initials: buildInitials(nextName),
          phone: nextLinkedPhone,
        },
      });
    }
  }

  // 3. Verified JWT phone lookup ONLY: never link an existing account via unverified request body phone
  const claimsPhoneNormalized = normalizePhoneForAuth(claims.phone);
  if (claimsPhoneNormalized) {
    const byPhone = await prisma.user.findFirst({
      where: { phone: { in: getPhoneLookupVariants(claimsPhoneNormalized) } },
    });

    if (byPhone) {
      if (byPhone.supabaseId && byPhone.supabaseId !== supabaseId) {
        throw new HttpError(
          409,
          "This phone number is already registered with another account.",
          "PHONE_LINK_CONFLICT"
        );
      }

      if (!isPhoneVerifiedInClaims(claims)) {
        throw new HttpError(
          403,
          "Verify your phone number before linking it to an existing GiftLK account.",
          "PHONE_VERIFICATION_REQUIRED"
        );
      }

      let safeEmail = byPhone.email;
      if (!safeEmail && normalizedEmail && isEmailVerifiedInClaims(claims)) {
        const emailOwner = await prisma.user.findFirst({
          where: {
            email: { equals: normalizedEmail, mode: "insensitive" },
            id: { not: byPhone.id },
          },
        });
        if (!emailOwner) safeEmail = normalizedEmail;
      }

      return prisma.user.update({
        where: { id: byPhone.id },
        data: {
          supabaseId,
          email: safeEmail,
          phone: claimsPhoneNormalized,
        },
      });
    }
  } else if (cleanPhone) {
    // Reject colliding unverified request-body phones explicitly instead of linking or crashing with raw P2002
    const existingPhoneUser = await prisma.user.findFirst({
      where: { phone: { in: getPhoneLookupVariants(cleanPhone) } },
    });
    if (existingPhoneUser) {
      throw new HttpError(
        409,
        "Unable to use that mobile number with this account. Please enter a different number.",
        "PHONE_LINK_CONFLICT"
      );
    }
  }

  // 4. Create new verified CUSTOMER record (always CUSTOMER + ACTIVE)
  let safeUsername: string | null = null;
  if (cleanUsername) {
    const taken = await prisma.user.findUnique({
      where: { username: cleanUsername },
    });
    if (taken) {
      throw new HttpError(
        409,
        "That username is already taken. Please choose another.",
        "USERNAME_TAKEN"
      );
    }
    safeUsername = cleanUsername;
  }

  try {
    return await prisma.user.create({
      data: {
        supabaseId,
        username: safeUsername,
        name: rawName,
        initials: buildInitials(rawName),
        phone: cleanPhone,
        email: normalizedEmail,
        role: "CUSTOMER",
        status: "ACTIVE",
        avatarBg: "#F9CAD4",
        language: "English",
      },
    });
  } catch (err) {
    if (
      err instanceof Prisma.PrismaClientKnownRequestError &&
      err.code === "P2002"
    ) {
      // Handle concurrent first-login /signup sync races idempotently when supabaseId now exists
      const existingBySub = await prisma.user.findUnique({
        where: { supabaseId },
      });
      if (existingBySub) {
        return existingBySub;
      }

      const targets = Array.isArray(err.meta?.target)
        ? err.meta.target.map((t) => String(t).toLowerCase())
        : [];
      if (targets.some((t) => t.includes("phone"))) {
        throw new HttpError(
          409,
          "This phone number is already registered with another account.",
          "PHONE_LINK_CONFLICT"
        );
      }
      if (targets.some((t) => t.includes("username"))) {
        throw new HttpError(
          409,
          "That username is already taken. Please choose another.",
          "USERNAME_TAKEN"
        );
      }
      if (targets.some((t) => t.includes("email"))) {
        throw new HttpError(
          409,
          "An account with this email is already registered.",
          "ACCOUNT_LINK_CONFLICT"
        );
      }
    }
    throw err;
  }
}

export function computeUserPermissions(user: {
  role: UserRole;
  status: AccountStatus;
}) {
  const isActive = user.status === "ACTIVE";
  return {
    canBuy: isActive,
    canAccessSeller: isActive && user.role === "SELLER",
    canAccessAdmin: isActive && user.role === "ADMIN",
    isSuspended: user.status === "SUSPENDED",
  };
}

async function resolveAuthenticatedDbUser(
  claims: VerifiedSupabaseClaims
): Promise<User> {
  const cached = getCachedAuthUser(claims.sub);
  if (cached) return cached;
  const dbUser = await syncSupabaseUserToNeon(claims);
  setCachedAuthUser(dbUser);
  return dbUser;
}

export async function requireAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader?.startsWith("Bearer ")) {
      res.status(401).json({
        error: "Missing Bearer access token",
        code: "MISSING_TOKEN",
      });
      return;
    }
    const token = authHeader.slice("Bearer ".length).trim();
    let claims: VerifiedSupabaseClaims;
    try {
      claims = await verifySupabaseJwt(token);
    } catch {
      res.status(401).json({
        error: "Invalid or expired Supabase session",
        code: "INVALID_TOKEN",
      });
      return;
    }

    const dbUser = await resolveAuthenticatedDbUser(claims);
    req.supabaseClaims = claims;
    req.dbUser = dbUser;
    next();
  } catch (err) {
    next(err);
  }
}

export const requireSupabaseAuth = requireAuth;

export async function optionalAuth(
  req: AuthenticatedRequest,
  _res: Response,
  next: NextFunction
) {
  try {
    const authHeader = req.headers.authorization;
    if (authHeader?.startsWith("Bearer ")) {
      const token = authHeader.slice("Bearer ".length).trim();
      const claims = await verifySupabaseJwt(token);
      req.supabaseClaims = claims;
      req.dbUser = await resolveAuthenticatedDbUser(claims);
    }
  } catch {
    // Allow public storefront browsing when unauthenticated or token invalid
  }
  next();
}

export const optionalSupabaseAuth = optionalAuth;

export function requireActiveAccount(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) {
  if (!req.dbUser) {
    res.status(401).json({
      error: "Authentication required",
      code: "AUTH_REQUIRED",
    });
    return;
  }
  if (req.dbUser.status === "SUSPENDED") {
    res.status(403).json({
      error: "Your account has been suspended. Please contact GiftLK support.",
      code: "ACCOUNT_SUSPENDED",
    });
    return;
  }
  if (req.dbUser.status !== "ACTIVE") {
    res.status(403).json({
      error: "Your account is pending activation.",
      code: "ACCOUNT_PENDING",
    });
    return;
  }
  next();
}

export function requireRole(...allowedRoles: UserRole[]) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    if (!req.dbUser) {
      res.status(401).json({
        error: "Authentication required",
        code: "AUTH_REQUIRED",
      });
      return;
    }
    if (req.dbUser.status !== "ACTIVE") {
      res.status(403).json({
        error:
          req.dbUser.status === "SUSPENDED"
            ? "Account suspended"
            : "Account not active",
        code: `ACCOUNT_${req.dbUser.status}`,
      });
      return;
    }
    if (!allowedRoles.includes(req.dbUser.role)) {
      res.status(403).json({
        error: `Forbidden: requires ${allowedRoles.join(" or ")} role.`,
        code: "FORBIDDEN_ROLE",
      });
      return;
    }
    next();
  };
}

export const requireAdmin = requireRole("ADMIN");
export const requireSeller = requireRole("SELLER");
export const requireCustomer = requireRole("CUSTOMER", "SELLER", "ADMIN");
