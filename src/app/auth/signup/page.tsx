import React from "react";
import { AuthSplitView } from "@/components/features/auth/AuthSplitView";

export default async function SignupPage({
  searchParams,
}: {
  searchParams: Promise<{ role?: string; redirect?: string }>;
}) {
  const params = await searchParams;
  const role = params.role === "seller" ? "seller" : "buyer";
  return (
    <AuthSplitView
      initialMode="signup"
      initialRole={role}
      returnTo={params.redirect ?? null}
    />
  );
}
