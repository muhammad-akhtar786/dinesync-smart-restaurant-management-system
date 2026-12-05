"use client";

import React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  LayoutGrid,
  Layers,
  Utensils,
  Users2,
  Settings2,
  ChefHat,
  ClipboardList,
  AlertCircle,
  Table2,
  Soup,
  LogOut,
  BarChart3,
  MessageSquare,
  UserCheck,
} from "lucide-react";
import { useAuth } from "@/shared/components/auth/AuthContext";

const menuItems = [
  { icon: LayoutGrid, label: "Overview", href: "/" },
  { icon: Layers, label: "Tables", href: "/tables" },
  { icon: Users2, label: "Waiters", href: "/waiters" },
  { icon: ChefHat, label: "Kitchen Staff", href: "/kitchen-staff" },
  { icon: UserCheck, label: "Customers", href: "/customers" },
  { icon: Utensils, label: "Menu", href: "/menu" },
  { icon: MessageSquare, label: "Reviews", href: "/reviews" },
  { icon: BarChart3, label: "Reports", href: "/reports" },
];

export const Sidebar: React.FC = () => {
  const pathname = usePathname();
  const router = useRouter();
  const { user, logout } = useAuth();

  const handleLogout = () => {
    logout();
    router.push("/login");
  };

  // Super Admin uses a different layout without sidebar
  if (user?.role?.toUpperCase() === "SUPER_ADMIN") {
    return null;
  }

  return (
    <aside className="w-20 lg:w-64 bg-[#23140D] rounded-3xl border border-amber-900/40 shadow-[0_12px_32px_-8px_rgba(67,20,7,0.35)] flex flex-col h-full py-5 px-3 lg:px-4 overflow-hidden shrink-0">
      {/* Brand */}
      <div className="flex items-center gap-3 px-2 mb-6 justify-center lg:justify-start shrink-0">
        <div className="w-10 h-10 bg-gradient-to-br from-orange-500 to-amber-500 text-white rounded-xl flex items-center justify-center shadow-md shadow-orange-600/30 shrink-0">
          <ChefHat className="w-5 h-5" strokeWidth={2.2} />
        </div>
        <div className="hidden lg:block min-w-0">
          <span className="font-extrabold text-lg text-white tracking-tight block leading-tight">
            DineSync
          </span>
          <span className="text-amber-300/80 font-semibold text-xs capitalize">
            {user?.role?.toLowerCase().replace("_", " ") || "Admin"}
          </span>
        </div>
      </div>

      {/* Navigation - Scrollable context */}
      <nav aria-label="Primary navigation" className="flex-1 space-y-1 flex flex-col items-center lg:items-stretch overflow-y-auto no-scrollbar pb-4">
        {/* Admin & Manager menu items */}
        {(user?.role?.toUpperCase() === "ADMIN" ||
          user?.role?.toUpperCase() === "MANAGER") &&
          menuItems.map((item) => {
            const Icon = item.icon;
            const isActive =
              item.href === "/"
                ? pathname === "/"
                : pathname === item.href || pathname.startsWith(`${item.href}/`);

            return (
              <Link
                key={item.href}
                href={item.href}
                title={item.label}
                aria-current={isActive ? "page" : undefined}
                className={`flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm transition-all duration-150 ${
                  isActive
                    ? "bg-orange-600 text-white font-semibold shadow-md shadow-orange-950/40"
                    : "text-amber-100/75 font-medium hover:text-white hover:bg-white/10"
                }`}
              >
                <Icon className="w-5 h-5 shrink-0" strokeWidth={isActive ? 2.25 : 1.75} />
                <span className="hidden lg:block truncate">{item.label}</span>
              </Link>
            );
          })}

        {(user?.role?.toUpperCase() === "ADMIN" ||
          user?.role?.toUpperCase() === "WAITER") && (
          <div className="w-full pt-3 mt-3 border-t border-white/10 space-y-1">
            <span className="hidden lg:block px-3.5 pb-1 text-[11px] font-bold uppercase tracking-wider text-amber-200/50">
              Floor &amp; Kitchen
            </span>

            {/* Waiter Orders */}
            <Link
              href="/waiter/orders"
              title="Waiter Orders"
              aria-current={pathname === "/waiter/orders" ? "page" : undefined}
              className={`flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm transition-all duration-150 ${
                pathname === "/waiter/orders"
                  ? "bg-orange-600 text-white font-semibold shadow-md shadow-orange-950/40"
                  : "text-amber-100/75 font-medium hover:text-white hover:bg-white/10"
              }`}
            >
              <ClipboardList className="w-5 h-5 shrink-0" strokeWidth={pathname === "/waiter/orders" ? 2.25 : 1.75} />
              <span className="hidden lg:block truncate">Waiter Orders</span>
            </Link>

            {/* Waiter Tables */}
            {user?.role?.toUpperCase() === "WAITER" && (
              <Link
                href="/waiter/tables"
                title="My Tables"
                aria-current={pathname === "/waiter/tables" ? "page" : undefined}
                className={`flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm transition-all duration-150 ${
                  pathname === "/waiter/tables"
                    ? "bg-orange-600 text-white font-semibold shadow-md shadow-orange-950/40"
                    : "text-amber-100/75 font-medium hover:text-white hover:bg-white/10"
                }`}
              >
                <Table2 className="w-5 h-5 shrink-0" strokeWidth={pathname === "/waiter/tables" ? 2.25 : 1.75} />
                <span className="hidden lg:block truncate">My Tables</span>
              </Link>
            )}

            {/* Kitchen Display */}
            {user?.role?.toUpperCase() === "ADMIN" && (
              <Link
                href="/kitchen"
                title="Kitchen Display"
                aria-current={pathname === "/kitchen" ? "page" : undefined}
                className={`flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm transition-all duration-150 ${
                  pathname === "/kitchen"
                    ? "bg-orange-600 text-white font-semibold shadow-md shadow-orange-950/40"
                    : "text-amber-100/75 font-medium hover:text-white hover:bg-white/10"
                }`}
              >
                <Soup className="w-5 h-5 shrink-0" strokeWidth={pathname === "/kitchen" ? 2.25 : 1.75} />
                <span className="hidden lg:block truncate">Kitchen</span>
              </Link>
            )}
          </div>
        )}
      </nav>

      {/* Footer Actions - Fixed at bottom */}
      <div className="mt-auto pt-3 border-t border-white/10 flex flex-col items-center lg:items-stretch shrink-0">
        <button
          onClick={handleLogout}
          title="Logout"
          className="flex items-center gap-3 px-3.5 py-2.5 text-rose-300 hover:text-white hover:bg-rose-600/25 rounded-xl text-sm font-semibold transition-colors duration-150"
        >
          <LogOut className="w-5 h-5 shrink-0" strokeWidth={1.75} />
          <span className="hidden lg:block">Logout</span>
        </button>
      </div>
    </aside>
  );
};
