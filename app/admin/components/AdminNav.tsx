"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BarChart3,
  CreditCard,
  LayoutDashboard,
  LogOut,
  Printer,
  QrCode,
} from "lucide-react";

interface AdminNavProps {
  active?: "dashboard" | "cards" | "taps" | "print";
}

export default function AdminNav({ active }: AdminNavProps) {
  const pathname = usePathname();

  const currentTab =
    active ||
    (pathname === "/admin"
      ? "dashboard"
      : pathname.startsWith("/admin/cards")
      ? "cards"
      : pathname.startsWith("/admin/taps")
      ? "taps"
      : pathname.startsWith("/admin/print")
      ? "print"
      : "dashboard");

  async function handleLogout() {
    await fetch("/api/admin/logout", { method: "POST" });
    window.location.href = "/admin/login";
  }

  const navItems = [
    { id: "dashboard", label: "Dashboard", shortLabel: "Dashboard", href: "/admin", Icon: LayoutDashboard },
    { id: "cards", label: "Kartu Toko", shortLabel: "Kartu", href: "/admin/cards", Icon: CreditCard },
    { id: "taps", label: "Riwayat Tap", shortLabel: "Analitik", href: "/admin/taps", Icon: BarChart3 },
    { id: "print", label: "Cetak QR", shortLabel: "Cetak", href: "/admin/print", Icon: Printer, desktopOnly: true },
  ] as const;

  return (
    <>
      <header className="sticky top-0 z-40 border-b border-hairline bg-canvas/90 backdrop-blur-xl">
        <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-4 px-3.5 sm:px-6 lg:px-8">
          <Link href="/admin" className="flex shrink-0 items-center gap-2.5 text-ink">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl border border-hairline bg-elevated text-indigo-400 shadow-card">
              <QrCode className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
            </div>
            <div className="flex flex-col leading-none">
              <span className="text-sm font-semibold tracking-tight text-ink">Review Card</span>
              <span className="mt-0.5 text-[10px] font-medium uppercase tracking-wider text-muted">
                Hantic Studio
              </span>
            </div>
          </Link>

          <nav
            aria-label="Navigasi Admin"
            className="hidden items-center gap-1 rounded-xl border border-hairline bg-surface/90 p-1 shadow-card md:flex"
          >
            {navItems.map((item) => {
              const isActive = currentTab === item.id;
              const Icon = item.Icon;
              return (
                <Link
                  key={item.id}
                  href={item.href}
                  aria-current={isActive ? "page" : undefined}
                  className={`relative inline-flex items-center gap-2 whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                    isActive
                      ? "bg-elevated text-ink shadow-card ring-1 ring-white/[0.08]"
                      : "text-subtle hover:bg-white/[0.04] hover:text-ink"
                  }`}
                >
                  <Icon
                    aria-hidden="true"
                    className={`h-3.5 w-3.5 ${isActive ? "text-indigo-400" : "text-muted"}`}
                    strokeWidth={2}
                  />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>

          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={handleLogout}
              aria-label="Keluar"
              title="Keluar dari Admin Panel"
              className="inline-flex h-11 w-11 items-center justify-center gap-1.5 rounded-xl border border-hairline bg-surface text-xs font-medium text-subtle shadow-card transition-colors hover:border-rose-500/30 hover:bg-rose-500/10 hover:text-rose-300 sm:h-9 sm:w-auto sm:px-3"
            >
              <LogOut className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
              <span className="hidden sm:inline">Keluar</span>
            </button>
          </div>
        </div>
      </header>

      <nav
        className="fixed inset-x-0 bottom-0 z-40 border-t border-white/[0.09] bg-[#0D1017]/95 px-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] pt-1.5 shadow-dock backdrop-blur-xl md:hidden"
        aria-label="Navigasi Utama"
      >
        <div className="mx-auto grid max-w-md grid-cols-3 gap-1">
          {navItems
            .filter((item) => !("desktopOnly" in item && item.desktopOnly))
            .map((item) => {
              const isActive = currentTab === item.id;
              const Icon = item.Icon;
              return (
                <Link
                  key={item.id}
                  href={item.href}
                  aria-current={isActive ? "page" : undefined}
                  className={`flex min-h-[50px] flex-col items-center justify-center gap-1 rounded-xl px-2 py-1 text-[10.5px] font-medium transition-colors ${
                    isActive
                      ? "text-ink"
                      : "text-subtle active:bg-white/[0.04]"
                  }`}
                >
                  <div
                    className={`flex h-7 items-center justify-center rounded-xl px-3.5 transition-colors ${
                      isActive
                        ? "bg-indigo-500/15 text-indigo-300 ring-1 ring-indigo-500/25"
                        : "text-subtle"
                    }`}
                  >
                    <Icon className="h-4 w-4" strokeWidth={isActive ? 2.15 : 1.75} aria-hidden="true" />
                  </div>
                  <span className={`leading-none ${isActive ? "font-semibold text-indigo-200" : ""}`}>
                    {item.shortLabel}
                  </span>
                </Link>
              );
            })}
        </div>
      </nav>
    </>
  );
}
