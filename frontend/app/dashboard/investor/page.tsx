"use client";

import axios from "axios";
import dynamic from "next/dynamic";
import { useRouter, useSearchParams } from "next/navigation";
import { FormEvent, useEffect, useState } from "react";

import { API_BASE_URL, parseApiError } from "@/lib/auth";
import { getDefaultDashboardRoute, hasRole, readAuthUser, type AuthUser } from "@/lib/session";

type LandFeedPost = {
  id: number;
  land_id: number;
  location_name: string;
  acreage: number;
  crop_type: string;
  polygon_geojson: string;
  center_lat: number | null;
  center_lng: number | null;
  price: number;
  description: string | null;
  owner_name: string;
  distance_km: number | null;
  land_historical_roi: number;
};

type SortBy = "recent" | "acres_desc" | "acres_asc" | "price_desc" | "price_asc" | "distance";

const LeaseFeedMap = dynamic(() => import("@/components/lease/LeaseFeedMap"), {
  ssr: false,
  loading: () => (
    <div className="flex h-[360px] items-center justify-center rounded-xl border border-[#1d3557]/15 bg-[#f8fbf5] text-sm text-[#52796f]">
      Loading map...
    </div>
  ),
});

export default function InvestorDashboardPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [user, setUser] = useState<AuthUser | null>(null);
  const [isHydrated, setIsHydrated] = useState(false);
  const [searchLocation, setSearchLocation] = useState("");
  const [sortBy, setSortBy] = useState<SortBy>("recent");
  const [referenceCoords, setReferenceCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [isFetchingLocation, setIsFetchingLocation] = useState(false);
  const [posts, setPosts] = useState<LandFeedPost[]>([]);
  const [isLoadingPosts, setIsLoadingPosts] = useState(false);
  const [statusMessage, setStatusMessage] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const [mapPreviewPost, setMapPreviewPost] = useState<LandFeedPost | null>(null);

  // Inquiry States
  const [inquiryPost, setInquiryPost] = useState<LandFeedPost | null>(null);
  const [applicantName, setApplicantName] = useState("");
  const [applicantPhone, setApplicantPhone] = useState("");
  const [applicantEmail, setApplicantEmail] = useState("");
  const [applicationMessage, setApplicationMessage] = useState("");
  const [offeredPrice, setOfferedPrice] = useState("");
  const [isSubmittingInquiry, setIsSubmittingInquiry] = useState(false);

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

  const loadFeed = async (options?: { keepMessage?: boolean }) => {
    if (!user) return;

    if (sortBy === "distance" && referenceCoords === null) {
      setErrorMessage("Please click 'Use My Location' before sorting by distance.");
      return;
    }

    if (!options?.keepMessage) {
      setStatusMessage("");
      setErrorMessage("");
    }

    setIsLoadingPosts(true);
    try {
      const response = await axios.get(`${API_BASE_URL}/land-posts/feed`, {
        params: {
          user_id: user.id,
          search_location: searchLocation.trim() || undefined,
          sort_by: sortBy,
          reference_lat: referenceCoords?.lat,
          reference_lng: referenceCoords?.lng,
        },
      });
      setPosts(response.data.posts);
    } catch (error) {
      setErrorMessage(parseApiError(error).message);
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
    if (!hasRole(user, "investor")) {
      router.replace(getDefaultDashboardRoute(user.roles));
      return;
    }
    void loadFeed({ keepMessage: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isHydrated, sortBy, user, referenceCoords]);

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
        setStatusMessage("Location captured.");
        setErrorMessage("");
        setIsFetchingLocation(false);
      },
      () => {
        setErrorMessage("Unable to fetch your location.");
        setIsFetchingLocation(false);
      }
    );
  };

  const closeInquiryModal = () => {
    setInquiryPost(null);
    setApplicationMessage("");
    setOfferedPrice("");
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

  if (!isHydrated || !user) return null;

  return (
    <main className="min-h-screen bg-[radial-gradient(circle_at_top,#f4fbee_0%,#e8f3ec_38%,#dbe9f7_100%)] px-4 py-8 sm:px-8">
      <section className="mx-auto max-w-7xl py-2 md:py-4">
        <div className="border-b border-[#2f3e46]/15 pb-4">
          <p className="text-sm font-semibold uppercase tracking-[0.2em] text-[#52796f]">Investor Dashboard</p>
          <h1 className="text-3xl font-bold text-[#1b4332]">Land Marketplace</h1>
          <p className="mt-2 text-sm text-[#52796f]">Explore high-ROI agricultural land opportunities for your portfolio.</p>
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
            {isLoadingPosts ? "Searching..." : "Search"}
          </button>
        </form>

        <section className="mt-6 grid gap-4">
          {isLoadingPosts ? <p className="text-sm text-[#52796f]">Loading feed...</p> : posts.length === 0 ? <p className="text-sm text-[#52796f]">No listings found.</p> : (
            posts.map((post) => (
              <article key={post.id} className="relative overflow-hidden rounded-2xl border border-[#1d3557]/15 bg-white p-5 shadow-sm">
                <span className="absolute top-0 left-0 bg-blue-600 text-white text-[10px] font-bold px-3 py-1 rounded-br-lg uppercase tracking-wider">For Sale</span>
                <div className="grid gap-3 md:grid-cols-2 mt-2">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#52796f]">{post.location_name}</p>
                    <h3 className="mt-1 text-xl font-bold text-[#1b4332]">{post.acreage} acres | {post.crop_type}</h3>
                  </div>
                  <div>
                    <p className="text-sm text-[#354f52]">Owner: {post.owner_name}</p>
                  </div>
                </div>

                <div className="mt-4 grid gap-2 text-sm text-[#354f52]">
                  <p className="text-lg font-bold text-[#1d3557]">Price: ₹{new Intl.NumberFormat("en-IN").format(post.price)}</p>
                  <p className="text-xs font-bold text-blue-600 uppercase tracking-wider">Historical Land ROI: {post.land_historical_roi.toFixed(1)}%</p>
                  {post.distance_km !== null && <p>Distance: {post.distance_km} km</p>}
                  {post.description && <p>Description: {post.description}</p>}
                </div>

                <div className="mt-4 flex gap-2">
                  <button onClick={() => {
                    setInquiryPost(post);
                    setApplicationMessage(`I am interested in buying this land. Please share next steps for ${post.location_name}.`);
                    setOfferedPrice(String(post.price));
                  }} className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white">Inquire to Buy</button>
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
            <LeaseFeedMap locationName={mapPreviewPost.location_name} polygonGeoJson={mapPreviewPost.polygon_geojson} centerLat={mapPreviewPost.center_lat} centerLng={mapPreviewPost.center_lng} />
          </div>
        </div>
      )}

      {inquiryPost && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/45 px-4">
          <div className="w-full max-w-xl rounded-2xl bg-white p-6 shadow-xl">
            <h3 className="text-xl font-bold text-[#1b4332]">Inquire to Buy Land</h3>
            <p className="mt-1 text-sm text-[#52796f]">{inquiryPost.location_name}</p>
            <form className="mt-4 grid gap-3" onSubmit={handleInquirySubmit}>
              <label className="flex flex-col gap-1 text-sm font-medium">Name<input value={applicantName} onChange={e => setApplicantName(e.target.value)} className="rounded-xl border border-gray-200 px-4 py-3" required /></label>
              <label className="flex flex-col gap-1 text-sm font-medium">Phone<input value={applicantPhone} onChange={e => setApplicantPhone(e.target.value)} className="rounded-xl border border-gray-200 px-4 py-3" required /></label>
              <label className="flex flex-col gap-1 text-sm font-medium">Email<input type="email" value={applicantEmail} onChange={e => setApplicantEmail(e.target.value)} className="rounded-xl border border-gray-200 px-4 py-3" required /></label>
              <label className="flex flex-col gap-1 text-sm font-medium">Offered Price (₹)<input type="number" value={offeredPrice} onChange={e => setOfferedPrice(e.target.value)} className="rounded-xl border border-gray-200 px-4 py-3" placeholder={`Listed Price: ₹${new Intl.NumberFormat("en-IN").format(inquiryPost.price)}`} /></label>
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
