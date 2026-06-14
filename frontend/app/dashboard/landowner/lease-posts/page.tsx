import { redirect } from "next/navigation";

export default function LegacyLeasePostsPage() {
  redirect("/dashboard/landowner/leases");
}
