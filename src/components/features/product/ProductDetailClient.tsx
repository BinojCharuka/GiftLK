"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { GiftImage } from "@/components/shared/GiftImage";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { Check, ChevronLeft, Heart, MessageCircle, Star } from "lucide-react";
import { toast } from "sonner";
import { useGiftStore } from "@/context/GiftStoreContext";
import { api } from "@/lib/api";
import { AppShell } from "@/components/shared/AppShell";
import { PriceText } from "@/components/shared/PriceText";
import { formatRs } from "@/data/mockData";
import { cn } from "@/lib/utils";

export function ProductDetailClient({ productId }: { productId: string }) {
  const router = useRouter();
  const {
    products,
    shops,
    wishlist,
    followedShops,
    savedAddresses,
    toggleWishlist,
    toggleFollowShop,
    addToCart,
    openOrCreateShopChat,
  } = useGiftStore();

  const product = useMemo(
    () => products.find((p) => p.id === productId) ?? products[0],
    [productId, products]
  );

  const shop = useMemo(
    () => shops.find((s) => s.id === product.shopId) ?? shops[0],
    [product.shopId, shops]
  );

  const [selectedVariantId, setSelectedVariantId] = useState<string>(
    product.variants?.[0]?.id ?? ""
  );
  const [activeImage, setActiveImage] = useState<string>(product.image);
  const [cardMessage, setCardMessage] = useState("");
  const [justAdded, setJustAdded] = useState(false);

  const activeVariant = useMemo(
    () => product.variants?.find((v) => v.id === selectedVariantId),
    [product.variants, selectedVariantId]
  );

  const isWishlisted = wishlist.includes(product.id);
  const isFollowing = followedShops.includes(shop.id);
  const isOutOfStock =
    product.isAvailable === false ||
    product.inStock === false ||
    product.stockQuantity === 0;
  const defaultAddress =
    savedAddresses.find((a) => a.isDefault) ?? savedAddresses[0];
  const deliveryDistrict = defaultAddress?.district ?? "Kandy";

  const galleryImages = useMemo(() => {
    const imgs = product.gallery.length > 0 ? product.gallery : [product.image];
    return imgs.slice(0, 4);
  }, [product.gallery, product.image]);

  const handleVariantSelect = (variantId: string, image: string) => {
    setSelectedVariantId(variantId);
    setActiveImage(image);
  };

  const handleAddToCart = async () => {
    if (isOutOfStock) {
      toast.error("This product is currently out of stock.");
      return;
    }
    const res = await addToCart(
      {
        kind: "product",
        productId: product.id,
        title: product.title,
        subtitle: activeVariant
          ? `${product.shopName} · ${activeVariant.label}`
          : product.shopName,
        shopId: shop.id,
        shopName: shop.name,
        price: product.price,
        quantity: 1,
        image: activeImage,
        pastelBg: product.pastelBg,
        variantLabel: activeVariant?.label,
        cardMessage: cardMessage.trim() || undefined,
      },
      `/products/${product.id}`
    );
    if (!res.ok) {
      if (res.requiresAuth && res.redirectUrl) {
        toast.info("Sign in to add gifts to your cart");
        router.push(res.redirectUrl);
        return;
      }
      toast.error(res.error || "Could not add item to cart");
      return;
    }
    setJustAdded(true);
    setTimeout(() => setJustAdded(false), 1200);
    toast.success(`${product.title} added to cart`);
  };

  const handleBuyNow = async () => {
    if (isOutOfStock) {
      toast.error("This product is currently out of stock.");
      return;
    }
    const res = await addToCart(
      {
        kind: "product",
        productId: product.id,
        title: product.title,
        subtitle: activeVariant
          ? `${product.shopName} · ${activeVariant.label}`
          : product.shopName,
        shopId: shop.id,
        shopName: shop.name,
        price: product.price,
        quantity: 1,
        image: activeImage,
        pastelBg: product.pastelBg,
        variantLabel: activeVariant?.label,
        cardMessage: cardMessage.trim() || undefined,
      },
      "/cart"
    );
    if (!res.ok) {
      if (res.requiresAuth && res.redirectUrl) {
        toast.info("Sign in to checkout");
        router.push(res.redirectUrl);
        return;
      }
      toast.error(res.error || "Could not add item to cart");
      return;
    }
    router.push("/cart");
  };

  const handleChat = async () => {
    const res = await openOrCreateShopChat(
      shop.id,
      product.title,
      `/products/${product.id}`
    );
    if (!res.conversationId) {
      if (res.requiresAuth && res.redirectUrl) {
        toast.info("Sign in to chat with sellers");
        router.push(res.redirectUrl);
        return;
      }
      toast.error("Could not open seller conversation");
      return;
    }
    router.push(`/chat?id=${encodeURIComponent(res.conversationId)}`);
  };

  const handleToggleWishlist = async () => {
    const res = await toggleWishlist(product.id, `/products/${product.id}`);
    if (!res.ok && res.requiresAuth && res.redirectUrl) {
      toast.info("Sign in to save wishlist items");
      router.push(res.redirectUrl);
    }
  };

  const handleToggleFollow = async () => {
    const res = await toggleFollowShop(shop.id, `/products/${product.id}`);
    if (!res.ok && res.requiresAuth && res.redirectUrl) {
      toast.info("Sign in to follow shops");
      router.push(res.redirectUrl);
    }
  };

  const followersDisplay =
    shop.followersCount >= 1000
      ? `${(shop.followersCount / 1000).toFixed(1)}k followers`
      : `${shop.followersCount} followers`;

  return (
    <AppShell showMobileBottomNav={false}>
      {/* Mobile Full-bleed Gallery Header (Page 2) */}
      <div className="relative md:hidden">
        <div
          className="relative aspect-[4/3.4] w-full overflow-hidden"
          style={{ backgroundColor: product.pastelBg }}
        >
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={activeImage}
              initial={{ opacity: 0.4, scale: 1.02 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0.4 }}
              transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
              className="relative size-full"
            >
              <GiftImage
                src={activeImage}
                alt={product.title}
                fill
                sizes="100vw"
                priorityRole="lcp"
                className="object-cover"
              />
            </motion.div>
          </AnimatePresence>
        </div>

        <button
          type="button"
          onClick={() => router.back()}
          aria-label="Go back"
          className="absolute left-4 top-4 flex size-10 items-center justify-center rounded-full bg-card text-foreground shadow-sm"
        >
          <ChevronLeft className="size-5" aria-hidden="true" />
        </button>

        <button
          type="button"
          onClick={handleToggleWishlist}
          aria-label={isWishlisted ? "Remove from wishlist" : "Save to wishlist"}
          aria-pressed={isWishlisted}
          className="absolute right-4 top-4 flex size-10 items-center justify-center rounded-full bg-card text-foreground shadow-sm"
        >
          <Heart
            className={cn(
              "size-5 transition-colors",
              isWishlisted ? "fill-primary text-primary" : "text-foreground"
            )}
            aria-hidden="true"
          />
        </button>

        {galleryImages.length > 1 && (
          <div className="grid grid-cols-4 gap-2 px-4 pt-3">
            {galleryImages.map((img, idx) => {
              const selected = activeImage === img;
              return (
                <button
                  key={`mob-${img}-${idx}`}
                  type="button"
                  onClick={() => setActiveImage(img)}
                  aria-label={`View photo ${idx + 1} of ${product.title}`}
                  aria-current={selected ? "true" : undefined}
                  className={cn(
                    "relative aspect-square overflow-hidden rounded-xl border-2 transition-colors",
                    selected
                      ? "border-primary"
                      : "border-border hover:border-primary/40"
                  )}
                  style={{ backgroundColor: product.pastelBg }}
                >
                  <GiftImage
                    src={img}
                    alt=""
                    fill
                    priorityRole="deferred"
                    sizes="22vw"
                    className="object-cover"
                  />
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Main Content */}
      <div className="mx-auto max-w-[1200px] px-4 pt-4 pb-24 md:px-6 md:pt-8 md:pb-12">
        {/* Desktop 2-col layout / Mobile stacked (Pages 2 & 12) */}
        <div className="grid grid-cols-1 gap-6 md:grid-cols-[1.05fr_1fr] md:gap-10">
          {/* Desktop Left Gallery (Page 12) */}
          <div className="hidden md:flex md:flex-col md:gap-4">
            <div
              className="relative aspect-[4/3.6] w-full overflow-hidden rounded-2xl border border-border"
              style={{ backgroundColor: product.pastelBg }}
            >
              <AnimatePresence mode="wait" initial={false}>
                <motion.div
                  key={activeImage}
                  initial={{ opacity: 0.4, scale: 1.015 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0.4 }}
                  transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                  className="relative size-full"
                >
                  <GiftImage
                    src={activeImage}
                    alt={product.title}
                    fill
                    sizes="(max-width: 1200px) 48vw, 560px"
                    priorityRole="lcp"
                    className="object-cover"
                  />
                </motion.div>
              </AnimatePresence>
            </div>

            <div className="grid grid-cols-4 gap-3">
              {galleryImages.map((img, idx) => {
                const selected = activeImage === img;
                return (
                  <button
                    key={`${img}-${idx}`}
                    type="button"
                    onClick={() => setActiveImage(img)}
                    aria-label={`View photo ${idx + 1} of ${product.title}`}
                    aria-current={selected ? "true" : undefined}
                    className={cn(
                      "relative aspect-square overflow-hidden rounded-xl border-2 transition-all",
                      selected ? "border-primary" : "border-border hover:border-primary/40"
                    )}
                    style={{ backgroundColor: product.pastelBg }}
                  >
                    <GiftImage
                      src={img}
                      alt=""
                      fill
                      priorityRole="deferred"
                      sizes="140px"
                      className="object-cover"
                    />
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right Product Info Column */}
          <div className="flex flex-col gap-4">
            {/* Desktop breadcrumb label */}
            <p className="hidden text-xs font-medium text-muted-foreground md:block">
              <Link href="/explore?type=box" className="hover:text-primary">
                {product.type === "box" ? "Gift boxes" : "Gift items"}
              </Link>
            </p>

            {/* Mobile puts Price above Title (Page 2); Desktop puts Title above Price (Page 12) */}
            <div className="flex flex-col">
              <PriceText
                amount={product.price}
                className="text-2xl font-extrabold md:order-3 md:mt-3 md:text-[26px]"
              />
              <h1 className="mt-1 text-xl font-bold tracking-tight text-foreground md:order-1 md:mt-0 md:text-[28px]">
                {product.title}
              </h1>
              <p className="mt-1 text-xs text-muted-foreground md:order-2 md:mt-1.5 md:text-sm">
                <span>{product.rating.toFixed(1)} rating</span>
                <span> · </span>
                <span>{product.reviewCount} reviews</span>
                <span className="md:hidden"> · {product.summary}</span>
              </p>
            </div>

            {/* Variants (e.g. Pink, Blue) */}
            {product.variants && product.variants.length > 0 && (
              <div className="flex flex-wrap items-center gap-2.5">
                {product.variants.map((variant) => {
                  const selected = variant.id === selectedVariantId;
                  return (
                    <button
                      key={variant.id}
                      type="button"
                      onClick={() => handleVariantSelect(variant.id, variant.image)}
                      aria-pressed={selected}
                      className={cn(
                        "min-h-10 rounded-full border px-5 py-1.5 text-sm font-medium transition-colors",
                        selected
                          ? "border-primary bg-primary text-primary-foreground"
                          : "border-border bg-card text-foreground hover:border-primary/40"
                      )}
                    >
                      {variant.label}
                    </button>
                  );
                })}
              </div>
            )}

            {/* Card Message */}
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="product-card-message"
                className="text-xs font-bold text-foreground"
              >
                Card message
              </label>
              <input
                id="product-card-message"
                type="text"
                value={cardMessage}
                onChange={(e) => setCardMessage(e.target.value)}
                placeholder="Happy birthday, Amma!"
                maxLength={140}
                className="h-12 w-full rounded-2xl border border-border bg-card px-4 text-sm text-foreground placeholder:text-muted-foreground focus:border-primary"
              />
            </div>

            {/* Delivery info card */}
            <div className="rounded-2xl border border-border bg-card px-4 py-3.5 text-sm text-foreground">
              Delivers to {deliveryDistrict} · {formatRs(product.deliveryFee)} ·{" "}
              {product.codAvailable
                ? "Cash on Delivery available"
                : "Prepaid card or bank transfer"}
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span
                className={cn(
                  "inline-flex items-center rounded-full px-2.5 py-1 font-medium",
                  isOutOfStock
                    ? "bg-destructive/10 text-destructive"
                    : "bg-success-soft text-success"
                )}
              >
                {isOutOfStock
                  ? "Out of stock"
                  : product.stockQuantity !== undefined
                    ? `In stock · ${product.stockQuantity} available`
                    : "In stock"}
              </span>
            </div>

            {/* Desktop Add to cart + Buy now buttons (Page 12) */}
            <div className="hidden md:grid md:grid-cols-2 md:gap-3">
              <button
                type="button"
                onClick={handleAddToCart}
                disabled={isOutOfStock}
                className={cn(
                  "inline-flex min-h-12 items-center justify-center gap-1.5 rounded-full border px-6 text-sm font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50",
                  justAdded
                    ? "border-primary bg-primary-soft text-primary"
                    : "border-primary bg-card text-primary hover:bg-accent"
                )}
              >
                {isOutOfStock ? (
                  "Out of stock"
                ) : justAdded ? (
                  <>
                    <Check className="size-4" aria-hidden="true" />
                    Added to cart
                  </>
                ) : (
                  "Add to cart"
                )}
              </button>
              <button
                type="button"
                onClick={handleBuyNow}
                disabled={isOutOfStock}
                className="min-h-12 rounded-full bg-primary px-6 text-sm font-semibold text-primary-foreground transition-opacity hover:opacity-95 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {isOutOfStock ? "Unavailable" : "Buy now"}
              </button>
            </div>

            {/* Seller card */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-card p-4">
              <div className="flex min-w-0 items-center gap-3">
                <div
                  className="flex size-11 shrink-0 items-center justify-center rounded-full text-sm font-bold text-foreground"
                  style={{ backgroundColor: shop.pastelBg }}
                >
                  {shop.initials}
                </div>
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold text-foreground">
                    {shop.name}
                  </p>
                  <p className="truncate text-xs text-muted-foreground">
                    {shop.verified ? "Verified seller" : "Local seller"} ·{" "}
                    {followersDisplay}
                  </p>
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-2">
                <button
                  type="button"
                  onClick={handleChat}
                  className="hidden min-h-9 items-center justify-center rounded-full border border-primary bg-card px-4 text-xs font-semibold text-primary transition-colors hover:bg-accent md:inline-flex"
                >
                  Chat
                </button>
                <button
                  type="button"
                  onClick={handleToggleFollow}
                  aria-pressed={isFollowing}
                  className={cn(
                    "min-h-9 rounded-full border px-4 text-xs font-semibold transition-colors",
                    isFollowing
                      ? "border-primary bg-primary text-primary-foreground"
                      : "border-primary bg-card text-primary hover:bg-accent"
                  )}
                >
                  {isFollowing ? "Following" : "Follow"}
                </button>
              </div>
            </div>

            {/* Product Details Summary on Desktop */}
            <p className="hidden text-sm leading-relaxed text-muted-foreground md:block">
              {product.description}
            </p>
          </div>
        </div>

        {/* Full-width Reviews section (Page 12 & mobile below) */}
        <section
          aria-labelledby="reviews-heading"
          className="mt-8 border-t border-border pt-6 md:mt-10"
        >
          <div className="flex items-center justify-between">
            <h2
              id="reviews-heading"
              className="text-base font-bold text-foreground md:text-lg"
            >
              Reviews
            </h2>
            <span className="flex items-center gap-1 text-xs font-medium text-muted-foreground">
              <Star
                className="size-3.5 fill-amber-400 text-amber-400"
                aria-hidden="true"
              />
              {product.rating.toFixed(1)} ({product.reviewCount})
            </span>
          </div>

          {product.reviews.length === 0 ? (
            <p className="mt-3 text-sm text-muted-foreground">
              No written reviews yet for this item.
            </p>
          ) : (
            <ul className="mt-4 divide-y divide-border">
              {product.reviews.map((review) => (
                <li key={review.id} className="py-4 first:pt-2">
                  <div className="flex items-center gap-2 text-xs">
                    <span className="font-bold text-foreground">
                      {review.author}
                    </span>
                    <span className="text-muted-foreground">
                      {review.rating} stars
                    </span>
                  </div>
                  <p className="mt-1 text-sm text-muted-foreground">
                    {review.comment}
                  </p>
                </li>
              ))}
            </ul>
          )}

          <ProductReviewForm productId={product.id} />
        </section>
      </div>

      {/* Fixed Mobile Bottom Action Bar (Page 2) */}
      <div className="fixed inset-x-0 bottom-0 z-30 flex items-center gap-2 border-t border-border bg-card px-4 py-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] sm:gap-2.5 md:hidden">
        <button
          type="button"
          onClick={handleChat}
          aria-label={`Chat with ${shop.name}`}
          className="flex size-11 shrink-0 items-center justify-center rounded-full border border-primary bg-card text-primary"
        >
          <MessageCircle className="size-5" aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={handleAddToCart}
          disabled={isOutOfStock}
          className="min-h-11 flex-1 whitespace-nowrap rounded-full border border-primary bg-card px-3 text-xs font-semibold text-primary disabled:cursor-not-allowed disabled:opacity-50 sm:px-4 sm:text-sm"
        >
          {isOutOfStock ? "Out of stock" : "Add to cart"}
        </button>
        <button
          type="button"
          onClick={handleBuyNow}
          disabled={isOutOfStock}
          className="min-h-11 flex-1 whitespace-nowrap rounded-full bg-primary px-3 text-xs font-semibold text-primary-foreground disabled:cursor-not-allowed disabled:opacity-50 sm:px-4 sm:text-sm"
        >
          {isOutOfStock ? "Unavailable" : "Buy now"}
        </button>
      </div>
    </AppShell>
  );
}

function ProductReviewForm({ productId }: { productId: string }) {
  const { user, refreshAccount } = useGiftStore();
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState("");
  const [submitting, setSubmitting] = useState(false);

  if (!user || user.role === "GUEST") {
    return (
      <div className="mt-5 rounded-xl border border-border bg-card p-4 text-xs text-muted-foreground">
        <Link
          href={`/auth/login?next=/products/${productId}`}
          className="font-semibold text-primary hover:underline"
        >
          Sign in
        </Link>{" "}
        to leave a review for this gift.
      </div>
    );
  }

  if (user.role !== "CUSTOMER") {
    return null;
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = comment.trim();
    if (trimmed.length < 3) {
      toast.error("Please write at least 3 characters for your review.");
      return;
    }
    setSubmitting(true);
    try {
      await api.post(`/api/products/${productId}/reviews`, {
        rating,
        comment: trimmed,
      });
      setComment("");
      setRating(5);
      toast.success("Thank you! Your review has been posted.");
      await refreshAccount();
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Could not submit review."
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="mt-5 rounded-xl border border-border bg-card p-4"
    >
      <h3 className="text-xs font-bold text-foreground">Write a review</h3>
      <div className="mt-2.5 flex items-center gap-1">
        {[1, 2, 3, 4, 5].map((value) => (
          <button
            key={value}
            type="button"
            onClick={() => setRating(value)}
            aria-label={`${value} star${value === 1 ? "" : "s"}`}
            className="p-0.5"
          >
            <Star
              className={cn(
                "size-4 transition-colors",
                value <= rating
                  ? "fill-amber-400 text-amber-400"
                  : "text-muted-foreground/40"
              )}
            />
          </button>
        ))}
        <span className="ml-2 text-xs text-muted-foreground">
          {rating} / 5
        </span>
      </div>
      <textarea
        value={comment}
        onChange={(e) => setComment(e.target.value)}
        rows={3}
        maxLength={600}
        placeholder="Share what you liked about this gift..."
        className="mt-2.5 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/40"
      />
      <div className="mt-2.5 flex justify-end">
        <button
          type="submit"
          disabled={submitting}
          className="min-h-9 rounded-full bg-primary px-5 text-xs font-semibold text-primary-foreground disabled:opacity-60"
        >
          {submitting ? "Posting…" : "Post review"}
        </button>
      </div>
    </form>
  );
}
