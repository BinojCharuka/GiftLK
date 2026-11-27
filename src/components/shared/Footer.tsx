import React from "react";
import Link from "next/link";

export function Footer() {
  return (
    <footer className="hidden md:block border-t border-border bg-card mt-auto">
      <div className="mx-auto flex max-w-[1200px] flex-wrap items-center justify-between gap-3 px-4 py-6 text-xs text-muted-foreground lg:px-6">
        <p>GiftLK · Gifts from Sri Lankan sellers</p>
        <nav aria-label="Footer" className="flex items-center gap-2">
          <Link href="/explore" className="hover:text-foreground transition-colors">
            About
          </Link>
          <span aria-hidden="true">·</span>
          <Link href="/chat" className="hover:text-foreground transition-colors">
            Contact
          </Link>
          <span aria-hidden="true">·</span>
          <Link href="/profile?tab=help" className="hover:text-foreground transition-colors">
            Returns
          </Link>
          <span aria-hidden="true">·</span>
          <Link href="/profile?tab=help" className="hover:text-foreground transition-colors">
            Terms
          </Link>
          <span aria-hidden="true">·</span>
          <Link href="/profile?tab=help" className="hover:text-foreground transition-colors">
            Privacy
          </Link>
        </nav>
      </div>
    </footer>
  );
}
