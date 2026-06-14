"use client";

import axios from "axios";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";

import { API_BASE_URL, parseApiError } from "@/lib/auth";
import { getDefaultDashboardRoute, hasRole, readAuthUser, type AuthUser } from "@/lib/session";

type LeasePostSummary = {
  id: number;
  land_id: number;
  land_location_name: string;
  land_acreage: number;
  land_crop_type: string;
  yield_details: string;
  crops_per_year: number;
  requirement_details: string;
  price_per_year: number | null;
  assigned_acreage: number;
  remaining_acreage: number;
  description: string | null;
  status: string;
};

type LeaseApplicationRecord = {
  id: number;
  lease_post_id: number;
  farmer_user_id: number;
  farmer_name: string;
  farmer_phone: string;
  farmer_email: string;
  applicant_name: string;
  applicant_phone: string;
  applicant_email: string;
  message: string;
  offered_price_per_year: number | null;
  assigned_acreage: number | null;
  status: string;
  reviewed_at: string | null;
  created_at: string | null;
  updated_at: string | null;
};

type PostApplicationsResponse = {
  post: LeasePostSummary;
  applications: LeaseApplicationRecord[];
};

type AcceptApplicationResponse = {
  message: string;
};

export default function LeaseApplicationsPage() {
  const router = useRouter();
  const params = useParams<{ postId: string }>();
  const [user, setUser] = useState<AuthUser | null>(null);
  const [isHydrated, setIsHydrated] = useState(false);
  const [post, setPost] = useState<LeasePostSummary | null>(null);
  const [applications, setApplications] = useState<LeaseApplicationRecord[]>([]);
  const [assignInputs, setAssignInputs] = useState<Record<number, string>>({});
  const [isLoading, setIsLoading] = useState(false);
  const [acceptingApplicationId, setAcceptingApplicationId] = useState<number | null>(null);
  const [statusMessage, setStatusMessage] = useState("");
  const [errorMessage, setErrorMessage] = useState("");

  const postId = useMemo(() => {
    const parsed = Number(params.postId);
    if (!Number.isFinite(parsed) || parsed <= 0) {
      return null;
    }
    return parsed;
  }, [params.postId]);

  const loadApplications = useCallback(
    async (activeUser: AuthUser, activePostId: number) => {
      setIsLoading(true);
      setErrorMessage("");
      try {
        const response = await axios.get<PostApplicationsResponse>(
          `${API_BASE_URL}/lease-posts/${activePostId}/applications`,
          { params: { user_id: activeUser.id } }
        );
        setPost(response.data.post);
        setApplications(response.data.applications);
        setAssignInputs((previous) => {
          const next = { ...previous };
          for (const application of response.data.applications) {
            if (next[application.id] === undefined) {
              next[application.id] = "";
            }
          }
          return next;
        });
      } catch (error) {
        const parsed = parseApiError(error);
        setErrorMessage(parsed.message);
      } finally {
        setIsLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    setUser(readAuthUser());
    setIsHydrated(true);
  }, []);

  useEffect(() => {
    if (!isHydrated) {
      return;
    }
    if (!user) {
      router.replace("/login");
      return;
    }
    if (!hasRole(user, "landowner")) {
      router.replace(getDefaultDashboardRoute(user.roles));
      return;
    }
    if (!postId) {
      setErrorMessage("Invalid lease post.");
      return;
    }

    void loadApplications(user, postId);
  }, [isHydrated, loadApplications, postId, router, user]);

  const handleAcceptApplication = async (application: LeaseApplicationRecord) => {
    if (!user || !post || !postId) {
      return;
    }

    const rawInput = assignInputs[application.id] ?? "";
    const parsedAssigned = Number(rawInput.trim() ? rawInput : post.remaining_acreage);
    if (!Number.isFinite(parsedAssigned) || parsedAssigned <= 0) {
      setErrorMessage("Enter a valid acreage to assign.");
      return;
    }

    setStatusMessage("");
    setErrorMessage("");
    setAcceptingApplicationId(application.id);
    try {
      const response = await axios.post<AcceptApplicationResponse>(
        `${API_BASE_URL}/lease-posts/${postId}/applications/${application.id}/accept`,
        {
          user_id: user.id,
          assigned_acreage: parsedAssigned,
        }
      );
      setStatusMessage(response.data.message);
      await loadApplications(user, postId);
    } catch (error) {
      const parsed = parseApiError(error);
      setErrorMessage(parsed.message);
    } finally {
      setAcceptingApplicationId(null);
    }
  };

  if (!isHydrated || !user) {
    return (
      <main className="min-h-screen bg-[#f3f7ef] px-4 py-10">
        <section className="mx-auto max-w-6xl py-8 text-[#1b4332]">Loading applications...</section>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-[radial-gradient(circle_at_top,#f2faee_0%,#e7f2ed_38%,#dae9f7_100%)] px-4 py-8 sm:px-8">
      <section className="mx-auto max-w-7xl py-2 md:py-4">
        <div className="mb-8 border-b border-[#2f3e46]/15 pb-4">
          <p className="text-sm font-semibold uppercase tracking-[0.2em] text-[#52796f]">Leases</p>
          <h1 className="text-3xl font-bold text-[#1b4332]">Applications</h1>
          <div className="mt-3 flex flex-wrap gap-2">
            <Link
              href="/dashboard/landowner/leases"
              className="rounded-lg border border-[#1d3557]/20 px-4 py-2 text-sm font-semibold text-[#1d3557]"
            >
              Back to Leases
            </Link>
          </div>
        </div>

        {post && (
          <section className="border-b border-[#2f3e46]/15 pb-6">
            <p className="text-sm font-semibold text-[#1b4332]">
              {post.land_location_name} ({post.land_acreage} acres)
            </p>
            <p className="mt-1 text-sm text-[#354f52]">
              Assigned: {post.assigned_acreage} acres | Remaining: {post.remaining_acreage} acres
            </p>
            <p className="mt-1 text-sm text-[#354f52]">Status: {post.status}</p>
          </section>
        )}

        <section className="pt-6">
          <h2 className="text-2xl font-bold text-[#1b4332]">All Applications</h2>
          {isLoading ? (
            <p className="mt-3 text-sm text-[#52796f]">Loading applications...</p>
          ) : applications.length === 0 ? (
            <p className="mt-3 text-sm text-[#52796f]">No applications yet.</p>
          ) : (
            <div className="mt-5 grid gap-4">
              {applications.map((application) => (
                <article key={application.id} className="border-b border-[#1d3557]/15 py-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="text-sm font-semibold text-[#1b4332]">{application.farmer_name}</p>
                      <p className="mt-1 text-sm text-[#52796f]">Phone: {application.farmer_phone}</p>
                      <p className="mt-1 text-sm text-[#52796f]">Email: {application.farmer_email}</p>
                    </div>
                    <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[#52796f]">
                      {application.status}
                    </p>
                  </div>
                  <p className="mt-2 text-sm text-[#354f52]">Message: {application.message}</p>
                  <p className="mt-1 text-sm text-[#354f52]">
                    Offered price/year: {application.offered_price_per_year ?? "Not provided"}
                  </p>
                  {application.assigned_acreage !== null && (
                    <p className="mt-1 text-sm text-[#354f52]">
                      Assigned acreage: {application.assigned_acreage} acres
                    </p>
                  )}

                  {application.status === "submitted" && post && post.remaining_acreage > 0 && (
                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={assignInputs[application.id] ?? ""}
                        onChange={(event) =>
                          setAssignInputs((previous) => ({
                            ...previous,
                            [application.id]: event.target.value,
                          }))
                        }
                        className="w-52 rounded-lg border border-[#1d3557]/20 px-3 py-2 text-sm outline-none focus:border-[#1d3557]"
                        placeholder={`Assign acres (max ${post.remaining_acreage})`}
                      />
                      <button
                        type="button"
                        onClick={() => handleAcceptApplication(application)}
                        disabled={acceptingApplicationId === application.id}
                        className="rounded-lg bg-[#2d6a4f] px-4 py-2 text-sm font-semibold text-white disabled:opacity-60"
                      >
                        {acceptingApplicationId === application.id ? "Accepting..." : "Accept Application"}
                      </button>
                    </div>
                  )}
                </article>
              ))}
            </div>
          )}
        </section>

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
      </section>
    </main>
  );
}
