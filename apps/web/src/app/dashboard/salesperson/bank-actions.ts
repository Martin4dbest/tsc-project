"use server";

import { revalidatePath } from "next/cache";
import { createSupabaseServerClient } from "@/lib/supabase-server";
import { createSupabaseAdminClient } from "@/lib/supabase-admin";
import {
  getNigerianBanks,
  resolveNigerianBankAccount,
  createCommissionTransferRecipient,
} from "@/lib/payments/commission-transfers/paystack-transfer";

async function getSalespersonAccess() {
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: "Please log in." } as const;

  const { data: profile } = await supabase
    .from("profiles")
    .select("role, account_status")
    .eq("user_id", user.id)
    .maybeSingle();

  if (profile?.role !== "salesperson" || profile.account_status !== "active")
    return { error: "Active salesperson access required." } as const;

  const admin = createSupabaseAdminClient();
  const { data: sales } = await admin
    .from("tsc_salespersons")
    .select("status")
    .eq("user_id", user.id)
    .maybeSingle();

  if (sales?.status !== "active")
    return { error: "Your salesperson account is not active." } as const;

  return { user, admin } as const;
}

export async function listSalespersonBanks() {
  const access = await getSalespersonAccess();
  if ("error" in access) return { error: access.error };

  try {
    const result = await getNigerianBanks();
    return { banks: result.data ?? [] };
  } catch {
    return { error: "Unable to load banks." };
  }
}

export async function verifyAndSaveSalespersonBankAccount(input: {
  accountNumber: string;
  bankCode: string;
  bankName: string;
}) {
  const access = await getSalespersonAccess();
  if ("error" in access) return { error: access.error };

  const accountNumber = String(input.accountNumber ?? "").replace(/\D/g, "");
  const bankCode = String(input.bankCode ?? "").trim();
  const bankName = String(input.bankName ?? "").trim();

  if (!/^\d{10}$/.test(accountNumber))
    return { error: "Account number must be 10 digits." };

  if (!bankCode || !bankName)
    return { error: "Please select your bank." };

  try {
    const resolved = await resolveNigerianBankAccount(accountNumber, bankCode);
    const accountName = resolved.data.account_name?.trim();

    if (!accountName)
      return { error: "Account name could not be verified." };

    const recipient = await createCommissionTransferRecipient({
      accountName,
      accountNumber,
      bankCode,
      bankName,
    });

    const { error } = await access.admin
      .from("tsc_salesperson_bank_accounts")
      .upsert({
        salesperson_id: access.user.id,
        bank_code: bankCode,
        bank_name: bankName,
        account_number: accountNumber,
        account_name: accountName,
        recipient_code: recipient.data.recipient_code,
        verified_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      }, { onConflict: "salesperson_id" });

    if (error) {
      console.error("Bank-account save failed:", error);
      return { error: "Verified, but saving failed. Please try again." };
    }

    revalidatePath("/dashboard/salesperson");

    return {
      success: true,
      accountName,
      bankName,
      maskedAccount: "******" + accountNumber.slice(-4),
    };
  } catch (error) {
    console.error("Bank verification error:", error);
    return { error: "Verification failed. Check your bank and account number." };
  }
}

export async function getSalespersonBankAccount() {
  const access = await getSalespersonAccess();
  if ("error" in access) return { error: access.error };

  const { data, error } = await access.admin
    .from("tsc_salesperson_bank_accounts")
    .select("bank_name, account_name, account_number, verified_at")
    .eq("salesperson_id", access.user.id)
    .maybeSingle();

  if (error) {
    console.error("Bank-account read failed:", error);
    return { error: "Unable to load saved bank account." };
  }

  if (!data) return { bankAccount: null };

  return {
    bankAccount: {
      bankName: data.bank_name,
      accountName: data.account_name,
      maskedAccount: "******" + data.account_number.slice(-4),
      verifiedAt: data.verified_at,
    },
  };
}
