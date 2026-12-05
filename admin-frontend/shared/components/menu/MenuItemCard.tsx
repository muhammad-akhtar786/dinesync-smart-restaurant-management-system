"use client";

import React, { useState, useRef, useEffect } from "react";
import { Card, Badge } from "@/shared/components/ui";
import {
  MoreHorizontal,
  Edit2,
  Trash2,
  Crown,
  ImageIcon,
  DollarSign,
  Clock,
  Grid3x3,
  Zap,
  Eye,
} from "lucide-react";
import type { MenuItem } from "@/shared/types/menu";
import { menuApi } from "@/shared/lib/api/menu";

export interface MenuItemCardProps {
  item: MenuItem;
  onView: (item: MenuItem) => void;
  onEdit: (item: MenuItem) => void;
  onDelete: (item: MenuItem) => void;
  onManagePhotos: (item: MenuItem) => void;
  onManageModifiers: (item: MenuItem) => void;
  onToggleStatus: (item: MenuItem) => void;
}

const statusVariants = {
  available: "active" as const,
  unavailable: "inactive" as const,
  sold_out: "inactive" as const,
};

export const MenuItemCard: React.FC<MenuItemCardProps> = ({
  item,
  onView,
  onEdit,
  onDelete,
  onManagePhotos,
  onManageModifiers,
  onToggleStatus,
}) => {
  const [showMenu, setShowMenu] = useState(false);
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [photoLoading, setPhotoLoading] = useState<boolean>(Boolean(item.primaryPhoto));
  const menuRef = useRef<HTMLDivElement>(null);
  const isAvailable = item.status === "available";

  // Fetch photo data when primaryPhoto is available
  useEffect(() => {
    let active = true;
    let objectUrl: string | null = null;

    if (!item.primaryPhoto) {
      setPhotoUrl(null);
      setPhotoLoading(false);
      return;
    }

    setPhotoLoading(true);
    menuApi
      .getPhotoData(item.id, item.primaryPhoto)
      .then((blob) => {
        if (!active) return;
        objectUrl = URL.createObjectURL(blob);
        setPhotoUrl(objectUrl);
      })
      .catch((error) => {
        if (!active) return;
        console.error("Failed to load photo:", error);
        setPhotoUrl(null);
      })
      .finally(() => {
        if (active) setPhotoLoading(false);
      });

    return () => {
      active = false;
      if (objectUrl) {
        URL.revokeObjectURL(objectUrl);
      }
    };
  }, [item.primaryPhoto, item.id]);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setShowMenu(false);
      }
    };

    if (showMenu) {
      document.addEventListener("mousedown", handleClickOutside);
    }
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [showMenu]);

  return (
    <Card
      className={`p-5 flex flex-col gap-4 group relative overflow-visible ${
        !isAvailable ? "opacity-75 hover:opacity-100" : ""
      }`}
    >
      {/* Image */}
      {photoUrl ? (
        <div className="w-full h-44 rounded-xl overflow-hidden bg-orange-50 outline-1 -outline-offset-1 outline-black/10">
          <img
            src={photoUrl}
            alt={item.name}
            className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-200"
          />
        </div>
      ) : photoLoading ? (
        <div className="w-full h-44 rounded-xl bg-slate-100 animate-pulse" />
      ) : (
        <div className="w-full h-44 rounded-xl bg-slate-100 flex items-center justify-center">
          <ImageIcon className="w-10 h-10 text-slate-400" strokeWidth={1.5} />
        </div>
      )}

      {/* Header */}
      <div className="flex justify-between items-start gap-3">
        <div className="flex-1 min-w-0">
          <h4 className="text-lg font-bold text-[#1F140E] flex items-center gap-2 truncate">
            {item.name}
            {item.isChefRecommended && (
              <Crown className="w-4 h-4 text-orange-600 fill-orange-500 flex-shrink-0" />
            )}
          </h4>
          <span className="text-slate-600 text-sm font-medium">
            {item.categoryName || "Uncategorized"}
          </span>
        </div>
        <Badge variant={statusVariants[item.status]}>
          {item.status.replace("_", " ")}
        </Badge>
      </div>

      {/* Description */}
      {item.description && (
        <p className="text-sm text-slate-600 line-clamp-2 leading-relaxed">{item.description}</p>
      )}

      {/* Stats */}
      <div className="flex items-center gap-6 my-1">
        <div className="flex flex-col">
          <span className="text-xs text-slate-500 font-bold uppercase tracking-wide flex items-center gap-1">
            <DollarSign className="w-3 h-3" />
            Price
          </span>
          <span
            className={`text-lg font-bold tabular-nums text-orange-700 ${!isAvailable ? "text-stone-400" : ""}`}
          >
            ${Number(item.price).toFixed(2)}
          </span>
        </div>
        {item.prepTimeMinutes !== undefined && (
          <>
            <div className="h-8 w-px bg-slate-200"></div>
            <div className="flex flex-col">
              <span className="text-xs text-slate-500 font-bold uppercase tracking-wide flex items-center gap-1">
                <Clock className="w-3 h-3" />
                Prep
              </span>
              <span
                className={`text-lg font-bold tabular-nums text-orange-700 ${!isAvailable ? "text-stone-400" : ""}`}
              >
                {item.prepTimeMinutes}m
              </span>
            </div>
          </>
        )}
      </div>

      {/* Actions */}
      <div className="mt-auto pt-4 border-t border-slate-100 flex gap-2 relative">
        <button
          onClick={(e) => {
            e.stopPropagation();
            onManagePhotos(item);
          }}
          className="flex-1 bg-white border border-orange-200 text-orange-800 py-2 rounded-xl text-xs font-semibold hover:bg-orange-50 transition-colors"
        >
          Photos
        </button>

        <button
          onClick={(e) => {
            e.stopPropagation();
            onView(item);
          }}
          className="flex-1 bg-orange-600 text-white py-2 rounded-xl text-xs font-semibold hover:bg-orange-700 shadow-xs transition-colors"
        >
          View
        </button>

        <button
          onClick={(e) => {
            e.stopPropagation();
            onEdit(item);
          }}
          className="flex-1 bg-orange-50 text-orange-900 border border-orange-200/70 py-2 rounded-xl text-xs font-semibold hover:bg-orange-100 transition-colors"
        >
          Edit
        </button>

        <div className="relative" ref={menuRef}>
          <button
            onClick={(e) => {
              e.stopPropagation();
              setShowMenu(!showMenu);
            }}
            aria-label={`More actions for ${item.name}`}
            className={`px-3 h-full rounded-xl transition-colors ${
              showMenu ? "bg-slate-200" : "bg-slate-100 hover:bg-slate-200"
            }`}
          >
            <MoreHorizontal className="w-4 h-4 text-slate-700" />
          </button>

          {showMenu && (
            <div className="absolute bottom-full right-0 mb-2 w-48 bg-white rounded-2xl shadow-xl border border-gray-100 py-2 z-20 transition-all">
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  setShowMenu(false);
                  onManageModifiers(item);
                }}
                className="w-full px-4 py-2.5 text-left text-sm font-bold text-gray-700 hover:bg-gray-50 flex items-center gap-3 transition-colors"
              >
                <div className="w-8 h-8 rounded-lg bg-purple-50 flex items-center justify-center">
                  <Grid3x3 className="w-4 h-4 text-purple-600" />
                </div>
                Modifiers
              </button>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  setShowMenu(false);
                  onToggleStatus(item);
                }}
                className="w-full px-4 py-2.5 text-left text-sm font-bold text-gray-700 hover:bg-gray-50 flex items-center gap-3 transition-colors"
              >
                <div className="w-8 h-8 rounded-lg bg-green-50 flex items-center justify-center">
                  <Zap className="w-4 h-4 text-green-600" />
                </div>
                {isAvailable ? "Mark Unavailable" : "Mark Available"}
              </button>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  setShowMenu(false);
                  onDelete(item);
                }}
                className="w-full px-4 py-2.5 text-left text-sm font-bold text-red-600 hover:bg-red-50 flex items-center gap-3 transition-colors"
              >
                <div className="w-8 h-8 rounded-lg bg-red-50 flex items-center justify-center">
                  <Trash2 className="w-4 h-4 text-red-600" />
                </div>
                Delete
              </button>
            </div>
          )}
        </div>
      </div>
    </Card>
  );
};
