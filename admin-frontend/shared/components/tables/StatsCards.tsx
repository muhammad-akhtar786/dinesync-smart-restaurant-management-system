'use client';

import React from 'react';
import { Card } from '@/shared/components/ui';
import { Flame, Zap, QrCode } from 'lucide-react';

export interface StatsCardsProps {
  totalTables: number;
  activeTables: number;
  qrValidPercentage: number;
  onManageQR?: () => void;
}

export const StatsCards: React.FC<StatsCardsProps> = ({
  totalTables,
  activeTables,
  qrValidPercentage,
  onManageQR,
}) => {
  return (
    <div className="grid grid-cols-2 md:grid-cols-4 gap-5 shrink-0">
      {/* Total Tables */}
      <Card className="p-5 flex flex-col justify-between h-32">
        <div className="w-9 h-9 rounded-xl bg-orange-100 text-orange-700 flex items-center justify-center">
          <Flame className="w-4 h-4" />
        </div>
        <div>
          <span className="text-2xl font-extrabold text-[#1F140E] tabular-nums block">{totalTables}</span>
          <span className="text-[#6B5447] text-sm font-semibold">Total Tables</span>
        </div>
      </Card>

      {/* Active Tables */}
      <Card className="p-5 flex flex-col justify-between h-32">
        <div className="w-9 h-9 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center">
          <Zap className="w-4 h-4" />
        </div>
        <div>
          <span className="text-2xl font-extrabold text-[#1F140E] tabular-nums block">{activeTables}</span>
          <span className="text-[#6B5447] text-sm font-semibold">Active Now</span>
        </div>
      </Card>

      {/* QR Status */}
      <Card
        variant="dark"
        className="p-5 flex flex-col justify-between h-32 md:col-span-2"
        hover={false}
      >
        <div className="flex justify-between items-start">
          <div className="w-9 h-9 rounded-xl bg-orange-600/30 text-amber-300 border border-orange-400/25 flex items-center justify-center">
            <QrCode className="w-4 h-4" />
          </div>
          <span className="bg-white/10 text-amber-200 px-3 py-1 rounded-full text-xs font-bold">
            System Status
          </span>
        </div>
        <div className="flex justify-between items-end">
          <div>
            <span className="text-2xl font-extrabold text-white tabular-nums block">{qrValidPercentage}%</span>
            <span className="text-amber-200/80 text-sm font-semibold">QR Tokens Valid</span>
          </div>
          {onManageQR && (
            <button
              onClick={onManageQR}
              className="bg-orange-600 hover:bg-orange-500 text-white px-4 py-2 rounded-xl text-sm font-bold shadow-md shadow-orange-950/30 transition-colors"
            >
              Manage
            </button>
          )}
        </div>
      </Card>
    </div>
  );
};
