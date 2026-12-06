"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  LayoutDashboard,
  ShoppingBag,
  Package,
  Receipt,
  History,
  Sparkles,
  MessageSquare,
  Clock,
  Users,
  FileSearch,
  Settings,
  LogOut,
  Menu,
  X,
  Store,
  ChevronDown,
} from "lucide-react";

const PRIMARY_NAV = [
  { label: "Dashboard", href: "/dashboard", icon: LayoutDashboard },
  { label: "Kasir", href: "/dashboard/pos", icon: ShoppingBag },
  { label: "Produk", href: "/dashboard/products", icon: Package },
  { label: "Pengeluaran", href: "/dashboard/expenses", icon: Receipt },
  { label: "Riwayat", href: "/dashboard/sales", icon: History },
  { label: "Asisten AI", href: "/dashboard/assistant", icon: Sparkles },
];

const SECONDARY_NAV = [
  { label: "Chat AI", href: "/dashboard/assistant/chat", icon: MessageSquare },
  { label: "Shift Kasir", href: "/dashboard/shifts", icon: Clock },
  { label: "Tim & Peran", href: "/dashboard/members", icon: Users },
  { label: "Log Audit", href: "/dashboard/audit", icon: FileSearch },
  { label: "Pengaturan Toko", href: "/dashboard/settings", icon: Settings },
];

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);

  const handleLogout = () => {
    document.cookie = "session_token=; Max-Age=0; path=/;";
    router.push("/auth/login");
  };

  const isSecondaryActive = SECONDARY_NAV.some((item) => pathname === item.href);

  return (
    <div className="relative min-h-screen bg-[#FAF7F0] text-[#1C2522] selection:bg-[#28665A] selection:text-white">
      {/* Subtle Ambient Orbs */}
      <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
        <div className="absolute -left-24 -top-24 h-96 w-96 rounded-full bg-[#28665A]/10 blur-3xl" />
        <div className="absolute -right-24 top-1/3 h-80 w-80 rounded-full bg-[#D98652]/10 blur-3xl" />
      </div>

      {/* FLOATING GNOME TOP NAVBAR */}
      <header className="sticky top-0 z-40 px-3 pt-3 sm:px-6 sm:pt-4">
        <nav className="gnome-glass mx-auto flex max-w-7xl items-center justify-between rounded-2xl px-4 py-2.5">
          {/* Brand */}
          <Link href="/dashboard" className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#28665A] text-white shadow-sm">
              <Store className="h-5 w-5" />
            </div>
            <div>
              <span className="text-base font-bold tracking-tight text-[#1C2522]">
                Smart<span className="text-[#28665A]">POS</span>
              </span>
              <span className="hidden sm:block text-[10px] font-medium leading-none text-[#5C6B66]">
                UMKM Workspace
              </span>
            </div>
          </Link>

          {/* Desktop Pill Navigation */}
          <div className="hidden lg:flex items-center gap-1 rounded-xl bg-[#1C2522]/[0.04] p-1">
            {PRIMARY_NAV.map((item) => {
              const Icon = item.icon;
              const isActive = pathname === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition-all ${
                    isActive
                      ? "bg-[#28665A] text-white shadow-sm"
                      : "text-[#5C6B66] hover:bg-white/70 hover:text-[#1C2522]"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {item.label}
                </Link>
              );
            })}

            {/* Secondary Routes Dropdown (Shifts, Members, Audit, Settings, AI Chat) */}
            <div className="relative">
              <button
                onClick={() => setMoreMenuOpen(!moreMenuOpen)}
                className={`flex items-center gap-1 rounded-lg px-3 py-2 text-xs font-semibold transition-all ${
                  isSecondaryActive
                    ? "bg-[#28665A] text-white shadow-sm"
                    : "text-[#5C6B66] hover:bg-white/70 hover:text-[#1C2522]"
                }`}
              >
                <span>Lainnya</span>
                <ChevronDown className="h-3.5 w-3.5" />
              </button>

              {moreMenuOpen && (
                <>
                  <div
                    className="fixed inset-0 z-10"
                    onClick={() => setMoreMenuOpen(false)}
                  />
                  <div className="gnome-glass absolute right-0 mt-2 w-52 rounded-2xl p-1.5 shadow-xl z-20">
                    {SECONDARY_NAV.map((item) => {
                      const Icon = item.icon;
                      const isActive = pathname === item.href;
                      return (
                        <Link
                          key={item.href}
                          href={item.href}
                          onClick={() => setMoreMenuOpen(false)}
                          className={`flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-semibold transition ${
                            isActive
                              ? "bg-[#28665A] text-white"
                              : "text-[#1C2522] hover:bg-white/80"
                          }`}
                        >
                          <Icon className="h-3.5 w-3.5" />
                          {item.label}
                        </Link>
                      );
                    })}
                  </div>
                </>
              )}
            </div>
          </div>

          {/* Right Actions */}
          <div className="flex items-center gap-2">
            <button
              onClick={handleLogout}
              className="hidden sm:flex items-center gap-1.5 rounded-xl border border-[#1C2522]/10 bg-white/60 px-3.5 py-2 text-xs font-semibold text-[#5C6B66] transition hover:border-red-200 hover:bg-red-50 hover:text-red-700"
            >
              <LogOut className="h-3.5 w-3.5" />
              Keluar
            </button>

            <button
              onClick={() => setDrawerOpen(!drawerOpen)}
              aria-label="Menu Navigasi"
              className="flex lg:hidden h-9 w-9 items-center justify-center rounded-xl border border-[#1C2522]/10 bg-white/80 text-[#1C2522]"
            >
              {drawerOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </nav>

        {/* Mobile & Tablet Full Drawer */}
        {drawerOpen && (
          <div className="gnome-glass mt-2 rounded-2xl p-4 lg:hidden">
            <p className="mb-2 text-[10px] font-bold uppercase tracking-wider text-[#5C6B66]">
              Operasional Utama
            </p>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {PRIMARY_NAV.map((item) => {
                const Icon = item.icon;
                const isActive = pathname === item.href;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setDrawerOpen(false)}
                    className={`flex items-center gap-2 rounded-xl p-2.5 text-xs font-semibold transition ${
                      isActive
                        ? "bg-[#28665A] text-white"
                        : "bg-white/60 text-[#1C2522] hover:bg-white"
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </div>

            <p className="mb-2 mt-4 text-[10px] font-bold uppercase tracking-wider text-[#5C6B66]">
              Manajemen & Sistem
            </p>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {SECONDARY_NAV.map((item) => {
                const Icon = item.icon;
                const isActive = pathname === item.href;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setDrawerOpen(false)}
                    className={`flex items-center gap-2 rounded-xl p-2.5 text-xs font-semibold transition ${
                      isActive
                        ? "bg-[#28665A] text-white"
                        : "bg-white/60 text-[#1C2522] hover:bg-white"
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </div>

            <div className="mt-4 flex justify-end border-t border-[#1C2522]/10 pt-3">
              <button
                onClick={handleLogout}
                className="flex items-center gap-1.5 rounded-xl bg-red-50 px-4 py-2 text-xs font-semibold text-red-700"
              >
                <LogOut className="h-3.5 w-3.5" />
                Keluar Akun
              </button>
            </div>
          </div>
        )}
      </header>

      {/* MAIN CONTENT */}
      <main className="relative z-10 mx-auto max-w-7xl px-3 py-5 pb-24 sm:px-6 sm:py-6 md:pb-8">
        {children}
      </main>

      {/* MOBILE BOTTOM DOCK (< 768px) */}
      <div className="fixed bottom-3 left-3 right-3 z-40 md:hidden">
        <div className="gnome-glass flex items-center justify-around rounded-2xl px-2 py-2 shadow-lg">
          {PRIMARY_NAV.slice(0, 4).map((item) => {
            const Icon = item.icon;
            const isActive = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex flex-col items-center gap-1 rounded-xl px-3 py-1.5 text-[10px] font-semibold transition ${
                  isActive
                    ? "bg-[#28665A] text-white"
                    : "text-[#5C6B66] hover:text-[#1C2522]"
                }`}
              >
                <Icon className="h-4 w-4" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </div>
      </div>
    </div>
  );
}