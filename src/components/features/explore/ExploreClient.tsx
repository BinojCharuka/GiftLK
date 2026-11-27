"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { CheckCircle2, ChevronLeft, ChevronRight, Loader2, SlidersHorizontal, Star } from "lucide-react";
import { useGiftStore } from "@/context/GiftStoreContext";
import { AppShell } from "@/components/shared/AppShell";
import { SearchBar } from "@/components/shared/SearchBar";
import { ProductCard } from "@/components/shared/ProductCard";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { cn } from "@/lib/utils";
import type { CategorySlug, District, Product } from "@/types";

type ExploreTab = "boxes" | "items" | "shops";
type SortOption = "newest" | "price-asc" | "price-desc" | "rating";

const SORT_LABELS: Record<SortOption, string> = {
  newest: "Sort: Newest",
  "price-asc": "Price: Low-High",
  "price-desc": "Price: High-Low",
  rating: "Top rated",
};

const FILTER_DISTRICTS: District[] = ["Colombo", "Kandy", "Galle"];
const SEARCH_PAGE_LIMIT = 20;

interface SearchResponse {
  products: Product[];
  total: number;
  page: number;
  totalPages: number;
  limit: number;
}

export function ExploreClient() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { shops, followedShops, toggleFollowShop } = useGiftStore();

  const initialQuery = searchParams.get("q") ?? "";
  const initialCategory = (searchParams.get("category") as CategorySlug | null) ?? null;
  const initialShop = searchParams.get("shop") ?? "";
  const initialTypeParam = searchParams.get("type");

  const [query, setQuery] = useState(initialQuery);
  const [activeTab, setActiveTab] = useState<ExploreTab>(
    initialTypeParam === "item" ? "items" : "boxes"
  );
  const [sortBy, setSortBy] = useState<SortOption>("newest");
  const [selectedTypes, setSelectedTypes] = useState<Array<"box" | "item">>(
    initialTypeParam === "item" ? ["item"] : []
  );
  const [selectedDistricts, setSelectedDistricts] = useState<District[]>([]);
  const [minFourStars, setMinFourStars] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState<CategorySlug | null>(
    initialCategory
  );
  const [selectedShopName, setSelectedShopName] = useState(initialShop);
  const [filterSheetOpen, setFilterSheetOpen] = useState(false);

  // Price range state
  const [minPrice, setMinPrice] = useState<string>("");
  const [maxPrice, setMaxPrice] = useState<string>("");

  // Server-side search results & pagination
  const [searchResults, setSearchResults] = useState<Product[]>([]);
  const [searchTotal, setSearchTotal] = useState(0);
  const [searchPage, setSearchPage] = useState(1);
  const [searchTotalPages, setSearchTotalPages] = useState(1);
  const [isSearchLoading, setIsSearchLoading] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);

  // Debounce ref
  const debounceTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Build query params for the search API
  const buildSearchParams = useCallback(
    (page: number) => {
      const params = new URLSearchParams();

      if (query.trim()) params.set("q", query.trim());

      // Type mapping: tab -> API type unless explicit checkbox overrides
      if (selectedTypes.length > 0) {
        // Only send type if a single type is explicitly selected;
        // multiple selected types → "all" (API doesn't support multi-type yet)
        if (selectedTypes.length === 1) {
          params.set("type", selectedTypes[0]);
        } else {
          params.set("type", "all");
        }
      } else if (activeTab === "boxes") {
        params.set("type", "box");
      } else if (activeTab === "items") {
        params.set("type", "item");
      } else {
        params.set("type", "all");
      }

      if (selectedCategory) params.set("categories", selectedCategory);
      if (selectedDistricts.length > 0)
        params.set("district", selectedDistricts[0]); // primary district

      const minP = parseInt(minPrice, 10);
      const maxP = parseInt(maxPrice, 10);
      if (!isNaN(minP) && minP >= 0) params.set("minPrice", String(minP));
      if (!isNaN(maxP) && maxP >= 0) params.set("maxPrice", String(maxP));

      if (minFourStars) params.set("minFourStars", "true");
      params.set("sort", sortBy);
      params.set("page", String(page));
      params.set("limit", String(SEARCH_PAGE_LIMIT));

      return params;
    },
    [
      activeTab,
      minFourStars,
      minPrice,
      maxPrice,
      query,
      selectedCategory,
      selectedDistricts,
      selectedTypes,
      sortBy,
    ]
  );

  const runSearch = useCallback(
    async (page: number, signal?: AbortSignal) => {
      setIsSearchLoading(true);
      setSearchError(null);
      try {
        const params = buildSearchParams(page);
        const resp = await fetch(`/api/products/search?${params.toString()}`, { signal });
        if (!resp.ok) {
          const data = (await resp.json().catch(() => ({}))) as { error?: string };
          throw new Error(data.error ?? `Error ${resp.status}`);
        }
        const data = (await resp.json()) as SearchResponse;
        setSearchResults(data.products);
        setSearchTotal(data.total);
        setSearchPage(data.page);
        setSearchTotalPages(data.totalPages);
      } catch (err) {
        if (err instanceof Error && err.name === "AbortError") return;
        setSearchError(err instanceof Error ? err.message : "Failed to load products");
      } finally {
        setIsSearchLoading(false);
      }
    },
    [buildSearchParams]
  );

  // Debounced search trigger whenever filters change
  useEffect(() => {
    if (activeTab === "shops") return; // shops are client-side

    const controller = new AbortController();
    if (debounceTimer.current) clearTimeout(debounceTimer.current);

    debounceTimer.current = setTimeout(() => {
      setSearchPage(1);
      void runSearch(1, controller.signal);
    }, 300);

    return () => {
      controller.abort();
      if (debounceTimer.current) clearTimeout(debounceTimer.current);
    };
  }, [
    activeTab,
    minFourStars,
    minPrice,
    maxPrice,
    query,
    selectedCategory,
    selectedDistricts,
    selectedTypes,
    sortBy,
    runSearch,
  ]);

  // Paginate without re-triggering debounce
  const goToPage = (page: number) => {
    setSearchPage(page);
    void runSearch(page);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const toggleType = (type: "box" | "item") => {
    setSelectedTypes((prev) =>
      prev.includes(type) ? prev.filter((t) => t !== type) : [...prev, type]
    );
  };

  const toggleDistrict = (district: District) => {
    setSelectedDistricts((prev) =>
      prev.includes(district)
        ? prev.filter((d) => d !== district)
        : [...prev, district]
    );
  };

  const cycleSort = () => {
    const order: SortOption[] = ["newest", "price-asc", "price-desc", "rating"];
    const next = order[(order.indexOf(sortBy) + 1) % order.length];
    setSortBy(next);
  };

  const clearAllFilters = () => {
    setQuery("");
    setSelectedTypes([]);
    setSelectedDistricts([]);
    setMinFourStars(false);
    setSelectedCategory(null);
    setSelectedShopName("");
    setMinPrice("");
    setMaxPrice("");
    setSearchPage(1);
    router.replace("/explore");
  };

  // Shops remain client-side filtered
  const filteredShops = (() => {
    const q = query.trim().toLowerCase();
    return shops.filter((shop) => {
      if (
        selectedDistricts.length > 0 &&
        !selectedDistricts.includes(shop.district)
      ) {
        return false;
      }
      if (minFourStars && shop.rating < 4.0) return false;
      if (q) {
        const hay = `${shop.name} ${shop.district} ${shop.tagline}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  })();

  const resultsCount =
    activeTab === "shops" ? filteredShops.length : searchTotal;
  const uniqueSellerCount =
    activeTab === "shops"
      ? filteredShops.length
      : new Set(searchResults.map((p) => p.shopId)).size;

  const hasActiveFilters =
    Boolean(query.trim()) ||
    selectedTypes.length > 0 ||
    selectedDistricts.length > 0 ||
    minFourStars ||
    Boolean(selectedCategory) ||
    Boolean(selectedShopName) ||
    Boolean(minPrice) ||
    Boolean(maxPrice);

  const filterFormBody = (
    <div className="flex flex-col gap-5">
      <div>
        <h3 className="text-xs font-bold text-foreground">Type</h3>
        <div className="mt-2.5 flex flex-col gap-2.5">
          <label className="flex cursor-pointer items-center gap-2.5 text-sm text-muted-foreground hover:text-foreground">
            <Checkbox
              checked={selectedTypes.includes("box")}
              onCheckedChange={() => toggleType("box")}
            />
            <span>Gift boxes</span>
          </label>
          <label className="flex cursor-pointer items-center gap-2.5 text-sm text-muted-foreground hover:text-foreground">
            <Checkbox
              checked={selectedTypes.includes("item")}
              onCheckedChange={() => toggleType("item")}
            />
            <span>Items</span>
          </label>
        </div>
      </div>

      <div>
        <h3 className="text-xs font-bold text-foreground">District</h3>
        <div className="mt-2.5 flex flex-col gap-2.5">
          {FILTER_DISTRICTS.map((district) => (
            <label
              key={district}
              className="flex cursor-pointer items-center gap-2.5 text-sm text-muted-foreground hover:text-foreground"
            >
              <Checkbox
                checked={selectedDistricts.includes(district)}
                onCheckedChange={() => toggleDistrict(district)}
              />
              <span>{district}</span>
            </label>
          ))}
        </div>
      </div>

      <div>
        <h3 className="text-xs font-bold text-foreground">Price Range (LKR)</h3>
        <div className="mt-2.5 flex items-center gap-2">
          <input
            type="number"
            min={0}
            placeholder="Min"
            value={minPrice}
            onChange={(e) => setMinPrice(e.target.value)}
            className="w-full rounded-lg border border-border bg-background px-3 py-1.5 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/40"
          />
          <span className="shrink-0 text-xs text-muted-foreground">–</span>
          <input
            type="number"
            min={0}
            placeholder="Max"
            value={maxPrice}
            onChange={(e) => setMaxPrice(e.target.value)}
            className="w-full rounded-lg border border-border bg-background px-3 py-1.5 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/40"
          />
        </div>
      </div>

      <div>
        <h3 className="text-xs font-bold text-foreground">Rating</h3>
        <div className="mt-2.5 flex flex-col gap-2.5">
          <label className="flex cursor-pointer items-center gap-2.5 text-sm text-muted-foreground hover:text-foreground">
            <Checkbox
              checked={minFourStars}
              onCheckedChange={(checked) => setMinFourStars(Boolean(checked))}
            />
            <span>4 stars and up</span>
          </label>
        </div>
      </div>

      {hasActiveFilters && (
        <button
          type="button"
          onClick={clearAllFilters}
          className="text-left text-xs font-semibold text-primary hover:underline"
        >
          Clear all filters
        </button>
      )}
    </div>
  );

  // Pagination controls
  const paginationControls =
    activeTab !== "shops" && searchTotalPages > 1 ? (
      <div className="mt-6 flex items-center justify-center gap-3">
        <button
          type="button"
          onClick={() => goToPage(searchPage - 1)}
          disabled={searchPage <= 1}
          aria-label="Previous page"
          className="inline-flex size-9 items-center justify-center rounded-full border border-border bg-card text-foreground transition-colors hover:border-primary/40 disabled:pointer-events-none disabled:opacity-40"
        >
          <ChevronLeft className="size-4" />
        </button>
        <span className="text-sm text-muted-foreground">
          Page {searchPage} of {searchTotalPages}
        </span>
        <button
          type="button"
          onClick={() => goToPage(searchPage + 1)}
          disabled={searchPage >= searchTotalPages}
          aria-label="Next page"
          className="inline-flex size-9 items-center justify-center rounded-full border border-border bg-card text-foreground transition-colors hover:border-primary/40 disabled:pointer-events-none disabled:opacity-40"
        >
          <ChevronRight className="size-4" />
        </button>
      </div>
    ) : null;

  return (
    <AppShell showMobileBottomNav>
      <div className="mx-auto max-w-[1200px] px-4 pt-5 md:px-6 md:pt-8">
        {/* Mobile Header (Page 4) */}
        <div className="md:hidden">
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            Explore
          </h1>
          <div className="mt-3">
            <SearchBar
              defaultValue={query}
              onSearch={setQuery}
              placeholder="gift box"
              inputId="mobile-explore-search"
            />
          </div>

          <div className="mt-3.5 flex flex-wrap items-center gap-2">
            {(["boxes", "items", "shops"] as const).map((tab) => {
              const labels: Record<ExploreTab, string> = {
                boxes: "Boxes",
                items: "Items",
                shops: "Shops",
              };
              const isActive = activeTab === tab;
              return (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setActiveTab(tab)}
                  aria-pressed={isActive}
                  className={cn(
                    "min-h-9 rounded-full border px-4 py-1.5 text-sm font-medium transition-colors",
                    isActive
                      ? "border-primary bg-primary text-primary-foreground"
                      : "border-border bg-card text-foreground"
                  )}
                >
                  {labels[tab]}
                </button>
              );
            })}
          </div>

          <div className="mt-2.5 flex flex-wrap items-center gap-2">
            <Sheet open={filterSheetOpen} onOpenChange={setFilterSheetOpen}>
              <SheetTrigger
                render={
                  <button
                    type="button"
                    className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-border bg-card px-4 py-1.5 text-sm font-medium text-foreground"
                  />
                }
              >
                <SlidersHorizontal className="size-3.5" aria-hidden="true" />
                Filter
              </SheetTrigger>
              <SheetContent side="bottom" className="rounded-t-3xl bg-card">
                <SheetHeader>
                  <SheetTitle>Filters</SheetTitle>
                  <SheetDescription>
                    Narrow down Sri Lankan gift boxes and items.
                  </SheetDescription>
                </SheetHeader>
                <div className="px-4 py-2">{filterFormBody}</div>
                <SheetFooter>
                  <button
                    type="button"
                    onClick={() => setFilterSheetOpen(false)}
                    className="min-h-11 w-full rounded-full bg-primary text-sm font-semibold text-primary-foreground"
                  >
                    Show results
                  </button>
                </SheetFooter>
              </SheetContent>
            </Sheet>

            <button
              type="button"
              onClick={cycleSort}
              className="min-h-9 rounded-full border border-border bg-card px-4 py-1.5 text-sm font-medium text-foreground"
            >
              {SORT_LABELS[sortBy]}
            </button>

            <button
              type="button"
              onClick={() => setFilterSheetOpen(true)}
              className={cn(
                "min-h-9 rounded-full border px-4 py-1.5 text-sm font-medium",
                selectedDistricts.length > 0
                  ? "border-primary bg-accent text-primary"
                  : "border-border bg-card text-foreground"
              )}
            >
              {selectedDistricts.length > 0
                ? selectedDistricts.join(", ")
                : "District"}
            </button>
          </div>

          <p className="mt-4 text-xs text-muted-foreground">
            {isSearchLoading && activeTab !== "shops"
              ? "Searching…"
              : `${resultsCount} results from ${uniqueSellerCount} ${uniqueSellerCount === 1 ? "seller" : "sellers"}`}
          </p>
        </div>

        {/* Desktop Header Row (Page 11) */}
        <div className="hidden md:flex md:items-end md:justify-between md:gap-4">
          <div>
            <h1 className="text-[28px] font-bold tracking-tight text-foreground">
              {query.trim()
                ? `Results for "${query.trim()}"`
                : selectedCategory
                ? `${selectedCategory} gifts`
                : selectedShopName
                ? `${selectedShopName}`
                : 'Results for "gift box"'}
            </h1>
            <p className="mt-1 text-xs text-muted-foreground">
              {isSearchLoading && activeTab !== "shops"
                ? "Searching…"
                : `${resultsCount} results from ${uniqueSellerCount} ${uniqueSellerCount === 1 ? "seller" : "sellers"}`}
            </p>
          </div>

          <div className="flex items-center gap-2.5">
            {(["boxes", "items", "shops"] as const).map((tab) => {
              const labels: Record<ExploreTab, string> = {
                boxes: "Boxes",
                items: "Items",
                shops: "Shops",
              };
              const isActive = activeTab === tab;
              return (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setActiveTab(tab)}
                  aria-pressed={isActive}
                  className={cn(
                    "min-h-9 rounded-full border px-4 py-1.5 text-xs font-semibold transition-colors",
                    isActive
                      ? "border-primary bg-primary text-primary-foreground"
                      : "border-border bg-card text-foreground hover:border-primary/40"
                  )}
                >
                  {labels[tab]}
                </button>
              );
            })}

            <button
              type="button"
              onClick={cycleSort}
              className="min-h-9 rounded-full border border-border bg-card px-4 py-1.5 text-xs font-medium text-foreground hover:border-primary/40"
            >
              {SORT_LABELS[sortBy]}
            </button>
          </div>
        </div>

        {/* Active chip badges if filtered by category/shop */}
        {(selectedCategory || selectedShopName) && (
          <div className="mt-3 flex flex-wrap items-center gap-2">
            {selectedCategory && (
              <button
                type="button"
                onClick={() => setSelectedCategory(null)}
                className="inline-flex items-center gap-1.5 rounded-full bg-accent px-3 py-1 text-xs font-semibold text-primary"
              >
                Category: {selectedCategory} ×
              </button>
            )}
            {selectedShopName && (
              <button
                type="button"
                onClick={() => setSelectedShopName("")}
                className="inline-flex items-center gap-1.5 rounded-full bg-accent px-3 py-1 text-xs font-semibold text-primary"
              >
                Shop: {selectedShopName} ×
              </button>
            )}
          </div>
        )}

        {/* Main Desktop Split / Mobile Grid */}
        <div className="mt-4 md:mt-6 md:grid md:grid-cols-[210px_1fr] md:items-start md:gap-5 lg:grid-cols-[240px_1fr] lg:gap-6">
          {/* Desktop Filters Sidebar (Page 11) */}
          <aside
            aria-label="Filters"
            className="hidden rounded-2xl border border-border bg-card p-5 md:block"
          >
            <h2 className="text-base font-bold text-foreground">Filters</h2>
            <div className="mt-4">{filterFormBody}</div>
          </aside>

          {/* Results Grid */}
          <div className="min-w-0">
            {activeTab === "shops" ? (
              filteredShops.length === 0 ? (
                <div className="rounded-2xl border border-border bg-card p-8 text-center">
                  <p className="text-sm font-medium text-foreground">
                    No shops match your current filters.
                  </p>
                  <button
                    type="button"
                    onClick={clearAllFilters}
                    className="mt-3 rounded-full bg-primary px-5 py-2 text-xs font-semibold text-primary-foreground"
                  >
                    Clear filters
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 md:grid-cols-1 lg:grid-cols-2 xl:grid-cols-3">
                  {filteredShops.map((shop) => {
                    const isFollowing = followedShops.includes(shop.id);
                    return (
                      <div
                        key={shop.id}
                        className="flex flex-col justify-between rounded-2xl border border-border bg-card p-4"
                      >
                        <div className="flex items-start gap-3">
                          <div
                            className="flex size-12 shrink-0 items-center justify-center rounded-full text-sm font-bold text-foreground"
                            style={{ backgroundColor: shop.pastelBg }}
                          >
                            {shop.initials}
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5">
                              <h3 className="truncate text-sm font-bold text-foreground">
                                {shop.name}
                              </h3>
                              {shop.verified && (
                                <CheckCircle2
                                  className="size-3.5 shrink-0 text-primary"
                                  aria-label="Verified seller"
                                />
                              )}
                            </div>
                            <p className="mt-0.5 flex items-center gap-1 text-xs text-muted-foreground">
                              <span>{shop.district}</span>
                              <span>·</span>
                              <Star
                                className="size-3 fill-amber-400 text-amber-400"
                                aria-hidden="true"
                              />
                              <span>{shop.rating.toFixed(1)}</span>
                              <span>·</span>
                              <span>{shop.itemCount} items</span>
                            </p>
                            <p className="mt-2 line-clamp-2 text-xs text-muted-foreground">
                              {shop.tagline}
                            </p>
                          </div>
                        </div>

                        <div className="mt-4 flex flex-wrap items-center gap-2">
                          <Link
                            href={`/build?shop=${shop.id}`}
                            className="inline-flex min-h-9 flex-1 items-center justify-center rounded-full bg-primary px-3 text-xs font-semibold text-primary-foreground"
                          >
                            Build box
                          </Link>
                          <button
                            type="button"
                            onClick={async () => {
                              const res = await toggleFollowShop(
                                shop.id,
                                "/explore?tab=shops"
                              );
                              if (!res.ok && res.requiresAuth && res.redirectUrl) {
                                router.push(res.redirectUrl);
                              }
                            }}
                            className={cn(
                              "inline-flex min-h-9 items-center justify-center rounded-full border px-4 text-xs font-semibold transition-colors",
                              isFollowing
                                ? "border-primary bg-primary text-primary-foreground"
                                : "border-primary bg-card text-primary hover:bg-accent"
                            )}
                          >
                            {isFollowing ? "Following" : "Follow"}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )
            ) : isSearchLoading ? (
              /* Loading state */
              <div className="flex flex-col items-center justify-center gap-3 py-16">
                <Loader2 className="size-7 animate-spin text-primary" aria-hidden="true" />
                <p className="text-sm text-muted-foreground">Finding gifts for you…</p>
              </div>
            ) : searchError ? (
              /* Error state */
              <div className="rounded-2xl border border-border bg-card p-8 text-center">
                <p className="text-sm font-semibold text-foreground">
                  Could not load products.
                </p>
                <p className="mt-1 text-xs text-muted-foreground">{searchError}</p>
                <button
                  type="button"
                  onClick={() => void runSearch(searchPage)}
                  className="mt-4 min-h-10 rounded-full bg-primary px-5 text-xs font-semibold text-primary-foreground"
                >
                  Retry
                </button>
              </div>
            ) : searchResults.length === 0 ? (
              /* Empty state */
              <div className="rounded-2xl border border-border bg-card p-8 text-center">
                <p className="text-sm font-semibold text-foreground">
                  No matching gift boxes or items found.
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Try clearing your search or adjusting your filters.
                </p>
                <button
                  type="button"
                  onClick={clearAllFilters}
                  className="mt-4 min-h-10 rounded-full bg-primary px-5 text-xs font-semibold text-primary-foreground"
                >
                  Clear filters
                </button>
              </div>
            ) : (
              <>
                <div className="grid grid-cols-2 gap-3 sm:gap-3.5 md:grid-cols-2 lg:grid-cols-3 lg:gap-5">
                  {searchResults.map((product, idx) => (
                    <ProductCard
                      key={product.id}
                      product={product}
                      metaMode="responsive"
                      priorityRole={idx === 0 ? "lcp" : idx < 2 ? "eager" : "lazy"}
                      deferRender={idx >= 6}
                    />
                  ))}
                </div>
                {paginationControls}
              </>
            )}
          </div>
        </div>
      </div>
    </AppShell>
  );
}
