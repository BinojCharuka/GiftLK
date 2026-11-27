"use client";

import React from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { CATEGORIES } from "@/data/mockData";
import { cn } from "@/lib/utils";
import type { CategorySlug } from "@/types";

interface CategoryPillsProps {
  activeCategory?: CategorySlug | null;
  onSelect?: (category: CategorySlug | null) => void;
  asLinks?: boolean;
  className?: string;
}

export function CategoryPills({
  activeCategory = null,
  onSelect,
  asLinks = false,
  className,
}: CategoryPillsProps) {
  return (
    <ul
      className={cn(
        "no-scrollbar flex items-center gap-2.5 overflow-x-auto py-1",
        className
      )}
      aria-label="Gift occasions"
    >
      {CATEGORIES.map((category) => {
        const isActive = activeCategory === category;

        if (asLinks) {
          return (
            <li key={category} className="shrink-0">
              <Link
                href={`/explore?category=${encodeURIComponent(category)}`}
                className={cn(
                  "inline-flex min-h-9 shrink-0 items-center justify-center rounded-full border px-4 py-2 text-sm font-medium transition-colors",
                  isActive
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border bg-card text-foreground hover:border-primary/40 hover:bg-accent/50"
                )}
              >
                {category}
              </Link>
            </li>
          );
        }

        return (
          <li key={category} className="shrink-0">
            <button
              type="button"
              aria-pressed={isActive}
              onClick={() => onSelect?.(isActive ? null : category)}
              className={cn(
                "relative inline-flex min-h-9 shrink-0 items-center justify-center rounded-full border px-4 py-2 text-sm font-medium transition-colors",
                isActive
                  ? "border-primary text-primary-foreground"
                  : "border-border bg-card text-foreground hover:border-primary/40"
              )}
            >
              {isActive && (
                <motion.span
                  layoutId="category-pill-active"
                  transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
                  aria-hidden="true"
                  className="absolute inset-0 rounded-full bg-primary"
                />
              )}
              <span className="relative z-10">{category}</span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
