import { signOut } from "@/app/actions";
import { connection } from "next/server";
export const instant = false;
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase-server";
import Link from "next/link";
import BankAccountSetup from "./BankAccountSetup";

type Traveller = {
  full_name: string | null;
  phone: string | null;
  account_status: string;
  created_at: string;
};

type DashboardData = {
  salesperson_code: string;
  full_name: string;
  total_travellers: number;
  month_travellers: number;
  travellers: Traveller[];
  commissions: { pending: number; approved: number; paid: number };
};

const BLUE = "#153D8A";
const ORANGE = "#F28C28";

function money(value: number) {
  return new Intl.NumberFormat("en-NG", {
    style: "currency",
    currency: "NGN",
    maximumFractionDigits: 0,
  }).format(value || 0);
}

async function SalespersonDashboardContent() {
  await connection();
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) redirect("/login");

  const { data: profile } = await supabase
    .from("profiles")
    .select("full_name, role, account_status")
    .eq("user_id", user.id)
    .single();

  if (!profile || profile.account_status !== "active") redirect("/login");
  if (profile.role !== "salesperson") redirect("/dashboard");

  const { data, error } = await supabase.rpc("tsc_salesperson_dashboard");

  if (error || !data) {
    console.error("[Salesperson dashboard RPC error]", error);
    return (
      <main className="min-h-screen bg-slate-50 p-6">
        <div className="mx-auto max-w-4xl rounded-2xl border border-red-100 bg-white p-6 text-red-700">
          We could not load your salesperson dashboard. Please refresh and try again.
        </div>
      </main>
    );
  }

  const d = data as DashboardData;
  const travellers = d.travellers ?? [];

  return (
    <main className="min-h-screen bg-[#F4F7FC] text-slate-900">
      <div className="min-h-screen lg:flex">
        <aside className="bg-gradient-to-b from-[#102D68] to-[#071A42] p-6 text-white lg:fixed lg:inset-y-0 lg:w-64">
          <Link href="/" className="flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#F28C28] font-black text-[#102D68]">
              TSC
            </div>
            <div>
              <div className="text-sm font-extrabold tracking-wide">TRAVELLERS SAFETY</div>
              <div className="text-xs font-bold tracking-[0.2em] text-orange-300">COVERED</div>
            </div>
          </Link>

          <div className="mt-10 rounded-2xl border border-white/15 bg-white/10 p-4">
            <p className="text-xs uppercase tracking-widest text-blue-200">Sales account</p>
            <p className="mt-2 text-lg font-bold">{d.full_name}</p>
            <p className="mt-2 inline-flex rounded-full bg-orange-400/15 px-3 py-1 text-xs font-bold text-orange-300">
              {d.salesperson_code}
            </p>
          </div>

          <nav className="mt-8 space-y-2">
            <div className="rounded-xl bg-[#F28C28] px-4 py-3 text-sm font-bold text-[#102D68]">
              📊 Overview
            </div>
            <a href="#travellers" className="block rounded-xl px-4 py-3 text-sm text-blue-100 hover:bg-white/10">
              👥 My Travellers
            </a>
            <a href="#commissions" className="block rounded-xl px-4 py-3 text-sm text-blue-100 hover:bg-white/10">
              💰 Commission Summary
            </a>
            <Link href="/dashboard" className="block rounded-xl px-4 py-3 text-sm text-blue-100 hover:bg-white/10">
              ← Main Dashboard
            </Link>
            <form action={signOut} className="pt-3">
              <button type="submit" className="w-full rounded-xl px-4 py-3 text-left text-sm font-medium text-red-300 transition hover:bg-red-500/10 hover:text-red-200">
                ↪ Logout
              </button>
            </form>
          </nav>

          <div className="mt-12 rounded-2xl border border-orange-300/20 bg-orange-400/10 p-4">
            <p className="text-xs font-bold uppercase tracking-wider text-orange-300">TSC Sales Network</p>
            <p className="mt-2 text-sm leading-6 text-blue-100">
              Your in-person registrations and attributed traveller activity.
            </p>
          </div>
        </aside>

        <section className="flex-1 p-4 sm:p-7 lg:ml-64">
          <header className="mb-7 overflow-hidden rounded-3xl bg-gradient-to-r from-[#153D8A] via-[#1D4FA5] to-[#102B66] p-6 text-white shadow-lg sm:p-8">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <p className="text-xs font-bold tracking-[0.2em] text-orange-300">TSC SALES PORTAL</p>
                <h1 className="mt-3 text-2xl font-extrabold sm:text-3xl">Welcome, {d.full_name?.split(" ")[0]}!</h1>
                <p className="mt-2 max-w-xl text-sm text-blue-100">
                  Track your registrations, traveller relationships and sales performance.
                </p>
              </div>
              <div className="rounded-2xl border border-orange-300/30 bg-orange-400/15 px-5 py-4">
                <p className="text-xs font-semibold text-orange-200">YOUR SALES CODE</p>
                <p className="mt-1 text-xl font-black tracking-wider">{d.salesperson_code}</p>
              </div>
            </div>
          </header>

          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {[
              { label: "Total Travellers", value: d.total_travellers, icon: "👥", color: "blue" },
              { label: "Registered This Month", value: d.month_travellers, icon: "📅", color: "orange" },
              { label: "Pending Commission", value: money(d.commissions?.pending ?? 0), icon: "⏳", color: "amber" },
              { label: "Paid Commission", value: money(d.commissions?.paid ?? 0), icon: "✓", color: "green" },
            ].map((stat) => (
              <article key={stat.label} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold text-slate-500">{stat.label}</span>
                  <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#153D8A]/8 text-lg">{stat.icon}</span>
                </div>
                <p className="mt-4 text-2xl font-extrabold tracking-tight" style={{ color: stat.color === "orange" ? ORANGE : BLUE }}>
                  {stat.value}
                </p>
                <div className="mt-4 h-1 w-12 rounded-full bg-[#F28C28]" />
              </article>
            ))}
          </div>

          <section id="commissions" className="mt-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-extrabold text-[#153D8A]">Commission Summary</h2>
                <p className="mt-1 text-xs text-slate-500">Commission generation is not yet activated.</p>
              </div>
              <span className="rounded-full bg-orange-50 px-3 py-1.5 text-xs font-bold text-orange-700">Tracking only</span>
            </div>
            <div className="mt-5 grid gap-3 sm:grid-cols-3">
              {[
                ["Pending", d.commissions?.pending ?? 0],
                ["Approved", d.commissions?.approved ?? 0],
                ["Paid", d.commissions?.paid ?? 0],
              ].map(([label, value]) => (
                <div key={String(label)} className="rounded-xl bg-slate-50 p-4">
                  <p className="text-xs font-semibold text-slate-500">{label}</p>
                  <p className="mt-2 text-lg font-extrabold text-[#153D8A]">{money(Number(value))}</p>
                </div>
              ))}
            </div>
          </section>

          <div className="mt-6"><BankAccountSetup /></div>

          <section id="travellers" className="mt-6 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 p-5">
              <div>
                <h2 className="text-lg font-extrabold text-[#153D8A]">My Registered Travellers</h2>
                <p className="mt-1 text-xs text-slate-500">Travellers attributed to your salesperson account.</p>
              </div>
              <span className="rounded-full bg-blue-50 px-3 py-1.5 text-xs font-bold text-[#153D8A]">{travellers.length} total</span>
            </div>

            {travellers.length === 0 ? (
              <div className="p-12 text-center">
                <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-blue-50 text-2xl">👥</div>
                <p className="mt-4 font-bold text-slate-700">No travellers registered yet</p>
                <p className="mt-1 text-sm text-slate-500">Your attributed registrations will appear here.</p>
              </div>
            ) : (
              <>
                <div className="hidden overflow-x-auto md:block">
                  <table className="w-full text-left text-sm">
                    <thead className="bg-[#F5F8FD] text-xs uppercase tracking-wide text-slate-500">
                      <tr>
                        <th className="px-5 py-3">Traveller</th>
                        <th className="px-5 py-3">Phone</th>
                        <th className="px-5 py-3">Status</th>
                        <th className="px-5 py-3">Registered</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {travellers.map((t, i) => (
                        <tr key={`${t.created_at}-${i}`} className="hover:bg-blue-50/40">
                          <td className="px-5 py-4 font-semibold text-slate-800">{t.full_name || "Traveller"}</td>
                          <td className="px-5 py-4 text-slate-600">{t.phone || "—"}</td>
                          <td className="px-5 py-4">
                            <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-bold text-emerald-700">{t.account_status}</span>
                          </td>
                          <td className="px-5 py-4 text-slate-500">{new Date(t.created_at).toLocaleDateString()}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <div className="space-y-3 p-4 md:hidden">
                  {travellers.map((t, i) => (
                    <article key={`${t.created_at}-${i}`} className="rounded-xl border border-slate-100 p-4">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <p className="font-bold text-slate-800">{t.full_name || "Traveller"}</p>
                          <p className="mt-1 text-sm text-slate-500">{t.phone || "No phone listed"}</p>
                        </div>
                        <span className="rounded-full bg-emerald-50 px-2 py-1 text-xs font-bold text-emerald-700">{t.account_status}</span>
                      </div>
                      <p className="mt-3 text-xs text-slate-400">Registered {new Date(t.created_at).toLocaleDateString()}</p>
                    </article>
                  ))}
                </div>
              </>
            )}
          </section>
        </section>
      </div>
    </main>
  );
}

export default function SalespersonDashboardPage() {
  return (
    <Suspense
      fallback={
        <main className="min-h-screen bg-[#F4F7FC] p-6">
          <div className="mx-auto max-w-5xl animate-pulse rounded-2xl bg-white p-8 shadow-sm">
            Loading your Sales Dashboard...
          </div>
        </main>
      }
    >
      <SalespersonDashboardContent />
    </Suspense>
  );
}
