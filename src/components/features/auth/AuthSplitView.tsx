"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { useGiftStore } from "@/context/GiftStoreContext";
import { DISTRICTS } from "@/data/mockData";
import { sanitizeReturnPath } from "@/lib/pendingAction";
import { isValidSriLankaPhone, normalizeSriLankaPhoneDigits } from "@/lib/phone";
import { Checkbox } from "@/components/ui/checkbox";
import type { District } from "@/types";

interface AuthSplitViewProps {
  initialMode: "login" | "signup";
  initialRole?: "buyer" | "seller";
  returnTo?: string | null;
}

const SHOP_CATEGORIES = [
  "Birthday Boxes",
  "Chocolates & Sweets",
  "Artisan Keepsakes",
  "Self-Care Hampers",
  "Wedding Favors",
  "Kids Gift Boxes",
];

function GoogleIcon() {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      aria-hidden="true"
      className="shrink-0"
    >
      <path
        fill="#4285F4"
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
      />
      <path
        fill="#34A853"
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
      />
      <path
        fill="#FBBC05"
        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
      />
      <path
        fill="#EA4335"
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
      />
    </svg>
  );
}

export function AuthSplitView({
  initialMode,
  initialRole = "buyer",
  returnTo,
}: AuthSplitViewProps) {
  const router = useRouter();
  const safeReturnTo = sanitizeReturnPath(returnTo);
  const {
    authLoading,
    authError,
    isAuthenticated,
    user,
    latestSellerApplication,
    clearAuthError,
    loginWithEmailPassword,
    sendEmailOtp,
    verifyEmailOtp,
    sendPasswordResetEmail,
    signupAccount,
    loginWithGoogle,
    finalizeAuthenticatedRedirect,
    continueAsGuest,
    logout,
  } = useGiftStore();

  const [authMode, setAuthMode] = useState<"login" | "signup">(initialMode);
  const [submitting, setSubmitting] = useState(false);
  const [googleSubmitting, setGoogleSubmitting] = useState(false);
  const [retryingVerify, setRetryingVerify] = useState(false);

  // Shared Login state (NO role selection on login)
  const [loginMethod, setLoginMethod] = useState<
    "email" | "email-otp" | "forgot"
  >("email");
  const [loginEmail, setLoginEmail] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [otp, setOtp] = useState("");
  const [loginError, setLoginError] = useState("");
  const [loginInfo, setLoginInfo] = useState("");

  // Customer / Seller Registration state
  const [signupIntent, setSignupIntent] = useState<"buyer" | "seller">(
    initialRole
  );
  const [signupName, setSignupName] = useState("");
  const [signupUsername, setSignupUsername] = useState("");
  const [signupPhone, setSignupPhone] = useState("");
  const [signupEmail, setSignupEmail] = useState("");
  const [signupPassword, setSignupPassword] = useState("");
  const [customerAddressStreet, setCustomerAddressStreet] = useState("");
  const [customerAddressDistrict, setCustomerAddressDistrict] =
    useState<District>("Colombo");

  // Seller Application Fields
  const [shopName, setShopName] = useState("");
  const [shopDescription, setShopDescription] = useState("");
  const [shopCategory, setShopCategory] = useState(SHOP_CATEGORIES[0]);
  const [shopDistrict, setShopDistrict] = useState<District>("Colombo");
  const [shopAddress, setShopAddress] = useState("");
  const [businessContact, setBusinessContact] = useState("");
  const [businessRegNo, setBusinessRegNo] = useState("");
  const [shopLogo, setShopLogo] = useState("");
  const [additionalInfo, setAdditionalInfo] = useState("");

  const [agreed, setAgreed] = useState(false);
  const [signupError, setSignupError] = useState("");
  const [signupSuccessNote, setSignupSuccessNote] = useState("");

  const switchMode = (nextMode: "login" | "signup") => {
    setAuthMode(nextMode);
    setLoginError("");
    setLoginInfo("");
    setSignupError("");
    setSignupSuccessNote("");
    clearAuthError();
    if (typeof window !== "undefined") {
      const redirectParam =
        safeReturnTo !== "/"
          ? `redirect=${encodeURIComponent(safeReturnTo)}`
          : "";
      let nextPath = nextMode === "signup" ? "/auth/signup" : "/auth/login";
      const qs = [
        nextMode === "signup" && signupIntent === "seller" ? "role=seller" : "",
        redirectParam,
      ]
        .filter(Boolean)
        .join("&");
      if (qs) nextPath = `${nextPath}?${qs}`;
      window.history.replaceState(null, "", nextPath);
    }
  };

  const completeLoginRedirect = (res: {
    redirectTo?: string;
    resumedAction?: string;
    sellerApplicationError?: string | null;
    user?: { role?: string; status?: string };
  }) => {
    if (res.user?.status === "SUSPENDED") {
      toast.error("Account suspended");
      router.push("/profile");
      return;
    }
    if (res.sellerApplicationError) {
      toast.error(res.sellerApplicationError);
      router.push(res.redirectTo || "/seller");
      return;
    }
    if (res.resumedAction) {
      toast.success(res.resumedAction);
    } else if (res.user?.role === "ADMIN") {
      toast.success("Signed in as Administrator");
    } else if (res.user?.role === "SELLER") {
      toast.success("Signed in to Seller Studio");
    } else {
      toast.success("Welcome back to GiftLK!");
    }
    router.push(res.redirectTo || "/");
  };

  const handleRetryVerification = async () => {
    setRetryingVerify(true);
    setLoginError("");
    const res = await finalizeAuthenticatedRedirect(safeReturnTo);
    setRetryingVerify(false);
    if (!res.ok) {
      setLoginError(res.error || "Verification still failing. Check backend API.");
      return;
    }
    completeLoginRedirect(res);
  };

  const handleEmailPasswordLogin = async (
    e: React.FormEvent<HTMLFormElement>
  ) => {
    e.preventDefault();
    if (!loginEmail.includes("@") || loginPassword.length < 6) {
      setLoginError("Enter a valid email address and password (6+ chars).");
      return;
    }
    setLoginError("");
    setLoginInfo("");
    setSubmitting(true);
    const res = await loginWithEmailPassword(
      loginEmail,
      loginPassword,
      safeReturnTo
    );
    setSubmitting(false);
    if (!res.ok) {
      setLoginError(res.error || "Invalid email or password.");
      return;
    }
    completeLoginRedirect(res);
  };

  const handleSendEmailOtp = async () => {
    if (!loginEmail.includes("@")) {
      setLoginError("Enter your email address first to receive a 6-digit code.");
      return;
    }
    setLoginError("");
    setLoginInfo("");
    setSubmitting(true);
    const res = await sendEmailOtp(loginEmail);
    setSubmitting(false);
    if (!res.ok) {
      setLoginError(res.error || "Could not send email verification code.");
      return;
    }
    setOtp("");
    setLoginMethod("email-otp");
    toast.success(`Verification code sent to ${loginEmail}`);
  };

  const handleVerifyEmailOtp = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!/^\d{6}$/.test(otp.trim())) {
      setLoginError("Enter the 6-digit code sent to your email.");
      return;
    }
    setLoginError("");
    setSubmitting(true);
    const res = await verifyEmailOtp(loginEmail, otp, safeReturnTo);
    setSubmitting(false);
    if (!res.ok) {
      setLoginError(res.error || "Invalid email code.");
      return;
    }
    completeLoginRedirect(res);
  };

  const handleForgotPassword = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!loginEmail.includes("@")) {
      setLoginError("Enter your registered email address.");
      return;
    }
    setLoginError("");
    setLoginInfo("");
    setSubmitting(true);
    const res = await sendPasswordResetEmail(loginEmail);
    setSubmitting(false);
    if (!res.ok) {
      setLoginError(res.error || "Could not send password reset email.");
      return;
    }
    setLoginInfo(
      `Password reset link sent to ${loginEmail}. Open the link in your email to set a new password.`
    );
    toast.success("Reset link sent! Check your email inbox.");
  };

  const isValidOptionalHttpUrl = (value: string) => {
    const trimmed = value.trim();
    if (!trimmed) return true;
    try {
      const parsed = new URL(trimmed);
      return parsed.protocol === "http:" || parsed.protocol === "https:";
    } catch {
      return false;
    }
  };

  const buildSellerDraftPayload = () => ({
    shopName: shopName.trim(),
    shopDescription: shopDescription.trim(),
    ownerName: signupName.trim() || undefined,
    district: shopDistrict,
    shopAddress: shopAddress.trim(),
    businessContact: businessContact.trim() || signupPhone.trim(),
    businessRegNo: businessRegNo.trim() || undefined,
    shopLogo: shopLogo.trim() || undefined,
    additionalInfo: additionalInfo.trim() || undefined,
    phone: normalizeSriLankaPhoneDigits(signupPhone) || signupPhone.trim(),
    category: shopCategory,
  });

  const validateSellerSignupFields = (): string | null => {
    if (!isValidSriLankaPhone(signupPhone)) {
      return "Please enter a valid 9-digit Sri Lankan mobile number (e.g. 77 123 4567 or 077 123 4567).";
    }
    if (
      shopName.trim().length < 2 ||
      shopDescription.trim().length < 5 ||
      shopAddress.trim().length < 3 ||
      businessContact.trim().length < 5
    ) {
      return "Complete all required shop fields (Shop name, Description, Address, and Business contact details).";
    }
    if (!isValidOptionalHttpUrl(shopLogo)) {
      return "Shop logo URL must start with http:// or https:// (or leave it blank).";
    }
    return null;
  };

  const handleGoogleAuth = async (target: "login" | "signup") => {
    if (target === "login") {
      setLoginError("");
    } else {
      setSignupError("");
      if (signupIntent === "seller") {
        const validationMsg = validateSellerSignupFields();
        if (validationMsg) {
          setSignupError(validationMsg);
          return;
        }
      }
    }

    setGoogleSubmitting(true);
    const res = await loginWithGoogle(
      target === "signup" ? signupIntent : "buyer",
      target === "signup" && signupIntent === "seller"
        ? buildSellerDraftPayload()
        : undefined,
      safeReturnTo
    );
    if (!res.ok) {
      setGoogleSubmitting(false);
      const message =
        res.error || "Could not start Google sign-in right now.";
      if (target === "login") {
        setLoginError(message);
      } else {
        setSignupError(message);
      }
      toast.error("Google sign-in unavailable");
    }
  };

  const handleSignupSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!signupName.trim()) {
      setSignupError("Please enter your full name.");
      return;
    }
    if (!isValidSriLankaPhone(signupPhone)) {
      setSignupError(
        "Please enter a valid 9-digit Sri Lankan mobile number (e.g. 77 123 4567 or 077 123 4567)."
      );
      return;
    }
    if (!signupEmail.includes("@")) {
      setSignupError("Enter a valid email address.");
      return;
    }
    if (signupPassword.length < 6) {
      setSignupError("Password must be at least 6 characters.");
      return;
    }
    if (signupIntent === "seller") {
      const validationMsg = validateSellerSignupFields();
      if (validationMsg) {
        setSignupError(validationMsg);
        return;
      }
    }
    if (!agreed) {
      setSignupError("Please agree to the Terms of Service and Privacy Policy.");
      return;
    }

    setSignupError("");
    setSignupSuccessNote("");
    setSubmitting(true);
    const res = await signupAccount({
      name: signupName,
      username: signupUsername.trim() || undefined,
      phone: signupPhone,
      email: signupEmail,
      password: signupPassword,
      intent: signupIntent,
      initialAddress:
        signupIntent === "buyer" && customerAddressStreet.trim().length >= 3
          ? {
              street: customerAddressStreet.trim(),
              district: customerAddressDistrict,
            }
          : undefined,
      sellerApplication:
        signupIntent === "seller" ? buildSellerDraftPayload() : undefined,
    });
    setSubmitting(false);

    if (!res.ok) {
      setSignupError(res.error || "Could not create account.");
      return;
    }

    if (res.needsVerification) {
      setSignupSuccessNote(
        signupIntent === "seller"
          ? `Confirmation email sent to ${signupEmail}. Confirm your email and sign in — your seller application for "${shopName.trim()}" will be submitted for Admin review.`
          : `Confirmation email sent to ${signupEmail}. Confirm your email, then log in.`
      );
      toast.success("Account created! Check your email to confirm.");
      return;
    }

    if (res.sellerApplicationError) {
      toast.error(res.sellerApplicationError);
      router.push(res.redirectTo || "/seller");
      return;
    }

    toast.success(
      signupIntent === "seller"
        ? "Account created & seller application submitted for approval."
        : "Account created! Welcome to GiftLK."
    );
    router.push(res.redirectTo || (signupIntent === "seller" ? "/seller" : "/"));
  };

  const renderLoginContent = (idPrefix: string) => (
    <div className="w-full max-w-[390px]">
      <Link
        href="/"
        className="text-xl font-extrabold tracking-tight text-primary md:hidden"
      >
        GiftLK
      </Link>

      <h1 className="mt-8 text-2xl font-extrabold tracking-tight text-foreground md:mt-0 md:text-[28px]">
        {loginMethod === "forgot" ? "Reset your password" : "Welcome back"}
      </h1>
      <p className="mt-1.5 text-sm text-muted-foreground">
        {loginMethod === "forgot"
          ? "Enter your registered email and we will send you a password reset link."
          : loginMethod === "email-otp"
          ? `Enter the 6-digit code sent to ${loginEmail}.`
          : "One sign-in for Customers, Sellers, and Administrators."}
      </p>

      {(loginError || authError) && (
        <div
          role="alert"
          className="mt-4 rounded-xl border border-primary/40 bg-primary-soft px-3.5 py-2.5 text-xs font-medium text-primary"
        >
          <p>{loginError || authError}</p>
          {authError && (
            <button
              type="button"
              disabled={retryingVerify}
              onClick={handleRetryVerification}
              className="mt-2 inline-flex items-center gap-1 font-bold underline"
            >
              <RefreshCw
                className={retryingVerify ? "size-3 animate-spin" : "size-3"}
                aria-hidden="true"
              />
              {retryingVerify ? "Retrying verification..." : "Retry verification"}
            </button>
          )}
        </div>
      )}

      {loginInfo && (
        <div
          role="status"
          className="mt-4 rounded-xl border border-border bg-pastel-sage/50 px-3.5 py-2.5 text-xs font-medium text-foreground"
        >
          {loginInfo}
        </div>
      )}

      {loginMethod === "email" && (
        <form
          onSubmit={handleEmailPasswordLogin}
          className="mt-6 flex flex-col gap-4"
        >
          <div>
            <label
              htmlFor={`${idPrefix}-email`}
              className="block text-xs font-bold text-foreground"
            >
              Email address
            </label>
            <input
              id={`${idPrefix}-email`}
              name="email"
              type="email"
              autoComplete="email"
              required
              value={loginEmail}
              onChange={(e) => setLoginEmail(e.target.value)}
              placeholder="nimali@example.lk"
              className="mt-1.5 h-12 w-full rounded-2xl border border-border bg-card px-4 text-sm text-foreground"
            />
          </div>
          <div>
            <div className="flex items-center justify-between">
              <label
                htmlFor={`${idPrefix}-pwd`}
                className="block text-xs font-bold text-foreground"
              >
                Password
              </label>
              <button
                type="button"
                onClick={() => {
                  setLoginError("");
                  setLoginInfo("");
                  setLoginMethod("forgot");
                }}
                className="text-xs font-semibold text-primary hover:underline"
              >
                Forgot password?
              </button>
            </div>
            <input
              id={`${idPrefix}-pwd`}
              name="password"
              type="password"
              autoComplete="current-password"
              required
              value={loginPassword}
              onChange={(e) => setLoginPassword(e.target.value)}
              placeholder="••••••••"
              className="mt-1.5 h-12 w-full rounded-2xl border border-border bg-card px-4 text-sm text-foreground"
            />
          </div>
          <button
            type="submit"
            disabled={submitting}
            className="min-h-12 w-full rounded-full bg-primary text-sm font-semibold text-primary-foreground disabled:opacity-60"
          >
            {submitting ? "Signing in..." : "Log in"}
          </button>
          <button
            type="button"
            disabled={submitting}
            onClick={handleSendEmailOtp}
            className="text-xs font-semibold text-primary hover:underline"
          >
            Or send a 6-digit login code to email
          </button>
        </form>
      )}

      {loginMethod === "forgot" && (
        <form
          onSubmit={handleForgotPassword}
          className="mt-6 flex flex-col gap-4"
        >
          <div>
            <label
              htmlFor={`${idPrefix}-forgot-email`}
              className="block text-xs font-bold text-foreground"
            >
              Registered email
            </label>
            <input
              id={`${idPrefix}-forgot-email`}
              type="email"
              required
              value={loginEmail}
              onChange={(e) => setLoginEmail(e.target.value)}
              placeholder="you@example.com"
              className="mt-1.5 h-12 w-full rounded-2xl border border-border bg-card px-4 text-sm text-foreground"
            />
          </div>
          <button
            type="submit"
            disabled={submitting}
            className="min-h-12 w-full rounded-full bg-primary text-sm font-semibold text-primary-foreground disabled:opacity-60"
          >
            {submitting ? "Sending link..." : "Send reset link"}
          </button>
          <button
            type="button"
            onClick={() => {
              setLoginError("");
              setLoginInfo("");
              setLoginMethod("email");
            }}
            className="text-xs font-semibold text-muted-foreground underline"
          >
            Back to email login
          </button>
        </form>
      )}

      {loginMethod === "email-otp" && (
        <form
          onSubmit={handleVerifyEmailOtp}
          className="mt-6 flex flex-col gap-4"
        >
          <div>
            <label
              htmlFor={`${idPrefix}-otp`}
              className="block text-xs font-bold text-foreground"
            >
              Verification code
            </label>
            <input
              id={`${idPrefix}-otp`}
              name="otp"
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="\d{6}"
              maxLength={6}
              required
              value={otp}
              onChange={(e) => setOtp(e.target.value.replace(/\D/g, ""))}
              placeholder="123456"
              className="mt-1.5 h-12 w-full rounded-2xl border border-border bg-card px-4 font-mono text-base tracking-[0.35em] text-foreground placeholder:text-muted-foreground"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="min-h-12 w-full rounded-full bg-primary text-sm font-semibold text-primary-foreground disabled:opacity-60"
          >
            {submitting ? "Verifying..." : "Verify & log in"}
          </button>

          <button
            type="button"
            onClick={() => {
              setLoginError("");
              setOtp("");
              setLoginMethod("email");
            }}
            className="text-xs font-semibold text-muted-foreground underline"
          >
            Back to email login
          </button>
        </form>
      )}

      {loginMethod !== "forgot" && (
        <>
          <div className="my-5 flex items-center gap-3">
            <span className="h-px flex-1 bg-border" />
            <span className="text-xs text-muted-foreground">or</span>
            <span className="h-px flex-1 bg-border" />
          </div>

          <button
            type="button"
            disabled={submitting || googleSubmitting}
            onClick={() => handleGoogleAuth("login")}
            className="flex min-h-12 w-full items-center justify-center gap-2.5 rounded-full border border-border bg-card px-5 text-sm font-semibold text-foreground transition-colors hover:bg-secondary/60 disabled:opacity-60"
          >
            <GoogleIcon />
            <span>
              {googleSubmitting
                ? "Connecting to Google..."
                : "Continue with Google"}
            </span>
          </button>
        </>
      )}

      <div className="mt-5 text-center md:hidden">
        <button
          type="button"
          onClick={() => {
            continueAsGuest();
            router.push("/");
          }}
          className="text-xs font-medium text-muted-foreground underline underline-offset-4"
        >
          Browse as guest
        </button>
      </div>

      <p className="mt-6 text-center text-xs text-muted-foreground">
        New to GiftLK?{" "}
        <button
          type="button"
          onClick={() => switchMode("signup")}
          className="font-bold text-primary hover:underline"
        >
          Create an account
        </button>
      </p>
    </div>
  );

  const renderSignupContent = (idPrefix: string, withLiquidPill: boolean) => (
    <div className="w-full max-w-[420px]">
      <Link
        href="/"
        className="text-xl font-extrabold tracking-tight text-primary md:hidden"
      >
        GiftLK
      </Link>

      <h1 className="mt-6 text-2xl font-extrabold tracking-tight text-foreground md:mt-0 md:text-[28px]">
        Create your account
      </h1>
      <p className="mt-1 text-sm text-muted-foreground">
        Register as a Customer or apply for a Seller shop.
      </p>

      {withLiquidPill && (
        <div
          className="lq-track mt-4"
          data-role={signupIntent}
          role="radiogroup"
          aria-label="Account type"
        >
          <input
            type="radio"
            name={`${idPrefix}-role`}
            id={`${idPrefix}-r-buy`}
            className="visually-hidden"
            checked={signupIntent === "buyer"}
            onChange={() => setSignupIntent("buyer")}
          />
          <input
            type="radio"
            name={`${idPrefix}-role`}
            id={`${idPrefix}-r-sell`}
            className="visually-hidden"
            checked={signupIntent === "seller"}
            onChange={() => setSignupIntent("seller")}
          />
          <div className="lq-bg" aria-hidden="true">
            <span className="lq-blob b" />
            <span className="lq-blob a" />
          </div>
          <label htmlFor={`${idPrefix}-r-buy`} className="lq-opt lq-opt-buy">
            I want to buy
          </label>
          <label htmlFor={`${idPrefix}-r-sell`} className="lq-opt lq-opt-sell">
            I want to sell
          </label>
        </div>
      )}

      {signupError && (
        <div
          role="alert"
          className="mt-3 rounded-xl border border-primary/40 bg-primary-soft px-3.5 py-2.5 text-xs font-medium text-primary"
        >
          {signupError}
        </div>
      )}

      {signupSuccessNote && (
        <div
          role="status"
          className="mt-3 rounded-xl border border-border bg-pastel-sage/50 px-3.5 py-2.5 text-xs font-medium text-foreground"
        >
          {signupSuccessNote}
        </div>
      )}

      {signupIntent === "seller" && !authLoading && isAuthenticated ? (
        <div className="mt-4 rounded-2xl border border-primary/35 bg-primary-soft/60 p-4 text-xs text-foreground">
          <p className="font-bold text-primary">
            {user.role === "ADMIN"
              ? `Signed in as Administrator (${user.email || user.name})`
              : user.role === "SELLER"
              ? "Your seller account is active"
              : latestSellerApplication?.status === "PENDING"
              ? `Application for "${latestSellerApplication.shopName}" is pending Admin review`
              : `Already signed in as ${user.email || user.name}`}
          </p>
          <p className="mt-1.5 leading-relaxed text-muted-foreground">
            {user.role === "ADMIN"
              ? "Administrator accounts cannot submit seller applications. Review stores and applications in Admin Console."
              : user.role === "SELLER"
              ? "Open your Seller Studio to manage products, orders, and stories."
              : latestSellerApplication?.status === "PENDING"
              ? "You do not need another account — check your live approval status anytime in Seller Studio."
              : "Apply directly using your current GiftLK account without creating a duplicate account."}
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-2.5">
            <Link
              href={user.role === "ADMIN" ? "/admin" : "/seller"}
              className="inline-flex min-h-10 items-center justify-center rounded-full bg-primary px-5 text-xs font-semibold text-primary-foreground"
            >
              {user.role === "ADMIN"
                ? "Open Admin Console"
                : user.role === "SELLER"
                ? "Open Seller Studio"
                : latestSellerApplication?.status === "PENDING"
                ? "View application status"
                : "Continue to Seller Application"}
            </Link>
            <button
              type="button"
              onClick={() => void logout()}
              className="inline-flex min-h-10 items-center justify-center rounded-full border border-border bg-card px-4 text-xs font-semibold text-foreground hover:border-primary/40"
            >
              Sign out to use another account
            </button>
          </div>
        </div>
      ) : (
      <>
      <form onSubmit={handleSignupSubmit} className="mt-4 flex flex-col gap-3">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label
              htmlFor={`${idPrefix}-name`}
              className="block text-xs font-bold text-foreground"
            >
              Full name
            </label>
            <input
              id={`${idPrefix}-name`}
              name="name"
              type="text"
              autoComplete="name"
              required
              value={signupName}
              onChange={(e) => setSignupName(e.target.value)}
              placeholder="Nimali Perera"
              className="mt-1 h-10 w-full rounded-2xl border border-border bg-card px-3.5 text-sm text-foreground placeholder:text-muted-foreground"
            />
          </div>

          {signupIntent === "buyer" ? (
            <div>
              <label
                htmlFor={`${idPrefix}-username`}
                className="block text-xs font-bold text-foreground"
              >
                Username (optional)
              </label>
              <input
                id={`${idPrefix}-username`}
                name="username"
                type="text"
                autoComplete="username"
                value={signupUsername}
                onChange={(e) => setSignupUsername(e.target.value)}
                placeholder="nimali_p"
                className="mt-1 h-10 w-full rounded-2xl border border-border bg-card px-3.5 text-sm text-foreground placeholder:text-muted-foreground"
              />
            </div>
          ) : (
            <div>
              <label
                htmlFor={`${idPrefix}-signup-phone-top`}
                className="block text-xs font-bold text-foreground"
              >
                Mobile (+94)
              </label>
              <input
                id={`${idPrefix}-signup-phone-top`}
                type="tel"
                required
                value={signupPhone}
                onChange={(e) => setSignupPhone(e.target.value)}
                placeholder="77 123 4567"
                className="mt-1 h-10 w-full rounded-2xl border border-border bg-card px-3.5 text-sm text-foreground placeholder:text-muted-foreground"
              />
            </div>
          )}
        </div>

        {signupIntent === "buyer" && (
          <div>
            <label
              htmlFor={`${idPrefix}-signup-phone`}
              className="block text-xs font-bold text-foreground"
            >
              Mobile number
            </label>
            <div className="mt-1 flex h-10 items-center overflow-hidden rounded-2xl border border-border bg-card focus-within:border-primary">
              <span className="flex h-full items-center border-r border-border px-3.5 text-xs font-medium text-foreground">
                +94
              </span>
              <input
                id={`${idPrefix}-signup-phone`}
                name="phone"
                type="tel"
                inputMode="tel"
                autoComplete="tel-national"
                required
                value={signupPhone}
                onChange={(e) => setSignupPhone(e.target.value)}
                placeholder="77 123 4567"
                className="h-full flex-1 bg-transparent px-3 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none"
              />
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label
              htmlFor={`${idPrefix}-signup-email`}
              className="block text-xs font-bold text-foreground"
            >
              Email
            </label>
            <input
              id={`${idPrefix}-signup-email`}
              name="email"
              type="email"
              autoComplete="email"
              required
              value={signupEmail}
              onChange={(e) => setSignupEmail(e.target.value)}
              placeholder="you@example.com"
              className="mt-1 h-10 w-full rounded-2xl border border-border bg-card px-3.5 text-sm text-foreground placeholder:text-muted-foreground"
            />
          </div>

          <div>
            <label
              htmlFor={`${idPrefix}-signup-password`}
              className="block text-xs font-bold text-foreground"
            >
              Password
            </label>
            <input
              id={`${idPrefix}-signup-password`}
              name="password"
              type="password"
              autoComplete="new-password"
              minLength={6}
              required
              value={signupPassword}
              onChange={(e) => setSignupPassword(e.target.value)}
              placeholder="Min 6 chars"
              className="mt-1 h-10 w-full rounded-2xl border border-border bg-card px-3.5 text-sm text-foreground placeholder:text-muted-foreground"
            />
          </div>
        </div>

        {signupIntent === "buyer" && (
          <div className="grid grid-cols-1 gap-2.5 rounded-2xl border border-border bg-card/60 p-3 sm:grid-cols-[1.5fr_1fr]">
            <div>
              <label
                htmlFor={`${idPrefix}-cust-addr`}
                className="block text-[11px] font-bold text-foreground"
              >
                Delivery address (optional)
              </label>
              <input
                id={`${idPrefix}-cust-addr`}
                type="text"
                value={customerAddressStreet}
                onChange={(e) => setCustomerAddressStreet(e.target.value)}
                placeholder="42 Peradeniya Rd"
                className="mt-1 h-9 w-full rounded-xl border border-border bg-background px-3 text-xs text-foreground"
              />
            </div>
            <div>
              <label
                htmlFor={`${idPrefix}-cust-dist`}
                className="block text-[11px] font-bold text-foreground"
              >
                District
              </label>
              <select
                id={`${idPrefix}-cust-dist`}
                value={customerAddressDistrict}
                onChange={(e) =>
                  setCustomerAddressDistrict(e.target.value as District)
                }
                className="mt-1 h-9 w-full rounded-xl border border-border bg-background px-2.5 text-xs text-foreground"
              >
                {DISTRICTS.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>
          </div>
        )}

        {signupIntent === "seller" && (
          <div className="flex flex-col gap-2.5 rounded-2xl border border-primary/30 bg-primary-soft/30 p-3.5">
            <p className="text-[11px] font-bold text-primary">
              Shop details (requires Admin approval before /seller unlocks)
            </p>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <div>
                <label
                  htmlFor={`${idPrefix}-shop-name`}
                  className="block text-xs font-bold text-foreground"
                >
                  Shop name *
                </label>
                <input
                  id={`${idPrefix}-shop-name`}
                  type="text"
                  required
                  value={shopName}
                  onChange={(e) => setShopName(e.target.value)}
                  placeholder="Kandy Blossom"
                  className="mt-1 h-9 w-full rounded-xl border border-border bg-card px-3 text-xs text-foreground"
                />
              </div>
              <div>
                <label
                  htmlFor={`${idPrefix}-shop-cat`}
                  className="block text-xs font-bold text-foreground"
                >
                  Category *
                </label>
                <select
                  id={`${idPrefix}-shop-cat`}
                  value={shopCategory}
                  onChange={(e) => setShopCategory(e.target.value)}
                  className="mt-1 h-9 w-full rounded-xl border border-border bg-card px-2.5 text-xs text-foreground"
                >
                  {SHOP_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label
                htmlFor={`${idPrefix}-shop-desc`}
                className="block text-xs font-bold text-foreground"
              >
                Shop description *
              </label>
              <textarea
                id={`${idPrefix}-shop-desc`}
                rows={2}
                required
                value={shopDescription}
                onChange={(e) => setShopDescription(e.target.value)}
                placeholder="Tell buyers what kind of curated gifts or hampers you craft."
                className="mt-1 w-full rounded-xl border border-border bg-card px-3 py-2 text-xs text-foreground"
              />
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <div>
                <label
                  htmlFor={`${idPrefix}-shop-district`}
                  className="block text-xs font-bold text-foreground"
                >
                  District *
                </label>
                <select
                  id={`${idPrefix}-shop-district`}
                  value={shopDistrict}
                  onChange={(e) => setShopDistrict(e.target.value as District)}
                  className="mt-1 h-9 w-full rounded-xl border border-border bg-card px-2.5 text-xs text-foreground"
                >
                  {DISTRICTS.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label
                  htmlFor={`${idPrefix}-biz-contact`}
                  className="block text-xs font-bold text-foreground"
                >
                  Business contact *
                </label>
                <input
                  id={`${idPrefix}-biz-contact`}
                  type="text"
                  required
                  value={businessContact}
                  onChange={(e) => setBusinessContact(e.target.value)}
                  placeholder="Hotline / WhatsApp"
                  className="mt-1 h-9 w-full rounded-xl border border-border bg-card px-3 text-xs text-foreground"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor={`${idPrefix}-shop-address`}
                className="block text-xs font-bold text-foreground"
              >
                Shop address *
              </label>
              <input
                id={`${idPrefix}-shop-address`}
                type="text"
                required
                value={shopAddress}
                onChange={(e) => setShopAddress(e.target.value)}
                placeholder="Street, city, postal code"
                className="mt-1 h-9 w-full rounded-xl border border-border bg-card px-3 text-xs text-foreground"
              />
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <div>
                <label
                  htmlFor={`${idPrefix}-reg-no`}
                  className="block text-[11px] font-semibold text-muted-foreground"
                >
                  BR number (optional)
                </label>
                <input
                  id={`${idPrefix}-reg-no`}
                  type="text"
                  value={businessRegNo}
                  onChange={(e) => setBusinessRegNo(e.target.value)}
                  placeholder="PV 0012345"
                  className="mt-1 h-9 w-full rounded-xl border border-border bg-card px-3 text-xs text-foreground"
                />
              </div>
              <div>
                <label
                  htmlFor={`${idPrefix}-shop-logo`}
                  className="block text-[11px] font-semibold text-muted-foreground"
                >
                  Shop logo URL (optional)
                </label>
                <input
                  id={`${idPrefix}-shop-logo`}
                  type="url"
                  value={shopLogo}
                  onChange={(e) => setShopLogo(e.target.value)}
                  placeholder="https://..."
                  className="mt-1 h-9 w-full rounded-xl border border-border bg-card px-3 text-xs text-foreground"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor={`${idPrefix}-extra-info`}
                className="block text-[11px] font-semibold text-muted-foreground"
              >
                Additional business info (optional)
              </label>
              <input
                id={`${idPrefix}-extra-info`}
                type="text"
                value={additionalInfo}
                onChange={(e) => setAdditionalInfo(e.target.value)}
                placeholder="Social handle or website link"
                className="mt-1 h-9 w-full rounded-xl border border-border bg-card px-3 text-xs text-foreground"
              />
            </div>
          </div>
        )}

        <label className="flex cursor-pointer items-center gap-2.5 text-xs text-muted-foreground">
          <Checkbox
            checked={agreed}
            onCheckedChange={(checked) => setAgreed(Boolean(checked))}
          />
          <span>I agree to the Terms of Service and Privacy Policy.</span>
        </label>

        <button
          type="submit"
          disabled={submitting || googleSubmitting}
          className="mt-1 min-h-11 w-full rounded-full bg-primary text-sm font-semibold text-primary-foreground disabled:opacity-60"
        >
          {submitting
            ? "Creating account..."
            : signupIntent === "seller"
            ? "Submit seller application"
            : "Create account"}
        </button>
      </form>

      <div className="my-3.5 flex items-center gap-3">
        <span className="h-px flex-1 bg-border" />
        <span className="text-xs text-muted-foreground">or</span>
        <span className="h-px flex-1 bg-border" />
      </div>

      <button
        type="button"
        disabled={submitting || googleSubmitting}
        onClick={() => handleGoogleAuth("signup")}
        className="flex min-h-11 w-full items-center justify-center gap-2.5 rounded-full border border-border bg-card px-5 text-sm font-semibold text-foreground transition-colors hover:bg-secondary/60 disabled:opacity-60"
      >
        <GoogleIcon />
        <span>
          {googleSubmitting ? "Connecting to Google..." : "Continue with Google"}
        </span>
      </button>
      </>
      )}

      <p className="mt-4 text-center text-xs text-muted-foreground">
        Already have an account?{" "}
        <button
          type="button"
          onClick={() => switchMode("login")}
          className="font-bold text-primary hover:underline"
        >
          Log in
        </button>
      </p>
    </div>
  );

  return (
    <>
      <svg width="0" height="0" className="absolute" aria-hidden="true">
        <defs>
          <filter id="goo">
            <feGaussianBlur in="SourceGraphic" stdDeviation="7" result="blur" />
            <feColorMatrix
              in="blur"
              mode="matrix"
              values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 20 -9"
              result="goo"
            />
            <feComposite in="SourceGraphic" in2="goo" operator="atop" />
          </filter>
        </defs>
      </svg>

      {/* MOBILE AUTH VIEW */}
      <main className="gift-page-in flex min-h-dvh flex-col justify-center bg-background px-4 py-8 sm:px-6 md:hidden">
        <div className="mx-auto w-full max-w-[420px]">
          {authMode === "login"
            ? renderLoginContent("mob-login")
            : renderSignupContent("mob-signup", true)}
        </div>
      </main>

      {/* DESKTOP SLIDING SPLIT SCREEN */}
      <main
        className="am-root relative hidden min-h-dvh w-full overflow-y-auto bg-background md:block"
        data-mode={authMode}
      >
        <aside
          aria-label="GiftLK introduction"
          className="am-brand flex flex-col justify-between p-7 lg:p-14"
        >
          <Link href="/" className="text-2xl font-extrabold tracking-tight">
            GiftLK
          </Link>

          <div className="max-w-md">
            <h2 className="text-[clamp(1.75rem,3vw,2.5rem)] font-extrabold leading-[1.14] tracking-tight">
              Gifts from Sri Lankan sellers, delivered to your door.
            </h2>
            <p className="mt-4 text-base text-primary-foreground/90">
              Buy ready-made gift boxes or build your own.
            </p>
          </div>

          <p className="text-sm text-primary-foreground/85">
            Cash on Delivery available
          </p>
        </aside>

        <section
          aria-label="Log in"
          aria-hidden={authMode !== "login"}
          className="am-pane am-login overflow-y-auto px-6 py-8 lg:px-10"
        >
          {renderLoginContent("desk-login")}
        </section>

        <section
          aria-label="Create account"
          aria-hidden={authMode !== "signup"}
          className="am-pane am-signup overflow-y-auto px-6 py-8 lg:px-10"
        >
          {renderSignupContent("desk-signup", true)}
        </section>
      </main>
    </>
  );
}
