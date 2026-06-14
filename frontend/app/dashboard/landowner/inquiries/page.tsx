"use client";

import axios from "axios";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { API_BASE_URL, parseApiError } from "@/lib/auth";
import { readAuthUser, hasRole, type AuthUser } from "@/lib/session";

type LandInquiry = {
  id: number;
  applicant_name: string;
  applicant_phone: string;
  applicant_email: string;
  message: string;
  offered_price: number | null;
  status: string;
  created_at: string;
};

type PostInfo = {
  id: number;
  land_location: string;
  acreage: number;
  price: number;
};

export default function LandInquiriesPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [user, setUser] = useState<AuthUser | null>(null);
  const [isHydrated, setIsHydrated] = useState(false);
  const [inquiries, setInquiries] = useState<LandInquiry[]>([]);
  const [post, setPost] = useState<PostInfo | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  useEffect(() => {
    setUser(readAuthUser());
    setIsHydrated(true);
  }, []);

  const fetchInquiries = async () => {
    const postId = searchParams.get("postId");
    if (!user || !postId) return;
    setIsLoading(true);
    try {
      const res = await axios.get(`${API_BASE_URL}/land-inquiries/post/${postId}`, {
        params: { user_id: user.id }
      });
      setPost(res.data.post);
      setInquiries(res.data.inquiries);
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
        void fetchInquiries();
      }
    }
  }, [isHydrated, user, searchParams]);

  if (!isHydrated || !user) return null;

  return (
    <main className="min-h-screen bg-[radial-gradient(circle_at_top,#f4fbee_0%,#e8f3ec_38%,#dbe9f7_100%)] px-4 py-8 sm:px-8">
      <section className="mx-auto max-w-5xl">
        <div className="mb-8 border-b border-[#2f3e46]/15 pb-4 flex justify-between items-end">
          <div>
            <p className="text-sm font-semibold uppercase tracking-[0.2em] text-[#52796f]">Management</p>
            <h1 className="text-3xl font-bold text-[#1b4332]">Purchase Inquiries</h1>
            {post && <p className="mt-2 text-[#354f52]">For: <span className="font-bold">{post.land_location}</span> ({post.acreage} acres)</p>}
          </div>
          <Link href="/profile" className="rounded-lg border border-[#1d3557]/20 px-4 py-2 text-sm font-bold text-[#1d3557]">Back to Profile</Link>
        </div>

        {errorMessage && <p className="mb-6 p-4 bg-red-50 text-red-700 rounded-xl text-sm border border-red-100">{errorMessage}</p>}

        {isLoading ? <p>Loading inquiries...</p> : inquiries.length === 0 ? <p className="text-[#52796f] italic">No inquiries received for this listing yet.</p> : (
          <div className="grid gap-4">
            {inquiries.map(inq => (
              <article key={inq.id} className="bg-white rounded-2xl p-6 shadow-sm border border-[#1d3557]/10">
                <div className="flex justify-between items-start mb-4">
                  <div>
                    <h3 className="text-lg font-bold text-[#1b4332]">{inq.applicant_name}</h3>
                    <p className="text-sm text-[#52796f]">{inq.applicant_phone} | {inq.applicant_email}</p>
                  </div>
                  <span className="px-3 py-1 rounded-full bg-blue-50 text-blue-600 text-[10px] font-bold uppercase tracking-wider">{inq.status}</span>
                </div>
                <div className="bg-gray-50 rounded-xl p-4">
                  <p className="text-sm text-[#354f52] italic">"{inq.message}"</p>
                  {inq.offered_price && (
                    <div className="mt-4 flex items-baseline gap-2">
                      <span className="text-xs text-[#52796f] uppercase font-bold">Offered Price:</span>
                      <span className="text-xl font-black text-[#1d3557]">₹{new Intl.NumberFormat("en-IN").format(inq.offered_price)}</span>
                    </div>
                  )}
                </div>
                <p className="mt-4 text-[10px] text-[#7b8f8d] uppercase font-bold tracking-widest text-right">Received on {new Date(inq.created_at).toLocaleDateString()}</p>
              </article>
            ))}
          </div>
        )}
      </section>
    </main>
  );
}
