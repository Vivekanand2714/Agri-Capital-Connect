"use client";

import axios from "axios";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { FormEvent, useEffect, useState } from "react";

import { API_BASE_URL, parseApiError } from "@/lib/auth";
import { getDefaultDashboardRoute, hasRole, readAuthUser, type AuthUser } from "@/lib/session";

type LeaseFeedPost = {
  id: number;
  land_id: number;
  land_location_name: string;
  land_acreage: number;
  land_crop_type: string;
  land_other_crop: string | null;
  land_polygon_geojson: string;
  land_center_lat: number | null;
  land_center_lng: number | null;
  yield_details: string;
  crops_per_year: number;
  requirement_details: string;
  price_per_year: number | null;
  assigned_acreage: number;
  remaining_acreage: number;
  description: string | null;
  landowner_id: number;
  landowner_name: string;
  landowner_phone: string;
  landowner_email: string;
  status: string;
  distance_km: number | null;
  has_applied: boolean;
  land_historical_roi: number;
  landowner_historical_roi: number;
  created_at: string | null;
  updated_at: string | null;
  location_name?: string;
  acreage?: number;
  crop_type?: string;
  polygon_geojson?: string;
  center_lat?: number | null;
  center_lng?: number | null;
  price?: number | null;
  owner_name?: string;
};

type Category = "find_leases" | "find_lands";
type SortBy = "recent" | "acres_desc" | "acres_asc" | "price_desc" | "price_asc" | "distance";

const LeaseFeedMap = dynamic(() => import("@/components/lease/LeaseFeedMap"), {
  ssr: false,
  loading: () => (
    <div className="flex h-[360px] items-center justify-center rounded-xl border border-[#1d3557]/15 bg-[#f8fbf5] text-sm text-[#52796f]">
      Loading map...
    </div>
  ),
});

const formatCurrency = (value: number | null | undefined): string =>
  value == null ? "Not provided" : new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 }).format(value);

const formatCurrencyWithSymbol = (value: number | null | undefined): string =>
  value == null ? "Not provided" : `₹${formatCurrency(value)}`;

export default function FarmerDashboardPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [user, setUser] = useState<AuthUser | null>(null);
  const [isHydrated, setIsHydrated] = useState(false);
  const [activeCategory, setActiveCategory] = useState<Category>("find_leases");
  const [searchLocation, setSearchLocation] = useState("");
  const [sortBy, setSortBy] = useState<SortBy>("recent");
  const [referenceCoords, setReferenceCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [isFetchingLocation, setIsFetchingLocation] = useState(false);
  const [posts, setPosts] = useState<LeaseFeedPost[]>([]);
  const [isLoadingPosts, setIsLoadingPosts] = useState(false);
  const [statusMessage, setStatusMessage] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const [mapPreviewPost, setMapPreviewPost] = useState<LeaseFeedPost | null>(null);
  const [applyPost, setApplyPost] = useState<LeaseFeedPost | null>(null);
  const [applicantName, setApplicantName] = useState("");
  const [applicantPhone, setApplicantPhone] = useState("");
  const [applicantEmail, setApplicantEmail] = useState("");
  const [applicationMessage, setApplicationMessage] = useState("");
  const [offeredPricePerYear, setOfferedPricePerYear] = useState("");
  const [isApplying, setIsApplying] = useState(false);

  // Land Inquiry States
  const [inquiryPost, setInquiryPost] = useState<LeaseFeedPost | null>(null);
  const [offeredPrice, setOfferedPrice] = useState("");
  const [isSubmittingInquiry, setIsSubmittingInquiry] = useState(false);

  const handleCategoryChange = (nextCategory: Category) => {
    setActiveCategory(nextCategory);
    const query = new URLSearchParams(searchParams.toString());
    if (nextCategory === "find_leases") {
      query.delete("tab");
    } else {
      query.set("tab", nextCategory);
    }
    const queryString = query.toString();
    router.replace(
      queryString.length > 0 ? `/dashboard/farmer?${queryString}` : "/dashboard/farmer",
      { scroll: false }
    );
  };

  useEffect(() => {
    const authUser = readAuthUser();
    setUser(authUser);
    if (authUser) {
      setApplicantName(`${authUser.first_name} ${authUser.last_name}`.trim());
      setApplicantPhone(authUser.phone_number);
      setApplicantEmail(authUser.email);
    }
    setIsHydrated(true);
  }, []);

  useEffect(() => {
    const requestedTab = searchParams.get("tab");
    if (requestedTab === "leaseholds") {
      router.replace("/dashboard/farmer/leaseholds");
      return;
    }
    if (requestedTab === "find_leases" || requestedTab === "find_lands") {
      setActiveCategory(requestedTab as Category);
      return;
    }
    setActiveCategory("find_leases");
  }, [searchParams, router]);

  const loadFeed = async (options?: { keepMessage?: boolean }) => {
    if (!user) {
      return;
    }

    if (sortBy === "distance" && referenceCoords === null) {
      setErrorMessage("Please click 'Use My Location' before sorting by distance.");
      return;
    }

    if (!options?.keepMessage) {
      setStatusMessage("");
      setErrorMessage("");
    } else if (referenceCoords !== null) {
      setErrorMessage((prev) => prev.includes("location") ? "" : prev);
    }

    setIsLoadingPosts(true);
    try {
      const endpoint = activeCategory === "find_lands" ? "/land-posts/feed" : "/lease-posts/feed";
      const response = await axios.get(`${API_BASE_URL}${endpoint}`, {
        params: {
          farmer_user_id: user.id,
          user_id: user.id,
          search_location: searchLocation.trim() || undefined,
          sort_by: sortBy,
          reference_lat: referenceCoords?.lat,
          reference_lng: referenceCoords?.lng,
        },
      });
      setPosts(response.data.posts);
    } catch (error) {
      const parsed = parseApiError(error);
      setErrorMessage(parsed.message);
    } finally {
      setIsLoadingPosts(false);
    }
  };

  useEffect(() => {
    if (!isHydrated) return;
    if (!user) {
      router.replace("/login");
      return;
    }
    if (!hasRole(user, "farmer")) {
      router.replace(getDefaultDashboardRoute(user.roles));
      return;
    }
    void loadFeed({ keepMessage: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeCategory, isHydrated, router, sortBy, user, referenceCoords]);

  const handleSearch = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    await loadFeed();
  };

  const handleUseMyLocation = () => {
    if (!navigator.geolocation) {
      setErrorMessage("Geolocation is not supported in this browser.");
      return;
    }
    setIsFetchingLocation(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setReferenceCoords({ lat: position.coords.latitude, lng: position.coords.longitude });
        setSortBy("distance");
        setStatusMessage("Location captured. Sorting by nearest opportunities.");
        setErrorMessage("");
        setIsFetchingLocation(false);
      },
      () => {
        setErrorMessage("Unable to fetch your location.");
        setIsFetchingLocation(false);
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const openApplyModal = (post: LeaseFeedPost) => {
    setApplyPost(post);
    setApplicationMessage(`I am interested in this lease. Please share next steps for ${post.land_location_name}.`);
    setOfferedPricePerYear(post.price_per_year ? String(post.price_per_year) : "");
    setErrorMessage("");
  };

  const closeApplyModal = () => {
    setApplyPost(null);
    setApplicationMessage("");
    setOfferedPricePerYear("");
  };

  const closeInquiryModal = () => {
    setInquiryPost(null);
    setApplicationMessage("");
    setOfferedPrice("");
  };

  const handleApply = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!user || !applyPost) return;
    setErrorMessage("");
    setStatusMessage("");
    setIsApplying(true);
    try {
      await axios.post(`${API_BASE_URL}/lease-applications`, {
        farmer_user_id: user.id,
        lease_post_id: applyPost.id,
        applicant_name: applicantName,
        applicant_phone: applicantPhone,
        applicant_email: applicantEmail,
        message: applicationMessage,
        offered_price_per_year: offeredPricePerYear.trim() ? Number(offeredPricePerYear) : undefined,
      });
      setPosts((prev) => prev.map((item) => (item.id === applyPost.id ? { ...item, has_applied: true } : item)));
      setStatusMessage("Application submitted successfully.");
      closeApplyModal();
    } catch (error) {
      setErrorMessage(parseApiError(error).message);
    } finally {
      setIsApplying(false);
    }
  };

  const handleInquirySubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!user || !inquiryPost) return;
    setErrorMessage("");
    setStatusMessage("");
    setIsSubmittingInquiry(true);
    try {
      await axios.post(`${API_BASE_URL}/land-inquiries`, {
        user_id: user.id,
        land_post_id: inquiryPost.id,
        applicant_name: applicantName,
        applicant_phone: applicantPhone,
        applicant_email: applicantEmail,
        message: applicationMessage,
        offered_price: offeredPrice.trim() ? Number(offeredPrice) : undefined,
      });
      setStatusMessage("Purchase inquiry submitted successfully.");
      closeInquiryModal();
    } catch (error) {
      setErrorMessage(parseApiError(error).message);
    } finally {
      setIsSubmittingInquiry(false);
    }
  };

  if (!isHydrated || !user) {
    return (
      <main className="min-h-screen bg-[#f3f7ef] px-4 py-10">
        <section className="mx-auto max-w-6xl py-8 text-[#1b4332]">Loading farmer dashboard...</section>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-[radial-gradient(circle_at_top,#f4fbee_0%,#e8f3ec_38%,#dbe9f7_100%)] px-4 py-8 sm:px-8">
      <section className="mx-auto max-w-7xl py-2 md:py-4">
        <div className="border-b border-[#2f3e46]/15 pb-4 flex justify-between items-end">
          <div>
            <p className="text-sm font-semibold uppercase tracking-[0.2em] text-[#52796f]">Farmer Dashboard</p>
            <h1 className="text-3xl font-bold text-[#1b4332]">Opportunities Feed</h1>
            <p className="mt-2 text-sm text-[#52796f]">Explore lease opportunities, compare details, and apply directly.</p>
          </div>
          <Link
            href="/dashboard/farmer/leaseholds"
            className="rounded-lg bg-[#1d3557] px-4 py-2 text-sm font-bold text-white shadow-md transition-transform hover:scale-105"
          >
            Manage My Leaseholds
          </Link>
        </div>

        <div className="mt-6 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => handleCategoryChange("find_leases")}
            className={`rounded-lg px-4 py-2 text-sm font-semibold ${activeCategory === "find_leases" ? "bg-[#2d6a4f] text-white" : "border border-[#1d3557]/20 text-[#1d3557]"}`}
          >
            Find Leases
          </button>
          <button
            type="button"
            onClick={() => handleCategoryChange("find_lands")}
            className={`rounded-lg px-4 py-2 text-sm font-semibold ${activeCategory === "find_lands" ? "bg-[#2d6a4f] text-white" : "border border-[#1d3557]/20 text-[#1d3557]"}`}
          >
            Find Lands
          </button>
        </div>

        <form className="mt-6 grid gap-3 md:grid-cols-[1fr_auto_auto_auto]" onSubmit={handleSearch}>
          <input
            value={searchLocation}
            onChange={(event) => setSearchLocation(event.target.value)}
            className="rounded-xl border border-[#1d3557]/20 bg-white px-4 py-3 text-sm outline-none transition focus:border-[#1d3557]"
            placeholder="Search by location"
          />
          <select
            value={sortBy}
            onChange={(event) => setSortBy(event.target.value as SortBy)}
            className="rounded-xl border border-[#1d3557]/20 bg-white px-4 py-3 text-sm outline-none transition focus:border-[#1d3557]"
          >
            <option value="recent">Sort: Latest</option>
            <option value="acres_desc">Sort: Acres High to Low</option>
            <option value="acres_asc">Sort: Acres Low to High</option>
            <option value="price_desc">Sort: Price High to Low</option>
            <option value="price_asc">Sort: Price Low to High</option>
            <option value="distance">Sort: Distance (Nearest)</option>
          </select>
          <button
            type="button"
            onClick={handleUseMyLocation}
            disabled={isFetchingLocation}
            className="rounded-xl border border-[#1d3557]/20 bg-white px-4 py-3 text-sm font-semibold text-[#1d3557] disabled:opacity-60"
          >
            {isFetchingLocation ? "Detecting..." : "Use My Location"}
          </button>
          <button type="submit" disabled={isLoadingPosts} className="rounded-xl bg-[#2d6a4f] px-4 py-3 text-sm font-semibold text-white disabled:opacity-60">
            {isLoadingPosts ? "Loading..." : "Search"}
          </button>
        </form>

        <section className="mt-6 grid gap-4">
          {isLoadingPosts ? <p className="text-sm text-[#52796f]">Loading feed...</p> : posts.length === 0 ? <p className="text-sm text-[#52796f]">No listings found.</p> : (
            posts.map((post) => (
              <article key={post.id} className="relative overflow-hidden rounded-2xl border border-[#1d3557]/15 bg-white p-5 shadow-sm">
                {activeCategory === "find_lands" && (
                  <span className="absolute top-0 left-0 bg-blue-600 text-white text-[10px] font-bold px-3 py-1 rounded-br-lg uppercase tracking-wider">For Sale</span>
                )}
                <div className="grid gap-3 md:grid-cols-2 mt-2">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#52796f]">{post.land_location_name ?? post.location_name ?? "Unknown location"}</p>
                    <h3 className="mt-1 text-xl font-bold text-[#1b4332]">{post.land_acreage ?? post.acreage ?? 0} acres | {post.land_crop_type ?? post.crop_type ?? "Crop not specified"}</h3>
                  </div>
                  <div>
                    <p className="text-sm text-[#354f52]">Owner: {post.landowner_name ?? post.owner_name ?? "Unknown owner"}</p>
                  </div>
                </div>

                <div className="mt-4 grid gap-2 text-sm text-[#354f52]">
                  {activeCategory === "find_leases" ? (
                    <>
                      <p>Expected price/year: {formatCurrency(post.price_per_year)}</p>
                      <p>Available: {post.remaining_acreage} acres</p>
                      <p className="text-xs font-bold text-[#2d6a4f]">Expected Lease ROI: {post.land_historical_roi.toFixed(1)}%</p>
                    </>
                  ) : (
                    <>
                      <p className="text-lg font-bold text-[#1d3557]">Price: {formatCurrencyWithSymbol(post.price)}</p>
                      <p className="text-xs font-bold text-blue-600 uppercase tracking-wider">Historical Land ROI: {post.land_historical_roi.toFixed(1)}%</p>
                    </>
                  )}
                  {post.distance_km !== null && <p>Distance: {post.distance_km} km</p>}
                </div>

                <div className="mt-4 flex gap-2">
                  {activeCategory === "find_leases" ? (
                    <button onClick={() => openApplyModal(post)} disabled={post.has_applied} className="rounded-lg bg-[#2d6a4f] px-4 py-2 text-sm font-semibold text-white disabled:bg-[#9fb6aa]">{post.has_applied ? "Applied" : "Apply"}</button>
                  ) : (
                    <button onClick={() => setInquiryPost(post)} className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white">Inquire to Buy</button>
                  )}
                </div>

                <button onClick={() => setMapPreviewPost(post)} className="absolute bottom-4 right-4 h-10 w-10 flex items-center justify-center rounded-full border border-gray-200 bg-white text-gray-600 shadow-sm"><svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2"><path d="M12 21s6-5.5 6-11a6 6 0 1 0-12 0c0 5.5 6 11 6 11Z" /><circle cx="12" cy="10" r="2" /></svg></button>
              </article>
            ))
          )}
        </section>

        {statusMessage && <p className="mt-6 p-3 bg-green-50 text-green-700 rounded-xl text-sm">{statusMessage}</p>}
        {errorMessage && <p className="mt-6 p-3 bg-red-50 text-red-700 rounded-xl text-sm">{errorMessage}</p>}
      </section>

      {mapPreviewPost && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/45 px-4">
          <div className="w-full max-w-3xl rounded-2xl bg-white p-5 shadow-xl">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-xl font-bold text-[#1b4332]">Location Map</h3>
              <button onClick={() => setMapPreviewPost(null)} className="rounded-lg border border-[#1d3557]/20 px-3 py-1 text-sm font-semibold text-[#1d3557]">Close</button>
            </div>
            <LeaseFeedMap
              locationName={mapPreviewPost.land_location_name ?? mapPreviewPost.location_name ?? ""}
              polygonGeoJson={mapPreviewPost.land_polygon_geojson ?? mapPreviewPost.polygon_geojson ?? ""}
              centerLat={mapPreviewPost.land_center_lat ?? mapPreviewPost.center_lat ?? null}
              centerLng={mapPreviewPost.land_center_lng ?? mapPreviewPost.center_lng ?? null}
            />
          </div>
        </div>
      )}

      {applyPost && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/45 px-4">
          <div className="w-full max-w-xl rounded-2xl bg-white p-6 shadow-xl">
            <h3 className="text-xl font-bold text-[#1b4332]">Apply for Lease</h3>
            <form className="mt-4 grid gap-3" onSubmit={handleApply}>
              <label className="flex flex-col gap-1 text-sm font-medium">Name<input value={applicantName} onChange={e => setApplicantName(e.target.value)} className="rounded-xl border border-gray-200 px-4 py-3" required /></label>
              <label className="flex flex-col gap-1 text-sm font-medium">Phone<input value={applicantPhone} onChange={e => setApplicantPhone(e.target.value)} className="rounded-xl border border-gray-200 px-4 py-3" required /></label>
              <label className="flex flex-col gap-1 text-sm font-medium">Email<input type="email" value={applicantEmail} onChange={e => setApplicantEmail(e.target.value)} className="rounded-xl border border-gray-200 px-4 py-3" required /></label>
              <label className="flex flex-col gap-1 text-sm font-medium">Message<textarea value={applicationMessage} onChange={e => setApplicationMessage(e.target.value)} className="rounded-xl border border-gray-200 px-4 py-3 min-h-[100px]" required /></label>
              <div className="flex gap-2">
                <button type="submit" disabled={isApplying} className="rounded-xl bg-[#2d6a4f] px-6 py-2 text-white font-bold">{isApplying ? "Submitting..." : "Submit"}</button>
                <button type="button" onClick={closeApplyModal} className="rounded-xl border border-gray-200 px-6 py-2">Cancel</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {inquiryPost && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/45 px-4">
          <div className="w-full max-w-xl rounded-2xl bg-white p-6 shadow-xl">
            <h3 className="text-xl font-bold text-[#1b4332]">Inquire to Buy Land</h3>
            <p className="mt-1 text-sm text-[#52796f]">{inquiryPost.land_location_name}</p>
            <form className="mt-4 grid gap-3" onSubmit={handleInquirySubmit}>
              <label className="flex flex-col gap-1 text-sm font-medium">Name<input value={applicantName} onChange={e => setApplicantName(e.target.value)} className="rounded-xl border border-gray-200 px-4 py-3" required /></label>
              <label className="flex flex-col gap-1 text-sm font-medium">Phone<input value={applicantPhone} onChange={e => setApplicantPhone(e.target.value)} className="rounded-xl border border-gray-200 px-4 py-3" required /></label>
              <label className="flex flex-col gap-1 text-sm font-medium">Email<input type="email" value={applicantEmail} onChange={e => setApplicantEmail(e.target.value)} className="rounded-xl border border-gray-200 px-4 py-3" required /></label>
              <label className="flex flex-col gap-1 text-sm font-medium">Offered Price (₹)<input type="number" value={offeredPrice} onChange={e => setOfferedPrice(e.target.value)} className="rounded-xl border border-gray-200 px-4 py-3" placeholder={`Listed Price: ${formatCurrencyWithSymbol(inquiryPost.price)}`} /></label>
              <label className="flex flex-col gap-1 text-sm font-medium">Message<textarea value={applicationMessage} onChange={e => setApplicationMessage(e.target.value)} className="rounded-xl border border-gray-200 px-4 py-3 min-h-[100px]" required /></label>
              <div className="flex gap-2">
                <button type="submit" disabled={isSubmittingInquiry} className="rounded-xl bg-blue-600 px-6 py-2 text-white font-bold">{isSubmittingInquiry ? "Submitting..." : "Send Inquiry"}</button>
                <button type="button" onClick={closeInquiryModal} className="rounded-xl border border-gray-200 px-6 py-2">Cancel</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </main>
  );
}
