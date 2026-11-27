"use client";

import React, { useState } from "react";
import Link from "next/link";
import { GiftImage } from "@/components/shared/GiftImage";
import { useRouter, useSearchParams } from "next/navigation";
import { ChevronLeft, ChevronRight, ShieldCheck, Store } from "lucide-react";
import { toast } from "sonner";
import { useGiftStore } from "@/context/GiftStoreContext";
import { BUILDER_BOX_SIZES, DISTRICTS, formatRs } from "@/data/mockData";
import { AppShell } from "@/components/shared/AppShell";
import { BecomeSellerStrip } from "@/components/shared/PromoBanner";
import { ProductCard } from "@/components/shared/ProductCard";
import { formatSriLankaPhoneDisplay, isValidSriLankaPhone } from "@/lib/phone";
import { cn } from "@/lib/utils";
import type { District, UserProfile } from "@/types";

type ProfileSection =
  | "orders"
  | "addresses"
  | "following"
  | "wishlist"
  | "saved-boxes"
  | "language"
  | "help";

export function ProfileClient() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const {
    authLoading,
    user,
    isAuthenticated,
    permissions,
    latestSellerApplication,
    orders,
    savedAddresses,
    followedShops,
    shops,
    wishlist,
    products,
    savedBoxes,
    setLanguage,
    toggleFollowShop,
    addSavedAddress,
    setDefaultAddress,
    addToCart,
    logout,
  } = useGiftStore();

  const tabParam = searchParams.get("tab") as ProfileSection | null;
  const [selectedSection, setSelectedSection] = useState<ProfileSection | null>(
    null
  );
  const [mobileSubState, setMobileSubState] = useState<boolean | null>(null);

  const activeSection: ProfileSection = selectedSection ?? tabParam ?? "orders";
  const mobileSubOpen = mobileSubState ?? Boolean(tabParam);

  // Add address form state
  const [newLabel, setNewLabel] = useState("");
  const [newStreet, setNewStreet] = useState("");
  const [newPhoneDraft, setNewPhoneDraft] = useState<string | null>(null);
  const [newDistrict, setNewDistrict] = useState<District>("Colombo");
  const newPhone = newPhoneDraft ?? user.phone ?? "";

  const menuItems: Array<{ id: ProfileSection; label: string }> = [
    { id: "orders", label: "My orders" },
    { id: "addresses", label: "Saved addresses" },
    { id: "following", label: "Following shops" },
    { id: "wishlist", label: "Wishlist" },
    { id: "saved-boxes", label: "Saved custom boxes" },
    { id: "language", label: `Language: ${user.language}` },
    { id: "help", label: "Help and policies" },
  ];

  const wishlistedProducts = products.filter((p) => wishlist.includes(p.id));
  const followedShopList = shops.filter((s) => followedShops.includes(s.id));

  const handleSelectSection = (id: ProfileSection) => {
    setSelectedSection(id);
    setMobileSubState(true);
  };

  const handleAddAddress = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!newLabel.trim() || !newStreet.trim()) return;
    if (!isValidSriLankaPhone(newPhone)) {
      toast.error(
        "Please enter a valid 9-digit Sri Lankan mobile number (e.g. 77 123 4567)."
      );
      return;
    }
    addSavedAddress({
      label: newLabel.trim(),
      recipient: user.name,
      phone: formatSriLankaPhoneDisplay(newPhone),
      street: newStreet.trim(),
      city: newDistrict,
      district: newDistrict,
      isDefault: savedAddresses.length === 0,
    });
    setNewLabel("");
    setNewStreet("");
    setNewPhoneDraft(null);
    toast.success("Address saved");
  };

  const renderSectionContent = () => {
    if (!isAuthenticated) {
      return (
        <div className="rounded-2xl border border-border bg-card p-6 text-center">
          <h2 className="text-lg font-bold text-foreground">
            Sign in to view your GiftLK account
          </h2>
          <p className="mt-1.5 text-xs text-muted-foreground">
            Track your gift orders, saved delivery addresses, wishlist, and
            custom boxes.
          </p>
          <Link
            href="/auth/login?redirect=%2Fprofile"
            className="mt-4 inline-flex min-h-10 items-center justify-center rounded-full bg-primary px-6 text-xs font-semibold text-primary-foreground"
          >
            Log in or sign up
          </Link>
        </div>
      );
    }

    if (activeSection === "orders") {
      return (
        <div>
          <h2 className="text-xl font-bold tracking-tight text-foreground md:text-2xl">
            My orders
          </h2>
          {orders.length === 0 ? (
            <div className="mt-4 rounded-2xl border border-border bg-card p-6 text-center text-xs text-muted-foreground">
              You have not placed any orders yet.{" "}
              <Link href="/explore" className="font-bold text-primary underline">
                Explore gift boxes
              </Link>
            </div>
          ) : (
            <div className="mt-4 flex flex-col gap-3">
              {orders.map((order) => (
                <div
                  key={order.id}
                  className="flex items-center justify-between gap-4 rounded-2xl border border-border bg-card p-4"
                >
                  <div className="flex min-w-0 items-center gap-3.5">
                    <div
                      className="relative size-14 shrink-0 overflow-hidden rounded-xl"
                      style={{ backgroundColor: order.pastelBg }}
                    >
                      <GiftImage
                        src={order.image}
                        alt={order.title}
                        fill
                        priorityRole="lazy"
                        sizes="56px"
                        className="object-cover"
                      />
                    </div>
                    <div className="min-w-0">
                      <h3 className="truncate text-sm font-bold text-foreground">
                        {order.title}
                      </h3>
                      <p className="mt-0.5 truncate text-xs text-muted-foreground">
                        {order.subtitle}
                      </p>
                    </div>
                  </div>
                  <span className="tabular-nums shrink-0 text-sm font-bold text-foreground">
                    {formatRs(order.total)}
                  </span>
                </div>
              ))}
            </div>
          )}

          {user.role === "CUSTOMER" && (
            <div className="mt-5">
              {latestSellerApplication?.status === "PENDING" ? (
                <Link
                  href="/seller"
                  className="flex items-center justify-between gap-4 rounded-[20px] border border-primary/35 bg-pastel-honey/45 px-5 py-4 text-foreground transition-colors hover:border-primary"
                >
                  <div className="min-w-0">
                    <span className="inline-block rounded-full bg-pastel-honey px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-foreground">
                      Pending Admin Review
                    </span>
                    <h3 className="mt-1.5 truncate text-sm font-bold text-foreground md:text-base">
                      Seller application: {latestSellerApplication.shopName}
                    </h3>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      Your shop details are under review by an Administrator.
                    </p>
                  </div>
                  <span className="shrink-0 rounded-full bg-card px-4 py-2 text-xs font-semibold text-primary">
                    View status
                  </span>
                </Link>
              ) : latestSellerApplication?.status === "REJECTED" ? (
                <Link
                  href="/seller"
                  className="flex items-center justify-between gap-4 rounded-[20px] border border-primary/40 bg-primary-soft/50 px-5 py-4 text-foreground transition-colors hover:border-primary"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-primary">
                      Seller application not approved (
                      {latestSellerApplication.shopName})
                    </p>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {latestSellerApplication.rejectionReason ||
                        "Update your shop details and resubmit your application."}
                    </p>
                  </div>
                  <span className="shrink-0 rounded-full bg-card px-4 py-2 text-xs font-semibold text-primary">
                    Reapply
                  </span>
                </Link>
              ) : (
                <BecomeSellerStrip />
              )}
            </div>
          )}
        </div>
      );
    }

    if (activeSection === "addresses") {
      return (
        <div>
          <h2 className="text-xl font-bold tracking-tight text-foreground md:text-2xl">
            Saved addresses
          </h2>
          <div className="mt-4 flex flex-col gap-3">
            {savedAddresses.map((addr) => (
              <div
                key={addr.id}
                className="flex flex-col justify-between gap-3 rounded-2xl border border-border bg-card p-4 sm:flex-row sm:items-center"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-sm font-bold text-foreground">
                      {addr.label}
                    </p>
                    {addr.isDefault && (
                      <span className="rounded-full bg-accent px-2.5 py-0.5 text-[11px] font-semibold text-primary">
                        Default
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {addr.street}, {addr.district}
                    {addr.phone
                      ? ` · ${formatSriLankaPhoneDisplay(addr.phone) || addr.phone}`
                      : ""}
                  </p>
                </div>
                {!addr.isDefault && (
                  <button
                    type="button"
                    onClick={() => {
                      setDefaultAddress(addr.id);
                      toast.success(`${addr.label} set as default`);
                    }}
                    className="min-h-9 shrink-0 self-start rounded-full border border-primary px-3.5 text-xs font-semibold text-primary hover:bg-accent sm:self-auto"
                  >
                    Set default
                  </button>
                )}
              </div>
            ))}
          </div>

          <form
            onSubmit={handleAddAddress}
            className="mt-5 flex flex-col gap-3 rounded-2xl border border-border bg-card p-4"
          >
            <h3 className="text-sm font-bold text-foreground">
              Add a delivery address
            </h3>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="addr-label" className="text-xs font-semibold">
                  Label
                </label>
                <input
                  id="addr-label"
                  type="text"
                  required
                  value={newLabel}
                  onChange={(e) => setNewLabel(e.target.value)}
                  placeholder="e.g. Amma's Home"
                  className="mt-1 h-10 w-full rounded-xl border border-border bg-background px-3 text-sm"
                />
              </div>
              <div>
                <label htmlFor="addr-district" className="text-xs font-semibold">
                  District
                </label>
                <select
                  id="addr-district"
                  value={newDistrict}
                  onChange={(e) => setNewDistrict(e.target.value as District)}
                  className="mt-1 h-10 w-full rounded-xl border border-border bg-background px-3 text-sm"
                >
                  {DISTRICTS.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div>
              <label htmlFor="addr-phone" className="text-xs font-semibold">
                Mobile (+94)
              </label>
              <input
                id="addr-phone"
                type="tel"
                required
                value={newPhone}
                onChange={(e) => setNewPhoneDraft(e.target.value)}
                placeholder="77 123 4567"
                className="mt-1 h-10 w-full rounded-xl border border-border bg-background px-3 text-sm"
              />
            </div>
            <div>
              <label htmlFor="addr-street" className="text-xs font-semibold">
                Street address
              </label>
              <input
                id="addr-street"
                type="text"
                required
                value={newStreet}
                onChange={(e) => setNewStreet(e.target.value)}
                placeholder="No. 24 Temple Road"
                className="mt-1 h-10 w-full rounded-xl border border-border bg-background px-3 text-sm"
              />
            </div>
            <button
              type="submit"
              className="min-h-10 self-start rounded-full bg-primary px-5 text-xs font-semibold text-primary-foreground"
            >
              Save address
            </button>
          </form>
        </div>
      );
    }

    if (activeSection === "following") {
      return (
        <div>
          <h2 className="text-xl font-bold tracking-tight text-foreground md:text-2xl">
            Following shops
          </h2>
          {followedShopList.length === 0 ? (
            <p className="mt-4 rounded-2xl border border-border bg-card p-6 text-sm text-muted-foreground">
              You are not following any shops yet.{" "}
              <Link href="/explore" className="font-semibold text-primary underline">
                Discover sellers
              </Link>
            </p>
          ) : (
            <div className="mt-4 flex flex-col gap-3">
              {followedShopList.map((shop) => (
                <div
                  key={shop.id}
                  className="flex items-center justify-between gap-3 rounded-2xl border border-border bg-card p-4"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <span
                      className="flex size-11 shrink-0 items-center justify-center rounded-full text-xs font-bold text-foreground"
                      style={{ backgroundColor: shop.pastelBg }}
                    >
                      {shop.initials}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-foreground">
                        {shop.name}
                      </p>
                      <p className="truncate text-xs text-muted-foreground">
                        {shop.district} · {shop.rating.toFixed(1)} rating
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => toggleFollowShop(shop.id)}
                    className="min-h-9 shrink-0 rounded-full border border-primary px-4 text-xs font-semibold text-primary hover:bg-accent"
                  >
                    Following
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      );
    }

    if (activeSection === "wishlist") {
      return (
        <div>
          <h2 className="text-xl font-bold tracking-tight text-foreground md:text-2xl">
            Wishlist
          </h2>
          {wishlistedProducts.length === 0 ? (
            <p className="mt-4 rounded-2xl border border-border bg-card p-6 text-sm text-muted-foreground">
              Your wishlist is empty. Tap the heart icon on any gift box to save
              it here.
            </p>
          ) : (
            <div className="mt-4 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3">
              {wishlistedProducts.map((product) => (
                <ProductCard
                  key={product.id}
                  product={product}
                  priorityRole="lazy"
                />
              ))}
            </div>
          )}
        </div>
      );
    }

    if (activeSection === "saved-boxes") {
      return (
        <div>
          <h2 className="text-xl font-bold tracking-tight text-foreground md:text-2xl">
            Saved custom boxes
          </h2>
          <div className="mt-4 flex flex-col gap-3">
            {savedBoxes.map((box) => {
              const size =
                BUILDER_BOX_SIZES.find((s) => s.id === box.sizeId) ??
                BUILDER_BOX_SIZES[1];
              const total =
                box.items.reduce((s, i) => s + i.price, 0) + size.price;
              return (
                <div
                  key={box.id}
                  className="flex flex-col justify-between gap-3 rounded-2xl border border-border bg-card p-4 sm:flex-row sm:items-center"
                >
                  <div>
                    <p className="text-sm font-bold text-foreground">
                      Custom box · {box.shopName}
                    </p>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {size.name} · {box.items.length} items · {box.ribbonColor}{" "}
                      ribbon · &ldquo;{box.cardMessage}&rdquo;
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="tabular-nums text-sm font-bold text-primary">
                      {formatRs(total)}
                    </span>
                    <button
                      type="button"
                      onClick={async () => {
                        const res = await addToCart(
                          {
                            kind: "custom-box",
                            title: `Custom box · ${box.shopName}`,
                            subtitle: `${size.shortLabel} · ${box.items.length} items`,
                            shopId: box.shopId,
                            shopName: box.shopName,
                            price: total,
                            quantity: 1,
                            image:
                              box.items[0]?.image ??
                              "/images/products/birthday-surprise-pink.jpg",
                            pastelBg: "#F9CAD4",
                            cardMessage: box.cardMessage,
                            customBox: box,
                          },
                          "/cart"
                        );
                        if (!res.ok) {
                          if (res.requiresAuth && res.redirectUrl) {
                            router.push(res.redirectUrl);
                          }
                          return;
                        }
                        toast.success("Saved box added to cart");
                        router.push("/cart");
                      }}
                      className="min-h-9 rounded-full bg-primary px-4 text-xs font-semibold text-primary-foreground"
                    >
                      Add to cart
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      );
    }

    if (activeSection === "language") {
      const langs: UserProfile["language"][] = ["English", "සිංහල", "தமிழ்"];
      return (
        <div>
          <h2 className="text-xl font-bold tracking-tight text-foreground md:text-2xl">
            Language
          </h2>
          <div className="mt-4 flex flex-col gap-2.5 max-w-md">
            {langs.map((lang) => {
              const selected = user.language === lang;
              return (
                <button
                  key={lang}
                  type="button"
                  onClick={() => {
                    setLanguage(lang);
                    toast.success(`Language updated to ${lang}`);
                  }}
                  aria-pressed={selected}
                  className={cn(
                    "flex min-h-12 items-center justify-between rounded-2xl border px-4 text-sm font-semibold transition-colors",
                    selected
                      ? "border-primary bg-primary-soft text-primary"
                      : "border-border bg-card text-foreground hover:border-primary/40"
                  )}
                >
                  <span>{lang}</span>
                  {selected && <span className="text-xs">Selected</span>}
                </button>
              );
            })}
          </div>
        </div>
      );
    }

    return (
      <div>
        <h2 className="text-xl font-bold tracking-tight text-foreground md:text-2xl">
          Help and policies
        </h2>
        <div className="mt-4 flex flex-col gap-3 rounded-2xl border border-border bg-card p-5 text-sm text-muted-foreground">
          <p className="font-semibold text-foreground">
            Delivery &amp; Cash on Delivery
          </p>
          <p>
            Verified Sri Lankan sellers pack custom and ready-made boxes fresh to
            order. Islandwide courier takes 1–3 working days; Cash on Delivery
            is supported on eligible shops.
          </p>
          <p className="font-semibold text-foreground pt-2">
            Returns &amp; Damaged Items
          </p>
          <p>
            If an item arrives damaged, message the seller directly in GiftLK
            Chat within 24 hours with a photo for a free replacement.
          </p>
        </div>
      </div>
    );
  };

  return (
    <AppShell showMobileBottomNav>
      <div className="mx-auto max-w-[1200px] px-4 pt-6 md:px-6 md:pt-8">
        <h1 className="visually-hidden">Account and profile</h1>

        {permissions.isSuspended && (
          <div className="mb-5 rounded-2xl border border-primary/40 bg-primary-soft px-4 py-3 text-xs font-medium text-primary">
            Your GiftLK account is currently suspended. Ordering and seller
            features are disabled.
          </div>
        )}

        {authLoading ? (
          <div className="py-12 text-center text-sm text-muted-foreground">
            Loading your GiftLK account...
          </div>
        ) : (
          <>
            {/* MOBILE PROFILE LAYOUT (Page 7) */}
            <div className="md:hidden">
              {!mobileSubOpen ? (
                <div className="flex flex-col gap-5">
                  {/* Top User Row */}
                  <div className="flex items-center gap-3.5">
                    <div
                      className="flex size-14 shrink-0 items-center justify-center rounded-full text-lg font-bold text-foreground"
                      style={{ backgroundColor: user.avatarBg }}
                    >
                      {user.initials}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <p className="truncate text-lg font-bold text-foreground">
                          {isAuthenticated ? user.name : "Guest shopper"}
                        </p>
                        {isAuthenticated && (
                          <span className="rounded-full bg-background px-2 py-0.5 text-[10px] font-bold text-muted-foreground border border-border">
                            {user.role}
                          </span>
                        )}
                      </div>
                      <p className="text-sm text-muted-foreground">
                        {isAuthenticated
                          ? user.email ||
                            (user.phone
                              ? formatSriLankaPhoneDisplay(user.phone)
                              : "")
                          : "Sign in to sync orders & saved boxes"}
                      </p>
                    </div>
                  </div>

                  {/* Role-specific Seller Status / Become a Seller */}
                  {isAuthenticated && user.role === "CUSTOMER" && (
                    latestSellerApplication ? (
                      <Link
                        href="/seller"
                        className="flex items-center justify-between rounded-2xl border border-border bg-card p-4"
                      >
                        <div>
                          <p className="text-xs font-bold text-foreground">
                            Seller application: {latestSellerApplication.shopName}
                          </p>
                          <p className="mt-0.5 text-[11px] text-muted-foreground">
                            Status: {latestSellerApplication.status}
                          </p>
                        </div>
                        <span className="rounded-full bg-primary-soft px-3 py-1 text-[11px] font-bold text-primary">
                          View
                        </span>
                      </Link>
                    ) : (
                      <BecomeSellerStrip />
                    )
                  )}

                  {/* Single Grouped Menu Card */}
                  <div className="overflow-hidden rounded-2xl border border-border bg-card divide-y divide-border">
                    {menuItems.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => handleSelectSection(item.id)}
                        className="flex min-h-13 w-full items-center justify-between px-4 py-3.5 text-left text-sm font-medium text-foreground transition-colors hover:bg-muted/30"
                      >
                        <span>{item.label}</span>
                        <ChevronRight
                          className="size-4 text-muted-foreground"
                          aria-hidden="true"
                        />
                      </button>
                    ))}
                  </div>

                  {/* Role-gated Dashboard Links */}
                  {isAuthenticated && user.role === "SELLER" && (
                    <Link
                      href="/seller"
                      className="flex min-h-11 items-center justify-center gap-2 rounded-2xl border border-primary/40 bg-card px-3 text-xs font-semibold text-primary"
                    >
                      <Store className="size-4 text-primary" aria-hidden="true" />
                      Open Seller Studio
                    </Link>
                  )}

                  {isAuthenticated && user.role === "ADMIN" && (
                    <Link
                      href="/admin"
                      className="flex min-h-11 items-center justify-center gap-2 rounded-2xl border border-primary/40 bg-card px-3 text-xs font-semibold text-primary"
                    >
                      <ShieldCheck
                        className="size-4 text-primary"
                        aria-hidden="true"
                      />
                      Open Admin Console
                    </Link>
                  )}

                  <div className="text-center">
                    {isAuthenticated ? (
                      <button
                        type="button"
                        onClick={() => {
                          logout();
                          toast.success("Signed out");
                        }}
                        className="text-xs font-semibold text-muted-foreground underline"
                      >
                        Log out
                      </button>
                    ) : (
                      <Link
                        href="/auth/login?redirect=%2Fprofile"
                        className="text-xs font-semibold text-primary underline"
                      >
                        Sign in or create account
                      </Link>
                    )}
                  </div>
                </div>
              ) : (
                <div>
                  <button
                    type="button"
                    onClick={() => setMobileSubState(false)}
                    className="mb-4 inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-3.5 py-1.5 text-xs font-semibold text-foreground"
                  >
                    <ChevronLeft className="size-3.5" aria-hidden="true" />
                    Back to Me
                  </button>
                  {renderSectionContent()}
                </div>
              )}
            </div>

            {/* DESKTOP PROFILE SPLIT LAYOUT (Page 15) */}
            <div className="hidden md:grid md:grid-cols-[260px_1fr] md:items-start md:gap-7">
              <aside aria-label="Account navigation" className="flex flex-col gap-3">
                <div className="overflow-hidden rounded-2xl border border-border bg-card">
                  <div className="flex items-center gap-3 border-b border-border p-4">
                    <div
                      className="flex size-12 shrink-0 items-center justify-center rounded-full text-sm font-bold text-foreground"
                      style={{ backgroundColor: user.avatarBg }}
                    >
                      {user.initials}
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-foreground">
                        {isAuthenticated ? user.name : "Guest shopper"}
                      </p>
                      <p className="truncate text-xs text-muted-foreground">
                        {isAuthenticated
                          ? `${user.role} · ${
                              user.email ||
                              (user.phone
                                ? formatSriLankaPhoneDisplay(user.phone)
                                : "")
                            }`
                          : "Not signed in"}
                      </p>
                    </div>
                  </div>

                  <nav aria-label="Profile sections" className="divide-y divide-border">
                    {menuItems.slice(0, 6).map((item) => {
                      const active = activeSection === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => setSelectedSection(item.id)}
                          aria-current={active ? "page" : undefined}
                          className={cn(
                            "flex w-full items-center justify-between px-4 py-3 text-left text-xs transition-colors hover:bg-muted/30",
                            active
                              ? "font-bold text-primary"
                              : "font-medium text-foreground"
                          )}
                        >
                          <span>{item.label}</span>
                        </button>
                      );
                    })}
                  </nav>
                </div>

                {isAuthenticated && user.role === "CUSTOMER" && latestSellerApplication && (
                  <Link
                    href="/seller"
                    className="rounded-2xl border border-border bg-card p-3.5 text-xs hover:border-primary/40"
                  >
                    <p className="font-bold text-foreground">
                      Seller application: {latestSellerApplication.status}
                    </p>
                    <p className="mt-0.5 text-muted-foreground">
                      {latestSellerApplication.shopName}
                    </p>
                  </Link>
                )}

                {isAuthenticated && user.role === "SELLER" && (
                  <div className="rounded-2xl border border-border bg-card p-3">
                    <Link
                      href="/seller"
                      className="flex min-h-9 items-center gap-2 rounded-xl px-2.5 text-xs font-semibold text-primary hover:bg-muted/50"
                    >
                      <Store className="size-3.5 text-primary" aria-hidden="true" />
                      Seller dashboard
                    </Link>
                  </div>
                )}

                {isAuthenticated && user.role === "ADMIN" && (
                  <div className="rounded-2xl border border-border bg-card p-3">
                    <Link
                      href="/admin"
                      className="flex min-h-9 items-center gap-2 rounded-xl px-2.5 text-xs font-semibold text-primary hover:bg-muted/50"
                    >
                      <ShieldCheck
                        className="size-3.5 text-primary"
                        aria-hidden="true"
                      />
                      Admin dashboard
                    </Link>
                  </div>
                )}

                {isAuthenticated && (
                  <button
                    type="button"
                    onClick={() => {
                      logout();
                      toast.success("Signed out");
                    }}
                    className="rounded-2xl border border-border bg-card px-4 py-2.5 text-xs font-semibold text-muted-foreground hover:text-foreground"
                  >
                    Log out
                  </button>
                )}
              </aside>

              <section aria-label="Profile content">
                {renderSectionContent()}
              </section>
            </div>
          </>
        )}
      </div>
    </AppShell>
  );
}
