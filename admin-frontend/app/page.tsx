"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { DashboardLayout, TopBar } from "@/shared/components/layout";
import { Card } from "@/shared/components/ui";
import {
  Layers,
  Utensils,
  Users2,
  ChefHat,
  DollarSign,
  ShoppingBag,
  BellRing,
  BarChart3,
  MessageSquare,
  UserCheck,
} from "lucide-react";
import { useAuth } from "@/shared/components/auth/AuthContext";
import { apiClient } from "@/shared/lib/api/client";

interface DashboardMetrics {
  role: string;
  todayRevenue: number;
  todayOrdersCount: number;
  activeOrdersCount: number;
  pendingAssistanceCount: number;
  activeStaffCount: number;
  tables: {
    total: number;
    occupied: number;
    available: number;
  };
  recentOrders: Array<{
    id: number;
    orderId: string;
    tableNumber?: string;
    guestName?: string;
    status: string;
    total: number;
    isPaid: boolean;
    createdAt: string;
  }>;
}

export default function AdminHome() {
  const { user, isLoading } = useAuth();
  const router = useRouter();
  const [metrics, setMetrics] = useState<DashboardMetrics | null>(null);
  const [metricsLoading, setMetricsLoading] = useState(false);

  useEffect(() => {
    if (!isLoading) {
      if (!user) {
        router.push("/login");
      } else {
        const role = user.role?.toUpperCase();
        if (role === "SUPER_ADMIN") {
          router.push("/super-admin/admins");
        } else if (role === "WAITER") {
          router.push("/waiter/orders");
        } else if (role === "KITCHEN" || role === "KITCHEN_STAFF") {
          router.push("/kitchen");
        }
      }
    }
  }, [user, isLoading, router]);

  useEffect(() => {
    const role = user?.role?.toUpperCase();
    if (!user || (role !== "ADMIN" && role !== "MANAGER")) {
      return;
    }

    let cancelled = false;
    const loadMetrics = async () => {
      try {
        setMetricsLoading(true);
        const response = await apiClient.get<{
          success: boolean;
          data: DashboardMetrics;
        }>("/api/manager/dashboard");
        if (!cancelled && response.data?.data) {
          setMetrics(response.data.data);
        }
      } catch (err) {
        console.error("Failed to fetch dashboard metrics:", err);
      } finally {
        if (!cancelled) {
          setMetricsLoading(false);
        }
      }
    };

    loadMetrics();
    return () => {
      cancelled = true;
    };
  }, [user]);

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="animate-spin rounded-full h-32 w-32 border-b-2 border-blue-600"></div>
      </div>
    );
  }

  if (!user) {
    return null;
  }

  const role = user.role?.toUpperCase();
  const isManager = role === "MANAGER";

  const quickActions = [
    {
      title: "Manage Tables",
      description: "Monitor occupancy and QR table sessions",
      icon: Layers,
      href: "/tables",
      color: "blue",
    },
    {
      title: "Menu Management",
      description: "Organize your menu, items, and categories",
      icon: Utensils,
      href: "/menu",
      color: "green",
    },
    {
      title: "Sales Reports",
      description: "Inspect revenue, peak hours, and top items",
      icon: BarChart3,
      href: "/reports",
      color: "indigo",
    },
    {
      title: "Review Moderation",
      description: "Manage customer ratings and feedback",
      icon: MessageSquare,
      href: "/reviews",
      color: "amber",
    },
    {
      title: "Customer Directory",
      description: "View customer orders and account status",
      icon: UserCheck,
      href: "/customers",
      color: "teal",
    },
    ...(!isManager
      ? [
          {
            title: "Waiter Management",
            description: "Manage waiter accounts and assignments",
            icon: Users2,
            href: "/waiters",
            color: "purple",
          },
          {
            title: "Kitchen Staff",
            description: "Manage kitchen personnel and accounts",
            icon: ChefHat,
            href: "/kitchen-staff",
            color: "orange",
          },
        ]
      : []),
  ];

  return (
    <DashboardLayout>
      <TopBar
        title={isManager ? "Manager Dashboard" : "Admin Dashboard"}
        subtitle={`Live operations overview for ${user.email}`}
        showViewToggle={false}
      />

      {/* Live Metrics */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 mb-8">
        <Card className="p-5">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-gray-500">
                Today&apos;s Revenue
              </p>
              <p className="text-2xl font-bold text-slate-900 mt-1">
                {metricsLoading && !metrics
                  ? "..."
                  : `$${(metrics?.todayRevenue ?? 0).toFixed(2)}`}
              </p>
              <p className="text-xs text-gray-500 mt-1">
                {metrics?.todayOrdersCount ?? 0} orders today
              </p>
            </div>
            <div className="p-3 rounded-xl bg-emerald-100 text-emerald-700">
              <DollarSign className="w-6 h-6" />
            </div>
          </div>
        </Card>

        <Card className="p-5">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-gray-500">
                Active Orders
              </p>
              <p className="text-2xl font-bold text-slate-900 mt-1">
                {metricsLoading && !metrics
                  ? "..."
                  : (metrics?.activeOrdersCount ?? 0)}
              </p>
              <p className="text-xs text-gray-500 mt-1">
                In kitchen or awaiting serve
              </p>
            </div>
            <div className="p-3 rounded-xl bg-blue-100 text-blue-700">
              <ShoppingBag className="w-6 h-6" />
            </div>
          </div>
        </Card>

        <Card className="p-5">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-gray-500">
                Table Occupancy
              </p>
              <p className="text-2xl font-bold text-slate-900 mt-1">
                {metricsLoading && !metrics
                  ? "..."
                  : `${metrics?.tables.occupied ?? 0} / ${metrics?.tables.total ?? 0}`}
              </p>
              <p className="text-xs text-gray-500 mt-1">
                {metrics?.tables.available ?? 0} tables available
              </p>
            </div>
            <div className="p-3 rounded-xl bg-purple-100 text-purple-700">
              <Layers className="w-6 h-6" />
            </div>
          </div>
        </Card>

        <Card className="p-5">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-gray-500">
                Assistance &amp; Staff
              </p>
              <p className="text-2xl font-bold text-slate-900 mt-1">
                {metricsLoading && !metrics
                  ? "..."
                  : (metrics?.pendingAssistanceCount ?? 0)}
              </p>
              <p className="text-xs text-gray-500 mt-1">
                {metrics?.activeStaffCount ?? 0} active staff online
              </p>
            </div>
            <div className="p-3 rounded-xl bg-amber-100 text-amber-700">
              <BellRing className="w-6 h-6" />
            </div>
          </div>
        </Card>
      </div>

      {/* Quick Actions */}
      <h2 className="text-lg font-bold text-slate-900 mb-4">Quick Actions</h2>
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 mb-8">
        {quickActions.map((action) => {
          const Icon = action.icon;
          return (
            <Card
              key={action.title}
              className="p-6 hover:shadow-lg transition-shadow cursor-pointer"
              onClick={() => router.push(action.href)}
            >
              <div className="flex items-center gap-4">
                <div className={`p-3 rounded-xl bg-${action.color}-100`}>
                  <Icon className={`w-6 h-6 text-${action.color}-600`} />
                </div>
                <div>
                  <h3 className="font-bold text-lg">{action.title}</h3>
                  <p className="text-gray-600 text-sm">{action.description}</p>
                </div>
              </div>
            </Card>
          );
        })}
      </div>

      {/* Recent Orders */}
      {metrics && metrics.recentOrders.length > 0 && (
        <Card className="p-6">
          <h2 className="text-lg font-bold text-slate-900 mb-4">
            Recent Orders
          </h2>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 text-slate-500">
                <tr>
                  <th className="py-2 pr-4 font-semibold">Order</th>
                  <th className="py-2 pr-4 font-semibold">Table</th>
                  <th className="py-2 pr-4 font-semibold">Status</th>
                  <th className="py-2 pr-4 font-semibold">Total</th>
                  <th className="py-2 font-semibold">Payment</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {metrics.recentOrders.map((order) => (
                  <tr key={order.id}>
                    <td className="py-3 pr-4 font-medium text-slate-900">
                      {order.orderId}
                    </td>
                    <td className="py-3 pr-4">{order.tableNumber || "-"}</td>
                    <td className="py-3 pr-4 uppercase text-xs font-semibold text-slate-600">
                      {order.status}
                    </td>
                    <td className="py-3 pr-4 font-semibold">
                      ${order.total.toFixed(2)}
                    </td>
                    <td className="py-3">
                      <span
                        className={`px-2 py-0.5 rounded-full text-xs font-semibold ${
                          order.isPaid
                            ? "bg-emerald-50 text-emerald-700"
                            : "bg-amber-50 text-amber-700"
                        }`}
                      >
                        {order.isPaid ? "Paid" : "Unpaid"}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </DashboardLayout>
  );
}
