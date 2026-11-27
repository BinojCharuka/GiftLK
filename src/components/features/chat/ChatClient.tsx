"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ChevronLeft, MessageCircle } from "lucide-react";
import { useGiftStore } from "@/context/GiftStoreContext";
import { AppShell } from "@/components/shared/AppShell";
import { cn } from "@/lib/utils";

type ChatFilter = "all" | "unread" | "orders";

export function ChatClient() {
  const searchParams = useSearchParams();
  const {
    authLoading,
    isAuthenticated,
    permissions,
    conversations,
    sendMessage,
    markConversationRead,
  } = useGiftStore();

  const initialConvParam = searchParams.get("id");
  const [filter, setFilter] = useState<ChatFilter>("all");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [mobileOpenState, setMobileOpenState] = useState<boolean | null>(null);
  const [draft, setDraft] = useState("");
  const endRef = useRef<HTMLDivElement>(null);

  const activeId = selectedId ?? initialConvParam ?? conversations[0]?.id ?? "";
  const mobileOpen = mobileOpenState ?? Boolean(initialConvParam);

  const filteredConversations = useMemo(() => {
    if (filter === "unread") {
      return conversations.filter((c) => c.unreadCount > 0);
    }
    if (filter === "orders") {
      return conversations.filter((c) => c.isOrderRelated);
    }
    return conversations;
  }, [conversations, filter]);

  const activeConversation = useMemo(
    () =>
      conversations.find((c) => c.id === activeId) ??
      filteredConversations[0] ??
      conversations[0],
    [activeId, conversations, filteredConversations]
  );

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [activeConversation?.messages.length]);

  const handleSelectConversation = (id: string) => {
    setSelectedId(id);
    setMobileOpenState(true);
    markConversationRead(id);
  };

  const handleSend = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!activeConversation || !draft.trim()) return;
    sendMessage(activeConversation.id, draft);
    setDraft("");
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.nativeEvent.isComposing) return;
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      if (activeConversation && draft.trim()) {
        sendMessage(activeConversation.id, draft);
        setDraft("");
      }
    }
  };

  if (!authLoading && !isAuthenticated) {
    return (
      <AppShell showMobileBottomNav>
        <div className="mx-auto max-w-md px-4 py-12">
          <div className="rounded-3xl border border-border bg-card p-8 text-center">
            <MessageCircle
              className="mx-auto size-10 text-primary"
              aria-hidden="true"
            />
            <h1 className="mt-4 text-xl font-extrabold text-foreground">
              Sign in to message sellers
            </h1>
            <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
              Chat directly with verified GiftLK sellers about custom gift
              boxes, card notes, and courier delivery.
            </p>
            <Link
              href="/auth/login?redirect=%2Fchat"
              className="mt-6 inline-flex min-h-11 w-full items-center justify-center rounded-full bg-primary px-6 text-sm font-semibold text-primary-foreground"
            >
              Log in to Chat
            </Link>
          </div>
        </div>
      </AppShell>
    );
  }

  if (!authLoading && isAuthenticated && permissions.isSuspended) {
    return (
      <AppShell showMobileBottomNav>
        <div className="mx-auto max-w-md px-4 py-12">
          <div
            role="alert"
            className="rounded-3xl border border-primary/40 bg-card p-8 text-center"
          >
            <MessageCircle
              className="mx-auto size-10 text-primary"
              aria-hidden="true"
            />
            <h1 className="mt-4 text-xl font-extrabold text-foreground">
              Messaging unavailable
            </h1>
            <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
              Your GiftLK account is currently suspended. You cannot start
              conversations or send messages to sellers until an Administrator
              reactivates your account.
            </p>
            <Link
              href="/profile"
              className="mt-6 inline-flex min-h-11 w-full items-center justify-center rounded-full border border-border bg-background px-6 text-sm font-semibold text-foreground"
            >
              View account status
            </Link>
          </div>
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell
      showMobileBottomNav={!mobileOpen}
      mainClassName={mobileOpen ? "pb-0 md:pb-10" : undefined}
    >
      {/* MOBILE CHAT VIEW (Page 6) */}
      <div className="md:hidden">
        {!mobileOpen ? (
          <div className="pt-5">
            <div className="px-4">
              <h1 className="text-2xl font-bold tracking-tight text-foreground">
                Chats
              </h1>
              <div className="mt-3 flex items-center gap-2">
                {(["all", "unread", "orders"] as const).map((tab) => {
                  const labels: Record<ChatFilter, string> = {
                    all: "All",
                    unread: "Unread",
                    orders: "Orders",
                  };
                  const active = filter === tab;
                  return (
                    <button
                      key={tab}
                      type="button"
                      onClick={() => setFilter(tab)}
                      aria-pressed={active}
                      className={cn(
                        "min-h-9 rounded-full border px-4 py-1.5 text-sm font-medium transition-colors",
                        active
                          ? "border-primary bg-primary text-primary-foreground"
                          : "border-border bg-card text-foreground"
                      )}
                    >
                      {labels[tab]}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="mt-4 border-t border-border bg-card divide-y divide-border">
              {filteredConversations.length === 0 ? (
                <p className="px-4 py-8 text-center text-sm text-muted-foreground">
                  No conversations in this filter.
                </p>
              ) : (
                filteredConversations.map((conv) => (
                  <button
                    key={conv.id}
                    type="button"
                    onClick={() => handleSelectConversation(conv.id)}
                    className="flex w-full items-center gap-3.5 px-4 py-3.5 text-left transition-colors hover:bg-muted/40"
                  >
                    <span
                      className="flex size-12 shrink-0 items-center justify-center rounded-full text-sm font-bold text-foreground"
                      style={{ backgroundColor: conv.shopPastelBg }}
                    >
                      {conv.shopInitials}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-bold text-foreground">
                        {conv.shopName}
                      </span>
                      <span className="mt-0.5 block truncate text-xs text-muted-foreground">
                        {conv.lastMessage}
                      </span>
                    </span>
                    <span className="flex shrink-0 flex-col items-end gap-1.5">
                      <span className="text-[11px] text-muted-foreground">
                        {conv.lastTime}
                      </span>
                      {conv.unreadCount > 0 && (
                        <span className="tabular-nums flex size-5 items-center justify-center rounded-full bg-primary text-[11px] font-bold text-primary-foreground">
                          {conv.unreadCount}
                        </span>
                      )}
                    </span>
                  </button>
                ))
              )}
            </div>
          </div>
        ) : (
          /* Mobile Active Thread */
          activeConversation && (
            <div className="flex h-dvh flex-col bg-background">
              <div className="flex items-center gap-3 border-b border-border bg-card px-4 py-3">
                <button
                  type="button"
                  onClick={() => setMobileOpenState(false)}
                  aria-label="Back to chats"
                  className="flex size-9 items-center justify-center rounded-full border border-border bg-card text-foreground"
                >
                  <ChevronLeft className="size-4" aria-hidden="true" />
                </button>
                <span
                  className="flex size-9 shrink-0 items-center justify-center rounded-full text-xs font-bold text-foreground"
                  style={{ backgroundColor: activeConversation.shopPastelBg }}
                >
                  {activeConversation.shopInitials}
                </span>
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold text-foreground">
                    {activeConversation.shopName} · {activeConversation.subject}
                  </p>
                  <p className="text-[11px] text-muted-foreground">
                    Usually replies within minutes
                  </p>
                </div>
              </div>

              <div className="flex-1 overflow-y-auto px-4 py-4">
                <div className="flex flex-col gap-3">
                  {activeConversation.messages.map((msg) => (
                    <div
                      key={msg.id}
                      className={cn(
                        "flex flex-col",
                        msg.sender === "buyer" ? "items-end" : "items-start"
                      )}
                    >
                      <div
                        className={cn(
                          "max-w-[80%] rounded-2xl px-4 py-2.5 text-sm",
                          msg.sender === "buyer"
                            ? "bg-primary text-primary-foreground"
                            : "border border-border bg-card text-foreground"
                        )}
                      >
                        {msg.text}
                      </div>
                    </div>
                  ))}
                  <div ref={endRef} />
                </div>
              </div>

              <form
                onSubmit={handleSend}
                className="flex items-center gap-2.5 border-t border-border bg-card px-4 py-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))]"
              >
                <label htmlFor="mobile-chat-input" className="visually-hidden">
                  Type a message
                </label>
                <input
                  id="mobile-chat-input"
                  type="text"
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  onKeyDown={handleKeyDown}
                  placeholder="Type a message"
                  className="h-11 flex-1 rounded-full border border-border bg-background px-4 text-sm text-foreground placeholder:text-muted-foreground focus:border-primary"
                />
                <button
                  type="submit"
                  className="min-h-11 rounded-full bg-primary px-5 text-sm font-semibold text-primary-foreground"
                >
                  Send
                </button>
              </form>
            </div>
          )
        )}
      </div>

      {/* DESKTOP SPLIT-PANE CHAT (Page 14) */}
      <div className="mx-auto hidden max-w-[1200px] px-4 pt-6 md:block lg:px-6 lg:pt-8">
        <h1 className="visually-hidden">Chats with GiftLK sellers</h1>
        <div className="grid h-[calc(100dvh-10rem)] max-h-[680px] min-h-[480px] grid-cols-[240px_1fr] overflow-hidden rounded-2xl border border-border bg-card lg:grid-cols-[300px_1fr]">
          {/* Left Thread Sidebar */}
          <aside
            aria-label="Conversations"
            className="border-r border-border bg-card"
          >
            <div className="divide-y divide-border">
              {conversations.slice(0, 4).map((conv) => {
                const isSelected = activeConversation?.id === conv.id;
                return (
                  <button
                    key={conv.id}
                    type="button"
                    onClick={() => handleSelectConversation(conv.id)}
                    aria-current={isSelected ? "true" : undefined}
                    className={cn(
                      "flex w-full items-center gap-3 px-4 py-4 text-left transition-colors",
                      isSelected ? "bg-primary-soft" : "hover:bg-muted/40"
                    )}
                  >
                    <span
                      className="flex size-11 shrink-0 items-center justify-center rounded-full text-xs font-bold text-foreground"
                      style={{ backgroundColor: conv.shopPastelBg }}
                    >
                      {conv.shopInitials}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center justify-between gap-2">
                        <span className="truncate text-sm font-bold text-foreground">
                          {conv.shopName}
                        </span>
                        <span className="shrink-0 text-[11px] text-muted-foreground">
                          {conv.lastTime}
                        </span>
                      </span>
                      <span className="mt-0.5 flex items-center justify-between gap-2">
                        <span className="truncate text-xs text-muted-foreground">
                          {conv.lastMessage}
                        </span>
                        {conv.unreadCount > 0 && (
                          <span className="tabular-nums flex size-4 shrink-0 items-center justify-center rounded-full bg-primary text-[10px] font-bold text-primary-foreground">
                            {conv.unreadCount}
                          </span>
                        )}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
          </aside>

          {/* Right Conversation Thread */}
          {activeConversation ? (
            <section
              aria-label={`Chat with ${activeConversation.shopName}`}
              className="flex flex-col"
            >
              <div className="border-b border-border bg-card px-6 py-4">
                <h2 className="text-sm font-bold text-foreground">
                  {activeConversation.shopName} · {activeConversation.subject}
                </h2>
              </div>

              <div className="flex-1 overflow-y-auto bg-background px-6 py-6">
                <div className="flex flex-col gap-3.5">
                  {activeConversation.messages.map((msg) => (
                    <div
                      key={msg.id}
                      className={cn(
                        "flex flex-col",
                        msg.sender === "buyer" ? "items-end" : "items-start"
                      )}
                    >
                      <div
                        className={cn(
                          "max-w-[65%] rounded-2xl px-4 py-2.5 text-sm",
                          msg.sender === "buyer"
                            ? "bg-primary text-primary-foreground"
                            : "border border-border bg-card text-foreground"
                        )}
                      >
                        {msg.text}
                      </div>
                    </div>
                  ))}
                  <div ref={endRef} />
                </div>
              </div>

              <form
                onSubmit={handleSend}
                className="flex items-center gap-3 border-t border-border bg-card px-5 py-3.5"
              >
                <label htmlFor="desktop-chat-input" className="visually-hidden">
                  Type a message
                </label>
                <input
                  id="desktop-chat-input"
                  type="text"
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  onKeyDown={handleKeyDown}
                  placeholder="Type a message"
                  className="h-11 flex-1 rounded-full border border-border bg-card px-4 text-sm text-foreground placeholder:text-muted-foreground focus:border-primary"
                />
                <button
                  type="submit"
                  className="min-h-11 rounded-full bg-primary px-6 text-sm font-semibold text-primary-foreground transition-opacity hover:opacity-95"
                >
                  Send
                </button>
              </form>
            </section>
          ) : (
            <div className="flex items-center justify-center p-8 text-sm text-muted-foreground">
              Select a conversation to start messaging.
            </div>
          )}
        </div>
      </div>
    </AppShell>
  );
}
