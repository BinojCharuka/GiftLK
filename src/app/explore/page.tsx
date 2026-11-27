import React, { Suspense } from "react";
import { ExploreClient } from "@/components/features/explore/ExploreClient";

export default function ExplorePage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-[1200px] px-4 py-8 text-sm text-muted-foreground">
          Loading gifts...
        </div>
      }
    >
      <ExploreClient />
    </Suspense>
  );
}
