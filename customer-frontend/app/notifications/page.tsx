"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import BottomNav from "@/components/BottomNav";
import { useApp } from "@/lib/context";
import {
  notificationsApi,
  type CustomerNotificationItem,
} from "@/lib/api";

function NotificationsContent() {
  const searchParams = useSearchParams();
  const { authToken } = useApp();
  const token =
    searchParams.get("token") ||
    (typeof window !== "undefined"
      ? sessionStorage.getItem("tableToken") || ""
      : "");

  const [notifications, setNotifications] = useState<CustomerNotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchNotifications = useCallback(async () => {
    if (!authToken && !token) {
      setLoading(false);
      return;
    }
    try {
      setError(null);
      const res = await notificationsApi.getAll(authToken || undefined, token || undefined);
      setNotifications(res.data || []);
      setUnreadCount(res.unreadCount || 0);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load notifications");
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
    <div className="min-h-screen bg-slate-950 text-white pb-36">
      <header className="sticky top-0 z-30 bg-slate-950/90 backdrop-blur-xl border-b border-white/10 px-6 py-5">
        <div className="max-w-md mx-auto flex items-center justify-between">
          <div>
            <p className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-400">
              Updates
            </p>
            <h1 className="text-2xl font-black tracking-tight">
              Notifications {unreadCount > 0 ? `(${unreadCount})` : ""}
            </h1>
          </div>
          {unreadCount > 0 && (
            <button
              onClick={handleMarkAllAsRead}
              className="text-xs font-bold px-3 py-1.5 rounded-full bg-white/10 hover:bg-white/20 transition-colors"
            >
              Mark all read
            </button>
          )}
        </div>
      </header>

      <main className="max-w-md mx-auto px-6 py-6 space-y-3">
        {loading ? (
          <div className="text-center py-12 text-slate-400 text-sm">
            Loading notifications...
          </div>
        ) : error ? (
          <div className="p-4 rounded-2xl bg-red-500/10 border border-red-500/20 text-red-300 text-sm">
            {error}
          </div>
        ) : notifications.length === 0 ? (
          <div className="text-center py-16 bg-white/5 border border-white/10 rounded-3xl">
            <p className="text-base font-semibold text-white">No notifications yet</p>
            <p className="text-xs text-slate-400 mt-1">
              Order and waiter assistance updates will appear here.
            </p>
          </div>
        ) : (
          notifications.map((item) => (
            <button
              key={item.id}
              onClick={() => !item.isRead && handleMarkAsRead(item.id)}
              className={`w-full text-left p-4 rounded-2xl border transition-all ${
                item.isRead
                  ? "bg-white/5 border-white/10 text-slate-300"
                  : "bg-emerald-500/10 border-emerald-500/30 text-white"
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="text-sm font-bold">{item.title}</h2>
                  <p className="text-xs text-slate-300 mt-1">{item.message}</p>
                </div>
                {!item.isRead && (
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 shrink-0 mt-1.5" />
                )}
              </div>
              <p className="text-[10px] text-slate-500 mt-2">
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
        <div className="min-h-screen bg-slate-950 text-white flex items-center justify-center">
          Loading...
        </div>
      }
    >
      <NotificationsContent />
    </Suspense>
  );
}
