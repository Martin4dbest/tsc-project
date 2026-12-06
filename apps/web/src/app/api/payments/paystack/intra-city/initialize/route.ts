import { NextRequest, NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { getPaymentRequestUser } from "@/lib/payments/request-user";
import { createSupabaseAdminClient } from "@/lib/supabase-admin";
import { getPaystackSecretKey } from "@/lib/payments/paystack";

const PRICE_COLUMNS = {
  daily: "daily_price_minor",
  weekly: "weekly_price_minor",
  monthly: "monthly_price_minor",
  annual: "annual_price_minor",
} as const;

type Duration = keyof typeof PRICE_COLUMNS;

const PACKAGE_CODES = ["standard", "premium", "executive"] as const;

export async function POST(request: NextRequest) {
  let subscriptionId: string | null = null;
  let reference: string | null = null;

  const admin = createSupabaseAdminClient();

  try {
    const user = await getPaymentRequestUser(request);

    if (!user?.email) {
      return NextResponse.json(
        { error: "Please sign in before purchasing Intra-City protection." },
        { status: 401 }
      );
    }

    const body = await request.json();

    const packageCode = String(body.packageCode || "").trim().toLowerCase();
    const duration = String(body.duration || "").trim().toLowerCase();
    const city = String(body.city || "").trim();
    const stateRegion = String(body.stateRegion || "").trim() || null;
    const countryCode = String(body.countryCode || "NG").trim().toUpperCase();
    const platform = body.platform === "mobile" ? "mobile" : "web";

    if (!PACKAGE_CODES.includes(packageCode as typeof PACKAGE_CODES[number])) {
      return NextResponse.json(
        { error: "Please select a valid protection package." },
        { status: 400 }
      );
    }

    if (!(duration in PRICE_COLUMNS)) {
      return NextResponse.json(
        { error: "Please select a valid subscription duration." },
        { status: 400 }
      );
    }

    if (!city || city.length > 120) {
      return NextResponse.json(
        { error: "Enter a valid city for your protection coverage." },
        { status: 400 }
      );
    }

    if (stateRegion && stateRegion.length > 120) {
      return NextResponse.json(
        { error: "The state or region entered is too long." },
        { status: 400 }
      );
    }

    if (!/^[A-Z]{2}$/.test(countryCode)) {
      return NextResponse.json(
        { error: "Enter a valid two-letter country code." },
        { status: 400 }
      );
    }

    if (countryCode !== "NG") {
      return NextResponse.json(
        { error: "Intra-City subscriptions are currently available in Nigeria only." },
        { status: 400 }
      );
    }

    const { data: profile, error: profileError } = await admin
      .from("profiles")
      .select("user_id, role")
      .eq("user_id", user.id)
      .single();

    if (profileError || !profile || profile.role !== "traveller") {
      return NextResponse.json(
        { error: "Only registered travellers can purchase this protection." },
        { status: 403 }
      );
    }

    const { data: packageData, error: packageError } = await admin
      .from("tsc_intra_city_packages")
      .select("*")
      .eq("package_code", packageCode)
      .eq("is_enabled", true)
      .maybeSingle();

    if (packageError || !packageData) {
      return NextResponse.json(
        { error: "This protection package is currently unavailable." },
        { status: 404 }
      );
    }

    const priceColumn = PRICE_COLUMNS[duration as Duration];
    const amountMinor = packageData[priceColumn];

    if (
      typeof amountMinor !== "number" ||
      !Number.isSafeInteger(amountMinor) ||
      amountMinor <= 0
    ) {
      return NextResponse.json(
        { error: "The selected package duration has not been configured. Please contact support." },
        { status: 400 }
      );
    }

    reference = `TSC-IC-${Date.now()}-${randomUUID().replace(/-/g, "").slice(0, 12)}`;

    const { data: subscription, error: subscriptionError } = await admin
      .from("tsc_intra_city_subscriptions")
      .insert({
        traveller_id: user.id,
        package_id: packageData.id,
        package_code: packageData.package_code,
        duration,
        city,
        state_region: stateRegion,
        country_code: countryCode,
        amount_minor: amountMinor,
        currency_code: packageData.currency_code,
        status: "pending_payment",
        payment_reference: reference,
        metadata: {
          source: "traveller_intra_city",
          platform,
        },
      })
      .select("id")
      .single();

    if (subscriptionError || !subscription) {
      console.error(
        "Intra-City subscription creation failed:",
        subscriptionError?.message
      );

      return NextResponse.json(
        { error: "Unable to create your subscription. Please try again." },
        { status: 500 }
      );
    }

    subscriptionId = subscription.id;

    const { error: paymentInsertError } = await admin
      .from("tsc_payment_records")
      .insert({
        traveller_id: user.id,
        provider: "paystack",
        purpose: "service_payment",
        status: "pending",
        amount_minor: amountMinor,
        currency_code: packageData.currency_code,
        reference,
        description: `TSC Intra-City ${packageData.package_name} ${duration} protection`,
        metadata: {
          product_type: "intra_city",
          payment_purpose: "intra_city_subscription",
          subscription_id: subscription.id,
          package_id: packageData.id,
          package_code: packageData.package_code,
          duration,
          city,
          platform,
        },
      });

    if (paymentInsertError) {
      console.error(
        "Intra-City payment record creation failed:",
        paymentInsertError.message
      );

      await admin
        .from("tsc_intra_city_subscriptions")
        .update({ status: "failed" })
        .eq("id", subscription.id)
        .eq("status", "pending_payment");

      return NextResponse.json(
        { error: "Unable to create your payment record." },
        { status: 500 }
      );
    }

    const origin = new URL(request.url).origin;

    const callbackUrl =
      platform === "mobile"
        ? `${origin}/payments/paystack/mobile-callback?flow=intra_city&reference=${encodeURIComponent(reference)}`
        : `${origin}/dashboard/safety?intra_city_reference=${encodeURIComponent(reference)}`;

    const paystackResponse = await fetch(
      "https://api.paystack.co/transaction/initialize",
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${getPaystackSecretKey()}`,
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify({
          email: user.email,
          amount: amountMinor,
          currency: packageData.currency_code,
          reference,
          callback_url: callbackUrl,
          metadata: {
            traveller_id: user.id,
            purpose: "intra_city_subscription",
            product_type: "intra_city",
            subscription_id: subscription.id,
            package_code: packageData.package_code,
            duration,
            platform: "TSC",
            client: platform,
          },
        }),
        cache: "no-store",
      }
    );

    const result = await paystackResponse.json();

    if (
      !paystackResponse.ok ||
      !result.status ||
      !result.data?.authorization_url
    ) {
      await admin
        .from("tsc_payment_records")
        .update({ status: "failed" })
        .eq("reference", reference)
        .eq("status", "pending");

      await admin
        .from("tsc_intra_city_subscriptions")
        .update({ status: "failed" })
        .eq("id", subscription.id)
        .eq("status", "pending_payment");

      return NextResponse.json(
        {
          error:
            result.message ||
            "Paystack could not initialise this subscription payment.",
        },
        { status: 502 }
      );
    }

    return NextResponse.json({
      success: true,
      authorizationUrl: result.data.authorization_url,
      reference,
      subscriptionId: subscription.id,
      amountMinor,
      currencyCode: packageData.currency_code,
      ...(platform === "mobile" ? { callbackUrl } : {}),
    });
  } catch (error) {
    console.error("Intra-City payment initialization error:", error);

    if (reference) {
      await admin
        .from("tsc_payment_records")
        .update({ status: "failed" })
        .eq("reference", reference)
        .eq("status", "pending");
    }

    if (subscriptionId) {
      await admin
        .from("tsc_intra_city_subscriptions")
        .update({ status: "failed" })
        .eq("id", subscriptionId)
        .eq("status", "pending_payment");
    }

    return NextResponse.json(
      { error: "Unable to initialise this payment. Please try again." },
      { status: 500 }
    );
  }
}
