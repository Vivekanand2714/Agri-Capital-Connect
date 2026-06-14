"use client";

import axios from "axios";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, FormEvent } from "react";

import { API_BASE_URL, parseApiError } from "@/lib/auth";
import { getDefaultDashboardRoute, hasRole, readAuthUser, type AuthUser } from "@/lib/session";

type LandRecord = {
  id: number;
  location_name: string;
  acreage: number;
  crop_type: string;
  other_crop: string | null;
  verification_status: string;
  updated_at: string | null;
};

type LandPostRecord = {
  id: number;
  land_id: number;
  location_name: string;
  acreage: number;
  crop_type: string;
  price: number;
  description: string | null;
  status: string;
  inquiry_count: number;
  created_at: string;
};

type LeasePostRecord = {
  id: number;
  land_id: number;
  land_location_name: string;
  land_acreage: number;
  land_crop_type: string;
  price_per_year: number | null;
  status: string;
  submitted_applications: number;
  accepted_applications: number;
  created_at: string;
};

type LeaseApplication = {
  id: number;
  land_location: string;
  applicant_name: string;
  applicant_phone: string;
  applicant_email: string;
  message: string;
  offered_price_per_year: number | null;
  status: string;
  created_at: string;
};

type LandInquiry = {
  id: number;
  land_location: string;
  applicant_name: string;
  applicant_phone: string;
  applicant_email: string;
  message: string;
  offered_price: number | null;
  status: string;
  created_at: string;
};

export default function ProfilePage() {
  const router = useRouter();
  const [user, setUser] = useState<AuthUser | null>(null);
  const [isHydrated, setIsHydrated] = useState(false);

  const [lands, setLands] = useState<LandRecord[]>([]);
  const [salePosts, setSalePosts] = useState<LandPostRecord[]>([]);
  const [leasePosts, setLeasePosts] = useState<LeasePostRecord[]>([]);
  
  const [isLoadingLands, setIsLoadingLands] = useState(false);
  const [isLoadingPosts, setIsLoadingPosts] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [statusMessage, setStatusMessage] = useState("");

  const [sellLand, setSellLand] = useState<LandRecord | null>(null);
  const [sellPrice, setSellPrice] = useState("");
  const [sellDescription, setSellDescription] = useState("");
  const [isSubmittingSell, setIsSubmittingSell] = useState(false);
  const [editingSalePost, setEditingSalePost] = useState<LandPostRecord | null>(null);

  useEffect(() => {
    const authUser = readAuthUser();
    setUser(authUser);
    setIsHydrated(true);
  }, []);

  const fetchLands = async () => {
    if (!user) return;
    setIsLoadingLands(true);
    try {
      const response = await axios.get(`${API_BASE_URL}/lands/user/${user.id}`);
      setLands(response.data.lands);
    } catch (error) {
      setErrorMessage(parseApiError(error).message);
    } finally {
      setIsLoadingLands(false);
    }
  };

  const fetchPosts = async () => {
    if (!user) return;
    setIsLoadingPosts(true);
    try {
      const [saleRes, leaseRes] = await Promise.all([
        axios.get(`${API_BASE_URL}/land-posts/user/${user.id}`),
        axios.get(`${API_BASE_URL}/lease-posts/user/${user.id}`)
      ]);
      setSalePosts(saleRes.data.posts);
      setLeasePosts(leaseRes.data.posts);
    } catch (error) {
      console.error("Failed to fetch posts", error);
    } finally {
      setIsLoadingPosts(false);
    }
  };

  useEffect(() => {
    if (isHydrated && user && hasRole(user, "landowner")) {
      void fetchLands();
      void fetchPosts();
    }
  }, [isHydrated, user]);

  const handleSellSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!user || (!sellLand && !editingSalePost)) return;
    setIsSubmittingSell(true);
    try {
      if (editingSalePost) {
        await axios.put(`${API_BASE_URL}/land-posts/${editingSalePost.id}`, {
          user_id: user.id,
          land_id: editingSalePost.land_id,
          price: Number(sellPrice),
          description: sellDescription
        });
        setStatusMessage("Sale listing updated successfully.");
      } else if (sellLand) {
        await axios.post(`${API_BASE_URL}/land-posts/`, {
          user_id: user.id,
          land_id: sellLand.id,
          price: Number(sellPrice),
          description: sellDescription
        });
        setStatusMessage("Land listed for sale successfully.");
      }
      setSellLand(null);
      setEditingSalePost(null);
      setSellPrice("");
      setSellDescription("");
      void fetchPosts();
    } catch (err) {
      setErrorMessage(parseApiError(err).message);
    } finally {
      setIsSubmittingSell(false);
    }
  };

  const expireSalePost = async (postId: number) => {
    if (!user || !window.confirm("Are you sure you want to remove this sale listing?")) return;
    try {
      await axios.delete(`${API_BASE_URL}/land-posts/${postId}`, { params: { user_id: user.id } });
      setStatusMessage("Sale listing removed.");
      void fetchPosts();
    } catch (err) {
      setErrorMessage(parseApiError(err).message);
    }
  };

  const expireLeasePost = async (postId: number) => {
    if (!user || !window.confirm("Are you sure you want to expire this lease post?")) return;
    try {
      await axios.delete(`${API_BASE_URL}/lease-posts/${postId}`, { params: { user_id: user.id } });
      setStatusMessage("Lease post expired.");
      void fetchPosts();
    } catch (err) {
      setErrorMessage(parseApiError(err).message);
    }
  };

  if (!isHydrated || !user) return <div className="p-10">Loading...</div>;

  return (
    <main className="min-h-screen bg-[radial-gradient(circle_at_top,#f4fbee_0%,#e8f3ec_38%,#dbe9f7_100%)] px-4 py-8 sm:px-8">
      <section className="mx-auto max-w-7xl">
        <div className="mb-8 border-b border-[#2f3e46]/15 pb-4">
          <p className="text-sm font-semibold uppercase tracking-[0.2em] text-[#52796f]">Landowner</p>
          <h1 className="text-3xl font-bold text-[#1b4332]">Profile & Management</h1>
          <div className="mt-4 flex gap-2">
            <Link href="/profile/land-actions?action=add" className="rounded-lg bg-[#2d6a4f] px-4 py-2 text-sm font-bold text-white">Add Land</Link>
            <Link href={getDefaultDashboardRoute(user.roles)} className="rounded-lg border border-[#1d3557]/20 px-4 py-2 text-sm font-bold text-[#1d3557]">Go to Dashboard</Link>
          </div>
        </div>

        {statusMessage && <p className="mb-6 p-4 bg-green-50 text-green-700 rounded-xl text-sm border border-green-100">{statusMessage}</p>}
        {errorMessage && <p className="mb-6 p-4 bg-red-50 text-red-700 rounded-xl text-sm border border-red-100">{errorMessage}</p>}

        <div className="space-y-12">
          {/* Sale Posts Section */}
          <section>
            <div className="flex items-center justify-between mb-6">
              <h2 className="text-2xl font-bold text-[#1b4332]">My Sale Listings</h2>
              <span className="bg-[#e76f51]/10 text-[#e76f51] px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider">Sell Side</span>
            </div>
            {isLoadingPosts ? <p>Loading...</p> : salePosts.length === 0 ? <p className="text-[#52796f] text-sm italic">No lands listed for sale.</p> : (
              <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                {salePosts.map(post => (
                  <article key={post.id} className="bg-white rounded-2xl p-5 shadow-sm border border-[#1d3557]/10">
                    <h3 className="font-bold text-[#1b4332]">{post.location_name}</h3>
                    <p className="text-xs text-[#52796f] mb-3">{post.acreage} acres | {post.crop_type}</p>
                    <p className="text-lg font-black text-[#1d3557]">₹{new Intl.NumberFormat("en-IN").format(post.price)}</p>
                    <div className="mt-4 flex flex-wrap gap-2">
                      <button onClick={() => {
                        setEditingSalePost(post);
                        setSellPrice(String(post.price));
                        setSellDescription(post.description || "");
                      }} className="flex-1 bg-[#1d3557] text-white py-2 rounded-lg text-xs font-bold">Update</button>
                      <button onClick={() => expireSalePost(post.id)} className="flex-1 border border-red-200 text-red-600 py-2 rounded-lg text-xs font-bold">Mark Expired</button>
                    </div>
                    <Link href={`/dashboard/landowner/inquiries?postId=${post.id}`} className="mt-3 block text-center bg-gray-50 text-[#1d3557] py-2 rounded-lg text-xs font-bold border border-gray-100">
                      View Inquiries ({post.inquiry_count})
                    </Link>
                  </article>
                ))}
              </div>
            )}
          </section>

          {/* Lease Posts Section */}
          <section>
            <div className="flex items-center justify-between mb-6">
              <h2 className="text-2xl font-bold text-[#1b4332]">My Lease Listings</h2>
              <span className="bg-[#2a9d8f]/10 text-[#2a9d8f] px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider">Lease Side</span>
            </div>
            {isLoadingPosts ? <p>Loading...</p> : leasePosts.length === 0 ? <p className="text-[#52796f] text-sm italic">No active lease posts.</p> : (
              <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                {leasePosts.map(post => (
                  <article key={post.id} className="bg-white rounded-2xl p-5 shadow-sm border border-[#1d3557]/10">
                    <h3 className="font-bold text-[#1b4332]">{post.land_location_name}</h3>
                    <p className="text-xs text-[#52796f] mb-3">{post.land_acreage} acres | {post.land_crop_type}</p>
                    <p className="text-lg font-black text-[#2d6a4f]">₹{new Intl.NumberFormat("en-IN").format(post.price_per_year || 0)}/yr</p>
                    <div className="mt-4 flex flex-wrap gap-2">
                      <Link href={`/dashboard/landowner/leases/post?landId=${post.land_id}`} className="flex-1 bg-[#1d3557] text-white py-2 text-center rounded-lg text-xs font-bold">Update</Link>
                      <button onClick={() => expireLeasePost(post.id)} className="flex-1 border border-red-200 text-red-600 py-2 rounded-lg text-xs font-bold">Mark Expired</button>
                    </div>
                    <Link href={`/dashboard/landowner/leases/applications/${post.id}`} className="mt-3 block text-center bg-gray-50 text-[#1d3557] py-2 rounded-lg text-xs font-bold border border-gray-100">
                      View Applications ({post.submitted_applications})
                    </Link>

                  </article>
                ))}
              </div>
            )}
          </section>

          {/* Lands Management Section */}
          <section className="pt-8 border-t border-gray-100">
            <h2 className="text-2xl font-bold text-[#1b4332] mb-6">Owned Lands Inventory</h2>
            {isLoadingLands ? <p>Loading...</p> : lands.length === 0 ? <p>No lands added yet.</p> : (
              <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                {lands.map(land => {
                  const hasSalePost = salePosts.some(p => p.land_id === land.id);
                  return (
                    <article key={land.id} className="bg-white rounded-2xl p-5 shadow-sm border border-[#1d3557]/10 flex flex-col">
                      <h3 className="font-bold text-[#1b4332]">{land.location_name}</h3>
                      <p className="text-xs text-[#52796f] mb-4">{land.acreage} acres | {land.crop_type}</p>
                      <div className="mt-auto flex flex-col gap-2">
                        <Link href={`/dashboard/landowner/leases/post?landId=${land.id}`} className="w-full bg-[#2d6a4f] text-white py-2 text-center rounded-lg text-xs font-bold">Post Lease</Link>
                        {hasSalePost ? (
                          <button onClick={() => {
                            const p = salePosts.find(x => x.land_id === land.id);
                            if (p) {
                              setEditingSalePost(p);
                              setSellPrice(String(p.price));
                              setSellDescription(p.description || "");
                            }
                          }} className="w-full bg-[#1d3557] text-white py-2 rounded-lg text-xs font-bold">Update Sale Post</button>
                        ) : (
                          <button onClick={() => setSellLand(land)} className="w-full bg-[#e76f51] text-white py-2 rounded-lg text-xs font-bold">Post for Sale</button>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      </section>

      {(sellLand || editingSalePost) && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/45 px-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <h3 className="text-xl font-bold text-[#1b4332]">{editingSalePost ? 'Update Sale Listing' : 'List Land for Sale'}</h3>
            <p className="text-sm text-[#52796f] mb-4">{editingSalePost ? editingSalePost.location_name : sellLand?.location_name}</p>
            <form onSubmit={handleSellSubmit} className="space-y-4">
              <label className="block text-sm font-medium">Sale Price (₹)
                <input type="number" value={sellPrice} onChange={e => setSellPrice(e.target.value)} className="w-full mt-1 rounded-xl border border-gray-200 p-3" required />
              </label>
              <label className="block text-sm font-medium">Description
                <textarea value={sellDescription} onChange={e => setSellDescription(e.target.value)} className="w-full mt-1 rounded-xl border border-gray-200 p-3 min-h-[100px]" />
              </label>
              <div className="flex gap-2">
                <button type="submit" disabled={isSubmittingSell} className={`flex-1 ${editingSalePost ? 'bg-[#1d3557]' : 'bg-[#e76f51]'} text-white px-6 py-2 rounded-xl font-bold`}>{isSubmittingSell ? 'Processing...' : (editingSalePost ? 'Update Listing' : 'Confirm Listing')}</button>
                <button type="button" onClick={() => { setSellLand(null); setEditingSalePost(null); }} className="flex-1 px-6 py-2 border border-gray-200 rounded-xl font-bold">Cancel</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </main>
  );
}
