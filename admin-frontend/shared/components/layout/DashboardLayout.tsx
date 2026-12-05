"use client";

import React from "react";
import { Sidebar } from "./Sidebar";

export interface DashboardLayoutProps {
  children: React.ReactNode;
}

export const DashboardLayout: React.FC<DashboardLayoutProps> = ({
  children,
}) => {
  return (
    <div className="h-screen flex p-4 gap-5 overflow-hidden bg-[#F7F1E7] text-[#1F140E]">
      <Sidebar />
      <main className="flex-1 flex flex-col min-h-0 gap-5 overflow-auto pr-1">
        {children}
      </main>
    </div>
  );
};
