"use client";

import axios from "axios";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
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

type LeasePostRecord = {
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
  submitted_applications?: number;
  accepted_applications?: number;
  created_at: string | null;
  updated_at: string | null;
};

type LeasePostsResponse = {
  posts: LeasePostRecord[];
};

type CurrentLeaseRecord = {
  application_id: number;
  post_id: number;
  land_id: number;
  land_location_name: string;
  land_acreage: number;
  land_crop_type: string;
  assigned_acreage: number | null;
  price_per_year: number | null;
  requirement_details: string;
  farmer_user_id: number;
  farmer_name: string;
  farmer_phone: string;
  farmer_email: string;
  applicant_message: string;
  offered_price_per_year: number | null;
  accepted_at: string | null;
  roi?: {
    total_expenses: number;
    total_revenue: number;
    net_profit: number;
    roi_score: number;
  };
};

type FinanceHistory = {
  expenses: any[];
  yields: any[];
  settlements: any[];
};

type CurrentLeasesResponse = {
  leases: CurrentLeaseRecord[];
};

type UpdateLeasePostResponse = {
  message: string;
  post: LeasePostRecord;
};

type DeleteLeasePostResponse = {
  message: string;
};

export default function LeasesPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [user, setUser] = useState<AuthUser | null>(null);
  const [isHydrated, setIsHydrated] = useState(false);

  const [lands, setLands] = useState<LandRecord[]>([]);
  const [posts, setPosts] = useState<LeasePostRecord[]>([]);
  const [currentLeases, setCurrentLeases] = useState<CurrentLeaseRecord[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [statusMessage, setStatusMessage] = useState("");
  const [errorMessage, setErrorMessage] = useState("");

  const [editingPost, setEditingPost] = useState<LeasePostRecord | null>(null);
  const [editLandId, setEditLandId] = useState("");
  const [editYieldDetails, setEditYieldDetails] = useState("");
  const [editCropsPerYear, setEditCropsPerYear] = useState("");
  const [editRequirementDetails, setEditRequirementDetails] = useState("");
  const [editPricePerYear, setEditPricePerYear] = useState("");
  const [editDescription, setEditDescription] = useState("");
  const [isUpdatingPost, setIsUpdatingPost] = useState(false);
  const [deletingPostId, setDeletingPostId] = useState<number | null>(null);
  const [landownerSharePct, setLandownerSharePct] = useState<Record<number, string>>({});
  const [proofFiles, setProofFiles] = useState<Record<number, File | null>>({});
  const [isSettling, setIsSettling] = useState<Record<number, boolean>>({});

  const [historyLease, setHistoryLease] = useState<CurrentLeaseRecord | null>(null);
  const [financeHistory, setFinanceHistory] = useState<FinanceHistory | null>(null);
  const [isLoadingHistory, setIsLoadingHistory] = useState(false);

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

    const loadData = async () => {
      setIsLoading(true);
      setErrorMessage("");
      try {
        const landIdFilter = searchParams.get("landId");
        const [landsResponse, postsResponse, currentLeasesResponse] = await Promise.all([
          axios.get<LandsResponse>(`${API_BASE_URL}/lands/user/${user.id}`),
          axios.get<LeasePostsResponse>(`${API_BASE_URL}/lease-posts/user/${user.id}`),
          axios.get<CurrentLeasesResponse>(`${API_BASE_URL}/lease-posts/user/${user.id}/current-leases`),
        ]);
        
        let fetchedLeases = currentLeasesResponse.data.leases;
        let fetchedPosts = postsResponse.data.posts;

        if (landIdFilter) {
          const targetLandId = Number(landIdFilter);
          fetchedLeases = fetchedLeases.filter(l => l.land_id === targetLandId);
          fetchedPosts = fetchedPosts.filter(p => p.land_id === targetLandId);
        }

        const leasesWithRoi = await Promise.all(
          fetchedLeases.map(async (lease) => {
            try {
              const roiRes = await axios.get(`${API_BASE_URL}/finance/lease/${lease.application_id}/roi`);
              return { ...lease, roi: roiRes.data };
            } catch {
              return lease;
            }
          })
        );

        setLands(landsResponse.data.lands);
        setPosts(fetchedPosts);
        setCurrentLeases(leasesWithRoi);
      } catch (error) {
        setErrorMessage(parseApiError(error).message);
      } finally {
        setIsLoading(false);
      }
    };

    void loadData();
  }, [isHydrated, router, user, searchParams]);

  const openEditModal = (post: LeasePostRecord) => {
    setEditingPost(post);
    setEditLandId(String(post.land_id));
    setEditYieldDetails(post.yield_details);
    setEditCropsPerYear(String(post.crops_per_year));
    setEditRequirementDetails(post.requirement_details);
    setEditPricePerYear(post.price_per_year === null ? "" : String(post.price_per_year));
    setEditDescription(post.description ?? "");
  };

  const closeEditModal = () => {
    setEditingPost(null);
  };

  const handleUpdatePost = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!user || !editingPost) return;
    setIsUpdatingPost(true);
    try {
      await axios.put(`${API_BASE_URL}/lease-posts/${editingPost.id}`, {
        user_id: user.id,
        land_id: Number(editLandId),
        yield_details: editYieldDetails,
        crops_per_year: Number(editCropsPerYear),
        requirement_details: editRequirementDetails,
        price_per_year: editPricePerYear.trim() ? Number(editPricePerYear) : undefined,
        description: editDescription,
      });
      router.refresh();
      closeEditModal();
    } catch (error) {
      setErrorMessage(parseApiError(error).message);
    } finally {
      setIsUpdatingPost(false);
    }
  };

  const handleDeletePost = async (postId: number) => {
    if (!user || !window.confirm("Delete this lease post?")) return;
    try {
      await axios.delete(`${API_BASE_URL}/lease-posts/${postId}`, { params: { user_id: user.id } });
      setPosts(prev => prev.filter(p => p.id !== postId));
    } catch (error) {
      setErrorMessage(parseApiError(error).message);
    }
  };

  const proposeSettlement = async (applicationId: number) => {
    if (!user) return;
    const share = landownerSharePct[applicationId] || "50";
    const proofFile = proofFiles[applicationId];

    setIsSettling(prev => ({ ...prev, [applicationId]: true }));
    try {
      const formData = new FormData();
      formData.append("user_id", String(user.id));
      formData.append("landowner_share_pct", share);
      if (proofFile) {
        formData.append("proof_file", proofFile);
      }

      await axios.post(`${API_BASE_URL}/finance/lease/${applicationId}/settle`, formData, {
        headers: { "Content-Type": "multipart/form-data" }
      });
      setStatusMessage("Settlement proposed.");
      setProofFiles(prev => ({ ...prev, [applicationId]: null }));
    } catch (err) {
      setErrorMessage(parseApiError(err).message);
    } finally {
      setIsSettling(prev => ({ ...prev, [applicationId]: false }));
    }
  };

  const loadHistory = async (lease: CurrentLeaseRecord) => {
    setHistoryLease(lease);
    setIsLoadingHistory(true);
    try {
      const res = await axios.get(`${API_BASE_URL}/finance/lease/${lease.application_id}/history`);
      setFinanceHistory(res.data);
    } catch (err) {
      setErrorMessage(parseApiError(err).message);
    } finally {
      setIsLoadingHistory(false);
    }
  };

  return (
    <main className="min-h-screen bg-[radial-gradient(circle_at_top,#f2faee_0%,#e7f2ed_38%,#dae9f7_100%)] px-4 py-8 sm:px-8">
      <section className="mx-auto max-w-7xl">
        <div className="mb-8 border-b border-[#2f3e46]/15 pb-4 flex justify-between items-end">
          <div>
            <p className="text-sm font-semibold uppercase tracking-[0.2em] text-[#52796f]">Landowner</p>
            <h1 className="text-3xl font-bold text-[#1b4332]">Current Leases</h1>
          </div>
          <Link href="/profile" className="rounded-lg border border-[#1d3557]/20 px-4 py-2 text-sm font-bold text-[#1d3557]">Back to Profile</Link>
        </div>

        {statusMessage && <p className="mb-4 p-3 bg-green-50 text-green-700 rounded-lg text-sm">{statusMessage}</p>}
        {errorMessage && <p className="mb-4 p-3 bg-red-50 text-red-700 rounded-lg text-sm">{errorMessage}</p>}

        <div className="grid gap-6">
          {currentLeases.map(lease => (
            <article key={lease.application_id} className="bg-white rounded-2xl p-6 shadow-sm border border-[#1d3557]/10">
              <div className="flex justify-between items-start mb-4">
                <div>
                  <h3 className="text-xl font-bold text-[#1b4332]">{lease.land_location_name}</h3>
                  <p className="text-sm text-[#52796f]">{lease.land_acreage} acres • Farmer: {lease.farmer_name}</p>
                </div>
                <div className="text-right">
                  <p className="text-xs font-bold text-[#52796f] uppercase">Net Profit</p>
                  <p className="text-xl font-black text-[#2d6a4f]">₹{lease.roi?.net_profit.toLocaleString() ?? '0'}</p>
                </div>
              </div>

              <div className="flex flex-wrap gap-3 mt-6 pt-4 border-t border-gray-50">
                <Link href={`/dashboard/landowner/leases/${lease.application_id}`} className="rounded-lg bg-[#264653] px-4 py-2 text-xs font-bold text-white">View Details</Link>
                <button onClick={() => loadHistory(lease)} className="rounded-lg bg-[#1b4332] px-4 py-2 text-xs font-bold text-white">Finance History</button>
                <a href={`${API_BASE_URL}/lease-posts/user/${user?.id}/current-leases/${lease.application_id}/agreement`} target="_blank" className="rounded-lg border border-[#1b4332] px-4 py-2 text-xs font-bold text-[#1b4332]">View Agreement</a>
                
                <div className="ml-auto flex items-center gap-2">
                  <div className="flex flex-col gap-1">
                    <input type="number" placeholder="Share %" value={landownerSharePct[lease.application_id] || "50"} onChange={e => setLandownerSharePct(prev => ({...prev, [lease.application_id]: e.target.value}))} className="w-20 rounded-lg border border-gray-200 px-3 py-2 text-xs" />
                    <label className="text-[10px] text-gray-500 font-semibold cursor-pointer bg-gray-100 px-2 py-1 rounded hover:bg-gray-200 text-center">
                      {proofFiles[lease.application_id] ? "File Selected" : "Attach Proof"}
                      <input type="file" className="hidden" accept=".pdf,.jpg,.jpeg,.png,.doc,.docx" onChange={e => setProofFiles(prev => ({...prev, [lease.application_id]: e.target.files?.[0] || null}))} />
                    </label>
                  </div>
                  <button onClick={() => proposeSettlement(lease.application_id)} disabled={isSettling[lease.application_id]} className="rounded-lg bg-[#2a9d8f] px-4 py-2 text-xs font-bold text-white h-full">Propose Settlement</button>
                </div>
              </div>
            </article>
          ))}
        </div>
      </section>

      {historyLease && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/45 px-4">
          <div className="w-full max-w-3xl max-h-[90vh] overflow-y-auto rounded-2xl bg-white p-6 shadow-xl">
            <div className="flex justify-between items-center mb-6">
              <h3 className="text-xl font-bold text-[#1b4332]">Finance History - {historyLease.land_location_name}</h3>
              <button onClick={() => setHistoryLease(null)} className="text-gray-400 hover:text-gray-600 font-bold text-xl">&times;</button>
            </div>
            {isLoadingHistory ? <p>Loading history...</p> : financeHistory && (
              <div className="space-y-8">
                <section>
                  <h4 className="font-bold text-[#1b4332] mb-3 border-b border-gray-100 pb-2">Expenses</h4>
                  <div className="grid gap-3">
                    {financeHistory.expenses.length === 0 ? <p className="text-sm text-gray-500">No expenses recorded.</p> : financeHistory.expenses.map(exp => (
                      <div key={exp.id} className="p-4 rounded-xl bg-gray-50 flex justify-between items-center">
                        <div>
                          <p className="font-bold text-sm">{exp.category}: ₹{exp.amount.toLocaleString()}</p>
                          <p className="text-xs text-gray-500">{exp.description}</p>
                          <p className="text-[10px] text-gray-400 mt-1">{new Date(exp.expense_date).toLocaleDateString()}</p>
                        </div>
                        <div className="text-right flex flex-col items-end gap-2">
                          <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full uppercase ${exp.status === 'landowner_verified' ? 'bg-green-100 text-green-700' : exp.status === 'system_verified' ? 'bg-blue-100 text-blue-700' : exp.status === 'sys_verified_owner_rejected' ? 'bg-orange-100 text-orange-700' : exp.status === 'rejected' ? 'bg-red-100 text-red-700' : 'bg-yellow-100 text-yellow-700'}`}>{exp.status.replace(/_/g, ' ')}</span>
                          {exp.bill_path && <a href={`${API_BASE_URL}/finance/bill?path=${encodeURIComponent(exp.bill_path)}`} target="_blank" className="text-[10px] text-blue-600 underline">View Bill</a>}
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
                <section>
                  <h4 className="font-bold text-[#1b4332] mb-3 border-b border-gray-100 pb-2">Yields</h4>
                  <div className="grid gap-3">
                    {financeHistory.yields.length === 0 ? <p className="text-sm text-gray-500">No yields recorded.</p> : financeHistory.yields.map(yld => (
                      <div key={yld.id} className="p-4 rounded-xl bg-gray-50 flex justify-between items-center">
                        <div>
                          <p className="font-bold text-sm">{yld.crop_name}: ₹{yld.total_revenue.toLocaleString()}</p>
                          <p className="text-xs text-gray-500">{yld.quantity} {yld.unit}</p>
                          <p className="text-[10px] text-gray-400 mt-1">{new Date(yld.sale_date).toLocaleDateString()}</p>
                        </div>
                        <div className="text-right flex flex-col items-end gap-2">
                          <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full uppercase ${yld.status === 'verified' ? 'bg-green-100 text-green-700' : 'bg-yellow-100 text-yellow-700'}`}>{yld.status}</span>
                          {yld.sale_bill_path && <a href={`${API_BASE_URL}/finance/bill?path=${encodeURIComponent(yld.sale_bill_path)}`} target="_blank" className="text-[10px] text-blue-600 underline">View Bill</a>}
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
                <section>
                  <h4 className="font-bold text-[#1b4332] mb-3 border-b border-gray-100 pb-2">Settlements</h4>
                  <div className="grid gap-3">
                    {financeHistory.settlements.length === 0 ? <p className="text-sm text-gray-500">No settlements recorded.</p> : financeHistory.settlements.map(setl => (
                      <div key={setl.id} className="p-4 rounded-xl bg-blue-50 flex justify-between items-center">
                        <div>
                          <p className="font-bold text-sm text-[#1d3557]">Profit Split: ₹{setl.net_profit.toLocaleString()}</p>
                          <p className="text-xs text-[#354f52]">Landowner: ₹{setl.landowner_share.toLocaleString()} | Farmer: ₹{setl.farmer_share.toLocaleString()}</p>
                          <p className="text-[10px] text-gray-400 mt-1">{new Date(setl.settlement_date).toLocaleDateString()}</p>
                        </div>
                        <div className="text-right flex flex-col items-end gap-2">
                          <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full uppercase ${setl.status === 'landowner_verified' ? 'bg-green-100 text-green-700' : setl.status === 'system_verified' ? 'bg-blue-100 text-blue-700' : setl.status === 'sys_verified_owner_rejected' ? 'bg-orange-100 text-orange-700' : setl.status === 'rejected' ? 'bg-red-100 text-red-700' : 'bg-yellow-100 text-yellow-700'}`}>{setl.status.replace(/_/g, ' ')}</span>
                          {setl.proof_path && <a href={`${API_BASE_URL}/finance/bill?path=${encodeURIComponent(setl.proof_path)}`} target="_blank" className="text-[10px] text-blue-600 underline">View Proof</a>}
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              </div>
            )}
          </div>
        </div>
      )}
    </main>
  );
}
