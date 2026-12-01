"use server";

import { revalidatePath } from "next/cache";
import { createSupabaseServerClient } from "@/lib/supabase-server";
import { createSupabaseAdminClient } from "@/lib/supabase-admin";
import { initiateCommissionTransfer } from "@/lib/payments/commission-transfers/paystack-transfer";
import { verifyCommissionTransfer } from "@/lib/payments/commission-transfers/paystack-transfer";

async function requireAdmin() {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return { error: "Authentication required." } as const;

  const { data: profile } = await supabase
    .from("profiles")
    .select("role, account_status")
    .eq("user_id", user.id)
    .maybeSingle();

  if (
    !profile ||
    profile.account_status !== "active" ||
    !["admin", "super_admin"].includes(profile.role)
  ) {
    return { error: "Administrator access required." } as const;
  }

  return { supabase, user } as const;
}

export async function getSalesManagementData() {
  const access = await requireAdmin();
  if ("error" in access) return { error: access.error };

  const adminClient = createSupabaseAdminClient();

  const [
    salesResult,
    profilesResult,
    commissionsResult,
    payoutsResult,
    usersResult,
  ] = await Promise.all([
    adminClient
      .from("tsc_salespersons")
      .select("user_id, salesperson_code, status, created_at")
      .order("created_at", { ascending: false }),

    adminClient
      .from("profiles")
      .select(
        "user_id, full_name, phone, account_status, created_at, salesperson_id"
      )
      .order("created_at", { ascending: false }),

    adminClient
      .from("tsc_sales_commissions")
      .select("salesperson_id, commission_amount, status, currency"),

    adminClient
      .from("tsc_sales_payouts")
      .select("salesperson_id, amount, currency"),

    adminClient.auth.admin.listUsers({ page: 1, perPage: 1000 }),
  ]);

  if (
    salesResult.error ||
    profilesResult.error ||
    commissionsResult.error ||
    payoutsResult.error ||
    usersResult.error
  ) {
    console.error("Sales management data error:", {
      sales: salesResult.error?.message,
      profiles: profilesResult.error?.message,
      commissions: commissionsResult.error?.message,
      payouts: payoutsResult.error?.message,
      users: usersResult.error?.message,
    });

    return { error: "Unable to load sales management data." };
  }

  const profileMap = new Map(
    profilesResult.data.map((p) => [p.user_id, p])
  );

  const emailMap = new Map(
    usersResult.data.users.map((u) => [u.id, u.email ?? ""])
  );

  const salespeople = salesResult.data.map((s) => {
    const profile = profileMap.get(s.user_id);

    const commissions = commissionsResult.data.filter(
      (c) => c.salesperson_id === s.user_id
    );

    const payouts = payoutsResult.data.filter(
      (p) => p.salesperson_id === s.user_id
    );

    const pending = commissions
      .filter((c) => c.status === "pending")
      .reduce((sum, c) => sum + Number(c.commission_amount), 0);

    const approved = commissions
      .filter((c) => c.status === "approved")
      .reduce((sum, c) => sum + Number(c.commission_amount), 0);

    const paidCommissions = commissions
      .filter((c) => c.status === "paid")
      .reduce((sum, c) => sum + Number(c.commission_amount), 0);

    const totalPaidOut = payouts.reduce(
      (sum, p) => sum + Number(p.amount),
      0
    );

    const attributed = profilesResult.data.filter(
      (p) => p.salesperson_id === s.user_id
    );

    return {
      ...s,
      full_name: profile?.full_name ?? "Salesperson",
      email: emailMap.get(s.user_id) ?? "",
      phone: profile?.phone ?? "",
      account_status: profile?.account_status ?? "unknown",
      total_users: attributed.length,
      this_month_users: attributed.filter((p) => {
        const d = new Date(p.created_at);
        const now = new Date();

        return (
          d.getMonth() === now.getMonth() &&
          d.getFullYear() === now.getFullYear()
        );
      }).length,
      pending_commission: pending,
      approved_commission: approved,
      paid_commission: paidCommissions,
      payout_total: totalPaidOut,
      outstanding: Math.max(0, pending + approved - totalPaidOut),
    };
  });

  const salespersonMap = new Map(salesResult.data.map((s) => [s.user_id, s]));

  const travellers = profilesResult.data
    .filter((p) => p.salesperson_id)
    .map((p) => {
      const salesperson = salespersonMap.get(p.salesperson_id!);
      const salespersonProfile = profileMap.get(p.salesperson_id!);

      return {
        user_id: p.user_id,
        full_name: p.full_name ?? "Traveller",
        phone: p.phone ?? "",
        account_status: p.account_status,
        created_at: p.created_at,
        salesperson_id: p.salesperson_id!,
        salesperson_name: salespersonProfile?.full_name ?? "Unknown Salesperson",
        salesperson_code: salesperson?.salesperson_code ?? "",
        email: emailMap.get(p.user_id) ?? "",
      };
    });

  return { salespeople, travellers };
}

export async function createSalesperson(input: unknown) {
  const access = await requireAdmin();

  if ("error" in access) {
    return { success: false, error: access.error };
  }

  if (!input || typeof input !== "object") {
    return { success: false, error: "Invalid salesperson details." };
  }

  const d = input as Record<string, unknown>;

  const fullName = typeof d.fullName === "string" ? d.fullName.trim() : "";
  const email = typeof d.email === "string" ? d.email.trim().toLowerCase() : "";
  const phone = typeof d.phone === "string" ? d.phone.trim() : "";
  const password = typeof d.password === "string" ? d.password : "";

  if (fullName.length < 2) {
    return { success: false, error: "Enter the salesperson's full name." };
  }

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { success: false, error: "Enter a valid email address." };
  }

  if (password.length < 12) {
    return {
      success: false,
      error: "Password must be at least 12 characters.",
    };
  }

  const adminClient = createSupabaseAdminClient();

  // Step 1: Create the Auth account.
  const { data: created, error: createError } =
    await adminClient.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: {
        full_name: fullName,
        phone,
      },
    });

  if (createError || !created.user) {
    console.error("Salesperson Auth creation failed:", createError?.message);

    return {
      success: false,
      error: createError?.message ?? "Unable to create Auth account.",
    };
  }

  const userId = created.user.id;

  const code = `TSC-${crypto
    .randomUUID()
    .replace(/-/g, "")
    .slice(0, 8)
    .toUpperCase()}`;

  // Roll back the newly created Auth user if any setup step fails.
  async function rollback(reason: string) {
    console.error("Salesperson setup failed:", reason);

    // Remove a salesperson record if one was partially created.
    await adminClient
      .from("tsc_salespersons")
      .delete()
      .eq("user_id", userId);

    const { error: deleteError } =
      await adminClient.auth.admin.deleteUser(userId);

    if (deleteError) {
      console.error("Salesperson rollback Auth deletion failed:", deleteError.message);
    }

    return {
      success: false,
      error: `Salesperson setup failed: ${reason}`,
    };
  }

  // Step 2: Verify/update the profile.
  const { data: updatedProfiles, error: profileError } = await adminClient
    .from("profiles")
    .update({
      role: "salesperson",
      account_status: "active",
      full_name: fullName,
      phone,
    })
    .eq("user_id", userId)
    .select("user_id, role, account_status");

  if (profileError) {
    return rollback(`Profile update error: ${profileError.message}`);
  }

  // The update may match zero rows if the Auth profile trigger didn't run.
  if (!updatedProfiles || updatedProfiles.length === 0) {
    const { error: profileInsertError } = await adminClient
      .from("profiles")
      .upsert(
        {
          user_id: userId,
          full_name: fullName,
          phone,
          role: "salesperson",
          account_status: "active",
          salesperson_id: null,
        },
        { onConflict: "user_id" }
      );

    if (profileInsertError) {
      return rollback(
        `Profile creation error: ${profileInsertError.message}`
      );
    }
  }

  // Step 3: Verify profile is now present and correctly configured.
  const { data: verifiedProfile, error: verifyProfileError } =
    await adminClient
      .from("profiles")
      .select("user_id, role, account_status")
      .eq("user_id", userId)
      .maybeSingle();

  if (verifyProfileError) {
    return rollback(
      `Profile verification error: ${verifyProfileError.message}`
    );
  }

  if (
    !verifiedProfile ||
    verifiedProfile.role !== "salesperson" ||
    verifiedProfile.account_status !== "active"
  ) {
    return rollback("The salesperson profile could not be verified.");
  }

  // Step 4: Only create the salesperson record after the profile is confirmed.
  const { data: salespersonRecord, error: salespersonError } =
    await adminClient
      .from("tsc_salespersons")
      .insert({
        user_id: userId,
        salesperson_code: code,
        status: "active",
        created_by: access.user.id,
      })
      .select("user_id, salesperson_code")
      .single();

  if (salespersonError || !salespersonRecord) {
    return rollback(
      salespersonError?.message ?? "Salesperson record was not created."
    );
  }

  // Step 5: Refresh admin pages.
  revalidatePath("/admin/sales");
  revalidatePath("/admin");

  return {
    success: true,
    message: `Salesperson created successfully. Code: ${code}`,
  };
}

export async function setSalespersonStatus(
  userId: string,
  status: unknown
) {
  const access = await requireAdmin();

  if ("error" in access) {
    return { success: false, error: access.error };
  }

  if (
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      userId
    )
  ) {
    return { success: false, error: "Invalid salesperson account." };
  }

  if (status !== "active" && status !== "suspended") {
    return { success: false, error: "Invalid status." };
  }

  const adminClient = createSupabaseAdminClient();

  const { data: salespersonRecord, error: salespersonError } =
    await adminClient
      .from("tsc_salespersons")
      .update({ status, updated_at: new Date().toISOString() })
      .eq("user_id", userId)
      .select("user_id")
      .maybeSingle();

  if (salespersonError || !salespersonRecord) {
    return {
      success: false,
      error: salespersonError?.message ?? "Salesperson record not found.",
    };
  }

  const { data: updatedProfile, error: profileError } = await adminClient
    .from("profiles")
    .update({ account_status: status })
    .eq("user_id", userId)
    .eq("role", "salesperson")
    .select("user_id")
    .maybeSingle();

  if (profileError || !updatedProfile) {
    return {
      success: false,
      error: profileError?.message ?? "Salesperson profile not found.",
    };
  }

  revalidatePath("/admin/sales");
  revalidatePath("/admin");

  return {
    success: true,
    message:
      status === "active"
        ? "Salesperson activated."
        : "Salesperson suspended.",
  };
}

export async function getSalesCommissionSettings() {
  const access = await requireAdmin();

  if ("error" in access) {
    return { success: false, error: access.error };
  }

  const adminClient = createSupabaseAdminClient();

  const { data, error } = await adminClient
    .from("tsc_sales_commission_settings")
    .select("id, commission_trigger, commission_type, commission_value, currency, is_active")
    .order("id", { ascending: true })
    .limit(1)
    .maybeSingle();

  if (error) {
    return { success: false, error: error.message };
  }

  return {
    success: true,
    settings: data ?? {
      commission_trigger: "registration",
      commission_type: "fixed",
      commission_value: 0,
      currency: "NGN",
      is_active: false,
    },
  };
}

export async function saveSalesCommissionSettings(input: unknown) {
  const access = await requireAdmin();

  if ("error" in access) {
    return { success: false, error: access.error };
  }

  if (!input || typeof input !== "object") {
    return { success: false, error: "Invalid commission settings." };
  }

  const d = input as Record<string, unknown>;
  const amount = Number(d.commission_value);
  const isActive = d.is_active === true;

  if (!Number.isFinite(amount) || amount < 0) {
    return { success: false, error: "Enter a valid commission amount." };
  }

  if (isActive && amount <= 0) {
    return {
      success: false,
      error: "Commission amount must be greater than zero to activate.",
    };
  }

  // Registration commissions are fixed amounts only.
  const payload = {
    commission_trigger: "registration",
    commission_type: "fixed",
    commission_value: amount,
    currency: "NGN",
    is_active: isActive,
    updated_by: access.user.id,
    updated_at: new Date().toISOString(),
  };

  const adminClient = createSupabaseAdminClient();

  const { data: existing, error: lookupError } = await adminClient
    .from("tsc_sales_commission_settings")
    .select("id")
    .order("id", { ascending: true })
    .limit(1)
    .maybeSingle();

  if (lookupError) {
    return { success: false, error: lookupError.message };
  }

  let saveError;

  if (existing) {
    const result = await adminClient
      .from("tsc_sales_commission_settings")
      .update(payload)
      .eq("id", existing.id);

    saveError = result.error;
  } else {
    const result = await adminClient
      .from("tsc_sales_commission_settings")
      .insert(payload);

    saveError = result.error;
  }

  if (saveError) {
    return { success: false, error: saveError.message };
  }

  revalidatePath("/admin/sales");
  revalidatePath("/admin");

  return {
    success: true,
    message: isActive
      ? "Registration commission generation activated."
      : "Commission generation disabled.",
  };
}

/* =========================================================
   SALES COMMISSION APPROVAL & PAYOUT WORKFLOW
========================================================= */

export async function getSalesCommissionWorkflow() {
  const access = await requireAdmin();
  if ("error" in access) return { success: false, error: access.error };

  const db = createSupabaseAdminClient();

  const [commissionsRes, profilesRes, salesRes, payoutsRes, itemsRes, transfersRes, transferItemsRes] =
    await Promise.all([
      db.from("tsc_sales_commissions")
        .select("id, salesperson_id, traveller_id, trigger_type, commission_amount, currency, status, approved_by, approved_at, created_at")
        .order("created_at", { ascending: false }),

      db.from("profiles")
        .select("user_id, full_name, phone"),

      db.from("tsc_salespersons")
        .select("user_id, salesperson_code"),

      db.from("tsc_sales_payouts")
        .select("id, salesperson_id, amount, currency, payout_reference, notes, recorded_by, paid_at, created_at")
        .order("created_at", { ascending: false }),

      db.from("tsc_sales_payout_items")
        .select("id, payout_id, commission_id, amount, created_at"),
      db.from("tsc_commission_transfers")
        .select("id, salesperson_id, amount, currency, reference, status, failure_reason, paystack_transfer_code, initiated_at, completed_at, created_at")
        .order("created_at", { ascending: false }),

      db.from("tsc_commission_transfer_items")
        .select("id, transfer_id, commission_id, amount, status, created_at"),
    ]);

  if (
    commissionsRes.error ||
    profilesRes.error ||
    salesRes.error ||
    payoutsRes.error ||
    itemsRes.error ||
    transfersRes.error ||
    transferItemsRes.error
  ) {
    console.error("Commission workflow load error:", {
      commissions: commissionsRes.error?.message,
      profiles: profilesRes.error?.message,
      salespersons: salesRes.error?.message,
      payouts: payoutsRes.error?.message,
      items: itemsRes.error?.message,
      transfers: transfersRes.error?.message,
      transferItems: transferItemsRes.error?.message,
    });

    return { success: false, error: "Unable to load commission workflow." };
  }

  const profileMap = new Map(
    profilesRes.data.map((p) => [p.user_id, p])
  );

  const codeMap = new Map(
    salesRes.data.map((s) => [s.user_id, s.salesperson_code])
  );

  const commissions = commissionsRes.data.map((c) => ({
    ...c,
    salesperson_name:
      profileMap.get(c.salesperson_id)?.full_name ?? "Salesperson",
    salesperson_phone:
      profileMap.get(c.salesperson_id)?.phone ?? "",
    salesperson_code:
      codeMap.get(c.salesperson_id) ?? "",
    traveller_name:
      profileMap.get(c.traveller_id)?.full_name ?? "Traveller",
    traveller_phone:
      profileMap.get(c.traveller_id)?.phone ?? "",
  }));

  const payouts = payoutsRes.data.map((p) => ({
    ...p,
    salesperson_name:
      profileMap.get(p.salesperson_id)?.full_name ?? "Salesperson",
    salesperson_code:
      codeMap.get(p.salesperson_id) ?? "",
    recorder_name:
      profileMap.get(p.recorded_by)?.full_name ?? "Administrator",
    commissions: itemsRes.data
      .filter((item) => item.payout_id === p.id)
      .map((item) => commissions.find((c) => c.id === item.commission_id))
      .filter((c) => c != null),
  }));
  const transfers = (transfersRes.data || []).map((t) => ({
    ...t,
    salesperson_name:
      profileMap.get(t.salesperson_id)?.full_name ?? "Salesperson",
    salesperson_code:
      codeMap.get(t.salesperson_id) ?? "",
    items: (transferItemsRes.data || [])
      .filter((item) => item.transfer_id === t.id)
      .map((item) => ({
        ...item,
        commission: commissions.find((c) => c.id === item.commission_id),
      })),
  }));

  return {
    success: true,
    commissions,
    payouts,
    transfers,
  };
}

export async function approveSalesCommission(commissionId: string) {
  const access = await requireAdmin();
  if ("error" in access) return { success: false, error: access.error };

  if (
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      commissionId
    )
  ) {
    return { success: false, error: "Invalid commission ID." };
  }

  const db = createSupabaseAdminClient();

  const { data, error } = await db
    .from("tsc_sales_commissions")
    .update({
      status: "approved",
      approved_by: access.user.id,
      approved_at: new Date().toISOString(),
    })
    .eq("id", commissionId)
    .eq("status", "pending")
    .select("id")
    .maybeSingle();

  if (error || !data) {
    return {
      success: false,
      error: error?.message ?? "Commission is no longer pending.",
    };
  }

  revalidatePath("/admin/sales");
  revalidatePath("/admin");

  return { success: true, message: "Commission approved." };
}

export async function voidSalesCommission(commissionId: string) {
  const access = await requireAdmin();
  if ("error" in access) return { success: false, error: access.error };

  if (
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      commissionId
    )
  ) {
    return { success: false, error: "Invalid commission ID." };
  }

  const db = createSupabaseAdminClient();

  const { data, error } = await db
    .from("tsc_sales_commissions")
    .update({ status: "void" })
    .eq("id", commissionId)
    .eq("status", "pending")
    .select("id")
    .maybeSingle();

  if (error || !data) {
    return {
      success: false,
      error: error?.message ?? "Only pending commissions can be voided.",
    };
  }

  revalidatePath("/admin/sales");
  revalidatePath("/admin");

  return { success: true, message: "Commission voided." };
}

export async function recordSalesCommissionPayout(input: unknown) {
  const access = await requireAdmin();
  if ("error" in access) return { success: false, error: access.error };

  if (!input || typeof input !== "object") {
    return { success: false, error: "Invalid payout details." };
  }

  const d = input as Record<string, unknown>;
  const salespersonId =
    typeof d.salespersonId === "string" ? d.salespersonId : "";
  const reference =
    typeof d.reference === "string" ? d.reference.trim() : "";
  const notes =
    typeof d.notes === "string" ? d.notes.trim() : "";
  const ids = Array.isArray(d.commissionIds)
    ? d.commissionIds.filter(
        (id): id is string => typeof id === "string"
      )
    : [];

  const uuidRegex =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

  if (!uuidRegex.test(salespersonId)) {
    return { success: false, error: "Select a valid salesperson." };
  }

  if (!ids.length || ids.some((id) => !uuidRegex.test(id))) {
    return { success: false, error: "Select valid approved commissions." };
  }

  if (!reference) {
    return { success: false, error: "Payment reference is required." };
  }

  if (reference.length > 200 || notes.length > 2000) {
    return { success: false, error: "Reference or notes are too long." };
  }

  const db = createSupabaseAdminClient();

  const { data, error } = await db.rpc("tsc_record_sales_payout", {
    p_salesperson_id: salespersonId,
    p_commission_ids: ids,
    p_reference: reference,
    p_notes: notes,
    p_recorded_by: access.user.id,
  });

  if (error || !data) {
    console.error("Sales payout recording failed:", error?.message);
    return {
      success: false,
      error: error?.message ?? "Payout could not be recorded.",
    };
  }

  revalidatePath("/admin/sales");
  revalidatePath("/admin");

  return {
    success: true,
    payout_id: data,
    message: "Payout recorded successfully. Selected commissions marked paid.",
  };
}

export async function initiateSalesCommissionBankTransfer(input: unknown) {
  const access = await requireAdmin();
  if ("error" in access) return { success: false, error: access.error };

  if (!input || typeof input !== "object") {
    return { success: false, error: "Invalid transfer details." };
  }

  const d = input as Record<string, unknown>;
  const salespersonId = typeof d.salespersonId === "string" ? d.salespersonId : "";
  const ids = Array.isArray(d.commissionIds)
    ? d.commissionIds.filter((id): id is string => typeof id === "string")
    : [];

  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  if (!uuid.test(salespersonId) || !ids.length || ids.some((id) => !uuid.test(id))) {
    return { success: false, error: "Select a valid salesperson and commissions." };
  }
  if (new Set(ids).size !== ids.length) {
    return { success: false, error: "Duplicate commission selections." };
  }

  if (process.env.TSC_COMMISSION_PAYSTACK_TRANSFERS_ENABLED !== "true") {
    return { success: false, error: "Bank transfers are currently disabled." };
  }

  const db = createSupabaseAdminClient();
  const { data: bank, error: bankError } = await db
    .from("tsc_salesperson_bank_accounts")
    .select("recipient_code")
    .eq("salesperson_id", salespersonId)
    .maybeSingle();

  if (bankError || !bank?.recipient_code) {
    return { success: false, error: "Salesperson has no verified bank account." };
  }

  const { data: commissions, error: commissionError } = await db
    .from("tsc_sales_commissions")
    .select("id, commission_amount")
    .eq("salesperson_id", salespersonId)
    .eq("status", "approved")
    .in("id", ids);

  if (commissionError || !commissions || commissions.length !== ids.length) {
    return { success: false, error: "Selected commissions are not all approved." };
  }

  const amountNaira = commissions.reduce(
    (sum, c) => sum + Number(c.commission_amount || 0), 0
  );
  const amountKobo = Math.round(amountNaira * 100);
  if (!Number.isSafeInteger(amountKobo) || amountKobo <= 0) {
    return { success: false, error: "Invalid transfer amount." };
  }

  const reference = `TSC-COMM-${crypto.randomUUID()}`;

  const { data: transferId, error: reserveError } = await db.rpc(
    "tsc_reserve_commission_transfer",
    {
      p_salesperson_id: salespersonId,
      p_commission_ids: ids,
      p_reference: reference,
      p_recipient_code: bank.recipient_code,
      p_initiated_by: access.user.id,
    }
  );

  if (reserveError || !transferId) {
    return { success: false, error: reserveError?.message || "Could not reserve commissions." };
  }
  try {
    const result = await initiateCommissionTransfer({
      amountKobo,
      recipientCode: bank.recipient_code,
      reference,
      reason: "TSC salesperson commission payout",
    });

    await db.from("tsc_commission_transfers").update({
      paystack_transfer_code: result.data.transfer_code,
      status: "processing",
      updated_at: new Date().toISOString(),
    }).eq("id", transferId);

    revalidatePath("/admin/sales");
    revalidatePath("/admin");
    revalidatePath("/dashboard/salesperson");

    return { success: true, transferId, reference, amount: amountNaira,
      status: result.data.status,
      message: "Transfer initiated. Awaiting verification." };
  } catch (err) {
    const reason = err instanceof Error ? err.message : "Transfer response uncertain.";

    await db.from("tsc_commission_transfers").update({
      status: "processing",
      failure_reason: reason,
      updated_at: new Date().toISOString(),
    }).eq("id", transferId);

    return { success: false, transferId,
      error: "Transfer outcome needs verification before retrying." };
  }
}

export async function verifySalesCommissionBankTransfer(reference: string) {
  const access = await requireAdmin();
  if ("error" in access) return { success: false, error: access.error };

  if (
    typeof reference !== "string" ||
    !/^TSC-COMM-[0-9a-f-]{36}$/i.test(reference)
  ) {
    return { success: false, error: "Invalid transfer reference." };
  }

  const db = createSupabaseAdminClient();

  const { data: transfer, error: transferError } = await db
    .from("tsc_commission_transfers")
    .select("id, salesperson_id, amount, currency, reference, status")
    .eq("reference", reference)
    .maybeSingle();

  if (transferError || !transfer) {
    return { success: false, error: "Transfer record not found." };
  }

  if (["success", "failed", "reversed"].includes(transfer.status)) {
    return {
      success: true,
      status: transfer.status,
      message: `Transfer already reconciled as ${transfer.status}.`,
    };
  }

  const { data: verified } = await verifyCommissionTransfer(reference);

  if (
    verified.reference !== transfer.reference ||
    verified.currency !== "NGN" ||
    verified.amount !== Math.round(Number(transfer.amount) * 100)
  ) {
    return {
      success: false,
      error: "Paystack verification details do not match this transfer.",
    };
  }

  const { data: items, error: itemsError } = await db
    .from("tsc_commission_transfer_items")
    .select("commission_id, amount, status")
    .eq("transfer_id", transfer.id);

  if (itemsError || !items?.length) {
    return { success: false, error: "Transfer commission items not found." };
  }

  const commissionIds = items.map((item) => item.commission_id);
  const now = new Date().toISOString();
  const status = verified.status.toLowerCase();

  if (status === "success") {
    const { error: commissionUpdateError } = await db
      .from("tsc_sales_commissions")
      .update({ status: "paid" })
      .eq("salesperson_id", transfer.salesperson_id)
      .eq("status", "approved")
      .in("id", commissionIds);

    if (commissionUpdateError) {
      return { success: false, error: "Could not update commission payment status." };
    }

    const { error: itemsUpdateError } = await db
      .from("tsc_commission_transfer_items")
      .update({ status: "success" })
      .eq("transfer_id", transfer.id);

    if (itemsUpdateError) {
      return { success: false, error: "Commissions updated, but transfer items need reconciliation." };
    }

    const { error: transferUpdateError } = await db
      .from("tsc_commission_transfers")
      .update({
        status: "success",
        paystack_transfer_code: verified.transfer_code,
        completed_at: verified.transferred_at || now,
        updated_at: now,
        failure_reason: null,
      })
      .eq("id", transfer.id);

    if (transferUpdateError) {
      return { success: false, error: "Payment confirmed, but transfer record needs reconciliation." };
    }
  } else if (status === "failed") {
    const { error: itemsUpdateError } = await db
      .from("tsc_commission_transfer_items")
      .update({ status: "failed" })
      .eq("transfer_id", transfer.id);

    if (itemsUpdateError) {
      return { success: false, error: "Could not release failed transfer items." };
    }

    const { error: transferUpdateError } = await db
      .from("tsc_commission_transfers")
      .update({
        status: "failed",
        failure_reason: "Paystack confirmed transfer failure.",
        updated_at: now,
      })
      .eq("id", transfer.id);

    if (transferUpdateError) {
      return { success: false, error: "Failed transfer needs reconciliation." };
    }
  } else if (status === "reversed") {
    const { error: itemsUpdateError } = await db
      .from("tsc_commission_transfer_items")
      .update({ status: "reversed" })
      .eq("transfer_id", transfer.id);

    if (itemsUpdateError) {
      return { success: false, error: "Transfer reversal confirmed, but transfer items need reconciliation." };
    }

    const { error: transferUpdateError } = await db
      .from("tsc_commission_transfers")
      .update({
        status: "reversed",
        failure_reason: "Paystack reports this transfer was reversed.",
        updated_at: now,
      })
      .eq("id", transfer.id);

    if (transferUpdateError) {
      return { success: false, error: "Transfer reversal confirmed, but transfer record needs reconciliation." };
    }
  } else {
    const { error: processingUpdateError } = await db
      .from("tsc_commission_transfers")
      .update({
        status: "processing",
        updated_at: now,
      })
      .eq("id", transfer.id);

    if (processingUpdateError) {
      return { success: false, error: "Transfer is processing, but its status could not be updated." };
    }
  }

  revalidatePath("/admin/sales");
  revalidatePath("/admin");
  revalidatePath("/dashboard/salesperson");

  return {
    success: true,
    status,
    message:
      status === "success"
        ? "Paystack confirmed payment. Commissions marked paid."
        : status === "failed"
          ? "Transfer failed. Commissions remain eligible for retry."
          : status === "reversed"
            ? "Transfer reversed. Manual review is required."
            : "Transfer is still processing. No commissions were marked paid.",
  };
}
