"use client";

import axios from "axios";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { FormEvent, useEffect, useState } from "react";
import { API_BASE_URL, parseApiError } from "@/lib/auth";
import { getDefaultDashboardRoute, hasRole, readAuthUser, type AuthUser } from "@/lib/session";

type FarmerLeasehold = {
  application_id: number;
  post_id: number;
  land_id: number;
  land_location_name: string;
  land_acreage: number;
  land_crop_type: string;
  land_other_crop: string | null;
  land_polygon_geojson: string;
  assigned_acreage: number | null;
  yield_details: string;
  crops_per_year: number;
  requirement_details: string;
  price_per_year: number | null;
  description: string | null;
  post_status: string;
  landowner_user_id: number;
  landowner_name: string;
  landowner_phone: string;
  landowner_email: string;
  accepted_at: string | null;
  status: string;
  land_historical_roi: number;
  landowner_historical_roi: number;
  roi?: {
    total_expenses: number;
    total_revenue: number;
    net_profit: number;
    roi_score: number;
    landowner_roi_amount: number;
    farmer_roi_amount: number;
  };
};

type FarmerLeaseholdsResponse = {
  leaseholds: FarmerLeasehold[];
};

type FinanceHistory = {
  expenses: any[];
  yields: any[];
  settlements: any[];
};

const EXPENSE_CATEGORIES = ["Seeds", "Fertilizer", "Labor", "Irrigation", "Pesticides", "Machinery", "Other"];

const LeaseFeedMap = dynamic(() => import("@/components/lease/LeaseFeedMap"), {
  ssr: false,
  loading: () => <div className="h-64 bg-gray-100 animate-pulse rounded-xl" />
});

const formatCurrency = (value: number | null): string =>
  value === null ? "N/A" : new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 }).format(value);

export default function LeaseholdsPage() {
  const router = useRouter();
  const [user, setUser] = useState<AuthUser | null>(null);
  const [isHydrated, setIsHydrated] = useState(false);
  const [leaseholds, setLeaseholds] = useState<FarmerLeasehold[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [statusMessage, setStatusMessage] = useState("");
  const [mapPreviewPost, setMapPreviewPost] = useState<FarmerLeasehold | null>(null);

  // Finance states
  const [expenseModalLease, setExpenseModalLease] = useState<FarmerLeasehold | null>(null);
  const [yieldModalLease, setYieldModalLease] = useState<FarmerLeasehold | null>(null);
  const [expenseAmount, setExpenseAmount] = useState("");
  const [expenseCategory, setExpenseCategory] = useState("Seeds");
  const [expenseDescription, setExpenseDescription] = useState("");
  const [expenseBill, setExpenseBill] = useState<File | null>(null);
  const [yieldCropName, setYieldCropName] = useState("");
  const [yieldQuantity, setYieldQuantity] = useState("");
  const [yieldUnit, setYieldUnit] = useState("kg");
  const [yieldRevenue, setYieldRevenue] = useState("");
  const [yieldBill, setYieldBill] = useState<File | null>(null);
  const [isSubmittingFinance, setIsSubmittingFinance] = useState(false);
  const [settlementModalLease, setSettlementModalLease] = useState<FarmerLeasehold | null>(null);
  const [settlementProof, setSettlementProof] = useState<File | null>(null);
  const [historyLease, setHistoryLease] = useState<FarmerLeasehold | null>(null);
  const [financeHistory, setFinanceHistory] = useState<FinanceHistory | null>(null);
  const [isLoadingHistory, setIsLoadingHistory] = useState(false);
  const [amountPaid, setAmountPaid] = useState("");
  const [settlementLandownerSharePct, setSettlementLandownerSharePct] = useState("0");
  const [isSettling, setIsSettling] = useState(false);
  const [isAcceptingWithdrawal, setIsAcceptingWithdrawal] = useState<Record<number, boolean>>({});

  useEffect(() => {
    setUser(readAuthUser());
    setIsHydrated(true);
  }, []);

  const loadLeaseholds = async () => {
    if (!user) return;
    setIsLoading(true);
    try {
      const response = await axios.get<FarmerLeaseholdsResponse>(
        `${API_BASE_URL}/lease-posts/farmer/${user.id}/leaseholds`
      );
      const leaseholdsWithRoi = await Promise.all(
        response.data.leaseholds.map(async (lh) => {
          try {
            const roiRes = await axios.get(`${API_BASE_URL}/finance/lease/${lh.application_id}/roi`);
            return { ...lh, roi: roiRes.data };
          } catch {
            return lh;
          }
        })
      );
      setLeaseholds(leaseholdsWithRoi);
    } catch (error) {
      setErrorMessage(parseApiError(error).message);
    } finally {
      setIsLoading(false);
    }
  };

  const handleAcceptWithdrawal = async (applicationId: number) => {
    if (!user || !window.confirm("Are you sure you want to accept the withdrawal/termination of this lease? This will disconnect you from this land.")) return;
    
    setIsAcceptingWithdrawal(prev => ({ ...prev, [applicationId]: true }));
    try {
      await axios.post(`${API_BASE_URL}/lease-posts/applications/${applicationId}/accept-withdrawal`, null, {
        params: { user_id: user.id }
      });
      setStatusMessage("Lease terminated successfully.");
      await loadLeaseholds();
    } catch (err) {
      setErrorMessage(parseApiError(err).message);
    } finally {
      setIsAcceptingWithdrawal(prev => ({ ...prev, [applicationId]: false }));
    }
  };

  useEffect(() => {
    if (isHydrated && user) {
      if (!hasRole(user, "farmer")) {
        router.replace("/login");
      } else {
        void loadLeaseholds();
      }
    }
  }, [isHydrated, user, router]);

  const handleExpenseSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!user || !expenseModalLease) return;
    setIsSubmittingFinance(true);
    const formData = new FormData();
    formData.append("application_id", String(expenseModalLease.application_id));
    formData.append("farmer_id", String(user.id));
    formData.append("category", expenseCategory);
    formData.append("amount", expenseAmount);
    formData.append("description", expenseDescription);
    if (expenseBill) formData.append("bill_file", expenseBill);

    try {
      await axios.post(`${API_BASE_URL}/finance/expenses`, formData);
      setStatusMessage("Expense recorded.");
      setExpenseModalLease(null);
      setExpenseAmount("");
      setExpenseBill(null);
      await loadLeaseholds();
    } catch (err) {
      setErrorMessage(parseApiError(err).message);
    } finally {
      setIsSubmittingFinance(false);
    }
  };

  const handleYieldSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!user || !yieldModalLease) return;
    setIsSubmittingFinance(true);
    const formData = new FormData();
    formData.append("application_id", String(yieldModalLease.application_id));
    formData.append("farmer_id", String(user.id));
    formData.append("crop_name", yieldCropName);
    formData.append("quantity", yieldQuantity);
    formData.append("unit", yieldUnit);
    formData.append("total_revenue", yieldRevenue);
    if (yieldBill) formData.append("sale_bill_file", yieldBill);

    try {
      await axios.post(`${API_BASE_URL}/finance/yields`, formData);
      setStatusMessage("Yield recorded.");
      setYieldModalLease(null);
      setYieldCropName("");
      setYieldQuantity("");
      setYieldRevenue("");
      setYieldBill(null);
      await loadLeaseholds();
    } catch (err) {
      setErrorMessage(parseApiError(err).message);
    } finally {
      setIsSubmittingFinance(false);
    }
  };

  const handleSettlementSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!user || !settlementModalLease) return;
    setIsSettling(true);
    const formData = new FormData();
    formData.append("user_id", String(user.id));
    formData.append("amount_paid", amountPaid);
    formData.append("landowner_share_pct", settlementLandownerSharePct);
    if (settlementProof) {
      formData.append("proof_file", settlementProof);
    }

    try {
      await axios.post(`${API_BASE_URL}/finance/lease/${settlementModalLease.application_id}/settle`, formData, {
        headers: { "Content-Type": "multipart/form-data" }
      });
      setStatusMessage("Settlement recorded.");
      setSettlementModalLease(null);
      setSettlementProof(null);
      setAmountPaid("");
      await loadLeaseholds();
    } catch (err) {
      setErrorMessage(parseApiError(err).message);
    } finally {
      setIsSettling(false);
    }
  };

  const loadHistory = async (lease: FarmerLeasehold) => {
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

  if (!isHydrated || !user) return null;

  return (
    <main className="min-h-screen bg-[radial-gradient(circle_at_top,#f4fbee_0%,#e8f3ec_38%,#dbe9f7_100%)] px-4 py-8 sm:px-8">
      <section className="mx-auto max-w-7xl">
        <div className="mb-8 border-b border-[#2f3e46]/15 pb-4">
          <p className="text-sm font-semibold uppercase tracking-[0.2em] text-[#52796f]">Farmer</p>
          <h1 className="text-3xl font-bold text-[#1b4332]">My Leaseholds</h1>
          <p className="mt-2 text-[#354f52]">Manage your active agricultural leases and financial tracking.</p>
        </div>

        {statusMessage && <p className="mb-4 p-3 bg-green-50 text-green-700 rounded-lg text-sm">{statusMessage}</p>}
        {errorMessage && <p className="mb-4 p-3 bg-red-50 text-red-700 rounded-lg text-sm">{errorMessage}</p>}

        {isLoading ? <p>Loading your leases...</p> : leaseholds.length === 0 ? <p>No active leaseholds found.</p> : (
          <div className="grid gap-6">
            {leaseholds.map(lh => (
              <article key={lh.application_id} className="bg-white rounded-2xl p-6 shadow-sm border border-[#1d3557]/10">
                <div className="flex justify-between items-start mb-4">
                  <div>
                    <h3 className="text-xl font-bold text-[#1b4332]">{lh.land_location_name}</h3>
                    <p className="text-sm text-[#52796f]">{lh.land_acreage} acres • {lh.land_crop_type}</p>
                  </div>
                  <button onClick={() => setMapPreviewPost(lh)} className="p-2 rounded-full bg-gray-50 text-[#1d3557]">
                    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2"><path d="M12 21s6-5.5 6-11a6 6 0 1 0-12 0c0 5.5 6 11 6 11Z" /><circle cx="12" cy="10" r="2" /></svg>
                  </button>
                </div>

                {lh.status === 'pending_termination' && (
                  <div className="mb-6 rounded-xl bg-orange-50 border border-orange-200 p-4 flex items-center justify-between">
                    <div>
                      <p className="text-sm font-bold text-orange-800">Withdrawal Requested</p>
                      <p className="text-xs text-orange-700">The landowner has requested to end this lease agreement.</p>
                    </div>
                    <button 
                      onClick={() => handleAcceptWithdrawal(lh.application_id)}
                      disabled={isAcceptingWithdrawal[lh.application_id]}
                      className="rounded-lg bg-orange-600 px-4 py-2 text-xs font-bold text-white hover:bg-orange-700 transition"
                    >
                      {isAcceptingWithdrawal[lh.application_id] ? "Processing..." : "Accept & Terminate"}
                    </button>
                  </div>
                )}

                <div className="grid md:grid-cols-2 gap-6 mb-6">
                  <div className="space-y-2 text-sm text-[#354f52]">
                    <p><span className="font-semibold">Owner:</span> {lh.landowner_name}</p>
                    <p><span className="font-semibold">Phone:</span> {lh.landowner_phone}</p>
                    <p><span className="font-semibold">Assigned Area:</span> {lh.assigned_acreage} acres</p>
                    <p><span className="font-semibold">Accepted On:</span> {lh.accepted_at ? new Date(lh.accepted_at).toLocaleDateString() : 'N/A'}</p>
                  </div>

                  {lh.roi && (
                    <div className="bg-[#f8fbf6] rounded-xl p-4 border border-[#2d6a4f]/10 grid grid-cols-2 gap-4">
                      <div>
                        <p className="text-[10px] font-bold text-[#52796f] uppercase">Lease ROI</p>
                        <p className="text-lg font-black text-[#2d6a4f]">₹{formatCurrency(lh.roi.farmer_roi_amount)}</p>
                      </div>
                      <div>
                        <p className="text-[10px] font-bold text-[#52796f] uppercase">ROI Score</p>
                        <p className="text-lg font-black text-[#1b4332]">{lh.roi.roi_score.toFixed(1)}%</p>
                      </div>
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap gap-3 border-t border-gray-100 pt-4">
                  <button onClick={() => setExpenseModalLease(lh)} className="rounded-lg bg-[#1b4332] px-4 py-2 text-xs font-bold text-white">Record Expense</button>
                  <button onClick={() => setYieldModalLease(lh)} className="rounded-lg bg-[#2d6a4f] px-4 py-2 text-xs font-bold text-white">Record Yield</button>
                  <button onClick={() => setSettlementModalLease(lh)} className="rounded-lg bg-[#2a9d8f] px-4 py-2 text-xs font-bold text-white">Record Settlement</button>
                  <button onClick={() => loadHistory(lh)} className="rounded-lg border border-[#1b4332] px-4 py-2 text-xs font-bold text-[#1b4332]">View History</button>
                </div>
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
            <LeaseFeedMap locationName={mapPreviewPost.land_location_name} polygonGeoJson={mapPreviewPost.land_polygon_geojson} centerLat={null} centerLng={null} />
          </div>
        </div>
      )}

      {expenseModalLease && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/45 px-4">
          <div className="w-full max-w-xl rounded-2xl bg-white p-6 shadow-xl">
            <h3 className="text-xl font-bold text-[#1b4332]">Record Expense</h3>
            <form className="mt-4 space-y-4" onSubmit={handleExpenseSubmit}>
              <div className="grid grid-cols-2 gap-4">
                <label className="block text-sm font-medium">Category
                  <select value={expenseCategory} onChange={e => setExpenseCategory(e.target.value)} className="w-full mt-1 rounded-xl border border-gray-200 p-3">
                    {EXPENSE_CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
                  </select>
                </label>
                <label className="block text-sm font-medium">Amount (₹)
                  <input type="number" value={expenseAmount} onChange={e => setExpenseAmount(e.target.value)} className="w-full mt-1 rounded-xl border border-gray-200 p-3" required />
                </label>
              </div>
              <label className="block text-sm font-medium">Description
                <textarea value={expenseDescription} onChange={e => setExpenseDescription(e.target.value)} className="w-full mt-1 rounded-xl border border-gray-200 p-3" />
              </label>
              <label className="block text-sm font-medium">Bill Upload (Mandatory)
                <input type="file" onChange={e => setExpenseBill(e.target.files?.[0] || null)} className="w-full mt-1" accept=".pdf,.jpg,.jpeg,.png,.doc,.docx" required />
              </label>
              <div className="flex gap-2">
                <button type="submit" disabled={isSubmittingFinance} className="bg-[#2d6a4f] text-white px-6 py-2 rounded-xl font-bold">{isSubmittingFinance ? 'Saving...' : 'Save'}</button>
                <button type="button" onClick={() => setExpenseModalLease(null)} className="px-6 py-2 border border-gray-200 rounded-xl font-bold">Cancel</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {yieldModalLease && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/45 px-4">
          <div className="w-full max-w-xl rounded-2xl bg-white p-6 shadow-xl">
            <h3 className="text-xl font-bold text-[#1b4332]">Record Harvest Yield</h3>
            <form className="mt-4 space-y-4" onSubmit={handleYieldSubmit}>
              <div className="grid grid-cols-2 gap-4">
                <label className="block text-sm font-medium">Crop Name
                  <input type="text" value={yieldCropName} onChange={e => setYieldCropName(e.target.value)} className="w-full mt-1 rounded-xl border border-gray-200 p-3" required />
                </label>
                <label className="block text-sm font-medium">Quantity
                  <div className="flex gap-2">
                    <input type="number" value={yieldQuantity} onChange={e => setYieldQuantity(e.target.value)} className="w-full mt-1 rounded-xl border border-gray-200 p-3" required />
                    <select value={yieldUnit} onChange={e => setYieldUnit(e.target.value)} className="mt-1 rounded-xl border border-gray-200 p-3">
                      <option value="kg">kg</option><option value="tons">tons</option>
                    </select>
                  </div>
                </label>
              </div>
              <label className="block text-sm font-medium">Total Revenue (₹)
                <input type="number" value={yieldRevenue} onChange={e => setYieldRevenue(e.target.value)} className="w-full mt-1 rounded-xl border border-gray-200 p-3" required />
              </label>
              <label className="block text-sm font-medium">Sale Bill (Mandatory)
                <input type="file" onChange={e => setYieldBill(e.target.files?.[0] || null)} className="w-full mt-1" accept=".pdf,.jpg,.jpeg,.png,.doc,.docx" required />
              </label>
              <div className="flex gap-2">
                <button type="submit" disabled={isSubmittingFinance} className="bg-[#2d6a4f] text-white px-6 py-2 rounded-xl font-bold">{isSubmittingFinance ? 'Saving...' : 'Save'}</button>
                <button type="button" onClick={() => setYieldModalLease(null)} className="px-6 py-2 border border-gray-200 rounded-xl font-bold">Cancel</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {settlementModalLease && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/45 px-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <h3 className="text-xl font-bold text-[#1b4332]">Record Settlement</h3>
            <p className="text-sm text-[#52796f] mb-4">{settlementModalLease.land_location_name}</p>
            
            <div className="mb-4 p-4 bg-blue-50 rounded-xl border border-blue-100">
              <p className="text-xs font-bold text-blue-800 uppercase tracking-wider">Total Lease Amount Due</p>
              <p className="text-2xl font-black text-[#1d3557]">
                ₹{formatCurrency(((settlementModalLease.assigned_acreage || 0) / settlementModalLease.land_acreage) * (settlementModalLease.price_per_year || 0))}
              </p>
              <p className="text-[10px] text-blue-600 mt-1">Calculated proportionally for {settlementModalLease.assigned_acreage} acres</p>
            </div>

            <form onSubmit={handleSettlementSubmit} className="mt-4 space-y-4">
              <label className="block text-sm font-medium">Amount Paid to Owner (₹)
                <input type="number" value={amountPaid} onChange={e => setAmountPaid(e.target.value)} className="w-full mt-1 rounded-xl border border-gray-200 p-3" placeholder="Enter actual amount paid" required />
              </label>
              
              <div className="pt-2">
                <label className="block text-sm font-medium text-gray-700">Optional Landowner Profit Share %
                  <input type="number" min="0" max="100" value={settlementLandownerSharePct} onChange={e => setSettlementLandownerSharePct(e.target.value)} className="w-full mt-1 rounded-xl border border-gray-200 p-3" />
                </label>
                <p className="text-[10px] text-gray-500 mt-1">Additional share from net profit (if applicable)</p>
              </div>

              <label className="block text-sm font-medium">Payment Proof (Optional)
                <input type="file" onChange={e => setSettlementProof(e.target.files?.[0] || null)} className="w-full mt-1" accept=".pdf,.jpg,.jpeg,.png,.doc,.docx" />
              </label>
              <div className="flex gap-2">
                <button type="submit" disabled={isSettling} className="flex-1 bg-[#2a9d8f] text-white py-2 rounded-xl font-bold">{isSettling ? 'Recording...' : 'Confirm Settlement'}</button>
                <button type="button" onClick={() => setSettlementModalLease(null)} className="flex-1 border border-gray-200 py-2 rounded-xl font-bold">Cancel</button>
              </div>
            </form>
          </div>
        </div>
      )}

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
                          <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full uppercase ${exp.status === 'verified' ? 'bg-green-100 text-green-700' : 'bg-yellow-100 text-yellow-700'}`}>{exp.status}</span>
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
                          <p className="text-xs text-[#354f52]">Landowner: ₹{setl.landowner_share.toLocaleString()} | Your Share: ₹{setl.farmer_share.toLocaleString()}</p>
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
