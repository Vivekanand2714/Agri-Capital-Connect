"use client";

import axios from "axios";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { FormEvent, Suspense, useEffect, useState } from "react";
import { API_BASE_URL, parseApiError } from "@/lib/auth";

type ForgotPasswordOtpResponse = {
  message: string;
  otp: string;
  expires_in_minutes: number;
};

type ForgotPasswordResetResponse = {
  message: string;
};

function ForgotPasswordPageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [identifier, setIdentifier] = useState("");
  const [otp, setOtp] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmNewPassword, setConfirmNewPassword] = useState("");
  const [otpPreview, setOtpPreview] = useState("");
  const [otpRequested, setOtpRequested] = useState(false);
  const [statusMessage, setStatusMessage] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const [isRequestingOtp, setIsRequestingOtp] = useState(false);
  const [isResettingPassword, setIsResettingPassword] = useState(false);

  useEffect(() => {
    const identifierFromQuery = searchParams.get("identifier");
    if (identifierFromQuery) {
      setIdentifier(identifierFromQuery);
    }
  }, [searchParams]);

  const redirectToRegister = () => {
    router.push(`/?suggest=create&identifier=${encodeURIComponent(identifier.trim())}`);
  };

  const handleRequestOtp = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setErrorMessage("");
    setStatusMessage("");
    setIsRequestingOtp(true);

    try {
      const response = await axios.post<ForgotPasswordOtpResponse>(
        `${API_BASE_URL}/auth/forgot-password/request-otp`,
        { identifier }
      );
      setOtpRequested(true);
      setOtpPreview(response.data.otp);
      setStatusMessage(
        `${response.data.message} OTP expires in ${response.data.expires_in_minutes} minutes.`
      );
    } catch (error) {
      const parsed = parseApiError(error);
      if (parsed.code === "ACCOUNT_NOT_FOUND" || parsed.pushTo === "register") {
        redirectToRegister();
        return;
      }
      setErrorMessage(parsed.message);
    } finally {
      setIsRequestingOtp(false);
    }
  };

  const handleResetPassword = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setErrorMessage("");
    setStatusMessage("");

    if (newPassword !== confirmNewPassword) {
      setErrorMessage("New password and confirm password do not match.");
      return;
    }

    setIsResettingPassword(true);
    try {
      const response = await axios.post<ForgotPasswordResetResponse>(
        `${API_BASE_URL}/auth/forgot-password/reset`,
        {
          identifier,
          otp,
          new_password: newPassword,
        }
      );
      setStatusMessage(response.data.message);
      setOtp("");
      setNewPassword("");
      setConfirmNewPassword("");
    } catch (error) {
      const parsed = parseApiError(error);
      if (parsed.code === "ACCOUNT_NOT_FOUND" || parsed.pushTo === "register") {
        redirectToRegister();
        return;
      }
      setErrorMessage(parsed.message);
    } finally {
      setIsResettingPassword(false);
    }
  };

  return (
    <main className="relative min-h-screen overflow-hidden bg-[radial-gradient(circle_at_bottom_left,#fef3c7_8%,#eaf7f1_36%,#d7e7f7_100%)] px-4 py-10 sm:px-8">
      <div className="animate-float-soft absolute -left-10 top-8 h-52 w-52 rounded-full bg-[#8ecae6]/25 blur-3xl" />
      <div className="animate-float-soft absolute -right-16 bottom-6 h-64 w-64 rounded-full bg-[#90be6d]/25 blur-3xl [animation-delay:1.3s]" />
      <section className="animate-rise mx-auto w-full max-w-5xl py-4 md:py-8">
        <div className="rounded-3xl border border-[#2f3e46]/15 bg-white/88 p-6 shadow-[0_20px_60px_rgba(47,62,70,0.16)] backdrop-blur sm:p-8">
        <p className="text-sm font-semibold uppercase tracking-[0.24em] text-[#52796f]">
          AgriCapital Connect
        </p>
        <h1 className="mt-2 text-3xl font-bold text-[#1b4332] md:text-4xl">Forgot Password</h1>
        <p className="mt-2 text-sm text-[#354f52] md:text-base">
          Request OTP using mail ID/phone, then set a new password.
        </p>
        <div className="mt-4 flex flex-wrap gap-3 text-sm text-[#1d3557]">
          <Link className="font-semibold underline" href="/login">
            Back to login
          </Link>
          <Link className="font-semibold underline" href="/">
            Create account
          </Link>
        </div>

        <form className="mt-8 grid gap-4" onSubmit={handleRequestOtp}>
          <label className="flex flex-col gap-2 text-sm font-medium text-[#1d3557]">
            Mail ID or Phone Number
            <input
              value={identifier}
              onChange={(event) => setIdentifier(event.target.value)}
              className="rounded-xl border border-[#1d3557]/20 bg-white px-4 py-3 text-sm outline-none transition focus:border-[#1d3557]"
              placeholder="name@example.com or +919876543210"
              required
            />
          </label>
          <button
            type="submit"
            disabled={isRequestingOtp}
            className="rounded-xl bg-[#2d6a4f] px-6 py-3 text-sm font-semibold tracking-wide text-white transition hover:bg-[#1b4332] disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isRequestingOtp ? "Generating OTP..." : "Generate OTP"}
          </button>
        </form>

        {otpRequested && (
          <form className="mt-8 grid gap-4" onSubmit={handleResetPassword}>
            <label className="flex flex-col gap-2 text-sm font-medium text-[#1d3557]">
              OTP
              <input
                value={otp}
                onChange={(event) => setOtp(event.target.value)}
                className="rounded-xl border border-[#1d3557]/20 bg-white px-4 py-3 text-sm outline-none transition focus:border-[#1d3557]"
                placeholder="6-digit OTP"
                required
              />
            </label>
            <label className="flex flex-col gap-2 text-sm font-medium text-[#1d3557]">
              New Password
              <input
                type="password"
                value={newPassword}
                onChange={(event) => setNewPassword(event.target.value)}
                className="rounded-xl border border-[#1d3557]/20 bg-white px-4 py-3 text-sm outline-none transition focus:border-[#1d3557]"
                placeholder="At least 8 characters"
                required
              />
            </label>
            <label className="flex flex-col gap-2 text-sm font-medium text-[#1d3557]">
              Confirm New Password
              <input
                type="password"
                value={confirmNewPassword}
                onChange={(event) => setConfirmNewPassword(event.target.value)}
                className="rounded-xl border border-[#1d3557]/20 bg-white px-4 py-3 text-sm outline-none transition focus:border-[#1d3557]"
                placeholder="Re-enter new password"
                required
              />
            </label>
            <button
              type="submit"
              disabled={isResettingPassword}
              className="rounded-xl bg-[#264653] px-6 py-3 text-sm font-semibold tracking-wide text-white transition hover:bg-[#1d3557] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isResettingPassword ? "Resetting..." : "Change Password"}
            </button>
            <p className="rounded-xl border border-[#e9c46a]/30 bg-[#fff7df] px-4 py-3 text-sm text-[#7f5539]">
              Demo OTP (for local testing): <strong>{otpPreview}</strong>
            </p>
          </form>
        )}

        {statusMessage && (
          <p className="mt-6 rounded-xl border border-[#2d6a4f]/30 bg-[#e9f8ee] px-4 py-3 text-sm text-[#1b4332]">
            {statusMessage}
          </p>
        )}
        {errorMessage && (
          <p className="mt-6 rounded-xl border border-[#d62828]/30 bg-[#fff1f2] px-4 py-3 text-sm text-[#b02a37]">
            {errorMessage}
          </p>
        )}
        </div>
      </section>
    </main>
  );
}

export default function ForgotPasswordPage() {
  return (
    <Suspense
      fallback={
        <main className="min-h-screen bg-[#f3f7ef] px-4 py-10">
          <section className="mx-auto max-w-6xl py-8 text-[#1b4332]">Loading forgot password...</section>
        </main>
      }
    >
      <ForgotPasswordPageContent />
    </Suspense>
  );
}
