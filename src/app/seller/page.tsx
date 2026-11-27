"use client";

import React, {
  Suspense,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
} from "react";
import Link from "next/link";
import { GiftImage } from "@/components/shared/GiftImage";
import { useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Eye,
  EyeOff,
  ImagePlus,
  Loader2,
  Package,
  Pencil,
  Plus,
  RefreshCw,
  Settings,
  Sparkles,
  Store,
  Trash2,
  X,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import {
  PENDING_SELLER_APP_STORAGE_KEY,
  type SellerApplicationInput,
  useGiftStore,
} from "@/context/GiftStoreContext";
import { DISTRICTS, formatRs } from "@/data/mockData";
import { uploadImageToCloudinary } from "@/lib/api";
import { isValidSriLankaPhone, normalizeSriLankaPhoneDigits } from "@/lib/phone";
import { AppShell } from "@/components/shared/AppShell";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import type {
  BuilderCategory,
  CategorySlug,
  District,
  OrderStatus,
  Product,
  ProductVariant,
} from "@/types";

type SellerTab = "overview" | "orders" | "catalog" | "stories" | "shop";
type CatalogFilter = "all" | "box" | "item" | "attention";

const OCCASION_OPTIONS: CategorySlug[] = [
  "Birthday",
  "Anniversary",
  "Valentine",
  "Kids",
  "Wedding",
];

const BUILDER_CATEGORY_OPTIONS: BuilderCategory[] = [
  "Chocolates",
  "Toys",
  "Watches",
  "Cards",
];

const STUDIO_IMAGES = [
  {
    label: "Birthday Pink Box",
    src: "/images/products/birthday-surprise-pink.jpg",
    pastel: "#F9CAD4",
  },
  {
    label: "Choco Love Hamper",
    src: "/images/products/choco-love-hamper.jpg",
    pastel: "#FBE3B5",
  },
  {
    label: "Anniversary Set",
    src: "/images/products/anniversary-set.jpg",
    pastel: "#D9E8D5",
  },
  {
    label: "Ceylon Tea Hamper",
    src: "/images/products/ceylon-tea-hamper.jpg",
    pastel: "#F3CFC2",
  },
];

const SHOP_CATEGORIES = [
  "Birthday Boxes",
  "Chocolates & Sweets",
  "Artisan Keepsakes",
  "Self-Care Hampers",
  "Wedding Favors",
  "Kids Gift Boxes",
];

const subscribePendingDraft = (onStoreChange: () => void) => {
  if (typeof window === "undefined") return () => {};
  window.addEventListener("storage", onStoreChange);
  return () => window.removeEventListener("storage", onStoreChange);
};

const getPendingDraftSnapshot = () =>
  typeof window !== "undefined"
    ? window.localStorage.getItem(PENDING_SELLER_APP_STORAGE_KEY)
    : null;

function SellerDashboardContent() {
  const searchParams = useSearchParams();
  const {
    authLoading,
    user,
    isAuthenticated,
    permissions,
    latestSellerApplication,
    sellerApplicationError,
    clearSellerApplicationError,
    sellerOverview,
    sellerLoading,
    sellerError,
    refreshAccount,
    refreshSellerOverview,
    submitSellerApplication,
    updateSellerShop,
    addSellerProduct,
    updateSellerProduct,
    deleteSellerProduct,
    updateOrderStatus,
    publishSellerStory,
    logout,
  } = useGiftStore();

  const initialTab = (searchParams.get("tab") as SellerTab | null) ?? "overview";
  const [activeTab, setActiveTab] = useState<SellerTab>(initialTab);
  const [addOpen, setAddOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [refreshingStatus, setRefreshingStatus] = useState(false);

  const pendingDraftRaw = useSyncExternalStore(
    subscribePendingDraft,
    getPendingDraftSnapshot,
    () => null
  );
  const pendingDraft = useMemo(() => {
    if (!pendingDraftRaw) return null;
    try {
      const parsed = JSON.parse(pendingDraftRaw) as Partial<SellerApplicationInput>;
      return parsed && typeof parsed === "object" ? parsed : null;
    } catch {
      return null;
    }
  }, [pendingDraftRaw]);

  // Seller Application inline form (nullable drafts inherit preserved signup draft until edited)
  const [appShopNameDraft, setAppShopNameDraft] = useState<string | null>(null);
  const [appDescriptionDraft, setAppDescriptionDraft] = useState<string | null>(
    null
  );
  const [appDistrictDraft, setAppDistrictDraft] = useState<District | null>(null);
  const [appAddressDraft, setAppAddressDraft] = useState<string | null>(null);
  const [appContactDraft, setAppContactDraft] = useState<string | null>(null);
  const [appPhoneDraft, setAppPhoneDraft] = useState<string | null>(null);
  const [appCategoryDraft, setAppCategoryDraft] = useState<string | null>(null);
  const [appBusinessRegNoDraft, setAppBusinessRegNoDraft] = useState<
    string | null
  >(null);
  const [appShopLogoDraft, setAppShopLogoDraft] = useState<string | null>(null);
  const [appFormError, setAppFormError] = useState("");
  const [submittingApp, setSubmittingApp] = useState(false);

  const canUsePendingDraft =
    isAuthenticated &&
    user.role === "CUSTOMER" &&
    latestSellerApplication?.status !== "PENDING";
  const hydratedDraft = canUsePendingDraft ? pendingDraft : null;

  const appShopName = appShopNameDraft ?? hydratedDraft?.shopName ?? "";
  const appDescription =
    appDescriptionDraft ?? hydratedDraft?.shopDescription ?? "";
  const appDistrict =
    appDistrictDraft ??
    (hydratedDraft?.district && DISTRICTS.includes(hydratedDraft.district)
      ? hydratedDraft.district
      : "Colombo");
  const appAddress = appAddressDraft ?? hydratedDraft?.shopAddress ?? "";
  const appContact = appContactDraft ?? hydratedDraft?.businessContact ?? "";
  const appPhone = appPhoneDraft ?? hydratedDraft?.phone ?? user.phone ?? "";
  const appCategory =
    appCategoryDraft ??
    (hydratedDraft?.category && SHOP_CATEGORIES.includes(hydratedDraft.category)
      ? hydratedDraft.category
      : SHOP_CATEGORIES[0]);
  const appBusinessRegNo =
    appBusinessRegNoDraft ?? hydratedDraft?.businessRegNo ?? "";
  const appShopLogo = appShopLogoDraft ?? hydratedDraft?.shopLogo ?? "";
  const appAdditionalInfo = hydratedDraft?.additionalInfo ?? "";
  const hydratedDraftNotice = Boolean(hydratedDraft);

  // New / Edit Product Form
  const [title, setTitle] = useState("");
  const [productType, setProductType] = useState<"box" | "item">("box");
  const [builderCategory, setBuilderCategory] =
    useState<BuilderCategory>("Chocolates");
  const [price, setPrice] = useState("3900");
  const [stockQuantity, setStockQuantity] = useState("15");
  const [selectedCategories, setSelectedCategories] = useState<CategorySlug[]>([
    "Birthday",
  ]);
  const [summary, setSummary] = useState("Includes ribbon box, treat & card");
  const [description, setDescription] = useState("");
  const [isAvailable, setIsAvailable] = useState(true);
  const [codAvailableNew, setCodAvailableNew] = useState(true);
  const [variants, setVariants] = useState<ProductVariant[]>([]);
  const [selectedPhotoIdx, setSelectedPhotoIdx] = useState(0);
  const [uploadedProductUrl, setUploadedProductUrl] = useState<string | null>(
    null
  );
  const [uploadingProductImg, setUploadingProductImg] = useState(false);
  const [savingNewProduct, setSavingNewProduct] = useState(false);

  // Edit product state
  const [editTitle, setEditTitle] = useState("");
  const [editType, setEditType] = useState<"box" | "item">("box");
  const [editBuilderCategory, setEditBuilderCategory] =
    useState<BuilderCategory>("Chocolates");
  const [editPrice, setEditPrice] = useState("");
  const [editStockQuantity, setEditStockQuantity] = useState("15");
  const [editCategories, setEditCategories] = useState<CategorySlug[]>([
    "Birthday",
  ]);
  const [editSummary, setEditSummary] = useState("");
  const [editDescription, setEditDescription] = useState("");
  const [editIsAvailable, setEditIsAvailable] = useState(true);
  const [editCodAvailable, setEditCodAvailable] = useState(true);
  const [editImage, setEditImage] = useState("");
  const [uploadingEditImg, setUploadingEditImg] = useState(false);
  const [editVariants, setEditVariants] = useState<ProductVariant[]>([]);
  const [savingEditProduct, setSavingEditProduct] = useState(false);

  // Catalog filter, toggle & delete state
  const [catalogFilter, setCatalogFilter] = useState<CatalogFilter>("all");
  const [togglingProductId, setTogglingProductId] = useState<string | null>(
    null
  );
  const [confirmDeleteProduct, setConfirmDeleteProduct] =
    useState<Product | null>(null);
  const [deletingProductId, setDeletingProductId] = useState<string | null>(
    null
  );

  // Story Composer
  const [storyCaption, setStoryCaption] = useState("");
  const [storyPhotoIdx, setStoryPhotoIdx] = useState(0);
  const [uploadedStoryUrl, setUploadedStoryUrl] = useState<string | null>(null);
  const [uploadingStoryImg, setUploadingStoryImg] = useState(false);

  // Shop Settings Form (null = inherit live activeShop value until edited)
  const [shopNameDraft, setShopNameDraft] = useState<string | null>(null);
  const [shopTaglineDraft, setShopTaglineDraft] = useState<string | null>(null);
  const [shopDistrictDraft, setShopDistrictDraft] = useState<District | null>(
    null
  );
  const [shopFeeDraft, setShopFeeDraft] = useState<string | null>(null);
  const [shopCodDraft, setShopCodDraft] = useState<boolean | null>(null);

  useEffect(() => {
    if (isAuthenticated && user.role === "SELLER" && user.status === "ACTIVE") {
      refreshSellerOverview();
    }
  }, [isAuthenticated, refreshSellerOverview, user.role, user.status]);

  if (authLoading) {
    return (
      <AppShell showMobileBottomNav>
        <div className="mx-auto max-w-[1200px] px-4 py-12 text-center text-sm text-muted-foreground">
          Checking your GiftLK seller permissions...
        </div>
      </AppShell>
    );
  }

  if (!isAuthenticated) {
    return (
      <AppShell showMobileBottomNav>
        <div className="mx-auto max-w-md px-4 py-12">
          <div className="rounded-3xl border border-border bg-card p-8 text-center">
            <Store className="mx-auto size-10 text-primary" aria-hidden="true" />
            <h1 className="mt-4 text-xl font-extrabold text-foreground">
              Sign in to access Seller Studio
            </h1>
            <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
              Approved sellers manage products, orders, and shop stories here.
              New shops require Admin verification before going live.
            </p>
            <div className="mt-6 flex flex-col gap-2.5">
              <Link
                href="/auth/login?redirect=%2Fseller"
                className="inline-flex min-h-11 items-center justify-center rounded-full bg-primary px-6 text-sm font-semibold text-primary-foreground"
              >
                Log in
              </Link>
              <Link
                href="/auth/signup?role=seller"
                className="inline-flex min-h-11 items-center justify-center rounded-full border border-primary bg-card px-6 text-sm font-semibold text-primary"
              >
                Apply to open a shop
              </Link>
            </div>
          </div>
        </div>
      </AppShell>
    );
  }

  if (permissions.isSuspended || user.status === "SUSPENDED") {
    return (
      <AppShell showMobileBottomNav>
        <div className="mx-auto max-w-md px-4 py-12">
          <div className="rounded-3xl border border-primary/30 bg-card p-8 text-center">
            <XCircle className="mx-auto size-10 text-primary" aria-hidden="true" />
            <h1 className="mt-4 text-xl font-extrabold text-foreground">
              Account suspended
            </h1>
            <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
              Your GiftLK account has been suspended by an administrator. Seller
              features and storefront listings are currently disabled.
            </p>
            <button
              type="button"
              onClick={() => logout()}
              className="mt-6 inline-flex min-h-11 w-full items-center justify-center rounded-full border border-border bg-background px-6 text-sm font-semibold text-foreground"
            >
              Sign out
            </button>
          </div>
        </div>
      </AppShell>
    );
  }

  if (user.role === "ADMIN") {
    return (
      <AppShell showMobileBottomNav>
        <div className="mx-auto max-w-md px-4 py-12">
          <div className="rounded-3xl border border-border bg-card p-8 text-center">
            <Store className="mx-auto size-10 text-primary" aria-hidden="true" />
            <h1 className="mt-4 text-xl font-extrabold text-foreground">
              Admin account active
            </h1>
            <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
              You are signed in as a platform Administrator. Manage seller
              approvals, shops, users, and catalog moderation in the Admin
              Console.
            </p>
            <Link
              href="/admin"
              className="mt-6 inline-flex min-h-11 w-full items-center justify-center rounded-full bg-primary px-6 text-sm font-semibold text-primary-foreground"
            >
              Open Admin Console
            </Link>
          </div>
        </div>
      </AppShell>
    );
  }

  // CUSTOMER role: check pending / rejected / unapplied seller application state
  if (user.role !== "SELLER") {
    const handleApplySubmit = async (e: React.FormEvent<HTMLFormElement>) => {
      e.preventDefault();
      setAppFormError("");
      const cleanPhoneRaw = appPhone.trim();
      const cleanContact = (appContact.trim() || cleanPhoneRaw).trim();
      if (
        appShopName.trim().length < 2 ||
        appDescription.trim().length < 5 ||
        appAddress.trim().length < 3
      ) {
        const msg =
          "Complete shop name (min 2 chars), description (min 5 chars), and shop address.";
        setAppFormError(msg);
        toast.error(msg);
        return;
      }
      if (!isValidSriLankaPhone(cleanPhoneRaw)) {
        const msg =
          "Please enter a valid 9-digit Sri Lankan mobile number (e.g. 77 123 4567).";
        setAppFormError(msg);
        toast.error(msg);
        return;
      }
      const normalizedPhone =
        normalizeSriLankaPhoneDigits(cleanPhoneRaw) || cleanPhoneRaw;
      if (cleanContact.length < 5) {
        const msg = "Please enter valid business contact details (min 5 chars).";
        setAppFormError(msg);
        toast.error(msg);
        return;
      }
      if (appShopLogo.trim()) {
        try {
          const parsedLogo = new URL(appShopLogo.trim());
          if (parsedLogo.protocol !== "http:" && parsedLogo.protocol !== "https:") {
            throw new Error("Invalid protocol");
          }
        } catch {
          const msg =
            "Shop logo URL must start with http:// or https:// (or leave it blank).";
          setAppFormError(msg);
          toast.error(msg);
          return;
        }
      }

      setSubmittingApp(true);
      const res = await submitSellerApplication({
        shopName: appShopName.trim(),
        shopDescription: appDescription.trim(),
        ownerName: user.name,
        district: appDistrict,
        shopAddress: appAddress.trim(),
        businessContact: cleanContact,
        businessRegNo: appBusinessRegNo.trim() || undefined,
        shopLogo: appShopLogo.trim() || undefined,
        additionalInfo: appAdditionalInfo.trim() || undefined,
        phone: normalizedPhone,
        category: appCategory,
      });
      setSubmittingApp(false);
      if (!res.ok) {
        const msg = res.error || "Could not submit application.";
        setAppFormError(msg);
        toast.error(msg);
        return;
      }
      clearSellerApplicationError();
      toast.success("Seller application submitted for Admin review!");
    };

    if (latestSellerApplication?.status === "PENDING") {
      return (
        <AppShell showMobileBottomNav>
          <div className="mx-auto max-w-lg px-4 py-10">
            <div className="rounded-3xl border border-border bg-card p-7">
              <div className="flex items-center gap-3">
                <div className="flex size-12 items-center justify-center rounded-full bg-pastel-honey text-foreground">
                  <Clock className="size-6 text-primary" aria-hidden="true" />
                </div>
                <div>
                  <span className="rounded-full bg-pastel-honey px-2.5 py-0.5 text-[11px] font-bold text-foreground">
                    PENDING ADMIN APPROVAL
                  </span>
                  <h1 className="mt-1 text-xl font-extrabold text-foreground">
                    Seller application under review
                  </h1>
                </div>
              </div>

              <p className="mt-4 text-sm leading-relaxed text-muted-foreground">
                Your application for{" "}
                <strong className="text-foreground">
                  {latestSellerApplication.shopName}
                </strong>{" "}
                ({latestSellerApplication.district} ·{" "}
                {latestSellerApplication.category}) is queued for review by a
                GiftLK administrator. Seller Studio unlocks automatically once
                approved.
              </p>

              <div className="mt-5 rounded-2xl border border-border bg-background p-4 text-xs">
                <div className="flex justify-between py-1">
                  <span className="text-muted-foreground">Account Role</span>
                  <span className="font-bold text-foreground">{user.role}</span>
                </div>
                <div className="flex justify-between py-1">
                  <span className="text-muted-foreground">Owner</span>
                  <span className="font-semibold text-foreground">
                    {latestSellerApplication.ownerName}
                  </span>
                </div>
                <div className="flex justify-between py-1">
                  <span className="text-muted-foreground">Submitted</span>
                  <span className="font-semibold text-foreground">
                    {latestSellerApplication.submittedAt}
                  </span>
                </div>
              </div>

              <div className="mt-6 flex flex-wrap gap-3">
                <button
                  type="button"
                  disabled={refreshingStatus}
                  onClick={async () => {
                    setRefreshingStatus(true);
                    const res = await refreshAccount();
                    setRefreshingStatus(false);
                    if (res?.user.role === "SELLER") {
                      toast.success("Approved! Welcome to Seller Studio.");
                    } else {
                      toast.info("Still pending Admin approval.");
                    }
                  }}
                  className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-full bg-primary px-5 text-sm font-semibold text-primary-foreground disabled:opacity-60"
                >
                  <RefreshCw
                    className={cn("size-4", refreshingStatus && "animate-spin")}
                    aria-hidden="true"
                  />
                  Refresh status
                </button>
                <Link
                  href="/"
                  className="inline-flex min-h-11 items-center justify-center rounded-full border border-border bg-card px-5 text-sm font-semibold text-foreground"
                >
                  Browse gifts
                </Link>
              </div>
            </div>
          </div>
        </AppShell>
      );
    }

    return (
      <AppShell showMobileBottomNav>
        <div className="mx-auto max-w-lg px-4 py-10">
          <div className="rounded-3xl border border-border bg-card p-7">
            <h1 className="text-2xl font-extrabold tracking-tight text-foreground">
              Open your GiftLK shop
            </h1>
            <p className="mt-1.5 text-sm text-muted-foreground">
              Submit your shop details for Admin verification. While reviewed,
              you can continue shopping as a customer.
            </p>

            {(sellerApplicationError || appFormError) && (
              <div
                role="alert"
                className="mt-4 rounded-2xl border border-primary/40 bg-primary-soft px-4 py-3 text-xs text-primary"
              >
                <p className="font-bold">
                  Could not submit your seller application
                </p>
                <p className="mt-1 text-foreground">
                  {appFormError || sellerApplicationError}
                </p>
                <p className="mt-1 text-muted-foreground">
                  Your shop details have been preserved below — review them and
                  submit again.
                </p>
              </div>
            )}

            {hydratedDraftNotice && !sellerApplicationError && !appFormError && (
              <div className="mt-4 rounded-2xl border border-border bg-pastel-honey/40 px-4 py-3 text-xs text-foreground">
                Your saved seller application details were restored below. Review
                and submit for Admin approval.
              </div>
            )}

            {latestSellerApplication?.status === "REJECTED" && (
              <div className="mt-4 rounded-2xl border border-primary/40 bg-primary-soft px-4 py-3 text-xs text-primary">
                <p className="font-bold">
                  Previous application ({latestSellerApplication.shopName}) was
                  not approved
                </p>
                {latestSellerApplication.rejectionReason && (
                  <p className="mt-1 text-foreground">
                    Reason: {latestSellerApplication.rejectionReason}
                  </p>
                )}
              </div>
            )}

            <form onSubmit={handleApplySubmit} className="mt-5 flex flex-col gap-3.5">
              <div>
                <label
                  htmlFor="apply-shop-name"
                  className="block text-xs font-bold text-foreground"
                >
                  Shop name
                </label>
                <input
                  id="apply-shop-name"
                  type="text"
                  required
                  value={appShopName}
                  onChange={(e) => setAppShopNameDraft(e.target.value)}
                  placeholder="e.g. Serendib Hampers"
                  className="mt-1 h-11 w-full rounded-2xl border border-border bg-background px-4 text-sm"
                />
              </div>

              <div>
                <label
                  htmlFor="apply-shop-desc"
                  className="block text-xs font-bold text-foreground"
                >
                  Shop description
                </label>
                <textarea
                  id="apply-shop-desc"
                  rows={2}
                  required
                  value={appDescription}
                  onChange={(e) => setAppDescriptionDraft(e.target.value)}
                  placeholder="Describe the gifts, hampers, or handcrafted items you offer."
                  className="mt-1 w-full rounded-2xl border border-border bg-background px-4 py-2.5 text-sm"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="apply-district"
                    className="block text-xs font-bold text-foreground"
                  >
                    District
                  </label>
                  <select
                    id="apply-district"
                    value={appDistrict}
                    onChange={(e) => setAppDistrictDraft(e.target.value as District)}
                    className="mt-1 h-11 w-full rounded-2xl border border-border bg-background px-3 text-sm"
                  >
                    {DISTRICTS.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label
                    htmlFor="apply-cat"
                    className="block text-xs font-bold text-foreground"
                  >
                    Category
                  </label>
                  <select
                    id="apply-cat"
                    value={appCategory}
                    onChange={(e) => setAppCategoryDraft(e.target.value)}
                    className="mt-1 h-11 w-full rounded-2xl border border-border bg-background px-3 text-sm"
                  >
                    {SHOP_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label
                  htmlFor="apply-address"
                  className="block text-xs font-bold text-foreground"
                >
                  Shop address
                </label>
                <input
                  id="apply-address"
                  type="text"
                  required
                  value={appAddress}
                  onChange={(e) => setAppAddressDraft(e.target.value)}
                  placeholder="Street, city, postal code"
                  className="mt-1 h-11 w-full rounded-2xl border border-border bg-background px-4 text-sm"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="apply-phone"
                    className="block text-xs font-bold text-foreground"
                  >
                    Mobile (+94)
                  </label>
                  <input
                    id="apply-phone"
                    type="tel"
                    required
                    value={appPhone}
                    onChange={(e) => setAppPhoneDraft(e.target.value)}
                    placeholder="77 123 4567"
                    className="mt-1 h-11 w-full rounded-2xl border border-border bg-background px-4 text-sm"
                  />
                </div>
                <div>
                  <label
                    htmlFor="apply-contact"
                    className="block text-xs font-bold text-foreground"
                  >
                    Business contact details
                  </label>
                  <input
                    id="apply-contact"
                    type="text"
                    required
                    value={appContact}
                    onChange={(e) => setAppContactDraft(e.target.value)}
                    placeholder="Hotline / WhatsApp"
                    className="mt-1 h-11 w-full rounded-2xl border border-border bg-background px-4 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="apply-regno"
                    className="block text-xs font-bold text-foreground"
                  >
                    Business Reg No. (optional)
                  </label>
                  <input
                    id="apply-regno"
                    type="text"
                    value={appBusinessRegNo}
                    onChange={(e) => setAppBusinessRegNoDraft(e.target.value)}
                    placeholder="PV 12345"
                    className="mt-1 h-11 w-full rounded-2xl border border-border bg-background px-4 text-sm"
                  />
                </div>
                <div>
                  <label
                    htmlFor="apply-logo"
                    className="block text-xs font-bold text-foreground"
                  >
                    Shop Logo URL (optional)
                  </label>
                  <input
                    id="apply-logo"
                    type="url"
                    value={appShopLogo}
                    onChange={(e) => setAppShopLogoDraft(e.target.value)}
                    placeholder="https://..."
                    className="mt-1 h-11 w-full rounded-2xl border border-border bg-background px-4 text-sm"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={submittingApp}
                className="mt-2 min-h-11 rounded-full bg-primary px-6 text-sm font-semibold text-primary-foreground disabled:opacity-60"
              >
                {submittingApp
                  ? "Submitting application..."
                  : "Submit seller application"}
              </button>
            </form>
          </div>
        </div>
      </AppShell>
    );
  }

  // APPROVED & ACTIVE SELLER STUDIO
  if (!sellerOverview) {
    return (
      <AppShell showMobileBottomNav>
        <div className="mx-auto max-w-[1200px] px-4 py-12 text-center">
          {sellerError && !sellerLoading ? (
            <div className="mx-auto max-w-md rounded-2xl border border-border bg-card p-6">
              <AlertTriangle
                className="mx-auto size-6 text-primary"
                aria-hidden="true"
              />
              <h1 className="mt-3 text-base font-bold text-foreground">
                Could not load your Seller Studio
              </h1>
              <p className="mt-1 text-xs text-muted-foreground">
                {sellerError}
              </p>
              <button
                type="button"
                onClick={() => void refreshSellerOverview()}
                className="mt-4 inline-flex min-h-10 items-center gap-1.5 rounded-full bg-primary px-5 text-xs font-semibold text-primary-foreground"
              >
                <RefreshCw className="size-3.5" aria-hidden="true" />
                Retry
              </button>
            </div>
          ) : (
            <div className="inline-flex items-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="size-4 animate-spin" aria-hidden="true" />
              Loading your Seller Studio...
            </div>
          )}
        </div>
      </AppShell>
    );
  }

  const activeShop = sellerOverview.shop;
  const isShopSuspended = activeShop.status === "SUSPENDED";
  const shopOrders = sellerOverview.orders;
  const shopProducts = sellerOverview.products;
  const shopStory = sellerOverview.story;
  const revenueTotal = sellerOverview.stats.totalRevenue;
  const activeListingCount =
    sellerOverview.stats.activeProductCount ??
    shopProducts.filter(
      (p) => p.isAvailable !== false && (p.stockQuantity ?? 15) > 0
    ).length;
  const outOfStockCount =
    sellerOverview.stats.outOfStockCount ??
    shopProducts.filter((p) => (p.stockQuantity ?? 15) <= 0).length;
  const filteredCatalogProducts = shopProducts.filter((p) => {
    if (catalogFilter === "box") return (p.type ?? "box") === "box";
    if (catalogFilter === "item") return p.type === "item";
    if (catalogFilter === "attention") {
      return p.isAvailable === false || (p.stockQuantity ?? 15) <= 0;
    }
    return true;
  });

  const handleEditFileChange = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingEditImg(true);
    try {
      const res = await uploadImageToCloudinary(file, "giftlk/products");
      setEditImage(res.url);
      toast.success("Updated photo uploaded to Cloudinary");
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Could not upload image"
      );
    } finally {
      setUploadingEditImg(false);
    }
  };

  const toggleOccasionCategory = (
    list: CategorySlug[],
    setList: React.Dispatch<React.SetStateAction<CategorySlug[]>>,
    cat: CategorySlug
  ) => {
    if (list.includes(cat)) {
      if (list.length === 1) {
        toast.info("Select at least one occasion category.");
        return;
      }
      setList(list.filter((c) => c !== cat));
    } else {
      setList([...list, cat]);
    }
  };

  const addVariantRow = (
    list: ProductVariant[],
    setList: React.Dispatch<React.SetStateAction<ProductVariant[]>>,
    fallbackImage: string
  ) => {
    const idx = list.length + 1;
    setList([
      ...list,
      {
        id: `var-${Date.now().toString(36)}-${idx}`,
        label: "",
        swatchHex: "#E83862",
        image: fallbackImage,
      },
    ]);
  };

  const normalizeVariantsForSubmit = (
    rows: ProductVariant[],
    fallbackImage: string
  ): { ok: true; variants: ProductVariant[] } | { ok: false; error: string } => {
    if (rows.length === 0) return { ok: true, variants: [] };
    const normalized: ProductVariant[] = [];
    for (let i = 0; i < rows.length; i += 1) {
      const row = rows[i];
      const label = row.label.trim();
      if (!label) {
        return {
          ok: false,
          error: `Enter a label for variant #${i + 1} or remove it.`,
        };
      }
      const hex = /^#[0-9A-Fa-f]{6}$/.test(row.swatchHex)
        ? row.swatchHex
        : "#E83862";
      normalized.push({
        id: row.id.trim() || `var-${i + 1}`,
        label,
        swatchHex: hex,
        image: row.image.trim() || fallbackImage,
      });
    }
    return { ok: true, variants: normalized };
  };

  const handleProductFileChange = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingProductImg(true);
    try {
      const res = await uploadImageToCloudinary(file, "giftlk/products");
      setUploadedProductUrl(res.url);
      toast.success("Photo uploaded to Cloudinary");
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Could not upload image"
      );
    } finally {
      setUploadingProductImg(false);
    }
  };

  const handleStoryFileChange = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingStoryImg(true);
    try {
      const res = await uploadImageToCloudinary(file, "giftlk/stories");
      setUploadedStoryUrl(res.url);
      toast.success("Story photo uploaded to Cloudinary");
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Could not upload story image"
      );
    } finally {
      setUploadingStoryImg(false);
    }
  };

  const handleAddProduct = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (isShopSuspended) {
      toast.error("Suspended shops cannot publish new products.");
      return;
    }
    const numericPrice = Math.round(Number(price));
    const numericStock = Math.round(Number(stockQuantity));
    if (!title.trim() || title.trim().length < 2) {
      toast.error("Enter a product title (at least 2 characters).");
      return;
    }
    if (!Number.isFinite(numericPrice) || numericPrice < 100) {
      toast.error("Enter a valid price of at least Rs. 100.");
      return;
    }
    if (!Number.isFinite(numericStock) || numericStock < 0) {
      toast.error("Stock quantity must be 0 or more.");
      return;
    }
    if (!summary.trim() || summary.trim().length < 2) {
      toast.error("Enter a short product summary.");
      return;
    }
    const photo = STUDIO_IMAGES[selectedPhotoIdx];
    const finalSrc = uploadedProductUrl || photo.src;
    const normalizedVariants = normalizeVariantsForSubmit(variants, finalSrc);
    if (!normalizedVariants.ok) {
      toast.error(normalizedVariants.error);
      return;
    }
    const finalDescription = description.trim() || summary.trim();
    setSavingNewProduct(true);
    try {
      const res = await addSellerProduct({
        title: title.trim(),
        type: productType,
        builderCategory: productType === "item" ? builderCategory : null,
        price: numericPrice,
        stockQuantity: numericStock,
        isAvailable,
        summary: summary.trim(),
        description: finalDescription,
        categories: selectedCategories,
        image: finalSrc,
        gallery: [finalSrc],
        pastelBg: photo.pastel,
        deliveryFee: activeShop.deliveryFee,
        codAvailable: codAvailableNew,
        variants:
          normalizedVariants.variants.length > 0
            ? normalizedVariants.variants
            : undefined,
      });
      if (!res.ok) {
        toast.error(res.error || "Failed to publish listing");
        return;
      }
      setTitle("");
      setProductType("box");
      setPrice("3900");
      setStockQuantity("15");
      setSelectedCategories(["Birthday"]);
      setSummary("Includes ribbon box, treat & card");
      setDescription("");
      setIsAvailable(true);
      setVariants([]);
      setUploadedProductUrl(null);
      setAddOpen(false);
      toast.success(
        productType === "item"
          ? "New item published to GiftLK catalog & builder!"
          : "New gift box published to GiftLK catalog!"
      );
    } finally {
      setSavingNewProduct(false);
    }
  };

  const handleEditProductSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!editingProduct) return;
    if (isShopSuspended) {
      toast.error("Suspended shops cannot modify listings.");
      return;
    }
    const numericPrice = Math.round(Number(editPrice));
    const numericStock = Math.round(Number(editStockQuantity));
    if (!editTitle.trim() || editTitle.trim().length < 2) {
      toast.error("Enter a valid product title.");
      return;
    }
    if (!Number.isFinite(numericPrice) || numericPrice < 100) {
      toast.error("Enter a valid price of at least Rs. 100.");
      return;
    }
    if (!Number.isFinite(numericStock) || numericStock < 0) {
      toast.error("Stock quantity must be 0 or more.");
      return;
    }
    if (!editSummary.trim() || editSummary.trim().length < 2) {
      toast.error("Enter a valid summary.");
      return;
    }
    const finalImage = editImage.trim() || editingProduct.image;
    const normalizedVariants = normalizeVariantsForSubmit(
      editVariants,
      finalImage
    );
    if (!normalizedVariants.ok) {
      toast.error(normalizedVariants.error);
      return;
    }
    setSavingEditProduct(true);
    try {
      const res = await updateSellerProduct(editingProduct.id, {
        title: editTitle.trim(),
        type: editType,
        builderCategory: editType === "item" ? editBuilderCategory : null,
        price: numericPrice,
        stockQuantity: numericStock,
        isAvailable: editIsAvailable,
        codAvailable: editCodAvailable,
        categories: editCategories,
        summary: editSummary.trim(),
        description: editDescription.trim() || editSummary.trim(),
        image: finalImage,
        gallery: [finalImage],
        variants:
          normalizedVariants.variants.length > 0
            ? normalizedVariants.variants
            : null,
      });
      if (!res.ok) {
        toast.error(res.error || "Could not update product.");
        return;
      }
      setEditingProduct(null);
      toast.success("Listing & inventory updated");
    } finally {
      setSavingEditProduct(false);
    }
  };

  const handleToggleProductAvailability = async (product: Product) => {
    if (isShopSuspended) {
      toast.error("Suspended shops cannot modify listing availability.");
      return;
    }
    const nextAvailable = product.isAvailable === false;
    setTogglingProductId(product.id);
    try {
      const res = await updateSellerProduct(product.id, {
        isAvailable: nextAvailable,
      });
      if (!res.ok) {
        toast.error(res.error || "Could not update listing status.");
        return;
      }
      toast.success(
        nextAvailable
          ? `${product.title} is now active on GiftLK`
          : `${product.title} paused from storefront`
      );
    } finally {
      setTogglingProductId(null);
    }
  };

  const handleConfirmDeleteProduct = async () => {
    if (!confirmDeleteProduct) return;
    if (isShopSuspended) {
      toast.error("Suspended shops cannot delete listings.");
      return;
    }
    setDeletingProductId(confirmDeleteProduct.id);
    try {
      const res = await deleteSellerProduct(confirmDeleteProduct.id);
      if (res.ok) {
        toast.info(`Deleted ${confirmDeleteProduct.title}`);
        setConfirmDeleteProduct(null);
      } else {
        toast.error(res.error || "Delete failed");
      }
    } finally {
      setDeletingProductId(null);
    }
  };

  const handlePublishStory = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!storyCaption.trim()) {
      toast.error("Write a caption for your shop story.");
      return;
    }
    const photo = STUDIO_IMAGES[storyPhotoIdx];
    const res = await publishSellerStory({
      caption: storyCaption.trim(),
      image: uploadedStoryUrl || photo.src,
      ctaLabel: `Explore ${activeShop.name}`,
      ctaHref: `/explore?shop=${encodeURIComponent(activeShop.name)}`,
    });
    if (!res.ok) {
      toast.error(res.error || "Failed to publish story.");
      return;
    }
    setStoryCaption("");
    setUploadedStoryUrl(null);
    toast.success("Story published! View it on the Home story bar.");
  };

  const handleSaveShopInfo = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const res = await updateSellerShop({
      name: (shopNameDraft ?? activeShop.name).trim(),
      tagline: (shopTaglineDraft ?? activeShop.tagline).trim(),
      district: shopDistrictDraft ?? activeShop.district,
      deliveryFee:
        Number(shopFeeDraft ?? String(activeShop.deliveryFee)) || 350,
      codAvailable: shopCodDraft ?? activeShop.codAvailable,
    });
    if (!res.ok) {
      toast.error(res.error || "Could not update shop details");
      return;
    }
    setShopNameDraft(null);
    setShopTaglineDraft(null);
    setShopDistrictDraft(null);
    setShopFeeDraft(null);
    setShopCodDraft(null);
    toast.success("Shop details updated");
  };

  const orderSteps: OrderStatus[] = ["Pending", "Packed", "Shipped", "Delivered"];

  return (
    <AppShell showMobileBottomNav>
      <div className="mx-auto max-w-[1200px] px-4 pt-6 md:px-6 md:pt-8">
        {activeShop.status === "SUSPENDED" && (
          <div
            role="alert"
            className="mb-5 flex items-start gap-3 rounded-2xl border border-primary/40 bg-primary-soft px-4 py-3.5 text-sm text-foreground"
          >
            <AlertTriangle
              className="mt-0.5 size-5 shrink-0 text-primary"
              aria-hidden="true"
            />
            <div>
              <p className="font-bold text-primary">
                Your shop is currently suspended by Admin
              </p>
              <p className="mt-0.5 text-xs text-muted-foreground">
                While suspended, your shop and products cannot be edited, new
                listings or stories cannot be published, and order status updates
                are disabled. Contact GiftLK support or wait for Admin
                reactivation.
              </p>
            </div>
          </div>
        )}

        {/* Seller Header */}
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-border bg-card p-4 sm:p-5">
          <div className="flex min-w-0 items-center gap-3.5">
            <div
              className="flex size-12 shrink-0 items-center justify-center rounded-full text-base font-bold text-foreground sm:size-13"
              style={{ backgroundColor: activeShop.pastelBg }}
            >
              {activeShop.initials}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="truncate text-lg font-extrabold tracking-tight text-foreground sm:text-xl md:text-2xl">
                  {activeShop.name} Studio
                </h1>
                {activeShop.verified && (
                  <CheckCircle2
                    className="size-4 shrink-0 text-primary"
                    aria-label="Verified seller"
                  />
                )}
              </div>
              <p className="truncate text-xs text-muted-foreground">
                {activeShop.district} · {activeShop.followersCount} followers ·{" "}
                {activeListingCount} active listings
                {outOfStockCount > 0 ? ` · ${outOfStockCount} out of stock` : ""}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <Dialog
              open={addOpen}
              onOpenChange={(open) => {
                if (open && isShopSuspended) {
                  toast.error("Suspended shops cannot publish new products.");
                  return;
                }
                if (open) {
                  setCodAvailableNew(activeShop.codAvailable);
                }
                setAddOpen(open);
              }}
            >
              <DialogTrigger
                render={
                  <button
                    type="button"
                    disabled={isShopSuspended}
                    className="inline-flex min-h-10 items-center gap-1.5 rounded-full bg-primary px-5 text-xs font-semibold text-primary-foreground disabled:cursor-not-allowed disabled:opacity-50"
                  />
                }
              >
                <Plus className="size-4" aria-hidden="true" />
                Add product
              </DialogTrigger>
              <DialogContent className="max-h-[90vh] overflow-y-auto rounded-2xl bg-card p-6 sm:max-w-lg">
                <DialogHeader>
                  <DialogTitle>New product listing</DialogTitle>
                  <DialogDescription>
                    Publish a gift box or builder add-on item to{" "}
                    {activeShop.name}.
                  </DialogDescription>
                </DialogHeader>

                <form
                  onSubmit={handleAddProduct}
                  className="mt-2 flex flex-col gap-3.5"
                >
                  <div>
                    <p className="text-xs font-bold text-foreground">
                      Listing type
                    </p>
                    <div className="mt-1.5 grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setProductType("box")}
                        className={cn(
                          "min-h-9 rounded-xl border px-3 text-xs font-semibold transition-colors",
                          productType === "box"
                            ? "border-primary bg-primary-soft text-primary"
                            : "border-border bg-background text-foreground"
                        )}
                      >
                        Curated Gift Box
                      </button>
                      <button
                        type="button"
                        onClick={() => setProductType("item")}
                        className={cn(
                          "inline-flex min-h-9 items-center justify-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition-colors",
                          productType === "item"
                            ? "border-primary bg-primary-soft text-primary"
                            : "border-border bg-background text-foreground"
                        )}
                      >
                        <Package className="size-3.5" aria-hidden="true" />
                        Individual / Builder Item
                      </button>
                    </div>
                  </div>

                  {productType === "item" && (
                    <div>
                      <label
                        htmlFor="seller-prod-builder-cat"
                        className="text-xs font-bold text-foreground"
                      >
                        Builder shelf category
                      </label>
                      <select
                        id="seller-prod-builder-cat"
                        value={builderCategory}
                        onChange={(e) =>
                          setBuilderCategory(e.target.value as BuilderCategory)
                        }
                        className="mt-1 h-10 w-full rounded-xl border border-border bg-background px-3 text-sm"
                      >
                        {BUILDER_CATEGORY_OPTIONS.map((opt) => (
                          <option key={opt} value={opt}>
                            {opt}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  <div>
                    <label
                      htmlFor="seller-prod-title"
                      className="text-xs font-bold text-foreground"
                    >
                      Product title
                    </label>
                    <input
                      id="seller-prod-title"
                      type="text"
                      required
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      placeholder={
                        productType === "item"
                          ? "e.g. Belgian Truffle Mini Box"
                          : "e.g. Evening Tea Surprise Box"
                      }
                      className="mt-1 h-10 w-full rounded-xl border border-border bg-background px-3 text-sm"
                    />
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label
                        htmlFor="seller-prod-price"
                        className="text-xs font-bold text-foreground"
                      >
                        Price (LKR)
                      </label>
                      <input
                        id="seller-prod-price"
                        type="number"
                        min={100}
                        required
                        value={price}
                        onChange={(e) => setPrice(e.target.value)}
                        className="mt-1 h-10 w-full rounded-xl border border-border bg-background px-3 text-sm"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="seller-prod-stock"
                        className="text-xs font-bold text-foreground"
                      >
                        Stock quantity
                      </label>
                      <input
                        id="seller-prod-stock"
                        type="number"
                        min={0}
                        required
                        value={stockQuantity}
                        onChange={(e) => setStockQuantity(e.target.value)}
                        className="mt-1 h-10 w-full rounded-xl border border-border bg-background px-3 text-sm"
                      />
                    </div>
                  </div>

                  <div>
                    <p className="text-xs font-bold text-foreground">
                      Occasion categories
                    </p>
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      {OCCASION_OPTIONS.map((occ) => {
                        const selected = selectedCategories.includes(occ);
                        return (
                          <button
                            key={occ}
                            type="button"
                            onClick={() =>
                              toggleOccasionCategory(
                                selectedCategories,
                                setSelectedCategories,
                                occ
                              )
                            }
                            className={cn(
                              "rounded-full border px-3 py-1 text-xs font-semibold transition-colors",
                              selected
                                ? "border-primary bg-primary text-primary-foreground"
                                : "border-border bg-background text-foreground hover:border-primary/40"
                            )}
                          >
                            {occ}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="seller-prod-summary"
                      className="text-xs font-bold text-foreground"
                    >
                      Includes summary
                    </label>
                    <input
                      id="seller-prod-summary"
                      type="text"
                      required
                      value={summary}
                      onChange={(e) => setSummary(e.target.value)}
                      className="mt-1 h-10 w-full rounded-xl border border-border bg-background px-3 text-sm"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="seller-prod-description"
                      className="text-xs font-bold text-foreground"
                    >
                      Full description{" "}
                      <span className="font-normal text-muted-foreground">
                        (optional, defaults to summary)
                      </span>
                    </label>
                    <textarea
                      id="seller-prod-description"
                      rows={2}
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      placeholder="Describe contents, wrapping, or personalization notes..."
                      className="mt-1 w-full rounded-xl border border-border bg-background px-3 py-2 text-sm"
                    />
                  </div>

                  <div>
                    <div className="flex items-center justify-between">
                      <p className="text-xs font-bold text-foreground">
                        Product photo (upload or preset)
                      </p>
                      <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-primary px-3 py-1 text-[11px] font-semibold text-primary hover:bg-accent">
                        {uploadingProductImg ? (
                          <Loader2
                            className="size-3 animate-spin"
                            aria-hidden="true"
                          />
                        ) : (
                          <ImagePlus className="size-3" aria-hidden="true" />
                        )}
                        {uploadingProductImg ? "Uploading..." : "Upload photo"}
                        <input
                          type="file"
                          accept="image/jpeg,image/png,image/webp,image/avif"
                          disabled={uploadingProductImg}
                          onChange={handleProductFileChange}
                          className="visually-hidden"
                        />
                      </label>
                    </div>

                    {uploadedProductUrl && (
                      <div className="mt-2 flex items-center gap-3 rounded-xl border border-primary/40 bg-primary-soft/50 p-2">
                        <div className="relative size-12 shrink-0 overflow-hidden rounded-lg">
                          <GiftImage
                            src={uploadedProductUrl}
                            alt="Uploaded product preview"
                            fill
                            priorityRole="deferred"
                            sizes="48px"
                            className="object-cover"
                          />
                        </div>
                        <p className="flex-1 truncate text-xs font-medium text-foreground">
                          Cloudinary photo ready
                        </p>
                        <button
                          type="button"
                          onClick={() => setUploadedProductUrl(null)}
                          className="text-xs font-semibold text-primary underline"
                        >
                          Reset
                        </button>
                      </div>
                    )}

                    <div className="mt-2 grid grid-cols-4 gap-2">
                      {STUDIO_IMAGES.map((img, idx) => (
                        <button
                          key={img.src}
                          type="button"
                          onClick={() => {
                            setUploadedProductUrl(null);
                            setSelectedPhotoIdx(idx);
                          }}
                          aria-label={img.label}
                          className={cn(
                            "relative aspect-square overflow-hidden rounded-xl border-2",
                            !uploadedProductUrl && selectedPhotoIdx === idx
                              ? "border-primary"
                              : "border-border"
                          )}
                        >
                          <GiftImage
                            src={img.src}
                            alt={img.label}
                            fill
                            priorityRole="deferred"
                            sizes="80px"
                            className="object-cover"
                          />
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Variants editor */}
                  <div className="rounded-xl border border-border bg-background/60 p-3">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <p className="text-xs font-bold text-foreground">
                          Color / Style variants{" "}
                          <span className="font-normal text-muted-foreground">
                            (optional)
                          </span>
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          addVariantRow(
                            variants,
                            setVariants,
                            uploadedProductUrl ||
                              STUDIO_IMAGES[selectedPhotoIdx].src
                          )
                        }
                        className="inline-flex items-center gap-1 rounded-full border border-primary px-2.5 py-1 text-[11px] font-semibold text-primary hover:bg-accent"
                      >
                        <Plus className="size-3" aria-hidden="true" />
                        Add variant
                      </button>
                    </div>
                    {variants.length > 0 && (
                      <div className="mt-2.5 flex flex-col gap-2">
                        {variants.map((variant, idx) => (
                          <div
                            key={variant.id}
                            className="flex items-center gap-2"
                          >
                            <input
                              type="color"
                              aria-label={`Variant ${idx + 1} color`}
                              value={variant.swatchHex}
                              onChange={(e) => {
                                const next = [...variants];
                                next[idx] = {
                                  ...next[idx],
                                  swatchHex: e.target.value,
                                };
                                setVariants(next);
                              }}
                              className="h-8 w-8 shrink-0 cursor-pointer rounded-lg border border-border bg-card p-0.5"
                            />
                            <input
                              type="text"
                              placeholder="Label (e.g. Blush Pink)"
                              value={variant.label}
                              onChange={(e) => {
                                const next = [...variants];
                                next[idx] = {
                                  ...next[idx],
                                  label: e.target.value,
                                };
                                setVariants(next);
                              }}
                              className="h-8 flex-1 rounded-lg border border-border bg-card px-2.5 text-xs"
                            />
                            <button
                              type="button"
                              aria-label={`Remove variant ${idx + 1}`}
                              onClick={() =>
                                setVariants(variants.filter((_, i) => i !== idx))
                              }
                              className="inline-flex size-7 items-center justify-center rounded-full border border-border text-muted-foreground hover:text-destructive"
                            >
                              <X className="size-3.5" aria-hidden="true" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-4 text-xs">
                    <label className="inline-flex cursor-pointer items-center gap-2 font-medium text-foreground">
                      <input
                        type="checkbox"
                        checked={isAvailable}
                        onChange={(e) => setIsAvailable(e.target.checked)}
                        className="size-4 accent-primary"
                      />
                      Active on storefront
                    </label>
                    <label className="inline-flex cursor-pointer items-center gap-2 font-medium text-foreground">
                      <input
                        type="checkbox"
                        checked={codAvailableNew}
                        onChange={(e) => setCodAvailableNew(e.target.checked)}
                        className="size-4 accent-primary"
                      />
                      Cash on delivery enabled
                    </label>
                  </div>

                  {/* Compact Live Preview */}
                  <div className="flex items-center gap-3 rounded-xl border border-border bg-background p-2.5">
                    <div
                      className="relative size-14 shrink-0 overflow-hidden rounded-lg"
                      style={{
                        backgroundColor:
                          STUDIO_IMAGES[selectedPhotoIdx].pastel,
                      }}
                    >
                      <GiftImage
                        src={
                          uploadedProductUrl ||
                          STUDIO_IMAGES[selectedPhotoIdx].src
                        }
                        alt={title.trim() || "Listing preview"}
                        fill
                        priorityRole="deferred"
                        sizes="56px"
                        className="object-cover"
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-bold text-foreground">
                        {title.trim() || "Your listing title"}
                      </p>
                      <p className="tabular-nums text-xs font-semibold text-primary">
                        {formatRs(Number(price) || 0)} ·{" "}
                        {Number(stockQuantity) > 0 && isAvailable
                          ? `${stockQuantity} in stock`
                          : !isAvailable
                            ? "Paused"
                            : "Out of stock"}
                      </p>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={uploadingProductImg || savingNewProduct}
                    className="mt-1 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-full bg-primary text-sm font-semibold text-primary-foreground disabled:opacity-60"
                  >
                    {savingNewProduct ? (
                      <>
                        <Loader2
                          className="size-4 animate-spin"
                          aria-hidden="true"
                        />
                        Publishing...
                      </>
                    ) : (
                      "Publish listing"
                    )}
                  </button>
                </form>
              </DialogContent>
            </Dialog>

            <Link
              href={`/explore?shop=${encodeURIComponent(activeShop.name)}`}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-full border border-primary bg-card px-4 text-xs font-semibold text-primary hover:bg-accent"
            >
              <Store className="size-3.5" aria-hidden="true" />
              View storefront
            </Link>
          </div>
        </div>

        {/* Pill Tabs */}
        <div
          className="no-scrollbar mt-5 flex items-center gap-2 overflow-x-auto py-1"
          role="tablist"
          aria-label="Seller dashboard sections"
        >
          {(
            [
              { id: "overview", label: "Overview" },
              { id: "orders", label: `Orders (${shopOrders.length})` },
              { id: "catalog", label: `Catalog (${shopProducts.length})` },
              { id: "stories", label: "Stories" },
              { id: "shop", label: "Shop settings" },
            ] as const
          ).map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveTab(tab.id)}
                className={cn(
                  "min-h-9 shrink-0 rounded-full border px-4 py-1.5 text-xs font-semibold transition-colors md:text-sm",
                  active
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border bg-card text-foreground hover:border-primary/40"
                )}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Tab Panels */}
        <div className="mt-5">
          {activeTab === "overview" && (
            <div className="flex flex-col gap-6">
              <div className="grid grid-cols-2 gap-3.5 md:grid-cols-4 md:gap-5">
                <div className="rounded-2xl border border-border bg-card p-4">
                  <p className="text-xs text-muted-foreground">Total sales</p>
                  <p className="tabular-nums mt-1 text-xl font-extrabold text-primary">
                    {formatRs(revenueTotal)}
                  </p>
                </div>
                <div className="rounded-2xl border border-border bg-card p-4">
                  <p className="text-xs text-muted-foreground">Shop orders</p>
                  <p className="tabular-nums mt-1 text-xl font-extrabold text-foreground">
                    {shopOrders.length}
                  </p>
                </div>
                <div className="rounded-2xl border border-border bg-card p-4">
                  <p className="text-xs text-muted-foreground">Shop rating</p>
                  <p className="tabular-nums mt-1 text-xl font-extrabold text-foreground">
                    {activeShop.rating.toFixed(1)} ★
                  </p>
                </div>
                <div className="rounded-2xl border border-border bg-card p-4">
                  <p className="text-xs text-muted-foreground">Story slides</p>
                  <p className="tabular-nums mt-1 text-xl font-extrabold text-foreground">
                    {shopStory?.slides.length ?? 0}
                  </p>
                </div>
              </div>

              <div className="rounded-2xl border border-border bg-card p-5">
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-bold text-foreground">
                    Recent shop orders
                  </h2>
                  <button
                    type="button"
                    onClick={() => setActiveTab("orders")}
                    className="text-xs font-semibold text-primary hover:underline"
                  >
                    Manage all
                  </button>
                </div>
                {shopOrders.length === 0 ? (
                  <p className="mt-3 text-xs text-muted-foreground">
                    No customer orders for {activeShop.name} yet.
                  </p>
                ) : (
                  <div className="mt-3 divide-y divide-border">
                    {shopOrders.slice(0, 5).map((order) => (
                      <div
                        key={order.id}
                        className="flex flex-wrap items-center justify-between gap-3 py-3"
                      >
                        <div>
                          <p className="text-sm font-bold text-foreground">
                            #{order.orderNumber} · {order.title}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {order.customerName} · {order.district} ·{" "}
                            {formatRs(order.total)}
                          </p>
                        </div>
                        <span className="rounded-full bg-primary-soft px-3 py-1 text-xs font-semibold text-primary">
                          {order.status}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {activeTab === "orders" && (
            <div className="overflow-hidden rounded-2xl border border-border bg-card">
              <div
                className="gift-table-wrap"
                tabIndex={0}
                role="region"
                aria-label="Seller orders"
              >
                <table className="gift-table text-left text-sm">
                  <caption className="visually-hidden">
                    Customer orders for {activeShop.name}
                  </caption>
                  <thead className="border-b border-border bg-background/60 text-xs text-muted-foreground">
                    <tr>
                      <th scope="col" className="px-4 py-3 font-semibold">
                        Order
                      </th>
                      <th scope="col" className="px-4 py-3 font-semibold">
                        Customer
                      </th>
                      <th scope="col" className="px-4 py-3 font-semibold">
                        District
                      </th>
                      <th scope="col" className="px-4 py-3 font-semibold">
                        Total
                      </th>
                      <th scope="col" className="px-4 py-3 font-semibold">
                        Status
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {shopOrders.length === 0 ? (
                      <tr>
                        <td
                          colSpan={5}
                          className="px-4 py-8 text-center text-xs text-muted-foreground"
                        >
                          No orders placed for your shop yet.
                        </td>
                      </tr>
                    ) : (
                      shopOrders.map((order) => (
                        <tr key={order.id}>
                          <th
                            scope="row"
                            className="px-4 py-3.5 text-left font-bold text-foreground"
                          >
                            #{order.orderNumber} · {order.title}
                          </th>
                          <td
                            data-label="Customer"
                            className="px-4 py-3.5 text-muted-foreground"
                          >
                            {order.customerName}
                          </td>
                          <td
                            data-label="District"
                            className="px-4 py-3.5 text-muted-foreground"
                          >
                            {order.district}
                          </td>
                          <td
                            data-label="Total"
                            className="tabular-nums px-4 py-3.5 font-bold text-primary"
                          >
                            {formatRs(order.total)}
                          </td>
                          <td data-label="Status" className="px-4 py-3.5">
                            <label
                              className="visually-hidden"
                              htmlFor={`status-${order.id}`}
                            >
                              Order {order.orderNumber} status
                            </label>
                            <select
                              id={`status-${order.id}`}
                              value={order.status}
                              onChange={async (e) => {
                                const nextStatus = e.target.value as OrderStatus;
                                const res = await updateOrderStatus(
                                  order.id,
                                  nextStatus
                                );
                                if (res.ok) {
                                  toast.success(
                                    `Order #${order.orderNumber} marked ${nextStatus}`
                                  );
                                } else {
                                  toast.error(
                                    res.error || "Could not update status"
                                  );
                                }
                              }}
                              className="h-9 rounded-full border border-border bg-background px-3 text-xs font-semibold text-foreground"
                            >
                              {orderSteps.map((st) => (
                                <option key={st} value={st}>
                                  {st}
                                </option>
                              ))}
                            </select>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {activeTab === "catalog" && (
            <div className="flex flex-col gap-4">
              {shopProducts.length > 0 && (
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {(
                      [
                        { id: "all", label: `All (${shopProducts.length})` },
                        {
                          id: "box",
                          label: `Gift boxes (${
                            shopProducts.filter((p) => (p.type ?? "box") === "box")
                              .length
                          })`,
                        },
                        {
                          id: "item",
                          label: `Builder items (${
                            shopProducts.filter((p) => p.type === "item").length
                          })`,
                        },
                        {
                          id: "attention",
                          label: `Paused / Out of stock (${
                            shopProducts.filter(
                              (p) =>
                                p.isAvailable === false ||
                                (p.stockQuantity ?? 15) <= 0
                            ).length
                          })`,
                        },
                      ] as const
                    ).map((pill) => (
                      <button
                        key={pill.id}
                        type="button"
                        onClick={() => setCatalogFilter(pill.id)}
                        className={cn(
                          "rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors",
                          catalogFilter === pill.id
                            ? "border-primary bg-primary-soft text-primary"
                            : "border-border bg-card text-foreground hover:border-primary/40"
                        )}
                      >
                        {pill.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {shopProducts.length === 0 ? (
                <div className="rounded-2xl border border-border bg-card p-8 text-center text-sm text-muted-foreground">
                  No products yet. Click &ldquo;Add product&rdquo; to publish
                  your first listing.
                </div>
              ) : filteredCatalogProducts.length === 0 ? (
                <div className="rounded-2xl border border-border bg-card p-8 text-center text-sm text-muted-foreground">
                  No listings match this filter.
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 lg:grid-cols-4">
                  {filteredCatalogProducts.map((product, idx) => {
                    const stockQty = product.stockQuantity ?? 15;
                    const available = product.isAvailable !== false;
                    const outOfStock = stockQty <= 0;
                    const isBusyToggle = togglingProductId === product.id;

                    return (
                      <div
                        key={product.id}
                        className={cn(
                          "flex flex-col overflow-hidden rounded-2xl border border-border bg-card",
                          !available && "opacity-80",
                          idx >= 6 && "gift-defer-card"
                        )}
                      >
                        <div
                          className="relative aspect-[5/4] w-full"
                          style={{ backgroundColor: product.pastelBg }}
                        >
                          <GiftImage
                            src={product.image}
                            alt={product.title}
                            fill
                            priorityRole="lazy"
                            sizes="(max-width: 768px) 46vw, (max-width: 1024px) 30vw, 240px"
                            className="object-cover"
                          />
                          <div className="absolute inset-x-2 top-2 flex flex-wrap items-center justify-between gap-1">
                            <span className="rounded-full bg-card/90 px-2 py-0.5 text-[10px] font-bold text-foreground shadow-xs backdrop-blur-xs">
                              {product.type === "item" ? "Item" : "Box"}
                            </span>
                            {!available ? (
                              <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] font-bold text-muted-foreground shadow-xs">
                                Paused
                              </span>
                            ) : outOfStock ? (
                              <span className="rounded-full bg-destructive px-2 py-0.5 text-[10px] font-bold text-white shadow-xs">
                                Out of stock
                              </span>
                            ) : (
                              <span className="rounded-full bg-card/90 px-2 py-0.5 text-[10px] font-semibold text-success shadow-xs backdrop-blur-xs">
                                {stockQty} in stock
                              </span>
                            )}
                          </div>
                        </div>
                        <div className="flex flex-1 flex-col p-3.5">
                          <p className="truncate text-sm font-bold text-foreground">
                            {product.title}
                          </p>
                          <p className="tabular-nums mt-0.5 text-sm font-bold text-primary">
                            {formatRs(product.price)}
                          </p>
                          <p className="mt-1 truncate text-xs text-muted-foreground">
                            {product.categories.join(" · ")}
                            {product.variants && product.variants.length > 0
                              ? ` · ${product.variants.length} variant${
                                  product.variants.length === 1 ? "" : "s"
                                }`
                              : ""}
                          </p>

                          <div className="mt-3 flex items-center gap-1.5 pt-2">
                            <button
                              type="button"
                              disabled={isShopSuspended}
                              onClick={() => {
                                setEditingProduct(product);
                                setEditTitle(product.title);
                                setEditType(product.type ?? "box");
                                setEditBuilderCategory(
                                  product.builderCategory ?? "Chocolates"
                                );
                                setEditPrice(String(product.price));
                                setEditStockQuantity(String(stockQty));
                                setEditCategories(
                                  product.categories.length > 0
                                    ? product.categories
                                    : ["Birthday"]
                                );
                                setEditSummary(product.summary);
                                setEditDescription(product.description);
                                setEditIsAvailable(available);
                                setEditCodAvailable(product.codAvailable);
                                setEditImage(product.image);
                                setEditVariants(product.variants ?? []);
                              }}
                              className="inline-flex min-h-8 flex-1 items-center justify-center gap-1 rounded-full border border-border text-xs font-semibold text-foreground hover:border-primary disabled:opacity-50"
                            >
                              <Pencil className="size-3" aria-hidden="true" />
                              Edit
                            </button>
                            <button
                              type="button"
                              disabled={isShopSuspended || isBusyToggle}
                              onClick={() =>
                                void handleToggleProductAvailability(product)
                              }
                              aria-label={
                                available
                                  ? `Pause ${product.title}`
                                  : `Activate ${product.title}`
                              }
                              title={
                                available
                                  ? "Pause storefront listing"
                                  : "Activate storefront listing"
                              }
                              className="inline-flex size-8 items-center justify-center rounded-full border border-border text-muted-foreground hover:border-primary hover:text-primary disabled:opacity-50"
                            >
                              {isBusyToggle ? (
                                <Loader2
                                  className="size-3.5 animate-spin"
                                  aria-hidden="true"
                                />
                              ) : available ? (
                                <Eye className="size-3.5" aria-hidden="true" />
                              ) : (
                                <EyeOff
                                  className="size-3.5"
                                  aria-hidden="true"
                                />
                              )}
                            </button>
                            <button
                              type="button"
                              disabled={isShopSuspended}
                              onClick={() => setConfirmDeleteProduct(product)}
                              aria-label={`Delete ${product.title}`}
                              className="inline-flex size-8 items-center justify-center rounded-full border border-border text-muted-foreground hover:border-primary hover:text-destructive disabled:opacity-50"
                            >
                              <Trash2 className="size-3.5" aria-hidden="true" />
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              <Dialog
                open={Boolean(editingProduct)}
                onOpenChange={(open) => {
                  if (!open) setEditingProduct(null);
                }}
              >
                <DialogContent className="max-h-[90vh] overflow-y-auto rounded-2xl bg-card p-6 sm:max-w-lg">
                  <DialogHeader>
                    <DialogTitle>Edit product listing</DialogTitle>
                    <DialogDescription>
                      Changes save directly to Neon PostgreSQL for{" "}
                      {activeShop.name}.
                    </DialogDescription>
                  </DialogHeader>
                  <form
                    onSubmit={handleEditProductSubmit}
                    className="mt-2 flex flex-col gap-3.5"
                  >
                    <div>
                      <p className="text-xs font-bold text-foreground">
                        Listing type
                      </p>
                      <div className="mt-1.5 grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => setEditType("box")}
                          className={cn(
                            "min-h-9 rounded-xl border px-3 text-xs font-semibold transition-colors",
                            editType === "box"
                              ? "border-primary bg-primary-soft text-primary"
                              : "border-border bg-background text-foreground"
                          )}
                        >
                          Curated Gift Box
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditType("item")}
                          className={cn(
                            "min-h-9 rounded-xl border px-3 text-xs font-semibold transition-colors",
                            editType === "item"
                              ? "border-primary bg-primary-soft text-primary"
                              : "border-border bg-background text-foreground"
                          )}
                        >
                          Individual / Builder Item
                        </button>
                      </div>
                    </div>

                    {editType === "item" && (
                      <div>
                        <label
                          htmlFor="edit-prod-builder-cat"
                          className="text-xs font-bold text-foreground"
                        >
                          Builder shelf category
                        </label>
                        <select
                          id="edit-prod-builder-cat"
                          value={editBuilderCategory}
                          onChange={(e) =>
                            setEditBuilderCategory(
                              e.target.value as BuilderCategory
                            )
                          }
                          className="mt-1 h-10 w-full rounded-xl border border-border bg-background px-3 text-sm"
                        >
                          {BUILDER_CATEGORY_OPTIONS.map((opt) => (
                            <option key={opt} value={opt}>
                              {opt}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}

                    <div>
                      <label className="text-xs font-bold text-foreground">
                        Title
                      </label>
                      <input
                        type="text"
                        required
                        value={editTitle}
                        onChange={(e) => setEditTitle(e.target.value)}
                        className="mt-1 h-10 w-full rounded-xl border border-border bg-background px-3 text-sm"
                      />
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div>
                        <label className="text-xs font-bold text-foreground">
                          Price (LKR)
                        </label>
                        <input
                          type="number"
                          min={100}
                          required
                          value={editPrice}
                          onChange={(e) => setEditPrice(e.target.value)}
                          className="mt-1 h-10 w-full rounded-xl border border-border bg-background px-3 text-sm"
                        />
                      </div>
                      <div>
                        <label className="text-xs font-bold text-foreground">
                          Stock quantity
                        </label>
                        <input
                          type="number"
                          min={0}
                          required
                          value={editStockQuantity}
                          onChange={(e) => setEditStockQuantity(e.target.value)}
                          className="mt-1 h-10 w-full rounded-xl border border-border bg-background px-3 text-sm"
                        />
                      </div>
                    </div>

                    <div>
                      <p className="text-xs font-bold text-foreground">
                        Occasion categories
                      </p>
                      <div className="mt-1.5 flex flex-wrap gap-1.5">
                        {OCCASION_OPTIONS.map((occ) => {
                          const selected = editCategories.includes(occ);
                          return (
                            <button
                              key={occ}
                              type="button"
                              onClick={() =>
                                toggleOccasionCategory(
                                  editCategories,
                                  setEditCategories,
                                  occ
                                )
                              }
                              className={cn(
                                "rounded-full border px-3 py-1 text-xs font-semibold transition-colors",
                                selected
                                  ? "border-primary bg-primary text-primary-foreground"
                                  : "border-border bg-background text-foreground hover:border-primary/40"
                              )}
                            >
                              {occ}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div>
                      <label className="text-xs font-bold text-foreground">
                        Summary
                      </label>
                      <input
                        type="text"
                        required
                        value={editSummary}
                        onChange={(e) => setEditSummary(e.target.value)}
                        className="mt-1 h-10 w-full rounded-xl border border-border bg-background px-3 text-sm"
                      />
                    </div>

                    <div>
                      <label className="text-xs font-bold text-foreground">
                        Description
                      </label>
                      <textarea
                        rows={2}
                        value={editDescription}
                        onChange={(e) => setEditDescription(e.target.value)}
                        className="mt-1 w-full rounded-xl border border-border bg-background px-3 py-2 text-sm"
                      />
                    </div>

                    <div className="flex items-center justify-between gap-3 rounded-xl border border-border bg-background p-2.5">
                      <div className="flex min-w-0 items-center gap-2.5">
                        {editImage && (
                          <div className="relative size-11 shrink-0 overflow-hidden rounded-lg">
                            <GiftImage
                              src={editImage}
                              alt={editTitle || "Current photo"}
                              fill
                              priorityRole="deferred"
                              sizes="44px"
                              className="object-cover"
                            />
                          </div>
                        )}
                        <span className="truncate text-xs text-muted-foreground">
                          Product photo
                        </span>
                      </div>
                      <label className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-full border border-primary px-3 py-1 text-[11px] font-semibold text-primary hover:bg-accent">
                        {uploadingEditImg ? (
                          <Loader2
                            className="size-3 animate-spin"
                            aria-hidden="true"
                          />
                        ) : (
                          <ImagePlus className="size-3" aria-hidden="true" />
                        )}
                        {uploadingEditImg ? "Uploading..." : "Replace photo"}
                        <input
                          type="file"
                          accept="image/jpeg,image/png,image/webp,image/avif"
                          disabled={uploadingEditImg}
                          onChange={handleEditFileChange}
                          className="visually-hidden"
                        />
                      </label>
                    </div>

                    <div className="rounded-xl border border-border bg-background/60 p-3">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-xs font-bold text-foreground">
                          Variants ({editVariants.length})
                        </p>
                        <button
                          type="button"
                          onClick={() =>
                            addVariantRow(
                              editVariants,
                              setEditVariants,
                              editImage || editingProduct?.image || STUDIO_IMAGES[0].src
                            )
                          }
                          className="inline-flex items-center gap-1 rounded-full border border-primary px-2.5 py-1 text-[11px] font-semibold text-primary hover:bg-accent"
                        >
                          <Plus className="size-3" aria-hidden="true" />
                          Add variant
                        </button>
                      </div>
                      {editVariants.length > 0 && (
                        <div className="mt-2.5 flex flex-col gap-2">
                          {editVariants.map((variant, vIdx) => (
                            <div
                              key={variant.id}
                              className="flex items-center gap-2"
                            >
                              <input
                                type="color"
                                aria-label={`Edit variant ${vIdx + 1} color`}
                                value={variant.swatchHex}
                                onChange={(e) => {
                                  const next = [...editVariants];
                                  next[vIdx] = {
                                    ...next[vIdx],
                                    swatchHex: e.target.value,
                                  };
                                  setEditVariants(next);
                                }}
                                className="h-8 w-8 shrink-0 cursor-pointer rounded-lg border border-border bg-card p-0.5"
                              />
                              <input
                                type="text"
                                placeholder="Variant label"
                                value={variant.label}
                                onChange={(e) => {
                                  const next = [...editVariants];
                                  next[vIdx] = {
                                    ...next[vIdx],
                                    label: e.target.value,
                                  };
                                  setEditVariants(next);
                                }}
                                className="h-8 flex-1 rounded-lg border border-border bg-card px-2.5 text-xs"
                              />
                              <button
                                type="button"
                                aria-label={`Remove edit variant ${vIdx + 1}`}
                                onClick={() =>
                                  setEditVariants(
                                    editVariants.filter((_, i) => i !== vIdx)
                                  )
                                }
                                className="inline-flex size-7 items-center justify-center rounded-full border border-border text-muted-foreground hover:text-destructive"
                              >
                                <X className="size-3.5" aria-hidden="true" />
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-4 text-xs">
                      <label className="inline-flex cursor-pointer items-center gap-2 font-medium text-foreground">
                        <input
                          type="checkbox"
                          checked={editIsAvailable}
                          onChange={(e) => setEditIsAvailable(e.target.checked)}
                          className="size-4 accent-primary"
                        />
                        Active on storefront
                      </label>
                      <label className="inline-flex cursor-pointer items-center gap-2 font-medium text-foreground">
                        <input
                          type="checkbox"
                          checked={editCodAvailable}
                          onChange={(e) => setEditCodAvailable(e.target.checked)}
                          className="size-4 accent-primary"
                        />
                        Cash on delivery enabled
                      </label>
                    </div>

                    <button
                      type="submit"
                      disabled={savingEditProduct || uploadingEditImg}
                      className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-primary text-sm font-semibold text-primary-foreground disabled:opacity-60"
                    >
                      {savingEditProduct ? (
                        <>
                          <Loader2
                            className="size-4 animate-spin"
                            aria-hidden="true"
                          />
                          Saving changes...
                        </>
                      ) : (
                        "Save changes"
                      )}
                    </button>
                  </form>
                </DialogContent>
              </Dialog>

              <Dialog
                open={Boolean(confirmDeleteProduct)}
                onOpenChange={(open) => {
                  if (!open && !deletingProductId) {
                    setConfirmDeleteProduct(null);
                  }
                }}
              >
                <DialogContent className="rounded-2xl bg-card p-6 sm:max-w-sm">
                  <DialogHeader>
                    <DialogTitle>Delete product?</DialogTitle>
                    <DialogDescription>
                      This permanently removes{" "}
                      <span className="font-semibold text-foreground">
                        {confirmDeleteProduct?.title}
                      </span>{" "}
                      from your catalog and any linked builder shelf.
                    </DialogDescription>
                  </DialogHeader>
                  <div className="mt-3 flex items-center justify-end gap-2">
                    <button
                      type="button"
                      disabled={Boolean(deletingProductId)}
                      onClick={() => setConfirmDeleteProduct(null)}
                      className="min-h-10 rounded-full border border-border px-4 text-xs font-semibold text-foreground"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      disabled={Boolean(deletingProductId)}
                      onClick={() => void handleConfirmDeleteProduct()}
                      className="inline-flex min-h-10 items-center gap-1.5 rounded-full bg-destructive px-4 text-xs font-semibold text-white disabled:opacity-60"
                    >
                      {deletingProductId ? (
                        <Loader2
                          className="size-3.5 animate-spin"
                          aria-hidden="true"
                        />
                      ) : (
                        <Trash2 className="size-3.5" aria-hidden="true" />
                      )}
                      Delete
                    </button>
                  </div>
                </DialogContent>
              </Dialog>
            </div>
          )}

          {activeTab === "stories" && (
            <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
              <form
                onSubmit={handlePublishStory}
                className="flex flex-col gap-4 rounded-2xl border border-border bg-card p-5"
              >
                <div className="flex items-center gap-2 text-primary">
                  <Sparkles className="size-4" aria-hidden="true" />
                  <h2 className="text-base font-bold text-foreground">
                    Post a shop story
                  </h2>
                </div>
                <p className="text-xs text-muted-foreground">
                  Appears in the GiftLK Home story circles for 24 hours.
                </p>

                <div>
                  <label
                    htmlFor="story-caption"
                    className="text-xs font-bold text-foreground"
                  >
                    Story caption
                  </label>
                  <textarea
                    id="story-caption"
                    rows={3}
                    required
                    value={storyCaption}
                    onChange={(e) => setStoryCaption(e.target.value)}
                    placeholder="Fresh batches packed this morning — order before 2 PM for same-day dispatch!"
                    className="mt-1.5 w-full rounded-xl border border-border bg-background p-3 text-sm"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-bold text-foreground">
                      Story photo
                    </p>
                    <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-primary px-3 py-1 text-[11px] font-semibold text-primary hover:bg-accent">
                      {uploadingStoryImg ? (
                        <Loader2
                          className="size-3 animate-spin"
                          aria-hidden="true"
                        />
                      ) : (
                        <ImagePlus className="size-3" aria-hidden="true" />
                      )}
                      {uploadingStoryImg ? "Uploading..." : "Upload photo"}
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp,image/avif"
                        disabled={uploadingStoryImg}
                        onChange={handleStoryFileChange}
                        className="visually-hidden"
                      />
                    </label>
                  </div>

                  {uploadedStoryUrl && (
                    <div className="mt-2 flex items-center gap-3 rounded-xl border border-primary/40 bg-primary-soft/50 p-2">
                      <div className="relative size-12 shrink-0 overflow-hidden rounded-lg">
                        <GiftImage
                          src={uploadedStoryUrl}
                          alt="Uploaded story preview"
                          fill
                          priorityRole="deferred"
                          sizes="48px"
                          className="object-cover"
                        />
                      </div>
                      <p className="flex-1 truncate text-xs font-medium text-foreground">
                        Cloudinary story photo ready
                      </p>
                      <button
                        type="button"
                        onClick={() => setUploadedStoryUrl(null)}
                        className="text-xs font-semibold text-primary underline"
                      >
                        Reset
                      </button>
                    </div>
                  )}

                  <div className="mt-2 grid grid-cols-4 gap-2">
                    {STUDIO_IMAGES.map((img, idx) => (
                      <button
                        key={img.src}
                        type="button"
                        onClick={() => {
                          setUploadedStoryUrl(null);
                          setStoryPhotoIdx(idx);
                        }}
                        aria-label={img.label}
                        className={cn(
                          "relative aspect-square overflow-hidden rounded-xl border-2",
                          !uploadedStoryUrl && storyPhotoIdx === idx
                            ? "border-primary"
                            : "border-border"
                        )}
                      >
                        <GiftImage
                          src={img.src}
                          alt={img.label}
                          fill
                          priorityRole="deferred"
                          sizes="80px"
                          className="object-cover"
                        />
                      </button>
                    ))}
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={uploadingStoryImg}
                  className="min-h-11 rounded-full bg-primary px-6 text-sm font-semibold text-primary-foreground disabled:opacity-60"
                >
                  Publish story
                </button>
              </form>

              <div className="rounded-2xl border border-border bg-card p-5">
                <h2 className="text-base font-bold text-foreground">
                  Active slides ({shopStory?.slides.length ?? 0})
                </h2>
                <div className="mt-3 flex flex-col gap-3">
                  {shopStory?.slides.map((slide) => (
                    <div
                      key={slide.id}
                      className="flex items-center gap-3 rounded-xl border border-border bg-background p-3"
                    >
                      <div className="relative size-14 shrink-0 overflow-hidden rounded-xl">
                        <GiftImage
                          src={slide.image}
                          alt={slide.caption}
                          fill
                          priorityRole="lazy"
                          sizes="56px"
                          className="object-cover"
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="line-clamp-2 text-xs font-medium text-foreground">
                          {slide.caption}
                        </p>
                        <p className="mt-1 text-[11px] text-muted-foreground">
                          {slide.postedAt}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {activeTab === "shop" && (
            <form
              onSubmit={handleSaveShopInfo}
              className="max-w-lg rounded-2xl border border-border bg-card p-6"
            >
              <div className="flex items-center gap-2 text-primary">
                <Settings className="size-4" aria-hidden="true" />
                <h2 className="text-base font-bold text-foreground">
                  Shop details &amp; delivery
                </h2>
              </div>

              <div className="mt-4 flex flex-col gap-3.5">
                <div>
                  <label className="block text-xs font-bold text-foreground">
                    Shop name
                  </label>
                  <input
                    type="text"
                    required
                    value={shopNameDraft ?? activeShop.name}
                    onChange={(e) => setShopNameDraft(e.target.value)}
                    className="mt-1 h-10 w-full rounded-xl border border-border bg-background px-3 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-foreground">
                    Tagline
                  </label>
                  <input
                    type="text"
                    required
                    value={shopTaglineDraft ?? activeShop.tagline}
                    onChange={(e) => setShopTaglineDraft(e.target.value)}
                    className="mt-1 h-10 w-full rounded-xl border border-border bg-background px-3 text-sm"
                  />
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-bold text-foreground">
                      District
                    </label>
                    <select
                      value={shopDistrictDraft ?? activeShop.district}
                      onChange={(e) =>
                        setShopDistrictDraft(e.target.value as District)
                      }
                      className="mt-1 h-10 w-full rounded-xl border border-border bg-background px-3 text-sm"
                    >
                      {DISTRICTS.map((d) => (
                        <option key={d} value={d}>
                          {d}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-foreground">
                      Delivery fee (LKR)
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={shopFeeDraft ?? String(activeShop.deliveryFee)}
                      onChange={(e) => setShopFeeDraft(e.target.value)}
                      className="mt-1 h-10 w-full rounded-xl border border-border bg-background px-3 text-sm"
                    />
                  </div>
                </div>
                <label className="flex items-center gap-2 text-xs font-medium text-foreground">
                  <input
                    type="checkbox"
                    checked={shopCodDraft ?? activeShop.codAvailable}
                    onChange={(e) => setShopCodDraft(e.target.checked)}
                    className="accent-primary"
                  />
                  Enable Cash on Delivery
                </label>

                <button
                  type="submit"
                  className="mt-2 min-h-11 rounded-full bg-primary px-6 text-sm font-semibold text-primary-foreground"
                >
                  Save shop info
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </AppShell>
  );
}

export default function SellerDashboardPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-[1200px] px-4 py-8 text-sm text-muted-foreground">
          Loading seller studio...
        </div>
      }
    >
      <SellerDashboardContent />
    </Suspense>
  );
}
