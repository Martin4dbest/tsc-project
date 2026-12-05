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
  const [, setTransferReference] = useState("");
  const [, setTransferStatus] = useState("");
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
      setFeedback(
        result?.success
          ? "Commission approved."
          : result?.error || "Approval failed."
      );
      if (result?.success) await refresh();
    });
  }

  function handleVoid(id: string) {
    if (!confirm("Void this pending commission?")) return;
    startTransition(async () => {
      setFeedback("");
      const result = await voidSalesCommission(id);
      setFeedback(
        result?.success
          ? "Commission voided."
          : result?.error || "Unable to void."
      );
      if (result?.success) await refresh();
    });
  }

  function handlePayout() {
    if (!selectedSalesperson || !selected.length || !reference.trim()) {
      setFeedback(
        "Select a salesperson, commissions and enter a payment reference."
      );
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

      setFeedback(
        result?.success
          ? "Payout successfully recorded."
          : result?.error || "Payout failed."
      );
      if (result?.success) {
        setSelectedIds([]);
        setReference("");
        setNotes("");
        await refresh();
      }
    });
  }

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

  function handleVerifyTransfer(ref: string) {
    startTransition(async () => {
      setFeedback("");
      const r = await verifySalesCommissionBankTransfer(ref);
      setFeedback(r?.message || r?.error || "");
      if (r?.success) await refresh();
    });
  }

  const card =
    "rounded-2xl border border-slate-200/90 bg-white p-4 shadow-2xs sm:p-5";
  const btnBase =
    "inline-flex w-fit shrink-0 items-center justify-center whitespace-nowrap rounded-lg px-3.5 py-2 text-xs font-semibold transition disabled:cursor-not-allowed disabled:opacity-50";
  const input =
    "w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-[#153D8A] focus:ring-2 focus:ring-[#153D8A]/10";

  return (
    <section className="mt-6 space-y-5 rounded-2xl border border-[#153D8A]/15 bg-white p-4 shadow-2xs sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-md bg-[#153D8A]/10 px-2 py-0.5 text-[11px] font-semibold text-[#153D8A]">
            <span className="h-1.5 w-1.5 rounded-full bg-[#F28C28]" />
            Commission Payouts
          </span>
          <h2 className="mt-1.5 text-lg font-bold tracking-tight text-[#0B2457] sm:text-xl">
            Commission Management
          </h2>
          <p className="mt-0.5 text-xs text-slate-500 sm:text-sm">
            Review, approve, and settle salesperson commissions.
          </p>
        </div>

        <button
          type="button"
          onClick={refresh}
          disabled={loading || isPending}
          className={`${btnBase} border border-slate-200 bg-white text-[#0B2457] hover:bg-slate-50`}
        >
          ↻ Refresh
        </button>
      </div>

      {/* Summary Counts */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className={card}>
          <p className="text-xs font-medium text-slate-500">Pending Approval</p>
          <p className="mt-1.5 text-2xl font-bold text-[#b96312] tabular-nums">
            {pending.length}
          </p>
        </div>
        <div className={card}>
          <p className="text-xs font-medium text-slate-500">Approved</p>
          <p className="mt-1.5 text-2xl font-bold text-[#153D8A] tabular-nums">
            {approved.length}
          </p>
        </div>
        <div className={card}>
          <p className="text-xs font-medium text-slate-500">Paid Commissions</p>
          <p className="mt-1.5 text-2xl font-bold text-emerald-700 tabular-nums">
            {paid.length}
          </p>
        </div>
        <div className={card}>
          <p className="text-xs font-medium text-slate-500">Voided</p>
          <p className="mt-1.5 text-2xl font-bold text-slate-500 tabular-nums">
            {voided.length}
          </p>
        </div>
      </div>

      {/* Compact Stage Tabs */}
      <div className="inline-flex w-fit flex-wrap gap-1 rounded-xl border border-slate-200 bg-slate-50 p-1">
        {(["pending", "approved", "paid"] as const).map((key) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className={`w-fit shrink-0 whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
              tab === key
                ? "bg-[#153D8A] text-white shadow-2xs"
                : "text-slate-600 hover:bg-white hover:text-[#0B2457]"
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
        <div className="rounded-xl border border-[#153D8A]/20 bg-[#153D8A]/5 px-4 py-2.5 text-xs font-semibold text-[#0B2457] sm:text-sm">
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
            <div className={`${card} text-center text-sm text-slate-500`}>
              No commissions awaiting approval.
            </div>
          ) : (
            pending.map((c) => (
              <div key={c.id} className={card}>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="font-bold text-[#0B2457]">
                      {c.salesperson_name || "Salesperson"}
                    </p>
                    {c.salesperson_code && (
                      <p className="font-mono text-xs text-[#b96312]">
                        {c.salesperson_code}
                      </p>
                    )}
                    <p className="mt-1.5 text-sm text-slate-700">
                      Traveller:{" "}
                      <strong>{c.traveller_name || "Traveller"}</strong>
                    </p>
                    {c.traveller_phone && (
                      <p className="text-xs text-slate-500 tabular-nums">
                        {c.traveller_phone}
                      </p>
                    )}
                    <p className="mt-1.5 text-xs text-slate-400">
                      {dateLabel(c.created_at)}
                    </p>
                  </div>
                  <p className="text-lg font-bold text-[#b96312] tabular-nums">
                    {money(c.commission_amount, c.currency)}
                  </p>
                </div>

                <div className="mt-3.5 flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={isPending}
                    onClick={() => handleApprove(c.id)}
                    className={`${btnBase} bg-[#153D8A] text-white hover:bg-[#0B2457]`}
                  >
                    Approve
                  </button>
                  <button
                    type="button"
                    disabled={isPending}
                    onClick={() => handleVoid(c.id)}
                    className={`${btnBase} border border-rose-200 bg-white text-rose-600 hover:bg-rose-50`}
                  >
                    Void
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      ) : tab === "approved" ? (
        <div className="space-y-4">
          <div className={card}>
            <label className="mb-1.5 block text-xs font-bold text-[#0B2457]">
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
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </select>
          </div>

          {selectedSalesperson && (
            <>
              <div className="space-y-2">
                {approvedForPerson.map((c) => (
                  <label
                    key={c.id}
                    className={`${card} flex cursor-pointer items-center justify-between gap-3 transition hover:border-[#153D8A]/30`}
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <input
                        type="checkbox"
                        className="h-4 w-4 accent-[#153D8A]"
                        checked={selectedIds.includes(c.id)}
                        onChange={() => toggleSelected(c.id)}
                      />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-[#0B2457]">
                          {c.traveller_name || "Traveller"}
                        </p>
                        <p className="text-xs text-slate-400">
                          {dateLabel(c.approved_at || c.created_at)}
                        </p>
                      </div>
                    </div>
                    <strong className="shrink-0 text-sm font-bold text-[#153D8A] tabular-nums">
                      {money(c.commission_amount, c.currency)}
                    </strong>
                  </label>
                ))}
                {approvedForPerson.length === 0 && (
                  <div className={`${card} text-center text-sm text-slate-500`}>
                    No approved commissions for this salesperson.
                  </div>
                )}
              </div>

              {selected.length > 0 && (
                <div className={`${card} space-y-3.5 border-[#153D8A]/20`}>
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-sm font-semibold text-slate-700">
                      {selected.length} selected
                    </span>
                    <strong className="text-lg font-bold text-[#153D8A] tabular-nums">
                      {money(selectedTotal)}
                    </strong>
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
                    rows={2}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                  />

                  {/* Medium-sized buttons stacked in a column */}
                  <div className="flex flex-col items-start gap-2.5 pt-1">
                    <button
                      type="button"
                      disabled={isPending || !reference.trim()}
                      onClick={handlePayout}
                      className={`${btnBase} bg-[#153D8A] text-white hover:bg-[#0B2457]`}
                    >
                      {isPending
                        ? "Processing…"
                        : `Record Payout · ${money(selectedTotal)}`}
                    </button>

                    <button
                      type="button"
                      disabled={isPending || !selected.length}
                      onClick={handleBankTransfer}
                      className={`${btnBase} bg-[#F28C28] font-bold text-[#0B2457] hover:bg-[#e07d1d]`}
                    >
                      {isPending
                        ? "Processing…"
                        : `Initiate Bank Transfer · ${money(selectedTotal)}`}
                    </button>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {payouts.length === 0 ? (
            <div className={`${card} text-center text-sm text-slate-500`}>
              No payouts recorded yet.
            </div>
          ) : (
            payouts.map((p) => (
              <div key={p.id} className={card}>
                <div className="flex flex-wrap justify-between gap-3">
                  <div>
                    <p className="font-bold text-[#0B2457]">
                      {p.salesperson_name || "Salesperson"}
                    </p>
                    {p.salesperson_code && (
                      <p className="font-mono text-xs text-[#b96312]">
                        {p.salesperson_code}
                      </p>
                    )}
                    <p className="mt-1 text-xs text-slate-500">
                      Ref: {p.payout_reference || "—"}
                    </p>
                    <p className="text-xs text-slate-400">
                      {dateLabel(p.paid_at)}
                    </p>
                  </div>
                  <strong className="text-lg font-bold text-emerald-700 tabular-nums">
                    {money(p.amount, p.currency)}
                  </strong>
                </div>

                {p.notes && (
                  <p className="mt-3 rounded-lg bg-slate-50 p-3 text-xs text-slate-600 sm:text-sm">
                    {p.notes}
                  </p>
                )}

                <div className="mt-3 border-t border-slate-100 pt-3">
                  <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    Included commissions
                  </p>
                  {(p.commissions || []).map((c) => (
                    <div
                      key={c.id}
                      className="flex justify-between gap-3 py-1 text-xs sm:text-sm"
                    >
                      <span className="text-slate-600">
                        {c.traveller_name || "Traveller"}
                      </span>
                      <span className="font-semibold text-slate-800 tabular-nums">
                        {money(c.commission_amount, c.currency)}
                      </span>
                    </div>
                  ))}
                  <p className="mt-2 text-xs text-slate-400">
                    Recorded by: {p.recorder_name || "Admin"}
                  </p>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* Bank Transfer History */}
      <div className="mt-6 space-y-4 rounded-2xl border border-slate-200/90 bg-[#F8FAFC] p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-[#0B2457]">
              Bank Transfer History
            </h3>
            <p className="text-xs text-slate-500">
              Paystack commission transfers and verification
            </p>
          </div>
          <span className="w-fit shrink-0 rounded-full bg-[#153D8A]/10 px-3 py-1 text-xs font-semibold text-[#153D8A] tabular-nums">
            {transfers.length} transfers
          </span>
        </div>

        {transfers.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-200 bg-white p-5 text-center text-xs text-slate-500 sm:text-sm">
            No bank transfers recorded yet.
          </div>
        ) : (
          transfers.map((t) => (
            <div
              key={t.id}
              className="rounded-xl border border-slate-200 bg-white p-4"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="font-bold text-[#0B2457]">
                    {t.salesperson_name || "Salesperson"}
                  </p>
                  {t.salesperson_code && (
                    <p className="font-mono text-xs text-[#b96312]">
                      {t.salesperson_code}
                    </p>
                  )}
                  <p className="mt-1.5 break-all text-xs text-slate-500">
                    Ref: {t.reference}
                  </p>
                  <p className="text-xs text-slate-400">
                    {dateLabel(t.created_at || t.initiated_at)}
                  </p>
                  {t.paystack_transfer_code && (
                    <p className="mt-1 text-xs text-slate-500">
                      Paystack code: {t.paystack_transfer_code}
                    </p>
                  )}
                </div>

                <div className="text-right">
                  <strong className="text-lg font-bold text-[#0B2457] tabular-nums">
                    {money(t.amount, t.currency)}
                  </strong>
                  <div>
                    <span
                      className={`mt-1 inline-block rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                        t.status === "success"
                          ? "bg-emerald-100 text-emerald-700"
                          : t.status === "failed"
                          ? "bg-rose-100 text-rose-700"
                          : t.status === "reversed"
                          ? "bg-amber-100 text-amber-800"
                          : "bg-[#153D8A]/10 text-[#153D8A]"
                      }`}
                    >
                      {t.status.toUpperCase()}
                    </span>
                  </div>
                </div>
              </div>

              {t.failure_reason && (
                <p className="mt-3 rounded-lg bg-rose-50 p-3 text-xs text-rose-700 sm:text-sm">
                  {t.failure_reason}
                </p>
              )}

              <div className="mt-3 border-t border-slate-100 pt-3">
                <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  Included commissions ({t.items?.length || 0})
                </p>
                {(t.items || []).map((item) => (
                  <div
                    key={item.id}
                    className="flex flex-wrap justify-between gap-2 py-1 text-xs sm:text-sm"
                  >
                    <span className="text-slate-600">
                      {item.commission?.traveller_name || item.commission_id}
                    </span>
                    <span className="font-semibold text-slate-800 tabular-nums">
                      {money(item.amount, t.currency)}
                    </span>
                  </div>
                ))}
              </div>

              {(t.status === "pending" || t.status === "processing") && (
                <button
                  type="button"
                  disabled={isPending}
                  onClick={() => handleVerifyTransfer(t.reference)}
                  className={`${btnBase} mt-3 border border-[#153D8A]/20 bg-[#153D8A]/5 text-[#153D8A] hover:bg-[#153D8A]/10`}
                >
                  {isPending ? "Verifying…" : "↻ Verify Transfer Status"}
                </button>
              )}
            </div>
          ))
        )}
      </div>
    </section>
  );
}