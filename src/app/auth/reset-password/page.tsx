"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { useGiftStore } from "@/context/GiftStoreContext";
import { setApiAccessToken } from "@/lib/api";
import { getSupabaseClient } from "@/lib/supabase";

function formatResetLinkError(rawMessage: string): string {
  const lower = rawMessage.toLowerCase();
  if (
    lower.includes("expired") ||
    lower.includes("already") ||
    lower.includes("otp_expired") ||
    lower.includes("invalid grant") ||
    lower.includes("code verifier")
  ) {
    return "Password reset link is invalid, expired, or has already been used. Request a fresh link from login.";
  }
  return rawMessage;
}

export default function ResetPasswordPage() {
  const router = useRouter();
  const { updatePassword } = useGiftStore();
  const [ready, setReady] = useState(false);
  const [linkError, setLinkError] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState("");
  const exchangePromiseRef = useRef<Promise<{ error: Error | null }> | null>(
    null
  );

  useEffect(() => {
    let active = true;
    const supabase = getSupabaseClient();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (!active) return;
      if (
        (event === "PASSWORD_RECOVERY" || event === "SIGNED_IN") &&
        session?.user
      ) {
        setApiAccessToken(session.access_token ?? null);
        setLinkError("");
        setReady(true);
      }
    });

    const initRecovery = async () => {
      try {
        const url = new URL(window.location.href);
        const params = url.searchParams;
        const hashParams = new URLSearchParams(url.hash.replace(/^#/, ""));
        const err =
          params.get("error_description") ||
          params.get("error") ||
          hashParams.get("error_description") ||
          hashParams.get("error");
        if (err) {
          if (active) setLinkError(formatResetLinkError(err));
          return;
        }

        // Check existing session FIRST so detectSessionInUrl: true auto-exchange
        // does not conflict with manual exchangeCodeForSession().
        const initial = await supabase.auth.getSession();
        let session = initial.data.session;
        let sessionErr = initial.error;

        const code = params.get("code");
        const tokenHash = params.get("token_hash");
        const otpType = params.get("type");

        if (!session && !sessionErr && code) {
          if (!exchangePromiseRef.current) {
            exchangePromiseRef.current = supabase.auth
              .exchangeCodeForSession(code)
              .then(({ error }) => ({ error: error ?? null }))
              .catch((e: unknown) => ({
                error: e instanceof Error ? e : new Error("Recovery failed"),
              }));
          }
          const { error: exchangeErr } = await exchangePromiseRef.current;

          const afterExchange = await supabase.auth.getSession();
          session = afterExchange.data.session;
          sessionErr = afterExchange.error;

          if (!session && exchangeErr) {
            if (active) setLinkError(formatResetLinkError(exchangeErr.message));
            return;
          }
        } else if (!session && !sessionErr && tokenHash && otpType === "recovery") {
          if (!exchangePromiseRef.current) {
            exchangePromiseRef.current = supabase.auth
              .verifyOtp({ token_hash: tokenHash, type: "recovery" })
              .then(({ error }) => ({ error: error ?? null }))
              .catch((e: unknown) => ({
                error: e instanceof Error ? e : new Error("Recovery failed"),
              }));
          }
          const { error: verifyErr } = await exchangePromiseRef.current;
          const afterVerify = await supabase.auth.getSession();
          session = afterVerify.data.session;
          sessionErr = afterVerify.error;

          if (!session && verifyErr) {
            if (active) setLinkError(formatResetLinkError(verifyErr.message));
            return;
          }
        }

        if (sessionErr) {
          if (active) setLinkError(formatResetLinkError(sessionErr.message));
          return;
        }

        if (!session?.user) {
          if (active) {
            setLinkError(
              "Password reset link is invalid, expired, or has already been used. Request a fresh link from login."
            );
          }
          return;
        }

        if (params.has("code") || params.has("token_hash") || url.hash) {
          window.history.replaceState(null, "", window.location.pathname);
        }

        setApiAccessToken(session.access_token ?? null);
        if (active) setReady(true);
      } catch (err) {
        if (active) {
          setLinkError(
            err instanceof Error
              ? formatResetLinkError(err.message)
              : "Could not initialize password recovery."
          );
        }
      }
    };

    initRecovery();
    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (password.length < 6) {
      setFormError("New password must be at least 6 characters.");
      return;
    }
    if (password !== confirm) {
      setFormError("Passwords do not match.");
      return;
    }
    setFormError("");
    setSubmitting(true);
    const res = await updatePassword(password);
    setSubmitting(false);

    if (!res.ok) {
      setFormError(res.error || "Could not update password.");
      return;
    }

    toast.success("Password updated! Signed in to GiftLK.");
    router.replace(res.redirectTo || "/");
  };

  return (
    <main className="flex min-h-dvh flex-col items-center justify-center bg-background px-6 py-8">
      <div className="w-full max-w-sm rounded-3xl border border-border bg-card p-8">
        <Link href="/" className="text-xl font-extrabold tracking-tight text-primary">
          GiftLK
        </Link>

        <h1 className="mt-4 text-xl font-extrabold text-foreground">
          Set new password
        </h1>

        {linkError ? (
          <div className="mt-4">
            <p className="rounded-xl border border-primary/40 bg-primary-soft p-3 text-xs font-medium text-primary">
              {linkError}
            </p>
            <Link
              href="/auth/login"
              className="mt-5 inline-flex min-h-11 w-full items-center justify-center rounded-full bg-primary px-5 text-sm font-semibold text-primary-foreground"
            >
              Back to login
            </Link>
          </div>
        ) : !ready ? (
          <p className="mt-4 text-xs text-muted-foreground">
            Verifying your reset link...
          </p>
        ) : (
          <form onSubmit={handleSubmit} className="mt-4 flex flex-col gap-3.5">
            {formError && (
              <p
                role="alert"
                className="rounded-xl border border-primary/40 bg-primary-soft p-3 text-xs font-medium text-primary"
              >
                {formError}
              </p>
            )}
            <div>
              <label
                htmlFor="new-password"
                className="block text-xs font-bold text-foreground"
              >
                New password
              </label>
              <input
                id="new-password"
                type="password"
                minLength={6}
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="At least 6 characters"
                className="mt-1 h-11 w-full rounded-2xl border border-border bg-background px-4 text-sm"
              />
            </div>
            <div>
              <label
                htmlFor="confirm-password"
                className="block text-xs font-bold text-foreground"
              >
                Confirm password
              </label>
              <input
                id="confirm-password"
                type="password"
                minLength={6}
                required
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
                placeholder="Re-enter password"
                className="mt-1 h-11 w-full rounded-2xl border border-border bg-background px-4 text-sm"
              />
            </div>
            <button
              type="submit"
              disabled={submitting}
              className="mt-1 min-h-11 rounded-full bg-primary px-5 text-sm font-semibold text-primary-foreground disabled:opacity-60"
            >
              {submitting ? "Updating..." : "Save password"}
            </button>
          </form>
        )}
      </div>
    </main>
  );
}
