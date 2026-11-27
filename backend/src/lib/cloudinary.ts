import { v2 as cloudinary, type UploadApiResponse } from "cloudinary";

// Automatically reads CLOUDINARY_URL from process.env
cloudinary.config({
  secure: true,
});

export type GiftLKUploadFolder =
  | "giftlk/products"
  | "giftlk/stories"
  | "giftlk/avatars";

export function uploadImageBuffer(
  buffer: Buffer,
  folder: GiftLKUploadFolder = "giftlk/products"
): Promise<UploadApiResponse> {
  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      {
        folder,
        resource_type: "image",
        transformation: [
          { width: 1200, height: 1200, crop: "limit" },
          { quality: "auto", fetch_format: "auto" },
        ],
      },
      (error, result) => {
        if (error || !result) {
          reject(error ?? new Error("Cloudinary upload failed"));
          return;
        }
        resolve(result);
      }
    );
    stream.end(buffer);
  });
}

export function pingCloudinary() {
  return cloudinary.api.ping();
}
