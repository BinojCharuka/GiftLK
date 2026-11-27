"use client";

import React, { useState } from "react";
import Image, { type ImageProps } from "next/image";

export type GiftImagePriorityRole = "lcp" | "eager" | "lazy" | "deferred";

const FALLBACK_PRODUCT_IMAGE = "/images/products/birthday-surprise-pink.jpg";

// Tiny warm cream SVG placeholder matching GiftLK's card surface (#fff7f2 / #f5ede6)
const WARM_BLUR_DATA_URL =
  "data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHdpZHRoPSIxNiIgaGVpZ2h0PSIxNiI+PHJlY3Qgd2lkdGg9IjE2IiBoZWlnaHQ9IjE2IiBmaWxsPSIjZjVlZGU2Ii8+PC9zdmc+";

function isOptimizableSrc(src: ImageProps["src"]): boolean {
  if (typeof src !== "string") return true;
  if (src.startsWith("/")) return true;
  try {
    const { protocol, hostname } = new URL(src);
    return (
      protocol === "https:" &&
      (hostname === "res.cloudinary.com" || hostname.endsWith(".cloudinary.com"))
    );
  } catch {
    return false;
  }
}

export interface GiftImageProps
  extends Omit<ImageProps, "loading" | "fetchPriority" | "priority" | "placeholder"> {
  priorityRole?: GiftImagePriorityRole;
  priority?: boolean;
  fallbackSrc?: string;
}

/**
 * Shared responsive & lazy-loading image wrapper for GiftLK.
 * - "lcp": eager + fetchPriority="high" (1-2 hero/above-fold LCP images max)
 * - "eager": eager without high priority contention
 * - "lazy": native loading="lazy" with default priority for scrolled content
 * - "deferred": loading="lazy" + fetchPriority="low" for secondary/modal UI
 */
export function GiftImage({
  src,
  alt,
  priorityRole,
  priority = false,
  fallbackSrc = FALLBACK_PRODUCT_IMAGE,
  quality = 75,
  decoding = "async",
  unoptimized,
  onError,
  ...props
}: GiftImageProps) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const rawSrcString = typeof src === "string" ? src : "";
  const resolvedSrc =
    typeof src === "string" && (!src.trim() || failedSrc === rawSrcString)
      ? fallbackSrc
      : src;

  const effectiveRole: GiftImagePriorityRole =
    priorityRole ?? (priority ? "lcp" : "lazy");

  const isLcp = effectiveRole === "lcp";
  const isEager = isLcp || effectiveRole === "eager";

  // Follow optimize-image-priority: never pair fetchpriority="low" with standard below-fold lazy images,
  // reserve fetchpriority="low" for secondary/hidden UI ("deferred"), and omit "auto".
  const fetchPriority: "high" | "low" | undefined = isLcp
    ? "high"
    : effectiveRole === "deferred"
    ? "low"
    : undefined;

  const shouldBypassOptimizer =
    unoptimized ?? !isOptimizableSrc(resolvedSrc);

  return (
    <Image
      {...props}
      src={resolvedSrc}
      alt={alt}
      quality={quality}
      decoding={decoding}
      priority={isLcp}
      loading={isEager ? "eager" : "lazy"}
      fetchPriority={fetchPriority}
      placeholder="blur"
      blurDataURL={WARM_BLUR_DATA_URL}
      unoptimized={shouldBypassOptimizer}
      onError={(event) => {
        if (typeof src === "string" && src !== fallbackSrc && failedSrc !== src) {
          setFailedSrc(src);
        }
        onError?.(event);
      }}
    />
  );
}
