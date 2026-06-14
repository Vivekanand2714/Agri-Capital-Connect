"use client";

import axios from "axios";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useEffect, useState } from "react";

import { API_BASE_URL, parseApiError } from "@/lib/auth";
import { getDefaultDashboardRoute, hasRole, readAuthUser, type AuthUser } from "@/lib/session";

type LandRecord = {
  id: number;
  location_name: string;
  acreage: number;
  crop_type: string;
};

type LandsResponse = {
  lands: LandRecord[];
};

type CreateLeasePostResponse = {
  message: string;
};

const readLandIdFromUrl = (): number | null => {
  if (typeof window === "undefined") {
    return null;
  }
  const params = new URLSearchParams(window.location.search);
  const parsed = Number(params.get("landId"));
  if (!Number.isFinite(parsed) || parsed <= 0) {
    return null;
  }
  return parsed;
};

export default function PostLeasePage() {
  const router = useRouter();
  const [user, setUser] = useState<AuthUser | null>(null);
  const [isHydrated, setIsHydrated] = useState(false);

  const [lands, setLands] = useState<LandRecord[]>([]);
  const [selectedLandId, setSelectedLandId] = useState("");
  const [yieldDetails, setYieldDetails] = useState("");
  const [cropsPerYear, setCropsPerYear] = useState("");
  const [requirementDetails, setRequirementDetails] = useState("");
  const [pricePerYear, setPricePerYear] = useState("");
  const [description, setDescription] = useState("");

  const [isLoadingLands, setIsLoadingLands] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [statusMessage, setStatusMessage] = useState("");
  const [errorMessage, setErrorMessage] = useState("");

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

    const loadLands = async () => {
      setIsLoadingLands(true);
      try {
        const response = await axios.get<LandsResponse>(`${API_BASE_URL}/lands/user/${user.id}`);
        setLands(response.data.lands);

        const preferredLandId = readLandIdFromUrl();
        if (
          preferredLandId !== null &&
          response.data.lands.some((land) => land.id === preferredLandId)
        ) {
          setSelectedLandId(String(preferredLandId));
        } else if (response.data.lands.length > 0) {
          setSelectedLandId(String(response.data.lands[0].id));
        }
      } catch (error) {
        const parsed = parseApiError(error);
        setErrorMessage(parsed.message);
      } finally {
        setIsLoadingLands(false);
      }
    };

    void loadLands();
  }, [isHydrated, router, user]);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setStatusMessage("");
    setErrorMessage("");
    if (!user) {
      return;
    }
    if (!selectedLandId) {
      setErrorMessage("Please select one of your lands.");
      return;
    }

    const parsedCropsPerYear = Number(cropsPerYear);
    if (!Number.isFinite(parsedCropsPerYear) || parsedCropsPerYear <= 0) {
      setErrorMessage("Crops per year must be greater than 0.");
      return;
    }

    setIsSubmitting(true);
    try {
      const response = await axios.post<CreateLeasePostResponse>(`${API_BASE_URL}/lease-posts`, {
        user_id: user.id,
        land_id: Number(selectedLandId),
        yield_details: yieldDetails,
        crops_per_year: parsedCropsPerYear,
        requirement_details: requirementDetails,
        price_per_year: pricePerYear.trim() ? Number(pricePerYear) : undefined,
        description,
      });
      setStatusMessage(response.data.message);
      setYieldDetails("");
      setCropsPerYear("");
      setRequirementDetails("");
      setPricePerYear("");
      setDescription("");
    } catch (error) {
      const parsed = parseApiError(error);
      setErrorMessage(parsed.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!isHydrated || !user) {
    return (
      <main className="min-h-screen bg-[#f3f7ef] px-4 py-10">
        <section className="mx-auto max-w-6xl py-8 text-[#1b4332]">Loading post lease page...</section>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-[radial-gradient(circle_at_top,#f2faee_0%,#e7f2ed_38%,#dae9f7_100%)] px-4 py-8 sm:px-8">
      <section className="mx-auto max-w-5xl py-2 md:py-4">
        <div className="mb-8 border-b border-[#2f3e46]/15 pb-4">
          <p className="text-sm font-semibold uppercase tracking-[0.2em] text-[#52796f]">Landowner</p>
          <h1 className="text-3xl font-bold text-[#1b4332]">Post a Lease</h1>
          <div className="mt-3 flex flex-wrap gap-2">
            <Link
              href="/dashboard/landowner/leases"
              className="rounded-lg border border-[#1d3557]/20 px-4 py-2 text-sm font-semibold text-[#1d3557]"
            >
              Back to Leases
            </Link>
          </div>
        </div>

        {isLoadingLands ? (
          <p className="text-sm text-[#52796f]">Loading lands...</p>
        ) : lands.length === 0 ? (
          <p className="text-sm text-[#b02a37]">You have no lands yet. Add land first.</p>
        ) : (
          <form className="grid gap-4" onSubmit={handleSubmit}>
            <label className="flex flex-col gap-2 text-sm font-medium text-[#1d3557]">
              Select Land
              <select
                value={selectedLandId}
                onChange={(event) => setSelectedLandId(event.target.value)}
                className="rounded-xl border border-[#1d3557]/20 bg-white px-4 py-3 text-sm outline-none transition focus:border-[#1d3557]"
                required
              >
                {lands.map((land) => (
                  <option key={land.id} value={land.id}>
                    {land.location_name} ({land.acreage} acres, {land.crop_type})
                  </option>
                ))}
              </select>
            </label>

            <label className="flex flex-col gap-2 text-sm font-medium text-[#1d3557]">
              Yield Coming Per Crop
              <textarea
                value={yieldDetails}
                onChange={(event) => setYieldDetails(event.target.value)}
                className="min-h-24 rounded-xl border border-[#1d3557]/20 bg-white px-4 py-3 text-sm outline-none transition focus:border-[#1d3557]"
                placeholder="Example: 50 bags paddy per crop or 1800 kg maize per crop"
                required
              />
            </label>

            <label className="flex flex-col gap-2 text-sm font-medium text-[#1d3557]">
              How Many Crops Per Year
              <input
                type="number"
                min="1"
                max="12"
                value={cropsPerYear}
                onChange={(event) => setCropsPerYear(event.target.value)}
                className="rounded-xl border border-[#1d3557]/20 bg-white px-4 py-3 text-sm outline-none transition focus:border-[#1d3557]"
                required
              />
            </label>

            <label className="flex flex-col gap-2 text-sm font-medium text-[#1d3557]">
              Requirement Per Crop Or Price Per Year
              <textarea
                value={requirementDetails}
                onChange={(event) => setRequirementDetails(event.target.value)}
                className="min-h-24 rounded-xl border border-[#1d3557]/20 bg-white px-4 py-3 text-sm outline-none transition focus:border-[#1d3557]"
                placeholder="Example: Need 30 bags retained by owner per crop or INR 1,20,000 per year"
                required
              />
            </label>

            <label className="flex flex-col gap-2 text-sm font-medium text-[#1d3557]">
              Numeric Price Per Year (Optional)
              <input
                type="number"
                min="0"
                step="0.01"
                value={pricePerYear}
                onChange={(event) => setPricePerYear(event.target.value)}
                className="rounded-xl border border-[#1d3557]/20 bg-white px-4 py-3 text-sm outline-none transition focus:border-[#1d3557]"
                placeholder="Example: 120000"
              />
            </label>

            <label className="flex flex-col gap-2 text-sm font-medium text-[#1d3557]">
              Other Description
              <textarea
                value={description}
                onChange={(event) => setDescription(event.target.value)}
                className="min-h-24 rounded-xl border border-[#1d3557]/20 bg-white px-4 py-3 text-sm outline-none transition focus:border-[#1d3557]"
              />
            </label>

            <button
              type="submit"
              disabled={isSubmitting}
              className="rounded-xl bg-[#2d6a4f] px-6 py-3 text-sm font-semibold text-white disabled:opacity-60"
            >
              {isSubmitting ? "Posting..." : "Create Lease Post"}
            </button>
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
      </section>
    </main>
  );
}
