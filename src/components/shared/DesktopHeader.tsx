"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion } from "framer-motion";
import { useGiftStore } from "@/context/GiftStoreContext";
import { SearchBar } from "@/components/shared/SearchBar";
import { cn } from "@/lib/utils";

export function DesktopHeader() {
  const pathname = usePathname();
  const { cartCount, isAuthenticated, user } = useGiftStore();

  const navLinks = [
    { href: "/", label: "Home" },
    { href: "/explore", label: "Explore" },
    { href: "/build", label: "Build your box" },
    { href: "/chat", label: "Chat" },
    ...(isAuthenticated && user.role === "SELLER" && user.status === "ACTIVE"
      ? [{ href: "/seller", label: "Seller Studio" }]
      : []),
    ...(isAuthenticated && user.role === "ADMIN" && user.status === "ACTIVE"
      ? [{ href: "/admin", label: "Admin" }]
      : []),
  ];

  return (
    <header className="sticky top-0 z-30 hidden border-b border-border bg-card md:block">
      <div className="mx-auto flex h-16 max-w-[1200px] items-center gap-3.5 px-4 lg:h-[68px] lg:gap-6 lg:px-6">
        <Link
          href={pathname === "/" ? "#" : "/"}
          onClick={(e) => {
            if (pathname === "/") e.preventDefault();
          }}
          className="shrink-0 text-xl font-extrabold tracking-tight text-primary"
        >
          GiftLK
        </Link>

        <div className="min-w-0 flex-1 max-w-[230px] lg:max-w-[360px]">
          <SearchBar inputId="desktop-header-search" />
        </div>

        <nav
          aria-label="Primary"
          className="ml-auto flex shrink-0 items-center gap-3.5 lg:gap-6"
        >
          {navLinks.map((link) => {
            const isActive =
              link.href === "/"
                ? pathname === "/"
                : pathname.startsWith(link.href);

            return (
              <Link
                key={link.href}
                href={isActive ? "#" : link.href}
                aria-current={isActive ? "page" : undefined}
                onClick={(e) => {
                  if (isActive) e.preventDefault();
                }}
                className={cn(
                  "whitespace-nowrap text-[13px] font-medium lg:text-sm",
                  isActive
                    ? "font-semibold text-primary"
                    : "text-foreground hover:text-primary"
                )}
              >
                {link.label}
              </Link>
            );
          })}

          <Link
            href={pathname.startsWith("/cart") ? "#" : "/cart"}
            aria-current={pathname.startsWith("/cart") ? "page" : undefined}
            onClick={(e) => {
              if (pathname.startsWith("/cart")) e.preventDefault();
            }}
            className={cn(
              "inline-flex items-center gap-1 whitespace-nowrap text-[13px] font-medium lg:text-sm",
              pathname.startsWith("/cart")
                ? "font-semibold text-primary"
                : "text-foreground hover:text-primary"
            )}
          >
            <span>Cart</span>
            <motion.span
              key={cartCount}
              initial={{ scale: 1.35 }}
              animate={{ scale: 1 }}
              transition={{ type: "spring", stiffness: 460, damping: 20 }}
              className="tabular-nums inline-block"
            >
              ({cartCount})
            </motion.span>
          </Link>

          {isAuthenticated ? (
            <Link
              href="/profile"
              className="btn inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border border-border bg-background px-2.5 text-[13px] font-semibold text-foreground hover:border-primary/40 lg:h-10 lg:gap-2 lg:px-3.5 lg:text-sm"
            >
              <span className="flex size-6 items-center justify-center rounded-full bg-pastel-pink text-[11px] font-bold text-foreground">
                {user.initials}
              </span>
              <span className="max-w-[72px] truncate lg:max-w-[90px]">
                {user.name.split(" ")[0]}
              </span>
            </Link>
          ) : (
            <Link
              href="/auth/login"
              className="btn inline-flex h-9 shrink-0 items-center justify-center rounded-full bg-primary px-4 text-[13px] font-semibold text-primary-foreground whitespace-nowrap lg:h-10 lg:px-5 lg:text-sm"
            >
              Log in
            </Link>
          )}
        </nav>
      </div>
    </header>
  );
}
