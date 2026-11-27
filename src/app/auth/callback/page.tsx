"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { useGiftStore } from "@/context/GiftStoreContext";
import { setApiAccessToken } from "@/lib/api";
import { getSupabaseClient } from "@/lib/supabase";

function formatCallbackLinkError(rawMessage: string): string {
  const lower = rawMessage.toLowerCase();
  if (
    lower.includes("expired") ||
    lower.includes("already") ||
    lower.includes("invalid grant") ||
    lower.includes("code verifier") ||
    lower.includes("both auth code")
  ) {
    return "This sign-in link has expired, is invalid, or was already used. Please sign in again.";
  }
  return rawMessage;
}

export default function AuthCallbackPage() {
  const router = useRouter();
  const { finalizeAuthenticatedRedirect, logout } = useGiftStore();
  const [errorMsg, setErrorMsg] = useState("");
  const [retrying, setRetrying] = useState(false);

  const exchangePromiseRef = useRef<Promise<{ error: Error | null }> | null>(
    null
  );
  const verifyPromiseRef = useRef<Promise<{
    ok: boolean;
    error?: string;
    redirectTo?: string;
    resumedAction?: string;
    sellerApplicationError?: string | null;
    user?: { role?: string; status?: string };
  }> | null>(null);
  const completedRedirectRef = useRef(false);

  const runVerificationAndRedirect = useCallback(async () => {
    if (!verifyPromiseRef.current) {
      verifyPromiseRef.current = finalizeAuthenticatedRedirect().finally(
        () => {
          verifyPromiseRef.current = null;
        }
      );
    }
    const res = await verifyPromiseRef.current;
    if (!res.ok) {
      setErrorMsg(
        res.error ||
          "Could not verify your GiftLK account role with the API server."
      );
      return;
    }

    if (completedRedirectRef.current) return;
    completedRedirectRef.current = true;

    if (res.user?.status === "SUSPENDED") {
      toast.error("Your account is suspended");
      router.replace("/profile");
      return;
    }

    if (res.sellerApplicationError) {
      toast.error(res.sellerApplicationError);
      router.replace(res.redirectTo || "/seller");
      return;
    }

    if (res.resumedAction) {
      toast.success(res.resumedAction);
    } else if (res.user?.role === "ADMIN") {
      toast.success("Signed in as Administrator");
    } else if (res.user?.role === "SELLER") {
      toast.success("Signed in to Seller Studio");
    } else {
      toast.success("Signed in with Google!");
    }

    router.replace(res.redirectTo || "/");
  }, [finalizeAuthenticatedRedirect, router]);

  useEffect(() => {
    let active = true;

    const finalizeOAuth = async () => {
      try {
        const url = new URL(window.location.href);
        const params = url.searchParams;
        const hashParams = new URLSearchParams(url.hash.replace(/^#/, ""));
        const oauthError =
          params.get("error_description") ||
          params.get("error") ||
          hashParams.get("error_description") ||
          hashParams.get("error");
        if (oauthError) {
          if (active) setErrorMsg(formatCallbackLinkError(oauthError));
          return;
        }

        const supabase = getSupabaseClient();

        // Check existing session FIRST: detectSessionInUrl: true may already have
        // consumed the PKCE ?code= before this effect runs.
        const initialSessionResult = await supabase.auth.getSession();
        let session = initialSessionResult.data.session;
        let sessionError = initialSessionResult.error;

        const code = params.get("code");
        const tokenHash = params.get("token_hash");
        const otpType = params.get("type");

        if (!session && !sessionError && code) {
          if (!exchangePromiseRef.current) {
            exchangePromiseRef.current = supabase.auth
              .exchangeCodeForSession(code)
              .then(({ error }) => ({ error: error ?? null }))
              .catch((err: unknown) => ({
                error: err instanceof Error ? err : new Error("Exchange failed"),
              }));
          }
          const { error: exchangeError } = await exchangePromiseRef.current;

          const afterExchange = await supabase.auth.getSession();
          session = afterExchange.data.session;
          sessionError = afterExchange.error;

          if (!session && exchangeError) {
            if (active) setErrorMsg(formatCallbackLinkError(exchangeError.message));
            return;
          }
        } else if (!session && !sessionError && tokenHash && otpType) {
          if (!exchangePromiseRef.current) {
            exchangePromiseRef.current = supabase.auth
              .verifyOtp({
                token_hash: tokenHash,
                type: otpType as "signup" | "email" | "recovery" | "magiclink",
              })
              .then(({ error }) => ({ error: error ?? null }))
              .catch((err: unknown) => ({
                error:
                  err instanceof Error ? err : new Error("Verification failed"),
              }));
          }
          const { error: verifyErr } = await exchangePromiseRef.current;
          const afterVerify = await supabase.auth.getSession();
          session = afterVerify.data.session;
          sessionError = afterVerify.error;

          if (!session && verifyErr) {
            if (active) setErrorMsg(formatCallbackLinkError(verifyErr.message));
            return;
          }
        }

        if (sessionError) {
          if (active) setErrorMsg(formatCallbackLinkError(sessionError.message));
          return;
        }

        if (!session?.user) {
          if (active) {
            setErrorMsg(
              "Could not verify your session. The link may have expired or already been used — please sign in again."
            );
          }
          return;
        }

        if (params.has("code") || params.has("token_hash") || url.hash) {
          window.history.replaceState(null, "", window.location.pathname);
        }

        setApiAccessToken(session.access_token ?? null);

        if (active) {
          await runVerificationAndRedirect();
        }
      } catch (err) {
        if (active) {
          setErrorMsg(
            err instanceof Error
              ? formatCallbackLinkError(err.message)
              : "Unexpected error during Google sign-in."
          );
        }
      }
    };

    finalizeOAuth();

    return () => {
      active = false;
    };
  }, [runVerificationAndRedirect]);

  return (
    <main className="flex min-h-dvh flex-col items-center justify-center bg-background px-6 text-center">
      <div className="w-full max-w-sm rounded-3xl border border-border bg-card p-8">
        <p className="text-xl font-extrabold tracking-tight text-primary">
          GiftLK
        </p>

        {errorMsg ? (
          <>
            <h1 className="mt-4 text-lg font-bold text-foreground">
              Sign-in verification paused
            </h1>
            <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
              {errorMsg}
            </p>
            <div className="mt-6 flex flex-col gap-2.5">
              <button
                type="button"
                disabled={retrying}
                onClick={async () => {
                  setRetrying(true);
                  setErrorMsg("");
                  await runVerificationAndRedirect();
                  setRetrying(false);
                }}
                className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-full bg-primary px-5 text-sm font-semibold text-primary-foreground disabled:opacity-60"
              >
                <RefreshCw
                  className={retrying ? "size-4 animate-spin" : "size-4"}
                  aria-hidden="true"
                />
                {retrying ? "Retrying..." : "Retry verification"}
              </button>
              <Link
                href="/auth/login"
                onClick={() => logout()}
                className="inline-flex min-h-11 w-full items-center justify-center rounded-full border border-border bg-background px-5 text-sm font-semibold text-foreground"
              >
                Back to login
              </Link>
            </div>
          </>
        ) : (
          <>
            <div
              className="mx-auto mt-5 h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent"
              aria-hidden="true"
            />
            <h1 className="mt-4 text-base font-bold text-foreground">
              Verifying your GiftLK account...
            </h1>
            <p className="mt-1.5 text-xs text-muted-foreground">
              Resolving your permissions securely before redirecting.
            </p>
          </>
        )}
      </div>
    </main>
  );
}
