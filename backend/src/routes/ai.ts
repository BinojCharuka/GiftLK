import { Router, type NextFunction, type Request, type Response } from "express";
import {
  requireActiveAccount,
  requireAuth,
  type AuthenticatedRequest,
} from "../middleware/auth";
import { createRateLimiter } from "../middleware/rateLimit";
import { parseGiftRecommendationInput } from "../schemas/gift-recommendation.schema";
import {
  getRecommendationUsageStats,
  recommendGifts,
} from "../services/gift-recommendation.service";

export const aiRouter = Router();

const aiIpRateLimiter = createRateLimiter({
  windowMs: 60_000,
  maxRequests: 40,
  message: "Too many AI requests from this network. Please try again in a minute.",
});

const USER_WINDOW_MS = 60_000;
const USER_MAX_REQUESTS = 12;
const userBuckets = new Map<string, number[]>();

function perUserAiRateLimiter(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): void {
  const userId = req.dbUser?.id ?? req.ip ?? "anonymous";
  const now = Date.now();
  const windowStart = now - USER_WINDOW_MS;

  const recent = (userBuckets.get(userId) ?? []).filter((ts) => ts > windowStart);

  if (recent.length >= USER_MAX_REQUESTS) {
    const oldest = recent[0];
    const retryAfterSec = Math.max(
      1,
      Math.ceil((oldest + USER_WINDOW_MS - now) / 1000)
    );
    res.setHeader("Retry-After", String(retryAfterSec));
    res.status(429).json({
      error:
        "You are sending AI gift finder requests too quickly. Please wait a moment and try again.",
      code: "AI_RATE_LIMITED",
      retryAfterSeconds: retryAfterSec,
    });
    return;
  }

  recent.push(now);
  userBuckets.set(userId, recent);
  next();
}

aiRouter.post(
  "/gift-recommendations",
  aiIpRateLimiter,
  requireAuth,
  requireActiveAccount,
  perUserAiRateLimiter,
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const input = parseGiftRecommendationInput(req.body);
      const result = await recommendGifts(input);
      res.json(result);
    } catch (err) {
      next(err);
    }
  }
);

aiRouter.get(
  "/usage",
  aiIpRateLimiter,
  requireAuth,
  requireActiveAccount,
  (_req: Request, res: Response) => {
    res.json({
      rateLimitPerMinute: USER_MAX_REQUESTS,
      stats: getRecommendationUsageStats(),
    });
  }
);
