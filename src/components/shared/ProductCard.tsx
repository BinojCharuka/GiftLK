import React from "react";
import Link from "next/link";
import { cn } from "@/lib/utils";
import { GiftImage, type GiftImagePriorityRole } from "@/components/shared/GiftImage";
import { PriceText } from "@/components/shared/PriceText";
import type { Product } from "@/types";

interface ProductCardProps {
  product: Product;
  metaMode?: "district" | "rating" | "responsive";
  priority?: boolean;
  priorityRole?: GiftImagePriorityRole;
  deferRender?: boolean;
  className?: string;
}

export function ProductCard({
  product,
  metaMode = "district",
  priority = false,
  priorityRole,
  deferRender = false,
  className,
}: ProductCardProps) {
  const effectivePriorityRole: GiftImagePriorityRole =
    priorityRole ?? (priority ? "lcp" : "lazy");

  return (
    <Link
      href={`/products/${product.id}`}
      className={cn(
        "gift-card group block min-w-0 overflow-hidden rounded-2xl border border-border bg-card",
        deferRender && "gift-defer-card",
        className
      )}
    >
      <div
        className="relative aspect-[5/4] w-full overflow-hidden"
        style={{ backgroundColor: product.pastelBg }}
      >
        <GiftImage
          src={product.image}
          alt={product.title}
          fill
          sizes="(max-width: 640px) 46vw, (max-width: 1024px) 32vw, 280px"
          priorityRole={effectivePriorityRole}
          className="object-cover transition-transform duration-300 group-hover:scale-[1.03]"
        />
        {(product.inStock === false || product.stockQuantity === 0) && (
          <span className="absolute bottom-2.5 left-2.5 rounded-full bg-card/95 px-2.5 py-0.5 text-[10px] font-bold text-primary shadow-sm">
            Out of stock
          </span>
        )}
      </div>
      <div className="p-3 sm:p-3.5 md:p-4">
        <h3 className="truncate text-sm font-bold text-foreground">
          {product.title}
        </h3>
        <PriceText amount={product.price} className="mt-0.5 block text-sm" />
        <p className="mt-0.5 truncate text-xs text-muted-foreground">
          {metaMode === "responsive" ? (
            <>
              <span className="md:hidden">
                {product.shopName} · {product.rating.toFixed(1)}
              </span>
              <span className="hidden md:inline">
                {product.shopName} · {product.district}
              </span>
            </>
          ) : metaMode === "rating" ? (
            `${product.shopName} · ${product.rating.toFixed(1)}`
          ) : (
            `${product.shopName} · ${product.district}`
          )}
        </p>
      </div>
    </Link>
  );
}
