"use client";

import { useState, useEffect, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { useApp } from "@/lib/context";
import { orderApi, vnpayApi } from "@/lib/api";
import { Order } from "@/lib/types";
import BottomNav from "@/components/BottomNav";

function PaymentContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { isAuthenticated, authToken, token } = useApp();

  const currentToken = searchParams.get("token") || token || "";
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<"cash" | "vnpay">(
    "vnpay",
  );
  const [billRequested, setBillRequested] = useState(false);

  // Calculate total from orders
  const baseTotal = orders.reduce(
    (sum, order) => sum + (Number(order.total) || 0),
    0,
  );

  // Auto apply 10% discount if total > 100
  const isAutoDiscount = baseTotal > 100;
  const discountAmount = isAutoDiscount ? (baseTotal * 10) / 100 : 0;
  const finalTotal = Math.max(0, baseTotal - discountAmount);

  useEffect(() => {
    if (!isAuthenticated) {
      router.replace(`/login?token=${currentToken}`);
      return;
    }

    // Load unpaid orders from sessionStorage
    try {
      const unpaidOrders: Order[] = [];
      for (let i = 0; i < sessionStorage.length; i++) {
        const key = sessionStorage.key(i);
        if (key && key.startsWith("order-")) {
          const orderJson = sessionStorage.getItem(key);
          if (orderJson) {
            const parsedOrder = JSON.parse(orderJson) as Order;
            if (!parsedOrder.isPaid) {
              unpaidOrders.push(parsedOrder);
            }
          }
        }
      }

      if (unpaidOrders.length > 0) {
        setOrders(unpaidOrders);
        console.log("Payment page loaded orders:", unpaidOrders);
        // Check if any order already has billRequestedAt
        if (unpaidOrders.some((o) => o.billRequestedAt)) {
          setBillRequested(true);
        }
      } else {
        console.warn("No unpaid orders found in sessionStorage");
        setError("No orders to pay for");
      }
    } catch (err) {
      console.error("Failed to load orders:", err);
      setError("Failed to load orders");
    }
    setLoading(false);
  }, [isAuthenticated, currentToken, router]);

  const handleRequestBill = async () => {
    if (!orders || orders.length === 0) return;

    setProcessing(true);
    try {
      await Promise.all(
        orders.map((order) => {
          const orderId = order.orderId || String(order.id);
          return orderApi.requestBill(
            orderId,
            authToken || undefined,
            currentToken || undefined,
          );
        }),
      );
      setBillRequested(true);

      // Update local storage
      orders.forEach((order) => {
        const key = order.orderId
          ? `order-${order.orderId}`
          : `order-${order.id}`;
        const updated = { ...order, billRequestedAt: new Date().toISOString() };
        sessionStorage.setItem(key, JSON.stringify(updated));
      });

      console.log("Bill requested for all orders");
    } catch (err) {
      console.error("Failed to request bill:", err);
      setError("Failed to request bill");
    } finally {
      setProcessing(false);
    }
  };

  const handlePayment = async () => {
    if (!orders || orders.length === 0) return;

    setProcessing(true);
    setError("");
    try {
      if (paymentMethod === "vnpay") {
        // VNPay integration
        // 1. Use numeric IDs for VNPay (Short, digits only, reliable)
        const orderIds = orders.map((o) => String(o.id));

        // 2. Persist order info because VNPay ReturnURL/TxnRef has strict limits
        localStorage.setItem("vnpay_token", currentToken);
        localStorage.setItem("vnpay_order_ids", JSON.stringify(orderIds));

        // 3. Prepare amount (VNPay expects VND)
        const totalVnd = Math.round(finalTotal * 25000);

        // 4. Use a clean return URL
        // Prefer explicit env variable for production stability, fallback to current origin
        const frontendBaseUrl = process.env.NEXT_PUBLIC_CUSTOMER_FRONTEND_URL || window.location.origin;
        const returnUrl = `${frontendBaseUrl}/payment/vnpay-return`;

        const response = await vnpayApi.createPayment({
          orderIds,
          totalAmount: totalVnd,
          returnUrl,
        });

        if (response.success && response.paymentUrl) {
          window.location.href = response.paymentUrl;
          return; // Redirecting, so we don't need to do anything else
        } else {
          throw new Error("Failed to create VNPay payment URL");
        }
      }

      // Simulate payment processing for other methods
      await new Promise((resolve) => setTimeout(resolve, 1500));

      // Mark all orders as paid
      try {
        await Promise.all(
          orders.map((order) => {
            const orderId = order.orderId || String(order.id);

            const orderTotal = Number(order.total) || 0;
            // Calculate per-order discount if total > 100
            const perOrderDiscountAmount = isAutoDiscount
              ? orderTotal * 0.1
              : 0;
            const perOrderFinalTotal = orderTotal - perOrderDiscountAmount;

            const perOrderPaymentData = {
              paymentMethod,
              discountPercentage: isAutoDiscount ? 10 : 0,
              discountAmount: perOrderDiscountAmount,
              finalTotal: perOrderFinalTotal,
            };

            // Update session storage
            const orderKey = order.orderId
              ? `order-${order.orderId}`
              : `order-${order.id}`;
            const updatedOrder = {
              ...order,
              isPaid: true,
              paidAt: new Date().toISOString(),
              updatedAt: new Date().toISOString(),
              ...perOrderPaymentData,
            };
            sessionStorage.setItem(orderKey, JSON.stringify(updatedOrder));

            return orderApi.markAsPaid(
              orderId,
              perOrderPaymentData,
              authToken || undefined,
              currentToken || undefined,
            );
          }),
        );
        console.log("All orders marked as paid in database");
      } catch (dbErr) {
        console.warn(
          "Failed to save orders to database, but payment processed locally:",
          dbErr,
        );
      }

      // Redirect back to order tracking
      router.push(`/order-tracking?token=${currentToken}`);
    } catch (err) {
      setError("Payment failed. Please try again.");
      console.error("Payment failed:", err);
    } finally {
      setProcessing(false);
    }
  };

  if (!isAuthenticated || loading) return null;

  if (!orders || orders.length === 0) {
    return (
      <div className="min-h-screen bg-[#FFF9F2] flex items-center justify-center px-6">
        <div className="bento-card p-8 text-center max-w-sm w-full space-y-4">
          <p className="text-[#5C493E] font-medium">{error || "No orders to pay for"}</p>
          <Link
            href={`/order-tracking?token=${currentToken}`}
            className="inline-flex px-6 py-3 rounded-full bg-orange-600 hover:bg-orange-700 text-white font-bold text-sm transition-colors"
          >
            Back to Orders
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#FFF9F2] pb-32">
      {/* Header */}
      <div className="sticky top-0 z-30 backdrop-blur-xl bg-[#FFF9F2]/90 border-b border-orange-200/60 px-6 pt-6 pb-4 shadow-sm">
        <div className="flex items-center justify-between max-w-lg mx-auto">
          <div className="flex flex-col">
            <h1 className="text-h2 !text-xl !leading-tight text-[#1F140E]">Checkout</h1>
            <p className="text-[11px] font-bold text-orange-700 uppercase tracking-[0.16em]">Secure Table Billing</p>
          </div>
        </div>
      </div>

      <div className="max-w-lg mx-auto px-6 pt-10 pb-20 space-y-10">
        {/* Error Message */}
        {error && (
          <div className="p-5 bg-rose-50 border border-rose-200 rounded-[28px] text-rose-800 text-xs font-bold flex items-center gap-4 animate-fade-in shadow-sm">
            <div className="w-10 h-10 bg-rose-100 rounded-2xl flex items-center justify-center flex-shrink-0 text-rose-600">
              <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 20 20">
                <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7-4a1 1 0 11-2 0 1 1 0 012 0zM9 9a1 1 0 000 2v3a1 1 0 001 1h1a1 1 0 100-2v-3a1 1 0 00-1-1H9z" clipRule="evenodd" />
              </svg>
            </div>
            <p className="flex-1">{error}</p>
          </div>
        )}

        {/* Order Summary */}
        <div className="bento-card !p-8">
          <div className="flex justify-between items-center mb-6">
            <h2 className="text-h3 text-[#1F140E]">Order Summary</h2>
            <span className="px-3 py-1 rounded-full bg-orange-100 text-orange-800 font-bold tracking-wider text-xs">
              {orders.length} {orders.length === 1 ? "Order" : "Orders"}
            </span>
          </div>

          <div className="space-y-4 mb-6 pb-6 border-b border-orange-100">
            {orders.map((order) =>
              order.items.map((item) => (
                <div
                  key={`${order.id}-${item.id}`}
                  className="flex justify-between items-center group"
                >
                  <div className="flex items-center gap-4">
                    <div className="w-10 h-10 bg-orange-50 rounded-xl flex items-center justify-center border border-orange-200 group-hover:bg-orange-100 transition-colors">
                      <span className="text-xs font-black text-orange-700 tabular-nums">×{item.quantity}</span>
                    </div>
                    <div>
                      <p className="text-sm font-bold text-[#1F140E] leading-tight">
                        {item.menuItemName}
                      </p>
                      <p className="text-xs text-[#7A6355] font-medium pt-0.5">Ordered Dish</p>
                    </div>
                  </div>
                  <p className="text-sm font-black text-[#1F140E] tabular-nums">
                    ${(Number(item.totalPrice) || 0).toFixed(2)}
                  </p>
                </div>
              )),
            )}
          </div>

          {/* Price Breakdown */}
          <div className="space-y-3">
            <div className="flex justify-between text-xs font-bold text-[#7A6355] uppercase tracking-wider">
              <span>Subtotal</span>
              <span className="tabular-nums text-[#1F140E]">${(Number(baseTotal) || 0).toFixed(2)}</span>
            </div>
            {discountAmount > 0 && (
              <div className="flex justify-between items-center bg-emerald-50 p-3 rounded-2xl border border-emerald-200">
                <span className="text-[11px] font-black text-emerald-700 uppercase tracking-wider">10% Off Applied</span>
                <span className="text-xs font-black text-emerald-700 tabular-nums">-${(Number(discountAmount) || 0).toFixed(2)}</span>
              </div>
            )}
            <div className="flex justify-between items-baseline pt-4 border-t border-orange-100">
              <span className="text-h3 !text-lg text-[#1F140E]">Final Total</span>
              <span className="text-2xl font-black text-orange-700 tabular-nums">
                ${(Number(finalTotal) || 0).toFixed(2)}
              </span>
            </div>
          </div>
        </div>

        {/* Bill Request Section */}
        {!billRequested ? (
          <div className="bento-card !bg-slate-900 !border-none !p-8 group">
            <div className="flex items-center justify-between gap-6">
              <div className="space-y-1">
                <h3 className="text-white font-bold text-base tracking-tight">Need a bill?</h3>
                <p className="text-slate-400 text-xs leading-relaxed">Request a physical copy for your records</p>
              </div>
              <button
                onClick={handleRequestBill}
                disabled={processing}
                className="btn-secondary !bg-white !text-slate-900 !px-6 !py-3 whitespace-nowrap !rounded-[20px] shadow-xl group-hover:scale-110 active:scale-95 transition-all"
              >
                {processing ? "..." : "Request"}
              </button>
            </div>
          </div>
        ) : (
          <div className="bento-card !bg-green-50/50 !border-green-100 !p-6 flex items-center gap-5">
            <div className="w-12 h-12 bg-green-100 rounded-2xl flex items-center justify-center shrink-0 shadow-inner">
              <svg className="w-6 h-6 text-green-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" />
              </svg>
            </div>
            <div className="space-y-1">
              <p className="text-sm font-black text-green-700 uppercase tracking-wider">Bill Requested</p>
              <p className="text-xs text-green-600/80 font-medium">Our staff will deliver your bill shortly. Feel free to pay online now.</p>
            </div>
          </div>
        )}

        {/* Payment Method Selection */}
        <div className="space-y-4">
          <div className="flex items-center justify-between px-2">
            <h2 className="text-h3 text-[#1F140E]">Select Method</h2>
            <p className="text-xs font-semibold text-[#7A6355]">Encrypted Payment</p>
          </div>

          <div className="space-y-3">
            {[
              { id: "vnpay", label: "VNPay QR", sub: "Local Banks & Wallets" },
              { id: "cash", label: "Table Cash", sub: "Pay with Staff" },
            ].map((method) => (
              <label
                key={method.id}
                className={`bento-card !p-4 flex items-center justify-between cursor-pointer group transition-all duration-300 relative overflow-hidden ${
                  paymentMethod === method.id
                    ? "ring-2 ring-orange-600 bg-orange-50/60 shadow-lg"
                    : "bg-white border-orange-100 hover:border-orange-300"
                }`}
              >
                <div className="flex items-center gap-4">
                  <input
                    type="radio"
                    name="payment"
                    value={method.id}
                    checked={paymentMethod === method.id}
                    onChange={(e) => setPaymentMethod(e.target.value as "cash" | "vnpay")}
                    className="hidden"
                  />
                  <div
                    className={`w-12 h-12 rounded-2xl flex items-center justify-center transition-all duration-300 ${
                      paymentMethod === method.id
                        ? "bg-orange-600 text-white shadow-md shadow-orange-600/20"
                        : "bg-orange-50 text-orange-700"
                    }`}
                  >
                    {method.id === "vnpay" ? (
                      <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v1m6 11h2m-6 0h-2v4m0-11v3m0 0h.01M12 12h4.01M16 20h4M4 12h4m12 0h.01M5 8h2a1 1 0 001-1V5a1 1 0 00-1-1H5a1 1 0 00-1 1v2a1 1 0 001 1zm12 0h2a1 1 0 001-1V5a1 1 0 00-1-1h-2a1 1 0 00-1 1v2a1 1 0 001 1zM5 20h2a1 1 0 001-1v-2a1 1 0 00-1-1H5a1 1 0 00-1 1v2a1 1 0 001 1z" />
                      </svg>
                    ) : (
                      <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 9V7a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2m2 4h10a2 2 0 002-2v-6a2 2 0 00-2-2H9a2 2 0 00-2 2v6a2 2 0 002 2zm7-5a2 2 0 11-4 0 2 2 0 014 0z" />
                      </svg>
                    )}
                  </div>
                  <div className="flex flex-col">
                    <span className={`text-sm font-black transition-colors ${paymentMethod === method.id ? "text-[#1F140E]" : "text-[#5C493E]"}`}>
                      {method.label}
                    </span>
                    <span className="text-xs font-medium text-[#7A6355]">{method.sub}</span>
                  </div>
                </div>
                <div className={`w-6 h-6 rounded-full border-2 transition-all flex items-center justify-center ${paymentMethod === method.id ? "border-orange-600 bg-orange-600" : "border-orange-200 group-hover:border-orange-400"}`}>
                  {paymentMethod === method.id && (
                    <div className="w-2 h-2 bg-white rounded-full" />
                  )}
                </div>
              </label>
            ))}
          </div>
        </div>

        {/* Dynamic Payment Info */}
        <div className="animate-fade-in">
          {paymentMethod === "vnpay" && (
            <div className="p-5 bg-amber-50 border border-amber-200 rounded-[24px] flex items-start gap-4 shadow-sm">
              <div className="w-10 h-10 bg-amber-100 text-amber-700 rounded-xl flex items-center justify-center shrink-0">
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.2} d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
                </svg>
              </div>
              <p className="text-xs text-amber-950 leading-relaxed pt-1">
                You will be redirected to <span className="font-bold">VNPay Portal</span>. Supports VietQR, domestic banks, and international cards.
              </p>
            </div>
          )}

          {paymentMethod === "cash" && (
            <div className="p-5 bg-emerald-50 border border-emerald-200 rounded-[24px] flex items-start gap-4">
              <div className="w-10 h-10 bg-emerald-100 text-emerald-700 rounded-xl flex items-center justify-center shrink-0">
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.2} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z" />
                </svg>
              </div>
              <p className="text-xs text-emerald-950 leading-relaxed pt-1 font-medium">
                Our staff member will be at your table momentarily to assist with cash payment.
              </p>
            </div>
          )}
        </div>

        {/* Action Buttons */}
        <div className="pt-4 space-y-4">
          <button
            onClick={handlePayment}
            disabled={processing}
            className="w-full py-5 bg-orange-600 hover:bg-orange-700 text-white rounded-[24px] font-black text-base shadow-xl shadow-orange-600/25 hover:scale-[1.01] active:scale-[0.98] transition-all disabled:opacity-50 relative overflow-hidden"
          >
            <div className="flex items-center justify-center gap-3">
              {processing && (
                <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
              )}
              <span>{processing ? "Processing..." : "Confirm & Pay"}</span>
            </div>
          </button>

          <button
            onClick={() => router.push(`/order-tracking?token=${currentToken}`)}
            className="w-full py-4 text-[#7A6355] font-bold text-xs uppercase tracking-[0.2em] hover:text-orange-700 transition-colors"
          >
            Go Back
          </button>
        </div>
      </div>

      <BottomNav token={currentToken} />
    </div>
  );
}

export default function PaymentPageWrapper() {
  return (
    <Suspense fallback={<div>Loading...</div>}>
      <PaymentContent />
    </Suspense>
  );
}
