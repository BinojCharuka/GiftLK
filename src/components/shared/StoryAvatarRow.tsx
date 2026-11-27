"use client";

import React, { useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { Plus } from "lucide-react";
import { useGiftStore } from "@/context/GiftStoreContext";
import { cn } from "@/lib/utils";

const StoryViewerModal = dynamic(
  () =>
    import("@/components/features/stories/StoryViewerModal").then(
      (mod) => mod.StoryViewerModal
    ),
  { ssr: false }
);

interface StoryAvatarRowProps {
  showYourStory?: boolean;
  className?: string;
}

export function StoryAvatarRow({
  showYourStory = true,
  className,
}: StoryAvatarRowProps) {
  const { stories } = useGiftStore();
  const [activeStoryId, setActiveStoryId] = useState<string | null>(null);

  return (
    <>
      <div
        className={cn(
          "no-scrollbar flex items-start gap-4 overflow-x-auto py-1 md:gap-6",
          className
        )}
        role="list"
        aria-label="Shop stories"
      >
        {showYourStory && (
          <Link
            href="/seller?tab=stories"
            role="listitem"
            className="flex shrink-0 flex-col items-center gap-1.5 md:hidden"
          >
            <span className="story-ring flex size-[62px] items-center justify-center rounded-full border-2 border-primary p-[3px]">
              <span className="flex size-full items-center justify-center rounded-full bg-pastel-peach text-foreground">
                <Plus className="size-5" aria-hidden="true" />
              </span>
            </span>
            <span className="max-w-[66px] truncate text-xs text-muted-foreground">
              Your
            </span>
          </Link>
        )}

        {stories.map((story) => (
          <button
            key={story.id}
            type="button"
            role="listitem"
            onClick={() => setActiveStoryId(story.id)}
            className="flex shrink-0 flex-col items-center gap-1.5 text-center"
            aria-label={`View ${story.shopName} story`}
          >
            <span
              className={cn(
                "flex size-[62px] items-center justify-center rounded-full border-2 p-[3px] transition-transform active:scale-95",
                story.viewed ? "border-border hover:scale-105" : "story-ring border-primary"
              )}
            >
              <span
                className="flex size-full items-center justify-center rounded-full text-sm font-bold text-foreground"
                style={{ backgroundColor: story.pastelBg }}
              >
                {story.initials}
              </span>
            </span>
            <span className="max-w-[68px] truncate text-xs text-muted-foreground">
              {story.shopName}
            </span>
          </button>
        ))}
      </div>

      {activeStoryId && (
        <StoryViewerModal
          key={activeStoryId}
          stories={stories}
          initialStoryId={activeStoryId}
          onClose={() => setActiveStoryId(null)}
        />
      )}
    </>
  );
}
