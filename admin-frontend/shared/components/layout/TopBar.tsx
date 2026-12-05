"use client";

import React from "react";
import Link from "next/link";
import { ClipboardList, Plus } from "lucide-react";

export interface TopBarProps {
  title: string;
  subtitle?: string;
  onAddClick?: () => void;
  showViewToggle?: boolean;
  currentView?: "list" | "map";
  onViewChange?: (view: "list" | "map") => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  title,
  subtitle,
  onAddClick,
}) => {
  return (
    <header className="min-h-16 flex flex-wrap items-center justify-between gap-4 px-1 py-2">
      <div>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-[#1F140E] tracking-tight leading-tight">
          {title}
        </h1>
        {subtitle && (
          <p className="text-sm text-[#6B5447] font-medium mt-1">{subtitle}</p>
        )}
      </div>

      <div className="flex items-center gap-3">
        <Link
          href="/waiter/orders"
          aria-label="Open live orders"
          title="Live Orders"
          className="h-11 px-4 bg-white rounded-xl border border-orange-200 shadow-xs flex items-center gap-2 hover:bg-orange-50 hover:border-orange-300 text-orange-800 text-sm font-semibold transition-colors duration-150"
        >
          <ClipboardList className="w-4 h-4 text-orange-600" strokeWidth={2.2} />
          <span className="hidden sm:inline">Live Orders</span>
        </Link>

        {onAddClick && (
          <button
            onClick={onAddClick}
            aria-label="Add new item"
            className="h-11 px-4 bg-orange-600 hover:bg-orange-700 text-white rounded-xl shadow-md shadow-orange-600/20 flex items-center gap-2 text-sm font-semibold transition-colors duration-150"
          >
            <Plus className="w-4 h-4" strokeWidth={2.25} />
            <span>Add New</span>
          </button>
        )}
      </div>
    </header>
  );
};
