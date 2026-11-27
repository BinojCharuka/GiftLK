"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useGiftStore } from "@/context/GiftStoreContext";
import { AppShell } from "@/components/shared/AppShell";
import { StoryAvatarRow } from "@/components/shared/StoryAvatarRow";
import { GiftAIPromptSection } from "@/components/features/ai-gift-finder/GiftAIPromptSection";
import { CategoryPills } from "@/components/shared/CategoryPills";
import {
  BuildPromoBanner,
  OpenShopBanner,
} from "@/components/shared/PromoBanner";
import { ProductCard } from "@/components/shared/ProductCard";
import type { CategorySlug } from "@/types";

export default function HomePage() {
  const { products } = useGiftStore();
  const [selectedCategory, setSelectedCategory] = useState<CategorySlug | null>(
    null
  );

  const readyMadeBoxes = useMemo(() => {
    const boxes = products.filter((p) => p.type === "box");
    const filtered = selectedCategory
      ? boxes.filter((p) => p.categories.includes(selectedCategory))
      : boxes;
    return filtered.slice(0, 4);
  }, [products, selectedCategory]);

  const newArrivals = useMemo(() => {
    const boxes = products.filter((p) => p.type === "box" && p.isNewArrival);
    const filtered = selectedCategory
      ? boxes.filter((p) => p.categories.includes(selectedCategory))
      : boxes;
    // Rotate order slightly on New arrivals to mirror Page 10 variety while showing real items
    return filtered.slice(0, 4);
  }, [products, selectedCategory]);

  return (
    <AppShell showMobileTopBar showMobileBottomNav>
      <div className="mx-auto flex max-w-[1200px] flex-col gap-5 px-4 pt-2 md:gap-7 md:px-6 md:pt-6">
        <h1 className="visually-hidden">
          GiftLK — Gift boxes and custom hampers from Sri Lankan sellers
        </h1>

        {/* Story circles */}
        <section aria-label="Featured shop stories">
          <StoryAvatarRow showYourStory />
        </section>

        {/* Conversational AI Gift Finder prompt bar near Story Section */}
        <GiftAIPromptSection />

        {/* Mobile category pills sit above promo banner (Page 1); Desktop sits below split hero (Page 10) */}
        <section aria-label="Gift occasions" className="md:hidden">
          <CategoryPills
            activeCategory={selectedCategory}
            onSelect={setSelectedCategory}
          />
        </section>

        {/* Hero Promo Banners */}
        <section aria-label="Build your own gift box">
          <div className="md:hidden">
            <BuildPromoBanner variant="mobile" />
          </div>
          <div className="hidden md:grid md:grid-cols-[1.35fr_1fr] md:gap-4">
            <BuildPromoBanner variant="desktop" />
            <OpenShopBanner />
          </div>
        </section>

        {/* Desktop category pills */}
        <section aria-label="Gift occasions filter" className="hidden md:block">
          <CategoryPills
            activeCategory={selectedCategory}
            onSelect={setSelectedCategory}
          />
        </section>

        {/* Ready-made gift boxes */}
        <section aria-labelledby="ready-made-heading">
          <div className="mb-3.5 flex items-center justify-between gap-2">
            <h2
              id="ready-made-heading"
              className="text-base font-bold tracking-tight text-foreground md:text-lg"
            >
              Ready-made gift boxes
            </h2>
            <Link
              href={
                selectedCategory
                  ? `/explore?type=box&category=${encodeURIComponent(selectedCategory)}`
                  : "/explore?type=box"
              }
              className="shrink-0 text-xs font-semibold text-primary hover:underline md:text-sm"
            >
              See all
            </Link>
          </div>

          {readyMadeBoxes.length === 0 ? (
            <div className="rounded-2xl border border-border bg-card p-6 text-center text-sm text-muted-foreground">
              No gift boxes in {selectedCategory}.{" "}
              <button
                type="button"
                onClick={() => setSelectedCategory(null)}
                className="font-semibold text-primary underline"
              >
                Show all boxes
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3 sm:gap-3.5 md:grid-cols-4 md:gap-5">
              {readyMadeBoxes.map((product, idx) => (
                <ProductCard
                  key={product.id}
                  product={product}
                  priorityRole={idx === 0 ? "lcp" : idx < 2 ? "eager" : "lazy"}
                />
              ))}
            </div>
          )}
        </section>

        {/* New arrivals (below the fold: deferred rendering + lazy images) */}
        <section
          aria-labelledby="new-arrivals-heading"
          className="gift-defer-section"
        >
          <div className="mb-3.5 flex items-center justify-between gap-2">
            <h2
              id="new-arrivals-heading"
              className="text-base font-bold tracking-tight text-foreground md:text-lg"
            >
              New arrivals
            </h2>
            <Link
              href="/explore?sort=newest"
              className="shrink-0 text-xs font-semibold text-primary hover:underline md:text-sm"
            >
              See all
            </Link>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:gap-3.5 md:grid-cols-4 md:gap-5">
            {newArrivals.map((product) => (
              <ProductCard
                key={`new-${product.id}`}
                product={product}
                priorityRole="lazy"
              />
            ))}
          </div>
        </section>
      </div>
    </AppShell>
  );
}
