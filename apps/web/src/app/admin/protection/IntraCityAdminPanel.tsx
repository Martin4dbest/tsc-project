"use client";

import { useCallback, useEffect, useState } from "react";
import { getIntraCityAdminData, updateIntraCityPackage } from "./intra-city-actions";

type PackageRow = {
  id: string;
  package_code: string;
  package_name: string;
  daily_price_minor: number | null;
  weekly_price_minor: number | null;
  monthly_price_minor: number | null;
  annual_price_minor: number | null;
  is_enabled: boolean;
  description: string;
};

type SubscriptionRow = {
  id: string;
  traveller_name: string;
  traveller_phone: string;
  package_name?: string;
  package_code: string;
  duration: string;
  city: string;
  state_region: string | null;
  amount_minor: number;
  status: string;
  starts_at: string | null;
  ends_at: string | null;
  created_at: string;
};

const naira = (minor: number | null) =>
  minor === null ? "Not configured" : `₦${(minor / 100).toLocaleString("en-NG")}`;

const inputClass = "w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900";
const labelClass = "grid gap-1 text-xs font-semibold text-slate-600";

export default function IntraCityAdminPanel() {
  const [packages, setPackages] = useState<PackageRow[]>([]);
  const [subscriptions, setSubscriptions] = useState<SubscriptionRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    const result = await getIntraCityAdminData();
    if (result.success) {
      setPackages(result.packages as PackageRow[]);
      setSubscriptions(result.subscriptions as SubscriptionRow[]);
      setError("");
    } else {
      setError(result.message);
    }
    setLoading(false);
  }, []);

  useEffect(() => { void load(); }, [load]);

  async function save(form: FormData, item: PackageRow) {
    setSaving(item.id);
    setMessage("");
    setError("");
    const readPrice = (key: string) => {
      const value = String(form.get(key) ?? "").trim();
      if (!value) return null;
      const number = Number(value.replace(/,/g, ""));
      return Number.isSafeInteger(number) && number > 0 ? number : NaN;
    };
    const daily = readPrice("daily");
    const weekly = readPrice("weekly");
    const monthly = readPrice("monthly");
    const annual = readPrice("annual");

    if ([daily, weekly, monthly, annual].some((v) => typeof v === "number" && !Number.isFinite(v))) {
      setError("Enter valid whole-number prices in naira.");
      setSaving("");
      return;
    }

    const result = await updateIntraCityPackage({
      id: item.id,
      daily,
      weekly,
      monthly,
      annual,
      enabled: form.get("enabled") === "on",
    });
    if (result.success) {
      setMessage(result.message);
      await load();
    } else {
      setError(result.message);
    }
    setSaving("");
  }

  return (
    <section className="mb-8 rounded-2xl border border-orange-200 bg-white p-5 shadow-sm sm:p-7">
      <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs font-extrabold tracking-widest text-orange-600">TSC · INTRA-CITY PROTECTION</p>
          <h2 className="mt-1 text-xl font-extrabold text-[#071D49]">Packages, pricing & subscriptions</h2>
          <p className="mt-1 text-sm text-slate-500">Manage prices in naira. Blank annual prices remain unavailable for purchase.</p>
        </div>
        <button type="button" onClick={() => void load()} className="rounded-lg border px-3 py-2 text-sm font-bold text-slate-700">Refresh records</button>
      </div>

      {message && <p role="status" className="mb-3 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">{message}</p>}
      {error && <p role="alert" className="mb-3 rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      {loading ? <p className="py-6 text-sm text-slate-500">Loading Intra-City records…</p> : (
        <>
          <div className="grid gap-4 lg:grid-cols-3">
            {packages.map((item) => (
              <form key={item.id} action={(form) => void save(form, item)} className="rounded-xl border border-slate-200 p-4">
                <div className="mb-3 flex items-center justify-between gap-2">
                  <div>
                    <h3 className="font-extrabold text-[#071D49]">{item.package_name}</h3>
                    <p className="text-xs uppercase tracking-wide text-slate-500">{item.package_code}</p>
                  </div>
                  <span className={`rounded-full px-2 py-1 text-xs font-bold ${item.is_enabled ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-600"}`}>{item.is_enabled ? "Enabled" : "Disabled"}</span>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  {([
                    ["daily", "Daily", item.daily_price_minor],
                    ["weekly", "Weekly", item.weekly_price_minor],
                    ["monthly", "Monthly", item.monthly_price_minor],
                    ["annual", "Annual", item.annual_price_minor],
                  ] as const).map(([key, title, price]) => (
                    <label key={key} className={labelClass}>
                      {title} (₦)
                      <input name={key} type="number" min="1" step="1" defaultValue={price === null ? "" : price / 100} placeholder="Not set" className={inputClass} />
                    </label>
                  ))}
                </div>
                <label className="mt-4 flex items-center gap-2 text-sm font-semibold text-slate-700">
                  <input type="checkbox" name="enabled" defaultChecked={item.is_enabled} />
                  Make package available
                </label>
                <button disabled={saving === item.id} className="mt-4 w-full rounded-lg bg-[#071D49] px-4 py-2.5 text-sm font-bold text-white disabled:opacity-50">
                  {saving === item.id ? "Saving…" : "Save package"}
                </button>
                <p className="mt-3 text-xs leading-5 text-slate-500">{item.description}</p>
              </form>
            ))}
          </div>

          <div className="mt-8">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-extrabold text-[#071D49]">Intra-City subscription records</h3>
              <span className="text-xs text-slate-500">{subscriptions.length} latest records</span>
            </div>
            <div className="overflow-x-auto rounded-xl border border-slate-200">
              <table className="w-full min-w-[900px] text-left text-sm">
                <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                  <tr>{["Traveller", "Package", "Duration", "City", "Amount", "Status", "Coverage period"].map((v) => <th key={v} className="px-3 py-3">{v}</th>)}</tr>
                </thead>
                <tbody>
                  {subscriptions.map((item) => (
                    <tr key={item.id} className="border-t border-slate-100">
                      <td className="px-3 py-3"><strong>{item.traveller_name}</strong><div className="text-xs text-slate-500">{item.traveller_phone}</div></td>
                      <td className="px-3 py-3 capitalize">{item.package_code}</td>
                      <td className="px-3 py-3 capitalize">{item.duration}</td>
                      <td className="px-3 py-3">{item.city}{item.state_region ? `, ${item.state_region}` : ""}</td>
                      <td className="px-3 py-3">{naira(item.amount_minor)}</td>
                      <td className="px-3 py-3"><span className="rounded-full bg-slate-100 px-2 py-1 text-xs font-bold">{item.status.replace(/_/g, " ")}</span></td>
                      <td className="px-3 py-3 text-xs text-slate-600">{item.starts_at ? new Date(item.starts_at).toLocaleString() : "—"}<div>to {item.ends_at ? new Date(item.ends_at).toLocaleString() : "—"}</div></td>
                    </tr>
                  ))}
                  {!subscriptions.length && <tr><td colSpan={7} className="px-3 py-8 text-center text-slate-500">No Intra-City subscriptions yet.</td></tr>}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </section>
  );
}
