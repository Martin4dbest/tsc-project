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
  icon,
  tone = "blue",
}: {
  label: string;
  value: string;
  detail: string;
  icon: string;
  tone?: "blue" | "orange" | "green" | "navy";
}) {
  const tones = {
    blue: "border-blue-100 bg-gradient-to-br from-blue-50 to-white text-[#153D8A]",
    orange:
      "border-orange-100 bg-gradient-to-br from-orange-50 to-white text-[#B96312]",
    green:
      "border-emerald-100 bg-gradient-to-br from-emerald-50 to-white text-emerald-700",
    navy: "border-slate-200 bg-gradient-to-br from-slate-100 to-white text-[#0B2457]",
  };

  return (
    <article
      className={`relative overflow-hidden rounded-2xl border p-5 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md ${tones[tone]}`}
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-bold uppercase tracking-wide opacity-70">
            {label}
          </p>
          <p className="mt-3 text-2xl font-black tracking-tight sm:text-3xl">
            {value}
          </p>
          <p className="mt-2 text-xs font-medium opacity-65">{detail}</p>
        </div>
        <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-white/80 text-xl shadow-sm">
          {icon}
        </span>
      </div>
      <div className="mt-5 h-1 w-12 rounded-full bg-[#F28C28]" />
    </article>
  );
}

function Heading({
  title,
  description,
  right,
}: {
  title: string;
  description?: string;
  right?: React.ReactNode;
}) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h2 className="text-base font-extrabold tracking-tight text-[#102B66] sm:text-lg">
          {title}
        </h2>
        {description && (
          <p className="mt-1 text-sm text-slate-500">{description}</p>
        )}
      </div>
      {right}
    </div>
  );
}

function Panel({
  children,
  className = "",
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section
      className={`rounded-2xl border border-slate-200 bg-white shadow-sm ${className}`}
    >
      {children}
    </section>
  );
}

export default function SalesManagementClient({
  salespeople,
  travellers,
}: Props) {
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("all");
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
          setCommissionAmount(
            String(result.settings.commission_value ?? 0)
          );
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

  const activeAgents = salespeopleList.filter(
    (s) => s.status === "active",
  );

  const totalRegistrations = salespeopleList.reduce(
    (sum, s) => sum + (s.total_users || 0),
    0,
  );

  const monthRegistrations = salespeopleList.reduce(
    (sum, s) => sum + (s.month_users || 0),
    0,
  );

  const pendingCommissions = salespeopleList.reduce(
    (sum, s) => sum + (s.pending_commission || 0),
    0,
  );

  const approvedCommissions = salespeopleList.reduce(
    (sum, s) => sum + (s.approved_commission || 0),
    0,
  );

  const paidCommissions = salespeopleList.reduce(
    (sum, s) => sum + (s.paid_commission || 0),
    0,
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
    [salespeopleList, search, filter],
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
    [travellersList, travellerSearch],
  );

  const leaderboard = [...salespeopleList].sort(
    (a, b) => (b.total_users || 0) - (a.total_users || 0),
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
        setForm({
          fullName: "",
          email: "",
          phone: "",
          password: "",
        });
        window.location.reload();
      } catch (error) {
        alert(
          error instanceof Error
            ? error.message
            : "Unable to create salesperson",
        );
      }
    });
  }

  function toggleStatus(person: Salesperson) {
    const next = person.status === "active" ? "suspended" : "active";

    if (
      !confirm(
        `Change ${person.full_name || person.name}'s status to ${next}?`,
      )
    ) {
      return;
    }

    startTransition(async () => {
      try {
        await setSalespersonStatus(person.user_id, next);
      } catch (error) {
        alert(
          error instanceof Error
            ? error.message
            : "Status update failed",
        );
      }
    });
  }

  return (
    <div className="min-h-screen bg-[#F3F6FB] text-slate-800">
      <div className="mx-auto max-w-[1680px] space-y-7 px-3 py-5 sm:px-6 lg:px-8 lg:py-8">
        {/* Premium TSC Hero */}
        <header className="relative overflow-hidden rounded-[28px] bg-gradient-to-br from-[#0B2457] via-[#153D8A] to-[#2854A4] p-5 text-white shadow-xl shadow-blue-950/15 sm:p-8">
          <div className="pointer-events-none absolute -right-20 -top-24 h-72 w-72 rounded-full border-[36px] border-white/[0.04]" />
          <div className="pointer-events-none absolute -bottom-28 right-28 h-60 w-60 rounded-full border-[24px] border-orange-300/[0.07]" />

          <div className="relative flex flex-col justify-between gap-6 xl:flex-row xl:items-end">
            <div>
              <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-orange-300/25 bg-orange-400/10 px-3 py-1.5 text-[10px] font-black uppercase tracking-[.2em] text-orange-200">
                <span className="h-1.5 w-1.5 rounded-full bg-[#F28C28]" />
                TSC Enterprise · Field Operations
              </div>

              <h1 className="text-2xl font-black tracking-tight sm:text-4xl">
                Sales Network Management
              </h1>

              <p className="mt-3 max-w-2xl text-sm leading-6 text-blue-100 sm:text-base">
                Manage your field representatives, track traveller registrations,
                review performance and oversee commission records from one central
                workspace.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <div className="rounded-xl border border-white/15 bg-white/10 px-4 py-3 backdrop-blur">
                <p className="text-[10px] font-bold uppercase tracking-widest text-blue-200">
                  Reporting period
                </p>
                <p className="mt-1 font-bold text-white">{monthName}</p>
              </div>

              <button
                onClick={() => setShowCreate(true)}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#F28C28] px-5 py-3 text-sm font-extrabold text-[#0B2457] shadow-lg shadow-orange-950/15 transition hover:bg-orange-300"
              >
                <span className="text-xl leading-none">＋</span>
                Add Salesperson
              </button>
            </div>
          </div>

          <div className="relative mt-7 flex flex-wrap gap-2 text-xs font-semibold text-blue-100">
            <span className="rounded-lg border border-white/10 bg-white/10 px-3 py-2">
              {number(salespeopleList.length)} sales accounts
            </span>
            <span className="rounded-lg border border-white/10 bg-white/10 px-3 py-2">
              {number(travellersList.length)} attributed travellers
            </span>
            <span className="rounded-lg border border-orange-200/20 bg-orange-400/10 px-3 py-2 text-orange-100">
              Commission engine · Tracking only
            </span>
          </div>
        </header>

        {/* KPI Cards */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-5">
          <StatCard
            label="Salespersons"
            value={number(salespeopleList.length)}
            detail="Total field representatives"
            icon="♙"
            tone="navy"
          />
          <StatCard
            label="Active Team"
            value={number(activeAgents.length)}
            detail="Enabled sales accounts"
            icon="✓"
            tone="green"
          />
          <StatCard
            label="Registrations"
            value={number(totalRegistrations)}
            detail="Total attributed travellers"
            icon="👥"
            tone="blue"
          />
          <StatCard
            label="This Month"
            value={number(monthRegistrations)}
            detail="Monthly registrations"
            icon="↗"
            tone="orange"
          />
          <StatCard
            label="Pending Commission"
            value={money(pendingCommissions)}
            detail="Awaiting processing"
            icon="₦"
            tone="navy"
          />
        </div>

        {/* Performance & Commission Overview */}
        <div className="grid grid-cols-1 gap-5 xl:grid-cols-3">
          <Panel className="p-5 sm:p-6 xl:col-span-2">
            <Heading
              title="Team Performance"
              description="Registration leaderboard · ranked by attributed traveller volume"
              right={
                <span className="rounded-full bg-blue-50 px-3 py-1.5 text-xs font-bold text-[#153D8A]">
                  Top {Math.min(7, leaderboard.length)} performers
                </span>
              }
            />

            <div className="space-y-5">
              {leaderboard.slice(0, 7).map((person, i) => {
                const max = Math.max(
                  1,
                  ...leaderboard.map((p) => p.total_users || 0),
                );
                const pct = ((person.total_users || 0) / max) * 100;

                return (
                  <div key={person.user_id}>
                    <div className="mb-2 flex items-center justify-between gap-3">
                      <div className="flex min-w-0 items-center gap-3">
                        <div
                          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-xs font-black ${
                            i === 0
                              ? "bg-orange-100 text-orange-700"
                              : "bg-blue-50 text-blue-700"
                          }`}
                        >
                          {String(i + 1).padStart(2, "0")}
                        </div>

                        <div className="min-w-0">
                          <p className="truncate text-sm font-bold text-slate-800">
                            {person.full_name || person.name || "Salesperson"}
                          </p>
                          <p className="text-xs text-slate-500">
                            {person.salesperson_code}
                          </p>
                        </div>
                      </div>

                      <span className="shrink-0 text-sm font-black text-[#153D8A]">
                        {number(person.total_users)}
                      </span>
                    </div>

                    <div className="h-2.5 overflow-hidden rounded-full bg-slate-100">
                      <div
                        className={`h-full rounded-full ${
                          i === 0
                            ? "bg-gradient-to-r from-[#F28C28] to-amber-400"
                            : "bg-gradient-to-r from-[#153D8A] to-blue-400"
                        }`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}

              {leaderboard.length === 0 && (
                <div className="rounded-xl border border-dashed border-slate-200 py-12 text-center">
                  <p className="font-bold text-slate-500">
                    No sales performance data yet
                  </p>
                  <p className="mt-1 text-sm text-slate-400">
                    Salespeople will appear here once they are added.
                  </p>
                </div>
              )}
            </div>
          </Panel>

          {/* Commission Ledger */}
          <Panel className="p-5 sm:p-6">
            <Heading
              title="Commission Ledger"
              description="Recorded commission status totals"
            />

            <div className="space-y-3">
              <div className="rounded-xl border border-amber-100 bg-gradient-to-r from-amber-50 to-white p-4">
                <p className="text-xs font-bold uppercase tracking-wider text-amber-700">
                  Pending
                </p>
                <p className="mt-2 text-2xl font-black text-[#153D8A]">
                  {money(pendingCommissions)}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Awaiting approval
                </p>
              </div>

              <div className="rounded-xl border border-blue-100 bg-gradient-to-r from-blue-50 to-white p-4">
                <p className="text-xs font-bold uppercase tracking-wider text-blue-700">
                  Approved
                </p>
                <p className="mt-2 text-2xl font-black text-[#153D8A]">
                  {money(approvedCommissions)}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Ready for payout
                </p>
              </div>

              <div className="rounded-xl border border-emerald-100 bg-gradient-to-r from-emerald-50 to-white p-4">
                <p className="text-xs font-bold uppercase tracking-wider text-emerald-700">
                  Paid
                </p>
                <p className="mt-2 text-2xl font-black text-[#153D8A]">
                  {money(paidCommissions)}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Recorded payouts
                </p>
              </div>

              <div className="rounded-2xl border border-orange-200 bg-gradient-to-br from-orange-50 to-white p-4 sm:p-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-black text-[#102B66]">Registration Commission Settings</h3>
                    <p className="mt-1 text-xs leading-5 text-slate-600">Set the fixed commission earned for each new traveller registered through an active salesperson.</p>
                  </div>
                  <span className={`rounded-full px-3 py-1.5 text-xs font-extrabold ${commissionEnabled ? "bg-emerald-100 text-emerald-700" : "bg-slate-100 text-slate-600"}`}>
                    {commissionEnabled ? "GENERATION ACTIVE" : "GENERATION DISABLED"}
                  </span>
                </div>

                <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1.5 block text-xs font-bold text-slate-600">Commission per registration (₦)</label>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={commissionAmount}
                      onChange={(e) => setCommissionAmount(e.target.value)}
                      disabled={commissionLoading || commissionSaving}
                      className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-bold text-[#102B66] outline-none focus:border-orange-400 focus:ring-2 focus:ring-orange-100 disabled:opacity-60"
                      placeholder="e.g. 500"
                    />
                  </div>

                  <div className="flex items-end">
                    <label className="flex w-full cursor-pointer items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3">
                      <span>
                        <span className="block text-sm font-extrabold text-slate-700">Enable generation</span>
                        <span className="block text-xs text-slate-500">Create pending commissions automatically</span>
                      </span>
                      <input
                        type="checkbox"
                        checked={commissionEnabled}
                        onChange={(e) => setCommissionEnabled(e.target.checked)}
                        disabled={commissionLoading || commissionSaving}
                        className="h-5 w-5 accent-orange-500"
                      />
                    </label>
                  </div>
                </div>

                <div className="mt-3 rounded-xl bg-blue-50 p-3 text-xs leading-5 text-blue-800">
                  <strong>Trigger:</strong> Traveller registration · <strong>Type:</strong> Fixed amount · <strong>Currency:</strong> NGN. Each attributed registration generates one pending commission.
                </div>

                <button
                  type="button"
                  onClick={saveCommissionConfig}
                  disabled={commissionLoading || commissionSaving}
                  className="mt-4 inline-flex w-full items-center justify-center rounded-xl bg-[#153D8A] px-4 py-3 text-sm font-extrabold text-white transition hover:bg-[#0B2457] disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto"
                >
                  {commissionLoading ? "Loading settings..." : commissionSaving ? "Saving..." : "Save Commission Settings"}
                </button>
              </div>
            </div>
          </Panel>
        </div>

        <SalesCommissionWorkflow />
        {/* Salespersons */}
        <Panel>
          <div className="p-5 sm:p-6">
            <Heading
              title="Sales Force Directory"
              description="Manage salesperson accounts, monitor registration output and control access"
              right={
                <span className="rounded-lg bg-[#153D8A]/5 px-3 py-1.5 text-xs font-bold text-[#153D8A]">
                  {filteredSalespersons.length} shown · {salespeopleList.length} total
                </span>
              }
            />

            <div className="mb-5 flex flex-col gap-3 sm:flex-row">
              <div className="relative flex-1 sm:max-w-md">
                <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-slate-400">
                  ⌕
                </span>
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search name, code, phone or email..."
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 py-3 pl-10 pr-4 text-sm outline-none transition focus:border-[#F28C28] focus:ring-2 focus:ring-orange-100"
                />
              </div>

              <select
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
                className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm font-semibold text-slate-600 outline-none focus:border-[#F28C28] sm:w-48"
              >
                <option value="all">All accounts</option>
                <option value="active">Active only</option>
                <option value="suspended">Suspended only</option>
              </select>
            </div>

            <div className="overflow-x-auto rounded-xl border border-slate-100">
              <table className="w-full min-w-[1000px] text-left">
                <thead className="bg-[#F4F7FC]">
                  <tr className="text-[10px] font-black uppercase tracking-wider text-slate-500">
                    <th className="px-4 py-3.5">Salesperson</th>
                    <th className="px-4 py-3.5">Sales code</th>
                    <th className="px-4 py-3.5">Travellers</th>
                    <th className="px-4 py-3.5">This month</th>
                    <th className="px-4 py-3.5">Commission</th>
                    <th className="px-4 py-3.5">Outstanding</th>
                    <th className="px-4 py-3.5">Account</th>
                    <th className="px-4 py-3.5">Action</th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-slate-100">
                  {filteredSalespersons.map((person) => (
                    <tr
                      key={person.user_id}
                      className="transition hover:bg-blue-50/40"
                    >
                      <td className="px-4 py-3.5">
                        <div className="flex items-center gap-3">
                          <div className="flex h-10 w-10 items-center justify-center rounded-full bg-gradient-to-br from-blue-100 to-orange-100 font-black text-[#153D8A]">
                            {(person.full_name || person.name || "S")
                              .charAt(0)
                              .toUpperCase()}
                          </div>
                          <div>
                            <p className="text-sm font-bold text-slate-800">
                              {person.full_name || person.name || "Salesperson"}
                            </p>
                            <p className="text-xs text-slate-500">
                              {person.phone || person.email || "Contact not listed"}
                            </p>
                          </div>
                        </div>
                      </td>

                      <td className="px-4 py-3.5">
                        <span className="rounded-lg border border-orange-100 bg-orange-50 px-2.5 py-1.5 text-xs font-black tracking-wide text-orange-700">
                          {person.salesperson_code}
                        </span>
                      </td>

                      <td className="px-4 py-3.5 text-sm font-extrabold text-[#153D8A]">
                        {number(person.total_users)}
                      </td>

                      <td className="px-4 py-3.5 text-sm font-semibold text-slate-600">
                        {number(person.month_users)}
                      </td>

                      <td className="px-4 py-3.5 text-xs font-semibold text-slate-600">
                        {money(
                          (person.pending_commission || 0) +
                            (person.approved_commission || 0) +
                            (person.paid_commission || 0),
                        )}
                      </td>

                      <td className="px-4 py-3.5 text-xs font-semibold text-slate-600">
                        {money(person.outstanding)}
                      </td>

                      <td className="px-4 py-3.5">
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-bold ${
                            person.status === "active"
                              ? "bg-emerald-50 text-emerald-700"
                              : "bg-red-50 text-red-700"
                          }`}
                        >
                          <span
                            className={`h-1.5 w-1.5 rounded-full ${
                              person.status === "active"
                                ? "bg-emerald-500"
                                : "bg-red-500"
                            }`}
                          />
                          {person.status}
                        </span>
                      </td>

                      <td className="px-4 py-3.5">
                        <button
                          disabled={isPending}
                          onClick={() => toggleStatus(person)}
                          className={`rounded-lg border px-3 py-2 text-xs font-extrabold transition disabled:opacity-50 ${
                            person.status === "active"
                              ? "border-red-200 text-red-600 hover:bg-red-50"
                              : "border-emerald-200 text-emerald-700 hover:bg-emerald-50"
                          }`}
                        >
                          {person.status === "active" ? "Suspend" : "Activate"}
                        </button>
                      </td>
                    </tr>
                  ))}

                  {filteredSalespersons.length === 0 && (
                    <tr>
                      <td colSpan={8} className="px-4 py-14 text-center">
                        <p className="font-bold text-slate-600">
                          No matching salespersons
                        </p>
                        <p className="mt-1 text-sm text-slate-400">
                          Try changing your search or account filter.
                        </p>
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </Panel>

        {/* Traveller Attribution */}
        <Panel>
          <div className="p-5 sm:p-6">
            <Heading
              title="Traveller Attribution"
              description="Registration records credited to your field sales network"
              right={
                <span className="rounded-lg bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-700">
                  {number(filteredTravellers.length)} records
                </span>
              }
            />

            <input
              value={travellerSearch}
              onChange={(e) => setTravellerSearch(e.target.value)}
              placeholder="Search traveller or salesperson..."
              className="mb-5 w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm outline-none transition focus:border-[#F28C28] focus:ring-2 focus:ring-orange-100 sm:max-w-md"
            />

            <div className="overflow-x-auto rounded-xl border border-slate-100">
              <table className="w-full min-w-[700px] text-left">
                <thead className="bg-[#F4F7FC]">
                  <tr className="text-[10px] font-black uppercase tracking-wider text-slate-500">
                    <th className="px-4 py-3.5">Traveller</th>
                    <th className="px-4 py-3.5">Phone</th>
                    <th className="px-4 py-3.5">Salesperson</th>
                    <th className="px-4 py-3.5">Sales code</th>
                    <th className="px-4 py-3.5">Registration date</th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-slate-100">
                  {filteredTravellers.map((t, i) => (
                    <tr
                      key={t.user_id || i}
                      className="hover:bg-blue-50/40"
                    >
                      <td className="px-4 py-3 text-sm font-bold text-slate-800">
                        {t.full_name || "Traveller"}
                      </td>
                      <td className="px-4 py-3 text-sm text-slate-600">
                        {t.phone || "—"}
                      </td>
                      <td className="px-4 py-3 text-sm text-slate-600">
                        {t.salesperson_name || "—"}
                      </td>
                      <td className="px-4 py-3 text-xs font-bold text-orange-700">
                        {t.salesperson_code || "—"}
                      </td>
                      <td className="px-4 py-3 text-sm text-slate-500">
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
                        className="px-4 py-12 text-center text-sm text-slate-400"
                      >
                        No attributed traveller records found.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </Panel>

        <footer className="flex flex-wrap items-center justify-between gap-2 px-1 text-[10px] font-bold uppercase tracking-[.16em] text-slate-400">
          <span>Travellers Safety Covered · Sales Network</span>
          <span className="flex items-center gap-2">
            <span className="h-1.5 w-1.5 rounded-full bg-[#F28C28]" />
            Secure admin workspace
          </span>
        </footer>
      </div>

      {/* Create Modal */}
      {showCreate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#071735]/70 p-3 backdrop-blur-sm sm:p-5">
          <div className="w-full max-w-lg overflow-hidden rounded-2xl border border-blue-100 bg-white shadow-2xl">
            <div className="relative overflow-hidden bg-gradient-to-br from-[#0B2457] to-[#153D8A] px-6 py-6 text-white">
              <div className="absolute -right-10 -top-12 h-36 w-36 rounded-full border-[20px] border-white/5" />
              <p className="relative text-[10px] font-black uppercase tracking-[.2em] text-orange-200">
                TSC Field Sales Network
              </p>
              <h2 className="relative mt-1 text-xl font-black">
                Create Salesperson
              </h2>
              <p className="relative mt-1 text-sm text-blue-100">
                Create a managed account for a field representative.
              </p>
            </div>

            <div className="space-y-4 p-5 sm:p-6">
              {[
                { label: "Full Name", key: "fullName", type: "text" },
                { label: "Email Address", key: "email", type: "email" },
                { label: "Phone Number", key: "phone", type: "tel" },
                { label: "Initial Password", key: "password", type: "password" },
              ].map((field) => (
                <div key={field.key}>
                  <label className="mb-1.5 block text-xs font-bold text-slate-600">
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
                    placeholder={field.label}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm outline-none transition focus:border-[#F28C28] focus:ring-2 focus:ring-orange-100"
                  />
                </div>
              ))}

              <p className="rounded-xl bg-blue-50 p-3 text-xs leading-5 text-blue-800">
                Salesperson accounts are administrator-managed and receive access to
                their own dashboard.
              </p>

              <div className="flex flex-col-reverse gap-3 pt-1 sm:flex-row sm:justify-end">
                <button
                  type="button"
                  onClick={() => setShowCreate(false)}
                  className="rounded-xl border border-slate-200 px-5 py-3 text-sm font-bold text-slate-600 hover:bg-slate-50"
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
                  className="rounded-xl bg-[#F28C28] px-5 py-3 text-sm font-extrabold text-[#0B2457] transition hover:bg-orange-300 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  {isPending ? "Creating account..." : "Create Account"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
