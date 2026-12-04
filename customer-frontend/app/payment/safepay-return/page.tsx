"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { useApp } from "@/lib/context";
import { paymentsApi, PaymentStatusResponse } from "@/lib/api";

function SafepayReturnContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { authToken, token } = useApp();

  const paymentId = searchParams.get("paymentId") || "";
  const orderId = searchParams.get("orderId") || "";
  const cancelled = searchParams.get("cancelled") === "true";

  const [statusData, setStatusData] = useState<PaymentStatusResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const fetchStatus = useCallback(async () => {
    if (!paymentId) {
      setError("Missing payment reference.");
      setLoading(false);
      return;
    }

    try {
      const res = await paymentsApi.getStatus(
        paymentId,
        authToken || undefined,
        token || undefined,
      );
      setStatusData(res);
      setError("");

      if (res.status === "PAID" && res.orderId) {
        const key = `order-${res.orderId}`;
        const existing = sessionStorage.getItem(key);
        if (existing) {
          try {
            const parsed = JSON.parse(existing);
            parsed.isPaid = true;
            parsed.paymentMethod = "safepay";
            sessionStorage.setItem(key, JSON.stringify(parsed));
          } catch {
            // ignore storage parse error
          }
        }
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to verify payment status",
      );
    } finally {
      setLoading(false);
    }
  }, [paymentId, authToken, token]);

  useEffect(() => {
    fetchStatus();
  }, [fetchStatus]);

  useEffect(() => {
    if (!statusData || statusData.status !== "PENDING") return;
    const interval = setInterval(() => {
      fetchStatus();
    }, 3000);
    return () => clearInterval(interval);
  }, [statusData, fetchStatus]);

  const status = statusData?.status;

  return (
    <div className="min-h-screen bg-gray-50 flex items-center justify-center p-4">
      <div className="max-w-md w-full bg-white rounded-2xl shadow-lg p-6 text-center space-y-4">
        {loading ? (
          <>
            <div className="w-12 h-12 border-4 border-emerald-500 border-t-transparent rounded-full animate-spin mx-auto" />
            <h1 className="text-xl font-semibold text-gray-900">
              Verifying Payment...
            </h1>
            <p className="text-sm text-gray-600">
              Confirming transaction status with the server.
            </p>
          </>
        ) : error ? (
          <>
            <h1 className="text-xl font-semibold text-red-600">
              Verification Error
            </h1>
            <p className="text-sm text-gray-600">{error}</p>
            <button
              onClick={fetchStatus}
              className="w-full py-2.5 px-4 bg-emerald-600 text-white rounded-xl font-medium hover:bg-emerald-700"
            >
              Retry Status Check
            </button>
          </>
        ) : status === "PAID" ? (
          <>
            <div className="w-14 h-14 bg-emerald-100 text-emerald-600 rounded-full flex items-center justify-center mx-auto text-2xl font-bold">
              ✓
            </div>
            <h1 className="text-2xl font-bold text-gray-900">
              Payment Confirmed
            </h1>
            <p className="text-sm text-gray-600">
              Order <span className="font-mono font-medium">{orderId || statusData?.orderId}</span> has been paid ({statusData?.currency} {statusData?.amount}).
            </p>
            <Link
              href={`/order-tracking${token ? `?token=${token}` : ""}`}
              className="block w-full py-2.5 px-4 bg-emerald-600 text-white rounded-xl font-medium hover:bg-emerald-700"
            >
              View Order Tracking
            </Link>
          </>
        ) : cancelled || status === "FAILED" || status === "EXPIRED" ? (
          <>
            <div className="w-14 h-14 bg-red-100 text-red-600 rounded-full flex items-center justify-center mx-auto text-2xl font-bold">
              ✕
            </div>
            <h1 className="text-2xl font-bold text-gray-900">
              {cancelled ? "Payment Cancelled" : "Payment Failed"}
            </h1>
            <p className="text-sm text-gray-600">
              Your payment was not completed. No confirmed charge was recorded.
            </p>
            <button
              onClick={() => router.push(`/payment${token ? `?token=${token}` : ""}`)}
              className="w-full py-2.5 px-4 bg-gray-900 text-white rounded-xl font-medium hover:bg-gray-800"
            >
              Return to Payment
            </button>
          </>
        ) : (
          <>
            <div className="w-12 h-12 border-4 border-amber-500 border-t-transparent rounded-full animate-spin mx-auto" />
            <h1 className="text-xl font-semibold text-gray-900">
              Payment Pending
            </h1>
            <p className="text-sm text-gray-600">
              Waiting for Safepay webhook confirmation. This page updates automatically.
            </p>
            <button
              onClick={fetchStatus}
              className="w-full py-2.5 px-4 bg-emerald-600 text-white rounded-xl font-medium hover:bg-emerald-700"
            >
              Refresh Status
            </button>
          </>
        )}
      </div>
    </div>
  );
}

export default function SafepayReturnPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center">
          Loading...
        </div>
      }
    >
      <SafepayReturnContent />
    </Suspense>
  );
}
