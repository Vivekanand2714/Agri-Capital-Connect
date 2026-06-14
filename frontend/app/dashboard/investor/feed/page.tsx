"use client";

import axios from "axios";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { API_BASE_URL, parseApiError } from "@/lib/auth";
import { readAuthUser, hasRole, type AuthUser } from "@/lib/session";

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
  price_per_year: number | null;
  remaining_acreage: number;
  landowner_name: string;
  land_historical_roi: number;
  landowner_historical_roi: number;
};

const LeaseFeedMap = dynamic(() => import("@/components/lease/LeaseFeedMap"), {
  ssr: false,
  loading: () => <div className="h-64 bg-gray-100 animate-pulse rounded-xl" />
});

export default function InvestorFeedPage() {
  const router = useRouter();
  const [user, setUser] = useState<AuthUser | null>(null);
  const [isHydrated, setIsHydrated] = useState(false);
  const [posts, setPosts] = useState<LeaseFeedPost[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [mapPreviewPost, setMapPreviewPost] = useState<LeaseFeedPost | null>(null);

  useEffect(() => {
    setUser(readAuthUser());
    setIsHydrated(true);
  }, []);

  const loadFeed = async () => {
    if (!user) return;
    setIsLoading(true);
    try {
      const res = await axios.get(`${API_BASE_URL}/lease-posts/feed`, {
        params: { farmer_user_id: user.id }
      });
      setPosts(res.data.posts);
    } catch (err) {
      console.error(parseApiError(err));
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (isHydrated && user) {
      void loadFeed();
    }
  }, [isHydrated, user]);

  if (!isHydrated || !user) return null;

  return (
    <main className="min-h-screen bg-[radial-gradient(circle_at_top,#f4faef_0%,#e5f1ea_35%,#d8e8f6_100%)] px-4 py-8 sm:px-8">
      <section className="mx-auto max-w-7xl">
        <div className="mb-8 border-b border-[#2f3e46]/15 pb-4 flex justify-between items-end">
          <div>
            <p className="text-sm font-semibold uppercase tracking-[0.2em] text-[#52796f]">Investment</p>
            <h1 className="text-3xl font-bold text-[#1b4332]">Land ROI Feed</h1>
            <p className="mt-2 text-[#354f52]">Analyze historical land performance and ROI potential.</p>
          </div>
          <Link href="/dashboard/investor" className="rounded-lg border border-[#1d3557]/20 px-4 py-2 text-sm font-semibold text-[#1d3557]">
            Back
          </Link>
        </div>

        {isLoading ? <p>Loading opportunities...</p> : (
          <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            {posts.map(post => (
              <article key={post.id} className="bg-white rounded-2xl p-5 shadow-sm border border-[#1d3557]/10 flex flex-col">
                <div className="flex justify-between items-start mb-3">
                  <h3 className="font-bold text-[#1b4332] leading-tight">{post.land_location_name}</h3>
                  <button onClick={() => setMapPreviewPost(post)} className="p-2 rounded-full bg-gray-50 text-[#1d3557]">
                    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2"><path d="M12 21s6-5.5 6-11a6 6 0 1 0-12 0c0 5.5 6 11 6 11Z" /><circle cx="12" cy="10" r="2" /></svg>
                  </button>
                </div>
                
                <div className="space-y-2 text-sm text-[#52796f] flex-1">
                  <p>{post.land_acreage} acres • {post.land_crop_type}</p>
                  <p>Owner: {post.landowner_name}</p>
                  <div className="mt-4 p-3 rounded-xl bg-blue-50 border border-blue-100">
                    <p className="text-[10px] font-bold uppercase text-blue-600">Historical Land ROI</p>
                    <p className="text-2xl font-black text-blue-900">{post.land_historical_roi.toFixed(1)}%</p>
                  </div>
                </div>

                <Link href={`/dashboard/farmer?tab=find_leases`} className="mt-4 block text-center rounded-xl bg-[#1b4332] py-2.5 text-sm font-bold text-white">
                  View Lease Details
                </Link>
              </article>
            ))}
          </div>
        )}
      </section>

      {mapPreviewPost && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/45 px-4">
          <div className="w-full max-w-3xl rounded-2xl bg-white p-5 shadow-xl">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-xl font-bold text-[#1b4332]">Location Map</h3>
              <button onClick={() => setMapPreviewPost(null)} className="rounded-lg border border-[#1d3557]/20 px-3 py-1 text-sm font-semibold text-[#1d3557]">Close</button>
            </div>
            <LeaseFeedMap
              locationName={mapPreviewPost.land_location_name}
              polygonGeoJson={mapPreviewPost.land_polygon_geojson}
              centerLat={mapPreviewPost.land_center_lat}
              centerLng={mapPreviewPost.land_center_lng}
            />
          </div>
        </div>
      )}
    </main>
  );
}
