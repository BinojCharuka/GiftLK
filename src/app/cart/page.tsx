"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { GiftImage } from "@/components/shared/GiftImage";
import {
  Banknote,
  CheckCircle2,
  ChevronLeft,
  CreditCard,
  Landmark,
  Minus,
  Plus,
  ShoppingBag,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { useGiftStore } from "@/context/GiftStoreContext";
import { DISTRICTS, formatRs } from "@/data/mockData";
import { isValidSriLankaPhone, normalizeSriLankaPhoneDigits } from "@/lib/phone";
import { AppShell } from "@/components/shared/AppShell";
import { cn } from "@/lib/utils";
import type { District, Order, PaymentMethod } from "@/types";

type CheckoutStage = "cart" | "payment" | "confirmed";

export default function CartAndCheckoutPage() {
  const {
    user,
    isAuthenticated,
    permissions,
    cart,
    cartSubtotal,
    savedAddresses,
    updateCartQuantity,
    removeFromCart,
    placeOrder,
  } = useGiftStore();

  const defaultAddr =
    savedAddresses.find((a) => a.isDefault) ?? savedAddresses[0];

  const [stage, setStage] = useState<CheckoutStage>("cart");
  const [submittingOrder, setSubmittingOrder] = useState(false);
  const [customerName, setCustomerName] = useState(
    user.role === "GUEST" ? "" : user.name
  );
  const [phone, setPhone] = useState(user.phone);
  const [district, setDistrict] = useState<District>(
    defaultAddr?.district ?? "Kandy"
  );
  const [deliveryAddress, setDeliveryAddress] = useState(
    defaultAddr ? `${defaultAddr.street}, ${defaultAddr.city}` : ""
  );
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("cod");
  const [cardNumber, setCardNumber] = useState("");
  const [cardExpiry, setCardExpiry] = useState("");
  const [cardCvc, setCardCvc] = useState("");
  const [bankRef, setBankRef] = useState("");
  const [formError, setFormError] = useState("");
  const [confirmedOrder, setConfirmedOrder] = useState<Order | null>(null);

  const deliveryFee = useMemo(
    () => (cart.length === 0 ? 0 : district === "Colombo" ? 300 : 350),
    [cart.length, district]
  );

  const grandTotal = cartSubtotal + deliveryFee;

  const handleCheckoutSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!isAuthenticated) {
      setFormError("Please sign in to place your order.");
      toast.error("Sign in required to complete checkout");
      return;
    }
    if (permissions.isSuspended) {
      setFormError("Suspended accounts cannot place new orders.");
      return;
    }
    if (!customerName.trim() || !isValidSriLankaPhone(phone)) {
      setFormError(
        "Please enter a valid recipient name and 9-digit Sri Lankan mobile number."
      );
      return;
    }
    if (!deliveryAddress.trim()) {
      setFormError("Please enter your street delivery address.");
      return;
    }
    if (
      paymentMethod === "card" &&
      (cardNumber.replace(/\D/g, "").length < 12 ||
        !cardExpiry.trim() ||
        cardCvc.trim().length < 3)
    ) {
      setFormError("Please enter complete card details for PayHere checkout.");
      return;
    }
    setFormError("");
    setSubmittingOrder(true);
    const res = await placeOrder({
      customerName: customerName.trim(),
      phone: normalizeSriLankaPhoneDigits(phone) || phone.trim(),
      district,
      deliveryAddress: deliveryAddress.trim(),
      paymentMethod,
    });
    setSubmittingOrder(false);
    if (!res.ok || !res.order) {
      setFormError(res.error || "Could not place order. Please try again.");
      return;
    }
    setConfirmedOrder(res.order);
    setStage("confirmed");
    toast.success(`Order #${res.order.orderNumber} placed!`);
  };

  return (
    <AppShell showMobileBottomNav={stage !== "payment"}>
      <div className="mx-auto max-w-[1200px] px-4 pt-5 md:px-6 md:pt-8">
        {stage === "confirmed" && confirmedOrder ? (
          <div className="mx-auto max-w-[540px] rounded-2xl border border-border bg-card p-6 text-center md:p-8">
            <div className="mx-auto flex size-14 items-center justify-center rounded-full bg-pastel-sage text-foreground">
              <CheckCircle2 className="size-7 text-primary" aria-hidden="true" />
            </div>
            <h1 className="mt-4 text-2xl font-extrabold tracking-tight text-foreground">
              Order confirmed
            </h1>
            <p className="mt-1.5 text-sm text-muted-foreground">
              Order #{confirmedOrder.orderNumber} has been sent to{" "}
              <span className="font-semibold text-foreground">
                {confirmedOrder.shopName}
              </span>
              .
            </p>

            <div className="mt-6 rounded-2xl border border-border bg-background p-4 text-left text-sm">
              <div className="flex justify-between py-1">
                <span className="text-muted-foreground">Recipient</span>
                <span className="font-semibold text-foreground">
                  {confirmedOrder.customerName}
                </span>
              </div>
              <div className="flex justify-between py-1">
                <span className="text-muted-foreground">Delivery</span>
                <span className="font-semibold text-foreground">
                  {confirmedOrder.district}
                </span>
              </div>
              <div className="flex justify-between py-1">
                <span className="text-muted-foreground">Payment</span>
                <span className="font-semibold text-foreground">
                  {confirmedOrder.paymentMethod === "cod"
                    ? "Cash on Delivery"
                    : confirmedOrder.paymentMethod === "card"
                    ? "Card / PayHere"
                    : "Bank Transfer"}
                </span>
              </div>
              <div className="mt-2 flex justify-between border-t border-border pt-2.5">
                <span className="font-bold text-foreground">Total</span>
                <span className="tabular-nums font-extrabold text-primary">
                  {formatRs(confirmedOrder.total)}
                </span>
              </div>
            </div>

            <div className="mt-6 flex flex-col gap-2.5 sm:flex-row">
              <Link
                href="/profile?tab=orders"
                className="inline-flex min-h-11 flex-1 items-center justify-center rounded-full bg-primary px-6 text-sm font-semibold text-primary-foreground"
              >
                Track in My orders
              </Link>
              <Link
                href="/"
                className="inline-flex min-h-11 flex-1 items-center justify-center rounded-full border border-primary bg-card px-6 text-sm font-semibold text-primary"
              >
                Continue shopping
              </Link>
            </div>
          </div>
        ) : stage === "payment" ? (
          <div>
            <button
              type="button"
              onClick={() => setStage("cart")}
              className="mb-4 inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-3.5 py-1.5 text-xs font-semibold text-foreground hover:border-primary/40"
            >
              <ChevronLeft className="size-3.5" aria-hidden="true" />
              Back to cart
            </button>

            <h1 className="text-2xl font-extrabold tracking-tight text-foreground md:text-[28px]">
              Delivery &amp; payment
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Choose islandwide courier details and your preferred Sri Lankan
              payment method.
            </p>

            {formError && (
              <div
                role="alert"
                className="mt-4 rounded-2xl border border-primary/40 bg-primary-soft px-4 py-3 text-xs font-semibold text-primary"
              >
                {formError}
              </div>
            )}

            <form
              onSubmit={handleCheckoutSubmit}
              className="mt-5 grid grid-cols-1 gap-6 md:grid-cols-[1.5fr_1fr] md:items-start"
            >
              <div className="flex flex-col gap-5">
                {/* Delivery Address Card */}
                <fieldset className="rounded-2xl border border-border bg-card p-5">
                  <legend className="px-1 text-base font-bold text-foreground">
                    Delivery details
                  </legend>

                  {savedAddresses.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-2">
                      {savedAddresses.map((addr) => (
                        <button
                          key={addr.id}
                          type="button"
                          onClick={() => {
                            setCustomerName(addr.recipient);
                            setDistrict(addr.district);
                            setDeliveryAddress(`${addr.street}, ${addr.city}`);
                          }}
                          className="rounded-full border border-border bg-background px-3 py-1 text-xs font-medium text-foreground hover:border-primary"
                        >
                          Use {addr.label}
                        </button>
                      ))}
                    </div>
                  )}

                  <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div>
                      <label
                        htmlFor="checkout-name"
                        className="block text-xs font-bold text-foreground"
                      >
                        Recipient full name
                      </label>
                      <input
                        id="checkout-name"
                        name="name"
                        type="text"
                        autoComplete="name"
                        required
                        value={customerName}
                        onChange={(e) => setCustomerName(e.target.value)}
                        className="mt-1.5 h-11 w-full rounded-xl border border-border bg-background px-3.5 text-sm"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="checkout-phone"
                        className="block text-xs font-bold text-foreground"
                      >
                        Mobile number
                      </label>
                      <div className="mt-1.5 flex h-11 items-center overflow-hidden rounded-xl border border-border bg-background">
                        <span className="border-r border-border px-3 text-xs font-semibold text-foreground">
                          +94
                        </span>
                        <input
                          id="checkout-phone"
                          name="phone"
                          type="tel"
                          inputMode="tel"
                          autoComplete="tel-national"
                          required
                          value={phone}
                          onChange={(e) => setPhone(e.target.value)}
                          className="h-full min-w-0 flex-1 bg-transparent px-3 text-sm focus:outline-none"
                        />
                      </div>
                    </div>
                  </div>

                  <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div>
                      <label
                        htmlFor="checkout-district"
                        className="block text-xs font-bold text-foreground"
                      >
                        District
                      </label>
                      <select
                        id="checkout-district"
                        name="district"
                        value={district}
                        onChange={(e) =>
                          setDistrict(e.target.value as District)
                        }
                        className="mt-1.5 h-11 w-full rounded-xl border border-border bg-background px-3 text-sm"
                      >
                        {DISTRICTS.map((d) => (
                          <option key={d} value={d}>
                            {d}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="mt-4">
                    <label
                      htmlFor="checkout-address"
                      className="block text-xs font-bold text-foreground"
                    >
                      Delivery address
                    </label>
                    <textarea
                      id="checkout-address"
                      name="street-address"
                      autoComplete="street-address"
                      rows={2}
                      required
                      value={deliveryAddress}
                      onChange={(e) => setDeliveryAddress(e.target.value)}
                      placeholder="House number, street, landmark"
                      className="mt-1.5 w-full rounded-xl border border-border bg-background p-3 text-sm"
                    />
                  </div>
                </fieldset>

                {/* Payment Method Card */}
                <fieldset className="rounded-2xl border border-border bg-card p-5">
                  <legend className="px-1 text-base font-bold text-foreground">
                    Payment method
                  </legend>

                  <div className="mt-3 flex flex-col gap-3">
                    <label
                      className={cn(
                        "flex cursor-pointer items-start gap-3.5 rounded-2xl border p-4 transition-colors",
                        paymentMethod === "cod"
                          ? "border-primary bg-primary-soft/50"
                          : "border-border bg-background"
                      )}
                    >
                      <input
                        type="radio"
                        name="paymentMethod"
                        value="cod"
                        checked={paymentMethod === "cod"}
                        onChange={() => setPaymentMethod("cod")}
                        className="mt-1 accent-primary"
                      />
                      <div className="flex-1">
                        <div className="flex items-center gap-2">
                          <Banknote
                            className="size-4 text-primary"
                            aria-hidden="true"
                          />
                          <span className="text-sm font-bold text-foreground">
                            Cash on Delivery (COD)
                          </span>
                        </div>
                        <p className="mt-0.5 text-xs text-muted-foreground">
                          Pay in LKR cash when your gift box arrives at the
                          door.
                        </p>
                      </div>
                    </label>

                    <label
                      className={cn(
                        "flex cursor-pointer items-start gap-3.5 rounded-2xl border p-4 transition-colors",
                        paymentMethod === "card"
                          ? "border-primary bg-primary-soft/50"
                          : "border-border bg-background"
                      )}
                    >
                      <input
                        type="radio"
                        name="paymentMethod"
                        value="card"
                        checked={paymentMethod === "card"}
                        onChange={() => setPaymentMethod("card")}
                        className="mt-1 accent-primary"
                      />
                      <div className="flex-1">
                        <div className="flex items-center gap-2">
                          <CreditCard
                            className="size-4 text-primary"
                            aria-hidden="true"
                          />
                          <span className="text-sm font-bold text-foreground">
                            Card / PayHere
                          </span>
                        </div>
                        <p className="mt-0.5 text-xs text-muted-foreground">
                          Visa, Mastercard, or LankaQR instant confirmation.
                        </p>
                      </div>
                    </label>

                    {paymentMethod === "card" && (
                      <div className="grid grid-cols-1 gap-3 rounded-2xl border border-border bg-background p-4 sm:grid-cols-3">
                        <div className="sm:col-span-3">
                          <label
                            htmlFor="cc-num"
                            className="block text-xs font-bold text-foreground"
                          >
                            Card number
                          </label>
                          <input
                            id="cc-num"
                            name="cc-number"
                            type="text"
                            inputMode="numeric"
                            autoComplete="cc-number"
                            value={cardNumber}
                            onChange={(e) => setCardNumber(e.target.value)}
                            placeholder="4242 •••• •••• 4242"
                            className="mt-1 h-10 w-full rounded-xl border border-border bg-card px-3 text-sm"
                          />
                        </div>
                        <div className="sm:col-span-2">
                          <label
                            htmlFor="cc-exp"
                            className="block text-xs font-bold text-foreground"
                          >
                            Expiry (MM/YY)
                          </label>
                          <input
                            id="cc-exp"
                            name="cc-exp"
                            type="text"
                            autoComplete="cc-exp"
                            value={cardExpiry}
                            onChange={(e) => setCardExpiry(e.target.value)}
                            placeholder="08/28"
                            className="mt-1 h-10 w-full rounded-xl border border-border bg-card px-3 text-sm"
                          />
                        </div>
                        <div>
                          <label
                            htmlFor="cc-csc"
                            className="block text-xs font-bold text-foreground"
                          >
                            CVC
                          </label>
                          <input
                            id="cc-csc"
                            name="cc-csc"
                            type="text"
                            inputMode="numeric"
                            autoComplete="cc-csc"
                            maxLength={4}
                            value={cardCvc}
                            onChange={(e) => setCardCvc(e.target.value)}
                            placeholder="123"
                            className="mt-1 h-10 w-full rounded-xl border border-border bg-card px-3 text-sm"
                          />
                        </div>
                      </div>
                    )}

                    <label
                      className={cn(
                        "flex cursor-pointer items-start gap-3.5 rounded-2xl border p-4 transition-colors",
                        paymentMethod === "bank"
                          ? "border-primary bg-primary-soft/50"
                          : "border-border bg-background"
                      )}
                    >
                      <input
                        type="radio"
                        name="paymentMethod"
                        value="bank"
                        checked={paymentMethod === "bank"}
                        onChange={() => setPaymentMethod("bank")}
                        className="mt-1 accent-primary"
                      />
                      <div className="flex-1">
                        <div className="flex items-center gap-2">
                          <Landmark
                            className="size-4 text-primary"
                            aria-hidden="true"
                          />
                          <span className="text-sm font-bold text-foreground">
                            Bank Transfer (CEFT / JustPay)
                          </span>
                        </div>
                        <p className="mt-0.5 text-xs text-muted-foreground">
                          Commercial Bank · Acc 1002 8891 04 · Colombo 03
                        </p>
                      </div>
                    </label>

                    {paymentMethod === "bank" && (
                      <div className="rounded-2xl border border-border bg-background p-4">
                        <label
                          htmlFor="bank-ref"
                          className="block text-xs font-bold text-foreground"
                        >
                          Transfer reference (optional)
                        </label>
                        <input
                          id="bank-ref"
                          type="text"
                          value={bankRef}
                          onChange={(e) => setBankRef(e.target.value)}
                          placeholder="e.g. CEFT-994102"
                          className="mt-1 h-10 w-full rounded-xl border border-border bg-card px-3 text-sm"
                        />
                      </div>
                    )}
                  </div>
                </fieldset>
              </div>

              {/* Order Summary Sticky Card */}
              <aside className="rounded-2xl border border-border bg-card p-5 md:sticky md:top-24">
                <h2 className="text-base font-bold text-foreground">
                  Order summary
                </h2>
                <ul className="mt-3 divide-y divide-border text-xs">
                  {cart.map((item) => (
                    <li
                      key={item.id}
                      className="flex items-center justify-between gap-2 py-2.5"
                    >
                      <span className="truncate text-foreground">
                        {item.title} × {item.quantity}
                      </span>
                      <span className="tabular-nums shrink-0 font-semibold text-foreground">
                        {formatRs(item.price * item.quantity)}
                      </span>
                    </li>
                  ))}
                </ul>

                <div className="mt-3 flex flex-col gap-1.5 border-t border-border pt-3 text-xs text-muted-foreground">
                  <div className="flex justify-between">
                    <span>Subtotal</span>
                    <span className="tabular-nums">{formatRs(cartSubtotal)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Delivery ({district})</span>
                    <span className="tabular-nums">{formatRs(deliveryFee)}</span>
                  </div>
                </div>

                <div className="mt-3 flex items-center justify-between border-t border-border pt-3">
                  <span className="text-sm font-bold text-foreground">
                    Total
                  </span>
                  <span className="tabular-nums text-lg font-extrabold text-primary">
                    {formatRs(grandTotal)}
                  </span>
                </div>

                {!isAuthenticated && (
                  <p className="mt-4 rounded-xl border border-primary/30 bg-primary-soft/50 px-3 py-2 text-xs text-foreground">
                    Sign in required before placing an order.{" "}
                    <Link
                      href="/auth/login?redirect=%2Fcart"
                      className="font-bold text-primary underline"
                    >
                      Log in now
                    </Link>
                  </p>
                )}

                <button
                  type="submit"
                  disabled={submittingOrder || !isAuthenticated}
                  className="mt-5 min-h-12 w-full rounded-full bg-primary px-6 text-sm font-semibold text-primary-foreground transition-opacity hover:opacity-95 disabled:opacity-60"
                >
                  {submittingOrder
                    ? "Placing order..."
                    : `Place order · ${formatRs(grandTotal)}`}
                </button>
              </aside>
            </form>
          </div>
        ) : (
          /* CART LIST STAGE */
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight text-foreground md:text-[28px]">
              Your cart
            </h1>

            {cart.length === 0 ? (
              <div className="mt-6 rounded-2xl border border-border bg-card p-8 text-center">
                <ShoppingBag
                  className="mx-auto size-10 text-muted-foreground"
                  aria-hidden="true"
                />
                <p className="mt-3 text-base font-bold text-foreground">
                  Your cart is empty
                </p>
                <p className="mt-1 text-sm text-muted-foreground">
                  Explore ready-made gift boxes or craft your own custom hamper.
                </p>
                <div className="mt-5 flex flex-wrap justify-center gap-3">
                  <Link
                    href="/explore"
                    className="inline-flex min-h-11 items-center rounded-full border border-primary bg-card px-6 text-sm font-semibold text-primary"
                  >
                    Explore gifts
                  </Link>
                  <Link
                    href="/build"
                    className="inline-flex min-h-11 items-center rounded-full bg-primary px-6 text-sm font-semibold text-primary-foreground"
                  >
                    Build your box
                  </Link>
                </div>
              </div>
            ) : (
              <div className="mt-5 grid grid-cols-1 gap-6 md:grid-cols-[1.6fr_1fr] md:items-start">
                <div className="flex flex-col gap-3">
                  {cart.map((item) => (
                    <div
                      key={item.id}
                      className="flex items-center gap-3.5 rounded-2xl border border-border bg-card p-3.5 md:p-4"
                    >
                      <div
                        className="relative size-16 shrink-0 overflow-hidden rounded-xl sm:size-20"
                        style={{ backgroundColor: item.pastelBg }}
                      >
                        <GiftImage
                          src={item.image}
                          alt={item.title}
                          fill
                          priorityRole="lazy"
                          sizes="(max-width: 640px) 64px, 80px"
                          className="object-cover"
                        />
                      </div>

                      <div className="min-w-0 flex-1">
                        <h2 className="truncate text-sm font-bold text-foreground md:text-base">
                          {item.title}
                        </h2>
                        <p className="mt-0.5 truncate text-xs text-muted-foreground">
                          {item.subtitle}
                        </p>
                        {item.cardMessage && (
                          <p className="mt-1 truncate text-xs italic text-muted-foreground">
                            Card: &ldquo;{item.cardMessage}&rdquo;
                          </p>
                        )}
                        <p className="tabular-nums mt-1.5 text-sm font-bold text-primary">
                          {formatRs(item.price * item.quantity)}
                        </p>
                      </div>

                      <div className="flex flex-col items-end gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            removeFromCart(item.id);
                            toast.info(`Removed ${item.title}`);
                          }}
                          aria-label={`Remove ${item.title} from cart`}
                          className="p-1.5 text-muted-foreground hover:text-primary"
                        >
                          <Trash2 className="size-4" aria-hidden="true" />
                        </button>
                        <div className="flex items-center gap-1.5 rounded-full border border-border bg-background px-1.5 py-1">
                          <button
                            type="button"
                            onClick={() => updateCartQuantity(item.id, -1)}
                            aria-label={`Decrease quantity of ${item.title}`}
                            className="flex size-7 items-center justify-center rounded-full hover:bg-card"
                          >
                            <Minus className="size-3.5" aria-hidden="true" />
                          </button>
                          <span className="tabular-nums min-w-[20px] text-center text-xs font-bold">
                            {item.quantity}
                          </span>
                          <button
                            type="button"
                            onClick={() => updateCartQuantity(item.id, 1)}
                            aria-label={`Increase quantity of ${item.title}`}
                            className="flex size-7 items-center justify-center rounded-full hover:bg-card"
                          >
                            <Plus className="size-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>

                <aside className="rounded-2xl border border-border bg-card p-5 md:sticky md:top-24">
                  <h2 className="text-base font-bold text-foreground">
                    Summary
                  </h2>
                  <div className="mt-4 flex flex-col gap-2 text-sm">
                    <div className="flex justify-between text-muted-foreground">
                      <span>Subtotal</span>
                      <span className="tabular-nums font-medium text-foreground">
                        {formatRs(cartSubtotal)}
                      </span>
                    </div>
                    <div className="flex justify-between text-muted-foreground">
                      <span>Courier ({district})</span>
                      <span className="tabular-nums font-medium text-foreground">
                        {formatRs(deliveryFee)}
                      </span>
                    </div>
                    <div className="mt-2 flex justify-between border-t border-border pt-3 text-base font-bold text-foreground">
                      <span>Estimated total</span>
                      <span className="tabular-nums text-primary">
                        {formatRs(grandTotal)}
                      </span>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => setStage("payment")}
                    className="mt-5 min-h-12 w-full rounded-full bg-primary px-6 text-sm font-semibold text-primary-foreground transition-opacity hover:opacity-95"
                  >
                    Proceed to checkout
                  </button>
                </aside>
              </div>
            )}
          </div>
        )}
      </div>
    </AppShell>
  );
}
