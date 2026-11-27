"use client";

import React from "react";
import { MotionConfig } from "framer-motion";
import { GiftStoreProvider } from "@/context/GiftStoreContext";
import { Toaster } from "@/components/ui/sonner";

export function ClientProviders({ children }: { children: React.ReactNode }) {
  return (
    <MotionConfig reducedMotion="user">
      <GiftStoreProvider>
        {children}
        <Toaster position="top-center" richColors />
      </GiftStoreProvider>
    </MotionConfig>
  );
}
