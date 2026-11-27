"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { Search } from "lucide-react";
import { cn } from "@/lib/utils";

interface SearchBarProps {
  defaultValue?: string;
  placeholder?: string;
  onSearch?: (query: string) => void;
  className?: string;
  inputId?: string;
}

export function SearchBar({
  defaultValue = "",
  placeholder = "Search gift boxes, items, shops",
  onSearch,
  className,
  inputId = "giftlk-search",
}: SearchBarProps) {
  const router = useRouter();
  const [query, setQuery] = useState(defaultValue);

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const trimmed = query.trim();
    if (onSearch) {
      onSearch(trimmed);
      return;
    }
    const target = trimmed
      ? `/explore?q=${encodeURIComponent(trimmed)}`
      : "/explore";
    router.push(target);
  };

  return (
    <search className={cn("w-full", className)}>
      <form
        onSubmit={handleSubmit}
        role="search"
        className="relative flex w-full items-center"
      >
        <label htmlFor={inputId} className="visually-hidden">
          {placeholder}
        </label>
        <Search
          aria-hidden="true"
          className="pointer-events-none absolute left-4 size-4 text-muted-foreground"
        />
        <input
          id={inputId}
          type="search"
          name="q"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            if (onSearch) onSearch(e.target.value);
          }}
          placeholder={placeholder}
          autoCorrect="off"
          autoCapitalize="none"
          spellCheck={false}
          enterKeyHint="search"
          className="h-11 w-full rounded-full border border-border bg-card pl-10 pr-4 text-sm text-foreground placeholder:text-muted-foreground transition-colors focus:border-primary"
        />
      </form>
    </search>
  );
}
