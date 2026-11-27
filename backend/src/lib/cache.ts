import type { User } from "@prisma/client";

const PUBLIC_CATALOG_TTL_MS = 45_000;
const USER_AUTH_CACHE_TTL_MS = 20_000;
const USER_BOOTSTRAP_CACHE_TTL_MS = 25_000;

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

export interface CachedPublicCatalog<
  TShop = unknown,
  TProduct = unknown,
  TBoxSize = unknown,
  TBuilderItem = unknown,
  TStory = unknown,
  TRawBuilderItem = TBuilderItem
> {
  shops: TShop[];
  products: TProduct[];
  boxSizes: TBoxSize[];
  builderItems: TBuilderItem[];
  rawBuilderItems?: TRawBuilderItem[];
  stories: TStory[];
}

let catalogCache: CacheEntry<CachedPublicCatalog> | null = null;
let catalogInFlight: Promise<CachedPublicCatalog> | null = null;

export async function getCachedPublicCatalog<
  TShop,
  TProduct,
  TBoxSize,
  TBuilderItem,
  TStory,
  TRawBuilderItem = TBuilderItem
>(
  loader: () => Promise<
    CachedPublicCatalog<
      TShop,
      TProduct,
      TBoxSize,
      TBuilderItem,
      TStory,
      TRawBuilderItem
    >
  >
): Promise<
  CachedPublicCatalog<
    TShop,
    TProduct,
    TBoxSize,
    TBuilderItem,
    TStory,
    TRawBuilderItem
  >
> {
  const now = Date.now();
  if (catalogCache && catalogCache.expiresAt > now) {
    return catalogCache.value as CachedPublicCatalog<
      TShop,
      TProduct,
      TBoxSize,
      TBuilderItem,
      TStory,
      TRawBuilderItem
    >;
  }

  if (!catalogInFlight) {
    catalogInFlight = loader()
      .then((value) => {
        catalogCache = {
          value: value as CachedPublicCatalog,
          expiresAt: Date.now() + PUBLIC_CATALOG_TTL_MS,
        };
        return catalogCache.value;
      })
      .finally(() => {
        catalogInFlight = null;
      });
  }

  return catalogInFlight as Promise<
    CachedPublicCatalog<
      TShop,
      TProduct,
      TBoxSize,
      TBuilderItem,
      TStory,
      TRawBuilderItem
    >
  >;
}

export function invalidateCatalogCache() {
  catalogCache = null;
  catalogInFlight = null;
}

const userBySupabaseCache = new Map<string, CacheEntry<User>>();

export function getCachedAuthUser(supabaseId: string): User | null {
  const entry = userBySupabaseCache.get(supabaseId);
  if (!entry) return null;
  if (entry.expiresAt <= Date.now()) {
    userBySupabaseCache.delete(supabaseId);
    return null;
  }
  return entry.value;
}

export function setCachedAuthUser(user: User) {
  if (!user.supabaseId) return;
  if (userBySupabaseCache.size > 500) {
    const oldest = userBySupabaseCache.keys().next().value;
    if (oldest) userBySupabaseCache.delete(oldest);
  }
  userBySupabaseCache.set(user.supabaseId, {
    value: user,
    expiresAt: Date.now() + USER_AUTH_CACHE_TTL_MS,
  });
}

export function invalidateUserAuthCache(identifier?: {
  userId?: string | null;
  supabaseId?: string | null;
}) {
  if (!identifier) {
    userBySupabaseCache.clear();
    return;
  }
  if (identifier.supabaseId) {
    userBySupabaseCache.delete(identifier.supabaseId);
  }
  if (identifier.userId) {
    for (const [key, entry] of userBySupabaseCache.entries()) {
      if (entry.value.id === identifier.userId) {
        userBySupabaseCache.delete(key);
      }
    }
  }
}

const userBootstrapCache = new Map<string, CacheEntry<unknown>>();
const userBootstrapInFlight = new Map<string, Promise<unknown>>();

export async function getCachedUserBootstrap<T>(
  userId: string,
  loader: () => Promise<T>
): Promise<T> {
  const cached = userBootstrapCache.get(userId);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.value as T;
  }

  const inflight = userBootstrapInFlight.get(userId);
  if (inflight) {
    return inflight as Promise<T>;
  }

  const promise = loader()
    .then((value) => {
      if (userBootstrapCache.size > 300) {
        const oldest = userBootstrapCache.keys().next().value;
        if (oldest) userBootstrapCache.delete(oldest);
      }
      userBootstrapCache.set(userId, {
        value,
        expiresAt: Date.now() + USER_BOOTSTRAP_CACHE_TTL_MS,
      });
      return value;
    })
    .finally(() => {
      userBootstrapInFlight.delete(userId);
    });

  userBootstrapInFlight.set(userId, promise);
  return promise;
}

export function invalidateUserBootstrapCache(userId?: string) {
  if (!userId) {
    userBootstrapCache.clear();
    return;
  }
  userBootstrapCache.delete(userId);
}
