"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  BUILDER_BOX_SIZES,
  BUILDER_ITEMS,
  INITIAL_STORIES,
  INITIAL_USER,
  PRODUCTS,
  SHOPS,
} from "@/data/mockData";
import { ApiError, api, setApiAccessToken } from "@/lib/api";
import {
  clearPendingAuthIntent,
  consumePendingAuthIntent,
  peekPendingAuthIntent,
  sanitizeReturnPath,
  savePendingAuthIntent,
  type PendingAuthAction,
} from "@/lib/pendingAction";
import {
  isValidSriLankaPhone,
  normalizeSriLankaPhoneDigits,
} from "@/lib/phone";
import { getSupabaseClient } from "@/lib/supabase";
import type {
  AccountStatus,
  AdminOverviewData,
  BuilderBoxSize,
  BuilderCategory,
  BuilderItem,
  CartItem,
  Conversation,
  CustomBoxConfig,
  District,
  Order,
  OrderStatus,
  PaymentMethod,
  Product,
  ProductVariant,
  SavedAddress,
  SellerApplication,
  SellerApplicationStatus,
  SellerOverviewData,
  Shop,
  ShopStory,
  UserPermissions,
  UserProfile,
} from "@/types";

export interface BuilderDraft {
  step: 1 | 2 | 3 | 4;
  shopId: string;
  sizeId: BuilderBoxSize["id"];
  items: BuilderItem[];
  ribbonColor: CustomBoxConfig["ribbonColor"];
  cardMessage: string;
}

interface BootstrapResponse {
  user: UserProfile | null;
  permissions: UserPermissions | null;
  ownedShop: Shop | null;
  latestSellerApplication: SellerApplication | null;
  shops: Shop[];
  products: Product[];
  builderItems?: BuilderItem[];
  orders: Order[];
  conversations: Conversation[];
  stories: ShopStory[];
  savedAddresses: SavedAddress[];
  savedBoxes: CustomBoxConfig[];
  cart: CartItem[];
  wishlist: string[];
  followedShops: string[];
}

export interface AuthMeResponse {
  user: UserProfile;
  ownedShop: Shop | null;
  latestSellerApplication: SellerApplication | null;
  permissions: UserPermissions;
  sellerApplicationError?: string | null;
}

export interface AuthActionResult {
  ok: boolean;
  error?: string;
  code?: string;
  sellerApplicationError?: string | null;
  needsVerification?: boolean;
  redirectTo?: string;
  resumedAction?: string;
  user?: UserProfile;
  latestSellerApplication?: SellerApplication | null;
}

export interface GuardedActionResult {
  ok: boolean;
  requiresAuth?: boolean;
  redirectUrl?: string;
  error?: string;
}

export interface CustomerProfileDraft {
  name?: string;
  username?: string;
  phone?: string;
  initialAddress?: {
    street: string;
    city?: string;
    district: District;
  };
}

export interface SellerApplicationInput {
  shopName: string;
  shopDescription: string;
  ownerName?: string;
  district: District;
  shopAddress: string;
  businessContact: string;
  businessRegNo?: string;
  shopLogo?: string;
  additionalInfo?: string;
  phone: string;
  category: string;
}

const GUEST_PERMISSIONS: UserPermissions = {
  canBuy: false,
  canAccessSeller: false,
  canAccessAdmin: false,
  isSuspended: false,
};

export const PENDING_SELLER_APP_STORAGE_KEY = "giftlk_pending_seller_application";
const PENDING_CUSTOMER_PROFILE_KEY = "giftlk_pending_customer_profile";

export function readPendingSellerApplicationDraft(): Partial<SellerApplicationInput> | null {
  if (typeof window === "undefined") return null;
  const raw = window.localStorage.getItem(PENDING_SELLER_APP_STORAGE_KEY);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<SellerApplicationInput>;
    return parsed && typeof parsed === "object" ? parsed : null;
  } catch {
    return null;
  }
}

const INITIAL_BUILDER_DRAFT: BuilderDraft = {
  step: 1,
  shopId: "shop-bloombox",
  sizeId: "medium",
  items: [BUILDER_ITEMS[0], BUILDER_ITEMS[1]],
  ribbonColor: "Crimson",
  cardMessage: "Happy birthday, Amma!",
};

export function resolvePostAuthRedirect(payload: {
  user?: UserProfile | null;
  latestSellerApplication?: SellerApplication | null;
  preferredReturnTo?: string | null;
}): string {
  const role = payload.user?.role;
  if (role === "ADMIN") return "/admin";
  if (role === "SELLER") return "/seller";
  if (payload.latestSellerApplication?.status === "PENDING") return "/seller";
  return sanitizeReturnPath(payload.preferredReturnTo);
}

interface GiftStoreContextValue {
  authLoading: boolean;
  authError: string | null;
  user: UserProfile;
  permissions: UserPermissions;
  isAuthenticated: boolean;
  apiConnected: boolean;
  ownedShop: Shop | null;
  latestSellerApplication: SellerApplication | null;
  sellerApplicationError: string | null;
  sellerOverview: SellerOverviewData | null;
  sellerLoading: boolean;
  sellerError: string | null;
  adminOverview: AdminOverviewData | null;
  adminApplications: SellerApplication[];
  adminLoading: boolean;
  adminError: string | null;
  products: Product[];
  shops: Shop[];
  builderItems: BuilderItem[];
  cart: CartItem[];
  cartCount: number;
  cartSubtotal: number;
  wishlist: string[];
  followedShops: string[];
  conversations: Conversation[];
  unreadMessagesCount: number;
  orders: Order[];
  stories: ShopStory[];
  savedAddresses: SavedAddress[];
  savedBoxes: CustomBoxConfig[];
  builderDraft: BuilderDraft;

  clearAuthError: () => void;
  clearSellerApplicationError: () => void;
  refreshAccount: () => Promise<AuthMeResponse | null>;
  refreshSellerOverview: () => Promise<void>;
  refreshAdminOverview: () => Promise<boolean>;
  refreshAdminApplications: (status?: SellerApplicationStatus) => Promise<boolean>;
  requireAuthRedirectUrl: (
    returnTo: string,
    action?: PendingAuthAction
  ) => string;

  // Shared Supabase + Neon RBAC Auth actions
  loginWithEmailPassword: (
    email: string,
    password: string,
    preferredReturnTo?: string | null
  ) => Promise<AuthActionResult>;
  sendEmailOtp: (email: string) => Promise<AuthActionResult>;
  verifyEmailOtp: (
    email: string,
    otp: string,
    preferredReturnTo?: string | null
  ) => Promise<AuthActionResult>;
  sendPasswordResetEmail: (email: string) => Promise<AuthActionResult>;
  updatePassword: (newPassword: string) => Promise<AuthActionResult>;
  signupAccount: (payload: {
    name: string;
    username?: string;
    phone: string;
    email: string;
    password: string;
    intent: "buyer" | "seller";
    initialAddress?: {
      street: string;
      district: District;
    };
    sellerApplication?: SellerApplicationInput;
  }) => Promise<AuthActionResult>;
  loginWithGoogle: (
    intent?: "buyer" | "seller",
    sellerApplication?: SellerApplicationInput,
    preferredReturnTo?: string | null
  ) => Promise<AuthActionResult>;
  finalizeAuthenticatedRedirect: (
    preferredReturnTo?: string | null
  ) => Promise<AuthActionResult>;
  submitSellerApplication: (
    payload: SellerApplicationInput
  ) => Promise<AuthActionResult>;
  continueAsGuest: () => void;
  logout: () => Promise<void>;
  setLanguage: (language: UserProfile["language"]) => void;

  // Customer actions (authenticated & persistent in Neon)
  addToCart: (
    item: Omit<CartItem, "id">,
    returnTo?: string
  ) => Promise<GuardedActionResult>;
  updateCartQuantity: (id: string, delta: number) => Promise<void>;
  removeFromCart: (id: string) => Promise<void>;
  clearCart: () => Promise<void>;
  toggleWishlist: (
    productId: string,
    returnTo?: string
  ) => Promise<GuardedActionResult>;
  toggleFollowShop: (
    shopId: string,
    returnTo?: string
  ) => Promise<GuardedActionResult>;

  setBuilderStep: (step: BuilderDraft["step"]) => void;
  selectBuilderShop: (shopId: string) => void;
  selectBuilderSize: (sizeId: BuilderBoxSize["id"]) => void;
  toggleBuilderItem: (item: BuilderItem) => {
    added: boolean;
    limitReached?: boolean;
  };
  updateBuilderPersonalization: (
    updates: Partial<Pick<BuilderDraft, "ribbonColor" | "cardMessage">>
  ) => void;
  addCustomBoxToCart: (returnTo?: string) => Promise<GuardedActionResult>;
  saveCustomBox: (returnTo?: string) => Promise<GuardedActionResult>;
  resetBuilderDraft: () => void;

  sendMessage: (conversationId: string, text: string) => void;
  markConversationRead: (conversationId: string) => void;
  openOrCreateShopChat: (
    shopId: string,
    subject?: string,
    returnTo?: string
  ) => Promise<{ conversationId: string | null; requiresAuth?: boolean; redirectUrl?: string }>;

  markStoryViewed: (storyId: string) => void;
  placeOrder: (payload: {
    customerName: string;
    phone: string;
    district: District;
    deliveryAddress: string;
    paymentMethod: PaymentMethod;
  }) => Promise<{ ok: boolean; order?: Order; error?: string }>;
  addSavedAddress: (address: Omit<SavedAddress, "id">) => Promise<boolean>;
  setDefaultAddress: (id: string) => Promise<void>;

  // Seller actions
  updateSellerShop: (
    updates: Partial<
      Pick<Shop, "name" | "tagline" | "district" | "deliveryFee" | "codAvailable">
    >
  ) => Promise<AuthActionResult>;
  addSellerProduct: (payload: {
    title: string;
    type?: "box" | "item";
    price: number;
    summary: string;
    description: string;
    categories: string[];
    image: string;
    gallery: string[];
    pastelBg: string;
    deliveryFee?: number;
    codAvailable?: boolean;
    stockQuantity?: number;
    isAvailable?: boolean;
    builderCategory?: BuilderCategory | null;
    variants?: ProductVariant[];
  }) => Promise<AuthActionResult>;
  updateSellerProduct: (
    productId: string,
    updates: Partial<{
      title: string;
      type: "box" | "item";
      price: number;
      summary: string;
      description: string;
      categories: string[];
      image: string;
      gallery: string[];
      pastelBg: string;
      deliveryFee: number;
      codAvailable: boolean;
      stockQuantity: number;
      isAvailable: boolean;
      builderCategory: BuilderCategory | null;
      variants: ProductVariant[] | null;
    }>
  ) => Promise<AuthActionResult>;
  deleteSellerProduct: (productId: string) => Promise<AuthActionResult>;
  updateOrderStatus: (
    orderId: string,
    status: OrderStatus
  ) => Promise<AuthActionResult>;
  publishSellerStory: (payload: {
    caption: string;
    image: string;
    ctaLabel?: string;
    ctaHref?: string;
  }) => Promise<AuthActionResult>;

  // Admin actions
  updateSellerApplication: (
    applicationId: string,
    status: SellerApplicationStatus,
    rejectionReason?: string
  ) => Promise<AuthActionResult>;
  updateUserAccountStatus: (
    userId: string,
    status: Extract<AccountStatus, "ACTIVE" | "SUSPENDED">
  ) => Promise<AuthActionResult>;
  toggleShopVerified: (shopId: string) => Promise<AuthActionResult>;
  toggleShopStatus: (
    shopId: string,
    status: Extract<AccountStatus, "ACTIVE" | "SUSPENDED">
  ) => Promise<AuthActionResult>;
  adminRemoveProduct: (productId: string) => Promise<AuthActionResult>;
  adminRemoveReview: (reviewId: string) => Promise<AuthActionResult>;
}

const GiftStoreContext = createContext<GiftStoreContextValue | null>(null);

export function GiftStoreProvider({ children }: { children: React.ReactNode }) {
  const [authLoading, setAuthLoading] = useState<boolean>(true);
  const [authError, setAuthError] = useState<string | null>(null);
  const [user, setUser] = useState<UserProfile>(INITIAL_USER);
  const [permissions, setPermissions] =
    useState<UserPermissions>(GUEST_PERMISSIONS);
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(false);
  const [apiConnected, setApiConnected] = useState<boolean>(false);
  const [ownedShop, setOwnedShop] = useState<Shop | null>(null);
  const [latestSellerApplication, setLatestSellerApplication] =
    useState<SellerApplication | null>(null);
  const [sellerApplicationError, setSellerApplicationError] = useState<
    string | null
  >(null);
  const [sellerOverview, setSellerOverview] =
    useState<SellerOverviewData | null>(null);
  const [sellerLoading, setSellerLoading] = useState<boolean>(false);
  const [sellerError, setSellerError] = useState<string | null>(null);
  const [adminOverview, setAdminOverview] =
    useState<AdminOverviewData | null>(null);
  const [adminApplications, setAdminApplications] = useState<
    SellerApplication[]
  >([]);
  const [adminLoading, setAdminLoading] = useState<boolean>(false);
  const [adminError, setAdminError] = useState<string | null>(null);

  const [products, setProducts] = useState<Product[]>(PRODUCTS);
  const [shops, setShops] = useState<Shop[]>(SHOPS);
  const [builderItems, setBuilderItems] =
    useState<BuilderItem[]>(BUILDER_ITEMS);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [wishlist, setWishlist] = useState<string[]>([]);
  const [followedShops, setFollowedShops] = useState<string[]>([]);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [stories, setStories] = useState<ShopStory[]>(INITIAL_STORIES);
  const [savedAddresses, setSavedAddresses] = useState<SavedAddress[]>([]);
  const [savedBoxes, setSavedBoxes] = useState<CustomBoxConfig[]>([]);
  const [builderDraft, setBuilderDraft] = useState<BuilderDraft>(
    INITIAL_BUILDER_DRAFT
  );

  // Tracks the active Supabase session identity and auth epoch to discard stale async responses
  const authEpochRef = useRef<number>(0);
  const activeSupabaseUserIdRef = useRef<string | null>(null);
  const lastSyncedEpochRef = useRef<number>(-1);
  // Deduplicates concurrent auth verification calls within the same auth epoch
  const syncInFlightRef = useRef<{
    epoch: number;
    token: symbol;
    promise: Promise<{
      data: AuthMeResponse | null;
      error?: string;
      code?: string;
    }>;
  } | null>(null);
  const viewedStoryIdsRef = useRef<Set<string>>(new Set());

  const bumpAuthEpoch = useCallback((nextUserId: string | null) => {
    authEpochRef.current += 1;
    activeSupabaseUserIdRef.current = nextUserId;
    syncInFlightRef.current = null;
    return authEpochRef.current;
  }, []);

  const clearAuthError = useCallback(() => setAuthError(null), []);
  const clearSellerApplicationError = useCallback(
    () => setSellerApplicationError(null),
    []
  );

  const resetSignedOutState = useCallback(() => {
    setIsAuthenticated(false);
    setAuthError(null);
    setSellerApplicationError(null);
    setUser(INITIAL_USER);
    setPermissions(GUEST_PERMISSIONS);
    setOwnedShop(null);
    setLatestSellerApplication(null);
    setSellerOverview(null);
    setSellerLoading(false);
    setSellerError(null);
    setAdminOverview(null);
    setAdminApplications([]);
    setAdminLoading(false);
    setAdminError(null);
    setOrders([]);
    setConversations([]);
    setSavedAddresses([]);
    setSavedBoxes([]);
    setCart([]);
    setWishlist([]);
    setFollowedShops([]);
  }, []);

  const applyBootstrapData = useCallback(
    (data: BootstrapResponse, expectedEpoch?: number) => {
      if (expectedEpoch !== undefined && expectedEpoch !== authEpochRef.current) {
        return;
      }
      setApiConnected(true);
      if (data.shops?.length) setShops(data.shops);
      if (Array.isArray(data.products)) setProducts(data.products);
      if (Array.isArray(data.builderItems)) setBuilderItems(data.builderItems);
      if (data.stories?.length) setStories(data.stories);

      if (data.user) {
        setUser(data.user);
        setIsAuthenticated(true);
        setAuthError(null);
        setPermissions(data.permissions ?? GUEST_PERMISSIONS);
        setOwnedShop(data.ownedShop ?? null);
        setLatestSellerApplication(data.latestSellerApplication ?? null);
        setOrders(data.orders ?? []);
        setConversations(data.conversations ?? []);
        setSavedAddresses(data.savedAddresses ?? []);
        setSavedBoxes(data.savedBoxes ?? []);
        setCart(data.cart ?? []);
        setWishlist(data.wishlist ?? []);
        setFollowedShops(data.followedShops ?? []);
      } else {
        resetSignedOutState();
      }
    },
    [resetSignedOutState]
  );

  const loadBootstrap = useCallback(
    async (expectedEpoch?: number) => {
      const requestEpoch = expectedEpoch ?? authEpochRef.current;
      try {
        const data = await api.get<BootstrapResponse>("/bootstrap");
        if (requestEpoch !== authEpochRef.current) return;
        applyBootstrapData(data, requestEpoch);
      } catch {
        if (requestEpoch !== authEpochRef.current) return;
        setApiConnected(false);
      }
    },
    [applyBootstrapData]
  );

  const refreshSellerOverview = useCallback(async () => {
    const requestEpoch = authEpochRef.current;
    setSellerLoading(true);
    setSellerError(null);
    try {
      const data = await api.get<SellerOverviewData>("/seller/overview");
      if (requestEpoch !== authEpochRef.current) return;
      setSellerOverview(data);
    } catch (err) {
      if (requestEpoch !== authEpochRef.current) return;
      setSellerError(
        err instanceof Error
          ? err.message
          : "Could not load Seller Studio data. Check that the backend API is running."
      );
    } finally {
      if (requestEpoch === authEpochRef.current) {
        setSellerLoading(false);
      }
    }
  }, []);

  const refreshAdminOverview = useCallback(async (): Promise<boolean> => {
    const requestEpoch = authEpochRef.current;
    setAdminLoading(true);
    setAdminError(null);
    try {
      const data = await api.get<AdminOverviewData>("/admin/overview");
      if (requestEpoch !== authEpochRef.current) return false;
      setAdminOverview(data);
      setAdminApplications(data.sellerApplications ?? []);
      return true;
    } catch (err) {
      if (requestEpoch !== authEpochRef.current) return false;
      setAdminError(
        err instanceof Error
          ? err.message
          : "Could not load Admin Dashboard data. Check that the backend API is running."
      );
      return false;
    } finally {
      if (requestEpoch === authEpochRef.current) {
        setAdminLoading(false);
      }
    }
  }, []);

  const refreshAdminApplications = useCallback(
    async (status?: SellerApplicationStatus): Promise<boolean> => {
      const requestEpoch = authEpochRef.current;
      try {
        const query = status ? `?status=${encodeURIComponent(status)}` : "";
        const data = await api.get<{
          applications: SellerApplication[];
          counts?: {
            total: number;
            pending: number;
            approved: number;
            rejected: number;
          };
        }>(`/admin/applications${query}`);
        if (requestEpoch !== authEpochRef.current) return false;
        if (!status) {
          setAdminApplications(data.applications ?? []);
          setAdminOverview((prev) =>
            prev
              ? {
                ...prev,
                sellerApplications: data.applications ?? [],
                stats: {
                  ...prev.stats,
                  pendingApplications:
                    data.counts?.pending ??
                    (data.applications ?? []).filter(
                      (a) => a.status === "PENDING"
                    ).length,
                },
              }
              : prev
          );
        } else {
          setAdminApplications(data.applications ?? []);
        }
        setAdminError(null);
        return true;
      } catch (err) {
        if (requestEpoch !== authEpochRef.current) return false;
        setAdminError(
          err instanceof Error
            ? err.message
            : "Could not refresh seller applications."
        );
        return false;
      }
    },
    []
  );

  const submitPendingSellerDraftIfNeeded = useCallback(
    async (
      authMe: AuthMeResponse
    ): Promise<{ authMe: AuthMeResponse; draftError: string | null }> => {
      if (typeof window === "undefined") {
        return { authMe, draftError: null };
      }
      const rawDraft = window.localStorage.getItem(PENDING_SELLER_APP_STORAGE_KEY);
      if (!rawDraft) {
        return { authMe, draftError: null };
      }

      if (
        authMe.user.role !== "CUSTOMER" ||
        authMe.user.status !== "ACTIVE" ||
        authMe.latestSellerApplication?.status === "PENDING"
      ) {
        window.localStorage.removeItem(PENDING_SELLER_APP_STORAGE_KEY);
        return { authMe, draftError: null };
      }

      let draft: SellerApplicationInput;
      try {
        const parsed = JSON.parse(rawDraft) as SellerApplicationInput;
        if (!parsed || typeof parsed !== "object") {
          window.localStorage.removeItem(PENDING_SELLER_APP_STORAGE_KEY);
          return {
            authMe,
            draftError:
              "Saved seller application draft could not be read. Please review and submit it below.",
          };
        }
        draft = parsed;
      } catch {
        window.localStorage.removeItem(PENDING_SELLER_APP_STORAGE_KEY);
        return {
          authMe,
          draftError:
            "Saved seller application draft could not be read. Please review and submit it below.",
        };
      }

      const phoneDigits = (draft.phone || "").replace(/\D/g, "");
      if (
        !draft.shopName?.trim() ||
        draft.shopName.trim().length < 2 ||
        !draft.shopDescription?.trim() ||
        draft.shopDescription.trim().length < 5 ||
        !draft.district?.trim() ||
        !draft.shopAddress?.trim() ||
        draft.shopAddress.trim().length < 3 ||
        !draft.businessContact?.trim() ||
        draft.businessContact.trim().length < 5 ||
        phoneDigits.length < 9 ||
        !draft.category?.trim()
      ) {
        // Keep local draft intact so the user can fix missing fields on /seller.
        return {
          authMe,
          draftError:
            "Your seller application details are incomplete. Please review and submit them below.",
        };
      }

      try {
        const res = await api.post<AuthMeResponse>(
          "/auth/seller-application",
          draft
        );
        window.localStorage.removeItem(PENDING_SELLER_APP_STORAGE_KEY);
        return {
          authMe: {
            user: res.user,
            ownedShop: res.ownedShop,
            latestSellerApplication: res.latestSellerApplication,
            permissions: res.permissions,
          },
          draftError: null,
        };
      } catch (err) {
        if (err instanceof ApiError && err.status === 409) {
          window.localStorage.removeItem(PENDING_SELLER_APP_STORAGE_KEY);
          try {
            const fresh = await api.get<AuthMeResponse>("/auth/me");
            return { authMe: fresh, draftError: null };
          } catch {
            return { authMe, draftError: null };
          }
        }
        // Keep local draft intact when submission fails so the user can retry from /seller.
        return {
          authMe,
          draftError:
            err instanceof Error
              ? err.message
              : "Could not submit your seller application. Please review your details and retry.",
        };
      }
    },
    []
  );

  /**
   * Authoritative backend identity + role synchronization.
   * NEVER falls back to CUSTOMER when verification fails — instead surfaces `authError`.
   */
  const syncWithBackendUser = useCallback(
    async (
      profileUpdates?: CustomerProfileDraft,
      expectedEpoch?: number
    ): Promise<{
      data: AuthMeResponse | null;
      error?: string;
      code?: string;
    }> => {
      const requestEpoch = expectedEpoch ?? authEpochRef.current;
      const existingInFlight = syncInFlightRef.current;

      if (!profileUpdates && existingInFlight?.epoch === requestEpoch) {
        return existingInFlight.promise;
      }

      const syncToken = Symbol();
      const taskPromise = (async () => {
        try {
          if (existingInFlight && existingInFlight.epoch === requestEpoch) {
            await existingInFlight.promise.catch(() => undefined);
            if (requestEpoch !== authEpochRef.current) {
              return {
                data: null,
                error: "Session changed",
                code: "SESSION_CHANGED",
              };
            }
          }

          let mergedUpdates = profileUpdates;
          if (!mergedUpdates && typeof window !== "undefined") {
            const savedProfile = window.localStorage.getItem(
              PENDING_CUSTOMER_PROFILE_KEY
            );
            if (savedProfile) {
              try {
                mergedUpdates = JSON.parse(savedProfile) as CustomerProfileDraft;
              } catch {
                // Ignore malformed draft
              }
            }
          }

          const res = await api.post<AuthMeResponse>(
            "/auth/sync-supabase",
            mergedUpdates ?? {}
          );
          if (requestEpoch !== authEpochRef.current) {
            return {
              data: null,
              error: "Session changed",
              code: "SESSION_CHANGED",
            };
          }
          if (typeof window !== "undefined") {
            window.localStorage.removeItem(PENDING_CUSTOMER_PROFILE_KEY);
          }

          const { authMe: resolved, draftError } =
            await submitPendingSellerDraftIfNeeded(res);
          if (requestEpoch !== authEpochRef.current) {
            return {
              data: null,
              error: "Session changed",
              code: "SESSION_CHANGED",
            };
          }
          const resolvedAppError =
            resolved.user.role !== "CUSTOMER" ||
              resolved.latestSellerApplication?.status === "PENDING"
              ? null
              : (draftError ?? res.sellerApplicationError ?? null);

          setUser(resolved.user);
          setPermissions(resolved.permissions);
          setOwnedShop(resolved.ownedShop);
          setLatestSellerApplication(resolved.latestSellerApplication);
          setSellerApplicationError(resolvedAppError);
          setIsAuthenticated(true);
          setAuthError(null);
          setApiConnected(true);
          lastSyncedEpochRef.current = requestEpoch;
          void loadBootstrap(requestEpoch);
          return {
            data: {
              ...resolved,
              sellerApplicationError: resolvedAppError,
            },
          };
        } catch (err) {
          if (requestEpoch !== authEpochRef.current) {
            return {
              data: null,
              error: "Session changed",
              code: "SESSION_CHANGED",
            };
          }
          const message =
            err instanceof ApiError
              ? err.message
              : "Could not verify your GiftLK account role with the API server. Start the backend server (npm run dev:api) and retry.";
          const code = err instanceof ApiError ? err.code : "API_UNREACHABLE";

          if (
            typeof window !== "undefined" &&
            (code === "USERNAME_TAKEN" || code === "PHONE_LINK_CONFLICT")
          ) {
            window.localStorage.removeItem(PENDING_CUSTOMER_PROFILE_KEY);
          }

          setAuthError(message);
          setIsAuthenticated(false);
          setPermissions(GUEST_PERMISSIONS);
          setOwnedShop(null);
          setApiConnected(err instanceof ApiError);
          return { data: null, error: message, code };
        } finally {
          if (syncInFlightRef.current?.token === syncToken) {
            syncInFlightRef.current = null;
          }
        }
      })();

      syncInFlightRef.current = {
        epoch: requestEpoch,
        token: syncToken,
        promise: taskPromise,
      };
      return taskPromise;
    },
    [loadBootstrap, submitPendingSellerDraftIfNeeded]
  );

  const refreshAccount = useCallback(async (): Promise<AuthMeResponse | null> => {
    const requestEpoch = authEpochRef.current;
    try {
      const res = await api.get<AuthMeResponse>("/auth/me");
      if (requestEpoch !== authEpochRef.current) return null;
      setUser(res.user);
      setPermissions(res.permissions);
      setOwnedShop(res.ownedShop);
      setLatestSellerApplication(res.latestSellerApplication);
      setIsAuthenticated(true);
      setAuthError(null);
      setApiConnected(true);
      void loadBootstrap(requestEpoch);
      if (res.user.role === "SELLER" && res.user.status === "ACTIVE") {
        await refreshSellerOverview();
      }
      if (res.user.role === "ADMIN" && res.user.status === "ACTIVE") {
        await refreshAdminOverview();
      }
      return res;
    } catch (err) {
      if (requestEpoch !== authEpochRef.current) return null;
      const message =
        err instanceof ApiError
          ? err.message
          : "Could not verify your account role with the API server.";
      setAuthError(message);
      setIsAuthenticated(false);
      return null;
    }
  }, [loadBootstrap, refreshAdminOverview, refreshSellerOverview]);

  useEffect(() => {
    let ignore = false;

    const init = async () => {
      try {
        const supabase = getSupabaseClient();
        const {
          data: { session },
        } = await supabase.auth.getSession();

        if (ignore) return;

        if (session?.user) {
          setApiAccessToken(session.access_token ?? null);
          const epoch =
            activeSupabaseUserIdRef.current === session.user.id
              ? authEpochRef.current
              : bumpAuthEpoch(session.user.id);
          await syncWithBackendUser(undefined, epoch);
        } else {
          setApiAccessToken(null);
          if (!ignore) setAuthLoading(false);
          await loadBootstrap(authEpochRef.current);
        }
      } catch {
        if (!ignore) {
          setAuthLoading(false);
          await loadBootstrap(authEpochRef.current);
        }
      } finally {
        if (!ignore) setAuthLoading(false);
      }
    };

    init();

    try {
      const supabase = getSupabaseClient();
      const {
        data: { subscription },
      } = supabase.auth.onAuthStateChange((event, session) => {
        if (ignore) return;
        setApiAccessToken(session?.access_token ?? null);

        if (event === "SIGNED_OUT" || !session?.user) {
          if (
            activeSupabaseUserIdRef.current !== null ||
            syncInFlightRef.current !== null
          ) {
            bumpAuthEpoch(null);
          }
          resetSignedOutState();
          return;
        }
        if (event === "SIGNED_IN") {
          const isNewUser = activeSupabaseUserIdRef.current !== session.user.id;
          const targetEpoch = isNewUser
            ? bumpAuthEpoch(session.user.id)
            : authEpochRef.current;
          if (
            !isNewUser &&
            (syncInFlightRef.current?.epoch === targetEpoch ||
              lastSyncedEpochRef.current === targetEpoch)
          ) {
            return;
          }
          void syncWithBackendUser(undefined, targetEpoch);
        }
      });

      return () => {
        ignore = true;
        subscription.unsubscribe();
      };
    } catch {
      return () => {
        ignore = true;
      };
    }
  }, [bumpAuthEpoch, loadBootstrap, resetSignedOutState, syncWithBackendUser]);

  const cartCount = useMemo(
    () => cart.reduce((sum, item) => sum + item.quantity, 0),
    [cart]
  );

  const cartSubtotal = useMemo(
    () => cart.reduce((sum, item) => sum + item.price * item.quantity, 0),
    [cart]
  );

  const unreadMessagesCount = useMemo(
    () => conversations.reduce((sum, conv) => sum + conv.unreadCount, 0),
    [conversations]
  );

  const requireAuthRedirectUrl = useCallback(
    (returnTo: string, action?: PendingAuthAction): string => {
      const cleanReturn = sanitizeReturnPath(returnTo);
      savePendingAuthIntent({ returnTo: cleanReturn, action });
      return `/auth/login?redirect=${encodeURIComponent(cleanReturn)}`;
    },
    []
  );

  /**
   * Executes any queued guest action only for active CUSTOMER accounts, then returns
   * the authoritative destination route (`/admin`, `/seller`, or resumed URL).
   */
  const finalizeWithOutcome = useCallback(
    async (
      outcome: { data: AuthMeResponse | null; error?: string; code?: string },
      preferredReturnTo?: string | null,
      expectedEpoch?: number
    ): Promise<AuthActionResult> => {
      if (
        expectedEpoch !== undefined &&
        expectedEpoch !== authEpochRef.current
      ) {
        return {
          ok: false,
          error: "Authentication session changed. Please try again.",
          code: "SESSION_CHANGED",
        };
      }

      if (!outcome.data) {
        return {
          ok: false,
          error:
            outcome.error ||
            "Could not verify your GiftLK account role with the server.",
          code: outcome.code,
        };
      }

      const activeEpoch = expectedEpoch ?? authEpochRef.current;
      const authData = outcome.data;
      if (authData.user.status === "SUSPENDED") {
        clearPendingAuthIntent();
        return {
          ok: true,
          user: authData.user,
          latestSellerApplication: authData.latestSellerApplication,
          redirectTo: "/profile",
        };
      }

      if (authData.user.role !== "CUSTOMER") {
        clearPendingAuthIntent();
        return {
          ok: true,
          user: authData.user,
          latestSellerApplication: authData.latestSellerApplication,
          redirectTo: resolvePostAuthRedirect({
            user: authData.user,
            latestSellerApplication: authData.latestSellerApplication,
          }),
        };
      }

      // Active CUSTOMER: resume any queued protected guest action
      const pending = consumePendingAuthIntent();
      let resumedUrl = pending?.returnTo || preferredReturnTo || "/";
      let resumedAction: string | undefined;

      if (pending?.action && authData.latestSellerApplication?.status !== "PENDING") {
        try {
          if (pending.action.type === "addToCart") {
            await api.post("/cart/items", pending.action.item);
            if (activeEpoch !== authEpochRef.current) {
              return { ok: false, error: "Session changed", code: "SESSION_CHANGED" };
            }
            await loadBootstrap(activeEpoch);
            resumedAction = "Added item to your cart";
          } else if (pending.action.type === "wishlist") {
            await api.post("/wishlist/toggle", {
              productId: pending.action.productId,
            });
            if (activeEpoch !== authEpochRef.current) {
              return { ok: false, error: "Session changed", code: "SESSION_CHANGED" };
            }
            await loadBootstrap(activeEpoch);
            resumedAction = "Updated your wishlist";
          } else if (pending.action.type === "follow") {
            await api.post("/shops/follow-toggle", {
              shopId: pending.action.shopId,
            });
            if (activeEpoch !== authEpochRef.current) {
              return { ok: false, error: "Session changed", code: "SESSION_CHANGED" };
            }
            await loadBootstrap(activeEpoch);
            resumedAction = "Updated followed shop";
          } else if (pending.action.type === "chat") {
            const convRes = await api.post<{ conversation: Conversation }>(
              "/chat/conversations",
              {
                shopId: pending.action.shopId,
                subject: pending.action.subject,
              }
            );
            if (activeEpoch !== authEpochRef.current) {
              return { ok: false, error: "Session changed", code: "SESSION_CHANGED" };
            }
            await loadBootstrap(activeEpoch);
            if (convRes.conversation?.id) {
              resumedUrl = `/chat?id=${encodeURIComponent(convRes.conversation.id)}`;
            }
            resumedAction = "Opened seller chat";
          }
        } catch {
          // Non-fatal if queued action fails
        }
      }

      if (activeEpoch !== authEpochRef.current) {
        return {
          ok: false,
          error: "Authentication session changed. Please try again.",
          code: "SESSION_CHANGED",
        };
      }

      return {
        ok: true,
        user: authData.user,
        latestSellerApplication: authData.latestSellerApplication,
        sellerApplicationError: authData.sellerApplicationError ?? null,
        resumedAction,
        redirectTo: authData.sellerApplicationError
          ? "/seller"
          : resolvePostAuthRedirect({
            user: authData.user,
            latestSellerApplication: authData.latestSellerApplication,
            preferredReturnTo: resumedUrl,
          }),
      };
    },
    [loadBootstrap]
  );

  const finalizeAuthenticatedRedirect = useCallback(
    async (preferredReturnTo?: string | null): Promise<AuthActionResult> => {
      const epoch = authEpochRef.current;
      const outcome = await syncWithBackendUser(undefined, epoch);
      return finalizeWithOutcome(outcome, preferredReturnTo, epoch);
    },
    [finalizeWithOutcome, syncWithBackendUser]
  );

  const loginWithEmailPassword = useCallback(
    async (
      email: string,
      password: string,
      preferredReturnTo?: string | null
    ): Promise<AuthActionResult> => {
      try {
        const supabase = getSupabaseClient();
        const { data, error } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (error) return { ok: false, error: error.message };
        if (data.user) {
          setApiAccessToken(data.session?.access_token ?? null);
          const epoch =
            activeSupabaseUserIdRef.current === data.user.id
              ? authEpochRef.current
              : bumpAuthEpoch(data.user.id);
          const outcome = await syncWithBackendUser(undefined, epoch);
          return finalizeWithOutcome(outcome, preferredReturnTo, epoch);
        }
        return { ok: false, error: "Sign in did not return a user session." };
      } catch (err) {
        return {
          ok: false,
          error: err instanceof Error ? err.message : "Email sign in failed",
        };
      }
    },
    [bumpAuthEpoch, finalizeWithOutcome, syncWithBackendUser]
  );

  const sendEmailOtp = useCallback(
    async (email: string): Promise<AuthActionResult> => {
      try {
        const supabase = getSupabaseClient();
        const { error } = await supabase.auth.signInWithOtp({
          email: email.trim(),
          options: { shouldCreateUser: true },
        });
        if (error) return { ok: false, error: error.message };
        return { ok: true };
      } catch (err) {
        return {
          ok: false,
          error: err instanceof Error ? err.message : "Could not send email code",
        };
      }
    },
    []
  );

  const verifyEmailOtp = useCallback(
    async (
      email: string,
      otp: string,
      preferredReturnTo?: string | null
    ): Promise<AuthActionResult> => {
      try {
        const supabase = getSupabaseClient();
        const { data, error } = await supabase.auth.verifyOtp({
          email: email.trim(),
          token: otp.trim(),
          type: "email",
        });
        if (error) return { ok: false, error: error.message };
        if (data.user) {
          setApiAccessToken(data.session?.access_token ?? null);
          const epoch =
            activeSupabaseUserIdRef.current === data.user.id
              ? authEpochRef.current
              : bumpAuthEpoch(data.user.id);
          const outcome = await syncWithBackendUser(undefined, epoch);
          return finalizeWithOutcome(outcome, preferredReturnTo, epoch);
        }
        return { ok: false, error: "Could not verify email code." };
      } catch (err) {
        return {
          ok: false,
          error: err instanceof Error ? err.message : "Invalid code",
        };
      }
    },
    [bumpAuthEpoch, finalizeWithOutcome, syncWithBackendUser]
  );

  const sendPasswordResetEmail = useCallback(
    async (email: string): Promise<AuthActionResult> => {
      try {
        const supabase = getSupabaseClient();
        const redirectTo =
          typeof window !== "undefined"
            ? `${window.location.origin}/auth/reset-password`
            : undefined;
        const { error } = await supabase.auth.resetPasswordForEmail(
          email.trim(),
          redirectTo ? { redirectTo } : undefined
        );
        if (error) return { ok: false, error: error.message };
        return { ok: true };
      } catch (err) {
        return {
          ok: false,
          error:
            err instanceof Error
              ? err.message
              : "Could not send password reset link",
        };
      }
    },
    []
  );

  const updatePassword = useCallback(
    async (newPassword: string): Promise<AuthActionResult> => {
      try {
        const supabase = getSupabaseClient();
        const { error } = await supabase.auth.updateUser({
          password: newPassword,
        });
        if (error) return { ok: false, error: error.message };
        const epoch = authEpochRef.current;
        const outcome = await syncWithBackendUser(undefined, epoch);
        return finalizeWithOutcome(outcome, undefined, epoch);
      } catch (err) {
        return {
          ok: false,
          error:
            err instanceof Error ? err.message : "Could not update password",
        };
      }
    },
    [finalizeWithOutcome, syncWithBackendUser]
  );

  const submitSellerApplication = useCallback(
    async (payload: SellerApplicationInput): Promise<AuthActionResult> => {
      try {
        const res = await api.post<
          AuthMeResponse & { application: SellerApplication }
        >("/auth/seller-application", payload);
        if (typeof window !== "undefined") {
          window.localStorage.removeItem(PENDING_SELLER_APP_STORAGE_KEY);
        }
        setUser(res.user);
        setPermissions(res.permissions);
        setOwnedShop(res.ownedShop);
        setLatestSellerApplication(
          res.latestSellerApplication ?? res.application
        );
        setSellerApplicationError(null);
        return {
          ok: true,
          user: res.user,
          latestSellerApplication:
            res.latestSellerApplication ?? res.application,
          redirectTo: "/seller",
        };
      } catch (err) {
        return {
          ok: false,
          error:
            err instanceof Error
              ? err.message
              : "Could not submit seller application",
        };
      }
    },
    []
  );

  const signupAccount = useCallback(
    async ({
      name,
      username,
      phone,
      email,
      password,
      intent,
      initialAddress,
      sellerApplication,
    }: {
      name: string;
      username?: string;
      phone: string;
      email: string;
      password: string;
      intent: "buyer" | "seller";
      initialAddress?: { street: string; district: District };
      sellerApplication?: SellerApplicationInput;
    }): Promise<AuthActionResult> => {
      try {
        const supabase = getSupabaseClient();
        const cleanName = name.trim();
        const normalizedPhone = normalizeSriLankaPhoneDigits(phone);
        if (!normalizedPhone || !isValidSriLankaPhone(phone)) {
          return {
            ok: false,
            error:
              "Please enter a valid 9-digit Sri Lankan mobile number (e.g. 77 123 4567).",
          };
        }
        const cleanPhone = normalizedPhone;
        const cleanUsername = username?.trim()
          ? username
            .trim()
            .toLowerCase()
            .replace(/[^a-z0-9_.-]/g, "")
            .slice(0, 30)
          : undefined;
        if (username?.trim() && (!cleanUsername || cleanUsername.length < 3)) {
          return {
            ok: false,
            code: "INVALID_USERNAME",
            error:
              "Username must contain at least 3 valid characters (a-z, 0-9, _, ., -).",
          };
        }

        const profileDraft: CustomerProfileDraft = {
          name: cleanName,
          username: cleanUsername,
          phone: cleanPhone,
          initialAddress:
            initialAddress && initialAddress.street.trim().length >= 3
              ? {
                street: initialAddress.street.trim(),
                district: initialAddress.district,
              }
              : undefined,
        };

        const normalizedSellerDraft =
          intent === "seller" && sellerApplication
            ? {
              ...sellerApplication,
              ownerName: cleanName,
              phone: cleanPhone,
            }
            : undefined;

        if (cleanUsername) {
          try {
            const avail = await api.post<{ usernameAvailable: boolean }>(
              "/auth/check-availability",
              { username: cleanUsername }
            );
            if (!avail.usernameAvailable) {
              return {
                ok: false,
                code: "USERNAME_TAKEN",
                error:
                  "That username is already taken. Please choose a different username or leave it blank.",
              };
            }
          } catch (availErr) {
            if (availErr instanceof ApiError && availErr.status === 400) {
              return { ok: false, code: availErr.code, error: availErr.message };
            }
            // Non-blocking fallback when rate-limited/unreachable; /auth/sync-supabase enforces uniqueness.
          }
        }

        if (typeof window !== "undefined") {
          window.localStorage.setItem(
            PENDING_CUSTOMER_PROFILE_KEY,
            JSON.stringify(profileDraft)
          );
          if (normalizedSellerDraft) {
            window.localStorage.setItem(
              PENDING_SELLER_APP_STORAGE_KEY,
              JSON.stringify(normalizedSellerDraft)
            );
          } else {
            window.localStorage.removeItem(PENDING_SELLER_APP_STORAGE_KEY);
          }
        }

        // If a previous signup attempt created a Supabase session for this email
        // but failed Neon sync (e.g. USERNAME_TAKEN / PHONE_LINK_CONFLICT), retry sync directly.
        const {
          data: { session: existingSession },
        } = await supabase.auth.getSession();
        if (
          !isAuthenticated &&
          existingSession?.user &&
          existingSession.user.email?.toLowerCase() ===
          email.trim().toLowerCase()
        ) {
          setApiAccessToken(existingSession.access_token ?? null);
          const epoch =
            activeSupabaseUserIdRef.current === existingSession.user.id
              ? authEpochRef.current
              : bumpAuthEpoch(existingSession.user.id);
          if (normalizedSellerDraft) {
            await supabase.auth
              .updateUser({
                data: {
                  full_name: cleanName,
                  phone: cleanPhone,
                  pendingSellerApplication: normalizedSellerDraft,
                },
              })
              .catch(() => undefined);
          }
          const outcome = await syncWithBackendUser(profileDraft, epoch);
          return finalizeWithOutcome(outcome, undefined, epoch);
        }

        const { data, error } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            emailRedirectTo:
              typeof window !== "undefined"
                ? `${window.location.origin}/auth/callback`
                : undefined,
            data: {
              full_name: cleanName,
              phone: cleanPhone,
              ...(normalizedSellerDraft
                ? { pendingSellerApplication: normalizedSellerDraft }
                : {}),
            },
          },
        });

        if (error) {
          if (typeof window !== "undefined") {
            window.localStorage.removeItem(PENDING_CUSTOMER_PROFILE_KEY);
            window.localStorage.removeItem(PENDING_SELLER_APP_STORAGE_KEY);
          }
          return { ok: false, error: error.message };
        }

        // Supabase returns user.identities = [] (with error: null and session: null)
        // when email confirmation is enabled and the email is already registered.
        if (
          !data.session &&
          data.user &&
          Array.isArray(data.user.identities) &&
          data.user.identities.length === 0
        ) {
          if (typeof window !== "undefined") {
            window.localStorage.removeItem(PENDING_CUSTOMER_PROFILE_KEY);
            window.localStorage.removeItem(PENDING_SELLER_APP_STORAGE_KEY);
          }
          return {
            ok: false,
            code: "EMAIL_EXISTS",
            error:
              "An account with this email already exists. Please log in instead or reset your password.",
          };
        }

        if (data.session && data.user) {
          setApiAccessToken(data.session.access_token ?? null);
          const epoch =
            activeSupabaseUserIdRef.current === data.user.id
              ? authEpochRef.current
              : bumpAuthEpoch(data.user.id);
          const outcome = await syncWithBackendUser(profileDraft, epoch);
          return finalizeWithOutcome(outcome, undefined, epoch);
        }

        return { ok: true, needsVerification: true };
      } catch (err) {
        return {
          ok: false,
          error: err instanceof Error ? err.message : "Account creation failed",
        };
      }
    },
    [bumpAuthEpoch, finalizeWithOutcome, isAuthenticated, syncWithBackendUser]
  );

  const loginWithGoogle = useCallback(
    async (
      intent?: "buyer" | "seller",
      sellerApplication?: SellerApplicationInput,
      preferredReturnTo?: string | null
    ): Promise<AuthActionResult> => {
      try {
        if (typeof window !== "undefined") {
          if (intent === "seller" && sellerApplication) {
            window.localStorage.setItem(
              PENDING_SELLER_APP_STORAGE_KEY,
              JSON.stringify(sellerApplication)
            );
          } else {
            window.localStorage.removeItem(PENDING_SELLER_APP_STORAGE_KEY);
          }

          const safeReturn = sanitizeReturnPath(preferredReturnTo);
          const existingPending = peekPendingAuthIntent();
          if (safeReturn !== "/") {
            savePendingAuthIntent({
              returnTo: safeReturn,
              action: existingPending?.action,
            });
          }
        }

        const supabase = getSupabaseClient();
        const redirectTo =
          typeof window !== "undefined"
            ? `${window.location.origin}/auth/callback`
            : undefined;

        const { error } = await supabase.auth.signInWithOAuth({
          provider: "google",
          options: {
            redirectTo,
            queryParams: {
              prompt: "select_account",
            },
          },
        });

        if (error) return { ok: false, error: error.message };
        return { ok: true };
      } catch (err) {
        return {
          ok: false,
          error:
            err instanceof Error
              ? err.message
              : "Could not start Google sign-in",
        };
      }
    },
    []
  );

  const continueAsGuest = useCallback(() => {
    resetSignedOutState();
  }, [resetSignedOutState]);

  const logout = useCallback(async () => {
    bumpAuthEpoch(null);
    setApiAccessToken(null);
    viewedStoryIdsRef.current.clear();
    if (typeof window !== "undefined") {
      window.localStorage.removeItem(PENDING_SELLER_APP_STORAGE_KEY);
      window.localStorage.removeItem(PENDING_CUSTOMER_PROFILE_KEY);
    }
    clearPendingAuthIntent();
    resetSignedOutState();

    try {
      const supabase = getSupabaseClient();
      await supabase.auth.signOut({ scope: "local" });
    } catch {
      // Ignore
    }
  }, [bumpAuthEpoch, resetSignedOutState]);

  const setLanguage = useCallback(
    (language: UserProfile["language"]) => {
      setUser((prev) => ({ ...prev, language }));
      if (isAuthenticated) {
        api.patch("/auth/language", { language }).catch(() => undefined);
      }
    },
    [isAuthenticated]
  );

  const addToCart = useCallback(
    async (
      item: Omit<CartItem, "id">,
      returnTo = "/cart"
    ): Promise<GuardedActionResult> => {
      if (!isAuthenticated) {
        const redirectUrl = requireAuthRedirectUrl(returnTo, {
          type: "addToCart",
          item,
        });
        return { ok: false, requiresAuth: true, redirectUrl };
      }
      if (permissions.isSuspended) {
        return { ok: false, error: "Suspended accounts cannot add to cart." };
      }

      const tempId = `temp-cart-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      let previousCart: CartItem[] = [];
      setCart((prev) => {
        previousCart = prev;
        const existingIdx = prev.findIndex(
          (entry) =>
            entry.kind === item.kind &&
            entry.title === item.title &&
            (entry.variantLabel ?? null) === (item.variantLabel ?? null) &&
            (entry.cardMessage ?? null) === (item.cardMessage ?? null)
        );
        if (existingIdx >= 0) {
          return prev.map((entry, idx) =>
            idx === existingIdx
              ? { ...entry, quantity: entry.quantity + item.quantity }
              : entry
          );
        }
        return [...prev, { ...item, id: tempId }];
      });

      try {
        const res = await api.post<{ item: CartItem }>("/cart/items", item);
        setCart((prev) => {
          const withoutTemp = prev.filter((entry) => entry.id !== tempId);
          const idx = withoutTemp.findIndex((entry) => entry.id === res.item.id);
          if (idx >= 0) {
            return withoutTemp.map((entry, i) => (i === idx ? res.item : entry));
          }
          return [...withoutTemp, res.item];
        });
        return { ok: true };
      } catch (err) {
        setCart(previousCart);
        return {
          ok: false,
          error: err instanceof Error ? err.message : "Could not add to cart",
        };
      }
    },
    [isAuthenticated, permissions.isSuspended, requireAuthRedirectUrl]
  );

  const updateCartQuantity = useCallback(
    async (id: string, delta: number) => {
      if (!isAuthenticated) return;
      setCart((prev) =>
        prev
          .map((item) =>
            item.id === id ? { ...item, quantity: item.quantity + delta } : item
          )
          .filter((item) => item.quantity > 0)
      );
      await api
        .patch(`/cart/items/${encodeURIComponent(id)}`, { delta })
        .catch(() => loadBootstrap());
    },
    [isAuthenticated, loadBootstrap]
  );

  const removeFromCart = useCallback(
    async (id: string) => {
      if (!isAuthenticated) return;
      setCart((prev) => prev.filter((item) => item.id !== id));
      await api
        .delete(`/cart/items/${encodeURIComponent(id)}`)
        .catch(() => loadBootstrap());
    },
    [isAuthenticated, loadBootstrap]
  );

  const clearCart = useCallback(async () => {
    setCart([]);
    if (isAuthenticated) {
      await api.delete("/cart").catch(() => undefined);
    }
  }, [isAuthenticated]);

  const toggleWishlist = useCallback(
    async (
      productId: string,
      returnTo = `/products/${productId}`
    ): Promise<GuardedActionResult> => {
      if (!isAuthenticated) {
        const redirectUrl = requireAuthRedirectUrl(returnTo, {
          type: "wishlist",
          productId,
        });
        return { ok: false, requiresAuth: true, redirectUrl };
      }
      if (permissions.isSuspended) {
        return { ok: false, error: "Account suspended" };
      }

      setWishlist((prev) =>
        prev.includes(productId)
          ? prev.filter((id) => id !== productId)
          : [...prev, productId]
      );
      await api.post("/wishlist/toggle", { productId }).catch(() => undefined);
      return { ok: true };
    },
    [isAuthenticated, permissions.isSuspended, requireAuthRedirectUrl]
  );

  const toggleFollowShop = useCallback(
    async (
      shopId: string,
      returnTo = "/explore?tab=shops"
    ): Promise<GuardedActionResult> => {
      if (!isAuthenticated) {
        const redirectUrl = requireAuthRedirectUrl(returnTo, {
          type: "follow",
          shopId,
        });
        return { ok: false, requiresAuth: true, redirectUrl };
      }
      if (permissions.isSuspended) {
        return { ok: false, error: "Account suspended" };
      }

      setFollowedShops((prev) => {
        const following = prev.includes(shopId);
        setShops((currShops) =>
          currShops.map((shop) =>
            shop.id === shopId
              ? {
                ...shop,
                followersCount: shop.followersCount + (following ? -1 : 1),
              }
              : shop
          )
        );
        return following
          ? prev.filter((id) => id !== shopId)
          : [...prev, shopId];
      });
      await api.post("/shops/follow-toggle", { shopId }).catch(() => undefined);
      return { ok: true };
    },
    [isAuthenticated, permissions.isSuspended, requireAuthRedirectUrl]
  );

  const setBuilderStep = useCallback((step: BuilderDraft["step"]) => {
    setBuilderDraft((prev) => ({ ...prev, step }));
  }, []);

  const selectBuilderShop = useCallback(
    (shopId: string) => {
      setBuilderDraft((prev) => {
        if (prev.shopId === shopId) return prev;
        const shopItems = builderItems.filter(
          (item) =>
            item.shopId === shopId &&
            item.isAvailable !== false &&
            (item.stockQuantity ?? 1) > 0
        );
        return {
          ...prev,
          shopId,
          items: shopItems.slice(0, 1),
        };
      });
    },
    [builderItems]
  );

  const selectBuilderSize = useCallback((sizeId: BuilderBoxSize["id"]) => {
    const size = BUILDER_BOX_SIZES.find((s) => s.id === sizeId);
    setBuilderDraft((prev) => ({
      ...prev,
      sizeId,
      items: size ? prev.items.slice(0, size.maxItems) : prev.items,
    }));
  }, []);

  const toggleBuilderItem = useCallback(
    (item: BuilderItem): { added: boolean; limitReached?: boolean } => {
      let result: { added: boolean; limitReached?: boolean } = { added: false };
      setBuilderDraft((prev) => {
        const exists = prev.items.some((entry) => entry.id === item.id);
        if (exists) {
          result = { added: false };
          return {
            ...prev,
            items: prev.items.filter((entry) => entry.id !== item.id),
          };
        }
        const size =
          BUILDER_BOX_SIZES.find((s) => s.id === prev.sizeId) ??
          BUILDER_BOX_SIZES[1];
        if (prev.items.length >= size.maxItems) {
          result = { added: false, limitReached: true };
          return prev;
        }
        result = { added: true };
        return {
          ...prev,
          items: [...prev.items, item],
        };
      });
      return result;
    },
    []
  );

  const updateBuilderPersonalization = useCallback(
    (updates: Partial<Pick<BuilderDraft, "ribbonColor" | "cardMessage">>) => {
      setBuilderDraft((prev) => ({ ...prev, ...updates }));
    },
    []
  );

  const addCustomBoxToCart = useCallback(
    async (returnTo = "/cart"): Promise<GuardedActionResult> => {
      const shop =
        shops.find((s) => s.id === builderDraft.shopId) ?? shops[0];
      const size =
        BUILDER_BOX_SIZES.find((s) => s.id === builderDraft.sizeId) ??
        BUILDER_BOX_SIZES[1];
      const itemsTotal = builderDraft.items.reduce(
        (sum, item) => sum + item.price,
        0
      );
      const total = itemsTotal + size.price;
      const config: CustomBoxConfig = {
        id: `custom-${Date.now()}`,
        shopId: shop.id,
        shopName: shop.name,
        sizeId: size.id,
        items: builderDraft.items,
        ribbonColor: builderDraft.ribbonColor,
        cardMessage: builderDraft.cardMessage,
        createdAt: "Just now",
      };

      return addToCart(
        {
          kind: "custom-box",
          title: `Custom box · ${shop.name}`,
          subtitle: `${size.shortLabel} box · ${builderDraft.items.length} items · ${builderDraft.ribbonColor} ribbon`,
          shopId: shop.id,
          shopName: shop.name,
          price: total,
          quantity: 1,
          image:
            builderDraft.items[0]?.image ??
            "/images/products/birthday-surprise-pink.jpg",
          pastelBg: shop.pastelBg,
          cardMessage: builderDraft.cardMessage,
          customBox: config,
        },
        returnTo
      );
    },
    [addToCart, builderDraft, shops]
  );

  const saveCustomBox = useCallback(
    async (returnTo = "/build"): Promise<GuardedActionResult> => {
      if (!isAuthenticated) {
        const redirectUrl = requireAuthRedirectUrl(returnTo);
        return { ok: false, requiresAuth: true, redirectUrl };
      }
      const shop =
        shops.find((s) => s.id === builderDraft.shopId) ?? shops[0];
      try {
        const res = await api.post<{ customBox: CustomBoxConfig }>(
          "/custom-boxes",
          {
            shopId: shop.id,
            shopName: shop.name,
            sizeId: builderDraft.sizeId,
            itemIds: builderDraft.items.map((i) => i.id),
            ribbonColor: builderDraft.ribbonColor,
            cardMessage: builderDraft.cardMessage,
          }
        );
        if (res.customBox) {
          setSavedBoxes((prev) => [
            {
              ...res.customBox,
              items: builderDraft.items,
            },
            ...prev,
          ]);
        }
        return { ok: true };
      } catch (err) {
        return {
          ok: false,
          error:
            err instanceof Error ? err.message : "Could not save custom box",
        };
      }
    },
    [builderDraft, isAuthenticated, requireAuthRedirectUrl, shops]
  );

  const resetBuilderDraft = useCallback(() => {
    setBuilderDraft(INITIAL_BUILDER_DRAFT);
  }, []);

  const markConversationRead = useCallback(
    (conversationId: string) => {
      setConversations((prev) =>
        prev.map((conv) =>
          conv.id === conversationId ? { ...conv, unreadCount: 0 } : conv
        )
      );
      if (isAuthenticated) {
        api
          .patch(
            `/chat/conversations/${encodeURIComponent(conversationId)}/read`,
            {}
          )
          .catch(() => undefined);
      }
    },
    [isAuthenticated]
  );

  const sendMessage = useCallback(
    (conversationId: string, text: string) => {
      if (!text.trim() || !isAuthenticated) return;
      const tempId = `m-${Date.now()}`;
      setConversations((prev) =>
        prev.map((conv) =>
          conv.id === conversationId
            ? {
              ...conv,
              lastMessage: text.trim(),
              lastTime: "Just now",
              unreadCount: 0,
              messages: [
                ...conv.messages,
                {
                  id: tempId,
                  sender: "buyer",
                  text: text.trim(),
                  timestamp: "Now",
                },
              ],
            }
            : conv
        )
      );
      api
        .post(
          `/chat/conversations/${encodeURIComponent(conversationId)}/messages`,
          {
            text: text.trim(),
          }
        )
        .catch(() => undefined);
    },
    [isAuthenticated]
  );

  const openOrCreateShopChat = useCallback(
    async (
      shopId: string,
      subject?: string,
      returnTo = "/chat"
    ): Promise<{
      conversationId: string | null;
      requiresAuth?: boolean;
      redirectUrl?: string;
    }> => {
      if (!isAuthenticated) {
        const redirectUrl = requireAuthRedirectUrl(returnTo, {
          type: "chat",
          shopId,
          subject,
        });
        return { conversationId: null, requiresAuth: true, redirectUrl };
      }
      const existing = conversations.find((c) => c.shopId === shopId);
      if (existing) return { conversationId: existing.id };

      try {
        const res = await api.post<{ conversation: Conversation }>(
          "/chat/conversations",
          { shopId, subject }
        );
        if (res.conversation) {
          setConversations((prev) => [res.conversation, ...prev]);
          return { conversationId: res.conversation.id };
        }
        return { conversationId: null };
      } catch {
        return { conversationId: null };
      }
    },
    [conversations, isAuthenticated, requireAuthRedirectUrl]
  );

  const markStoryViewed = useCallback((storyId: string) => {
    setStories((prev) => {
      const target = prev.find((story) => story.id === storyId);
      if (!target || target.viewed) return prev;
      return prev.map((story) =>
        story.id === storyId ? { ...story, viewed: true } : story
      );
    });
    if (!viewedStoryIdsRef.current.has(storyId)) {
      viewedStoryIdsRef.current.add(storyId);
      api
        .post(`/stories/${encodeURIComponent(storyId)}/viewed`, {})
        .catch(() => undefined);
    }
  }, []);

  const placeOrder = useCallback(
    async ({
      customerName,
      district,
      deliveryAddress,
      paymentMethod,
    }: {
      customerName: string;
      phone: string;
      district: District;
      deliveryAddress: string;
      paymentMethod: PaymentMethod;
    }): Promise<{ ok: boolean; order?: Order; error?: string }> => {
      if (!isAuthenticated) {
        return { ok: false, error: "Please sign in to place your order." };
      }
      if (permissions.isSuspended) {
        return {
          ok: false,
          error: "Suspended accounts cannot place orders.",
        };
      }
      const first = cart[0];
      const subtotal = cart.reduce(
        (sum, item) => sum + item.price * item.quantity,
        0
      );
      const deliveryFee = district === "Colombo" ? 300 : 350;

      try {
        const res = await api.post<{ order: Order }>("/orders", {
          title:
            cart.length > 1
              ? `${first?.title ?? "Gift order"} + ${cart.length - 1} more`
              : first?.title ?? "Gift Box Order",
          shopId: first?.shopId ?? shops[0]?.id ?? "shop-bloombox",
          customerName,
          district,
          deliveryAddress,
          paymentMethod,
          subtotal,
          deliveryFee,
          image: first?.image ?? "/images/products/birthday-surprise-pink.jpg",
          pastelBg: first?.pastelBg ?? "#F9CAD4",
        });

        setOrders((prev) => [res.order, ...prev]);
        setCart([]);
        return { ok: true, order: res.order };
      } catch (err) {
        return {
          ok: false,
          error: err instanceof Error ? err.message : "Could not place order",
        };
      }
    },
    [cart, isAuthenticated, permissions.isSuspended, shops]
  );

  const addSavedAddress = useCallback(
    async (address: Omit<SavedAddress, "id">): Promise<boolean> => {
      if (!isAuthenticated) return false;
      try {
        const res = await api.post<{ address: SavedAddress }>(
          "/addresses",
          address
        );
        if (res.address) {
          setSavedAddresses((prev) => {
            const base = address.isDefault
              ? prev.map((a) => ({ ...a, isDefault: false }))
              : prev;
            return [res.address, ...base];
          });
        }
        return true;
      } catch {
        return false;
      }
    },
    [isAuthenticated]
  );

  const setDefaultAddress = useCallback(
    async (id: string) => {
      if (!isAuthenticated) return;
      setSavedAddresses((prev) =>
        prev.map((addr) => ({ ...addr, isDefault: addr.id === id }))
      );
      await api
        .patch(`/addresses/${encodeURIComponent(id)}/default`, {})
        .catch(() => undefined);
    },
    [isAuthenticated]
  );

  // --- SELLER ACTIONS ---
  const updateSellerShop = useCallback(
    async (
      updates: Partial<
        Pick<
          Shop,
          "name" | "tagline" | "district" | "deliveryFee" | "codAvailable"
        >
      >
    ): Promise<AuthActionResult> => {
      try {
        const res = await api.patch<{ shop: Shop }>("/seller/shop", updates);
        setOwnedShop(res.shop);
        await refreshSellerOverview();
        void loadBootstrap();
        return { ok: true };
      } catch (err) {
        return {
          ok: false,
          error: err instanceof Error ? err.message : "Could not update shop",
        };
      }
    },
    [loadBootstrap, refreshSellerOverview]
  );

  const addSellerProduct = useCallback(
    async (payload: {
      title: string;
      type?: "box" | "item";
      price: number;
      summary: string;
      description: string;
      categories: string[];
      image: string;
      gallery: string[];
      pastelBg: string;
      deliveryFee?: number;
      codAvailable?: boolean;
      stockQuantity?: number;
      isAvailable?: boolean;
      builderCategory?: BuilderCategory | null;
      variants?: ProductVariant[];
    }): Promise<AuthActionResult> => {
      try {
        await api.post<{ product: Product }>("/seller/products", payload);
        await Promise.all([refreshSellerOverview(), loadBootstrap()]);
        return { ok: true };
      } catch (err) {
        return {
          ok: false,
          error: err instanceof Error ? err.message : "Could not add product",
        };
      }
    },
    [loadBootstrap, refreshSellerOverview]
  );

  const updateSellerProduct = useCallback(
    async (
      productId: string,
      updates: Partial<{
        title: string;
        type: "box" | "item";
        price: number;
        summary: string;
        description: string;
        categories: string[];
        image: string;
        gallery: string[];
        pastelBg: string;
        deliveryFee: number;
        codAvailable: boolean;
        stockQuantity: number;
        isAvailable: boolean;
        builderCategory: BuilderCategory | null;
        variants: ProductVariant[] | null;
      }>
    ): Promise<AuthActionResult> => {
      try {
        await api.patch(
          `/seller/products/${encodeURIComponent(productId)}`,
          updates
        );
        await Promise.all([refreshSellerOverview(), loadBootstrap()]);
        return { ok: true };
      } catch (err) {
        return {
          ok: false,
          error:
            err instanceof Error ? err.message : "Could not update product",
        };
      }
    },
    [loadBootstrap, refreshSellerOverview]
  );

  const deleteSellerProduct = useCallback(
    async (productId: string): Promise<AuthActionResult> => {
      try {
        await api.delete(`/seller/products/${encodeURIComponent(productId)}`);
        await refreshSellerOverview();
        void loadBootstrap();
        return { ok: true };
      } catch (err) {
        return {
          ok: false,
          error:
            err instanceof Error ? err.message : "Could not delete product",
        };
      }
    },
    [loadBootstrap, refreshSellerOverview]
  );

  const updateOrderStatus = useCallback(
    async (orderId: string, status: OrderStatus): Promise<AuthActionResult> => {
      try {
        await api.patch(
          `/seller/orders/${encodeURIComponent(orderId)}/status`,
          { status }
        );
        await refreshSellerOverview();
        return { ok: true };
      } catch (err) {
        return {
          ok: false,
          error:
            err instanceof Error
              ? err.message
              : "Could not update order status",
        };
      }
    },
    [refreshSellerOverview]
  );

  const publishSellerStory = useCallback(
    async (payload: {
      caption: string;
      image: string;
      ctaLabel?: string;
      ctaHref?: string;
    }): Promise<AuthActionResult> => {
      try {
        await api.post("/seller/stories/slides", payload);
        await refreshSellerOverview();
        void loadBootstrap();
        return { ok: true };
      } catch (err) {
        return {
          ok: false,
          error:
            err instanceof Error ? err.message : "Could not publish story",
        };
      }
    },
    [loadBootstrap, refreshSellerOverview]
  );

  // --- ADMIN ACTIONS ---
  const updateSellerApplication = useCallback(
    async (
      applicationId: string,
      status: SellerApplicationStatus,
      rejectionReason?: string
    ): Promise<AuthActionResult> => {
      try {
        await api.patch(
          `/admin/applications/${encodeURIComponent(applicationId)}`,
          { status, rejectionReason }
        );
        await refreshAdminOverview();
        void loadBootstrap();
        return { ok: true };
      } catch (err) {
        return {
          ok: false,
          error:
            err instanceof Error
              ? err.message
              : "Could not update seller application",
        };
      }
    },
    [loadBootstrap, refreshAdminOverview]
  );

  const updateUserAccountStatus = useCallback(
    async (
      userId: string,
      status: Extract<AccountStatus, "ACTIVE" | "SUSPENDED">
    ): Promise<AuthActionResult> => {
      try {
        await api.patch(`/admin/users/${encodeURIComponent(userId)}/status`, {
          status,
        });
        await refreshAdminOverview();
        return { ok: true };
      } catch (err) {
        return {
          ok: false,
          error:
            err instanceof Error ? err.message : "Could not update user status",
        };
      }
    },
    [refreshAdminOverview]
  );

  const toggleShopVerified = useCallback(
    async (shopId: string): Promise<AuthActionResult> => {
      try {
        await api.patch(
          `/admin/shops/${encodeURIComponent(shopId)}/verify`,
          {}
        );
        await refreshAdminOverview();
        void loadBootstrap();
        return { ok: true };
      } catch (err) {
        return {
          ok: false,
          error: err instanceof Error ? err.message : "Could not verify shop",
        };
      }
    },
    [loadBootstrap, refreshAdminOverview]
  );

  const toggleShopStatus = useCallback(
    async (
      shopId: string,
      status: Extract<AccountStatus, "ACTIVE" | "SUSPENDED">
    ): Promise<AuthActionResult> => {
      try {
        await api.patch(`/admin/shops/${encodeURIComponent(shopId)}/status`, {
          status,
        });
        await refreshAdminOverview();
        void loadBootstrap();
        return { ok: true };
      } catch (err) {
        return {
          ok: false,
          error:
            err instanceof Error ? err.message : "Could not update shop status",
        };
      }
    },
    [loadBootstrap, refreshAdminOverview]
  );

  const adminRemoveProduct = useCallback(
    async (productId: string): Promise<AuthActionResult> => {
      try {
        await api.delete(`/admin/products/${encodeURIComponent(productId)}`);
        await refreshAdminOverview();
        void loadBootstrap();
        return { ok: true };
      } catch (err) {
        return {
          ok: false,
          error:
            err instanceof Error ? err.message : "Could not remove product",
        };
      }
    },
    [loadBootstrap, refreshAdminOverview]
  );

  const adminRemoveReview = useCallback(
    async (reviewId: string): Promise<AuthActionResult> => {
      try {
        await api.delete(`/admin/reviews/${encodeURIComponent(reviewId)}`);
        await refreshAdminOverview();
        void loadBootstrap();
        return { ok: true };
      } catch (err) {
        return {
          ok: false,
          error: err instanceof Error ? err.message : "Could not remove review",
        };
      }
    },
    [loadBootstrap, refreshAdminOverview]
  );

  const value = useMemo<GiftStoreContextValue>(
    () => ({
      authLoading,
      authError,
      user,
      permissions,
      isAuthenticated,
      apiConnected,
      ownedShop,
      latestSellerApplication,
      sellerApplicationError,
      sellerOverview,
      sellerLoading,
      sellerError,
      adminOverview,
      adminApplications,
      adminLoading,
      adminError,
      products,
      shops,
      builderItems,
      cart,
      cartCount,
      cartSubtotal,
      wishlist,
      followedShops,
      conversations,
      unreadMessagesCount,
      orders,
      stories,
      savedAddresses,
      savedBoxes,
      builderDraft,
      clearAuthError,
      clearSellerApplicationError,
      refreshAccount,
      refreshSellerOverview,
      refreshAdminOverview,
      refreshAdminApplications,
      requireAuthRedirectUrl,
      loginWithEmailPassword,
      sendEmailOtp,
      verifyEmailOtp,
      sendPasswordResetEmail,
      updatePassword,
      signupAccount,
      loginWithGoogle,
      finalizeAuthenticatedRedirect,
      submitSellerApplication,
      continueAsGuest,
      logout,
      setLanguage,
      addToCart,
      updateCartQuantity,
      removeFromCart,
      clearCart,
      toggleWishlist,
      toggleFollowShop,
      setBuilderStep,
      selectBuilderShop,
      selectBuilderSize,
      toggleBuilderItem,
      updateBuilderPersonalization,
      addCustomBoxToCart,
      saveCustomBox,
      resetBuilderDraft,
      sendMessage,
      markConversationRead,
      openOrCreateShopChat,
      markStoryViewed,
      placeOrder,
      addSavedAddress,
      setDefaultAddress,
      updateSellerShop,
      addSellerProduct,
      updateSellerProduct,
      deleteSellerProduct,
      updateOrderStatus,
      publishSellerStory,
      updateSellerApplication,
      updateUserAccountStatus,
      toggleShopVerified,
      toggleShopStatus,
      adminRemoveProduct,
      adminRemoveReview,
    }),
    [
      addCustomBoxToCart,
      addSavedAddress,
      addSellerProduct,
      addToCart,
      adminApplications,
      adminError,
      adminLoading,
      adminOverview,
      adminRemoveProduct,
      adminRemoveReview,
      apiConnected,
      authError,
      authLoading,
      builderDraft,
      builderItems,
      cart,
      cartCount,
      cartSubtotal,
      clearAuthError,
      clearCart,
      clearSellerApplicationError,
      continueAsGuest,
      conversations,
      deleteSellerProduct,
      finalizeAuthenticatedRedirect,
      followedShops,
      isAuthenticated,
      latestSellerApplication,
      loginWithEmailPassword,
      loginWithGoogle,
      logout,
      markConversationRead,
      markStoryViewed,
      openOrCreateShopChat,
      orders,
      ownedShop,
      permissions,
      placeOrder,
      products,
      publishSellerStory,
      refreshAccount,
      refreshAdminApplications,
      refreshAdminOverview,
      refreshSellerOverview,
      removeFromCart,
      requireAuthRedirectUrl,
      resetBuilderDraft,
      saveCustomBox,
      savedAddresses,
      savedBoxes,
      selectBuilderShop,
      selectBuilderSize,
      sellerApplicationError,
      sellerError,
      sellerLoading,
      sellerOverview,
      sendEmailOtp,
      sendMessage,
      sendPasswordResetEmail,
      setBuilderStep,
      setDefaultAddress,
      setLanguage,
      shops,
      signupAccount,
      stories,
      submitSellerApplication,
      toggleBuilderItem,
      toggleFollowShop,
      toggleShopStatus,
      toggleShopVerified,
      toggleWishlist,
      unreadMessagesCount,
      updateBuilderPersonalization,
      updateCartQuantity,
      updateOrderStatus,
      updatePassword,
      updateSellerApplication,
      updateSellerProduct,
      updateSellerShop,
      updateUserAccountStatus,
      user,
      verifyEmailOtp,
      wishlist,
    ]
  );

  return (
    <GiftStoreContext.Provider value={value}>
      {children}
    </GiftStoreContext.Provider>
  );
}

export function useGiftStore() {
  const ctx = useContext(GiftStoreContext);
  if (!ctx) {
    throw new Error("useGiftStore must be used inside GiftStoreProvider");
  }
  return ctx;
}
