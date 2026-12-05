"use client";

import React, { useEffect } from "react";
import { useRouter } from "next/navigation";
import { DashboardLayout, TopBar } from "@/shared/components/layout";
import { Card } from "@/shared/components/ui";
import { Grid3x3, UtensilsCrossed, Settings2, Lightbulb } from "lucide-react";
import { useAuth } from "@/shared/components/auth/AuthContext";

export default function MenuPage() {
  const { user, isLoading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!isLoading && !user) {
      router.push("/login");
    }
  }, [user, isLoading, router]);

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

  const menuSections = [
    {
      title: "Menu Categories",
      description: "Organize your menu into categories",
      icon: Grid3x3,
      href: "/menu/categories",
      iconWrap: "bg-purple-100 text-purple-700",
    },
    {
      title: "Menu Items",
      description: "Add and manage menu items, photos, and pricing",
      icon: UtensilsCrossed,
      href: "/menu/items",
      iconWrap: "bg-orange-100 text-orange-700",
    },
    {
      title: "Modifier Groups",
      description: "Create customization options (size, toppings, etc.)",
      icon: Settings2,
      href: "/menu/modifiers",
      iconWrap: "bg-emerald-100 text-emerald-700",
    },
  ];

  return (
    <DashboardLayout>
      <TopBar
        title="Menu Management"
        subtitle="Manage your restaurant's menu"
        showViewToggle={false}
      />

      {/* Info Card */}
      <Card variant="dark" hover={false} className="p-6">
        <h2 className="text-2xl font-extrabold text-white mb-2">
          Welcome to Menu Management
        </h2>
        <p className="text-amber-100/80 text-sm font-medium">
          Organize your menu, add items, upload photos, and create customization
          options. Select a section below to get started.
        </p>
      </Card>

      {/* Menu Sections Grid */}
      <div className="flex-1 overflow-y-auto min-h-0 pr-2 pb-4">
        <h3 className="text-lg font-bold text-[#1F140E] mb-4 px-1">
          Menu Sections
        </h3>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {menuSections.map((section) => {
            const Icon = section.icon;
            return (
              <Card
                key={section.href}
                className="p-8 cursor-pointer group hover:border-orange-300 transition-all duration-200"
                onClick={() => router.push(section.href)}
              >
                <div
                  className={`w-16 h-16 rounded-2xl ${section.iconWrap} flex items-center justify-center mb-6 group-hover:scale-105 transition-transform`}
                >
                  <Icon className="w-8 h-8" />
                </div>
                <h3 className="text-xl font-bold text-[#1F140E] mb-2">
                  {section.title}
                </h3>
                <p className="text-sm text-[#5C493E] font-medium">
                  {section.description}
                </p>
              </Card>
            );
          })}
        </div>

        {/* Quick Tips */}
        <div className="mt-8 bg-amber-50 border border-amber-200 rounded-2xl p-6">
          <h4 className="text-sm font-bold text-amber-950 mb-3 flex items-center gap-2">
            <Lightbulb className="w-4 h-4 text-amber-600" />
            <span>Quick Tips</span>
          </h4>
          <ul className="space-y-2 text-sm text-amber-900">
            <li className="flex items-start gap-2">
              <span className="font-bold">1.</span>
              <span>
                Start by creating <strong>categories</strong> to organize your
                menu
              </span>
            </li>
            <li className="flex items-start gap-2">
              <span className="font-bold">2.</span>
              <span>
                Add <strong>menu items</strong> with prices and descriptions
              </span>
            </li>
            <li className="flex items-start gap-2">
              <span className="font-bold">3.</span>
              <span>
                Upload <strong>photos</strong> to make items more appealing
              </span>
            </li>
            <li className="flex items-start gap-2">
              <span className="font-bold">4.</span>
              <span>
                Create <strong>modifier groups</strong> for customization
                options
              </span>
            </li>
          </ul>
        </div>
      </div>
    </DashboardLayout>
  );
}
