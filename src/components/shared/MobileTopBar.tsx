"use client";

import React, { useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { Bell, ShoppingCart, X } from "lucide-react";
import { useGiftStore } from "@/context/GiftStoreContext";
import { SearchBar } from "@/components/shared/SearchBar";

export function MobileTopBar() {
  const { cartCount, unreadMessagesCount, orders } = useGiftStore();
  const [notifOpen, setNotifOpen] = useState(false);

  return (
    <header className="md:hidden px-4 pt-4 pb-2">
      <div className="flex items-center justify-between">
        <Link
          href="/"
          className="text-xl font-extrabold tracking-tight text-primary"
        >
          GiftLK
        </Link>

        <div className="flex items-center gap-2.5">
          <div className="relative">
            <button
              type="button"
              onClick={() => setNotifOpen((prev) => !prev)}
              aria-label="Notifications"
              aria-expanded={notifOpen}
              className="relative flex size-10 items-center justify-center rounded-full border border-border bg-card text-foreground transition-colors hover:bg-muted"
            >
              <Bell className="size-[18px]" aria-hidden="true" />
              {unreadMessagesCount > 0 && (
                <span className="absolute right-2 top-2 size-2 rounded-full bg-primary" />
              )}
            </button>

            {notifOpen && (
              <div
                role="region"
                aria-label="Recent notifications"
                className="absolute right-0 top-12 z-40 w-72 max-w-[calc(100vw-2rem)] rounded-2xl border border-border bg-card p-3.5 shadow-lg"
              >
                <div className="flex items-center justify-between pb-2 border-b border-border">
                  <span className="text-xs font-bold text-foreground">
                    Updates
                  </span>
                  <button
                    type="button"
                    onClick={() => setNotifOpen(false)}
                    aria-label="Close notifications"
                    className="rounded-full p-1 text-muted-foreground hover:text-foreground"
                  >
                    <X className="size-3.5" aria-hidden="true" />
                  </button>
                </div>
                <ul className="mt-2 flex flex-col gap-2 text-xs">
                  {orders.slice(0, 2).map((order) => (
                    <li key={order.id}>
                      <Link
                        href="/profile?tab=orders"
                        onClick={() => setNotifOpen(false)}
                        className="block rounded-xl p-2 hover:bg-muted/60"
                      >
                        <p className="font-semibold text-foreground">
                          {order.title}
                        </p>
                        <p className="text-muted-foreground">{order.subtitle}</p>
                      </Link>
                    </li>
                  ))}
                  {unreadMessagesCount > 0 && (
                    <li>
                      <Link
                        href="/chat"
                        onClick={() => setNotifOpen(false)}
                        className="block rounded-xl bg-accent/60 p-2 font-medium text-primary"
                      >
                        {unreadMessagesCount} unread seller messages
                      </Link>
                    </li>
                  )}
                </ul>
              </div>
            )}
          </div>

          <Link
            href="/cart"
            aria-label={`Cart with ${cartCount} items`}
            className="relative flex size-10 items-center justify-center rounded-full border border-border bg-card text-foreground transition-colors hover:bg-muted"
          >
            <ShoppingCart className="size-[18px]" aria-hidden="true" />
            {cartCount > 0 && (
              <motion.span
                key={cartCount}
                initial={{ scale: 1.4 }}
                animate={{ scale: 1 }}
                transition={{ type: "spring", stiffness: 460, damping: 20 }}
                className="tabular-nums absolute -right-1 -top-1 flex min-w-[18px] h-[18px] items-center justify-center rounded-full bg-primary px-1 text-[10px] font-bold text-primary-foreground"
              >
                {cartCount}
              </motion.span>
            )}
          </Link>
        </div>
      </div>

      <div className="mt-3">
        <SearchBar inputId="mobile-home-search" />
      </div>
    </header>
  );
}
