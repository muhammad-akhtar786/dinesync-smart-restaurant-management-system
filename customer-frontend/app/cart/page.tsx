"use client";

import { useState, useEffect, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Image from "next/image";
import Link from "next/link";
import { useApp } from "@/lib/context";
import { useCart } from "@/lib/cart-context";
import { menuApi, orderApi } from "@/lib/api";
import { Order } from "@/lib/types";
import BottomNav from "@/components/BottomNav";
import OrderInfoModal from "../../components/OrderInfoModal";

function CartContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { token, isAuthenticated, tableId, tableNumber, authToken, customer } =
    useApp();
  const { items, updateItemQuantity, removeItem, clearCart, getTotalPrice } =
    useCart();

  const [activeOrder, setActiveOrder] = useState<Order | null>(null);
  const [placingOrder, setPlacingOrder] = useState(false);
  const [error, setError] = useState("");
  const [showOrderModal, setShowOrderModal] = useState(false);
  const [mounted, setMounted] = useState(false);

  const rawParamToken = searchParams.get("token");
  const normalizedParamToken =
    rawParamToken && rawParamToken !== "null" && rawParamToken !== "undefined"
      ? rawParamToken
      : null;
  const currentToken = normalizedParamToken || token;
  const orderId = searchParams.get("orderId");

  // Load active order from sessionStorage on mount
  useEffect(() => {
    setMounted(true);
    // Try to load order from orderId in URL first
    if (orderId) {
      try {
        const savedOrderJson = sessionStorage.getItem(`order-${orderId}`);
        if (savedOrderJson) {
          const order = JSON.parse(savedOrderJson) as Order;
          if (!order.isPaid) {
            setActiveOrder(order);
          }
        }
      } catch (err) {
        console.error("Failed to load order:", err);
      }
      return;
    }

    // No orderId in URL - search for any unpaid order
    try {
      for (let i = 0; i < sessionStorage.length; i++) {
        const key = sessionStorage.key(i);
        if (key && key.startsWith("order-")) {
          const orderJson = sessionStorage.getItem(key);
          if (orderJson) {
            const order = JSON.parse(orderJson) as Order;
            if (!order.isPaid) {
              setActiveOrder(order);
              return;
            }
          }
        }
      }
    } catch (err) {
      console.error("Failed to search for active orders:", err);
    }
  }, [orderId]);

  // Redirect if not authenticated
  useEffect(() => {
    if (!isAuthenticated) {
      router.replace(`/login?token=${currentToken}`);
    }
  }, [isAuthenticated, currentToken, router]);

  // Poll for order status updates
  useEffect(() => {
    if (!activeOrder) return;

    const pollInterval = setInterval(async () => {
      try {
        // const updatedOrder = await orderApi.getOrder(activeOrder.id, authToken || undefined);
        // setActiveOrder(updatedOrder);

        // Simulate order status progression for demo
        if (activeOrder.status === "received") {
          setTimeout(() => {
            setActiveOrder((prev) =>
              prev ? { ...prev, status: "preparing" } : null,
            );
          }, 10000);
        } else if (activeOrder.status === "preparing") {
          setTimeout(() => {
            setActiveOrder((prev) =>
              prev ? { ...prev, status: "ready" } : null,
            );
          }, 20000);
        }
      } catch (err) {
        console.error("Failed to fetch order status:", err);
      }
    }, 5000);

    return () => clearInterval(pollInterval);
  }, [activeOrder, authToken]);

  const handleOpenOrderModal = () => {
    if ((!tableId && !currentToken) || items.length === 0) {
      setError("Please add items before placing an order");
      return;
    }
    setError("");
    setShowOrderModal(true);
  };

  const handleConfirmOrder = async (
    guestName: string,
    specialInstructions: string,
  ) => {
    if ((!tableId && !currentToken) || items.length === 0) return;

    setPlacingOrder(true);
    setError("");

    try {
      const generatedOrderId = `order-${Date.now()}`;
      const subtotal = Number(getTotalPrice().toFixed(2));
      const tax = Number((subtotal * 0.1).toFixed(2));
      const total = Number((subtotal + tax).toFixed(2));

      const orderItemsPayload = items.map((item) => {
        const unitPrice = Number(item.menuItem.price) || 0;
        const totalPrice = Number(item.totalPrice) || unitPrice * item.quantity;

        return {
          id: item.id,
          menuItemId: item.menuItem.id,
          menuItemName: item.menuItem.name,
          quantity: item.quantity,
          unitPrice,
          totalPrice,
          modifiers: item.modifiers.map((mod) => ({
            id: mod.optionId,
            modifierOptionId: mod.optionId,
            modifierOptionName: mod.optionName,
            price: Number(mod.priceAdjustment) || 0,
          })),
          ...(item.specialInstructions
            ? { specialInstructions: item.specialInstructions }
            : {}),
        };
      });

      const payload: Record<string, unknown> = {
        orderId: generatedOrderId,
        tableNumber: tableNumber || "T1",
        guestName:
          guestName.trim() ||
          (customer
            ? `${customer.firstName || ""} ${customer.lastName || ""}`.trim()
            : "") ||
          "Guest",
        items: orderItemsPayload,
        specialRequests: specialInstructions || "",
        subtotal,
        tax,
        total,
        isPaid: false,
      };

      if (tableId) {
        payload.table_id = tableId;
      }

      if (customer?.id && authToken) {
        payload.customer_id = customer.id;
      }

      const response = await orderApi.createOrder(
        payload,
        authToken || undefined,
        currentToken || undefined,
      );

      const persistedOrder: Order = {
        ...(response?.data || {}),
        id: String(response?.data?.id ?? generatedOrderId),
        orderId: response?.data?.orderId || generatedOrderId,
        tableId: tableId || "",
        tableNumber: response?.data?.tableNumber || tableNumber || "T1",
        status: response?.data?.status || "pending_acceptance",
        items: (response?.data?.items || orderItemsPayload) as any,
        subtotal: Number(response?.data?.subtotal ?? subtotal),
        tax: Number(response?.data?.tax ?? tax),
        total: Number(response?.data?.total ?? total),
        guestName: response?.data?.guestName || String(payload.guestName),
        specialRequests:
          response?.data?.specialRequests ?? specialInstructions,
        isPaid: Boolean(response?.data?.isPaid ?? false),
        createdAt: response?.data?.createdAt || new Date().toISOString(),
        updatedAt: response?.data?.updatedAt || new Date().toISOString(),
      };

      const storageKey = `order-${persistedOrder.orderId || persistedOrder.id}`;
      sessionStorage.setItem(storageKey, JSON.stringify(persistedOrder));

      setActiveOrder(persistedOrder);
      clearCart();
      setShowOrderModal(false);

      const nextUrl = currentToken
        ? `/order-tracking?token=${encodeURIComponent(currentToken)}&orderId=${encodeURIComponent(persistedOrder.orderId || persistedOrder.id)}`
        : `/order-tracking?orderId=${encodeURIComponent(persistedOrder.orderId || persistedOrder.id)}`;
      router.push(nextUrl);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Failed to save order to database";
      setError(message);
      setShowOrderModal(false);
    } finally {
      setPlacingOrder(false);
    }
  };

  if (!mounted) {
    return (
      <div className="min-h-screen bg-[#FFF8F0] flex items-center justify-center">
        <div className="w-12 h-12 border-4 border-orange-100 border-t-orange-600 rounded-full animate-spin" />
      </div>
    );
  }

  if (!isAuthenticated) return null;

  // Empty cart view
  if (items.length === 0) {
    return (
      <div className="min-h-screen bg-[#FFF8F0] flex flex-col items-center justify-center p-6 text-center pb-36">
        <div className="w-full max-w-sm space-y-8 animate-fade-in">
          <div className="w-28 h-28 bg-orange-50 rounded-[36px] flex items-center justify-center mx-auto shadow-sm border border-orange-200 text-orange-600">
            <svg className="w-12 h-12" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 3h2l.4 2M7 13h10l4-8H5.4M7 13L5.4 5M7 13l-2.293 2.293c-.63.63-.184 1.707.707 1.707H17m0 0a2 2 0 100 4 2 2 0 000-4zm-8 2a2 2 0 11-4 0 2 2 0 014 0z" />
            </svg>
          </div>

          <div className="space-y-3">
            <h1 className="text-h1 text-[#1F140E]">Hungry?</h1>
            <p className="text-body text-[#5C493E]">
              Your cart is waiting to be filled with <br />
              something delicious.
            </p>
          </div>

          <Link
            href={`/menu?token=${currentToken}`}
            className="btn-primary block w-full"
          >
            Explore Menu
          </Link>

          <p className="text-xs font-bold text-[#7A6355]">
            DineSync Smart Dining
          </p>
        </div>
        <BottomNav token={currentToken || ""} />
      </div>
    );
  }

  // Cart with items view
  return (
    <div className="min-h-screen bg-[#FFF8F0] pb-[240px]">
      {/* Dynamic Header */}
      <div className="sticky top-0 z-30 bg-[#FFF8F0]/90 backdrop-blur-xl border-b border-orange-200/60">
        <div className="px-6 py-5 flex items-center justify-between">
          <div className="flex items-center gap-4">
            <button
              onClick={() => router.back()}
              className="w-10 h-10 rounded-full bg-white border border-orange-200 flex items-center justify-center shadow-sm hover:border-orange-600 transition-all active:scale-95"
            >
              <svg
                className="w-5 h-5 text-[#1F140E]"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2.5}
                  d="M15 19l-7-7 7-7"
                />
              </svg>
            </button>
            <h1 className="text-h2 text-[#1F140E]">My Selection</h1>
          </div>

          {tableNumber && (
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 bg-orange-600 text-white rounded-full shadow-md shadow-orange-600/20">
              <div className="w-2 h-2 rounded-full bg-amber-300 animate-pulse" />
              <span className="text-[11px] font-black uppercase tracking-wider leading-none">
                Table {tableNumber}
              </span>
            </div>
          )}
        </div>
      </div>

      <main className="px-6 pt-8 space-y-6">
        {/* Error Feedback */}
        {error && (
          <div role="alert" className="p-4 bg-rose-50 border border-rose-200 rounded-2xl text-rose-800 text-xs font-semibold flex items-center gap-3 animate-fade-in">
            <svg
              className="w-4 h-4 flex-shrink-0 text-rose-600"
              fill="currentColor"
              viewBox="0 0 20 20"
            >
              <path
                fillRule="evenodd"
                d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7-4a1 1 0 11-2 0 1 1 0 012 0zM9 9a1 1 0 000 2v3a1 1 0 001 1h1a1 1 0 100-2v-3a1 1 0 00-1-1H9z"
                clipRule="evenodd"
              />
            </svg>
            <span>{error}</span>
          </div>
        )}

        {/* Categories Breakdown */}
        <div className="space-y-4">
          <div className="flex items-end justify-between px-1">
            <span className="text-xs font-bold uppercase tracking-wider text-[#7A6355]">
              Order Items
            </span>
            <button
              onClick={clearCart}
              className="text-xs font-bold uppercase tracking-wider text-rose-700 hover:text-rose-800 transition-colors"
            >
              Clear All
            </button>
          </div>

          <div className="space-y-4">
            {items.map((item) => (
              <div
                key={item.id}
                className="bento-card p-4 group transition-shadow"
              >
                <div className="flex gap-4">
                  {/* Item Image */}
                  <div className="w-24 h-24 rounded-xl overflow-hidden bg-slate-100 outline-1 -outline-offset-1 outline-black/10 relative flex-shrink-0">
                    {item.menuItem.primaryPhotoUrl ? (
                      <Image
                        src={menuApi.getPhotoUrl(item.menuItem.primaryPhotoUrl)}
                        alt={item.menuItem.name}
                        fill
                        className="object-cover transition-transform duration-300 group-hover:scale-105"
                        unoptimized
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-slate-400">
                        <svg className="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
                        </svg>
                      </div>
                    )}
                  </div>

                  {/* Item Details */}
                  <div className="flex-1 min-w-0 flex flex-col justify-between py-0.5">
                    <div>
                      <div className="flex justify-between items-start gap-2">
                        <h3 className="text-sm font-bold text-slate-900 line-clamp-1">
                          {item.menuItem.name}
                        </h3>
                        <button
                          onClick={() => removeItem(item.id)}
                          aria-label={`Remove ${item.menuItem.name}`}
                          className="w-7 h-7 rounded-lg flex items-center justify-center text-slate-500 hover:text-red-700 hover:bg-red-50 transition-colors shrink-0"
                        >
                          <svg
                            className="w-4 h-4"
                            fill="none"
                            stroke="currentColor"
                            viewBox="0 0 24 24"
                          >
                            <path
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              strokeWidth={2.5}
                              d="M6 18L18 6M6 6l12 12"
                            />
                          </svg>
                        </button>
                      </div>

                      {/* Modifiers Pill View */}
                      {item.modifiers.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 mt-2">
                          {item.modifiers.map((modifier) => (
                            <span
                              key={`${item.id}-${modifier.optionId}`}
                              className="px-2.5 py-0.5 bg-orange-50 text-[10px] font-bold text-orange-800 rounded-full border border-orange-200"
                            >
                              {modifier.optionName}
                            </span>
                          ))}
                        </div>
                      )}

                      {/* Special Note */}
                      {item.specialInstructions && (
                        <div className="mt-2 flex items-start gap-1.5">
                          <svg
                            className="w-3.5 h-3.5 text-orange-600 mt-0.5"
                            fill="none"
                            stroke="currentColor"
                            viewBox="0 0 24 24"
                          >
                            <path
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              strokeWidth={2}
                              d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"
                            />
                          </svg>
                          <p className="text-xs text-[#7A6355] italic font-medium truncate">
                            {item.specialInstructions}
                          </p>
                        </div>
                      )}
                    </div>

                    <div className="flex items-center justify-between mt-3">
                      <span className="text-sm font-extrabold text-orange-700 tabular-nums">
                        ${(Number(item.totalPrice) || 0).toFixed(2)}
                      </span>

                      {/* Compact Quantity Controls */}
                      <div className="flex items-center bg-orange-50 rounded-full p-1 border border-orange-200">
                        <button
                          aria-label={`Decrease quantity of ${item.menuItem.name}`}
                          onClick={() =>
                            updateItemQuantity(
                              item.id,
                              Math.max(1, item.quantity - 1),
                            )
                          }
                          className="w-7 h-7 rounded-full flex items-center justify-center text-orange-700 hover:bg-white transition-colors"
                        >
                          <svg
                            className="w-3 h-3"
                            fill="none"
                            stroke="currentColor"
                            viewBox="0 0 24 24"
                          >
                            <path
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              strokeWidth={3}
                              d="M20 12H4"
                            />
                          </svg>
                        </button>
                        <span className="w-8 text-center text-xs font-extrabold text-[#1F140E] tabular-nums">
                          {item.quantity}
                        </span>
                        <button
                          aria-label={`Increase quantity of ${item.menuItem.name}`}
                          onClick={() =>
                            updateItemQuantity(item.id, item.quantity + 1)
                          }
                          className="w-7 h-7 rounded-full flex items-center justify-center text-orange-700 hover:bg-white transition-colors"
                        >
                          <svg
                            className="w-3 h-3"
                            fill="none"
                            stroke="currentColor"
                            viewBox="0 0 24 24"
                          >
                            <path
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              strokeWidth={3}
                              d="M12 4v16m8-8H4"
                            />
                          </svg>
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Note: Order Summary and Security info integrated into the bottom action bar */}
      </main>

      <BottomNav
        token={currentToken || ""}
        action={{
          label: "Complete Order",
          count: items.reduce((acc, i) => acc + i.quantity, 0),
          amount: getTotalPrice() * 1.1,
          tax: getTotalPrice() * 0.1,
          onClick: handleOpenOrderModal,
          disabled: placingOrder || (!tableId && !currentToken) || items.length === 0,
          isLoading: placingOrder,
        }}
      />

      {/* Order Information Modal */}
      <OrderInfoModal
        isOpen={showOrderModal}
        items={items}
        tableNumber={tableNumber || undefined}
        defaultGuestName={
          customer
            ? `${customer.firstName || ""} ${customer.lastName || ""}`.trim()
            : ""
        }
        onClose={() => setShowOrderModal(false)}
        onConfirm={handleConfirmOrder}
        isLoading={placingOrder}
      />
    </div>
  );
}

export default function CartPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-ivory-50 flex items-center justify-center">
          <div className="w-12 h-12 border-4 border-slate-100 border-t-slate-800 rounded-full animate-spin"></div>
        </div>
      }
    >
      <CartContent />
    </Suspense>
  );
}
