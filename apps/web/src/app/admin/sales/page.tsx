import type { Metadata } from "next";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase-server";
import { getSalesManagementData } from "./sales-actions";
import SalesManagementClient from "./SalesManagementClient";

export const instant = false;

export const metadata: Metadata = {
  title: "Sales Management | TSC",
  description: "Manage field salespersons and registration performance.",
};

export default async function SalesManagementPage() {
  await connection();

  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) redirect("/admin/login");

  const { data: profile, error } = await supabase
    .from("profiles")
    .select("role, account_status")
    .eq("user_id", user.id)
    .maybeSingle();

  if (error || !profile || profile.account_status !== "active") {
    await supabase.auth.signOut();
    redirect("/admin/login");
  }

  if (profile.role !== "admin" && profile.role !== "super_admin") {
    redirect("/dashboard");
  }

  const result = await getSalesManagementData();

  if ("error" in result) {
    return (
      <main className="dashboard-page">
        <section className="dashboard-content">
          <h1>Sales Management</h1>
          <p>{result.error}</p>
          <a href="/admin">Return to dashboard</a>
        </section>
      </main>
    );
  }

  return (
    <main className="dashboard-page">
      <header className="dashboard-header">
        <a href="/" className="dashboard-brand">
          Travellers Safety Covered
        </a>
        <a href="/admin" className="dashboard-logout">
          Back to dashboard
        </a>
      </header>
      <SalesManagementClient
        salespeople={result.salespeople}
        travellers={result.travellers}
      />
    </main>
  );
}
