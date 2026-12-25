import { redirect } from "next/navigation";
import { getAdminSession } from "@/lib/auth";
import { getAdminDashboardData } from "@/lib/db";
import { AdminDashboardClient } from "@/components/admin/AdminDashboardClient";

export const dynamic = "force-dynamic";

export default async function AdminPage() {
  const session = await getAdminSession();
  if (!session) {
    redirect("/admin/login");
  }

  const initialData = await getAdminDashboardData(session.username);
  return <AdminDashboardClient initialData={initialData} />;
}
