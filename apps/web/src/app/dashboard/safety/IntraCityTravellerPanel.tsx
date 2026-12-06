"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { createSupabaseBrowserClient } from "@/lib/supabase-browser";

type PackageRow = {
  id: string;
  package_code: string;
  package_name: string;
  description: string;
  daily_price_minor: number | null;
  weekly_price_minor: number | null;
  monthly_price_minor: number | null;
  annual_price_minor: number | null;
  benefits: Record<string, unknown>;
};

type SubscriptionRow = {
  id: string;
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

const durations = ["daily", "weekly", "monthly", "annual"] as const;
type Duration = (typeof durations)[number];

const formatNaira = (minor: number) =>
  `₦${(minor / 100).toLocaleString("en-NG")}`;

const durationLabel = (value: string) =>
  value.charAt(0).toUpperCase() + value.slice(1);

export default function IntraCityTravellerPanel() {
  const supabase = useMemo(() => createSupabaseBrowserClient(), []);
  const [packages, setPackages] = useState<PackageRow[]>([]);
  const [subscriptions, setSubscriptions] = useState<SubscriptionRow[]>([]);
  const [packageCode, setPackageCode] = useState("standard");
  const [duration, setDuration] = useState<Duration>("monthly");
  const [city, setCity] = useState("");
  const [stateRegion, setStateRegion] = useState("");
  const [loading, setLoading] = useState(true);
  const [checkout, setCheckout] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    const [packageResult, subscriptionResult] = await Promise.all([
      supabase.from("tsc_intra_city_packages").select("*").eq("is_enabled", true).order("sort_order"),
      supabase.from("tsc_intra_city_subscriptions").select("*").order("created_at", { ascending: false }).limit(50),
    ]);

    if (packageResult.error || subscriptionResult.error) {
      console.error("Intra-City traveller data load failed:", packageResult.error, subscriptionResult.error);
      setError("Unable to load Intra-City packages or your subscription history. Please refresh.");
    } else {
      const rows = (packageResult.data ?? []) as PackageRow[];
      setPackages(rows);
      setSubscriptions((subscriptionResult.data ?? []) as SubscriptionRow[]);
      if (rows.length && !rows.some((row) => row.package_code === packageCode)) {
        setPackageCode(rows[0].package_code);
      }
      setError("");
    }
    setLoading(false);
  }, [supabase, packageCode]);

  useEffect(() => { void load(); }, [load]);

  useEffect(() => {
    const reference = new URLSearchParams(window.location.search).get("intra_city_reference");
    if (!reference) return;

    let cancelled = false;
    const verify = async () => {
      setMessage("Confirming your Intra-City payment securely…");
      setError("");
      try {
        const response = await fetch("/api/payments/paystack/verify", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ reference }),
        });
        const result = await response.json();
        if (cancelled) return;
        if (!response.ok || !result.success) {
          setError(result.message || "Payment verification is pending. Please refresh or contact support.");
          setMessage("");
          return;
        }
        setMessage("Payment verified. Your Intra-City subscription is active.");
        await load();
        const url = new URL(window.location.href);
        url.searchParams.delete("intra_city_reference");
        window.history.replaceState({}, "", url.toString());
      } catch {
        if (!cancelled) {
          setMessage("");
          setError("We could not confirm the payment yet. Please refresh to retry verification.");
        }
      }
    };
    void verify();
    return () => { cancelled = true; };
  }, [load]);

  const selectedPackage = packages.find((item) => item.package_code === packageCode);
  const priceField = `${duration}_price_minor` as
    | "daily_price_minor"
    | "weekly_price_minor"
    | "monthly_price_minor"
    | "annual_price_minor";
  const selectedPrice = selectedPackage?.[priceField] ?? null;

  async function startCheckout() {
    setError("");
    setMessage("");
    if (!selectedPackage) {
      setError("Please select an available package.");
      return;
    }
    if (!city.trim()) {
      setError("Enter the city where you want your Intra-City protection.");
      return;
    }
    if (!selectedPrice || selectedPrice <= 0) {
      setError("This package duration is not currently available. Please choose another duration.");
      return;
    }

    setCheckout(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session?.access_token) {
        setError("Your session has expired. Please sign in again.");
        setCheckout(false);
        return;
      }

      const response = await fetch("/api/payments/paystack/intra-city/initialize", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({
          packageCode,
          duration,
          city: city.trim(),
          stateRegion: stateRegion.trim() || null,
          countryCode: "NG",
          platform: "web",
        }),
      });
      const result = await response.json();
      if (!response.ok || !result.success || !result.authorizationUrl) {
        setError(result.message || "Unable to start payment. Please try again.");
        setCheckout(false);
        return;
      }
      window.location.assign(result.authorizationUrl);
    } catch (checkoutError) {
      console.error("Intra-City checkout failed:", checkoutError);
      setError("Unable to connect to the payment service. Please try again.");
      setCheckout(false);
    }
  }

  return (
    <section className="mb-8 rounded-3xl border border-orange-200 bg-white p-5 shadow-sm sm:p-7">
      <div className="mb-6">
        <p className="text-xs font-extrabold tracking-[1.5px] text-orange-600">TSC · PROTECTION FOR EVERY POCKET</p>
        <h2 className="mt-1 text-xl font-extrabold text-[#071D49] sm:text-2xl">Intra-City Protection</h2>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-600">
          Protect qualifying journeys within your selected covered city while your subscription is active.
          Single-journey long-distance protection is purchased separately.
        </p>
      </div>

      {message && <div role="status" className="mb-4 rounded-xl bg-emerald-50 p-3 text-sm font-semibold text-emerald-800">{message}</div>}
      {error && <div role="alert" className="mb-4 rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</div>}

      {loading ? <p className="py-6 text-sm text-slate-500">Loading available protection packages…</p> : (
        <>
          {!packages.length ? (
            <p className="rounded-xl bg-slate-50 p-4 text-sm text-slate-600">There are no Intra-City packages available at the moment.</p>
          ) : (
            <>
              <div className="grid gap-3 md:grid-cols-3">
                {packages.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setPackageCode(item.package_code)}
                    className={`rounded-2xl border p-4 text-left transition ${packageCode === item.package_code ? "border-orange-400 bg-orange-50 ring-2 ring-orange-100" : "border-slate-200 bg-white hover:border-orange-200"}`}
                  >
                    <span className="text-xs font-extrabold uppercase tracking-wider text-orange-600">{item.package_code}</span>
                    <h3 className="mt-1 text-lg font-extrabold text-[#071D49]">{item.package_name}</h3>
                    <p className="mt-1 text-xs leading-5 text-slate-500">{item.description}</p>
                    <p className="mt-3 text-xs font-bold text-slate-600">
                      {item.monthly_price_minor ? `${formatNaira(item.monthly_price_minor)} / month` : "Monthly price unavailable"}
                    </p>
                    <span className="mt-3 inline-block text-xs font-bold text-orange-700">{packageCode === item.package_code ? "Selected ✓" : "Choose package"}</span>
                  </button>
                ))}
              </div>

              {selectedPackage && (
                <div className="mt-5 grid gap-5 lg:grid-cols-[1fr_1fr]">
                  <div className="rounded-2xl bg-slate-50 p-4 sm:p-5">
                    <h3 className="font-extrabold text-[#071D49]">Package benefits</h3>
                    <ul className="mt-3 grid gap-2 text-sm text-slate-700">
                      {Object.entries(selectedPackage.benefits ?? {}).map(([key, value]) => (
                        <li key={key} className="flex items-start gap-2">
                          <span className="font-bold text-emerald-600">✓</span>
                          <span><strong>{key.replace(/_/g, " ")}</strong>: {typeof value === "boolean" ? (value ? "Included" : "Not included") : String(value)}</span>
                        </li>
                      ))}
                    </ul>
                    <p className="mt-4 text-xs leading-5 text-slate-500">
                      Financial accident benefits and emergency services remain subject to applicable policy limits,
                      approved operational arrangements and eligibility terms.
                    </p>
                  </div>

                  <div className="rounded-2xl border border-slate-200 p-4 sm:p-5">
                    <h3 className="font-extrabold text-[#071D49]">Choose your subscription</h3>
                    <div className="mt-4 grid grid-cols-2 gap-3">
                      <label className="grid gap-1 text-xs font-bold text-slate-600">
                        Duration
                        <select value={duration} onChange={(event) => setDuration(event.target.value as Duration)} className="rounded-xl border border-slate-300 bg-white px-3 py-3 text-sm">
                          {durations.map((item) => <option key={item} value={item}>{durationLabel(item)}</option>)}
                        </select>
                      </label>
                      <label className="grid gap-1 text-xs font-bold text-slate-600">
                        Covered city
                        <input value={city} onChange={(event) => setCity(event.target.value)} placeholder="e.g. Lagos" className="min-w-0 rounded-xl border border-slate-300 px-3 py-3 text-sm" />
                      </label>
                    </div>
                    <label className="mt-3 grid gap-1 text-xs font-bold text-slate-600">
                      State
                      <input value={stateRegion} onChange={(event) => setStateRegion(event.target.value)} placeholder="e.g. Lagos State" className="rounded-xl border border-slate-300 px-3 py-3 text-sm" />
                    </label>
                    <div className="mt-5 rounded-xl bg-[#071D49] p-4 text-white">
                      <p className="text-xs font-semibold text-blue-100">Subscription price</p>
                      <p className="mt-1 text-2xl font-extrabold">{selectedPrice ? formatNaira(selectedPrice) : "Not configured"}</p>
                      <p className="mt-1 text-xs text-blue-100">{durationLabel(duration)} · {selectedPackage.package_name}</p>
                    </div>
                    <button type="button" onClick={() => void startCheckout()} disabled={checkout || !selectedPrice} className="mt-4 w-full rounded-xl bg-[#F28C28] px-5 py-3.5 text-sm font-extrabold text-white shadow-sm transition hover:bg-orange-600 disabled:cursor-not-allowed disabled:opacity-50">
                      {checkout ? "Connecting to Paystack…" : "Continue to secure payment"}
                    </button>
                    <p className="mt-3 text-center text-xs leading-5 text-slate-500">Coverage activates only after payment is independently verified.</p>
                  </div>
                </div>
              )}
            </>
          )}
        </>
      )}

      <div className="mt-8">
        <div className="mb-3 flex items-center justify-between gap-2">
          <h3 className="font-extrabold text-[#071D49]">My Intra-City subscriptions</h3>
          <button type="button" onClick={() => void load()} className="text-xs font-bold text-orange-700">Refresh</button>
        </div>
        <div className="overflow-x-auto rounded-xl border border-slate-200">
          <table className="w-full min-w-[650px] text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500"><tr>{["Package", "Duration", "Covered city", "Amount", "Status", "Valid until"].map((item) => <th key={item} className="px-3 py-3">{item}</th>)}</tr></thead>
            <tbody>
              {subscriptions.map((item) => (
                <tr key={item.id} className="border-t border-slate-100">
                  <td className="px-3 py-3 font-semibold capitalize">{item.package_code}</td>
                  <td className="px-3 py-3 capitalize">{item.duration}</td>
                  <td className="px-3 py-3">{item.city}{item.state_region ? `, ${item.state_region}` : ""}</td>
                  <td className="px-3 py-3">{formatNaira(item.amount_minor)}</td>
                  <td className="px-3 py-3"><span className="rounded-full bg-slate-100 px-2 py-1 text-xs font-bold capitalize">{item.status.replace(/_/g, " ")}</span></td>
                  <td className="px-3 py-3">{item.ends_at ? new Date(item.ends_at).toLocaleDateString() : "—"}</td>
                </tr>
              ))}
              {!subscriptions.length && <tr><td colSpan={6} className="px-3 py-7 text-center text-slate-500">You have no Intra-City subscriptions yet.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}
