import React, { Suspense } from "react";
import { ChatClient } from "@/components/features/chat/ChatClient";

export default function ChatPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-[1200px] px-4 py-8 text-sm text-muted-foreground">
          Loading conversations...
        </div>
      }
    >
      <ChatClient />
    </Suspense>
  );
}
