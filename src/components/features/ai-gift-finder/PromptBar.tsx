"use client";

import React, { useEffect, useId, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ArrowUp, Plus, SlidersHorizontal, Square, X } from "lucide-react";
import { CATEGORIES, DISTRICTS } from "@/data/mockData";
import { cn } from "@/lib/utils";
import "./PromptBar.css";

export interface PromptGiftOptions {
  recipient: string;
  age: string;
  occasion: string;
  budget: string;
  preferredDistrict: string;
  additionalNotes: string;
}

export const EMPTY_PROMPT_OPTIONS: PromptGiftOptions = {
  recipient: "",
  age: "",
  occasion: "",
  budget: "",
  preferredDistrict: "",
  additionalNotes: "",
};

interface PromptBarProps {
  value: string;
  onChange: (value: string) => void;
  options: PromptGiftOptions;
  onOptionChange: <K extends keyof PromptGiftOptions>(
    key: K,
    val: PromptGiftOptions[K]
  ) => void;
  onClearOptions: () => void;
  onSubmit: () => void;
  onStop?: () => void;
  isLoading?: boolean;
  placeholder?: string;
  validationError?: string | null;
  textareaRef?: React.RefObject<HTMLTextAreaElement | null>;
}

const SPRING_EASE = [0.22, 1, 0.36, 1] as const;

export function countActivePromptOptions(options: PromptGiftOptions): number {
  return [
    options.recipient,
    options.age,
    options.occasion,
    options.budget,
    options.preferredDistrict,
    options.additionalNotes,
  ].filter((v) => v.trim().length > 0).length;
}

export function PromptBar({
  value,
  onChange,
  options,
  onOptionChange,
  onClearOptions,
  onSubmit,
  onStop,
  isLoading = false,
  placeholder = "Describe the perfect gift... e.g. A birthday gift for my mother who loves gardening, under Rs. 5,000",
  validationError = null,
  textareaRef: externalRef,
}: PromptBarProps) {
  const prefersReducedMotion = useReducedMotion();
  const [optionsOpen, setOptionsOpen] = useState(false);

  const internalRef = useRef<HTMLTextAreaElement | null>(null);
  const resolvedRef = externalRef ?? internalRef;

  const textareaId = useId();
  const errId = useId();
  const optionsPanelId = useId();
  const recipientId = useId();
  const ageId = useId();
  const occasionId = useId();
  const budgetId = useId();
  const districtId = useId();
  const notesId = useId();

  const activeOptionsCount = countActivePromptOptions(options);
  const canSubmit = value.trim().length >= 3 || activeOptionsCount > 0;

  // Progressive auto-resize fallback when CSS field-sizing is unavailable
  useEffect(() => {
    const el = resolvedRef.current;
    if (!el) return;
    if (
      typeof CSS !== "undefined" &&
      typeof CSS.supports === "function" &&
      CSS.supports("field-sizing", "content")
    ) {
      return;
    }
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 176)}px`;
  }, [resolvedRef, value]);

  const handleFormSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (isLoading) return;
    onSubmit();
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      if (e.nativeEvent.isComposing || e.keyCode === 229 || isLoading) {
        return;
      }
      onSubmit();
    }
  };

  return (
    <form
      onSubmit={handleFormSubmit}
      noValidate
      className="w-full"
      aria-label="Gift finder"
    >
      <div
        className="gift-prompt-wrapper"
        data-loading={isLoading ? "true" : "false"}
      >
        <div className="gift-prompt-surface px-4 pt-3.5 pb-3 md:px-5 md:pt-4">
          {isLoading && (
            <div className="gift-prompt-shimmer-bar" aria-hidden="true" />
          )}

          <label htmlFor={textareaId} className="sr-only">
            Describe the gift you are looking for
          </label>

          <textarea
            ref={resolvedRef}
            id={textareaId}
            name="giftPrompt"
            rows={2}
            maxLength={600}
            enterKeyHint="send"
            value={value}
            disabled={isLoading}
            onChange={(e) => onChange(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={placeholder}
            aria-invalid={validationError ? "true" : undefined}
            aria-describedby={validationError ? errId : undefined}
            className="gift-prompt-textarea"
          />

          <AnimatePresence initial={false}>
            {optionsOpen && (
              <motion.div
                id={optionsPanelId}
                initial={
                  prefersReducedMotion
                    ? { opacity: 1 }
                    : { opacity: 0, height: 0 }
                }
                animate={
                  prefersReducedMotion
                    ? { opacity: 1 }
                    : { opacity: 1, height: "auto" }
                }
                exit={
                  prefersReducedMotion
                    ? { opacity: 0 }
                    : { opacity: 0, height: 0 }
                }
                transition={{ duration: 0.2, ease: SPRING_EASE }}
                className="overflow-hidden"
              >
                <div className="mt-3 border-t border-border/80 pt-3">
                  <div className="mb-2.5 flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-foreground">
                      <SlidersHorizontal
                        className="h-3.5 w-3.5 text-primary"
                        aria-hidden="true"
                      />
                      Refine your gift search
                    </span>
                    {activeOptionsCount > 0 && (
                      <button
                        type="button"
                        onClick={onClearOptions}
                        className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium text-muted-foreground hover:bg-muted hover:text-foreground"
                      >
                        <X className="h-3 w-3" aria-hidden="true" />
                        Reset
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 md:grid-cols-3">
                    <div className="space-y-1">
                      <label
                        htmlFor={recipientId}
                        className="block text-xs font-medium text-muted-foreground"
                      >
                        Recipient
                      </label>
                      <input
                        id={recipientId}
                        name="recipient"
                        type="text"
                        value={options.recipient}
                        onChange={(e) =>
                          onOptionChange("recipient", e.target.value)
                        }
                        placeholder="e.g. Mother, Friend"
                        className="min-h-10 w-full rounded-xl border border-border bg-background px-3 py-1.5 text-base text-foreground placeholder:text-muted-foreground/70 md:text-sm"
                      />
                    </div>

                    <div className="space-y-1">
                      <label
                        htmlFor={occasionId}
                        className="block text-xs font-medium text-muted-foreground"
                      >
                        Occasion
                      </label>
                      <select
                        id={occasionId}
                        name="occasion"
                        value={options.occasion}
                        onChange={(e) =>
                          onOptionChange("occasion", e.target.value)
                        }
                        className="min-h-10 w-full rounded-xl border border-border bg-background px-3 py-1.5 text-base text-foreground md:text-sm"
                      >
                        <option value="">Any occasion</option>
                        {CATEGORIES.map((cat) => (
                          <option key={cat} value={cat}>
                            {cat}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="space-y-1">
                      <label
                        htmlFor={budgetId}
                        className="block text-xs font-medium text-muted-foreground"
                      >
                        Max budget (Rs.)
                      </label>
                      <input
                        id={budgetId}
                        name="budget"
                        type="text"
                        inputMode="numeric"
                        value={options.budget}
                        onChange={(e) => onOptionChange("budget", e.target.value)}
                        placeholder="e.g. 5000"
                        className="min-h-10 w-full rounded-xl border border-border bg-background px-3 py-1.5 text-base text-foreground placeholder:text-muted-foreground/70 md:text-sm"
                      />
                    </div>

                    <div className="space-y-1">
                      <label
                        htmlFor={ageId}
                        className="block text-xs font-medium text-muted-foreground"
                      >
                        Age
                      </label>
                      <input
                        id={ageId}
                        name="age"
                        type="text"
                        inputMode="numeric"
                        value={options.age}
                        onChange={(e) => onOptionChange("age", e.target.value)}
                        placeholder="e.g. 28"
                        className="min-h-10 w-full rounded-xl border border-border bg-background px-3 py-1.5 text-base text-foreground placeholder:text-muted-foreground/70 md:text-sm"
                      />
                    </div>

                    <div className="space-y-1">
                      <label
                        htmlFor={districtId}
                        className="block text-xs font-medium text-muted-foreground"
                      >
                        Delivery district
                      </label>
                      <select
                        id={districtId}
                        name="preferredDistrict"
                        value={options.preferredDistrict}
                        onChange={(e) =>
                          onOptionChange("preferredDistrict", e.target.value)
                        }
                        className="min-h-10 w-full rounded-xl border border-border bg-background px-3 py-1.5 text-base text-foreground md:text-sm"
                      >
                        <option value="">All Sri Lanka</option>
                        {DISTRICTS.map((dist) => (
                          <option key={dist} value={dist}>
                            {dist}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="space-y-1">
                      <label
                        htmlFor={notesId}
                        className="block text-xs font-medium text-muted-foreground"
                      >
                        Extra notes
                      </label>
                      <input
                        id={notesId}
                        name="additionalNotes"
                        type="text"
                        value={options.additionalNotes}
                        onChange={(e) =>
                          onOptionChange("additionalNotes", e.target.value)
                        }
                        placeholder="e.g. Cash on delivery"
                        className="min-h-10 w-full rounded-xl border border-border bg-background px-3 py-1.5 text-base text-foreground placeholder:text-muted-foreground/70 md:text-sm"
                      />
                    </div>
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-border/60 pt-2.5">
            <motion.button
              type="button"
              whileTap={prefersReducedMotion ? undefined : { scale: 0.96 }}
              onClick={() => setOptionsOpen((prev) => !prev)}
              aria-expanded={optionsOpen}
              aria-controls={optionsPanelId}
              aria-label={
                optionsOpen ? "Hide gift options" : "Add gift preferences"
              }
              className={cn(
                "inline-flex min-h-11 items-center gap-1.5 rounded-full border px-3.5 text-xs font-semibold transition-colors sm:min-h-9",
                optionsOpen || activeOptionsCount > 0
                  ? "border-primary/35 bg-primary-soft text-primary"
                  : "border-border bg-background text-foreground hover:bg-muted"
              )}
            >
              <motion.span
                animate={{ rotate: optionsOpen ? 45 : 0 }}
                transition={{ duration: 0.18, ease: SPRING_EASE }}
                className="inline-flex"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              </motion.span>
              <span>Preferences</span>
              {activeOptionsCount > 0 && (
                <span className="inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-bold text-primary-foreground">
                  {activeOptionsCount}
                </span>
              )}
            </motion.button>

            <div className="flex items-center gap-2">
              {value.trim().length > 0 && !isLoading && (
                <button
                  type="button"
                  onClick={() => {
                    onChange("");
                    resolvedRef.current?.focus();
                  }}
                  aria-label="Clear description"
                  className="inline-flex min-h-11 items-center rounded-full px-3 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground sm:min-h-9"
                >
                  Clear
                </button>
              )}

              <AnimatePresence mode="wait" initial={false}>
                {isLoading ? (
                  <motion.button
                    key="stop-button"
                    type="button"
                    onClick={onStop}
                    aria-label="Stop gift search"
                    initial={
                      prefersReducedMotion
                        ? { opacity: 1 }
                        : { opacity: 0, scale: 0.88 }
                    }
                    animate={{ opacity: 1, scale: 1 }}
                    exit={
                      prefersReducedMotion
                        ? { opacity: 0 }
                        : { opacity: 0, scale: 0.88 }
                    }
                    whileTap={prefersReducedMotion ? undefined : { scale: 0.95 }}
                    transition={{ duration: 0.14, ease: SPRING_EASE }}
                    className="inline-flex h-11 min-w-11 items-center justify-center gap-1.5 rounded-full bg-foreground px-4 text-xs font-semibold text-card sm:h-9 sm:min-w-9 sm:px-3.5"
                  >
                    <Square
                      className="h-3 w-3 fill-current"
                      aria-hidden="true"
                    />
                    <span>Stop</span>
                  </motion.button>
                ) : (
                  <motion.button
                    key="send-button"
                    type="submit"
                    aria-label="Find gifts"
                    initial={
                      prefersReducedMotion
                        ? { opacity: 1 }
                        : { opacity: 0, scale: 0.88 }
                    }
                    animate={{ opacity: 1, scale: 1 }}
                    exit={
                      prefersReducedMotion
                        ? { opacity: 0 }
                        : { opacity: 0, scale: 0.88 }
                    }
                    whileTap={prefersReducedMotion ? undefined : { scale: 0.95 }}
                    transition={{ duration: 0.14, ease: SPRING_EASE }}
                    className={cn(
                      "inline-flex h-11 min-w-11 items-center justify-center gap-1.5 rounded-full px-4 text-xs font-semibold transition-colors sm:h-9 sm:min-w-9 sm:px-4",
                      canSubmit
                        ? "bg-primary text-primary-foreground hover:bg-primary/90"
                        : "bg-primary-soft text-primary hover:bg-primary hover:text-primary-foreground"
                    )}
                  >
                    <ArrowUp className="h-4 w-4" aria-hidden="true" />
                    <span>Find gifts</span>
                  </motion.button>
                )}
              </AnimatePresence>
            </div>
          </div>
        </div>
      </div>

      {validationError && (
        <p
          id={errId}
          role="alert"
          className="mt-2 px-1 text-xs font-medium text-destructive"
        >
          {validationError}
        </p>
      )}
    </form>
  );
}
