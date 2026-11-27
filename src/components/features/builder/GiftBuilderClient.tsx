"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { GiftImage } from "@/components/shared/GiftImage";
import { motion } from "framer-motion";
import { Check, ChevronLeft, Plus, Sparkles, X } from "lucide-react";
import { toast } from "sonner";
import { useGiftStore } from "@/context/GiftStoreContext";
import {
  BUILDER_BOX_SIZES,
  BUILDER_CATEGORIES,
  formatRs,
} from "@/data/mockData";
import { AppShell } from "@/components/shared/AppShell";
import { StepTransition } from "@/components/motion/MotionPrimitives";
import { cn } from "@/lib/utils";
import type { BuilderCategory, CustomBoxConfig } from "@/types";

const RIBBON_OPTIONS: Array<{
  id: CustomBoxConfig["ribbonColor"];
  swatch: string;
}> = [
  { id: "Crimson", swatch: "#C93A56" },
  { id: "Blush", swatch: "#F9CAD4" },
  { id: "Gold", swatch: "#FBE3B5" },
  { id: "Sage", swatch: "#D9E8D5" },
];

export function GiftBuilderClient() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const {
    shops,
    builderItems,
    builderDraft,
    setBuilderStep,
    selectBuilderShop,
    selectBuilderSize,
    toggleBuilderItem,
    updateBuilderPersonalization,
    addCustomBoxToCart,
    saveCustomBox,
  } = useGiftStore();

  const [activeCategory, setActiveCategory] = useState<BuilderCategory | null>(
    null
  );

  // Sync ?shop= or ?step= query params if navigated from Shop Card or Story
  useEffect(() => {
    const shopParam = searchParams.get("shop");
    if (shopParam && shops.some((s) => s.id === shopParam)) {
      selectBuilderShop(shopParam);
    }
  }, [searchParams, selectBuilderShop, shops]);

  const selectedShop = useMemo(
    () => shops.find((s) => s.id === builderDraft.shopId) ?? shops[0],
    [builderDraft.shopId, shops]
  );

  const selectedSize = useMemo(
    () =>
      BUILDER_BOX_SIZES.find((s) => s.id === builderDraft.sizeId) ??
      BUILDER_BOX_SIZES[1],
    [builderDraft.sizeId]
  );

  const shopItems = useMemo(() => {
    const availableItems = builderItems.filter(
      (item) => item.isAvailable !== false && (item.stockQuantity ?? 1) > 0
    );
    const forShop = availableItems.filter(
      (item) => item.shopId === selectedShop.id
    );
    const base = forShop.length > 0 ? forShop : availableItems.slice(0, 6);
    if (!activeCategory) return base;
    const filtered = base.filter((item) => item.category === activeCategory);
    return filtered.length > 0 ? filtered : base;
  }, [activeCategory, builderItems, selectedShop.id]);

  const itemsTotal = useMemo(
    () => builderDraft.items.reduce((sum, item) => sum + item.price, 0),
    [builderDraft.items]
  );

  const grandTotal = itemsTotal + selectedSize.price;

  const handleToggleItem = (item: (typeof builderItems)[number]) => {
    const res = toggleBuilderItem(item);
    if (res.limitReached) {
      toast.error(
        `${selectedSize.name} fits up to ${selectedSize.maxItems} items. Switch to a larger box or remove an item.`
      );
    }
  };

  const handleBack = () => {
    if (builderDraft.step > 1) {
      setBuilderStep((builderDraft.step - 1) as 1 | 2 | 3 | 4);
    } else {
      router.back();
    }
  };

  const handleFinishAddToCart = async () => {
    if (builderDraft.items.length === 0) {
      toast.error("Please add at least 1 item to your gift box.");
      setBuilderStep(3);
      return;
    }
    const res = await addCustomBoxToCart("/cart");
    if (!res.ok) {
      if (res.requiresAuth && res.redirectUrl) {
        toast.info("Sign in to add your custom gift box to cart");
        router.push(res.redirectUrl);
        return;
      }
      toast.error(res.error || "Could not add custom box to cart");
      return;
    }
    toast.success(`Custom ${selectedShop.name} box added to cart`);
    router.push("/cart");
  };

  const handleSaveForLater = async () => {
    const res = await saveCustomBox("/build");
    if (!res.ok) {
      toast.info(res.error || "Sign in to save custom gift boxes");
      router.push(res.redirectUrl || "/auth/login?redirect=/build");
      return;
    }
    toast.success("Saved to your custom boxes in Profile");
  };

  const stepSubtitles: Record<1 | 2 | 3 | 4, string> = {
    1: "Step 1 of 4 · Choose a shop",
    2: `Step 2 of 4 · Choose box size`,
    3: `Step 3 of 4 · Add items from ${selectedShop.name}`,
    4: `Step 4 of 4 · Personalise`,
  };

  const showMobileBottomNav = builderDraft.step === 1;

  return (
    <AppShell showMobileBottomNav={showMobileBottomNav}>
      <div
        className={cn(
          "mx-auto max-w-[1200px] px-4 pt-5 md:px-6 md:pt-8",
          builderDraft.step > 1 ? "pb-28 md:pb-12" : "pb-24 md:pb-12"
        )}
      >
        {/* Builder Header */}
        <div className="flex items-center gap-3">
          {builderDraft.step > 1 && (
            <button
              type="button"
              onClick={handleBack}
              aria-label="Previous step"
              className="flex size-10 shrink-0 items-center justify-center rounded-full border border-border bg-card text-foreground transition-colors hover:bg-muted md:hidden"
            >
              <ChevronLeft className="size-5" aria-hidden="true" />
            </button>
          )}
          <div className="min-w-0">
            <h1 className="text-xl font-bold tracking-tight text-foreground md:text-[26px]">
              Build your box
            </h1>
            <p className="mt-0.5 text-xs text-muted-foreground md:text-sm">
              <span className="md:hidden">
                {builderDraft.step === 3
                  ? `Step 3 of 4 · ${selectedShop.name}`
                  : stepSubtitles[builderDraft.step]}
              </span>
              <span className="hidden md:inline">
                {stepSubtitles[builderDraft.step]}
              </span>
            </p>
          </div>

          {builderDraft.step > 1 && (
            <button
              type="button"
              onClick={handleBack}
              className="ml-auto hidden items-center gap-1 rounded-full border border-border bg-card px-4 py-1.5 text-xs font-medium text-foreground hover:border-primary/40 md:inline-flex"
            >
              <ChevronLeft className="size-3.5" aria-hidden="true" />
              Back
            </button>
          )}
        </div>

        {/* 4-segment Progress Bar (Pages 3, 5, 13) */}
        <nav aria-label="Gift box progress" className="mt-4">
          <ol className="grid grid-cols-4 gap-2">
            {([1, 2, 3, 4] as const).map((stepNum) => {
              const isDoneOrCurrent = stepNum <= builderDraft.step;
              const isClickable = stepNum <= builderDraft.step;
              return (
                <li key={stepNum}>
                  <button
                    type="button"
                    disabled={!isClickable}
                    onClick={() => isClickable && setBuilderStep(stepNum)}
                    aria-current={builderDraft.step === stepNum ? "step" : undefined}
                    aria-label={`Step ${stepNum} of 4`}
                    className="relative block h-1.5 w-full overflow-hidden rounded-full bg-border"
                  >
                    <motion.span
                      aria-hidden="true"
                      initial={false}
                      animate={{ scaleX: isDoneOrCurrent ? 1 : 0 }}
                      transition={{ duration: 0.32, ease: [0.16, 1, 0.3, 1] }}
                      className="absolute inset-0 origin-left rounded-full bg-primary"
                    />
                  </button>
                </li>
              );
            })}
          </ol>
        </nav>

        <StepTransition stepKey={builderDraft.step} className="mt-5">
          {/* STEP 1: CHOOSE A SHOP (Page 5) */}
          {builderDraft.step === 1 && (
            <div className="max-w-[680px]">
              <p className="text-sm text-muted-foreground">
                Your box is packed by one seller, so pick the shop whose items
                you like.
              </p>

              <div className="mt-4 flex flex-col gap-3">
                {shops.slice(0, 4).map((shop) => {
                  const isSelected = shop.id === builderDraft.shopId;
                  return (
                    <button
                      key={shop.id}
                      type="button"
                      onClick={() => selectBuilderShop(shop.id)}
                      aria-pressed={isSelected}
                      className={cn(
                        "flex w-full items-center justify-between gap-3 rounded-2xl border bg-card p-4 text-left transition-colors",
                        isSelected
                          ? "border-[1.5px] border-primary"
                          : "border-border hover:border-primary/40"
                      )}
                    >
                      <div className="flex min-w-0 items-center gap-3.5">
                        <span
                          className="flex size-12 shrink-0 items-center justify-center rounded-full text-sm font-bold text-foreground"
                          style={{ backgroundColor: shop.pastelBg }}
                        >
                          {shop.initials}
                        </span>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-bold text-foreground md:text-base">
                            {shop.name}
                          </p>
                          <p className="mt-0.5 truncate text-xs text-muted-foreground">
                            {shop.district} · {shop.rating.toFixed(1)} ·{" "}
                            {shop.itemCount} items
                          </p>
                        </div>
                      </div>

                      <span className="shrink-0 text-xs font-bold text-primary md:text-sm">
                        {isSelected ? "Selected" : "Select"}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="mt-6 hidden md:block">
                <button
                  type="button"
                  onClick={() => setBuilderStep(2)}
                  className="min-h-12 rounded-full bg-primary px-8 text-sm font-semibold text-primary-foreground transition-opacity hover:opacity-95"
                >
                  Continue with {selectedShop.name}
                </button>
              </div>
            </div>
          )}

          {/* STEP 2: CHOOSE BOX SIZE */}
          {builderDraft.step === 2 && (
            <div className="max-w-[680px]">
              <p className="text-sm text-muted-foreground">
                Pick the box size for your {selectedShop.name} items.
              </p>

              <div className="mt-4 flex flex-col gap-3">
                {BUILDER_BOX_SIZES.map((boxSize) => {
                  const isSelected = boxSize.id === builderDraft.sizeId;
                  return (
                    <button
                      key={boxSize.id}
                      type="button"
                      onClick={() => selectBuilderSize(boxSize.id)}
                      aria-pressed={isSelected}
                      className={cn(
                        "flex w-full items-center justify-between gap-4 rounded-2xl border bg-card p-4 text-left transition-colors",
                        isSelected
                          ? "border-[1.5px] border-primary"
                          : "border-border hover:border-primary/40"
                      )}
                    >
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-bold text-foreground md:text-base">
                          {boxSize.name}
                        </p>
                        <p className="mt-0.5 text-xs text-muted-foreground">
                          Fits up to {boxSize.maxItems} items ·{" "}
                          {boxSize.dimensions}
                        </p>
                      </div>
                      <div className="shrink-0 text-right">
                        <p className="tabular-nums text-sm font-bold text-primary">
                          {formatRs(boxSize.price)}
                        </p>
                        <p className="text-xs font-semibold text-primary">
                          {isSelected ? "Selected" : "Select"}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="mt-6 hidden md:block">
                <button
                  type="button"
                  onClick={() => setBuilderStep(3)}
                  className="min-h-12 rounded-full bg-primary px-8 text-sm font-semibold text-primary-foreground transition-opacity hover:opacity-95"
                >
                  Continue to add items
                </button>
              </div>
            </div>
          )}

          {/* STEP 3: ADD ITEMS (Pages 3 & 13) */}
          {builderDraft.step === 3 && (
            <div>
              {/* Mobile Slot Preview Tray (Page 3) */}
              <div className="rounded-2xl border border-dashed border-primary/60 bg-card p-4 md:hidden">
                <p className="text-xs font-bold text-foreground">
                  {selectedSize.name} · {builderDraft.items.length} of{" "}
                  {selectedSize.maxItems} items
                </p>
                <div
                  className="mt-3 grid gap-2"
                  style={{
                    gridTemplateColumns: `repeat(${Math.min(
                      selectedSize.maxItems,
                      5
                    )}, minmax(0, 1fr))`,
                  }}
                >
                  {Array.from({ length: selectedSize.maxItems }).map(
                    (_, slotIdx) => {
                      const item = builderDraft.items[slotIdx];
                      return (
                        <div
                          key={slotIdx}
                          className={cn(
                            "relative aspect-square overflow-hidden rounded-xl",
                            item
                              ? "border border-border"
                              : "border border-dashed border-muted-foreground/50 bg-background/50"
                          )}
                          style={
                            item
                              ? { backgroundColor: item.pastelBg }
                              : undefined
                          }
                        >
                          {item && (
                            <motion.button
                              key={item.id}
                              type="button"
                              initial={{ scale: 0.65, opacity: 0 }}
                              animate={{ scale: 1, opacity: 1 }}
                              transition={{
                                type: "spring",
                                stiffness: 420,
                                damping: 24,
                              }}
                              onClick={() => handleToggleItem(item)}
                              aria-label={`Remove ${item.name} from box`}
                              className="relative size-full"
                            >
                              <GiftImage
                                src={item.image}
                                alt={item.name}
                                fill
                                priorityRole="deferred"
                                sizes="64px"
                                className="object-cover"
                              />
                              <span className="absolute right-1 top-1 flex size-4 items-center justify-center rounded-full bg-black/50 text-white">
                                <X className="size-2.5" aria-hidden="true" />
                              </span>
                            </motion.button>
                          )}
                        </div>
                      );
                    }
                  )}
                </div>
              </div>

              {/* Category Filter Pills */}
              <ul
                className="no-scrollbar mt-4 flex items-center gap-2 overflow-x-auto py-1 md:mt-0"
                aria-label="Item categories"
              >
                {BUILDER_CATEGORIES.map((category) => {
                  const isActive = activeCategory === category;
                  return (
                    <li key={category} className="shrink-0">
                      <button
                        type="button"
                        aria-pressed={isActive}
                        onClick={() =>
                          setActiveCategory(isActive ? null : category)
                        }
                        className={cn(
                          "min-h-9 shrink-0 rounded-full border px-4 py-1.5 text-xs font-semibold transition-colors md:text-sm",
                          isActive
                            ? "border-primary bg-primary text-primary-foreground"
                            : "border-border bg-card text-foreground hover:border-primary/40"
                        )}
                      >
                        {category}
                      </button>
                    </li>
                  );
                })}
              </ul>

              {/* Items + Desktop Summary Card Split (Page 13) */}
              <div className="mt-4 grid grid-cols-1 gap-6 md:mt-5 md:grid-cols-[1.85fr_1fr] md:items-start">
                {/* Item Cards Grid (1 col mobile, 2 cols desktop) */}
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2 md:gap-4">
                  {shopItems.map((item) => {
                    const isAdded = builderDraft.items.some(
                      (entry) => entry.id === item.id
                    );
                    return (
                      <div
                        key={item.id}
                        className="flex items-center justify-between gap-3 rounded-2xl border border-border bg-card p-3.5"
                      >
                        <div className="flex min-w-0 items-center gap-3.5">
                          <div
                            className="relative size-14 shrink-0 overflow-hidden rounded-xl"
                            style={{ backgroundColor: item.pastelBg }}
                          >
                            <GiftImage
                              src={item.image}
                              alt={item.name}
                              fill
                              priorityRole="lazy"
                              sizes="56px"
                              className="object-cover"
                            />
                          </div>
                          <div className="min-w-0">
                            <h2 className="truncate text-sm font-bold text-foreground">
                              {item.name}
                            </h2>
                            <p className="tabular-nums mt-0.5 text-xs font-bold text-primary md:text-sm">
                              {formatRs(item.price)}
                            </p>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => handleToggleItem(item)}
                          aria-label={
                            isAdded
                              ? `Remove ${item.name}`
                              : `Add ${item.name}`
                          }
                          aria-pressed={isAdded}
                          className={cn(
                            "flex size-10 shrink-0 items-center justify-center rounded-full text-white transition-transform active:scale-95",
                            isAdded
                              ? "bg-toggle-checked"
                              : "bg-primary hover:opacity-95"
                          )}
                        >
                          {isAdded ? (
                            <Check className="size-4" aria-hidden="true" />
                          ) : (
                            <Plus className="size-4" aria-hidden="true" />
                          )}
                        </button>
                      </div>
                    );
                  })}
                </div>

                {/* Desktop Sticky "Your box" Summary Card (Page 13) */}
                <aside
                  aria-label="Your box summary"
                  className="hidden rounded-2xl border border-border bg-card p-5 md:sticky md:top-24 md:block"
                >
                  <h2 className="text-base font-bold text-foreground">
                    Your box
                  </h2>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {selectedShop.name} · {selectedSize.shortLabel} ·{" "}
                    {builderDraft.items.length} of {selectedSize.maxItems} items
                  </p>

                  {/* Slot Squares */}
                  <div className="mt-4 grid grid-cols-5 gap-2">
                    {Array.from({ length: selectedSize.maxItems }).map(
                      (_, slotIdx) => {
                        const item = builderDraft.items[slotIdx];
                        return (
                          <div
                            key={slotIdx}
                            className={cn(
                              "relative aspect-square overflow-hidden rounded-xl",
                              item
                                ? "border border-border"
                                : "border border-dashed border-muted-foreground/45"
                            )}
                            style={
                              item
                                ? { backgroundColor: item.pastelBg }
                                : undefined
                            }
                          >
                            {item && (
                              <motion.div
                                key={item.id}
                                initial={{ scale: 0.65, opacity: 0 }}
                                animate={{ scale: 1, opacity: 1 }}
                                transition={{
                                  type: "spring",
                                  stiffness: 420,
                                  damping: 24,
                                }}
                                className="relative size-full"
                              >
                                <GiftImage
                                  src={item.image}
                                  alt={item.name}
                                  fill
                                  priorityRole="deferred"
                                  sizes="56px"
                                  className="object-cover"
                                />
                              </motion.div>
                            )}
                          </div>
                        );
                      }
                    )}
                  </div>

                  {/* Line Items */}
                  <ul className="mt-4 flex flex-col gap-1.5 text-xs text-muted-foreground">
                    {builderDraft.items.map((item) => (
                      <li
                        key={item.id}
                        className="flex items-center justify-between gap-2"
                      >
                        <span className="truncate">
                          {item.name} · {formatRs(item.price)}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleToggleItem(item)}
                          aria-label={`Remove ${item.name}`}
                          className="text-muted-foreground hover:text-primary"
                        >
                          <X className="size-3.5" aria-hidden="true" />
                        </button>
                      </li>
                    ))}
                    <li className="pt-0.5">
                      Box ({selectedSize.shortLabel}) ·{" "}
                      {formatRs(selectedSize.price)}
                    </li>
                  </ul>

                  <div className="mt-4 flex items-center justify-between border-t border-border pt-4">
                    <span className="text-sm font-bold text-foreground">
                      Total
                    </span>
                    <span className="tabular-nums text-base font-extrabold text-foreground">
                      {formatRs(grandTotal)}
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => setBuilderStep(4)}
                    className="mt-4 min-h-11 w-full rounded-full bg-primary px-5 text-sm font-semibold text-primary-foreground transition-opacity hover:opacity-95"
                  >
                    Next: personalise
                  </button>
                </aside>
              </div>
            </div>
          )}

          {/* STEP 4: PERSONALISE & REVIEW */}
          {builderDraft.step === 4 && (
            <div className="grid grid-cols-1 gap-6 md:grid-cols-[1.4fr_1fr] md:items-start">
              <div className="flex flex-col gap-5 rounded-2xl border border-border bg-card p-5">
                <div>
                  <h2 className="text-base font-bold text-foreground">
                    Ribbon colour
                  </h2>
                  <div className="mt-3 flex flex-wrap gap-2.5">
                    {RIBBON_OPTIONS.map((ribbon) => {
                      const active = builderDraft.ribbonColor === ribbon.id;
                      return (
                        <button
                          key={ribbon.id}
                          type="button"
                          onClick={() =>
                            updateBuilderPersonalization({
                              ribbonColor: ribbon.id,
                            })
                          }
                          aria-pressed={active}
                          className={cn(
                            "inline-flex min-h-10 items-center gap-2 rounded-full border px-4 py-1.5 text-sm font-medium transition-colors",
                            active
                              ? "border-primary bg-primary text-primary-foreground"
                              : "border-border bg-card text-foreground hover:border-primary/40"
                          )}
                        >
                          <span
                            className="size-3.5 rounded-full border border-black/10"
                            style={{ backgroundColor: ribbon.swatch }}
                            aria-hidden="true"
                          />
                          {ribbon.id}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="flex flex-col gap-1.5">
                  <label
                    htmlFor="builder-card-msg"
                    className="text-sm font-bold text-foreground"
                  >
                    Greeting card message
                  </label>
                  <textarea
                    id="builder-card-msg"
                    rows={3}
                    maxLength={180}
                    value={builderDraft.cardMessage}
                    onChange={(e) =>
                      updateBuilderPersonalization({
                        cardMessage: e.target.value,
                      })
                    }
                    placeholder="Write a warm birthday or celebration note..."
                    className="w-full rounded-2xl border border-border bg-background p-3.5 text-sm text-foreground placeholder:text-muted-foreground focus:border-primary"
                  />
                  <span className="text-right text-xs text-muted-foreground">
                    {builderDraft.cardMessage.length}/180
                  </span>
                </div>
              </div>

              {/* Final Box Review Card */}
              <div className="rounded-2xl border border-border bg-card p-5">
                <div className="flex items-center gap-2 text-primary">
                  <Sparkles className="size-4" aria-hidden="true" />
                  <h2 className="text-base font-bold text-foreground">
                    Box summary
                  </h2>
                </div>
                <p className="mt-1 text-xs text-muted-foreground">
                  {selectedShop.name} · {selectedSize.name} ·{" "}
                  {builderDraft.ribbonColor} ribbon
                </p>

                <ul className="mt-4 divide-y divide-border text-sm">
                  {builderDraft.items.map((item) => (
                    <li
                      key={item.id}
                      className="flex items-center justify-between gap-3 py-2"
                    >
                      <span className="min-w-0 truncate text-foreground">
                        {item.name}
                      </span>
                      <span className="tabular-nums shrink-0 text-muted-foreground">
                        {formatRs(item.price)}
                      </span>
                    </li>
                  ))}
                  <li className="flex items-center justify-between gap-3 py-2">
                    <span className="min-w-0 truncate text-foreground">
                      {selectedSize.name} packaging
                    </span>
                    <span className="tabular-nums shrink-0 text-muted-foreground">
                      {formatRs(selectedSize.price)}
                    </span>
                  </li>
                </ul>

                <div className="mt-3 flex items-center justify-between border-t border-border pt-3">
                  <span className="text-base font-bold text-foreground">
                    Total
                  </span>
                  <span className="tabular-nums text-lg font-extrabold text-primary">
                    {formatRs(grandTotal)}
                  </span>
                </div>

                <div className="mt-5 flex flex-col gap-2.5">
                  <button
                    type="button"
                    onClick={handleFinishAddToCart}
                    className="min-h-12 w-full rounded-full bg-primary px-6 text-sm font-semibold text-primary-foreground transition-opacity hover:opacity-95"
                  >
                    Add box to cart
                  </button>
                  <button
                    type="button"
                    onClick={handleSaveForLater}
                    className="min-h-11 w-full rounded-full border border-primary bg-card px-6 text-sm font-semibold text-primary transition-colors hover:bg-accent"
                  >
                    Save box for later
                  </button>
                </div>
              </div>
            </div>
          )}
        </StepTransition>
      </div>

      {/* Mobile Sticky Bottom CTA Bar across Steps 1-3 */}
      {builderDraft.step === 1 && (
        <div className="fixed inset-x-0 bottom-[calc(3.5rem+env(safe-area-inset-bottom))] z-20 bg-background/95 px-4 py-3 backdrop-blur-xs md:hidden">
          <button
            type="button"
            onClick={() => setBuilderStep(2)}
            className="min-h-12 w-full rounded-full bg-primary px-6 text-sm font-semibold text-primary-foreground shadow-sm"
          >
            Continue with {selectedShop.name}
          </button>
        </div>
      )}

      {builderDraft.step === 2 && (
        <div className="fixed inset-x-0 bottom-0 z-30 flex items-center justify-between gap-4 border-t border-border bg-card px-4 py-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] md:hidden">
          <div className="min-w-0">
            <p className="text-xs text-muted-foreground">Box packaging</p>
            <p className="tabular-nums text-lg font-extrabold text-foreground">
              {formatRs(selectedSize.price)}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setBuilderStep(3)}
            className="min-h-11 shrink-0 rounded-full bg-primary px-7 text-sm font-semibold text-primary-foreground sm:px-8"
          >
            Next
          </button>
        </div>
      )}

      {builderDraft.step === 3 && (
        <div className="fixed inset-x-0 bottom-0 z-30 flex items-center justify-between gap-4 border-t border-border bg-card px-4 py-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] md:hidden">
          <div className="min-w-0">
            <p className="truncate text-xs text-muted-foreground">
              Total with box {formatRs(selectedSize.price)}
            </p>
            <p className="tabular-nums text-lg font-extrabold text-foreground">
              {formatRs(grandTotal)}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setBuilderStep(4)}
            className="min-h-11 shrink-0 rounded-full bg-primary px-7 text-sm font-semibold text-primary-foreground sm:px-8"
          >
            Next
          </button>
        </div>
      )}
    </AppShell>
  );
}
