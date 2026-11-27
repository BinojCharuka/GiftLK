import "dotenv/config";
import cors from "cors";
import express from "express";
import helmet from "helmet";
import { prisma } from "./lib/prisma";
import { prewarmSupabaseJwks } from "./middleware/auth";
import { errorHandler } from "./middleware/errorHandler";
import { createRateLimiter } from "./middleware/rateLimit";
import { adminRouter } from "./routes/admin";
import { aiRouter } from "./routes/ai";
import { authRouter } from "./routes/auth";
import { bootstrapRouter, loadPublicCatalog } from "./routes/bootstrap";
import { cartRouter } from "./routes/cart";
import { catalogRouter } from "./routes/catalog";
import { chatRouter } from "./routes/chat";
import { ordersRouter } from "./routes/orders";
import { sellerRouter } from "./routes/seller";
import { uploadRouter } from "./routes/upload";

const app = express();
const PORT = Number(process.env.PORT || 4000);
const CORS_ORIGIN = process.env.CORS_ORIGIN || "http://localhost:3000";
const IS_PRODUCTION = process.env.NODE_ENV === "production";
const ALLOWED_ORIGINS = new Set(
  CORS_ORIGIN.split(",")
    .map((s) => s.trim())
    .filter(Boolean)
);

app.use(helmet());
app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin) return callback(null, true);
      if (ALLOWED_ORIGINS.has(origin)) return callback(null, true);
      if (
        !IS_PRODUCTION &&
        /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)
      ) {
        return callback(null, true);
      }
      return callback(new Error("Not allowed by CORS"));
    },
    credentials: true,
  })
);
app.use(express.json({ limit: "1mb" }));

const apiRateLimiter = createRateLimiter({
  windowMs: 60_000,
  maxRequests: 300,
});
const authRateLimiter = createRateLimiter({
  windowMs: 60_000,
  maxRequests: 60,
  message: "Too many authentication requests. Please wait a minute.",
});

app.use("/api", apiRateLimiter);
app.use("/api/auth", authRateLimiter, authRouter);
app.use("/api", bootstrapRouter);
app.use("/api", catalogRouter);
app.use("/api/cart", cartRouter);
app.use("/api/orders", ordersRouter);
app.use("/api/chat", chatRouter);
app.use("/api/upload", uploadRouter);
app.use("/api/seller", sellerRouter);
app.use("/api/admin", adminRouter);
app.use("/api/ai", aiRouter);

app.use(errorHandler);

const server = app.listen(PORT, () => {
  console.log(`GiftLK API server listening on http://localhost:${PORT}`);
  // Warm up JWKS and Neon PostgreSQL catalog cache on server boot
  prewarmSupabaseJwks();
  void loadPublicCatalog().catch(() => undefined);
});

const shutdown = async () => {
  server.close(async () => {
    await prisma.$disconnect().catch(() => {});
    process.exit(0);
  });
};

process.on("SIGINT", () => void shutdown());
process.on("SIGTERM", () => void shutdown());
