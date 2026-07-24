export type UserRole =
  | "SUPER_ADMIN"
  | "ADMIN"
  | "TEACHER"
  | "EMPLOYEE"
  | "STUDENT";

export type PublicUser = {
  id: string;
  email: string;
  name: string;
  phone: string | null;
  role: UserRole;
  schoolId: string | null;
  isActive: boolean;
};

export type AuthResponse = {
  accessToken: string;
  /** Required for mobile SecureStore refresh; also set as httpOnly cookie for web. */
  refreshToken?: string;
  user: PublicUser;
  school?: { id: string; name: string };
};

export type ApiError = {
  error: string;
  code?: string;
};

export function formatMoney(amount: number, currency = "INR"): string {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency,
    maximumFractionDigits: 2,
  }).format(amount / 100);
}

export type Row = Record<string, unknown>;

export function str(v: unknown): string {
  return v == null ? "" : String(v);
}

export function num(v: unknown): number {
  return typeof v === "number" ? v : 0;
}

export function obj(v: unknown): Row {
  return v && typeof v === "object" ? (v as Row) : {};
}

export function arr(v: unknown): Row[] {
  return Array.isArray(v) ? (v as Row[]) : [];
}
