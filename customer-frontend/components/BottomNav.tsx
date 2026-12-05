"use client";

import { usePathname } from "next/navigation";
import Link from "next/link";
import { useCart } from "@/lib/cart-context";

interface BottomNavProps {
  token: string;
  action?: {
    label: string;
    subLabel?: string;
    amount?: number;
    tax?: number;
    count?: number;
    onClick: () => void;
    disabled?: boolean;
    isLoading?: boolean;
  };
}

export default function BottomNav({ token, action }: BottomNavProps) {
  const pathname = usePathname();
  const { getTotalItems } = useCart();
  const totalItems = getTotalItems();

  const validToken =
    token && token !== "null" && token !== "undefined" ? token : "";
  const withToken = (path: string) =>
    validToken ? `${path}?token=${encodeURIComponent(validToken)}` : path;

  const isActive = (path: string) => {
    if (path === "/menu") {
      return pathname === "/menu" || pathname.startsWith("/menu/");
    }
    return pathname === path;
  };

  const navItems = [
    {
      name: "Menu",
      path: "/menu",
      icon: (active: boolean) => (
        <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={active ? 2.5 : 2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M16 11V7a4 4 0 00-8 0v4M5 9h14l1 12H4L5 9z" />
        </svg>
      ),
    },
    {
      name: "Cart",
      path: "/cart",
      icon: (active: boolean) => (
        <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={active ? 2.5 : 2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M3 3h2l.4 2M7 13h10l4-8H5.4M7 13L5.4 5M7 13l-2.293 2.293c-.63.63-.184 1.707.707 1.707H17m0 0a2 2 0 100 4 2 2 0 000-4zm-8 2a2 2 0 11-4 0 2 2 0 014 0z" />
        </svg>
      ),
    },
    {
      name: "Orders",
      path: "/order-tracking",
      icon: (active: boolean) => (
        <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={active ? 2.5 : 2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
        </svg>
      ),
    },
    {
      name: "Alerts",
      path: "/notifications",
      icon: (active: boolean) => (
        <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={active ? 2.5 : 2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" />
        </svg>
      ),
    },
    {
      name: "Profile",
      path: "/profile",
      icon: (active: boolean) => (
        <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={active ? 2.5 : 2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
        </svg>
      ),
    },
  ];

  const showCartSummary = totalItems > 0 && pathname !== "/cart";
  const totalPrice = useCart().getTotalPrice();

  return (
    <div className="fixed bottom-8 left-1/2 -translate-x-1/2 w-[92%] max-w-md z-50">
      <div className="bg-[#23140D]/95 backdrop-blur-2xl border border-orange-300/20 rounded-[32px] shadow-[0_22px_54px_rgba(124,45,18,0.42)] overflow-hidden">
        {/* Priority Action (Checkout/Complete Order) */}
        {action ? (
          <button
            onClick={action.onClick}
            disabled={action.disabled || action.isLoading}
            className="w-full flex items-center justify-between p-5 bg-gradient-to-r from-orange-600/30 via-amber-500/15 to-transparent border-b border-orange-300/15 active:bg-orange-600/40 transition-all disabled:opacity-50 group/action"
          >
            <div className="flex items-center gap-4 min-w-0 flex-1">
              {action.count !== undefined && (
                <div className="w-10 h-10 rounded-xl bg-orange-600 flex items-center justify-center text-white ring-1 ring-orange-400/50 shadow-md shadow-orange-600/30 transition-all font-black text-sm shrink-0 tabular-nums">
                  {action.count}
                </div>
              )}
              <div className="text-left min-w-0">
                {action.subLabel && (
                  <h4 className="text-[10px] font-bold uppercase tracking-[0.14em] text-amber-200/80 leading-none mb-1.5 truncate">
                    {action.subLabel}
                  </h4>
                )}
                <p className="text-sm font-black text-white tracking-wider uppercase leading-none whitespace-nowrap">
                  {action.label}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-4 shrink-0">
              {action.amount !== undefined && (
                <div className="text-right">
                  <h4 className="text-[10px] font-bold uppercase tracking-[0.12em] text-amber-200/80 leading-none mb-1.5 whitespace-nowrap">
                    {action.tax !== undefined ? `Inc. $${(Number(action.tax) || 0).toFixed(2)} Tax` : 'Total'}
                  </h4>
                  <p className="text-lg font-black text-amber-300 leading-none tabular-nums">${(Number(action.amount) || 0).toFixed(2)}</p>
                </div>
              )}
              <div className={`w-10 h-10 rounded-full flex items-center justify-center transition-all ${action.isLoading ? "bg-white/10" : "bg-orange-600 text-white shadow-lg shadow-orange-600/30 group-hover/action:bg-emerald-500"}`}>
                {action.isLoading ? (
                  <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                ) : (
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" />
                  </svg>
                )}
              </div>
            </div>
          </button>
        ) : (
          /* Integrated Cart Summary */
          showCartSummary && (
            <Link
              href={withToken("/cart")}
              className="flex items-center justify-between p-4 bg-gradient-to-r from-orange-600/25 via-amber-500/10 to-transparent border-b border-orange-300/15 active:bg-orange-600/35 transition-colors group/cart"
            >
              <div className="flex items-center gap-4">
                <div className="w-12 h-12 rounded-2xl bg-orange-600 flex items-center justify-center text-white ring-1 ring-orange-400/50 shadow-md shadow-orange-600/25 transition-all">
                  <span className="font-black text-lg tabular-nums">{totalItems}</span>
                </div>
                <div>
                  <h4 className="text-[10px] font-bold uppercase tracking-[0.16em] text-amber-200/80 leading-none mb-1">Items in Cart</h4>
                  <p className="text-sm font-bold text-white tracking-wide">Review Order</p>
                </div>
              </div>
              <div className="flex items-center gap-3">
                <div className="text-right">
                  <h4 className="text-[10px] font-bold uppercase tracking-[0.16em] text-amber-200/80 leading-none mb-1">Total Est.</h4>
                  <p className="text-sm font-black text-amber-300 tabular-nums">${(Number(totalPrice) || 0).toFixed(2)}</p>
                </div>
                <div className="w-8 h-8 rounded-full bg-orange-500/25 flex items-center justify-center text-amber-200 group-hover/cart:text-white group-hover/cart:bg-orange-600 transition-all">
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M9 5l7 7-7 7" />
                  </svg>
                </div>
              </div>
            </Link>
          )
        )}

        {/* Navigation Section */}
        <nav className="flex justify-around items-center h-20 px-3">
          {navItems.map((item) => {
            const active = isActive(item.path);
            return (
              <Link
                key={item.path}
                href={withToken(item.path)}
                aria-label={item.name}
                className={`flex-1 flex flex-col items-center justify-center py-2.5 gap-1 relative group transition-colors duration-150`}
              >
                {/* Icon wrapper */}
                <div className={`transition-transform duration-150 ${active ? "text-orange-400 scale-110" : "text-amber-100/65 group-hover:text-amber-100"}`}>
                  {item.icon(active)}
                </div>

                <span className={`text-[10px] font-bold tracking-wide leading-none ${active ? "text-orange-300" : "text-amber-100/65 group-hover:text-amber-100"}`}>
                  {item.name}
                </span>

                {/* Active Indicator */}
                <div className={`h-1 w-5 rounded-full bg-orange-500 transition-opacity duration-150 ${active ? "opacity-100" : "opacity-0"}`} />

                {/* Individual Icon Badges (Subtle) */}
                {item.path === "/cart" && totalItems > 0 && !showCartSummary && (
                  <div className="absolute top-1.5 right-1/4 bg-orange-500 text-white text-[9px] font-black rounded-full w-4 h-4 flex items-center justify-center border-2 border-[#23140D] tabular-nums">
                    {totalItems}
                  </div>
                )}
              </Link>
            );
          })}
        </nav>
      </div>
    </div>
  );
}
