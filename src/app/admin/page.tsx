"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { GiftImage } from "@/components/shared/GiftImage";
import {
  Activity,
  AlertCircle,
  Ban,
  BarChart3,
  CheckCircle2,
  ClipboardList,
  Eye,
  Package,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Star,
  Store,
  Trash2,
  UserCheck,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { useGiftStore } from "@/context/GiftStoreContext";
import { formatRs } from "@/data/mockData";
import { formatSriLankaPhoneDisplay } from "@/lib/phone";
import { AppShell } from "@/components/shared/AppShell";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import type {
  AdminUserRecord,
  SellerApplication,
  SellerApplicationStatus,
} from "@/types";

type AdminTab =
  | "overview"
  | "customers"
  | "sellers"
  | "applications"
  | "shops"
  | "products"
  | "orders"
  | "reviews"
  | "audit"
  | "analytics";

export default function AdminDashboardPage() {
  const {
    authLoading,
    user,
    isAuthenticated,
    permissions,
    adminOverview,
    adminApplications,
    adminLoading,
    adminError,
    refreshAdminOverview,
    refreshAdminApplications,
    updateSellerApplication,
    updateUserAccountStatus,
    toggleShopVerified,
    toggleShopStatus,
    adminRemoveProduct,
    adminRemoveReview,
  } = useGiftStore();

  const [activeTab, setActiveTab] = useState<AdminTab>("overview");
  const [confirmRemoveId, setConfirmRemoveId] = useState<string | null>(null);
  const [rejectingId, setRejectingId] = useState<string | null>(null);
  const [rejectionReason, setRejectionReason] = useState("");
  const [userSearch, setUserSearch] = useState("");
  const [appFilter, setAppFilter] = useState<"ALL" | SellerApplicationStatus>(
    "ALL"
  );
  const [refreshingApps, setRefreshingApps] = useState(false);
  const [processingAppId, setProcessingAppId] = useState<string | null>(null);
  const appMutationInFlightRef = useRef<string | null>(null);
  const [inspectingApp, setInspectingApp] = useState<SellerApplication | null>(
    null
  );

  useEffect(() => {
    if (isAuthenticated && user.role === "ADMIN" && user.status === "ACTIVE") {
      void refreshAdminOverview();
    }
  }, [isAuthenticated, refreshAdminOverview, user.role, user.status]);

  useEffect(() => {
    if (
      activeTab === "applications" &&
      isAuthenticated &&
      user.role === "ADMIN" &&
      user.status === "ACTIVE"
    ) {
      void refreshAdminApplications();
    }
  }, [
    activeTab,
    isAuthenticated,
    refreshAdminApplications,
    user.role,
    user.status,
  ]);

  const customers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    return (adminOverview?.users ?? []).filter(
      (u) =>
        u.role === "CUSTOMER" &&
        (!q ||
          u.name.toLowerCase().includes(q) ||
          (u.email?.toLowerCase().includes(q) ?? false))
    );
  }, [adminOverview?.users, userSearch]);

  const sellers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    return (adminOverview?.users ?? []).filter(
      (u) =>
        u.role === "SELLER" &&
        (!q ||
          u.name.toLowerCase().includes(q) ||
          (u.email?.toLowerCase().includes(q) ?? false))
    );
  }, [adminOverview?.users, userSearch]);

  const allReviews = useMemo(() => {
    return (adminOverview?.products ?? []).flatMap((product) =>
      product.reviews.map((rev) => ({
        ...rev,
        productTitle: product.title,
        shopName: product.shopName,
      }))
    );
  }, [adminOverview?.products]);

  const applicationsList = useMemo(() => {
    return adminApplications.length > 0
      ? adminApplications
      : adminOverview?.sellerApplications ?? [];
  }, [adminApplications, adminOverview?.sellerApplications]);

  const filteredApplications = useMemo(() => {
    if (appFilter === "ALL") return applicationsList;
    return applicationsList.filter((a) => a.status === appFilter);
  }, [appFilter, applicationsList]);

  const formatSubmittedTimestamp = (app: SellerApplication) => {
    if (app.createdAt) {
      const parsed = new Date(app.createdAt);
      if (!Number.isNaN(parsed.getTime())) {
        return parsed.toLocaleString("en-LK", {
          dateStyle: "medium",
          timeStyle: "short",
        });
      }
    }
    return app.submittedAt || "Recently";
  };

  const handleManualRefresh = async () => {
    setRefreshingApps(true);
    const [okOverview, okApps] = await Promise.all([
      refreshAdminOverview(),
      refreshAdminApplications(),
    ]);
    setRefreshingApps(false);
    if (okOverview && okApps) {
      toast.success("Admin data refreshed");
    } else {
      toast.error("Could not refresh all Admin data");
    }
  };

  if (authLoading) {
    return (
      <AppShell showMobileBottomNav>
        <div className="mx-auto max-w-[1200px] px-4 py-12 text-center text-sm text-muted-foreground">
          Verifying administrator permissions...
        </div>
      </AppShell>
    );
  }

  if (!isAuthenticated) {
    return (
      <AppShell showMobileBottomNav>
        <div className="mx-auto max-w-md px-4 py-12">
          <div className="rounded-3xl border border-border bg-card p-8 text-center">
            <ShieldCheck
              className="mx-auto size-10 text-primary"
              aria-hidden="true"
            />
            <h1 className="mt-4 text-xl font-extrabold text-foreground">
              Administrator sign-in required
            </h1>
            <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
              Sign in with an authorized GiftLK administrator account to manage
              marketplace users, seller applications, and moderation.
            </p>
            <Link
              href="/auth/login?redirect=%2Fadmin"
              className="mt-6 inline-flex min-h-11 w-full items-center justify-center rounded-full bg-primary px-6 text-sm font-semibold text-primary-foreground"
            >
              Log in
            </Link>
          </div>
        </div>
      </AppShell>
    );
  }

  if (!permissions.canAccessAdmin || user.role !== "ADMIN") {
    return (
      <AppShell showMobileBottomNav>
        <div className="mx-auto max-w-md px-4 py-12">
          <div className="rounded-3xl border border-primary/30 bg-card p-8 text-center">
            <ShieldAlert
              className="mx-auto size-10 text-primary"
              aria-hidden="true"
            />
            <h1 className="mt-4 text-xl font-extrabold text-foreground">
              Admin access denied
            </h1>
            <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
              Your account ({user.role}) does not have permission to access the
              GiftLK Admin Console.
            </p>
            <Link
              href={user.role === "SELLER" ? "/seller" : "/"}
              className="mt-6 inline-flex min-h-11 w-full items-center justify-center rounded-full border border-primary bg-card px-6 text-sm font-semibold text-primary"
            >
              {user.role === "SELLER" ? "Go to Seller Studio" : "Back to Home"}
            </Link>
          </div>
        </div>
      </AppShell>
    );
  }

  if (!adminOverview) {
    if (adminError) {
      return (
        <AppShell showMobileBottomNav>
          <div className="mx-auto max-w-md px-4 py-12">
            <div className="rounded-3xl border border-primary/30 bg-card p-8 text-center">
              <AlertCircle
                className="mx-auto size-10 text-primary"
                aria-hidden="true"
              />
              <h1 className="mt-4 text-lg font-extrabold text-foreground">
                Could not load Admin Console
              </h1>
              <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
                {adminError}
              </p>
              <button
                type="button"
                disabled={adminLoading}
                onClick={() => void refreshAdminOverview()}
                className="mt-6 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-full bg-primary px-6 text-sm font-semibold text-primary-foreground disabled:opacity-60"
              >
                <RefreshCw
                  className={cn("size-4", adminLoading && "animate-spin")}
                  aria-hidden="true"
                />
                {adminLoading ? "Retrying..." : "Retry"}
              </button>
            </div>
          </div>
        </AppShell>
      );
    }

    return (
      <AppShell showMobileBottomNav>
        <div className="mx-auto max-w-[1200px] px-4 py-12 text-center text-sm text-muted-foreground">
          Loading Admin Control Panel...
        </div>
      </AppShell>
    );
  }

  const {
    stats,
    shops,
    products,
    orders,
    auditLogs = [],
  } = adminOverview;
  const pendingCount = applicationsList.filter(
    (a) => a.status === "PENDING"
  ).length;

  const tabs: Array<{ id: AdminTab; label: string }> = [
    { id: "overview", label: "Overview" },
    { id: "applications", label: `Applications (${pendingCount})` },
    { id: "customers", label: `Customers (${customers.length})` },
    { id: "sellers", label: `Sellers (${sellers.length})` },
    { id: "shops", label: `Shops (${shops.length})` },
    { id: "products", label: `Products (${products.length})` },
    { id: "orders", label: `Orders (${orders.length})` },
    { id: "reviews", label: `Reviews (${allReviews.length})` },
    { id: "audit", label: `Audit logs (${auditLogs.length})` },
    { id: "analytics", label: "Analytics" },
  ];

  const renderUserTable = (list: AdminUserRecord[], emptyLabel: string) => (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-3">
        <input
          type="search"
          value={userSearch}
          onChange={(e) => setUserSearch(e.target.value)}
          placeholder="Search name or email..."
          className="h-10 w-full max-w-xs rounded-full border border-border bg-card px-4 text-xs text-foreground placeholder:text-muted-foreground"
        />
      </div>

      <div className="overflow-hidden rounded-2xl border border-border bg-card">
        <div
          className="gift-table-wrap"
          tabIndex={0}
          role="region"
          aria-label="Marketplace users"
        >
          <table className="gift-table text-left text-sm">
            <thead className="border-b border-border bg-background/60 text-xs text-muted-foreground">
              <tr>
                <th scope="col" className="px-4 py-3 font-semibold">
                  Account
                </th>
                <th scope="col" className="px-4 py-3 font-semibold">
                  Role
                </th>
                <th scope="col" className="px-4 py-3 font-semibold">
                  Status
                </th>
                <th scope="col" className="px-4 py-3 font-semibold">
                  Orders
                </th>
                <th scope="col" className="px-4 py-3 font-semibold">
                  Shops
                </th>
                <th scope="col" className="px-4 py-3 font-semibold">
                  Action
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {list.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="px-4 py-8 text-center text-xs text-muted-foreground"
                  >
                    {emptyLabel}
                  </td>
                </tr>
              ) : (
                list.map((u) => {
                  const isSelf = u.id === user.id;
                  const suspended = u.status === "SUSPENDED";
                  return (
                    <tr key={u.id}>
                      <th scope="row" className="px-4 py-3 text-left font-normal">
                        <p className="font-bold text-foreground">
                          {u.name}
                          {u.username ? (
                            <span className="ml-1.5 text-xs font-normal text-muted-foreground">
                              @{u.username}
                            </span>
                          ) : null}
                        </p>
                        <p className="break-all text-xs text-muted-foreground">
                          {u.email ||
                            (u.phone ? formatSriLankaPhoneDisplay(u.phone) : u.id)}
                        </p>
                      </th>
                      <td data-label="Role" className="px-4 py-3 whitespace-nowrap">
                        <span className="inline-flex items-center gap-1 rounded-full bg-background px-2.5 py-0.5 text-xs font-bold text-foreground">
                          <Users className="size-3" aria-hidden="true" />
                          {u.role}
                        </span>
                      </td>
                      <td data-label="Status" className="px-4 py-3 whitespace-nowrap">
                        <span
                          className={cn(
                            "rounded-full px-2.5 py-0.5 text-xs font-semibold",
                            suspended
                              ? "bg-primary-soft text-primary"
                              : "bg-pastel-sage text-foreground"
                          )}
                        >
                          {u.status}
                        </span>
                      </td>
                      <td
                        data-label="Orders"
                        className="tabular-nums px-4 py-3 text-xs text-muted-foreground whitespace-nowrap"
                      >
                        {u._count?.orders ?? 0}
                      </td>
                      <td
                        data-label="Shops"
                        className="tabular-nums px-4 py-3 text-xs text-muted-foreground whitespace-nowrap"
                      >
                        {u._count?.shops ?? 0}
                      </td>
                      <td data-label="Action" className="px-4 py-3 whitespace-nowrap">
                        {isSelf ? (
                          <span className="text-xs text-muted-foreground">
                            Current admin
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={async () => {
                              const nextStatus = suspended
                                ? "ACTIVE"
                                : "SUSPENDED";
                              const res = await updateUserAccountStatus(
                                u.id,
                                nextStatus
                              );
                              if (res.ok) {
                                toast.success(
                                  `${u.name} marked ${nextStatus}`
                                );
                              } else {
                                toast.error(res.error || "Update failed");
                              }
                            }}
                            className={cn(
                              "inline-flex min-h-8 items-center gap-1 rounded-full border px-3 text-xs font-semibold",
                              suspended
                                ? "border-primary text-primary"
                                : "border-border text-foreground hover:border-primary"
                            )}
                          >
                            {suspended ? (
                              <>
                                <UserCheck
                                  className="size-3.5"
                                  aria-hidden="true"
                                />
                                Reactivate
                              </>
                            ) : (
                              <>
                                <Ban className="size-3.5" aria-hidden="true" />
                                Suspend
                              </>
                            )}
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );

  return (
    <AppShell showMobileBottomNav>
      <div className="mx-auto max-w-[1200px] px-4 pt-6 md:px-6 md:pt-8">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight text-foreground md:text-[28px]">
              GiftLK Admin Console
            </h1>
            <p className="mt-1 text-xs text-muted-foreground md:text-sm">
              Platform governance, seller approvals, moderation, and audit
              trail.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={adminLoading || refreshingApps}
              onClick={handleManualRefresh}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-border bg-card px-3.5 text-xs font-semibold text-foreground hover:border-primary/40 disabled:opacity-60"
            >
              <RefreshCw
                className={cn(
                  "size-3.5",
                  (adminLoading || refreshingApps) && "animate-spin"
                )}
                aria-hidden="true"
              />
              Refresh
            </button>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-primary-soft px-3.5 py-1.5 text-xs font-bold text-primary">
              <ShieldCheck className="size-4" aria-hidden="true" />
              Admin: {user.name}
            </span>
          </div>
        </div>

        {/* KPI Strip */}
        <div className="mt-5 grid grid-cols-2 gap-3 sm:gap-3.5 md:grid-cols-4 md:gap-5">
          <div className="rounded-2xl border border-border bg-card p-3.5 sm:p-4">
            <p className="text-xs text-muted-foreground">Platform GMV</p>
            <p className="tabular-nums mt-1 truncate text-base font-extrabold text-primary sm:text-xl">
              {formatRs(stats.totalGmv)}
            </p>
          </div>
          <div className="rounded-2xl border border-border bg-card p-3.5 sm:p-4">
            <p className="text-xs text-muted-foreground">
              Customers · Sellers
            </p>
            <p className="tabular-nums mt-1 text-base font-extrabold text-foreground sm:text-xl">
              {stats.customerCount ?? customers.length} ·{" "}
              {stats.sellerCount ?? sellers.length}
            </p>
          </div>
          <div className="rounded-2xl border border-border bg-card p-3.5 sm:p-4">
            <p className="text-xs text-muted-foreground">Pending approvals</p>
            <p className="tabular-nums mt-1 text-base font-extrabold text-foreground sm:text-xl">
              {pendingCount}
            </p>
          </div>
          <div className="rounded-2xl border border-border bg-card p-3.5 sm:p-4">
            <p className="text-xs text-muted-foreground">
              Active shops · Orders
            </p>
            <p className="tabular-nums mt-1 text-base font-extrabold text-foreground sm:text-xl">
              {stats.activeShops} · {stats.totalOrders}
            </p>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div
          className="no-scrollbar mt-5 flex items-center gap-2 overflow-x-auto py-1"
          role="tablist"
          aria-label="Admin sections"
        >
          {tabs.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveTab(tab.id)}
                className={cn(
                  "min-h-9 shrink-0 rounded-full border px-4 py-1.5 text-xs font-semibold transition-colors",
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

        {/* Section Content */}
        <div className="mt-5">
          {activeTab === "overview" && (
            <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
              <div className="rounded-2xl border border-border bg-card p-5">
                <div className="flex items-center justify-between">
                  <h2 className="flex items-center gap-2 text-base font-bold text-foreground">
                    <ClipboardList className="size-4 text-primary" />
                    Pending seller applications
                  </h2>
                  <button
                    type="button"
                    onClick={() => setActiveTab("applications")}
                    className="text-xs font-semibold text-primary hover:underline"
                  >
                    Review all
                  </button>
                </div>
                {applicationsList.filter((a) => a.status === "PENDING")
                  .length === 0 ? (
                  <p className="mt-3 text-xs text-muted-foreground">
                    All seller applications are up to date.
                  </p>
                ) : (
                  <div className="mt-3 flex flex-col gap-2.5">
                    {applicationsList
                      .filter((a) => a.status === "PENDING")
                      .slice(0, 4)
                      .map((app) => (
                        <div
                          key={app.id}
                          className="flex items-center justify-between gap-2 rounded-xl border border-border bg-background p-3 text-xs"
                        >
                          <div>
                            <p className="font-bold text-foreground">
                              {app.shopName}
                            </p>
                            <p className="text-muted-foreground">
                              {app.ownerName} · {app.district} · {app.category}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => setActiveTab("applications")}
                            className="rounded-full bg-primary px-3 py-1 font-semibold text-primary-foreground"
                          >
                            Review
                          </button>
                        </div>
                      ))}
                  </div>
                )}
              </div>

              <div className="rounded-2xl border border-border bg-card p-5">
                <div className="flex items-center justify-between">
                  <h2 className="flex items-center gap-2 text-base font-bold text-foreground">
                    <Activity className="size-4 text-primary" />
                    Recent admin actions
                  </h2>
                  <button
                    type="button"
                    onClick={() => setActiveTab("audit")}
                    className="text-xs font-semibold text-primary hover:underline"
                  >
                    Full audit log
                  </button>
                </div>
                {auditLogs.length === 0 ? (
                  <p className="mt-3 text-xs text-muted-foreground">
                    No administrative actions recorded yet.
                  </p>
                ) : (
                  <div className="mt-3 flex flex-col gap-2.5">
                    {auditLogs.slice(0, 5).map((log) => (
                      <div
                        key={log.id}
                        className="rounded-xl border border-border bg-background p-3 text-xs"
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-foreground">
                            {log.action}
                          </span>
                          <span className="text-[11px] text-muted-foreground">
                            {new Date(log.createdAt).toLocaleString()}
                          </span>
                        </div>
                        <p className="mt-0.5 text-muted-foreground">
                          Actor: {log.actor?.name || log.actorId} ·{" "}
                          {log.targetType} ({log.targetId})
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {activeTab === "customers" &&
            renderUserTable(customers, "No registered customers found.")}

          {activeTab === "sellers" &&
            renderUserTable(sellers, "No approved sellers found.")}

          {activeTab === "applications" && (
            <div className="flex flex-col gap-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-border bg-card p-3.5">
                <div className="flex flex-wrap items-center gap-1.5">
                  {(
                    [
                      { id: "ALL", label: `All (${applicationsList.length})` },
                      {
                        id: "PENDING",
                        label: `Pending (${applicationsList.filter((a) => a.status === "PENDING").length})`,
                      },
                      {
                        id: "APPROVED",
                        label: `Approved (${applicationsList.filter((a) => a.status === "APPROVED").length})`,
                      },
                      {
                        id: "REJECTED",
                        label: `Rejected (${applicationsList.filter((a) => a.status === "REJECTED").length})`,
                      },
                    ] as const
                  ).map((chip) => (
                    <button
                      key={chip.id}
                      type="button"
                      onClick={() => setAppFilter(chip.id)}
                      className={cn(
                        "min-h-8 rounded-full border px-3 text-xs font-semibold transition-colors",
                        appFilter === chip.id
                          ? "border-primary bg-primary text-primary-foreground"
                          : "border-border bg-background text-foreground hover:border-primary/40"
                      )}
                    >
                      {chip.label}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  disabled={refreshingApps}
                  onClick={handleManualRefresh}
                  className="inline-flex min-h-8 items-center gap-1.5 rounded-full border border-border bg-background px-3.5 text-xs font-semibold text-foreground hover:border-primary/40 disabled:opacity-60"
                >
                  <RefreshCw
                    className={cn("size-3.5", refreshingApps && "animate-spin")}
                    aria-hidden="true"
                  />
                  Refresh applications
                </button>
              </div>

              {adminError && (
                <div
                  role="alert"
                  className="flex items-center justify-between gap-3 rounded-2xl border border-primary/40 bg-primary-soft px-4 py-3 text-xs text-primary"
                >
                  <span>{adminError}</span>
                  <button
                    type="button"
                    onClick={handleManualRefresh}
                    className="font-bold underline"
                  >
                    Retry
                  </button>
                </div>
              )}

              {filteredApplications.length === 0 ? (
                <div className="rounded-2xl border border-border bg-card p-6 text-center text-xs text-muted-foreground">
                  {appFilter === "PENDING"
                    ? "No pending seller applications awaiting review."
                    : appFilter === "ALL"
                    ? "No seller applications submitted yet."
                    : `No ${appFilter.toLowerCase()} seller applications found.`}
                </div>
              ) : (
                filteredApplications.map((app) => {
                  const isBusy = processingAppId === app.id;
                  const isAnyProcessing = processingAppId !== null;
                  const isApproved = app.status === "APPROVED";
                  return (
                    <div
                      key={app.id}
                      className="rounded-2xl border border-border bg-card p-4"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-4">
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <h2 className="text-sm font-bold text-foreground md:text-base">
                              {app.shopName}
                            </h2>
                            <span
                              className={cn(
                                "rounded-full px-2.5 py-0.5 text-[11px] font-semibold",
                                app.status === "APPROVED"
                                  ? "bg-pastel-sage text-foreground"
                                  : app.status === "REJECTED"
                                  ? "bg-primary-soft text-primary"
                                  : "bg-pastel-honey text-foreground"
                              )}
                            >
                              {app.status}
                            </span>
                            <span className="text-[11px] text-muted-foreground">
                              Submitted: {formatSubmittedTimestamp(app)}
                            </span>
                          </div>
                          <p className="text-xs text-muted-foreground">
                            Applicant: {app.ownerName}
                            {app.user?.email ? ` (${app.user.email})` : ""} ·{" "}
                            {app.district} · {app.category} · {app.phone}
                          </p>
                          {app.shopDescription && (
                            <p className="text-xs text-foreground">
                              {app.shopDescription}
                            </p>
                          )}
                          {(app.shopAddress ||
                            app.businessContact ||
                            app.businessRegNo) && (
                            <p className="text-[11px] text-muted-foreground">
                              {[
                                app.shopAddress &&
                                  `Address: ${app.shopAddress}`,
                                app.businessContact &&
                                  `Contact: ${app.businessContact}`,
                                app.businessRegNo && `BR: ${app.businessRegNo}`,
                              ]
                                .filter(Boolean)
                                .join(" · ")}
                            </p>
                          )}
                          {app.rejectionReason && (
                            <p className="text-xs text-primary">
                              Rejection reason: {app.rejectionReason}
                            </p>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setInspectingApp(app)}
                            className="inline-flex min-h-9 items-center gap-1 rounded-full border border-border bg-background px-3.5 text-xs font-semibold text-foreground hover:border-primary/40"
                          >
                            <Eye className="size-3.5" aria-hidden="true" />
                            Review
                          </button>
                          <button
                            type="button"
                            disabled={isAnyProcessing || isApproved}
                            onClick={async () => {
                              if (appMutationInFlightRef.current || isApproved) {
                                return;
                              }
                              appMutationInFlightRef.current = app.id;
                              setProcessingAppId(app.id);
                              try {
                                const res = await updateSellerApplication(
                                  app.id,
                                  "APPROVED"
                                );
                                if (res.ok) {
                                  if (rejectingId === app.id) {
                                    setRejectingId(null);
                                  }
                                  toast.success(
                                    `${app.shopName} approved — Seller role & shop active!`
                                  );
                                } else {
                                  toast.error(res.error || "Approval failed");
                                }
                              } finally {
                                appMutationInFlightRef.current = null;
                                setProcessingAppId(null);
                              }
                            }}
                            className="min-h-9 rounded-full bg-primary px-4 text-xs font-semibold text-primary-foreground disabled:opacity-55"
                          >
                            {isBusy
                              ? "Saving..."
                              : isApproved
                              ? "Approved"
                              : "Approve"}
                          </button>
                          <button
                            type="button"
                            disabled={isAnyProcessing || isApproved}
                            title={
                              isApproved
                                ? "Approved applications cannot be rejected; suspend the shop instead."
                                : undefined
                            }
                            onClick={() => {
                              if (isAnyProcessing || isApproved) return;
                              setRejectingId(
                                rejectingId === app.id ? null : app.id
                              );
                              setRejectionReason("");
                            }}
                            className="inline-flex min-h-9 items-center gap-1 rounded-full border border-border bg-card px-4 text-xs font-semibold text-foreground hover:border-primary/40 disabled:cursor-not-allowed disabled:opacity-55"
                          >
                            <ShieldAlert
                              className="size-3.5"
                              aria-hidden="true"
                            />
                            Reject
                          </button>
                        </div>
                      </div>

                      {rejectingId === app.id && !isApproved && (
                        <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-border pt-3">
                          <input
                            type="text"
                            value={rejectionReason}
                            onChange={(e) => setRejectionReason(e.target.value)}
                            placeholder="Reason for rejection (shown to applicant)"
                            className="h-9 min-w-0 w-full rounded-xl border border-border bg-background px-3 text-xs sm:w-auto sm:flex-1"
                          />
                          <button
                            type="button"
                            disabled={isAnyProcessing || isApproved}
                            onClick={async () => {
                              if (appMutationInFlightRef.current || isApproved) {
                                return;
                              }
                              appMutationInFlightRef.current = app.id;
                              setProcessingAppId(app.id);
                              try {
                                const res = await updateSellerApplication(
                                  app.id,
                                  "REJECTED",
                                  rejectionReason.trim() || undefined
                                );
                                if (res.ok) {
                                  setRejectingId(null);
                                  toast.info(`${app.shopName} rejected`);
                                } else {
                                  toast.error(res.error || "Reject failed");
                                }
                              } finally {
                                appMutationInFlightRef.current = null;
                                setProcessingAppId(null);
                              }
                            }}
                            className="min-h-9 rounded-full bg-foreground px-4 text-xs font-semibold text-background disabled:opacity-55"
                          >
                            {isBusy ? "Rejecting..." : "Confirm reject"}
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })
              )}

              <Dialog
                open={Boolean(inspectingApp)}
                onOpenChange={(open) => {
                  if (!open) setInspectingApp(null);
                }}
              >
                <DialogContent className="max-h-[90dvh] overflow-y-auto overscroll-contain rounded-3xl sm:max-w-lg">
                  {inspectingApp && (
                    <>
                      <DialogHeader>
                        <div className="flex flex-wrap items-center gap-2 pr-6">
                          <DialogTitle className="text-lg font-extrabold text-foreground">
                            {inspectingApp.shopName}
                          </DialogTitle>
                          <span
                            className={cn(
                              "rounded-full px-2.5 py-0.5 text-[11px] font-semibold",
                              inspectingApp.status === "APPROVED"
                                ? "bg-pastel-sage text-foreground"
                                : inspectingApp.status === "REJECTED"
                                ? "bg-primary-soft text-primary"
                                : "bg-pastel-honey text-foreground"
                            )}
                          >
                            {inspectingApp.status}
                          </span>
                        </div>
                        <DialogDescription className="text-xs text-muted-foreground">
                          Submitted {formatSubmittedTimestamp(inspectingApp)} ·
                          Application ID: {inspectingApp.id}
                        </DialogDescription>
                      </DialogHeader>

                      <div className="space-y-3 text-xs">
                        <div className="grid grid-cols-1 gap-2.5 rounded-2xl border border-border bg-background/70 p-3.5 sm:grid-cols-2">
                          <div>
                            <p className="text-[11px] text-muted-foreground">
                              Applicant
                            </p>
                            <p className="font-semibold text-foreground">
                              {inspectingApp.ownerName}
                            </p>
                          </div>
                          <div>
                            <p className="text-[11px] text-muted-foreground">
                              Account Email
                            </p>
                            <p className="break-all font-semibold text-foreground">
                              {inspectingApp.user?.email || "Not linked"}
                            </p>
                          </div>
                          <div>
                            <p className="text-[11px] text-muted-foreground">
                              Phone
                            </p>
                            <p className="font-semibold text-foreground">
                              {inspectingApp.phone}
                            </p>
                          </div>
                          <div>
                            <p className="text-[11px] text-muted-foreground">
                              Category · District
                            </p>
                            <p className="font-semibold text-foreground">
                              {inspectingApp.category} ·{" "}
                              {inspectingApp.district}
                            </p>
                          </div>
                          <div className="sm:col-span-2">
                            <p className="text-[11px] text-muted-foreground">
                              Shop Address
                            </p>
                            <p className="font-medium text-foreground">
                              {inspectingApp.shopAddress || "Not provided"}
                            </p>
                          </div>
                          <div>
                            <p className="text-[11px] text-muted-foreground">
                              Business Contact
                            </p>
                            <p className="font-medium text-foreground">
                              {inspectingApp.businessContact ||
                                inspectingApp.phone}
                            </p>
                          </div>
                          <div>
                            <p className="text-[11px] text-muted-foreground">
                              BR Number
                            </p>
                            <p className="font-medium text-foreground">
                              {inspectingApp.businessRegNo || "None provided"}
                            </p>
                          </div>
                          <div className="sm:col-span-2">
                            <p className="text-[11px] text-muted-foreground">
                              Shop Description
                            </p>
                            <p className="mt-0.5 leading-relaxed text-foreground">
                              {inspectingApp.shopDescription || "None provided"}
                            </p>
                          </div>
                          {inspectingApp.additionalInfo && (
                            <div className="sm:col-span-2">
                              <p className="text-[11px] text-muted-foreground">
                                Additional Business Info
                              </p>
                              <p className="mt-0.5 text-foreground">
                                {inspectingApp.additionalInfo}
                              </p>
                            </div>
                          )}
                          {inspectingApp.shopLogo && (
                            <div className="sm:col-span-2">
                              <p className="text-[11px] text-muted-foreground">
                                Shop Logo URL
                              </p>
                              <p className="mt-0.5 break-all text-foreground">
                                {inspectingApp.shopLogo}
                              </p>
                            </div>
                          )}
                          {inspectingApp.rejectionReason && (
                            <div className="sm:col-span-2 rounded-xl bg-primary-soft px-3 py-2 text-primary">
                              Rejection reason: {inspectingApp.rejectionReason}
                            </div>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                          <button
                            type="button"
                            disabled={
                              processingAppId !== null ||
                              inspectingApp.status === "APPROVED"
                            }
                            onClick={async () => {
                              if (
                                appMutationInFlightRef.current ||
                                inspectingApp.status === "APPROVED"
                              ) {
                                return;
                              }
                              appMutationInFlightRef.current = inspectingApp.id;
                              setProcessingAppId(inspectingApp.id);
                              try {
                                const res = await updateSellerApplication(
                                  inspectingApp.id,
                                  "APPROVED"
                                );
                                if (res.ok) {
                                  if (rejectingId === inspectingApp.id) {
                                    setRejectingId(null);
                                  }
                                  toast.success(
                                    `${inspectingApp.shopName} approved — Seller role & shop active!`
                                  );
                                  setInspectingApp(null);
                                } else {
                                  toast.error(res.error || "Approval failed");
                                }
                              } finally {
                                appMutationInFlightRef.current = null;
                                setProcessingAppId(null);
                              }
                            }}
                            className="min-h-10 rounded-full bg-primary px-5 text-xs font-semibold text-primary-foreground disabled:opacity-55"
                          >
                            {processingAppId === inspectingApp.id
                              ? "Saving..."
                              : inspectingApp.status === "APPROVED"
                              ? "Already approved"
                              : "Approve application"}
                          </button>
                          <button
                            type="button"
                            disabled={
                              processingAppId !== null ||
                              inspectingApp.status === "APPROVED"
                            }
                            title={
                              inspectingApp.status === "APPROVED"
                                ? "Approved applications cannot be rejected; suspend the shop instead."
                                : undefined
                            }
                            onClick={() => {
                              if (
                                processingAppId !== null ||
                                inspectingApp.status === "APPROVED"
                              ) {
                                return;
                              }
                              setRejectingId(inspectingApp.id);
                              setInspectingApp(null);
                            }}
                            className="min-h-10 rounded-full border border-border bg-card px-4 text-xs font-semibold text-foreground hover:border-primary/40 disabled:cursor-not-allowed disabled:opacity-55"
                          >
                            Reject
                          </button>
                        </div>
                      </div>
                    </>
                  )}
                </DialogContent>
              </Dialog>
            </div>
          )}

          {activeTab === "shops" && (
            <div className="grid grid-cols-1 gap-3.5 lg:grid-cols-2">
              {shops.map((shop) => (
                <div
                  key={shop.id}
                  className="flex flex-col justify-between gap-3 rounded-2xl border border-border bg-card p-4 sm:flex-row sm:items-center"
                >
                  <div className="flex min-w-0 flex-1 items-center gap-3">
                    <span
                      className="flex size-11 shrink-0 items-center justify-center rounded-full text-xs font-bold text-foreground"
                      style={{ backgroundColor: shop.pastelBg }}
                    >
                      {shop.initials}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <Store className="size-3.5 shrink-0 text-primary" />
                        <p className="truncate text-sm font-bold text-foreground">
                          {shop.name}
                        </p>
                        {shop.verified && (
                          <CheckCircle2
                            className="size-3.5 shrink-0 text-primary"
                            aria-label="Verified"
                          />
                        )}
                      </div>
                      <p className="truncate text-xs text-muted-foreground">
                        {shop.district} · {shop.itemCount} items ·{" "}
                        {shop.owner?.name
                          ? `Owner: ${shop.owner.name}`
                          : "Seeded shop"}{" "}
                        · {shop.status ?? "ACTIVE"}
                      </p>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    <button
                      type="button"
                      onClick={async () => {
                        const res = await toggleShopVerified(shop.id);
                        if (res.ok) {
                          toast.success(
                            `${shop.name} ${
                              shop.verified ? "unverified" : "verified"
                            }`
                          );
                        }
                      }}
                      className={cn(
                        "min-h-8 rounded-full border px-3 text-xs font-semibold transition-colors",
                        shop.verified
                          ? "border-primary bg-primary text-primary-foreground"
                          : "border-primary bg-card text-primary"
                      )}
                    >
                      {shop.verified ? "Verified" : "Verify"}
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        const nextStatus =
                          shop.status === "SUSPENDED" ? "ACTIVE" : "SUSPENDED";
                        const res = await toggleShopStatus(shop.id, nextStatus);
                        if (res.ok) {
                          toast.info(`${shop.name} set to ${nextStatus}`);
                        }
                      }}
                      className="min-h-8 rounded-full border border-border px-3 text-xs font-semibold text-foreground"
                    >
                      {shop.status === "SUSPENDED" ? "Activate" : "Suspend"}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {activeTab === "products" && (
            <div className="flex flex-col gap-3">
              {products.map((product, idx) => {
                const confirming = confirmRemoveId === product.id;
                return (
                  <div
                    key={product.id}
                    className={cn(
                      "flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-card p-3.5 sm:flex-nowrap",
                      idx >= 8 && "gift-defer-card"
                    )}
                  >
                    <div className="flex min-w-0 flex-1 items-center gap-3">
                      <div
                        className="relative size-12 shrink-0 overflow-hidden rounded-xl"
                        style={{ backgroundColor: product.pastelBg }}
                      >
                        <GiftImage
                          src={product.image}
                          alt={product.title}
                          fill
                          priorityRole="lazy"
                          sizes="48px"
                          className="object-cover"
                        />
                      </div>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-bold text-foreground">
                          {product.title}
                        </p>
                        <p className="truncate text-xs text-muted-foreground">
                          {product.shopName} · {product.district} ·{" "}
                          {formatRs(product.price)}
                        </p>
                      </div>
                    </div>

                    {confirming ? (
                      <div className="flex shrink-0 items-center gap-2">
                        <button
                          type="button"
                          onClick={async () => {
                            const res = await adminRemoveProduct(product.id);
                            setConfirmRemoveId(null);
                            if (res.ok) {
                              toast.info(`Removed ${product.title}`);
                            } else {
                              toast.error(res.error || "Removal failed");
                            }
                          }}
                          className="min-h-8 rounded-full bg-primary px-3 text-xs font-semibold text-primary-foreground"
                        >
                          Confirm remove
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmRemoveId(null)}
                          className="min-h-8 rounded-full border border-border px-3 text-xs font-medium"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmRemoveId(product.id)}
                        className="inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-full border border-border px-3.5 text-xs font-semibold text-muted-foreground hover:border-primary hover:text-primary"
                      >
                        <Trash2 className="size-3.5" aria-hidden="true" />
                        Remove
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {activeTab === "orders" && (
            <div className="overflow-hidden rounded-2xl border border-border bg-card">
              <div
                className="gift-table-wrap"
                tabIndex={0}
                role="region"
                aria-label="Platform orders"
              >
                <table className="gift-table text-left text-sm">
                  <thead className="border-b border-border bg-background/60 text-xs text-muted-foreground">
                    <tr>
                      <th scope="col" className="px-4 py-3 font-semibold">
                        Order
                      </th>
                      <th scope="col" className="px-4 py-3 font-semibold">
                        Shop
                      </th>
                      <th scope="col" className="px-4 py-3 font-semibold">
                        Customer
                      </th>
                      <th scope="col" className="px-4 py-3 font-semibold">
                        Status
                      </th>
                      <th scope="col" className="px-4 py-3 font-semibold">
                        Total
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {orders.map((order) => (
                      <tr key={order.id}>
                        <th scope="row" className="px-4 py-3 text-left font-bold text-foreground">
                          #{order.orderNumber} · {order.title}
                        </th>
                        <td
                          data-label="Shop"
                          className="px-4 py-3 text-xs text-muted-foreground"
                        >
                          {order.shopName}
                        </td>
                        <td
                          data-label="Customer"
                          className="px-4 py-3 text-xs text-muted-foreground"
                        >
                          {order.customerName} ({order.district})
                        </td>
                        <td data-label="Status" className="px-4 py-3 whitespace-nowrap">
                          <span className="rounded-full bg-primary-soft px-2.5 py-0.5 text-xs font-semibold text-primary">
                            {order.status}
                          </span>
                        </td>
                        <td
                          data-label="Total"
                          className="tabular-nums px-4 py-3 font-bold text-primary whitespace-nowrap"
                        >
                          {formatRs(order.total)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {activeTab === "reviews" && (
            <div className="flex flex-col gap-3">
              {allReviews.length === 0 ? (
                <div className="rounded-2xl border border-border bg-card p-6 text-center text-xs text-muted-foreground">
                  No product reviews yet.
                </div>
              ) : (
                allReviews.map((rev) => (
                  <div
                    key={rev.id}
                    className="flex flex-col justify-between gap-3 rounded-2xl border border-border bg-card p-4 sm:flex-row sm:items-center sm:gap-4"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="flex flex-wrap items-center gap-1.5 text-xs font-bold text-foreground">
                        <Star className="size-3.5 shrink-0 fill-primary text-primary" />
                        <span>
                          {rev.author} ({rev.rating}★) · {rev.productTitle} (
                          {rev.shopName})
                        </span>
                      </p>
                      <p className="mt-1 text-xs text-muted-foreground">
                        {rev.comment}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        const res = await adminRemoveReview(rev.id);
                        if (res.ok) toast.info("Review deleted");
                      }}
                      className="min-h-8 shrink-0 self-start rounded-full border border-border px-3 text-xs font-semibold text-primary hover:border-primary sm:self-auto"
                    >
                      Delete review
                    </button>
                  </div>
                ))
              )}
            </div>
          )}

          {activeTab === "audit" && (
            <div className="overflow-hidden rounded-2xl border border-border bg-card">
              <div
                className="gift-table-wrap"
                tabIndex={0}
                role="region"
                aria-label="Admin audit logs"
              >
                <table className="gift-table text-left text-xs">
                  <thead className="border-b border-border bg-background/60 text-muted-foreground">
                    <tr>
                      <th scope="col" className="px-4 py-3 font-semibold">
                        Action
                      </th>
                      <th scope="col" className="px-4 py-3 font-semibold">
                        Timestamp
                      </th>
                      <th scope="col" className="px-4 py-3 font-semibold">
                        Actor
                      </th>
                      <th scope="col" className="px-4 py-3 font-semibold">
                        Target
                      </th>
                      <th scope="col" className="px-4 py-3 font-semibold">
                        Details
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {auditLogs.length === 0 ? (
                      <tr>
                        <td
                          colSpan={5}
                          className="px-4 py-8 text-center text-muted-foreground"
                        >
                          No audit logs recorded yet.
                        </td>
                      </tr>
                    ) : (
                      auditLogs.map((log) => (
                        <tr key={log.id}>
                          <th
                            scope="row"
                            className="px-4 py-3 text-left font-bold text-primary whitespace-nowrap"
                          >
                            {log.action}
                          </th>
                          <td
                            data-label="Timestamp"
                            className="px-4 py-3 text-muted-foreground whitespace-nowrap"
                          >
                            {new Date(log.createdAt).toLocaleString()}
                          </td>
                          <td
                            data-label="Actor"
                            className="px-4 py-3 font-semibold text-foreground"
                          >
                            {log.actor?.name || log.actorId}
                          </td>
                          <td
                            data-label="Target"
                            className="px-4 py-3 text-foreground"
                          >
                            {log.targetType}: {log.targetId}
                          </td>
                          <td
                            data-label="Details"
                            className="max-w-xs truncate px-4 py-3 font-mono text-[11px] text-muted-foreground"
                          >
                            {log.detailsJson
                              ? JSON.stringify(log.detailsJson)
                              : "—"}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {activeTab === "analytics" && (
            <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
              <div className="rounded-2xl border border-border bg-card p-5">
                <h2 className="flex items-center gap-2 text-base font-bold text-foreground">
                  <BarChart3 className="size-4 text-primary" />
                  Revenue by district
                </h2>
                <div className="mt-4 flex flex-col gap-3">
                  {(stats.districtBreakdown ?? []).length === 0 ? (
                    <p className="text-xs text-muted-foreground">
                      No district order data yet.
                    </p>
                  ) : (
                    (stats.districtBreakdown ?? []).map((row) => (
                      <div
                        key={row.district}
                        className="flex items-center justify-between text-xs"
                      >
                        <span className="font-semibold text-foreground">
                          {row.district}
                        </span>
                        <span className="tabular-nums font-bold text-primary">
                          {formatRs(row.revenue)}
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </div>

              <div className="rounded-2xl border border-border bg-card p-5">
                <h2 className="flex items-center gap-2 text-base font-bold text-foreground">
                  <Package className="size-4 text-primary" />
                  Platform inventory summary
                </h2>
                <div className="mt-4 flex flex-col gap-2.5 text-xs">
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Total users</span>
                    <span className="font-bold text-foreground">
                      {stats.totalUsers}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Active shops</span>
                    <span className="font-bold text-foreground">
                      {stats.activeShops}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Live products</span>
                    <span className="font-bold text-foreground">
                      {stats.liveListings}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">
                      Customer reviews
                    </span>
                    <span className="font-bold text-foreground">
                      {stats.totalReviews ?? allReviews.length}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Total orders</span>
                    <span className="font-bold text-primary">
                      {stats.totalOrders} ({formatRs(stats.totalGmv)})
                    </span>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </AppShell>
  );
}
