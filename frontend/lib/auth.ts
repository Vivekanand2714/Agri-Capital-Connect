import axios from "axios";

export const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:8000";
export const API_TIMEOUT_MS = 15000;

if (!axios.defaults.timeout || axios.defaults.timeout < API_TIMEOUT_MS) {
  axios.defaults.timeout = API_TIMEOUT_MS;
}

export type ApiErrorInfo = {
  message: string;
  code?: string;
  matchedBy?: string[];
  failedAttempts?: number;
  suggestForgotPassword?: boolean;
  pushTo?: string;
};

export const looksLikeEmail = (value: string): boolean =>
  /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(value.trim().toLowerCase());

export const parseApiError = (error: unknown): ApiErrorInfo => {
  if (!axios.isAxiosError(error)) {
    return { message: "Something went wrong. Please try again." };
  }

  if (error.code === "ECONNABORTED") {
    return {
      message: "Request timed out. Please ensure backend is running on http://localhost:8000.",
    };
  }

  if (!error.response) {
    return {
      message: "Cannot reach backend server. Please start backend on http://localhost:8000.",
    };
  }

  const detail = error.response?.data?.detail;
  if (typeof detail === "string" && detail.length > 0) {
    return { message: detail };
  }

  if (typeof detail === "object" && detail !== null) {
    const detailRecord = detail as Record<string, unknown>;
    return {
      message:
        typeof detailRecord.message === "string" && detailRecord.message.length > 0
          ? detailRecord.message
          : "Something went wrong. Please try again.",
      code:
        typeof detailRecord.error_code === "string" ? detailRecord.error_code : undefined,
      matchedBy: Array.isArray(detailRecord.matched_by)
        ? (detailRecord.matched_by as string[])
        : undefined,
      failedAttempts:
        typeof detailRecord.failed_attempts === "number"
          ? detailRecord.failed_attempts
          : undefined,
      suggestForgotPassword:
        typeof detailRecord.suggest_forgot_password === "boolean"
          ? detailRecord.suggest_forgot_password
          : undefined,
      pushTo: typeof detailRecord.push_to === "string" ? detailRecord.push_to : undefined,
    };
  }

  return { message: "Something went wrong. Please try again." };
};
