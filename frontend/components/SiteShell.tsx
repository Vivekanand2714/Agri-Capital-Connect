"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";

import {
  AUTH_USER_CHANGED_EVENT,
  clearAuthUser,
  getDefaultDashboardRoute,
  readAuthUser,
  type AuthUser,
} from "@/lib/session";

type NavItem = {
  href: string;
  label: string;
};

const linkClass = (active: boolean): string =>
  active
    ? "rounded-lg bg-[#2d6a4f] px-3 py-2 text-sm font-semibold text-white"
    : "rounded-lg px-3 py-2 text-sm font-semibold text-[#1d3557] hover:bg-[#ecf6ef]";

const mobileLinkClass = (active: boolean): string =>
  active
    ? "rounded-lg bg-[#2d6a4f] px-3 py-2 text-sm font-semibold text-white"
    : "rounded-lg px-3 py-2 text-sm font-semibold text-[#1d3557] hover:bg-[#f1f7f3]";

const ProfileIcon = ({ className = "h-5 w-5" }: { className?: string }) => (
  <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <circle cx="12" cy="8" r="4" stroke="currentColor" strokeWidth="1.8" />
    <path d="M5 19c1.6-2.9 4.4-4.4 7-4.4s5.4 1.5 7 4.4" stroke="currentColor" strokeWidth="1.8" />
  </svg>
);

export default function SiteShell({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [desktopProfileOpen, setDesktopProfileOpen] = useState(false);
  const [mobileProfileOpen, setMobileProfileOpen] = useState(false);
  const [user, setUser] = useState<AuthUser | null>(null);
  const hideSiteChrome = pathname === "/" || pathname === "/login" || pathname === "/forgot-password";

  useEffect(() => {
    const syncAuthUser = () => {
      setUser(readAuthUser());
    };

    syncAuthUser();
    window.addEventListener("storage", syncAuthUser);
    window.addEventListener(AUTH_USER_CHANGED_EVENT, syncAuthUser);

    return () => {
      window.removeEventListener("storage", syncAuthUser);
      window.removeEventListener(AUTH_USER_CHANGED_EVENT, syncAuthUser);
    };
  }, []);

  const navItems = useMemo<NavItem[]>(() => {
    if (!user) {
      return [
        { href: "/", label: "Register" },
        { href: "/login", label: "Login" },
        { href: "/forgot-password", label: "Forgot Password" },
      ];
    }

    const items: NavItem[] = [{ href: getDefaultDashboardRoute(user.roles), label: "Dashboard" }];
    const hasOperationalRole = user.roles.includes("farmer") || user.roles.includes("landowner");
    if (user.roles.includes("farmer")) {
      items.push({ href: "/dashboard/farmer", label: "Farmer Dashboard" });
      items.push({ href: "/dashboard/farmer/leaseholds", label: "Leaseholds" });
    }
    if (user.roles.includes("landowner")) {
      items.push({ href: "/dashboard/landowner", label: "Landowner Dashboard" });
      items.push({ href: "/dashboard/landowner/my-lands", label: "My Lands" });
      items.push({ href: "/dashboard/landowner/leases", label: "Leases" });
      items.push({ href: "/dashboard/landowner/finances", label: "Finances" });
    }
    if (user.roles.includes("investor") && !hasOperationalRole) {
      items.push({ href: "/dashboard/investor", label: "Investor Dashboard" });
    }

    const seenHrefs = new Set<string>();
    return items.filter((item) => {
      if (seenHrefs.has(item.href)) {
        return false;
      }
      seenHrefs.add(item.href);
      return true;
    });
  }, [user]);

  const isActive = (href: string): boolean => {
    const currentUrl = new URL(`http://localhost${pathname}`);
    const matches = navItems.filter(
      (item) => {
        const itemUrl = new URL(item.href, "http://localhost");
        const pathMatches =
          currentUrl.pathname === itemUrl.pathname ||
          currentUrl.pathname.startsWith(`${itemUrl.pathname}/`);
        if (!pathMatches) {
          return false;
        }

        const queryEntries = Array.from(itemUrl.searchParams.entries());
        if (queryEntries.length === 0) {
          return true;
        }

        return queryEntries.every(([key, value]) => {
          return searchParams.get(key) === value;
        });
      }
    );
    if (matches.length === 0) {
      return false;
    }

    const score = (item: NavItem): number => {
      const itemUrl = new URL(item.href, "http://localhost");
      return itemUrl.pathname.length * 100 + Array.from(itemUrl.searchParams.keys()).length;
    };

    const bestMatch = matches.reduce((previous, current) =>
      score(current) > score(previous) ? current : previous
    );
    return bestMatch.href === href;
  };

  const openProfilePage = () => {
    setDesktopProfileOpen(false);
    setMobileProfileOpen(false);
    setMobileOpen(false);
    router.push("/profile");
  };

  const handleLogout = () => {
    setMobileOpen(false);
    setDesktopProfileOpen(false);
    setMobileProfileOpen(false);
    clearAuthUser();
    router.push("/login");
  };

  if (hideSiteChrome) {
    return <div className="min-h-screen">{children}</div>;
  }

  return (
    <div className="flex min-h-screen flex-col">
      <header className="sticky top-0 z-50 border-b border-[#2f3e46]/10 bg-white/95 backdrop-blur">
        <div className="flex w-full items-center justify-between px-4 py-3 sm:px-6 lg:px-10">
          <Link href={user ? getDefaultDashboardRoute(user.roles) : "/"} className="flex items-center gap-2">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[#2d6a4f] text-sm font-bold text-white">
              AC
            </span>
            <div className="leading-tight">
              <p className="text-sm font-semibold text-[#1b4332]">AgriCapital Connect</p>
              <p className="text-xs text-[#52796f]">
                {user ? `${user.first_name} ${user.last_name}` : "Auth Portal"}
              </p>
            </div>
          </Link>

          <nav className="hidden items-center gap-1 md:flex">
            {navItems.map((item) => (
              <Link key={item.href} href={item.href} className={linkClass(isActive(item.href))}>
                {item.label}
              </Link>
            ))}
            {user && (
              <div className="relative ml-2">
                <button
                  type="button"
                  onClick={() => setDesktopProfileOpen((previous) => !previous)}
                  className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-gradient-to-br from-[#2d6a4f] to-[#1d3557] text-white shadow-md"
                  aria-label="Open profile menu"
                >
                  <ProfileIcon />
                </button>
                {desktopProfileOpen && (
                  <div className="absolute right-0 top-12 w-40 rounded-xl border border-[#1d3557]/15 bg-white p-2 shadow-lg">
                    <button
                      type="button"
                      onClick={openProfilePage}
                      className="block w-full rounded-lg px-3 py-2 text-left text-sm font-semibold text-[#1d3557] hover:bg-[#ecf6ef]"
                    >
                      Profile
                    </button>
                    <button
                      type="button"
                      onClick={handleLogout}
                      className="mt-1 block w-full rounded-lg bg-[#c1121f] px-3 py-2 text-left text-sm font-semibold text-white"
                    >
                      Logout
                    </button>
                  </div>
                )}
              </div>
            )}
          </nav>

          <button
            type="button"
            onClick={() => setMobileOpen((previous) => !previous)}
            className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-[#1d3557]/20 text-[#1d3557] md:hidden"
            aria-label="Toggle navigation menu"
            aria-expanded={mobileOpen}
          >
            <span className="sr-only">Menu</span>
            <div className="flex flex-col gap-[3px]">
              <span className="h-[2px] w-5 bg-current" />
              <span className="h-[2px] w-5 bg-current" />
              <span className="h-[2px] w-5 bg-current" />
            </div>
          </button>
        </div>
      </header>

      <div className={`fixed inset-0 z-40 md:hidden ${mobileOpen ? "pointer-events-auto" : "pointer-events-none"}`}>
        <button
          type="button"
          onClick={() => {
            setMobileOpen(false);
            setMobileProfileOpen(false);
          }}
          className={`absolute inset-0 bg-black/40 transition-opacity ${mobileOpen ? "opacity-100" : "opacity-0"}`}
          aria-label="Close menu overlay"
        />
        <aside
          className={`absolute right-0 top-0 h-full w-[82vw] max-w-sm border-l border-[#2f3e46]/10 bg-white shadow-xl transition-transform duration-300 ${
            mobileOpen ? "translate-x-0" : "translate-x-full"
          }`}
        >
          {user && (
            <div className="absolute right-4 top-4">
              <button
                type="button"
                onClick={() => setMobileProfileOpen((previous) => !previous)}
                className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-gradient-to-br from-[#2d6a4f] to-[#1d3557] text-white shadow-md"
                aria-label="Open mobile profile menu"
              >
                <ProfileIcon className="h-6 w-6" />
              </button>
              {mobileProfileOpen && (
                <div className="absolute right-0 top-12 w-36 rounded-xl border border-[#1d3557]/15 bg-white p-2 shadow-lg">
                  <button
                    type="button"
                    onClick={openProfilePage}
                    className="block w-full rounded-lg px-3 py-2 text-left text-sm font-semibold text-[#1d3557] hover:bg-[#ecf6ef]"
                  >
                    Profile
                  </button>
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="mt-1 block w-full rounded-lg bg-[#c1121f] px-3 py-2 text-left text-sm font-semibold text-white"
                  >
                    Logout
                  </button>
                </div>
              )}
            </div>
          )}

          <div className="border-b border-[#2f3e46]/10 px-4 pb-4 pt-6 pr-16">
            <p className="text-sm font-semibold text-[#1b4332]">Menu</p>
            {user && (
              <p className="text-xs text-[#52796f]">
                {user.first_name} {user.last_name}
              </p>
            )}
          </div>

          <nav className="mt-3 flex flex-col gap-2 px-4">
            {navItems.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => {
                  setMobileOpen(false);
                  setMobileProfileOpen(false);
                }}
                className={mobileLinkClass(isActive(item.href))}
              >
                {item.label}
              </Link>
            ))}
          </nav>
        </aside>
      </div>

      <main className="flex-1">{children}</main>

      <footer className="border-t border-[#2f3e46]/10 bg-white px-4 py-4 text-center text-xs text-[#52796f]">
        <p>AgriCapital Connect</p>
      </footer>
    </div>
  );
}
