import { Router } from "express";
import multer from "multer";
import { z } from "zod";
import {
  pingCloudinary,
  uploadImageBuffer,
  type GiftLKUploadFolder,
} from "../lib/cloudinary";
import {
  requireActiveAccount,
  requireAuth,
  type AuthenticatedRequest,
} from "../middleware/auth";

export const uploadRouter = Router();

const ALLOWED_MIME = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/avif",
]);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (!ALLOWED_MIME.has(file.mimetype)) {
      cb(new Error("Only JPEG, PNG, WebP, and AVIF images are allowed."));
      return;
    }
    cb(null, true);
  },
});

const folderSchema = z
  .enum(["giftlk/products", "giftlk/stories", "giftlk/avatars"])
  .default("giftlk/products");

uploadRouter.get("/health", async (_req, res, next) => {
  try {
    const result = await pingCloudinary();
    res.json({ ok: true, cloudinary: result.status ?? "ok" });
  } catch (err) {
    next(err);
  }
});

uploadRouter.post(
  "/image",
  requireAuth,
  requireActiveAccount,
  upload.single("file"),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      if (!req.file) {
        res.status(400).json({ error: "No image file provided." });
        return;
      }
      const folder: GiftLKUploadFolder = folderSchema.parse(req.body?.folder);
      const user = req.dbUser!;

      if (
        (folder === "giftlk/products" || folder === "giftlk/stories") &&
        user.role !== "SELLER" &&
        user.role !== "ADMIN"
      ) {
        res.status(403).json({
          error:
            "Forbidden: only approved sellers or admins can upload product or story media.",
        });
        return;
      }

      const uploaded = await uploadImageBuffer(req.file.buffer, folder);
      res.status(201).json({
        url: uploaded.secure_url,
        publicId: uploaded.public_id,
        width: uploaded.width,
        height: uploaded.height,
      });
    } catch (err) {
      next(err);
    }
  }
);
