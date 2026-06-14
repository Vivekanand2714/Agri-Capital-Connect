"use client";

import axios from "axios";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { FormEvent, Suspense, useEffect, useState } from "react";
import { API_BASE_URL, looksLikeEmail, parseApiError } from "@/lib/auth";

type Role = "farmer" | "landowner" | "investor";

type OtpRequestResponse = {
  message: string;
  email: string;
  otp: string;
  expires_in_minutes: number;
};

type OtpVerifyResponse = {
  message: string;
};

const ROLE_OPTIONS: { label: string; value: Role }[] = [
  { label: "Farmer", value: "farmer" },
  { label: "Landowner", value: "landowner" },
  { label: "Investor", value: "investor" },
];

function RegistrationPageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [username, setUsername] = useState("");
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [phoneNumber, setPhoneNumber] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [roles, setRoles] = useState<Role[]>([]);
  const [otp, setOtp] = useState("");
  const [otpPreview, setOtpPreview] = useState("");
  const [otpSent, setOtpSent] = useState(false);
  const [statusMessage, setStatusMessage] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const [accountExistsPopup, setAccountExistsPopup] = useState<{
    matchedBy: string[];
    identifier: string;
  } | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isVerifying, setIsVerifying] = useState(false);

  useEffect(() => {
    const suggest = searchParams.get("suggest");
    const identifier = searchParams.get("identifier");
    if (suggest === "create" && identifier) {
      if (looksLikeEmail(identifier)) {
        setEmail(identifier.toLowerCase());
      } else {
        setPhoneNumber(identifier);
      }
      setStatusMessage("No account found. Please create a new account below.");
      setErrorMessage("");
    }
  }, [searchParams]);

  const hasOperationalRole = roles.includes("farmer") || roles.includes("landowner");
  const investorOnlyMode = roles.includes("investor");

  const toggleRole = (role: Role) => {
    setErrorMessage("");
    if (role === "investor") {
      if (hasOperationalRole) {
        setErrorMessage(
          "Investor is automatically enabled when farmer and/or landowner is selected."
        );
        return;
      }
      setRoles((previous) => (previous.includes("investor") ? [] : ["investor"]));
      return;
    }

    setRoles((previous) => {
      const withoutInvestor = previous.filter((item) => item !== "investor");
      if (withoutInvestor.includes(role)) {
        return withoutInvestor.filter((item) => item !== role);
      }
      return [...withoutInvestor, role];
    });
  };

  const handleRequestOtp = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setErrorMessage("");
    setStatusMessage("");

    const operationalRoles = roles.filter(
      (role): role is "farmer" | "landowner" => role === "farmer" || role === "landowner"
    );
    const finalRoles: Role[] =
      operationalRoles.length > 0 ? [...operationalRoles, "investor"] : roles;

    if (finalRoles.length === 0) {
      setErrorMessage("Please select at least one role.");
      return;
    }
    if (password !== confirmPassword) {
      setErrorMessage("Password and confirm password do not match.");
      return;
    }

    setIsSubmitting(true);
    try {
      const response = await axios.post<OtpRequestResponse>(
        `${API_BASE_URL}/auth/register/request-otp`,
        {
          username,
          first_name: firstName,
          last_name: lastName,
          phone_number: phoneNumber,
          email,
          password,
          roles: finalRoles,
        }
      );
      setOtpSent(true);
      setOtpPreview(response.data.otp);
      setStatusMessage(
        `${response.data.message} OTP expires in ${response.data.expires_in_minutes} minutes.`
      );
    } catch (error) {
      const parsed = parseApiError(error);
      setErrorMessage(parsed.message);
      if (parsed.code === "ACCOUNT_EXISTS") {
        const identifier =
          parsed.matchedBy?.includes("email") && email
            ? email
            : parsed.matchedBy?.includes("phone_number") && phoneNumber
              ? phoneNumber
              : email || phoneNumber;
        setAccountExistsPopup({
          matchedBy: parsed.matchedBy ?? [],
          identifier,
        });
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleVerifyOtp = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setErrorMessage("");
    setStatusMessage("");
    setIsVerifying(true);

    try {
      const response = await axios.post<OtpVerifyResponse>(
        `${API_BASE_URL}/auth/register/verify-otp`,
        {
          email,
          otp,
        }
      );
      setStatusMessage(response.data.message);
      setOtp("");
    } catch (error) {
      const parsed = parseApiError(error);
      setErrorMessage(parsed.message);
    } finally {
      setIsVerifying(false);
    }
  };

  return (
    <main className="relative min-h-screen overflow-hidden bg-[radial-gradient(circle_at_top_left,#fff8dc_5%,#f2f6e8_35%,#deebf7_100%)] px-4 py-10 sm:px-8">
      <div className="animate-float-soft absolute -left-20 top-10 h-64 w-64 rounded-full bg-[#f4b183]/30 blur-3xl" />
      <div className="animate-float-soft absolute -right-12 bottom-8 h-72 w-72 rounded-full bg-[#8ecae6]/30 blur-3xl [animation-delay:1.2s]" />
      <section className="animate-rise mx-auto w-full max-w-6xl py-4 md:py-8">
        <div className="rounded-3xl border border-[#2f3e46]/15 bg-white/88 p-6 shadow-[0_20px_60px_rgba(47,62,70,0.16)] backdrop-blur sm:p-8">
        <p className="text-sm font-semibold uppercase tracking-[0.24em] text-[#52796f]">
          AgriCapital Connect
        </p>
        <h1 className="mt-2 text-3xl font-bold text-[#1b4332] md:text-4xl">
          Create your verified account
        </h1>
        <p className="mt-2 text-sm text-[#354f52] md:text-base">
          Choose Farmer, Landowner, both, or Investor. Investor access is automatically added
          when Farmer/Landowner is selected.
        </p>
        <div className="mt-4 flex flex-wrap gap-3 text-sm text-[#1d3557]">
          <Link className="font-semibold underline" href="/login">
            Already have an account? Login
          </Link>
          <Link className="font-semibold underline" href="/forgot-password">
            Forgot password
          </Link>
        </div>

        <form className="mt-8 grid gap-4 sm:grid-cols-2" onSubmit={handleRequestOtp}>
          <label className="flex flex-col gap-2 text-sm font-medium text-[#1d3557]">
            Username
            <input
              value={username}
              onChange={(event) => setUsername(event.target.value)}
              className="rounded-xl border border-[#1d3557]/20 bg-white px-4 py-3 text-sm outline-none transition focus:border-[#1d3557]"
              placeholder="your_username"
              required
            />
          </label>
          <label className="flex flex-col gap-2 text-sm font-medium text-[#1d3557]">
            Phone Number
            <input
              value={phoneNumber}
              onChange={(event) => setPhoneNumber(event.target.value)}
              className="rounded-xl border border-[#1d3557]/20 bg-white px-4 py-3 text-sm outline-none transition focus:border-[#1d3557]"
              placeholder="+91 9876543210"
              required
            />
          </label>
          <label className="flex flex-col gap-2 text-sm font-medium text-[#1d3557]">
            First Name
            <input
              value={firstName}
              onChange={(event) => setFirstName(event.target.value)}
              className="rounded-xl border border-[#1d3557]/20 bg-white px-4 py-3 text-sm outline-none transition focus:border-[#1d3557]"
              placeholder="First name"
              required
            />
          </label>
          <label className="flex flex-col gap-2 text-sm font-medium text-[#1d3557]">
            Last Name
            <input
              value={lastName}
              onChange={(event) => setLastName(event.target.value)}
              className="rounded-xl border border-[#1d3557]/20 bg-white px-4 py-3 text-sm outline-none transition focus:border-[#1d3557]"
              placeholder="Last name"
              required
            />
          </label>
          <label className="sm:col-span-2 flex flex-col gap-2 text-sm font-medium text-[#1d3557]">
            Mail ID
            <input
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              className="rounded-xl border border-[#1d3557]/20 bg-white px-4 py-3 text-sm outline-none transition focus:border-[#1d3557]"
              placeholder="name@example.com"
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
              placeholder="At least 8 characters"
              required
            />
          </label>
          <label className="flex flex-col gap-2 text-sm font-medium text-[#1d3557]">
            Confirm Password
            <input
              type="password"
              value={confirmPassword}
              onChange={(event) => setConfirmPassword(event.target.value)}
              className="rounded-xl border border-[#1d3557]/20 bg-white px-4 py-3 text-sm outline-none transition focus:border-[#1d3557]"
              placeholder="Re-enter password"
              required
            />
          </label>

          <div className="sm:col-span-2">
            <p className="mb-2 text-sm font-medium text-[#1d3557]">Select Role(s)</p>
            <div className="grid gap-3 md:grid-cols-3">
              {ROLE_OPTIONS.map((option) => (
                <label
                  key={option.value}
                  className={`flex items-center gap-2 rounded-xl border border-[#52796f]/25 bg-[#f6fff8] px-3 py-2 text-sm text-[#2d6a4f] ${
                    (option.value === "investor" && hasOperationalRole) ||
                    (option.value !== "investor" && investorOnlyMode)
                      ? "cursor-not-allowed opacity-50"
                      : "cursor-pointer"
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={roles.includes(option.value)}
                    disabled={
                      (option.value === "investor" && hasOperationalRole) ||
                      (option.value !== "investor" && investorOnlyMode)
                    }
                    onChange={() => toggleRole(option.value)}
                  />
                  {option.label}
                </label>
              ))}
            </div>
            <p className="mt-2 text-xs text-[#52796f]">
              If Farmer or Landowner is selected, Investor is added by default.
            </p>
          </div>

          <button
            type="submit"
            disabled={isSubmitting}
            className="sm:col-span-2 mt-2 rounded-xl bg-[#2d6a4f] px-6 py-3 text-sm font-semibold tracking-wide text-white transition hover:bg-[#1b4332] disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isSubmitting ? "Generating OTP..." : "Generate OTP"}
          </button>
        </form>

        {otpSent && (
          <form className="mt-8 grid gap-4 sm:grid-cols-[1fr_auto]" onSubmit={handleVerifyOtp}>
            <label className="flex flex-col gap-2 text-sm font-medium text-[#1d3557]">
              Enter OTP
              <input
                value={otp}
                onChange={(event) => setOtp(event.target.value)}
                className="rounded-xl border border-[#1d3557]/20 bg-white px-4 py-3 text-sm outline-none transition focus:border-[#1d3557]"
                placeholder="6-digit OTP"
                required
              />
            </label>
            <button
              type="submit"
              disabled={isVerifying}
              className="self-end rounded-xl bg-[#264653] px-6 py-3 text-sm font-semibold text-white transition hover:bg-[#1d3557] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isVerifying ? "Verifying..." : "Verify Account"}
            </button>
            <p className="sm:col-span-2 rounded-xl border border-[#e9c46a]/30 bg-[#fff7df] px-4 py-3 text-sm text-[#7f5539]">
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
      {accountExistsPopup && (
        <div className="fixed inset-0 z-20 flex items-center justify-center bg-black/45 px-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
            <h2 className="text-xl font-bold text-[#1b4332]">Account already exists</h2>
            <p className="mt-2 text-sm text-[#354f52]">
              This email/phone is already linked to an account. Please login or reset your
              password.
            </p>
            {accountExistsPopup.matchedBy.length > 0 && (
              <p className="mt-2 text-xs text-[#52796f]">
                Matched by: {accountExistsPopup.matchedBy.join(", ")}
              </p>
            )}
            <div className="mt-5 grid gap-3">
              <button
                type="button"
                onClick={() =>
                  router.push(
                    `/login?identifier=${encodeURIComponent(accountExistsPopup.identifier)}`
                  )
                }
                className="rounded-xl bg-[#2d6a4f] px-4 py-3 text-sm font-semibold text-white"
              >
                Go to Login
              </button>
              <button
                type="button"
                onClick={() =>
                  router.push(
                    `/forgot-password?identifier=${encodeURIComponent(
                      accountExistsPopup.identifier
                    )}`
                  )
                }
                className="rounded-xl bg-[#264653] px-4 py-3 text-sm font-semibold text-white"
              >
                Forgot Password
              </button>
              <button
                type="button"
                onClick={() => setAccountExistsPopup(null)}
                className="rounded-xl border border-[#1d3557]/25 px-4 py-3 text-sm font-semibold text-[#1d3557]"
              >
                Stay on Registration
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}

export default function RegistrationPage() {
  return (
    <Suspense
      fallback={
        <main className="min-h-screen bg-[#f3f7ef] px-4 py-10">
          <section className="mx-auto max-w-6xl py-8 text-[#1b4332]">Loading registration...</section>
        </main>
      }
    >
      <RegistrationPageContent />
    </Suspense>
  );
}
