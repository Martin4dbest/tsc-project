"use client";

import SalesCommissionWorkflow from "./SalesCommissionWorkflow";
import { useMemo, useState, useTransition, useEffect } from "react";
import {
  createSalesperson,
  setSalespersonStatus,
  getSalesCommissionSettings,
  saveSalesCommissionSettings,
} from "./sales-actions";

type Salesperson = {
  user_id: string;
  full_name?: string;
  name?: string;
  phone?: string;
  email?: string;
  salesperson_code: string;
  status: "active" | "suspended";
  created_at?: string;
  total_users?: number;
  month_users?: number;
  pending_commission?: number;
  approved_commission?: number;
  paid_commission?: number;
  payout_total?: number;
  outstanding?: number;
};

type Traveller = {
  user_id?: string;
  full_name?: string;
  phone?: string;
  created_at?: string;
  salesperson_id?: string;
  salesperson_name?: string;
  salesperson_code?: string;
};

type Props = {
  salespeople: Salesperson[];
  travellers: Traveller[];
};

const money = (v = 0) =>
  new Intl.NumberFormat("en-NG", {
    style: "currency",
    currency: "NGN",
    maximumFractionDigits: 0,
  }).format(v || 0);

const number = (v = 0) => new Intl.NumberFormat("en-NG").format(v || 0);

const monthName = new Date().toLocaleDateString("en", {
  month: "long",
  year: "numeric",
});

function StatCard({
  label,
  value,
  detail,
  accent = "royal",
}: {
  label: string;
  value: string;
  detail: string;
  accent?: "royal" | "orange" | "emerald";
}) {
  const dotColor = {
    royal: "bg-[#153D8A]",
    orange: "bg-[#F28C28]",
    emerald: "bg-emerald-500",
  };

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-slate-500">{label}</span>
        <span className={`h-2 w-2 rounded-full ${dotColor[accent]}`} />
      </div>
      <p className="mt-2 text-2xl font-bold tracking-tight text-[#0B2457] tabular-nums">
        {value}
      </p>
      <p className="mt-0.5 text-[11px] text-slate-400">{detail}</p>
    </div>
  );
}

export default function SalesManagementClient({
  salespeople,
  travellers,
}: Props) {
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<"all" | "active" | "suspended">("all");
  const [travellerSearch, setTravellerSearch] = useState("");
  const [showCreate, setShowCreate] = useState(false);
  const [commissionAmount, setCommissionAmount] = useState("0");
  const [commissionEnabled, setCommissionEnabled] = useState(false);
  const [commissionLoading, setCommissionLoading] = useState(true);
  const [commissionSaving, setCommissionSaving] = useState(false);

  useEffect(() => {
    getSalesCommissionSettings()
      .then((result) => {
        if (result.success && result.settings) {
          setCommissionAmount(String(result.settings.commission_value ?? 0));
          setCommissionEnabled(result.settings.is_active === true);
        }
      })
      .catch(() => {})
      .finally(() => setCommissionLoading(false));
  }, []);

  async function saveCommissionConfig() {
    setCommissionSaving(true);
    try {
      const result = await saveSalesCommissionSettings({
        commission_value: commissionAmount,
        is_active: commissionEnabled,
      });

      if (!result.success) {
        alert(result.error || "Unable to save commission settings.");
        return;
      }

      alert(result.message || "Commission settings saved.");
      window.location.reload();
    } catch (error) {
      alert(
        error instanceof Error
          ? error.message
          : "Failed to save commission settings."
      );
    } finally {
      setCommissionSaving(false);
    }
  }

  const [form, setForm] = useState({
    fullName: "",
    email: "",
    phone: "",
    password: "",
  });

  const [isPending, startTransition] = useTransition();

  const salespeopleList = salespeople || [];
  const travellersList = travellers || [];

  const activeAgents = salespeopleList.filter((s) => s.status === "active");

  const totalRegistrations = salespeopleList.reduce(
    (sum, s) => sum + (s.total_users || 0),
    0
  );

  const monthRegistrations = salespeopleList.reduce(
    (sum, s) => sum + (s.month_users || 0),
    0
  );

  const pendingCommissions = salespeopleList.reduce(
    (sum, s) => sum + (s.pending_commission || 0),
    0
  );

  const approvedCommissions = salespeopleList.reduce(
    (sum, s) => sum + (s.approved_commission || 0),
    0
  );

  const paidCommissions = salespeopleList.reduce(
    (sum, s) => sum + (s.paid_commission || 0),
    0
  );

  const filteredSalespersons = useMemo(
    () =>
      salespeopleList.filter((person) => {
        const name = person.full_name || person.name || "";
        const q = search.toLowerCase();

        const matches =
          name.toLowerCase().includes(q) ||
          person.salesperson_code.toLowerCase().includes(q) ||
          (person.phone || "").includes(search) ||
          (person.email || "").toLowerCase().includes(q);

        const statusMatch =
          filter === "all" ||
          (filter === "active" && person.status === "active") ||
          (filter === "suspended" && person.status === "suspended");

        return matches && statusMatch;
      }),
    [salespeopleList, search, filter]
  );

  const filteredTravellers = useMemo(
    () =>
      travellersList.filter((t) => {
        const q = travellerSearch.toLowerCase();
        return (
          (t.full_name || "").toLowerCase().includes(q) ||
          (t.phone || "").includes(travellerSearch) ||
          (t.salesperson_name || "").toLowerCase().includes(q) ||
          (t.salesperson_code || "").toLowerCase().includes(q)
        );
      }),
    [travellersList, travellerSearch]
  );

  const leaderboard = [...salespeopleList].sort(
    (a, b) => (b.total_users || 0) - (a.total_users || 0)
  );

  function submitCreate() {
    startTransition(async () => {
      try {
        const result = await createSalesperson(form);

        if (!result.success) {
          alert(result.error || "Salesperson creation failed.");
          return;
        }

        alert(result.message || "Salesperson created successfully.");
        setShowCreate(false);
        setForm({ fullName: "", email: "", phone: "", password: "" });
        window.location.reload();
      } catch (error) {
        alert(
          error instanceof Error
            ? error.message
            : "Unable to create salesperson"
        );
      }
    });
  }

  function toggleStatus(person: Salesperson) {
    const next = person.status === "active" ? "suspended" : "active";

    if (
      !confirm(
        `Change ${person.full_name || person.name}'s status to ${next}?`
      )
    ) {
      return;
    }

    startTransition(async () => {
      try {
        await setSalespersonStatus(person.user_id, next);
      } catch (error) {
        alert(
          error instanceof Error ? error.message : "Status update failed"
        );
      }
    });
  }

  return (
    <div className="min-h-screen bg-[#F4F7FC] text-slate-800">
      <div className="mx-auto max-w-[1440px] space-y-6 px-4 py-6 sm:px-6 lg:px-8">
        {/* Header */}
        <header className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#153D8A]/15 bg-white px-5 py-4 shadow-2xs">
          <div>
            <div className="flex items-center gap-2 text-xs">
              <span className="inline-flex items-center gap-1.5 rounded-md bg-[#153D8A]/10 px-2 py-0.5 font-semibold text-[#153D8A]">
                <span className="h-1.5 w-1.5 rounded-full bg-[#F28C28]" />
                TSC Field Operations
              </span>
              <span className="text-slate-300">•</span>
              <span className="text-slate-500">{monthName}</span>
            </div>
            <h1 className="mt-1 text-xl font-bold tracking-tight text-[#0B2457]">
              Sales Network Management
            </h1>
          </div>

          <button
            type="button"
            onClick={() => setShowCreate(true)}
            className="inline-flex w-fit shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg bg-[#F28C28] px-3.5 py-1.5 text-xs font-bold text-[#0B2457] transition hover:bg-[#e07d1d]"
          >
            <span>+</span>
            <span>Add Salesperson</span>
          </button>
        </header>

        {/* KPI Cards */}
        <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 xl:grid-cols-5">
          <StatCard
            label="Total Agents"
            value={number(salespeopleList.length)}
            detail="Registered field reps"
            accent="royal"
          />
          <StatCard
            label="Active Team"
            value={number(activeAgents.length)}
            detail="Enabled sales accounts"
            accent="emerald"
          />
          <StatCard
            label="Registrations"
            value={number(totalRegistrations)}
            detail="All-time travellers"
            accent="royal"
          />
          <StatCard
            label="This Month"
            value={number(monthRegistrations)}
            detail="Monthly signups"
            accent="orange"
          />
          <StatCard
            label="Pending Commission"
            value={money(pendingCommissions)}
            detail="Awaiting approval"
            accent="orange"
          />
        </div>

        {/* Performance & Commission Overview */}
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs lg:col-span-7">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold text-[#0B2457]">
                  Team Performance
                </h2>
                <p className="text-xs text-slate-500">
                  Top agents by attributed traveller volume
                </p>
              </div>
              <span className="w-fit shrink-0 rounded-md bg-[#153D8A]/10 px-2 py-0.5 text-[11px] font-semibold text-[#153D8A]">
                Top {Math.min(7, leaderboard.length)}
              </span>
            </div>

            <div className="mt-4 space-y-3.5">
              {leaderboard.slice(0, 7).map((person, i) => {
                const max = Math.max(
                  1,
                  ...leaderboard.map((p) => p.total_users || 0)
                );
                const pct = ((person.total_users || 0) / max) * 100;

                return (
                  <div key={person.user_id}>
                    <div className="mb-1 flex items-center justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2">
                        <span
                          className={`flex h-5 w-5 shrink-0 items-center justify-center rounded text-[11px] font-bold tabular-nums ${
                            i === 0
                              ? "bg-[#F28C28]/20 text-[#9c5209]"
                              : "bg-[#153D8A]/10 text-[#153D8A]"
                          }`}
                        >
                          {i + 1}
                        </span>
                        <p className="truncate text-xs font-medium text-slate-800 sm:text-sm">
                          {person.full_name || person.name || "Salesperson"}
                        </p>
                        <span className="hidden rounded bg-orange-50 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[#b96312] sm:inline">
                          {person.salesperson_code}
                        </span>
                      </div>
                      <span className="shrink-0 text-xs font-bold text-[#0B2457] tabular-nums sm:text-sm">
                        {number(person.total_users)}
                      </span>
                    </div>
                    <div className="h-1.5 overflow-hidden rounded-full bg-slate-100">
                      <div
                        className={`h-full rounded-full ${
                          i === 0 ? "bg-[#F28C28]" : "bg-[#153D8A]"
                        }`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}

              {leaderboard.length === 0 && (
                <div className="rounded-xl border border-dashed border-slate-200 py-10 text-center text-xs text-slate-400">
                  No sales performance data yet
                </div>
              )}
            </div>
          </section>

          <section className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs lg:col-span-5">
            <div>
              <h2 className="text-sm font-bold text-[#0B2457]">
                Commission Overview
              </h2>
              <p className="text-xs text-slate-500">
                Ledger balances & registration commission rule
              </p>

              <div className="mt-4 grid grid-cols-3 gap-2.5">
                <div className="rounded-xl border border-[#F28C28]/30 bg-orange-50/50 p-3">
                  <p className="text-[11px] font-semibold text-[#b96312]">
                    Pending
                  </p>
                  <p className="mt-1 text-sm font-bold text-[#0B2457] tabular-nums sm:text-base">
                    {money(pendingCommissions)}
                  </p>
                </div>

                <div className="rounded-xl border border-[#153D8A]/20 bg-[#153D8A]/5 p-3">
                  <p className="text-[11px] font-semibold text-[#153D8A]">
                    Approved
                  </p>
                  <p className="mt-1 text-sm font-bold text-[#0B2457] tabular-nums sm:text-base">
                    {money(approvedCommissions)}
                  </p>
                </div>

                <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-3">
                  <p className="text-[11px] font-semibold text-emerald-700">
                    Paid
                  </p>
                  <p className="mt-1 text-sm font-bold text-[#0B2457] tabular-nums sm:text-base">
                    {money(paidCommissions)}
                  </p>
                </div>
              </div>
            </div>

            <div className="mt-5 rounded-xl border border-[#153D8A]/15 bg-[#F8FAFC] p-4">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h3 className="text-xs font-bold text-[#0B2457]">
                    Per-Registration Commission
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Fixed NGN per attributed traveller
                  </p>
                </div>

                <button
                  type="button"
                  role="switch"
                  aria-checked={commissionEnabled}
                  disabled={commissionLoading || commissionSaving}
                  onClick={() => setCommissionEnabled(!commissionEnabled)}
                  className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors disabled:opacity-50 ${
                    commissionEnabled ? "bg-[#F28C28]" : "bg-slate-300"
                  }`}
                >
                  <span
                    className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow-2xs transition ${
                      commissionEnabled ? "translate-x-4" : "translate-x-0"
                    }`}
                  />
                </button>
              </div>

              <div className="mt-3 flex items-center gap-2">
                <div className="relative w-32">
                  <span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-xs font-semibold text-[#153D8A]">
                    ₦
                  </span>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={commissionAmount}
                    onChange={(e) => setCommissionAmount(e.target.value)}
                    disabled={commissionLoading || commissionSaving}
                    className="w-full rounded-lg border border-slate-200 bg-white py-1.5 pl-6 pr-2.5 text-xs font-semibold text-[#0B2457] tabular-nums outline-none focus:border-[#153D8A]"
                    placeholder="500"
                  />
                </div>

                <button
                  type="button"
                  onClick={saveCommissionConfig}
                  disabled={commissionLoading || commissionSaving}
                  className="inline-flex w-fit shrink-0 items-center justify-center whitespace-nowrap rounded-lg bg-[#153D8A] px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-[#0B2457] disabled:opacity-50"
                >
                  {commissionSaving ? "Saving..." : "Save"}
                </button>
              </div>
            </div>
          </section>
        </div>

        <SalesCommissionWorkflow />

        {/* Sales Force Directory */}
        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xs">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
            <div>
              <h2 className="text-sm font-bold text-[#0B2457]">
                Sales Force Directory
              </h2>
              <p className="text-xs text-slate-500">
                {filteredSalespersons.length} of {salespeopleList.length} agents
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex w-fit shrink-0 rounded-lg border border-slate-200 bg-slate-50 p-0.5">
                {(["all", "active", "suspended"] as const).map((tab) => (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setFilter(tab)}
                    className={`w-fit shrink-0 whitespace-nowrap rounded-md px-2.5 py-1 text-xs font-semibold capitalize transition ${
                      filter === tab
                        ? "bg-[#153D8A] text-white"
                        : "text-slate-500 hover:text-[#0B2457]"
                    }`}
                  >
                    {tab}
                  </button>
                ))}
              </div>

              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search name or code..."
                className="w-52 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-800 outline-none placeholder:text-slate-400 focus:border-[#153D8A]"
              />
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[1050px] text-left">
              <thead>
                <tr className="border-b border-slate-100 bg-[#153D8A]/[0.03] text-[11px] font-semibold uppercase tracking-wider text-[#153D8A]">
                  <th className="px-6 py-2.5">Salesperson</th>
                  <th className="px-4 py-2.5">Email</th>
                  <th className="px-4 py-2.5">Code</th>
                  <th className="px-4 py-2.5 text-right">Travellers</th>
                  <th className="px-4 py-2.5 text-right">This Month</th>
                  <th className="px-4 py-2.5 text-right">Total Earned</th>
                  <th className="px-4 py-2.5 text-right">Outstanding</th>
                  <th className="px-4 py-2.5">Status</th>
                  <th className="px-6 py-2.5 text-right">Action</th>
                </tr>
              </thead>

              <tbody className="divide-y divide-slate-100 text-xs sm:text-sm">
                {filteredSalespersons.map((person) => (
                  <tr key={person.user_id} className="hover:bg-blue-50/30">
                    <td className="px-6 py-3">
                      <div className="flex items-center gap-2.5">
                        <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#153D8A]/10 text-xs font-bold text-[#153D8A]">
                          {(person.full_name || person.name || "S")
                            .charAt(0)
                            .toUpperCase()}
                        </div>
                        <div className="min-w-0">
                          <p className="truncate font-medium text-[#0B2457]">
                            {person.full_name || person.name || "Salesperson"}
                          </p>
                          <p className="truncate text-xs text-slate-400">
                            {person.phone || person.email || "No contact"}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-slate-600">
                      <span className="block max-w-[220px] truncate" title={person.email || ""}>
                        {person.email || "Not available"}
                      </span>
                    </td>


                    <td className="px-4 py-3">
                      <span className="rounded border border-[#F28C28]/30 bg-orange-50 px-1.5 py-0.5 font-mono text-xs font-semibold text-[#b96312]">
                        {person.salesperson_code}
                      </span>
                    </td>

                    <td className="px-4 py-3 text-right font-bold text-[#153D8A] tabular-nums">
                      {number(person.total_users)}
                    </td>

                    <td className="px-4 py-3 text-right text-slate-600 tabular-nums">
                      {number(person.month_users)}
                    </td>

                    <td className="px-4 py-3 text-right font-medium text-slate-700 tabular-nums">
                      {money(
                        (person.pending_commission || 0) +
                          (person.approved_commission || 0) +
                          (person.paid_commission || 0)
                      )}
                    </td>

                    <td className="px-4 py-3 text-right font-medium text-slate-700 tabular-nums">
                      {money(person.outstanding)}
                    </td>

                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-medium capitalize ${
                          person.status === "active"
                            ? "bg-emerald-50 text-emerald-700"
                            : "bg-rose-50 text-rose-700"
                        }`}
                      >
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${
                            person.status === "active"
                              ? "bg-emerald-500"
                              : "bg-rose-500"
                          }`}
                        />
                        {person.status}
                      </span>
                    </td>

                    <td className="px-6 py-3 text-right">
                      <button
                        type="button"
                        disabled={isPending}
                        onClick={() => toggleStatus(person)}
                        className={`inline-flex w-fit shrink-0 whitespace-nowrap rounded-md border px-2.5 py-1 text-xs font-medium transition disabled:opacity-50 ${
                          person.status === "active"
                            ? "border-slate-200 bg-white text-rose-600 hover:border-rose-200 hover:bg-rose-50"
                            : "border-[#153D8A]/25 bg-white text-[#153D8A] hover:bg-[#153D8A]/5"
                        }`}
                      >
                        {person.status === "active" ? "Suspend" : "Activate"}
                      </button>
                    </td>
                  </tr>
                ))}

                {filteredSalespersons.length === 0 && (
                  <tr>
                    <td
                      colSpan={9}
                      className="px-6 py-10 text-center text-xs text-slate-400"
                    >
                      No matching salespersons found.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>

        {/* Traveller Attribution */}
        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xs">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
            <div>
              <h2 className="text-sm font-bold text-[#0B2457]">
                Traveller Attribution
              </h2>
              <p className="text-xs text-slate-500">
                {number(filteredTravellers.length)} attributed records
              </p>
            </div>

            <input
              value={travellerSearch}
              onChange={(e) => setTravellerSearch(e.target.value)}
              placeholder="Search traveller or agent..."
              className="w-56 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-800 outline-none placeholder:text-slate-400 focus:border-[#153D8A]"
            />
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] text-left">
              <thead>
                <tr className="border-b border-slate-100 bg-[#153D8A]/[0.03] text-[11px] font-semibold uppercase tracking-wider text-[#153D8A]">
                  <th className="px-6 py-2.5">Traveller</th>
                  <th className="px-4 py-2.5">Phone</th>
                  <th className="px-4 py-2.5">Attributed Agent</th>
                  <th className="px-4 py-2.5">Sales Code</th>
                  <th className="px-6 py-2.5 text-right">Registered</th>
                </tr>
              </thead>

              <tbody className="divide-y divide-slate-100 text-xs sm:text-sm">
                {filteredTravellers.map((t, i) => (
                  <tr key={t.user_id || i} className="hover:bg-blue-50/30">
                    <td className="px-6 py-2.5 font-medium text-[#0B2457]">
                      {t.full_name || "Traveller"}
                    </td>
                    <td className="px-4 py-2.5 text-slate-600 tabular-nums">
                      {t.phone || "—"}
                    </td>
                    <td className="px-4 py-2.5 text-slate-600">
                      {t.salesperson_name || "—"}
                    </td>
                    <td className="px-4 py-2.5">
                      {t.salesperson_code ? (
                        <span className="rounded border border-[#F28C28]/30 bg-orange-50 px-1.5 py-0.5 font-mono text-xs font-semibold text-[#b96312]">
                          {t.salesperson_code}
                        </span>
                      ) : (
                        "—"
                      )}
                    </td>
                    <td className="px-6 py-2.5 text-right text-xs text-slate-500 tabular-nums">
                      {t.created_at
                        ? new Date(t.created_at).toLocaleDateString()
                        : "—"}
                    </td>
                  </tr>
                ))}

                {filteredTravellers.length === 0 && (
                  <tr>
                    <td
                      colSpan={5}
                      className="px-6 py-10 text-center text-xs text-slate-400"
                    >
                      No attributed traveller records found.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      {/* Create Salesperson Modal */}
      {showCreate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#071735]/55 p-4 backdrop-blur-2xs">
          <div className="w-full max-w-md overflow-hidden rounded-2xl border border-[#153D8A]/15 bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3.5">
              <div className="flex items-center gap-2">
                <span className="h-2 w-2 rounded-full bg-[#F28C28]" />
                <h2 className="text-sm font-bold text-[#0B2457]">
                  Add Salesperson
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setShowCreate(false)}
                className="w-fit shrink-0 rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              >
                ✕
              </button>
            </div>

            <div className="space-y-3 p-5">
              {[
                { label: "Full Name", key: "fullName", type: "text" },
                { label: "Email Address", key: "email", type: "email" },
                { label: "Phone Number", key: "phone", type: "tel" },
                {
                  label: "Initial Password (min. 12 chars)",
                  key: "password",
                  type: "password",
                },
              ].map((field) => (
                <div key={field.key}>
                  <label className="mb-1 block text-xs font-medium text-[#0B2457]">
                    {field.label}
                  </label>
                  <input
                    type={field.type}
                    value={form[field.key as keyof typeof form]}
                    onChange={(e) =>
                      setForm((current) => ({
                        ...current,
                        [field.key]: e.target.value,
                      }))
                    }
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm text-slate-900 outline-none focus:border-[#153D8A]"
                  />
                </div>
              ))}
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-slate-100 bg-slate-50 px-5 py-3">
              <button
                type="button"
                onClick={() => setShowCreate(false)}
                className="inline-flex w-fit shrink-0 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>

              <button
                type="button"
                disabled={
                  isPending ||
                  !form.fullName.trim() ||
                  !form.email.trim() ||
                  form.password.length < 12
                }
                onClick={submitCreate}
                className="inline-flex w-fit shrink-0 whitespace-nowrap rounded-lg bg-[#F28C28] px-3.5 py-1.5 text-xs font-bold text-[#0B2457] hover:bg-[#e07d1d] disabled:opacity-40"
              >
                {isPending ? "Creating..." : "Create Account"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}