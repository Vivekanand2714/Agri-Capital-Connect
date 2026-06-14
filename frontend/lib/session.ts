export type AuthUser = {
  id: number;
  username: string;
  first_name: string;
  last_name: string;
  phone_number: string;
  email: string;
  roles: string[];
  is_verified: boolean;
};

const AUTH_USER_STORAGE_KEY = "agricapital_auth_user";
export const AUTH_USER_CHANGED_EVENT = "agricapital-auth-changed";

const notifyAuthUserChanged = (): void => {
  if (typeof window === "undefined") {
    return;
  }
  window.dispatchEvent(new Event(AUTH_USER_CHANGED_EVENT));
};

export const storeAuthUser = (user: AuthUser): void => {
  if (typeof window === "undefined") {
    return;
  }
  window.localStorage.setItem(AUTH_USER_STORAGE_KEY, JSON.stringify(user));
  notifyAuthUserChanged();
};

export const readAuthUser = (): AuthUser | null => {
  if (typeof window === "undefined") {
    return null;
  }

  const raw = window.localStorage.getItem(AUTH_USER_STORAGE_KEY);
  if (!raw) {
    return null;
  }

  try {
    const parsed = JSON.parse(raw) as Partial<AuthUser>;
    if (!Array.isArray(parsed.roles)) {
      return null;
    }
    return {
      id: Number(parsed.id ?? 0),
      username: String(parsed.username ?? ""),
      first_name: String(parsed.first_name ?? ""),
      last_name: String(parsed.last_name ?? ""),
      phone_number: String(parsed.phone_number ?? ""),
      email: String(parsed.email ?? ""),
      roles: parsed.roles.map((role) => String(role)),
      is_verified: Boolean(parsed.is_verified),
    };
  } catch {
    return null;
  }
};

export const clearAuthUser = (): void => {
  if (typeof window === "undefined") {
    return;
  }
  window.localStorage.removeItem(AUTH_USER_STORAGE_KEY);
  notifyAuthUserChanged();
};

export const hasRole = (user: AuthUser, role: "farmer" | "landowner" | "investor"): boolean =>
  user.roles.includes(role);

export const getDefaultDashboardRoute = (roles: string[]): string => {
  if (roles.includes("farmer")) {
    return "/dashboard/farmer";
  }
  if (roles.includes("landowner")) {
    return "/dashboard/landowner";
  }
  return "/dashboard/investor";
};
