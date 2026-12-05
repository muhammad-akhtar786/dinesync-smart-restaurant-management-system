'use client';

import React, { useState } from 'react';
import { User, Mail, Table2, MoreVertical, Edit2, Trash2, PauseCircle, PlayCircle } from 'lucide-react';
import type { Waiter } from '../../types/waiter';

interface WaiterCardProps {
  waiter: Waiter;
  onEdit: (waiter: Waiter) => void;
  onDelete: (waiter: Waiter) => void;
  onSuspend: (waiter: Waiter) => void;
}

export const WaiterCard: React.FC<WaiterCardProps> = ({
  waiter,
  onEdit,
  onDelete,
  onSuspend,
}) => {
  const [showMenu, setShowMenu] = useState(false);

  const getStatusBadge = () => {
    switch (waiter.status) {
      case 'ACTIVE':
        return (
          <span className="px-3 py-1 rounded-full bg-green-100 text-green-700 text-xs font-extrabold uppercase tracking-wide">
            Active
          </span>
        );
      case 'SUSPENDED':
        return (
          <span className="px-3 py-1 rounded-full bg-orange-100 text-orange-700 text-xs font-extrabold uppercase tracking-wide">
            Suspended
          </span>
        );
      case 'DELETED':
        return (
          <span className="px-3 py-1 rounded-full bg-red-100 text-red-700 text-xs font-extrabold uppercase tracking-wide">
            Deleted
          </span>
        );
      default:
        return null;
    }
  };

  return (
    <div className="bg-white rounded-2xl border border-slate-200/80 shadow-[0_2px_10px_-2px_rgba(15,23,42,0.05)] hover:shadow-[0_10px_24px_-4px_rgba(15,23,42,0.1)] transition-shadow duration-150 p-5 flex flex-col gap-4 group relative">
      {/* Header */}
      <div className="flex justify-between items-start gap-3">
        <div className="flex items-center gap-3 min-w-0">
          {/* Avatar */}
          <div className="w-11 h-11 bg-sky-100 border border-sky-200 rounded-xl flex items-center justify-center shrink-0">
            <User className="w-5 h-5 text-sky-700" strokeWidth={1.9} />
          </div>

          {/* Name & Email */}
          <div className="min-w-0">
            <h4 className="text-lg font-bold text-[#1F140E] truncate">{waiter.full_name}</h4>
            <div className="flex items-center gap-1.5 text-sm text-[#6B5447] font-medium truncate">
              <Mail className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">{waiter.email}</span>
            </div>
          </div>
        </div>

        {/* Status Badge */}
        <div className="shrink-0">{getStatusBadge()}</div>
      </div>

      {/* Stats */}
      <div className="flex items-center gap-3 bg-orange-50/70 border border-orange-200/70 rounded-xl p-3">
        <div className="bg-white border border-orange-200 p-2 rounded-lg">
          <Table2 className="w-4 h-4 text-orange-700" strokeWidth={1.9} />
        </div>
        <div>
          <p className="text-xs font-bold uppercase tracking-wide text-[#7A6355]">
            Assigned Tables
          </p>
          <p className="text-lg font-bold text-[#1F140E] tabular-nums">
            {waiter.assignedTablesCount}
          </p>
        </div>
      </div>

      {/* Actions */}
      <div className="mt-auto pt-3 border-t border-orange-100 flex gap-2 relative">
        {/* Edit Button */}
        <button
          onClick={() => onEdit(waiter)}
          className="flex-1 py-2 rounded-xl text-xs font-semibold transition-colors bg-orange-50 hover:bg-orange-100 text-orange-900 border border-orange-200/70"
          disabled={waiter.status === 'DELETED'}
        >
          <div className="flex items-center justify-center gap-1.5">
            <Edit2 className="w-3.5 h-3.5" />
            <span>Edit</span>
          </div>
        </button>

        {/* More Actions Menu */}
        <div className="relative">
          <button
            onClick={() => setShowMenu(!showMenu)}
            aria-label={`More actions for ${waiter.full_name}`}
            className="w-9 h-9 rounded-xl bg-slate-100 hover:bg-slate-200 flex items-center justify-center transition-colors"
          >
            <MoreVertical className="w-4 h-4 text-slate-700" />
          </button>

          {/* Dropdown Menu */}
          {showMenu && (
            <>
              {/* Backdrop */}
              <div
                className="fixed inset-0 z-10"
                onClick={() => setShowMenu(false)}
              />

              {/* Menu */}
              <div className="absolute right-0 mt-2 w-48 bg-white rounded-xl shadow-lg border border-gray-100 py-1 z-20">
                {waiter.status !== 'DELETED' && (
                  <button
                    onClick={() => {
                      onSuspend(waiter);
                      setShowMenu(false);
                    }}
                    className="w-full px-4 py-2.5 text-left text-sm font-semibold text-gray-700 hover:bg-slate-50 flex items-center gap-2 transition-colors"
                  >
                    {waiter.status === 'SUSPENDED' ? (
                      <>
                        <PlayCircle className="w-4 h-4 text-green-600" />
                        <span>Activate</span>
                      </>
                    ) : (
                      <>
                        <PauseCircle className="w-4 h-4 text-orange-600" />
                        <span>Suspend</span>
                      </>
                    )}
                  </button>
                )}

                <button
                  onClick={() => {
                    onDelete(waiter);
                    setShowMenu(false);
                  }}
                  className="w-full px-4 py-2.5 text-left text-sm font-semibold text-red-600 hover:bg-red-50 flex items-center gap-2 transition-colors"
                  disabled={waiter.status === 'DELETED'}
                >
                  <Trash2 className="w-4 h-4" />
                  <span>Delete</span>
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
