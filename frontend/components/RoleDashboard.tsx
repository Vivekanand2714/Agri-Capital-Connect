"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import {
  clearAuthUser,
  getDefaultDashboardRoute,
  hasRole,
  readAuthUser,
  type AuthUser,
} from "@/lib/session";

type DashboardRole = "farmer" | "landowner" | "investor";

type RoleDashboardProps = {
  role: DashboardRole;
  title: string;
  description: string;
};

const roleRouteMap: Record<DashboardRole, string> = {
  farmer: "/dashboard/farmer",
  landowner: "/dashboard/landowner",
  investor: "/dashboard/investor",
};

export default function RoleDashboard({ role, title, description }: RoleDashboardProps) {
  const router = useRouter();
  const [user, setUser] = useState<AuthUser | null>(null);
  const [isHydrated, setIsHydrated] = useState(false);

  useEffect(() => {
    const initialize = () => {
      setUser(readAuthUser());
      setIsHydrated(true);
    };
    initialize();
  }, []);

  useEffect(() => {
    if (!isHydrated) {
      return;
    }

    if (!user) {
      router.replace("/login");
      return;
    }

    if (user.roles.length === 0) {
      clearAuthUser();
      router.replace("/login");
      return;
    }

    const hasOperationalRole = user.roles.includes("farmer") || user.roles.includes("landowner");
    if (role === "investor" && hasOperationalRole) {
      router.replace(getDefaultDashboardRoute(user.roles));
      return;
    }

    if (!hasRole(user, role)) {
      const defaultRoute = getDefaultDashboardRoute(user.roles);
      if (defaultRoute === roleRouteMap[role]) {
        clearAuthUser();
        router.replace("/login");
        return;
      }
      router.replace(defaultRoute);
    }
  }, [isHydrated, role, router, user]);

  const accessibleDashboards = useMemo(() => {
    if (!user) {
      return [];
    }

    const hasOperationalRole = user.roles.includes("farmer") || user.roles.includes("landowner");
    return (Object.keys(roleRouteMap) as DashboardRole[])
      .filter((entry) => user.roles.includes(entry))
      .filter((entry) => !(entry === "investor" && hasOperationalRole))
      .map((entry) => ({
        label: `${entry[0].toUpperCase()}${entry.slice(1)} Dashboard`,
        href: roleRouteMap[entry],
      }));
  }, [user]);

  if (!isHydrated || !user) {
    return (
      <main className="min-h-screen bg-[#f3f7ef] px-4 py-10">
        <section className="mx-auto max-w-6xl py-8 text-[#1b4332]">
          Loading dashboard...
        </section>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-[radial-gradient(circle_at_top,#f4faef_0%,#e5f1ea_35%,#d8e8f6_100%)] px-4 py-10">
      <section className="mx-auto max-w-6xl py-2">
        <div className="border-b border-[#2f3e46]/15 pb-4">
          <p className="text-sm font-semibold uppercase tracking-[0.2em] text-[#52796f]">
            AgriCapital Connect
          </p>
          <h1 className="mt-2 text-3xl font-bold text-[#1b4332]">{title}</h1>
          <p className="mt-2 text-[#354f52]">{description}</p>
          <p className="mt-3 text-sm text-[#52796f]">
            Signed in as {user.first_name} {user.last_name} ({user.email})
          </p>
        </div>

        <div className="mt-6 flex flex-wrap gap-3">
          {accessibleDashboards.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="rounded-lg bg-[#2d6a4f] px-4 py-2 text-sm font-semibold text-white"
            >
              {item.label}
            </Link>
          ))}
          {role === "farmer" && (
            <>
              <Link
                href="/dashboard/farmer/leaseholds"
                className="rounded-lg bg-[#1d3557] px-4 py-2 text-sm font-semibold text-white"
              >
                Leaseholds
              </Link>
              <Link
                href="/dashboard/investor/feed"
                className="rounded-lg bg-[#2a9d8f] px-4 py-2 text-sm font-semibold text-white"
              >
                Investment Feed
              </Link>
            </>
          )}
          {role === "landowner" && (
            <>
              <Link
                href="/dashboard/landowner/my-lands"
                className="rounded-lg bg-[#264653] px-4 py-2 text-sm font-semibold text-white"
              >
                My Lands
              </Link>
              <Link
                href="/dashboard/landowner?tab=find_lands"
                className="rounded-lg bg-[#e76f51] px-4 py-2 text-sm font-semibold text-white"
              >
                Land Feed
              </Link>
            </>
          )}
          {role === "investor" && (
            <Link
              href="/dashboard/investor/feed"
              className="rounded-lg bg-[#2a9d8f] px-4 py-2 text-sm font-semibold text-white"
            >
              Land Feed
            </Link>
          )}
          <button
            type="button"
            onClick={() => {
              clearAuthUser();
              router.push("/login");
            }}
            className="rounded-lg border border-[#1d3557]/20 px-4 py-2 text-sm font-semibold text-[#1d3557]"
          >
            Logout
          </button>
        </div>
      </section>
    </main>
  );
}
