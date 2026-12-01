"use client";

import { useEffect, useState } from "react";
import {
  listSalespersonBanks,
  verifyAndSaveSalespersonBankAccount,
  getSalespersonBankAccount,
} from "./bank-actions";

type Bank = { name: string; code: string };
type SavedAccount = {
  bankName: string;
  accountName: string;
  maskedAccount: string;
  verifiedAt: string;
};

export default function BankAccountSetup() {
  const [banks, setBanks] = useState<Bank[]>([]);
  const [saved, setSaved] = useState<SavedAccount | null>(null);
  const [bankCode, setBankCode] = useState("");
  const [accountNumber, setAccountNumber] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    async function load() {
      const [bankResult, accountResult] = await Promise.all([
        listSalespersonBanks(),
        getSalespersonBankAccount(),
      ]);

      if (bankResult.banks) setBanks(Array.from(new Map(bankResult.banks.map((b) => [String(b.code).trim(), { ...b, code: String(b.code).trim() }])).values()));
      if (accountResult.bankAccount) setSaved(accountResult.bankAccount);
      if (bankResult.error) setError(bankResult.error);
      setLoading(false);
    }
    load();
  }, []);

  async function submit() {
    setError("");
    setMessage("");
    const bank = banks.find((b) => b.code === bankCode);
    if (!bank) return setError("Please select your bank.");

    setSaving(true);
    const result = await verifyAndSaveSalespersonBankAccount({
      accountNumber,
      bankCode,
      bankName: bank.name,
    });

    if (result.error) {
      setError(result.error);
    } else if (result.success) {
      setSaved({
        bankName: result.bankName!,
        accountName: result.accountName!,
        maskedAccount: result.maskedAccount!,
        verifiedAt: new Date().toISOString(),
      });
      setAccountNumber("");
      setMessage("Bank account verified and saved successfully.");
    }
    setSaving(false);
  }

  if (loading) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-6">
        <p className="text-sm text-slate-500">Loading bank account details...</p>
      </div>
    );
  }

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
      <div className="mb-5">
        <h2 className="text-lg font-extrabold text-[#153D8A]">
          Commission Payout Bank Account
        </h2>
        <p className="mt-1 text-sm text-slate-500">
          Set up your verified bank account for salesperson commission payouts.
        </p>
      </div>

      {saved && (
        <div className="mb-5 rounded-xl border border-emerald-200 bg-emerald-50 p-4">
          <div className="flex items-center justify-between gap-3">
            <p className="font-bold text-emerald-800">Verified account saved</p>
            <span className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-700">
              VERIFIED
            </span>
          </div>
          <p className="mt-3 font-semibold text-slate-800">{saved.accountName}</p>
          <p className="text-sm text-slate-600">{saved.bankName}</p>
          <p className="mt-1 text-sm tracking-wider text-slate-700">
            {saved.maskedAccount}
          </p>
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="mb-1 block text-sm font-semibold text-slate-700">
            Bank
          </label>
          <select
            value={bankCode}
            onChange={(e) => setBankCode(e.target.value)}
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-3 text-sm outline-none focus:border-blue-600"
          >
            <option value="">Select your bank</option>
            {banks.map((bank) => (
              <option key={`${bank.code}-${bank.name}`} value={bank.code}>
                {bank.name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="mb-1 block text-sm font-semibold text-slate-700">
            Account Number
          </label>
          <input
            inputMode="numeric"
            maxLength={10}
            value={accountNumber}
            onChange={(e) =>
              setAccountNumber(e.target.value.replace(/\D/g, "").slice(0, 10))
            }
            placeholder="Enter 10-digit account number"
            className="w-full rounded-xl border border-slate-300 px-3 py-3 text-sm outline-none focus:border-blue-600"
          />
        </div>
      </div>

      {error && (
        <p className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">
          {error}
        </p>
      )}
      {message && (
        <p className="mt-4 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-700">
          {message}
        </p>
      )}

      <button
        type="button"
        disabled={saving || accountNumber.length !== 10 || !bankCode}
        onClick={submit}
        className="mt-5 w-full rounded-xl bg-[#153D8A] px-5 py-3 font-bold text-white transition hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto"
      >
        {saving ? "Verifying account..." : saved ? "Verify & Update Bank Account" : "Verify & Save Bank Account"}
      </button>
    </section>
  );
}
