import React from "react";
import { AuthSplitView } from "@/components/features/auth/AuthSplitView";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ redirect?: string }>;
}) {
  const params = await searchParams;
  return <AuthSplitView initialMode="login" returnTo={params.redirect ?? null} />;
}
