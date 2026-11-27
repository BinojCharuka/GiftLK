import type { NextFunction, Request, Response } from "express";

interface Bucket {
  count: number;
  resetAt: number;
}

/**
 * Creates a lightweight in-memory fixed-window rate limiter per client IP + route group.
 */
export function createRateLimiter({
  windowMs,
  maxRequests,
  message,
}: {
  windowMs: number;
  maxRequests: number;
  message?: string;
}) {
  const buckets = new Map<string, Bucket>();

  return (req: Request, res: Response, next: NextFunction) => {
    const now = Date.now();
    const forwarded = req.headers["x-forwarded-for"];
    const clientIp =
      typeof forwarded === "string"
        ? forwarded.split(",")[0]?.trim() || req.ip || "unknown"
        : req.ip || "unknown";
    const key = `${clientIp}:${req.baseUrl}`;

    const entry = buckets.get(key);
    if (!entry || now > entry.resetAt) {
      buckets.set(key, { count: 1, resetAt: now + windowMs });
      if (buckets.size > 5000) {
        // Prune expired buckets cleanly without unbounded memory growth
        for (const [k, b] of buckets.entries()) {
          if (now > b.resetAt) buckets.delete(k);
        }
      }
      next();
      return;
    }

    entry.count += 1;
    if (entry.count > maxRequests) {
      const retryAfterSec = Math.max(1, Math.ceil((entry.resetAt - now) / 1000));
      res.setHeader("Retry-After", String(retryAfterSec));
      res.status(429).json({
        error: message || "Too many requests. Please slow down and try again.",
        code: "RATE_LIMITED",
        retryAfterSeconds: retryAfterSec,
      });
      return;
    }

    next();
  };
}
