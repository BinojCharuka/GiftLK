"use client";

import React, {
  Suspense,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import Link from "next/link";
import { GiftImage } from "@/components/shared/GiftImage";
import { useRouter, useSearchParams } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { AlertCircle, BadgeCheck, SearchX, Sparkles, Star, X } from "lucide-react";
import { useGiftStore } from "@/context/GiftStoreContext";
import { formatRs } from "@/data/mockData";
import { ApiError, api } from "@/lib/api";
import { savePendingAuthIntent } from "@/lib/pendingAction";
import {
  EMPTY_PROMPT_OPTIONS,
  PromptBar,
  countActivePromptOptions,
  type PromptGiftOptions,
} from "@/components/features/ai-gift-finder/PromptBar";
import type {
  GiftRecommendationRequest,
  GiftRecommendationResponse,
} from "@/types/ai";

const PENDING_AI_PROMPT_KEY = "giftlk_ai_prompt_draft_v1";
const GENTLE_EASE = [0.22, 1, 0.36, 1] as const;

const SUGGESTION_CHIPS = [
  "Birthday gift for my mother",
  "Anniversary gift under Rs. 5,000",
  "A gift for someone who loves technology",
  "Unique gifts for a friend",
  "Gifts for kids",
] as const;

interface SavedPromptDraft {
  prompt: string;
  options: PromptGiftOptions;
}

function buildRequestPayload(
  prompt: string,
  options: PromptGiftOptions
): GiftRecommendationRequest {
  return {
    prompt: prompt.trim() || undefined,
    recipient: options.recipient.trim() || undefined,
    age: options.age.trim() || undefined,
    occasion: options.occasion.trim() || undefined,
    budget: options.budget.trim() || undefined,
    preferredDistrict: options.preferredDistrict.trim() || undefined,
    additionalNotes: options.additionalNotes.trim() || undefined,
  };
}

function GiftPromptResumeWatcher({
  authLoading,
  isAuthenticated,
  onResume,
}: {
  authLoading: boolean;
  isAuthenticated: boolean;
  onResume: (draft: SavedPromptDraft | null) => void;
}) {
  const searchParams = useSearchParams();
  const router = useRouter();
  const handledRef = useRef(false);

  useEffect(() => {
    if (handledRef.current || authLoading) return;
    if (searchParams.get("ai") !== "run") return;

    handledRef.current = true;
    let saved: SavedPromptDraft | null = null;
    try {
      const raw = window.sessionStorage.getItem(PENDING_AI_PROMPT_KEY);
      if (raw) {
        saved = JSON.parse(raw) as SavedPromptDraft;
        window.sessionStorage.removeItem(PENDING_AI_PROMPT_KEY);
      }
    } catch {
      saved = null;
    }

    router.replace("/", { scroll: false });
    const timer = window.setTimeout(() => {
      onResume(isAuthenticated ? saved : null);
    }, 0);

    return () => window.clearTimeout(timer);
  }, [authLoading, isAuthenticated, onResume, router, searchParams]);

  return null;
}

export function GiftAIPromptSection() {
  const router = useRouter();
  const prefersReducedMotion = useReducedMotion();
  const { authLoading, isAuthenticated, permissions } = useGiftStore();

  const [prompt, setPrompt] = useState("");
  const [options, setOptions] =
    useState<PromptGiftOptions>(EMPTY_PROMPT_OPTIONS);
  const [loading, setLoading] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [apiError, setApiError] = useState<string | null>(null);
  const [result, setResult] = useState<GiftRecommendationResponse | null>(null);

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
    };
  }, []);

  const redirectToLoginWithDraft = useCallback(
    (targetPrompt: string, targetOptions: PromptGiftOptions) => {
      try {
        window.sessionStorage.setItem(
          PENDING_AI_PROMPT_KEY,
          JSON.stringify({ prompt: targetPrompt, options: targetOptions })
        );
      } catch {
        // Ignore storage quota errors
      }
      savePendingAuthIntent({ returnTo: "/?ai=run" });
      router.push(`/auth/login?redirect=${encodeURIComponent("/?ai=run")}`);
    },
    [router]
  );

  const executeRecommendation = useCallback(
    async (targetPrompt: string, targetOptions: PromptGiftOptions) => {
      const hasPrompt = targetPrompt.trim().length >= 3;
      const hasOptions = countActivePromptOptions(targetOptions) > 0;

      if (!hasPrompt && !hasOptions) {
        setValidationError(
          "Please tell us a little about who you're gifting for or pick a preference."
        );
        textareaRef.current?.focus();
        return;
      }

      setValidationError(null);
      setApiError(null);

      if (permissions.isSuspended) {
        setApiError(
          "Suspended accounts cannot access personalized gift recommendations."
        );
        return;
      }

      if (!isAuthenticated) {
        redirectToLoginWithDraft(targetPrompt, targetOptions);
        return;
      }

      abortControllerRef.current?.abort();
      const controller = new AbortController();
      abortControllerRef.current = controller;
      setLoading(true);

      try {
        const response = await api.post<GiftRecommendationResponse>(
          "/ai/gift-recommendations",
          buildRequestPayload(targetPrompt, targetOptions),
          { signal: controller.signal }
        );
        if (abortControllerRef.current === controller) {
          setResult(response);
        }
      } catch (err) {
        if (
          controller.signal.aborted ||
          (err instanceof Error && err.name === "AbortError")
        ) {
          return;
        }
        if (err instanceof ApiError && err.status === 401) {
          redirectToLoginWithDraft(targetPrompt, targetOptions);
          return;
        }
        setApiError(
          err instanceof Error
            ? err.message
            : "We could not find matching gifts right now. Please try again."
        );
      } finally {
        if (abortControllerRef.current === controller) {
          abortControllerRef.current = null;
          setLoading(false);
        }
      }
    },
    [isAuthenticated, permissions.isSuspended, redirectToLoginWithDraft]
  );

  const handleResume = useCallback(
    (saved: SavedPromptDraft | null) => {
      if (!saved) return;
      const restoredPrompt = saved.prompt ?? "";
      const restoredOptions = { ...EMPTY_PROMPT_OPTIONS, ...saved.options };
      setPrompt(restoredPrompt);
      setOptions(restoredOptions);
      void executeRecommendation(restoredPrompt, restoredOptions);
    },
    [executeRecommendation]
  );

  const handleStop = useCallback(() => {
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
    setLoading(false);
  }, []);

  const handleOptionChange = <K extends keyof PromptGiftOptions>(
    key: K,
    val: PromptGiftOptions[K]
  ) => {
    if (validationError) setValidationError(null);
    setOptions((prev) => ({ ...prev, [key]: val }));
  };

  const handleRelaxBudgetAndRetry = () => {
    const cleanedOptions: PromptGiftOptions = { ...options, budget: "" };
    const cleanedPrompt = prompt
      .replace(
        /(?:my\s+)?budget\s*(?:is|of|around|under|below)?\s*(?:rs\.?|lkr)?\s*[0-9,]+|\bunder\s*(?:rs\.?|lkr)\s*[0-9,]+/gi,
        ""
      )
      .replace(/\s+/g, " ")
      .trim();

    setOptions(cleanedOptions);
    setPrompt(cleanedPrompt);
    void executeRecommendation(cleanedPrompt, cleanedOptions);
  };

  const summaryParts = result
    ? [
        result.intent.occasion,
        result.intent.recipient
          ? `For ${result.intent.recipient}`
          : undefined,
        result.intent.budget
          ? `Under ${formatRs(result.intent.budget)}`
          : undefined,
        result.intent.preferredDistrict,
      ].filter(Boolean)
    : [];

  return (
    <section aria-labelledby="ai-gift-finder-heading" className="w-full">
      <Suspense fallback={null}>
        <GiftPromptResumeWatcher
          authLoading={authLoading}
          isAuthenticated={isAuthenticated}
          onResume={handleResume}
        />
      </Suspense>

      <div className="mx-auto w-full max-w-[780px]">
        <div className="mb-4 text-center">
          <div className="mb-2 inline-flex items-center gap-1.5 rounded-full border border-primary/25 bg-primary-soft px-3 py-1 text-xs font-semibold text-primary">
            <Sparkles className="h-3 w-3" aria-hidden="true" />
            GiftLK AI Gift Finder
          </div>
          <h2
            id="ai-gift-finder-heading"
            className="text-xl font-bold tracking-[-0.02em] text-foreground sm:text-2xl md:text-[26px]"
          >
            Find a gift they&apos;ll love.
          </h2>
          <p className="mx-auto mt-1 max-w-lg text-sm text-muted-foreground">
            Tell us who you&apos;re shopping for, what they love, and your
            budget. We&apos;ll find something special.
          </p>
        </div>

        <PromptBar
          value={prompt}
          onChange={(next) => {
            if (validationError) setValidationError(null);
            setPrompt(next);
          }}
          options={options}
          onOptionChange={handleOptionChange}
          onClearOptions={() => setOptions(EMPTY_PROMPT_OPTIONS)}
          onSubmit={() => void executeRecommendation(prompt, options)}
          onStop={handleStop}
          isLoading={loading}
          textareaRef={textareaRef}
          validationError={validationError}
        />

        {/* Keyboard hint + suggestion chips — hidden while loading or showing results */}
        {!loading && !result && !apiError && (
          <div className="mt-3 space-y-2.5">
            <p className="px-1 text-center text-[11px] text-muted-foreground/70 sm:text-left">
              Enter to submit&nbsp;·&nbsp;Shift + Enter for new line
            </p>
            <div
              className="flex flex-wrap gap-2"
              role="group"
              aria-label="Suggested prompts"
            >
              {SUGGESTION_CHIPS.map((chip) => (
                <button
                  key={chip}
                  type="button"
                  onClick={() => {
                    setPrompt(chip);
                    setValidationError(null);
                    textareaRef.current?.focus();
                  }}
                  className="inline-flex items-center rounded-full border border-border bg-card px-3.5 py-1.5 text-xs font-medium text-foreground transition-colors hover:border-primary/40 hover:bg-primary-soft hover:text-primary"
                >
                  {chip}
                </button>
              ))}
            </div>
          </div>
        )}

        <div aria-live="polite" className="mt-5">
          <AnimatePresence mode="wait">
            {loading && (
              <motion.div
                key="gift-loading"
                role="status"
                initial={
                  prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: 6 }
                }
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.18, ease: GENTLE_EASE }}
                className="space-y-3"
              >
                <p className="text-xs font-medium text-muted-foreground">
                  Finding thoughtful gifts across local shops...
                </p>
                <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
                  {[1, 2, 3].map((idx) => (
                    <div
                      key={idx}
                      className="overflow-hidden rounded-2xl border border-border bg-card"
                    >
                      <div className="aspect-[5/4] w-full animate-pulse bg-muted" />
                      <div className="space-y-2 p-3.5">
                        <div className="h-4 w-3/4 animate-pulse rounded bg-muted" />
                        <div className="h-4 w-1/3 animate-pulse rounded bg-muted" />
                        <div className="h-8 w-full animate-pulse rounded bg-muted" />
                      </div>
                    </div>
                  ))}
                </div>
              </motion.div>
            )}

            {apiError && !loading && (
              <motion.div
                key="gift-error"
                role="alert"
                initial={
                  prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: 6 }
                }
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.18, ease: GENTLE_EASE }}
                className="flex flex-col gap-3 rounded-2xl border border-destructive/30 bg-card p-4 text-sm text-foreground sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex items-start gap-2.5">
                  <AlertCircle
                    className="mt-0.5 h-4 w-4 shrink-0 text-destructive"
                    aria-hidden="true"
                  />
                  <p>{apiError}</p>
                </div>
                <button
                  type="button"
                  onClick={() => void executeRecommendation(prompt, options)}
                  className="inline-flex min-h-10 shrink-0 items-center justify-center rounded-full border border-border bg-background px-4 text-xs font-semibold text-foreground hover:bg-muted"
                >
                  Try again
                </button>
              </motion.div>
            )}

            {result && !loading && !apiError && (
              <motion.div
                key="gift-results"
                initial={
                  prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: 8 }
                }
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.22, ease: GENTLE_EASE }}
                className="space-y-3.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-base font-bold tracking-tight text-foreground">
                      Recommended gifts
                    </h3>
                    {summaryParts.length > 0 && (
                      <p className="text-xs text-muted-foreground">
                        {summaryParts.join(" · ")}
                      </p>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => setResult(null)}
                    aria-label="Clear gift recommendations"
                    className="inline-flex min-h-9 items-center gap-1 rounded-full border border-border bg-card px-3 py-1 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                  >
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                    Clear
                  </button>
                </div>

                {result.recommendations.length === 0 ? (
                  <div className="flex flex-col items-center rounded-2xl border border-border bg-card px-4 py-7 text-center">
                    <SearchX
                      className="h-7 w-7 text-muted-foreground"
                      aria-hidden="true"
                    />
                    <p className="mt-2.5 max-w-md text-sm font-medium text-foreground">
                      {result.meta.emptyMessage ||
                        "No gifts matched your exact preferences."}
                    </p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      Try adjusting your budget or describing a broader gift
                      idea.
                    </p>
                    {result.intent.budget !== null && (
                      <button
                        type="button"
                        onClick={handleRelaxBudgetAndRetry}
                        className="mt-4 inline-flex min-h-10 items-center justify-center rounded-full bg-primary px-5 py-2 text-xs font-semibold text-primary-foreground transition-colors hover:bg-primary/90"
                      >
                        Show gifts across all budgets
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    {result.recommendations.map((item) => (
                      <article
                        key={item.productId}
                        className="gift-card flex flex-col overflow-hidden rounded-2xl border border-border bg-card"
                      >
                        <Link
                          href={`/products/${item.productId}`}
                          className="relative block aspect-[5/4] w-full overflow-hidden"
                          style={{ backgroundColor: item.pastelBg }}
                        >
                          <GiftImage
                            src={item.image}
                            alt={item.name}
                            fill
                            priorityRole="lazy"
                            sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
                            className="object-cover transition-transform duration-300 hover:scale-[1.03]"
                          />
                        </Link>

                        <div className="flex flex-1 flex-col justify-between gap-3 p-3.5">
                          <div className="space-y-1.5">
                            <h4 className="line-clamp-1 text-sm font-bold text-foreground">
                              {item.name}
                            </h4>
                            <p className="tabular-nums text-sm font-bold text-primary">
                              {formatRs(item.price)}
                            </p>

                            <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                              <span className="font-medium text-foreground">
                                {item.seller.name}
                              </span>
                              {item.seller.verified && (
                                <BadgeCheck
                                  className="h-3.5 w-3.5 text-primary"
                                  aria-label="Verified shop"
                                />
                              )}
                              <span>·</span>
                              <span className="inline-flex items-center gap-0.5">
                                <Star
                                  className="h-3 w-3 fill-amber-400 text-amber-400"
                                  aria-hidden="true"
                                />
                                {item.seller.rating.toFixed(1)}
                              </span>
                              <span>· {item.seller.district}</span>
                            </div>

                            <p className="line-clamp-2 text-xs leading-relaxed text-muted-foreground">
                              {item.reason}
                            </p>
                          </div>

                          <Link
                            href={`/products/${item.productId}`}
                            className="inline-flex min-h-10 w-full items-center justify-center rounded-full bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground transition-colors hover:bg-primary/90"
                          >
                            View Product
                          </Link>
                        </div>
                      </article>
                    ))}
                  </div>
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </section>
  );
}
