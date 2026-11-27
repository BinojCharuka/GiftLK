import React, { Suspense } from "react";
import { ProfileClient } from "@/components/features/profile/ProfileClient";

export default function ProfilePage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-[1200px] px-4 py-8 text-sm text-muted-foreground">
          Loading profile...
        </div>
      }
    >
      <ProfileClient />
    </Suspense>
  );
}
