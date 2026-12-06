"use server";

import { revalidatePath } from "next/cache";
import { requireAdminPermission } from "@/lib/admin-permissions";
import { createSupabaseAdminClient } from "@/lib/supabase-admin";
import { createSupabaseServerClient } from "@/lib/supabase-server";

export async function getIntraCityAdminData() {
  const access = await requireAdminPermission("protection.view");
  if (!access.authorized) {
    return { success: false, message: "You are not authorised to view Intra-City records.", packages: [], subscriptions: [] };
  }

  const admin = createSupabaseAdminClient();
  const [packagesResult, subscriptionsResult] = await Promise.all([
    admin.from("tsc_intra_city_packages").select("*").order("sort_order"),
    admin.from("tsc_intra_city_subscriptions").select("*").order("created_at", { ascending: false }).limit(500),
  ]);

  if (packagesResult.error || subscriptionsResult.error) {
    console.error("Intra-City admin load failed:", packagesResult.error, subscriptionsResult.error);
    return { success: false, message: "Unable to load Intra-City packages or subscriptions.", packages: [], subscriptions: [] };
  }

  const subscriptions = subscriptionsResult.data ?? [];
  const travellerIds = [...new Set(subscriptions.map((item) => item.traveller_id))];
  const profilesResult = travellerIds.length
    ? await admin.from("profiles").select("user_id, full_name, phone").in("user_id", travellerIds)
    : { data: [], error: null };

  if (profilesResult.error) {
    return { success: false, message: "Unable to load traveller details.", packages: [], subscriptions: [] };
  }

  const profileMap = new Map((profilesResult.data ?? []).map((p) => [p.user_id, p]));
  return {
    success: true,
    message: "",
    packages: packagesResult.data ?? [],
    subscriptions: subscriptions.map((item) => ({
      ...item,
      traveller_name: profileMap.get(item.traveller_id)?.full_name ?? "Traveller",
      traveller_phone: profileMap.get(item.traveller_id)?.phone ?? "",
    })),
  };
}

export async function updateIntraCityPackage(input: {
  id: string;
  daily: number | null;
  weekly: number | null;
  monthly: number | null;
  annual: number | null;
  enabled: boolean;
}) {
  const access = await requireAdminPermission("protection.manage");
  if (!access.authorized) {
    return { success: false, message: "You do not have permission to manage protection packages." };
  }

  const prices = [input.daily, input.weekly, input.monthly, input.annual];
  if (!input.id || prices.some((price) => price !== null && (!Number.isSafeInteger(price) || price <= 0))) {
    return { success: false, message: "Enter valid whole-number prices in naira. Leave annual blank if it is not configured." };
  }

  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  const admin = createSupabaseAdminClient();

  const { error } = await admin.from("tsc_intra_city_packages").update({
    daily_price_minor: input.daily === null ? null : input.daily * 100,
    weekly_price_minor: input.weekly === null ? null : input.weekly * 100,
    monthly_price_minor: input.monthly === null ? null : input.monthly * 100,
    annual_price_minor: input.annual === null ? null : input.annual * 100,
    is_enabled: input.enabled,
    updated_by: user?.id ?? null,
  }).eq("id", input.id);

  if (error) {
    console.error("Intra-City package update failed:", error);
    return { success: false, message: "Package update failed. Please check the server logs." };
  }

  revalidatePath("/admin/protection");
  revalidatePath("/dashboard/safety");
  return { success: true, message: "Intra-City package updated successfully." };
}
