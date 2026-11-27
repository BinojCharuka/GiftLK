import React, { Suspense } from "react";
import { GiftBuilderClient } from "@/components/features/builder/GiftBuilderClient";

export default function BuildBoxPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-[1200px] px-4 py-8 text-sm text-muted-foreground">
          Loading box builder...
        </div>
      }
    >
      <GiftBuilderClient />
    </Suspense>
  );
}
