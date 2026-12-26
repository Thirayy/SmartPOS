"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  AlertTriangle,
  Bot,
  Boxes,
  ChevronUp,
  Clock,
  History,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageCircle,
  MoreHorizontal,
  Package,
  ScrollText,
  Settings,
  ShoppingCart,
  Store,
  Users,
  Wallet,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { fetchApi } from "@/lib/api";
import { roleLabel, useSessionRole, type UserRole } from "@/lib/session";

type NavItem = {
  name: string;
  shortName: string;
  href: string;
  icon: typeof LayoutDashboard;
  roles?: UserRole[];
  section: "operasional" | "inventaris" | "manajemen" | "lainnya";
};

const navItems: NavItem[] = [
  { name: "Ringkasan", shortName: "Beranda", href: "/dashboard", icon: LayoutDashboard, roles: ["OWNER", "MANAGER"], section: "operasional" },
  { name: "Kasir", shortName: "Kasir", href: "/dashboard/pos", icon: ShoppingCart, section: "operasional" },
  { name: "Penjualan", shortName: "Penjualan", href: "/dashboard/sales", icon: History, section: "operasional" },
  { name: "Shift", shortName: "Shift", href: "/dashboard/shifts", icon: Clock, section: "operasional" },
  { name: "Produk & Stok", shortName: "Produk", href: "/dashboard/products", icon: Package, section: "inventaris" },
  { name: "Bahan Baku", shortName: "Bahan", href: "/dashboard/ingredients", icon: Boxes, roles: ["OWNER", "MANAGER"], section: "inventaris" },
  { name: "Pengeluaran", shortName: "Biaya", href: "/dashboard/expenses", icon: Wallet, roles: ["OWNER", "MANAGER"], section: "manajemen" },
  { name: "Anggota Tim", shortName: "Tim", href: "/dashboard/members", icon: Users, roles: ["OWNER", "MANAGER"], section: "manajemen" },
  { name: "Audit Log", shortName: "Audit", href: "/dashboard/audit", icon: ScrollText, roles: ["OWNER", "MANAGER"], section: "manajemen" },
  { name: "Asisten AI", shortName: "Asisten", href: "/dashboard/assistant", icon: Bot, roles: ["OWNER", "MANAGER"], section: "lainnya" },
  { name: "Chat AI", shortName: "Chat AI", href: "/dashboard/assistant/chat", icon: MessageCircle, roles: ["OWNER", "MANAGER"], section: "lainnya" },
  { name: "Pengaturan", shortName: "Atur", href: "/dashboard/settings", icon: Settings, section: "lainnya" },
];

const sectionLabels: Record<NavItem["section"], string> = {
  operasional: "Operasional",
  inventaris: "Inventaris",
  manajemen: "Manajemen",
  lainnya: "Lainnya",
};

interface UserProfile {
  full_name: string;
  role: string;
  profile_image_url: string | null;
  business?: { name?: string | null } | null;
}

function isActivePath(pathname: string, href: string) {
  if (href === "/dashboard" || href === "/dashboard/assistant") return pathname === href;
  return pathname === href || pathname.startsWith(`${href}/`);
}

function getInitials(name: string) {
  return name.trim().split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase() || "?";
}

export function DashboardNavbar() {
  const pathname = usePathname();
  const router = useRouter();
  const sessionRole = useSessionRole();
  const [openMenu, setOpenMenu] = useState<"mobile" | "more" | null>(null);
  const [menuPath, setMenuPath] = useState(pathname);
  const [showLogoutModal, setShowLogoutModal] = useState(false);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [avatarFailed, setAvatarFailed] = useState(false);

  const mobileOpen = openMenu === "mobile" && menuPath === pathname;
  const moreOpen = openMenu === "more" && menuPath === pathname;

  useEffect(() => {
    let active = true;
    const refreshProfile = () => {
      void fetchApi("/auth/me").then((nextProfile: UserProfile) => {
        if (active) {
          setProfile(nextProfile);
          setAvatarFailed(false);
        }
      }).catch(() => {
        if (active) setProfile(null);
      });
    };
    refreshProfile();
    window.addEventListener("smartpos:session-updated", refreshProfile);
    return () => {
      active = false;
      window.removeEventListener("smartpos:session-updated", refreshProfile);
    };
  }, []);

  const visibleItems = useMemo(() => {
    if (sessionRole) return navItems.filter((item) => !item.roles || item.roles.includes(sessionRole));
    return navItems.filter((item) => !item.roles);
  }, [sessionRole]);

  const mobilePrimaryHrefs = ["/dashboard/pos", "/dashboard", "/dashboard/products"];
  const mobileItems = visibleItems.filter((item) => mobilePrimaryHrefs.includes(item.href))
    .sort((a, b) => mobilePrimaryHrefs.indexOf(a.href) - mobilePrimaryHrefs.indexOf(b.href))
    .slice(0, 3);
  const moreItems = visibleItems.filter((item) => !mobileItems.some((m) => m.href === item.href));
  const activeItem = visibleItems.find((item) => isActivePath(pathname, item.href));
  const businessName = profile?.business?.name || "SmartPOS";

  const handleLogout = () => {
    setShowLogoutModal(false);
    localStorage.removeItem("auth_token");
    localStorage.removeItem("smartpos_user_id");
    localStorage.removeItem("smartpos_role");
    localStorage.removeItem("smartpos_business_id");
    localStorage.removeItem("user_session");
    router.replace("/auth/login");
  };

  const avatar = profile?.profile_image_url && !avatarFailed ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={profile.profile_image_url} alt="" className="h-full w-full rounded-full object-cover" onError={() => setAvatarFailed(true)} />
  ) : (
    <span aria-hidden="true">{profile ? getInitials(profile.full_name) : "?"}</span>
  );

  const sections = (["operasional", "inventaris", "manajemen", "lainnya"] as const)
    .map((section) => ({ key: section, label: sectionLabels[section], items: visibleItems.filter((i) => i.section === section) }))
    .filter((s) => s.items.length > 0);

  const renderNavLinks = (onNavigate?: () => void) => (
    <div className="flex flex-1 flex-col gap-4 overflow-y-auto px-3 py-3">
      {sections.map((section) => (
        <div key={section.key}>
          <p className="px-2 pb-1.5 text-[10px] font-bold uppercase tracking-[0.16em] text-slate-500">{section.label}</p>
          <div className="space-y-0.5">
            {section.items.map((item) => {
              const active = isActivePath(pathname, item.href);
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={onNavigate}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "flex min-h-11 items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-emerald)] focus-visible:ring-offset-2",
                    active
                      ? "bg-[#e6f0ed] text-[var(--brand-emerald)]"
                      : "text-slate-700 hover:bg-slate-100 hover:text-slate-950"
                  )}
                >
                  <Icon className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
                  <span className="truncate">{item.name}</span>
                </Link>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );

  return (
    <>
      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-64 flex-col border-r border-[#e4e6df] bg-white md:flex">
        <Link href="/dashboard" className="flex items-center gap-3 border-b border-[#e4e6df] px-4 py-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--brand-emerald)]" aria-label="SmartPOS, beranda">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--brand-emerald)] text-white shadow-sm shadow-[rgba(40,102,90,0.2)]">
            <Store className="h-5 w-5" aria-hidden="true" />
          </span>
          <span className="min-w-0 leading-tight">
            <span className="block text-sm font-bold tracking-tight text-[#1C2522]">SmartPOS</span>
            <span className="block truncate text-[11px] font-medium text-[#5C6B66]">{businessName}</span>
          </span>
        </Link>
        {renderNavLinks()}
        <div className="border-t border-[#e4e6df] p-3">
          <div className="mb-2 flex items-center gap-2 rounded-xl px-2 py-1.5">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-full bg-[var(--brand-emerald)] text-xs font-bold text-white">{avatar}</span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-xs font-semibold text-[#1C2522]">{profile?.full_name || "Pengguna"}</span>
              <span className="block text-[11px] text-[#5C6B66]">{sessionRole ? roleLabel(sessionRole) : "Anggota"}</span>
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowLogoutModal(true)}
              className="flex h-10 flex-1 items-center justify-center gap-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 transition-colors hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 focus-visible:ring-offset-2"
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
              Keluar
            </button>
          </div>
        </div>
      </aside>

      {/* Mobile top bar */}
      <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-2 border-b border-[#e4e6df] bg-white px-4 md:hidden">
        <div className="flex min-w-0 items-center gap-2">
          <button
            type="button"
            onClick={() => { setOpenMenu("mobile"); setMenuPath(pathname); }}
            aria-expanded={mobileOpen}
            aria-controls="dashboard-mobile-menu"
            className="flex h-10 w-10 items-center justify-center rounded-xl text-slate-700 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-emerald)] focus-visible:ring-offset-2"
            aria-label="Buka menu"
          >
            <Menu className="h-5 w-5" aria-hidden="true" />
          </button>
          <div className="min-w-0">
            <p className="truncate text-sm font-bold text-[#1C2522]">{activeItem?.name || "SmartPOS"}</p>
            <p className="truncate text-[10px] text-[#5C6B66]">{businessName}</p>
          </div>
        </div>
        <div className="flex items-center gap-1.5">
          <Link href="/dashboard/settings" aria-label="Profil" className="flex h-9 w-9 items-center justify-center overflow-hidden rounded-full bg-[var(--brand-emerald)] text-xs font-bold text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-emerald)] focus-visible:ring-offset-2">{avatar}</Link>
        </div>
      </header>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 md:hidden">
          <div className="absolute inset-0 bg-slate-950/50" aria-hidden="true" onClick={() => setOpenMenu(null)} />
          <aside id="dashboard-mobile-menu" role="dialog" aria-modal="true" aria-label="Navigasi SmartPOS" className="absolute inset-y-0 left-0 flex w-[min(20rem,85vw)] flex-col bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-[#e4e6df] px-4 py-3">
              <span className="flex items-center gap-2 text-sm font-bold text-[#1C2522]"><Store className="h-5 w-5 text-[var(--brand-emerald)]" /> SmartPOS</span>
              <button type="button" onClick={() => setOpenMenu(null)} className="flex h-10 w-10 items-center justify-center rounded-xl text-slate-600 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-emerald)] focus-visible:ring-offset-2" aria-label="Tutup menu"><X className="h-5 w-5" /></button>
            </div>
            {renderNavLinks(() => setOpenMenu(null))}
            <div className="border-t border-[#e4e6df] p-3">
              <button type="button" onClick={() => { setOpenMenu(null); setShowLogoutModal(true); }} className="flex h-11 w-full items-center justify-center gap-2 rounded-xl text-sm font-semibold text-rose-700 hover:bg-rose-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 focus-visible:ring-offset-2"><LogOut className="h-4 w-4" />Keluar</button>
            </div>
          </aside>
        </div>
      )}

      {/* Mobile bottom nav */}
      <nav
        className="fixed inset-x-0 bottom-0 z-40 border-t border-[#e4e6df] bg-white pb-[env(safe-area-inset-bottom)] shadow-[0_-8px_24px_rgba(15,23,42,0.06)] md:hidden"
        aria-label="Navigasi seluler"
      >
        <div className="mx-auto flex min-h-[4.25rem] max-w-lg items-stretch justify-around px-1 pt-1.5">
          {mobileItems.map((item) => {
            const active = isActivePath(pathname, item.href);
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex min-h-12 min-w-0 flex-1 flex-col items-center justify-center gap-1 rounded-xl px-1 py-1 text-[10px] font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--brand-emerald)]",
                  active ? "text-[var(--brand-emerald)]" : "text-slate-600"
                )}
              >
                <Icon className={cn("h-5 w-5", active && "stroke-[2.5]")} aria-hidden="true" />
                <span className="max-w-full truncate">{item.shortName}</span>
              </Link>
            );
          })}
          {moreItems.length > 0 ? (
            <button
              type="button"
              aria-expanded={moreOpen}
              onClick={() => { setOpenMenu(moreOpen ? null : "more"); setMenuPath(pathname); }}
              className={cn(
                "flex min-h-12 min-w-0 flex-1 flex-col items-center justify-center gap-1 rounded-xl px-1 py-1 text-[10px] font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--brand-emerald)]",
                moreOpen || moreItems.some((item) => isActivePath(pathname, item.href)) ? "text-[var(--brand-emerald)]" : "text-slate-600"
              )}
            >
              {moreOpen ? <ChevronUp className="h-5 w-5" aria-hidden="true" /> : <MoreHorizontal className="h-5 w-5" aria-hidden="true" />}
              <span>Lainnya</span>
            </button>
          ) : null}
        </div>
      </nav>

      {moreOpen && moreItems.length > 0 && (
        <div className="fixed inset-x-3 bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-40 mx-auto max-w-lg rounded-2xl border border-[#e4e6df] bg-white p-2 shadow-xl md:hidden">
          <nav aria-label="Navigasi lainnya" className="grid grid-cols-3 gap-1">
            {moreItems.map((item) => {
              const active = isActivePath(pathname, item.href);
              const Icon = item.icon;
              return (
                <Link key={item.href} href={item.href} aria-current={active ? "page" : undefined} className={cn("flex min-h-16 flex-col items-center justify-center gap-1 rounded-xl px-2 text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--brand-emerald)]", active ? "bg-[#e6f0ed] text-[var(--brand-emerald)]" : "text-slate-700 hover:bg-slate-50")}>
                  <Icon className="h-5 w-5" aria-hidden="true" />
                  {item.shortName}
                </Link>
              );
            })}
          </nav>
        </div>
      )}

      {showLogoutModal && (
        <div className="modal-backdrop fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
          <div role="dialog" aria-modal="true" aria-labelledby="logout-title" className="modal-panel w-full max-w-sm rounded-2xl border border-[#e4e6df] bg-white p-5 shadow-xl">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-rose-50 text-rose-700">
                <AlertTriangle className="h-5 w-5" aria-hidden="true" />
              </div>
              <div>
                <h2 id="logout-title" className="text-base font-bold text-[#1C2522]">Konfirmasi Keluar</h2>
                <p className="text-xs text-[#5C6B66]">Apakah Anda yakin ingin keluar?</p>
              </div>
            </div>
            <p className="mt-3 text-xs text-slate-700">Pastikan transaksi kasir yang sedang dikerjakan sudah tersimpan.</p>
            <div className="mt-5 flex gap-2">
              <button type="button" onClick={() => setShowLogoutModal(false)} className="min-h-11 flex-1 rounded-xl border border-slate-200 px-3 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-emerald)] focus-visible:ring-offset-2">Batal</button>
              <button type="button" onClick={handleLogout} className="min-h-11 flex-1 rounded-xl bg-rose-700 px-3 text-xs font-bold text-white transition hover:bg-rose-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 focus-visible:ring-offset-2">Ya, Keluar</button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
