"use client";

import axios from "axios";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { API_BASE_URL, parseApiError } from "@/lib/auth";
import { readAuthUser, hasRole, type AuthUser } from "@/lib/session";

type Expense = {
  id: number;
  application_id: number;
  farmer_id: number;
  category: string;
  amount: number;
  description: string;
  bill_path: string | null;
  expense_date: string;
  status: string;
};

type Yield = {
  id: number;
  application_id: number;
  farmer_id: number;
  crop_name: string;
  quantity: number;
  unit: string;
  total_revenue: number;
  sale_bill_path: string | null;
  status: string;
};

type Settlement = {
  id: number;
  application_id: number;
  total_expenses: number;
  total_revenue: number;
  net_profit: number;
  landowner_share: number;
  farmer_share: number;
  status: string;
  settlement_date: string;
  proof_path: string | null;
};

type FinanceHistory = {
  expenses: Expense[];
  yields: Yield[];
  settlements: Settlement[];
};

export default function LandownerFinancesPage() {
  const router = useRouter();
  const [user, setUser] = useState<AuthUser | null>(null);
  const [isHydrated, setIsHydrated] = useState(false);
  const [pendingExpenses, setPendingExpenses] = useState<Expense[]>([]);
  const [pendingYields, setPendingYields] = useState<Yield[]>([]);
  const [pendingSettlements, setPendingSettlements] = useState<Settlement[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [statusMessage, setStatusMessage] = useState("");
  const [errorMessage, setErrorMessage] = useState("");

  useEffect(() => {
    setUser(readAuthUser());
    setIsHydrated(true);
  }, []);

  const loadPending = async () => {
    if (!user) return;
    setIsLoading(true);
    try {
      const res = await axios.get(`${API_BASE_URL}/finance/landowner/${user.id}/pending-verifications`);
      setPendingExpenses(res.data.expenses);
      setPendingYields(res.data.yields);
      setPendingSettlements(res.data.settlements);
    } catch (err) {
      setErrorMessage(parseApiError(err).message);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (isHydrated && user) {
      if (!hasRole(user, "landowner")) {
        router.replace("/login");
      } else {
        void loadPending();
      }
    }
  }, [isHydrated, user, router]);

  const verifyFinance = async (type: "expense" | "yield" | "settlement", id: number, status: string) => {
    setStatusMessage("");
    setErrorMessage("");
    const formData = new FormData();
    formData.append("status", status);
    try {
      await axios.post(`${API_BASE_URL}/finance/verify/${type}/${id}`, formData);
      setStatusMessage(`${type[0].toUpperCase()}${type.slice(1)} ${status} successfully.`);
      await loadPending();
    } catch (err) {
      setErrorMessage(parseApiError(err).message);
    }
  };

  if (!isHydrated || !user) return <div className="p-8">Loading...</div>;

  return (
    <main className="min-h-screen bg-[radial-gradient(circle_at_top,#f4faef_0%,#e5f1ea_35%,#d8e8f6_100%)] px-4 py-8 sm:px-8">
      <section className="mx-auto max-w-7xl">
        <div className="mb-6 flex items-center justify-between border-b border-[#2f3e46]/15 pb-4">
          <div>
            <p className="text-sm font-semibold uppercase tracking-[0.2em] text-[#52796f]">Landowner</p>
            <h1 className="text-3xl font-bold text-[#1b4332]">Lease Finance Verification</h1>
          </div>
          <Link href="/dashboard/landowner" className="rounded-lg border border-[#1d3557]/20 px-4 py-2 text-sm font-semibold text-[#1d3557]">
            Back to Dashboard
          </Link>
        </div>

        {statusMessage && <p className="mb-4 rounded-xl bg-[#e9f8ee] p-4 text-sm text-[#1b4332]">{statusMessage}</p>}
        {errorMessage && <p className="mb-4 rounded-xl bg-[#fff1f2] p-4 text-sm text-[#b02a37]">{errorMessage}</p>}

        <section className="mt-8">
          <h2 className="text-2xl font-bold text-[#1b4332]">All Expenses</h2>
          {isLoading ? <p>Loading...</p> : pendingExpenses.length === 0 ? <p className="mt-2 text-[#52796f]">No expenses found.</p> : (
            <div className="mt-4 grid gap-4">
              {pendingExpenses.map(exp => (
                <article key={exp.id} className="rounded-2xl border border-[#1d3557]/15 bg-white p-5 shadow-sm">
                  <div className="flex justify-between items-start">
                    <div>
                      <h3 className="font-bold text-[#1b4332]">{exp.category} - ₹{exp.amount}</h3>
                      <p className="text-sm text-[#52796f]">{exp.description}</p>
                      <p className="mt-2 text-xs text-[#7b8f8d]">Date: {new Date(exp.expense_date).toLocaleDateString()}</p>
                      <p className="text-xs mt-1 font-bold">Status: <span className="uppercase text-blue-600">{exp.status.replace(/_/g, ' ')}</span></p>
                      {exp.bill_path && <a href={`${API_BASE_URL}/finance/bill?path=${encodeURIComponent(exp.bill_path)}`} target="_blank" className="text-xs text-blue-600 underline mt-2 block italic">View Bill</a>}
                    </div>
                    <div className="flex flex-col gap-2">
                      {exp.status !== "landowner_verified" && (
                        <button onClick={() => verifyFinance("expense", exp.id, "verified")} className="rounded-lg bg-[#2d6a4f] px-3 py-1.5 text-xs font-semibold text-white">Approve</button>
                      )}
                      {exp.status !== "rejected" && exp.status !== "sys_verified_owner_rejected" && (
                        <button onClick={() => verifyFinance("expense", exp.id, "rejected")} className="rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white">Reject</button>
                      )}
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>

        <section className="mt-12">
          <h2 className="text-2xl font-bold text-[#1b4332]">All Harvest Yields</h2>
          {isLoading ? <p>Loading...</p> : pendingYields.length === 0 ? <p className="mt-2 text-[#52796f]">No yields found.</p> : (
            <div className="mt-4 grid gap-4">
              {pendingYields.map(yld => (
                <article key={yld.id} className="rounded-2xl border border-[#1d3557]/15 bg-white p-5 shadow-sm">
                  <div className="flex justify-between items-start">
                    <div>
                      <h3 className="font-bold text-[#1b4332]">{yld.crop_name} - ₹{yld.total_revenue}</h3>
                      <p className="text-sm text-[#52796f]">{yld.quantity} {yld.unit}</p>
                      <p className="mt-2 text-xs text-[#7b8f8d]">Sale Date: {new Date(yld.sale_date).toLocaleDateString()}</p>
                      <p className="text-xs mt-1 font-bold">Status: <span className="uppercase text-blue-600">{yld.status.replace(/_/g, ' ')}</span></p>
                      {yld.sale_bill_path && <a href={`${API_BASE_URL}/finance/bill?path=${encodeURIComponent(yld.sale_bill_path)}`} target="_blank" className="text-xs text-blue-600 underline mt-2 block italic">View Bill</a>}
                    </div>
                    <div className="flex flex-col gap-2">
                      {yld.status !== "landowner_verified" && (
                        <button onClick={() => verifyFinance("yield", yld.id, "verified")} className="rounded-lg bg-[#2d6a4f] px-3 py-1.5 text-xs font-semibold text-white">Approve</button>
                      )}
                      {yld.status !== "rejected" && yld.status !== "sys_verified_owner_rejected" && (
                        <button onClick={() => verifyFinance("yield", yld.id, "rejected")} className="rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white">Reject</button>
                      )}
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>

        <section className="mt-12">
          <h2 className="text-2xl font-bold text-[#1b4332]">All Settlements</h2>
          {isLoading ? <p>Loading...</p> : pendingSettlements.length === 0 ? <p className="mt-2 text-[#52796f]">No settlements found.</p> : (
            <div className="mt-4 grid gap-4">
              {pendingSettlements.map(setl => (
                <article key={setl.id} className="rounded-2xl border border-[#1d3557]/15 bg-blue-50/30 p-5 shadow-sm">
                  <div className="flex justify-between items-start">
                    <div>
                      <h3 className="font-bold text-[#1d3557]">Profit Split: ₹{setl.net_profit.toLocaleString()}</h3>
                      <p className="text-sm text-[#354f52]">Landowner: ₹{setl.landowner_share.toLocaleString()} | Farmer: ₹{setl.farmer_share.toLocaleString()}</p>
                      <p className="mt-2 text-xs text-[#7b8f8d]">Proposed On: {new Date(setl.settlement_date).toLocaleDateString()}</p>
                      <p className="text-xs mt-1 font-bold">Status: <span className="uppercase text-blue-600">{setl.status.replace(/_/g, ' ')}</span></p>
                      {setl.proof_path && <a href={`${API_BASE_URL}/finance/bill?path=${encodeURIComponent(setl.proof_path)}`} target="_blank" className="text-xs text-blue-600 underline mt-2 block italic">View Proof</a>}
                    </div>
                    <div className="flex flex-col gap-2">
                      {setl.status !== "landowner_verified" && (
                        <button onClick={() => verifyFinance("settlement", setl.id, "verified")} className="rounded-lg bg-[#2a9d8f] px-4 py-2 text-xs font-bold text-white">Finalize</button>
                      )}
                      {setl.status !== "rejected" && setl.status !== "sys_verified_owner_rejected" && (
                        <button onClick={() => verifyFinance("settlement", setl.id, "rejected")} className="rounded-lg bg-red-600 px-4 py-2 text-xs font-bold text-white">Reject</button>
                      )}
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      </section>
    </main>
  );
}
