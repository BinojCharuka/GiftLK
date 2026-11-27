import { PrismaClient } from "@prisma/client";

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
  prismaListenersAttached?: boolean;
};

/**
 * Configures Neon Serverless PgBouncer pool parameters safely:
 * - Enables `pgbouncer=true` on `-pooler` Neon endpoints (disables prepared statement collisions)
 * - Caps pool size (`connection_limit=3`) so idle suspends don't churn extra sockets
 * - Sets generous `connect_timeout` / `pool_timeout` (20s) for Neon scale-to-zero wakes
 */
function buildDatasourceUrl(): string | undefined {
  const raw = process.env.DATABASE_URL;
  if (!raw) return undefined;
  try {
    const parsed = new URL(raw);
    // Keep Neon's native protocol prepared statements active (without `pgbouncer=true`,
    // which caused 5-10x slower multi-roundtrip queries over high-RTT links) while
    // capping pool concurrency cleanly at 4 sockets.
    if (!parsed.searchParams.has("connection_limit")) {
      parsed.searchParams.set("connection_limit", "4");
    }
    if (!parsed.searchParams.has("connect_timeout")) {
      parsed.searchParams.set("connect_timeout", "20");
    }
    if (!parsed.searchParams.has("pool_timeout")) {
      parsed.searchParams.set("pool_timeout", "20");
    }
    return parsed.toString();
  } catch {
    return raw;
  }
}

function createPrismaClient() {
  const datasourceUrl = buildDatasourceUrl();
  return new PrismaClient({
    ...(datasourceUrl ? { datasources: { db: { url: datasourceUrl } } } : {}),
    log:
      process.env.NODE_ENV === "development"
        ? [
          { emit: "event", level: "error" },
          { emit: "event", level: "warn" },
        ]
        : [{ emit: "event", level: "error" }],
  });
}

export const prisma = globalForPrisma.prisma ?? createPrismaClient();

if (!globalForPrisma.prismaListenersAttached) {
  globalForPrisma.prismaListenersAttached = true;

  (
    prisma as unknown as {
      $on: (
        event: "error" | "warn",
        cb: (e: { message: string }) => void
      ) => void;
    }
  ).$on("error", (event) => {
    const msg = event?.message || "";
    // Neon serverless compute suspends after idle windows and closes pooled TCP sockets cleanly.
    // Prisma opens fresh sockets on the next query automatically, so suppress noisy Closed spam.
    if (
      msg.includes("Error in PostgreSQL connection") &&
      msg.includes("kind: Closed")
    ) {
      return;
    }
    console.error("prisma:error", msg);
  });

  if (process.env.NODE_ENV === "development") {
    (
      prisma as unknown as {
        $on: (
          event: "error" | "warn",
          cb: (e: { message: string }) => void
        ) => void;
      }
    ).$on("warn", (event) => {
      console.warn("prisma:warn", event.message);
    });
  }
}

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
}
