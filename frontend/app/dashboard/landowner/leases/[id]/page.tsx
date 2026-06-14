"use client";

import axios from "axios";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { API_BASE_URL, parseApiError } from "@/lib/auth";
import { getDefaultDashboardRoute, hasRole, readAuthUser, type AuthUser } from "@/lib/session";

type LeaseDetails = {
  application: {
    id: number;
    lease_post_id: number;
    farmer_user_id: number;
    applicant_name: string;
    applicant_phone: string;
    applicant_email: string;
    message: string;
    offered_price_per_year: number | null;
    assigned_acreage: number | null;
    status: string;
    reviewed_at: string | null;
    created_at: string;
    updated_at: string;
  };
  post: {
    id: number;
    yield_details: string;
    crops_per_year: number;
    requirement_details: string;
    price_per_year: number | null;
    description: string | null;
    status: string;
  };
  land: {
    id: number;
    location_name: string;
    acreage: number;
    crop_type: string;
  };
  farmer: {
    id: number;
    name: string;
    email: string;
    phone: string;
  };
  owner: {
    id: number;
    name: string;
    email: string;
    phone: string;
  };
};

export default function LeaseDetailPage() {
  const params = useParams();
  const router = useRouter();
  const [user, setUser] = useState<AuthUser | null>(null);
  const [isHydrated, setIsHydrated] = useState(false);
  const [details, setDetails] = useState<LeaseDetails | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isWithdrawing, setIsWithdrawing] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  useEffect(() => {
    setUser(readAuthUser());
    setIsHydrated(true);
  }, []);

  useEffect(() => {
    if (!isHydrated) return;
    if (!user) {
      router.replace("/login");
      return;
    }
    if (!hasRole(user, "landowner")) {
      router.replace(getDefaultDashboardRoute(user.roles));
      return;
    }

    const loadDetails = async () => {
      try {
        const res = await axios.get(`${API_BASE_URL}/lease-applications/${params.id}`);
        setDetails(res.data);
      } catch (err) {
        setErrorMessage(parseApiError(err).message);
      } finally {
        setIsLoading(false);
      }
    };

    void loadDetails();
  }, [isHydrated, params.id, router, user]);

  const handleWithdraw = async () => {
    if (!user || !details || !window.confirm("Are you sure you want to initiate withdrawal/termination of this agreement? This will require farmer acceptance.")) return;
    
    setIsWithdrawing(true);
    setErrorMessage("");
    try {
      await axios.post(`${API_BASE_URL}/lease-posts/applications/${details.application.id}/initiate-withdrawal`, null, {
        params: { user_id: user.id }
      });
      setSuccessMessage("Withdrawal initiated. The farmer must now accept to finalize the disconnection.");
      // Refresh details
      const res = await axios.get(`${API_BASE_URL}/lease-applications/${params.id}`);
      setDetails(res.data);
    } catch (err) {
      setErrorMessage(parseApiError(err).message);
    } finally {
      setIsWithdrawing(false);
    }
  };

  if (!isHydrated || isLoading) {
    return <div className="p-8">Loading lease details...</div>;
  }

  if (!details) {
    return <div className="p-8 text-red-600">Error: {errorMessage || "Lease not found."}</div>;
  }

  const { application, post, land, farmer } = details;

  return (
    <main className="min-h-screen bg-[#f8fafc] px-4 py-10 sm:px-8">
      <div className="mx-auto max-w-4xl">
        <div className="mb-6 flex items-center justify-between">
          <Link href="/dashboard/landowner/leases" className="text-sm font-semibold text-[#2d6a4f] hover:underline">
            &larr; Back to Leases
          </Link>
          <div className="flex gap-2">
            <span className={`rounded-full px-3 py-1 text-xs font-bold uppercase ${
              application.status === 'accepted' ? 'bg-green-100 text-green-700' : 
              application.status === 'pending_termination' ? 'bg-orange-100 text-orange-700' :
              application.status === 'terminated' ? 'bg-red-100 text-red-700' : 'bg-blue-100 text-blue-700'
            }`}>
              {application.status.replace('_', ' ')}
            </span>
          </div>
        </div>

        {successMessage && <div className="mb-6 rounded-xl bg-green-50 p-4 text-sm text-green-700 border border-green-200">{successMessage}</div>}
        {errorMessage && <div className="mb-6 rounded-xl bg-red-50 p-4 text-sm text-red-700 border border-red-200">{errorMessage}</div>}

        <div className="grid gap-6 md:grid-cols-3">
          <section className="md:col-span-2 space-y-6">
            <div className="rounded-2xl bg-white p-6 shadow-sm border border-slate-200">
              <h1 className="text-2xl font-bold text-slate-900">{land.location_name}</h1>
              <p className="text-slate-500 mt-1">{land.acreage} acres • {land.crop_type}</p>
              
              <div className="mt-6 grid grid-cols-2 gap-4 border-t pt-6">
                <div>
                  <p className="text-xs font-bold text-slate-400 uppercase tracking-wider">Assigned Acreage</p>
                  <p className="text-lg font-semibold text-slate-800">{application.assigned_acreage} acres</p>
                </div>
                <div>
                  <p className="text-xs font-bold text-slate-400 uppercase tracking-wider">Price per Year</p>
                  <p className="text-lg font-semibold text-slate-800">₹{application.offered_price_per_year?.toLocaleString() ?? 'N/A'}</p>
                </div>
              </div>
            </div>

            <div className="rounded-2xl bg-white p-6 shadow-sm border border-slate-200">
              <h2 className="text-lg font-bold text-slate-900 mb-4">Lease Details</h2>
              <div className="space-y-4 text-sm">
                <div>
                  <p className="font-semibold text-slate-700">Yield Details</p>
                  <p className="text-slate-600">{post.yield_details}</p>
                </div>
                <div>
                  <p className="font-semibold text-slate-700">Crops per Year</p>
                  <p className="text-slate-600">{post.crops_per_year}</p>
                </div>
                <div>
                  <p className="font-semibold text-slate-700">Requirements</p>
                  <p className="text-slate-600">{post.requirement_details}</p>
                </div>
              </div>
            </div>

            <div className="rounded-2xl bg-white p-6 shadow-sm border border-slate-200">
              <h2 className="text-lg font-bold text-slate-900 mb-4">Farmer Information</h2>
              <div className="flex items-center gap-4">
                <div className="h-12 w-12 rounded-full bg-slate-100 flex items-center justify-center text-xl font-bold text-slate-400">
                  {farmer.name[0]}
                </div>
                <div>
                  <p className="font-bold text-slate-800">{farmer.name}</p>
                  <p className="text-xs text-slate-500">{farmer.email} • {farmer.phone}</p>
                </div>
              </div>
            </div>
          </section>

          <section className="space-y-6">
            <div className="rounded-2xl bg-white p-6 shadow-sm border border-slate-200">
              <h2 className="text-lg font-bold text-slate-900 mb-4">Actions</h2>
              <div className="grid gap-3">
                <a 
                  href={`${API_BASE_URL}/lease-posts/user/${user?.id}/current-leases/${application.id}/agreement`} 
                  target="_blank" 
                  className="flex items-center justify-center rounded-xl border border-slate-200 px-4 py-3 text-sm font-bold text-slate-700 hover:bg-slate-50 transition"
                >
                  Download Agreement
                </a>
                
                {application.status === 'accepted' && (
                  <button 
                    onClick={handleWithdraw}
                    disabled={isWithdrawing}
                    className="flex items-center justify-center rounded-xl bg-red-50 px-4 py-3 text-sm font-bold text-red-600 hover:bg-red-100 transition border border-red-100"
                  >
                    {isWithdrawing ? "Processing..." : "Withdraw Agreement"}
                  </button>
                )}

                {application.status === 'pending_termination' && (
                  <div className="rounded-xl bg-orange-50 p-4 border border-orange-100 text-xs text-orange-800">
                    <p className="font-bold mb-1">Pending Termination</p>
                    Waiting for farmer to accept the withdrawal request.
                  </div>
                )}

                {application.status === 'terminated' && (
                  <div className="rounded-xl bg-slate-100 p-4 border border-slate-200 text-xs text-slate-600">
                    <p className="font-bold mb-1">Agreement Terminated</p>
                    This agreement has been closed and the farmer is disconnected.
                  </div>
                )}
              </div>
            </div>
          </section>
        </div>
      </div>
    </main>
  );
}
