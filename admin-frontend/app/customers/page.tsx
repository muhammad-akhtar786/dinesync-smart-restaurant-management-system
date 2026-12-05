"use client";

import React, { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { DashboardLayout } from "@/shared/components/layout";
import { useAuth } from "@/shared/components/auth/AuthContext";
import {
  customersApi,
  type ManagedCustomer,
  type ManagedCustomerDetail,
} from "@/shared/lib/api/customers";
import { Search, ShieldBan, ShieldCheck, Eye, X } from "lucide-react";

export default function CustomersPage() {
  const { user, isLoading: authLoading } = useAuth();
  const router = useRouter();

  const [customers, setCustomers] = useState<ManagedCustomer[]>([]);
  const [selectedCustomer, setSelectedCustomer] =
    useState<ManagedCustomerDetail | null>(null);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!authLoading && !user) {
      router.push("/login");
    } else if (
      !authLoading &&
      user?.role?.toUpperCase() !== "ADMIN" &&
      user?.role?.toUpperCase() !== "MANAGER"
    ) {
      router.push("/");
    }
  }, [user, authLoading, router]);

  const fetchCustomers = useCallback(async () => {
    if (!user) return;
    try {
      setLoading(true);
      setError(null);
      const data = await customersApi.list({
        search: search || undefined,
        status: (statusFilter as "ACTIVE" | "SUSPENDED") || undefined,
      });
      setCustomers(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load customers");
    } finally {
      setLoading(false);
    }
  }, [user, search, statusFilter]);

  useEffect(() => {
    fetchCustomers();
  }, [fetchCustomers]);

  const handleViewDetails = async (id: string) => {
    try {
      const detail = await customersApi.getById(id);
      setSelectedCustomer(detail);
    } catch (err) {
      alert(err instanceof Error ? err.message : "Failed to load customer details");
    }
  };

  const handleToggleSuspend = async (id: string) => {
    try {
      const res = await customersApi.toggleSuspend(id);
      setCustomers((prev) =>
        prev.map((c) => (c.id === id ? { ...c, status: res.status } : c)),
      );
      if (selectedCustomer?.id === id) {
        setSelectedCustomer({ ...selectedCustomer, status: res.status });
      }
    } catch (err) {
      alert(err instanceof Error ? err.message : "Failed to update status");
    }
  };

  if (authLoading || !user) return null;

  return (
    <DashboardLayout>
      <div className="p-6 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">
              Customer Management
            </h1>
            <p className="text-sm text-slate-500">
              View restaurant customers, order history, and account status.
            </p>
          </div>
          <div className="flex items-center gap-3">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search name or email..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-9 pr-3 py-2 rounded-xl border border-slate-200 text-sm bg-white"
              />
            </div>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white"
            >
              <option value="">All Statuses</option>
              <option value="ACTIVE">Active</option>
              <option value="SUSPENDED">Suspended</option>
            </select>
          </div>
        </div>

        {error && (
          <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm">
            {error}
          </div>
        )}

        {loading ? (
          <div className="text-center py-12 text-slate-500">
            Loading customers...
          </div>
        ) : customers.length === 0 ? (
          <div className="text-center py-12 bg-white rounded-2xl border border-slate-200 text-slate-500">
            No customers found.
          </div>
        ) : (
          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="px-5 py-3 font-semibold">Customer</th>
                  <th className="px-5 py-3 font-semibold">Orders</th>
                  <th className="px-5 py-3 font-semibold">Total Spent</th>
                  <th className="px-5 py-3 font-semibold">Status</th>
                  <th className="px-5 py-3 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {customers.map((c) => (
                  <tr key={c.id} className="hover:bg-slate-50">
                    <td className="px-5 py-4">
                      <div className="font-semibold text-slate-900">
                        {c.fullName}
                      </div>
                      <div className="text-xs text-slate-500">{c.email}</div>
                    </td>
                    <td className="px-5 py-4">{c.ordersCount}</td>
                    <td className="px-5 py-4 font-semibold tabular-nums">
                      ${(Number(c.totalSpent) || 0).toFixed(2)}
                    </td>
                    <td className="px-5 py-4">
                      <span
                        className={`px-2.5 py-1 rounded-full text-xs font-semibold ${
                          c.status === "SUSPENDED"
                            ? "bg-red-50 text-red-700"
                            : "bg-emerald-50 text-emerald-700"
                        }`}
                      >
                        {c.status}
                      </span>
                    </td>
                    <td className="px-5 py-4 text-right space-x-2">
                      <button
                        onClick={() => handleViewDetails(c.id)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-100 text-slate-700 hover:bg-slate-200 text-xs font-semibold"
                      >
                        <Eye className="w-3.5 h-3.5" /> Details
                      </button>
                      <button
                        onClick={() => handleToggleSuspend(c.id)}
                        className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold ${
                          c.status === "SUSPENDED"
                            ? "bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                            : "bg-red-50 text-red-700 hover:bg-red-100"
                        }`}
                      >
                        {c.status === "SUSPENDED" ? (
                          <>
                            <ShieldCheck className="w-3.5 h-3.5" /> Activate
                          </>
                        ) : (
                          <>
                            <ShieldBan className="w-3.5 h-3.5" /> Suspend
                          </>
                        )}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {selectedCustomer && (
          <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl max-w-lg w-full p-6 space-y-4 shadow-xl">
              <div className="flex items-start justify-between">
                <div>
                  <h2 className="text-lg font-bold text-slate-900">
                    {selectedCustomer.fullName}
                  </h2>
                  <p className="text-xs text-slate-500">
                    {selectedCustomer.email}
                  </p>
                </div>
                <button
                  onClick={() => setSelectedCustomer(null)}
                  className="p-1.5 rounded-lg hover:bg-slate-100"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="grid grid-cols-3 gap-3 text-center bg-slate-50 p-3 rounded-xl">
                <div>
                  <p className="text-xs text-slate-500">Orders</p>
                  <p className="font-bold text-slate-900">
                    {selectedCustomer.ordersCount}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">Spent</p>
                  <p className="font-bold text-slate-900 tabular-nums">
                    ${(Number(selectedCustomer.totalSpent) || 0).toFixed(2)}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">Status</p>
                  <p className="font-bold text-slate-900">
                    {selectedCustomer.status}
                  </p>
                </div>
              </div>
              <div>
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2">
                  Recent Orders
                </h3>
                <div className="max-h-60 overflow-y-auto space-y-2">
                  {selectedCustomer.recentOrders.map((order) => (
                    <div
                      key={order.id}
                      className="flex items-center justify-between p-3 rounded-xl border border-slate-200 text-xs"
                    >
                      <div>
                        <p className="font-semibold text-slate-800">
                          {order.orderId}
                        </p>
                        <p className="text-slate-500">
                          Table {order.tableNumber || "-"} · {order.status}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="font-bold text-slate-900 tabular-nums">
                          ${(Number(order.total) || 0).toFixed(2)}
                        </p>
                        <p className="text-slate-400">
                          {order.isPaid ? "Paid" : "Unpaid"}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}
