"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { GiftImage } from "@/components/shared/GiftImage";
import { motion } from "framer-motion";
import { ChevronLeft, ChevronRight, Pause, Play, X } from "lucide-react";
import { useGiftStore } from "@/context/GiftStoreContext";
import { cn } from "@/lib/utils";
import type { ShopStory } from "@/types";

interface StoryViewerModalProps {
  stories: ShopStory[];
  initialStoryId: string | null;
  onClose: () => void;
}

export function StoryViewerModal({
  stories,
  initialStoryId,
  onClose,
}: StoryViewerModalProps) {
  const { markStoryViewed } = useGiftStore();
  const initialIndex = Math.max(
    0,
    stories.findIndex((s) => s.id === initialStoryId)
  );
  const [storyIndex, setStoryIndex] = useState(initialIndex);
  const [slideIndex, setSlideIndex] = useState(0);
  const [paused, setPaused] = useState(false);

  const currentStory = stories[storyIndex];
  const currentSlide = currentStory?.slides[slideIndex];
  const currentStoryId = currentStory?.id;
  const currentStoryViewed = currentStory?.viewed;

  useEffect(() => {
    if (!currentStoryId || !initialStoryId || currentStoryViewed) return;
    markStoryViewed(currentStoryId);
  }, [currentStoryId, currentStoryViewed, initialStoryId, markStoryViewed]);

  const goNext = React.useCallback(() => {
    if (!currentStory) return;
    if (slideIndex < currentStory.slides.length - 1) {
      setSlideIndex((prev) => prev + 1);
    } else if (storyIndex < stories.length - 1) {
      setStoryIndex((prev) => prev + 1);
      setSlideIndex(0);
    } else {
      onClose();
    }
  }, [currentStory, onClose, slideIndex, stories.length, storyIndex]);

  const goPrev = React.useCallback(() => {
    if (slideIndex > 0) {
      setSlideIndex((prev) => prev - 1);
    } else if (storyIndex > 0) {
      const prevStory = stories[storyIndex - 1];
      setStoryIndex((prev) => prev - 1);
      setSlideIndex(Math.max(0, prevStory.slides.length - 1));
    }
  }, [slideIndex, stories, storyIndex]);

  useEffect(() => {
    if (!initialStoryId || paused) return;
    const timer = setTimeout(goNext, 5000);
    return () => clearTimeout(timer);
  }, [goNext, initialStoryId, paused, slideIndex, storyIndex]);

  useEffect(() => {
    if (!initialStoryId) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowRight") goNext();
      if (e.key === "ArrowLeft") goPrev();
      if (e.key === " ") {
        e.preventDefault();
        setPaused((p) => !p);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [goNext, goPrev, initialStoryId, onClose]);

  if (!initialStoryId || !currentStory || !currentSlide) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`${currentStory.shopName} story`}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-0 md:p-6"
    >
      <motion.div
        drag="y"
        dragConstraints={{ top: 0, bottom: 160 }}
        dragElastic={0.25}
        onDragEnd={(_, info) => {
          if (info.offset.y > 90) onClose();
        }}
        initial={{ opacity: 0, scale: 0.96 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.22 }}
        className="relative flex h-dvh w-full max-w-[420px] flex-col overflow-hidden bg-foreground text-white md:h-[740px] md:max-h-[90dvh] md:rounded-3xl"
      >
        {/* Progress bars */}
        <div className="absolute inset-x-0 top-0 z-20 flex flex-col gap-3 bg-gradient-to-b from-black/70 via-black/30 to-transparent p-4">
          <div className="flex gap-1.5" aria-hidden="true">
            {currentStory.slides.map((slide, idx) => (
              <div
                key={slide.id}
                className="h-1 flex-1 overflow-hidden rounded-full bg-white/30"
              >
                {idx < slideIndex ? (
                  <div className="h-full w-full rounded-full bg-white" />
                ) : idx === slideIndex ? (
                  <div
                    key={`${currentStory.id}-${slideIndex}`}
                    className={cn(
                      "story-progress-active h-full w-full rounded-full bg-white",
                      paused && "story-progress-paused"
                    )}
                  />
                ) : (
                  <div className="h-full w-0 rounded-full bg-white" />
                )}
              </div>
            ))}
          </div>

          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div
                className="flex size-9 items-center justify-center rounded-full text-xs font-bold text-foreground"
                style={{ backgroundColor: currentStory.pastelBg }}
              >
                {currentStory.initials}
              </div>
              <div>
                <p className="text-sm font-bold leading-none">
                  {currentStory.shopName}
                </p>
                <p className="mt-1 text-xs text-white/75">
                  {currentSlide.postedAt}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setPaused((p) => !p)}
                aria-label={paused ? "Resume story" : "Pause story"}
                className="flex size-9 items-center justify-center rounded-full bg-black/35 text-white hover:bg-black/55"
              >
                {paused ? (
                  <Play className="size-4" aria-hidden="true" />
                ) : (
                  <Pause className="size-4" aria-hidden="true" />
                )}
              </button>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close story viewer"
                className="flex size-9 items-center justify-center rounded-full bg-black/35 text-white hover:bg-black/55"
              >
                <X className="size-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>

        {/* Story image */}
        <div className="relative flex-1 bg-card">
          <GiftImage
            src={currentSlide.image}
            alt={currentSlide.caption}
            fill
            sizes="(max-width: 480px) 100vw, 420px"
            priorityRole="lcp"
            className="object-cover"
          />

          {/* Tap / arrow controls */}
          <button
            type="button"
            onClick={goPrev}
            aria-label="Previous story slide"
            className="absolute inset-y-16 left-0 z-10 flex w-1/3 items-center justify-start pl-2 text-white/0 hover:text-white/90 focus-visible:text-white"
          >
            <ChevronLeft className="size-7 drop-shadow" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={goNext}
            aria-label="Next story slide"
            className="absolute inset-y-16 right-0 z-10 flex w-1/3 items-center justify-end pr-2 text-white/0 hover:text-white/90 focus-visible:text-white"
          >
            <ChevronRight className="size-7 drop-shadow" aria-hidden="true" />
          </button>
        </div>

        {/* Bottom caption & CTA */}
        <div className="absolute inset-x-0 bottom-0 z-20 bg-gradient-to-t from-black/85 via-black/50 to-transparent p-5 pt-12">
          <p className="text-sm font-medium leading-relaxed text-white">
            {currentSlide.caption}
          </p>
          <div className="mt-4 flex items-center gap-3">
            <Link
              href={currentSlide.ctaHref}
              onClick={onClose}
              className="inline-flex min-h-11 flex-1 items-center justify-center rounded-full bg-primary px-5 text-sm font-semibold text-primary-foreground transition-opacity hover:opacity-95"
            >
              {currentSlide.ctaLabel}
            </Link>
            <Link
              href={`/explore?shop=${encodeURIComponent(currentStory.shopName)}`}
              onClick={onClose}
              className="inline-flex min-h-11 items-center justify-center rounded-full border border-white/40 bg-black/30 px-4 text-sm font-medium text-white hover:bg-black/50"
            >
              Visit shop
            </Link>
          </div>
        </div>
      </motion.div>
    </div>
  );
}
