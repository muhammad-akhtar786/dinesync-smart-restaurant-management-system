"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import BottomNav from "@/components/BottomNav";
import { useApp } from "@/lib/context";
import {
  notificationsApi,
  type CustomerNotificationItem,
} from "@/lib/api";

function normalizeToken(value?: string | null): string {
  const trimmed = value?.trim();
  if (!trimmed || trimmed === "null" || trimmed === "undefined") {
    return "";
  }
  return trimmed;
}

function NotificationsContent() {
  const searchParams = useSearchParams();
  const { authToken, token: contextToken } = useApp();
  const token =
    normalizeToken(searchParams.get("token")) ||
    normalizeToken(contextToken) ||
    (typeof window !== "undefined"
      ? normalizeToken(sessionStorage.getItem("smart_restaurant_qr_token"))
      : "");

  const [notifications, setNotifications] = useState<CustomerNotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchNotifications = useCallback(async () => {
    if (!authToken && !token) {
      setError(null);
      setLoading(false);
      return;
    }
    try {
      setError(null);
      const res = await notificationsApi.getAll(
        authToken || undefined,
        token || undefined,
      );
      setNotifications(res.data || []);
      setUnreadCount(res.unreadCount || 0);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to load notifications",
      );
    } finally {
      setLoading(false);
    }
  }, [authToken, token]);

  useEffect(() => {
    fetchNotifications();
  }, [fetchNotifications]);

  const handleMarkAsRead = async (id: string) => {
    try {
      await notificationsApi.markAsRead(id, authToken || undefined, token || undefined);
      setNotifications((prev) =>
        prev.map((item) => (item.id === id ? { ...item, isRead: true } : item)),
      );
      setUnreadCount((prev) => Math.max(0, prev - 1));
    } catch (err) {
      console.error("Failed to mark notification read:", err);
    }
  };

  const handleMarkAllAsRead = async () => {
    try {
      await notificationsApi.markAllAsRead(authToken || undefined, token || undefined);
      setNotifications((prev) => prev.map((item) => ({ ...item, isRead: true })));
      setUnreadCount(0);
    } catch (err) {
      console.error("Failed to mark all notifications read:", err);
    }
  };

  return (
    <div className="min-h-screen bg-[#FFF8F0] text-[#1F140E] pb-40">
      <header className="sticky top-0 z-30 bg-[#FFF8F0]/90 backdrop-blur-xl border-b border-orange-200/60 px-6 py-5">
        <div className="max-w-md mx-auto flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight text-[#1F140E]">
              Notifications{" "}
              {unreadCount > 0 && (
                <span className="text-orange-700 tabular-nums">({unreadCount})</span>
              )}
            </h1>
            <p className="text-xs font-medium text-[#5C493E] mt-0.5">
              Order updates and table assistance alerts
            </p>
          </div>
          {unreadCount > 0 && (
            <button
              onClick={handleMarkAllAsRead}
              className="text-xs font-bold px-3.5 py-2 rounded-xl bg-orange-600 text-white hover:bg-orange-700 shadow-sm shadow-orange-600/20 transition-colors"
            >
              Mark all read
            </button>
          )}
        </div>
      </header>

      <main className="max-w-md mx-auto px-6 py-6 space-y-3">
        {loading ? (
          <div className="space-y-3">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-24 rounded-2xl bg-white border border-orange-200/70 animate-pulse p-4" />
            ))}
          </div>
        ) : error ? (
          <div className="p-5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 space-y-3">
            <p className="text-sm font-semibold">{error}</p>
            <button
              onClick={fetchNotifications}
              className="text-xs font-bold px-3.5 py-2 rounded-xl bg-rose-600 text-white hover:bg-rose-700 transition-colors"
            >
              Retry
            </button>
          </div>
        ) : notifications.length === 0 ? (
          <div className="text-center py-14 px-6 bg-white border border-orange-200/70 rounded-2xl shadow-sm space-y-2">
            <p className="text-base font-bold text-[#1F140E]">No notifications yet</p>
            <p className="text-sm text-[#5C493E]">
              Order status updates and waiter assistance alerts will appear here.
            </p>
          </div>
        ) : (
          notifications.map((item) => (
            <button
              key={item.id}
              onClick={() => !item.isRead && handleMarkAsRead(item.id)}
              className={`w-full text-left p-4 rounded-2xl border transition-all ${
                item.isRead
                  ? "bg-white border-orange-200/60 text-[#5C493E]"
                  : "bg-orange-50/90 border-orange-300 text-[#1F140E] shadow-sm"
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="text-sm font-bold text-[#1F140E]">{item.title}</h2>
                  <p className="text-xs text-[#5C493E] mt-1 leading-relaxed">{item.message}</p>
                </div>
                {!item.isRead && (
                  <span className="w-2.5 h-2.5 rounded-full bg-orange-600 shrink-0 mt-1.5" />
                )}
              </div>
              <p className="text-[11px] font-medium text-slate-500 mt-2 tabular-nums">
                {new Date(item.createdAt).toLocaleString()}
              </p>
            </button>
          ))
        )}
      </main>

      <BottomNav token={token} />
    </div>
  );
}

export default function NotificationsPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-ivory-100 text-slate-700 flex items-center justify-center text-sm font-medium">
          Loading notifications...
        </div>
      }
    >
      <NotificationsContent />
    </Suspense>
  );
}
