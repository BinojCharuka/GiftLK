"use client";

import React from "react";
import { RefreshCw } from "lucide-react";
import { useGiftStore } from "@/context/GiftStoreContext";
import { DesktopHeader } from "@/components/shared/DesktopHeader";
import { MobileTopBar } from "@/components/shared/MobileTopBar";
import { MobileBottomNav } from "@/components/shared/MobileBottomNav";
import { Footer } from "@/components/shared/Footer";
import { cn } from "@/lib/utils";

interface AppShellProps {
  children: React.ReactNode;
  showMobileTopBar?: boolean;
  showMobileBottomNav?: boolean;
  hideDesktopChrome?: boolean;
  mainClassName?: string;
}

export function AppShell({
  children,
  showMobileTopBar = false,
  showMobileBottomNav = true,
  hideDesktopChrome = false,
  mainClassName,
}: AppShellProps) {
  const { authError, refreshAccount, logout } = useGiftStore();

  return (
    <div className="flex min-h-dvh flex-col bg-background">
      <a href="#main-content" className="visually-hidden">
        Skip to content
      </a>

      {!hideDesktopChrome && <DesktopHeader />}
      {showMobileTopBar && <MobileTopBar />}

      {authError && (
        <div
          role="alert"
          className="border-b border-primary/30 bg-primary-soft px-4 py-2.5 text-xs text-foreground"
        >
          <div className="mx-auto flex max-w-[1200px] flex-wrap items-center justify-between gap-2">
            <span className="font-medium text-primary">{authError}</span>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => refreshAccount()}
                className="inline-flex items-center gap-1 font-bold text-primary underline"
              >
                <RefreshCw className="size-3" aria-hidden="true" />
                Retry
              </button>
              <button
                type="button"
                onClick={() => logout()}
                className="font-semibold text-muted-foreground underline"
              >
                Sign out
              </button>
            </div>
          </div>
        </div>
      )}

      <main
        id="main-content"
        tabIndex={-1}
        className={cn(
          "gift-page-in flex-1 outline-none",
          showMobileBottomNav ? "pb-20 md:pb-10" : "pb-6 md:pb-10",
          mainClassName
        )}
      >
        {children}
      </main>

      {!hideDesktopChrome && <Footer />}
      {showMobileBottomNav && <MobileBottomNav />}
    </div>
  );
}
