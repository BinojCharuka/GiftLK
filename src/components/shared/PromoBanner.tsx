"use client";

import React from "react";
import Link from "next/link";
import { useGiftStore } from "@/context/GiftStoreContext";
import { cn } from "@/lib/utils";

interface BuildPromoBannerProps {
  variant?: "mobile" | "desktop";
  className?: string;
}

export function BuildPromoBanner({
  variant = "mobile",
  className,
}: BuildPromoBannerProps) {
  if (variant === "desktop") {
    return (
      <div
        className={cn(
          "flex items-center justify-between gap-4 rounded-2xl bg-primary px-5 py-4 text-primary-foreground",
          className
        )}
      >
        <div className="min-w-0">
          <p className="text-xs font-medium text-primary-foreground/90">
            Make it personal
          </p>
          <h2 className="mt-0.5 text-lg font-bold leading-snug tracking-tight">
            Build your own gift box
          </h2>
        </div>
        <Link
          href="/build"
          className="inline-flex min-h-10 shrink-0 items-center justify-center rounded-full bg-card px-5 py-2 text-xs font-semibold text-primary transition-transform hover:scale-[1.01] active:scale-[0.99]"
        >
          Start building
        </Link>
      </div>
    );
  }

  return (
    <div
      className={cn(
        "flex items-center justify-between gap-3 rounded-2xl bg-primary px-4 py-3.5 text-primary-foreground",
        className
      )}
    >
      <div className="min-w-0">
        <p className="text-[11px] font-medium text-primary-foreground/90">
          Make it personal
        </p>
        <h2 className="mt-0.5 text-base font-bold leading-snug tracking-tight">
          Build your own gift box
        </h2>
      </div>
      <Link
        href="/build"
        className="inline-flex min-h-9 shrink-0 items-center justify-center rounded-full bg-card px-4 py-1.5 text-xs font-semibold text-primary transition-transform active:scale-[0.98]"
      >
        Start
      </Link>
    </div>
  );
}

function useSellerCtaState() {
  const { authLoading, isAuthenticated, user, latestSellerApplication } =
    useGiftStore();

  if (authLoading || !isAuthenticated) {
    return {
      href: "/auth/signup?role=seller",
      bannerCta: "Become a seller",
      stripTitle: "Become a seller",
      stripSubtitle: "Open your shop in 2 minutes",
      stripCta: "Start",
    };
  }

  if (user.role === "SELLER") {
    return {
      href: "/seller",
      bannerCta: "Seller Studio",
      stripTitle: "Manage your shop",
      stripSubtitle: "Update listings, orders, and shop stories",
      stripCta: "Open Studio",
    };
  }

  if (user.role === "ADMIN") {
    return {
      href: "/admin",
      bannerCta: "Admin Console",
      stripTitle: "Marketplace administration",
      stripSubtitle: "Review seller applications and store activity",
      stripCta: "Open Console",
    };
  }

  if (latestSellerApplication?.status === "PENDING") {
    return {
      href: "/seller",
      bannerCta: "View application",
      stripTitle: "Application under review",
      stripSubtitle: `${latestSellerApplication.shopName} is pending Admin approval`,
      stripCta: "View status",
    };
  }

  return {
    href: "/seller",
    bannerCta: "Become a seller",
    stripTitle: "Become a seller",
    stripSubtitle: "Submit your shop application in 2 minutes",
    stripCta: "Apply now",
  };
}

export function OpenShopBanner({ className }: { className?: string }) {
  const cta = useSellerCtaState();

  return (
    <div
      className={cn(
        "flex flex-col items-start justify-between gap-3 rounded-2xl bg-pastel-honey px-5 py-4 text-foreground sm:flex-row sm:items-center md:flex-col md:items-start lg:flex-row lg:items-center",
        className
      )}
    >
      <div className="min-w-0">
        <h2 className="text-base font-bold leading-snug tracking-tight">
          Open your shop
        </h2>
        <p className="mt-0.5 text-xs text-muted-foreground">
          Sell to customers across Sri Lanka. Free to start.
        </p>
      </div>
      <Link
        href={cta.href}
        className="btn inline-flex min-h-10 shrink-0 items-center justify-center rounded-full border border-primary bg-card px-4 py-2 text-xs font-semibold text-primary transition-colors hover:bg-primary hover:text-primary-foreground"
      >
        {cta.bannerCta}
      </Link>
    </div>
  );
}

export function BecomeSellerStrip({ className }: { className?: string }) {
  const cta = useSellerCtaState();

  return (
    <div
      className={cn(
        "flex items-center justify-between gap-4 rounded-[20px] bg-primary px-5 py-5 text-primary-foreground md:px-6 md:py-5",
        className
      )}
    >
      <div className="min-w-0">
        <h2 className="text-base font-bold tracking-tight md:text-lg">
          {cta.stripTitle}
        </h2>
        <p className="mt-0.5 text-xs text-primary-foreground/90 md:text-sm">
          {cta.stripSubtitle}
        </p>
      </div>
      <Link
        href={cta.href}
        className="btn inline-flex min-h-10 shrink-0 items-center justify-center rounded-full bg-card px-6 py-2 text-sm font-semibold text-primary"
      >
        {cta.stripCta}
      </Link>
    </div>
  );
}
