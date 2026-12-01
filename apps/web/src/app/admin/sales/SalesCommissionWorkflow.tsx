"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import {
  getSalesCommissionWorkflow,
  approveSalesCommission,
  voidSalesCommission,
  recordSalesCommissionPayout,
  initiateSalesCommissionBankTransfer,
  verifySalesCommissionBankTransfer,
} from "./sales-actions";

type Commission = {
  id: string;
  salesperson_id: string;
  traveller_id: string;
  commission_amount: number;
  currency?: string;
  status: string;
  created_at?: string;
  approved_at?: string;
  salesperson_name?: string;
  salesperson_code?: string;
  traveller_name?: string;
  traveller_phone?: string;
};

type Payout = {
  id: string;
  salesperson_id: string;
  amount: number;
  currency?: string;
  payout_reference?: string;
  notes?: string;
  paid_at?: string;
  salesperson_name?: string;
  salesperson_code?: string;
  recorder_name?: string;
  commissions?: Commission[];
};

type TransferItem = {
  id: string;
  commission_id: string;
  amount: number;
  status: string;
  commission?: Commission;
};

type Transfer = {
  id: string;
  salesperson_id: string;
  amount: number;
  currency?: string;
  reference: string;
  status: string;
  failure_reason?: string;
  paystack_transfer_code?: string;
  initiated_at?: string;
  completed_at?: string;
  created_at?: string;
  salesperson_name?: string;
  salesperson_code?: string;
  items?: TransferItem[];
};

const money = (amount: number, currency = "NGN") =>
  new Intl.NumberFormat("en-NG", {
    style: "currency",
    currency,
    maximumFractionDigits: 2,
  }).format(Number(amount || 0));

const dateLabel = (date?: string) =>
  date ? new Date(date).toLocaleString() : "—";

export default function SalesCommissionWorkflow() {
  const [commissions, setCommissions] = useState<Commission[]>([]);
  const [payouts, setPayouts] = useState<Payout[]>([]);
  const [transfers, setTransfers] = useState<Transfer[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedSalesperson, setSelectedSalesperson] = useState("");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [reference, setReference] = useState("");
  const [notes, setNotes] = useState("");
  const [tab, setTab] = useState<"pending" | "approved" | "paid">("pending");
  const [feedback, setFeedback] = useState("");
  const [transferReference, setTransferReference] = useState("");
  const [transferStatus, setTransferStatus] = useState("");
  const [isPending, startTransition] = useTransition();

  async function refresh() {
    setLoading(true);
    try {
      const result = await getSalesCommissionWorkflow();
      if (result?.success) {
        setCommissions(result.commissions || []);
        setPayouts(result.payouts || []);
        setTransfers(result.transfers || []);
      } else {
        setFeedback(result?.error || "Unable to load commissions.");
      }
    } catch {
      setFeedback("Unable to load commission records.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    refresh();
  }, []);

  const approved = commissions.filter((c) => c.status === "approved");
  const pending = commissions.filter((c) => c.status === "pending");
  const paid = commissions.filter((c) => c.status === "paid");
  const voided = commissions.filter((c) => c.status === "void");

  const salespersonOptions = useMemo(() => {
    const map = new Map<string, string>();
    commissions.forEach((c) =>
      map.set(c.salesperson_id, c.salesperson_name || c.salesperson_id)
    );
    payouts.forEach((p) =>
      map.set(p.salesperson_id, p.salesperson_name || p.salesperson_id)
    );
    return [...map.entries()];
  }, [commissions, payouts]);

  const approvedForPerson = approved.filter(
    (c) => !selectedSalesperson || c.salesperson_id === selectedSalesperson
  );

  const selected = approvedForPerson.filter((c) => selectedIds.includes(c.id));
  const selectedTotal = selected.reduce(
    (sum, c) => sum + Number(c.commission_amount || 0),
    0
  );

  const toggleSelected = (id: string) =>
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );

  function handleApprove(id: string) {
    startTransition(async () => {
      setFeedback("");
      const result = await approveSalesCommission(id);
      setFeedback(result?.success ? "Commission approved." : result?.error || "Approval failed.");
      if (result?.success) await refresh();
    });
  }

  function handleVoid(id: string) {
    if (!confirm("Void this pending commission?")) return;
    startTransition(async () => {
      setFeedback("");
      const result = await voidSalesCommission(id);
      setFeedback(result?.success ? "Commission voided." : result?.error || "Unable to void.");
      if (result?.success) await refresh();
    });
  }

  function handlePayout() {
    if (!selectedSalesperson || !selected.length || !reference.trim()) {
      setFeedback("Select a salesperson, commissions and enter a payment reference.");
      return;
    }

    startTransition(async () => {
      setFeedback("");
      const result = await recordSalesCommissionPayout({
        salespersonId: selectedSalesperson,
        commissionIds: selected.map((c) => c.id),
        reference: reference.trim(),
        notes: notes.trim(),
      });

      setFeedback(result?.success ? "Payout successfully recorded." : result?.error || "Payout failed.");
      if (result?.success) {
        setSelectedIds([]);
        setReference("");
        setNotes("");
        await refresh();
      }
    });
  }

  const card = "rounded-2xl border border-slate-200 bg-white p-4 shadow-sm";

  function handleBankTransfer() {
    if (!selectedSalesperson || !selected.length) {
      setFeedback("Select salesperson and commissions.");
      return;
    }
    if (!confirm("Initiate transfer of " + money(selectedTotal) + "?")) return;

    startTransition(async () => {
      setFeedback("");
      const r = await initiateSalesCommissionBankTransfer({
        salespersonId: selectedSalesperson,
        commissionIds: selected.map((c) => c.id),
      });
      setFeedback(r?.message || r?.error || "");
      if (r?.success) {
        setTransferReference(r.reference || "");
        setTransferStatus(r.status || "processing");
        setSelectedIds([]);
        await refresh();
      }
    });
  }
  function handleVerifyTransfer(reference: string) {
    startTransition(async () => {
      setFeedback("");
      const r = await verifySalesCommissionBankTransfer(reference);
      setFeedback(r?.message || r?.error || "");
      if (r?.success) await refresh();
    });
  }

  const button =
    "rounded-xl px-4 py-2.5 text-sm font-bold transition disabled:opacity-50";
  const input =
    "w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100";

  return (
    <section className="mt-8 space-y-5 rounded-3xl border border-indigo-100 bg-gradient-to-br from-slate-50 to-indigo-50/50 p-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-black text-slate-900 sm:text-2xl">
            Commission Management
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            Review, approve and pay salesperson commissions.
          </p>
        </div>
        <button
          onClick={refresh}
          disabled={loading || isPending}
          className={`${button} border border-slate-200 bg-white text-slate-700 hover:bg-slate-50`}
        >
          ↻ Refresh
        </button>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          ["Pending Approval", pending.length, "text-amber-700"],
          ["Approved", approved.length, "text-indigo-700"],
          ["Paid Commissions", paid.length, "text-emerald-700"],
          ["Voided", voided.length, "text-slate-500"],
        ].map(([label, value, color]) => (
          <div key={String(label)} className={card}>
            <p className="text-xs font-semibold text-slate-500">{label}</p>
            <p className={`mt-2 text-2xl font-black ${color}`}>{value}</p>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap gap-2">
        {(["pending", "approved", "paid"] as const).map((key) => (
          <button
            key={key}
            onClick={() => setTab(key)}
            className={`${button} ${
              tab === key
                ? "bg-indigo-700 text-white shadow"
                : "border border-slate-200 bg-white text-slate-600"
            }`}
          >
            {key === "pending"
              ? `Pending (${pending.length})`
              : key === "approved"
                ? `Approved (${approved.length})`
                : `Paid History (${payouts.length})`}
          </button>
        ))}
      </div>

      {feedback && (
        <div className="rounded-xl border border-indigo-100 bg-white px-4 py-3 text-sm font-medium text-indigo-800">
          {feedback}
        </div>
      )}

      {loading ? (
        <div className="py-10 text-center text-sm text-slate-500">
          Loading commission records…
        </div>
      ) : tab === "pending" ? (
        <div className="space-y-3">
          {pending.length === 0 ? (
            <div className={card + " text-center text-slate-500"}>
              No commissions awaiting approval.
            </div>
          ) : pending.map((c) => (
            <div key={c.id} className={card}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="font-bold text-slate-900">{c.salesperson_name || "Salesperson"}</p>
                  <p className="text-xs text-slate-500">{c.salesperson_code || ""}</p>
                  <p className="mt-2 text-sm text-slate-700">
                    Traveller: <strong>{c.traveller_name || "Traveller"}</strong>
                  </p>
                  <p className="text-xs text-slate-500">{c.traveller_phone || ""}</p>
                  <p className="mt-2 text-xs text-slate-400">{dateLabel(c.created_at)}</p>
                </div>
                <p className="text-lg font-black text-amber-700">
                  {money(c.commission_amount, c.currency)}
                </p>
              </div>
              <div className="mt-4 flex gap-2">
                <button
                  disabled={isPending}
                  onClick={() => handleApprove(c.id)}
                  className={`${button} flex-1 bg-emerald-600 text-white hover:bg-emerald-700`}
                >
                  Approve
                </button>
                <button
                  disabled={isPending}
                  onClick={() => handleVoid(c.id)}
                  className={`${button} border border-red-200 bg-white text-red-600 hover:bg-red-50`}
                >
                  Void
                </button>
              </div>
            </div>
          ))}
        </div>
      ) : tab === "approved" ? (
        <div className="space-y-4">
          <div className={card}>
            <label className="mb-2 block text-sm font-bold text-slate-700">
              Salesperson for payout
            </label>
            <select
              className={input}
              value={selectedSalesperson}
              onChange={(e) => {
                setSelectedSalesperson(e.target.value);
                setSelectedIds([]);
              }}
            >
              <option value="">Select salesperson…</option>
              {salespersonOptions.map(([id, name]) => (
                <option key={id} value={id}>{name}</option>
              ))}
            </select>
          </div>

          {selectedSalesperson && (
            <>
              <div className="space-y-2">
                {approvedForPerson.map((c) => (
                  <label key={c.id} className={`${card} flex cursor-pointer items-start gap-3`}>
                    <input
                      type="checkbox"
                      className="mt-1 h-4 w-4 accent-indigo-600"
                      checked={selectedIds.includes(c.id)}
                      onChange={() => toggleSelected(c.id)}
                    />
                    <div className="min-w-0 flex-1">
                      <p className="font-bold text-slate-800">{c.traveller_name || "Traveller"}</p>
                      <p className="text-xs text-slate-500">{dateLabel(c.approved_at || c.created_at)}</p>
                    </div>
                    <strong className="text-indigo-700">{money(c.commission_amount, c.currency)}</strong>
                  </label>
                ))}
                {approvedForPerson.length === 0 && (
                  <div className={`${card} text-center text-slate-500`}>
                    No approved commissions for this salesperson.
                  </div>
                )}
              </div>

              {selected.length > 0 && (
                <div className={`${card} space-y-4 border-indigo-200`}>
                  <div className="flex justify-between gap-3">
                    <span className="font-bold text-slate-700">
                      {selected.length} commissions selected
                    </span>
                    <strong className="text-xl text-indigo-700">{money(selectedTotal)}</strong>
                  </div>
                  <input
                    className={input}
                    placeholder="Payment reference (required)"
                    value={reference}
                    onChange={(e) => setReference(e.target.value)}
                  />
                  <textarea
                    className={input}
                    placeholder="Payment notes (optional)"
                    rows={3}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                  />
                  <button
                    disabled={isPending || !reference.trim()}
                    onClick={handlePayout}
                    className={`${button} w-full bg-indigo-700 text-white hover:bg-indigo-800`}
                  >
                    {isPending ? "Processing…" : `Record Payout · ${money(selectedTotal)}`}
                  </button>
                  <button
                    disabled={isPending || !selected.length}
                    onClick={handleBankTransfer}
                    className={`${button} w-full bg-emerald-700 text-white hover:bg-emerald-800`}
                  >
                    {isPending ? "Processing…" : `Initiate Bank Transfer · ${money(selectedTotal)}`}
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {payouts.length === 0 ? (
            <div className={`${card} text-center text-slate-500`}>No payouts recorded yet.</div>
          ) : payouts.map((p) => (
            <div key={p.id} className={card}>
              <div className="flex flex-wrap justify-between gap-3">
                <div>
                  <p className="font-bold text-slate-900">{p.salesperson_name || "Salesperson"}</p>
                  <p className="text-xs text-slate-500">{p.salesperson_code || ""}</p>
                  <p className="mt-1 text-xs text-slate-500">Ref: {p.payout_reference || "—"}</p>
                  <p className="text-xs text-slate-400">{dateLabel(p.paid_at)}</p>
                </div>
                <strong className="text-lg text-emerald-700">{money(p.amount, p.currency)}</strong>
              </div>
              {p.notes && (
                <p className="mt-3 rounded-lg bg-slate-50 p-3 text-sm text-slate-600">{p.notes}</p>
              )}
              <div className="mt-3 border-t border-slate-100 pt-3">
                <p className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-500">
                  Included commissions
                </p>
                {(p.commissions || []).map((c) => (
                  <div key={c.id} className="flex justify-between gap-3 py-1 text-sm">
                    <span className="text-slate-600">{c.traveller_name || "Traveller"}</span>
                    <span className="font-semibold text-slate-700">{money(c.commission_amount, c.currency)}</span>
                  </div>
                ))}
                <p className="mt-2 text-xs text-slate-400">
                  Recorded by: {p.recorder_name || "Admin"}
                </p>
              </div>
            </div>
          ))}
        </div>
      )}
      <div className="mt-6 space-y-4 rounded-2xl border border-emerald-200 bg-white p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-lg font-black text-slate-900">Bank Transfer History</h3>
            <p className="text-sm text-slate-500">Paystack commission transfers and verification</p>
          </div>
          <span className="rounded-full bg-slate-100 px-3 py-1 text-sm font-bold text-slate-700">
            {transfers.length} transfers
          </span>
        </div>

        {transfers.length === 0 ? (
          <div className="rounded-xl bg-slate-50 p-5 text-center text-sm text-slate-500">
            No bank transfers recorded yet.
          </div>
        ) : transfers.map((t) => (
          <div key={t.id} className="rounded-xl border border-slate-200 p-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="font-bold text-slate-900">{t.salesperson_name || "Salesperson"}</p>
                <p className="text-xs text-slate-500">{t.salesperson_code || ""}</p>
                <p className="mt-2 break-all text-xs text-slate-500">Ref: {t.reference}</p>
                <p className="text-xs text-slate-400">{dateLabel(t.created_at || t.initiated_at)}</p>
                {t.paystack_transfer_code && (
                  <p className="mt-1 text-xs text-slate-500">Paystack code: {t.paystack_transfer_code}</p>
                )}
              </div>
              <div className="text-right">
                <strong className="text-xl text-slate-900">{money(t.amount, t.currency)}</strong>
                <p className={`mt-1 inline-block rounded-full px-2.5 py-1 text-xs font-bold ${
                  t.status === "success"
                    ? "bg-emerald-100 text-emerald-700"
                    : t.status === "failed"
                      ? "bg-red-100 text-red-700"
                      : t.status === "reversed"
                        ? "bg-amber-100 text-amber-700"
                        : "bg-blue-100 text-blue-700"
                }`}>
                  {t.status.toUpperCase()}
                </p>
              </div>
            </div>

            {t.failure_reason && (
              <p className="mt-3 rounded-lg bg-red-50 p-3 text-sm text-red-700">
                {t.failure_reason}
              </p>
            )}

            <div className="mt-3 border-t border-slate-100 pt-3">
              <p className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-500">
                Included commissions ({t.items?.length || 0})
              </p>
              {(t.items || []).map((item) => (
                <div key={item.id} className="flex flex-wrap justify-between gap-2 py-1 text-sm">
                  <span className="text-slate-600">
                    {item.commission?.traveller_name || item.commission_id}
                  </span>
                  <span className="font-semibold text-slate-700">{money(item.amount, t.currency)}</span>
                </div>
              ))}
            </div>

            {(t.status === "pending" || t.status === "processing") && (
              <button
                disabled={isPending}
                onClick={() => handleVerifyTransfer(t.reference)}
                className={`${button} mt-3 w-full border border-blue-200 bg-blue-50 text-blue-700 hover:bg-blue-100`}
              >
                {isPending ? "Verifying…" : "↻ Verify Transfer Status"}
              </button>
            )}
          </div>
        ))}
      </div>
    </section>
  );
}
