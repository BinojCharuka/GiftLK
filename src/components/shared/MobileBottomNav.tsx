"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion } from "framer-motion";
import { Gift, Home, MessageCircle, Search, User } from "lucide-react";
import { useGiftStore } from "@/context/GiftStoreContext";
import { cn } from "@/lib/utils";

const NAV_ITEMS = [
  { href: "/", label: "Home", icon: Home },
  { href: "/explore", label: "Explore", icon: Search },
  { href: "/build", label: "Build", icon: Gift },
  { href: "/chat", label: "Chat", icon: MessageCircle },
  { href: "/profile", label: "Me", icon: User },
] as const;

export function MobileBottomNav() {
  const pathname = usePathname();
  const { unreadMessagesCount } = useGiftStore();

  return (
    <nav
      aria-label="Mobile navigation"
      className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-card pb-[env(safe-area-inset-bottom)] md:hidden"
    >
      <ul className="grid grid-cols-5">
        {NAV_ITEMS.map(({ href, label, icon: Icon }) => {
          const isActive =
            href === "/"
              ? pathname === "/"
              : pathname.startsWith(href);

          return (
            <li key={href}>
              <Link
                href={isActive ? "#" : href}
                aria-current={isActive ? "page" : undefined}
                onClick={(e) => {
                  if (isActive) e.preventDefault();
                }}
                className={cn(
                  "tap relative flex min-h-14 flex-col items-center justify-center gap-0.5 px-1 py-1.5 text-[11px] font-medium",
                  isActive
                    ? "text-primary"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                {isActive && (
                  <motion.span
                    layoutId="mobile-bottom-indicator"
                    transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
                    aria-hidden="true"
                    className="absolute top-0 h-[2px] w-8 rounded-full bg-primary"
                  />
                )}
                <span className="relative">
                  <Icon
                    className="size-5"
                    strokeWidth={isActive ? 2.2 : 1.75}
                    aria-hidden="true"
                  />
                  {href === "/chat" && unreadMessagesCount > 0 && (
                    <span
                      aria-hidden="true"
                      className="absolute -right-1.5 -top-1 size-2 rounded-full bg-primary"
                    />
                  )}
                </span>
                <span>{label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
