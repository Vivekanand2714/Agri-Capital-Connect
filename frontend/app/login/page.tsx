"use client";

import axios from "axios";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { FormEvent, Suspense, useEffect, useState } from "react";
import { API_BASE_URL, parseApiError } from "@/lib/auth";
import { getDefaultDashboardRoute, storeAuthUser, type AuthUser } from "@/lib/session";

type LoginResponse = {
  message: string;
  user: AuthUser;
};

function LoginPageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [statusMessage, setStatusMessage] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const [showForgotSuggestion, setShowForgotSuggestion] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    const identifierFromQuery = searchParams.get("identifier");
    if (identifierFromQuery) {
      setIdentifier(identifierFromQuery);
    }
  }, [searchParams]);

  const handleLogin = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setErrorMessage("");
    setStatusMessage("");
    setShowForgotSuggestion(false);
    setIsSubmitting(true);

    try {
      const response = await axios.post<LoginResponse>(`${API_BASE_URL}/auth/login`, {
        identifier,
        password,
      });
      storeAuthUser(response.data.user);
      setStatusMessage(`${response.data.message} Redirecting...`);
      setPassword("");
      router.push(getDefaultDashboardRoute(response.data.user.roles));
    } catch (error) {
      const parsed = parseApiError(error);
      if (parsed.code === "ACCOUNT_NOT_FOUND" || parsed.pushTo === "register") {
        router.push(`/?suggest=create&identifier=${encodeURIComponent(identifier.trim())}`);
        return;
      }

      setErrorMessage(parsed.message);
      if (parsed.code === "INVALID_PASSWORD" && parsed.suggestForgotPassword) {
        setShowForgotSuggestion(true);
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <main className="relative min-h-screen overflow-hidden bg-[radial-gradient(circle_at_top_right,#fff6d5_5%,#f2f7ea_38%,#dcebf9_100%)] px-4 py-10 sm:px-8">
      <div className="animate-float-soft absolute -left-10 top-10 h-56 w-56 rounded-full bg-[#e9c46a]/25 blur-3xl" />
      <div className="animate-float-soft absolute -right-14 bottom-6 h-64 w-64 rounded-full bg-[#40916c]/20 blur-3xl [animation-delay:1.1s]" />
      <section className="animate-rise mx-auto w-full max-w-5xl py-4 md:py-8">
        <div className="rounded-3xl border border-[#2f3e46]/15 bg-white/88 p-6 shadow-[0_20px_60px_rgba(47,62,70,0.16)] backdrop-blur sm:p-8">
        <p className="text-sm font-semibold uppercase tracking-[0.24em] text-[#52796f]">
          AgriCapital Connect
        </p>
        <h1 className="mt-2 text-3xl font-bold text-[#1b4332] md:text-4xl">Login</h1>
        <p className="mt-2 text-sm text-[#354f52] md:text-base">
          Login with your mail ID or phone number and password.
        </p>
        <div className="mt-4 flex flex-wrap gap-3 text-sm text-[#1d3557]">
          <Link className="font-semibold underline" href="/">
            Create account
          </Link>
          <Link className="font-semibold underline" href="/forgot-password">
            Forgot password
          </Link>
        </div>

        <form className="mt-8 grid gap-4" onSubmit={handleLogin}>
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
          <label className="flex flex-col gap-2 text-sm font-medium text-[#1d3557]">
            Password
            <input
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              className="rounded-xl border border-[#1d3557]/20 bg-white px-4 py-3 text-sm outline-none transition focus:border-[#1d3557]"
              placeholder="Enter password"
              required
            />
          </label>
          <button
            type="submit"
            disabled={isSubmitting}
            className="mt-2 rounded-xl bg-[#2d6a4f] px-6 py-3 text-sm font-semibold tracking-wide text-white transition hover:bg-[#1b4332] disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isSubmitting ? "Logging in..." : "Login"}
          </button>
        </form>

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
        {showForgotSuggestion && (
          <div className="mt-6 rounded-xl border border-[#e9c46a]/35 bg-[#fff8df] px-4 py-4 text-sm text-[#7f5539]">
            Multiple wrong password attempts detected. Reset your password now.
            <button
              type="button"
              onClick={() =>
                router.push(`/forgot-password?identifier=${encodeURIComponent(identifier.trim())}`)
              }
              className="mt-3 block rounded-lg bg-[#264653] px-4 py-2 font-semibold text-white"
            >
              Go to Forgot Password
            </button>
          </div>
        )}
        </div>
      </section>
    </main>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <main className="min-h-screen bg-[#f3f7ef] px-4 py-10">
          <section className="mx-auto max-w-6xl py-8 text-[#1b4332]">Loading login...</section>
        </main>
      }
    >
      <LoginPageContent />
    </Suspense>
  );
}
