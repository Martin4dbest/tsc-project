import React, { useCallback, useMemo, useState } from "react";
import { StatusBar } from "expo-status-bar";
import {
  ActivityIndicator,
  Alert,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect, useRouter } from "expo-router";
import * as Linking from "expo-linking";
import * as WebBrowser from "expo-web-browser";
import { supabase } from "../../lib/supabase";

WebBrowser.maybeCompleteAuthSession();

const API_URL = process.env.EXPO_PUBLIC_TSC_API_URL?.replace(/\/+$/, "");

const NAVY = "#071D49";
const BLUE = "#13386B";
const ORANGE = "#F28C28";
const PAGE = "#F4F6F9";
const WHITE = "#FFFFFF";
const INK = "#172536";
const MUTED = "#64748B";
const BORDER = "#E2E8F0";
const GREEN = "#059669";
const AMBER = "#D97706";

type Duration = "daily" | "weekly" | "monthly" | "annual";

type PackageRow = {
  id: string;
  package_code: string;
  package_name: string;
  description: string | null;
  currency_code: string;
  daily_price_minor: number | null;
  weekly_price_minor: number | null;
  monthly_price_minor: number | null;
  annual_price_minor: number | null;
  benefits: unknown;
  sort_order: number;
};

type SubscriptionRow = {
  id: string;
  package_name?: string;
  package_code: string;
  duration: Duration;
  city: string;
  status: string;
  starts_at: string | null;
  ends_at: string | null;
  amount_minor: number;
  currency_code: string;
  created_at: string;
};

const DURATIONS: { value: Duration; label: string }[] = [
  { value: "daily", label: "Daily" },
  { value: "weekly", label: "Weekly" },
  { value: "monthly", label: "Monthly" },
  { value: "annual", label: "Annual" },
];

function money(amount: number, currency = "NGN") {
  return new Intl.NumberFormat("en-NG", {
    style: "currency",
    currency,
    maximumFractionDigits: 0,
  }).format(amount / 100);
}

function pretty(value: string) {
  return value.replaceAll("_", " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

function priceFor(item: PackageRow, duration: Duration) {
  const fields = {
    daily: item.daily_price_minor,
    weekly: item.weekly_price_minor,
    monthly: item.monthly_price_minor,
    annual: item.annual_price_minor,
  };
  return fields[duration];
}

export default function IntraCityScreen() {
  const router = useRouter();
  const [packages, setPackages] = useState<PackageRow[]>([]);
  const [subscriptions, setSubscriptions] = useState<SubscriptionRow[]>([]);
  const [selectedPackage, setSelectedPackage] = useState("standard");
  const [duration, setDuration] = useState<Duration>("daily");
  const [city, setCity] = useState("");
  const [stateRegion, setStateRegion] = useState("");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [purchasing, setPurchasing] = useState(false);
  const [error, setError] = useState("");

  const loadData = useCallback(async (quiet = false) => {
    if (quiet) setRefreshing(true);
    else setLoading(true);
    setError("");

    try {
      const { data: auth, error: authError } = await supabase.auth.getUser();
      if (authError || !auth.user) {
        router.replace("/login");
        return;
      }

      const [packageResult, subscriptionResult] = await Promise.all([
        supabase
          .from("tsc_intra_city_packages")
          .select(
            "id, package_code, package_name, description, currency_code, daily_price_minor, weekly_price_minor, monthly_price_minor, annual_price_minor, benefits, sort_order"
          )
          .eq("is_enabled", true)
          .order("sort_order", { ascending: true }),
        supabase
          .from("tsc_intra_city_subscriptions")
          .select(
            "id, package_code, duration, city, status, starts_at, ends_at, amount_minor, currency_code, created_at"
          )
          .eq("traveller_id", auth.user.id)
          .order("created_at", { ascending: false })
          .limit(10),
      ]);

      if (packageResult.error) throw packageResult.error;
      if (subscriptionResult.error) throw subscriptionResult.error;

      const rows = (packageResult.data ?? []) as PackageRow[];
      setPackages(rows);
      setSubscriptions((subscriptionResult.data ?? []) as SubscriptionRow[]);

      if (rows.length && !rows.some((item) => item.package_code === selectedPackage)) {
        setSelectedPackage(rows[0].package_code);
      }
    } catch (err) {
      console.error("Intra-City data load failed:", err);
      setError("We could not load Intra-City packages. Please try again.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [router, selectedPackage]);

  useFocusEffect(
    useCallback(() => {
      void loadData();
    }, [loadData])
  );

  const currentPackage = useMemo(
    () => packages.find((item) => item.package_code === selectedPackage) ?? null,
    [packages, selectedPackage]
  );

  const amountMinor = currentPackage ? priceFor(currentPackage, duration) : null;

  const activeSubscriptions = subscriptions.filter(
    (item) =>
      item.status === "active" &&
      (!item.ends_at || new Date(item.ends_at).getTime() > Date.now())
  );

  const startPurchase = async () => {
    if (!currentPackage) {
      Alert.alert("Package unavailable", "Please refresh and select an available package.");
      return;
    }

    if (!city.trim()) {
      Alert.alert("City required", "Enter the city where you want your Intra-City protection to apply.");
      return;
    }

    if (amountMinor === null || amountMinor === undefined || amountMinor <= 0) {
      Alert.alert("Duration unavailable", "This package duration has not been configured yet.");
      return;
    }

    if (!API_URL) {
      Alert.alert("Configuration error", "The TSC payment service URL is not configured.");
      return;
    }

    setPurchasing(true);

    try {
      const { data: sessionData, error: sessionError } =
        await supabase.auth.getSession();

      if (sessionError || !sessionData.session?.access_token) {
        router.replace("/login");
        return;
      }

      const response = await fetch(
        `${API_URL}/api/payments/paystack/intra-city/initialize`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${sessionData.session.access_token}`,
          },
          body: JSON.stringify({
            packageCode: selectedPackage,
            duration,
            city: city.trim(),
            stateRegion: stateRegion.trim(),
            countryCode: "NG",
            platform: "mobile",
          }),
        }
      );

      const result = await response.json();

      if (!response.ok || !result.authorizationUrl || !result.reference) {
        throw new Error(result.error || "Unable to start your subscription payment.");
      }

      const returnUrl = Linking.createURL("intra-city-payment");
      const checkout = await WebBrowser.openAuthSessionAsync(
        result.authorizationUrl,
        returnUrl
      );

      if (checkout.type === "success" && checkout.url) {
        const returned = Linking.parse(checkout.url);
        const returnedReference = String(
          returned.queryParams?.reference || result.reference
        );

        router.replace({
          pathname: "/intra-city-payment",
          params: { reference: returnedReference },
        });
        return;
      }

      Alert.alert(
        "Payment not confirmed yet",
        "If you completed payment, it may still be confirmed by Paystack. Check your protection status shortly.",
        [{ text: "Refresh status", onPress: () => void loadData(true) }, { text: "Close" }]
      );
    } catch (err) {
      console.error("Intra-City purchase failed:", err);
      Alert.alert(
        "Unable to continue",
        err instanceof Error ? err.message : "Please try again."
      );
    } finally {
      setPurchasing(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe}>
      <StatusBar style="light" />
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} style={styles.backButton}>
          <Ionicons name="arrow-back" size={21} color={WHITE} />
        </Pressable>
        <View style={{ flex: 1 }}>
          <Text style={styles.eyebrow}>TSC PROTECTION</Text>
          <Text style={styles.headerTitle}>Intra-City Cover</Text>
          <Text style={styles.headerSub}>Protection for every pocket</Text>
        </View>
        <View style={styles.headerIcon}>
          <Ionicons name="shield-checkmark" size={24} color={WHITE} />
        </View>
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={ORANGE} />
          <Text style={styles.muted}>Loading protection packages...</Text>
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={styles.content}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={() => void loadData(true)} />
          }
        >
          <View style={styles.hero}>
            <Text style={styles.heroTitle}>Move around your city with greater peace of mind.</Text>
            <Text style={styles.heroText}>
              Choose a protection package for qualifying journeys within your selected city while your subscription is active.
            </Text>
            <View style={styles.heroFoot}>
              <Ionicons name="information-circle-outline" size={16} color="#FFE0B8" />
              <Text style={styles.heroFootText}>Coverage is subject to the applicable TSC terms and eligibility rules.</Text>
            </View>
          </View>

          {error ? (
            <View style={styles.errorBox}>
              <Text style={styles.errorText}>{error}</Text>
              <Pressable onPress={() => void loadData()}><Text style={styles.retry}>Try again</Text></Pressable>
            </View>
          ) : null}

          {activeSubscriptions.length > 0 && (
            <View style={styles.activeBox}>
              <View style={styles.activeIcon}>
                <Ionicons name="shield-checkmark" size={20} color={GREEN} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.activeTitle}>You have active protection</Text>
                {activeSubscriptions.map((item) => (
                  <Text key={item.id} style={styles.activeText}>
                    {pretty(item.package_code)} · {item.city}
                    {item.ends_at ? ` · Ends ${new Date(item.ends_at).toLocaleDateString("en-NG")}` : ""}
                  </Text>
                ))}
              </View>
            </View>
          )}

          <Text style={styles.sectionTitle}>Choose your package</Text>
          <Text style={styles.sectionSub}>Select the level of protection that suits you.</Text>

          {packages.map((item) => {
            const selected = selectedPackage === item.package_code;
            const price = priceFor(item, duration);
            return (
              <Pressable
                key={item.id}
                onPress={() => setSelectedPackage(item.package_code)}
                style={[styles.packageCard, selected && styles.packageSelected]}
              >
                <View style={styles.packageTop}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.packageName}>{item.package_name}</Text>
                    <Text style={styles.packageDescription}>{item.description || "Intra-City traveller protection"}</Text>
                  </View>
                  <View style={[styles.radio, selected && styles.radioSelected]}>
                    {selected ? <View style={styles.radioDot} /> : null}
                  </View>
                </View>
                <View style={styles.packagePriceRow}>
                  <Text style={styles.packagePrice}>
                    {price && price > 0 ? money(price, item.currency_code) : "Not configured"}
                  </Text>
                  <Text style={styles.packagePer}> / {duration}</Text>
                </View>
                {Array.isArray(item.benefits) ? (
                  <View style={styles.benefits}>
                    {(item.benefits as string[]).slice(0, 4).map((benefit, index) => (
                      <View key={`${item.id}-${index}`} style={styles.benefitRow}>
                        <Ionicons name="checkmark-circle" size={15} color={GREEN} />
                        <Text style={styles.benefitText}>{benefit}</Text>
                      </View>
                    ))}
                  </View>
                ) : null}
              </Pressable>
            );
          })}

          <Text style={styles.sectionTitle}>Subscription duration</Text>
          <View style={styles.durationGrid}>
            {DURATIONS.map((item) => {
              const selected = duration === item.value;
              const price = currentPackage ? priceFor(currentPackage, item.value) : null;
              return (
                <Pressable
                  key={item.value}
                  onPress={() => setDuration(item.value)}
                  style={[styles.durationCard, selected && styles.durationSelected]}
                >
                  <Text style={[styles.durationLabel, selected && styles.durationLabelSelected]}>{item.label}</Text>
                  <Text style={[styles.durationPrice, selected && styles.durationLabelSelected]}>
                    {price && price > 0 && currentPackage ? money(price, currentPackage.currency_code) : "—"}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <Text style={styles.sectionTitle}>Your covered city</Text>
          <Text style={styles.sectionSub}>Enter the city where you intend to use this protection.</Text>
          <TextInput
            value={city}
            onChangeText={setCity}
            placeholder="e.g. Lagos"
            placeholderTextColor="#94A3B8"
            style={styles.input}
            editable={!purchasing}
          />
          <TextInput
            value={stateRegion}
            onChangeText={setStateRegion}
            placeholder="State / region (e.g. Lagos State)"
            placeholderTextColor="#94A3B8"
            style={styles.input}
            editable={!purchasing}
          />

          <View style={styles.checkoutCard}>
            <View style={styles.checkoutRow}>
              <Text style={styles.checkoutLabel}>Selected package</Text>
              <Text style={styles.checkoutValue}>{currentPackage?.package_name || "—"}</Text>
            </View>
            <View style={styles.checkoutRow}>
              <Text style={styles.checkoutLabel}>Duration</Text>
              <Text style={styles.checkoutValue}>{pretty(duration)}</Text>
            </View>
            <View style={styles.checkoutDivider} />
            <View style={styles.checkoutRow}>
              <Text style={styles.totalLabel}>Total payable</Text>
              <Text style={styles.totalValue}>
                {amountMinor && currentPackage ? money(amountMinor, currentPackage.currency_code) : "—"}
              </Text>
            </View>
            <Pressable
              onPress={() => void startPurchase()}
              disabled={purchasing || !currentPackage || !amountMinor}
              style={[styles.payButton, (purchasing || !currentPackage || !amountMinor) && styles.payDisabled]}
            >
              {purchasing ? (
                <ActivityIndicator color={WHITE} />
              ) : (
                <>
                  <Ionicons name="lock-closed" size={17} color={WHITE} />
                  <Text style={styles.payText}>Continue securely to Paystack</Text>
                  <Ionicons name="arrow-forward" size={17} color={WHITE} />
                </>
              )}
            </Pressable>
            <Text style={styles.secureNote}>Your protection becomes active only after payment is verified.</Text>
          </View>

          {subscriptions.length > 0 && (
            <>
              <Text style={styles.sectionTitle}>Recent subscriptions</Text>
              {subscriptions.map((item) => (
                <View key={item.id} style={styles.historyCard}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.historyTitle}>{pretty(item.package_code)} · {pretty(item.duration)}</Text>
                    <Text style={styles.historySub}>{item.city} · {money(item.amount_minor, item.currency_code)}</Text>
                    {item.ends_at ? <Text style={styles.historySub}>Expires {new Date(item.ends_at).toLocaleDateString("en-NG")}</Text> : null}
                  </View>
                  <Text style={[styles.status, item.status === "active" ? styles.statusActive : item.status === "pending_payment" ? styles.statusPending : styles.statusOther]}>
                    {pretty(item.status)}
                  </Text>
                </View>
              ))}
            </>
          )}
        </ScrollView>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: PAGE },
  header: { backgroundColor: NAVY, paddingHorizontal: 18, paddingTop: 12, paddingBottom: 20, flexDirection: "row", alignItems: "center", gap: 13 },
  backButton: { width: 40, height: 40, borderRadius: 13, backgroundColor: "#FFFFFF1A", alignItems: "center", justifyContent: "center" },
  eyebrow: { color: "#F9B66C", fontSize: 10, fontWeight: "800", letterSpacing: 1.5 },
  headerTitle: { color: WHITE, fontSize: 23, fontWeight: "900", marginTop: 3 },
  headerSub: { color: "#D7E2F0", fontSize: 12, marginTop: 2 },
  headerIcon: { width: 43, height: 43, borderRadius: 15, backgroundColor: "#FFFFFF18", alignItems: "center", justifyContent: "center" },
  content: { padding: 17, paddingBottom: 40 },
  center: { flex: 1, alignItems: "center", justifyContent: "center", gap: 12 },
  muted: { color: MUTED, fontSize: 13 },
  hero: { backgroundColor: BLUE, borderRadius: 20, padding: 19, marginBottom: 22 },
  heroTitle: { color: WHITE, fontSize: 20, lineHeight: 27, fontWeight: "900" },
  heroText: { color: "#E3ECF6", fontSize: 13, lineHeight: 20, marginTop: 9 },
  heroFoot: { flexDirection: "row", alignItems: "flex-start", gap: 7, marginTop: 14, paddingTop: 12, borderTopWidth: 1, borderTopColor: "#FFFFFF25" },
  heroFootText: { color: "#FFE0B8", fontSize: 11, lineHeight: 16, flex: 1 },
  sectionTitle: { color: INK, fontSize: 17, fontWeight: "900", marginTop: 20 },
  sectionSub: { color: MUTED, fontSize: 12, lineHeight: 18, marginTop: 4, marginBottom: 10 },
  packageCard: { backgroundColor: WHITE, borderWidth: 1.5, borderColor: BORDER, borderRadius: 17, padding: 15, marginTop: 10 },
  packageSelected: { borderColor: ORANGE, backgroundColor: "#FFFAF4" },
  packageTop: { flexDirection: "row", alignItems: "flex-start", gap: 12 },
  packageName: { color: INK, fontSize: 17, fontWeight: "900" },
  packageDescription: { color: MUTED, fontSize: 12, lineHeight: 17, marginTop: 4 },
  radio: { width: 22, height: 22, borderRadius: 11, borderWidth: 1.5, borderColor: "#CBD5E1", alignItems: "center", justifyContent: "center" },
  radioSelected: { borderColor: ORANGE },
  radioDot: { width: 11, height: 11, borderRadius: 6, backgroundColor: ORANGE },
  packagePriceRow: { flexDirection: "row", alignItems: "baseline", marginTop: 13 },
  packagePrice: { color: NAVY, fontSize: 23, fontWeight: "900" },
  packagePer: { color: MUTED, fontSize: 12 },
  benefits: { marginTop: 12, gap: 7 },
  benefitRow: { flexDirection: "row", alignItems: "center", gap: 7 },
  benefitText: { color: "#475569", fontSize: 12, flex: 1 },
  durationGrid: { flexDirection: "row", flexWrap: "wrap", gap: 9, marginTop: 9 },
  durationCard: { width: "48%", flexGrow: 1, backgroundColor: WHITE, borderWidth: 1, borderColor: BORDER, borderRadius: 13, padding: 13 },
  durationSelected: { borderColor: ORANGE, backgroundColor: "#FFF5E9" },
  durationLabel: { color: MUTED, fontSize: 12, fontWeight: "700" },
  durationLabelSelected: { color: NAVY },
  durationPrice: { color: INK, fontSize: 16, fontWeight: "900", marginTop: 5 },
  input: { backgroundColor: WHITE, borderWidth: 1, borderColor: BORDER, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 13, color: INK, fontSize: 14, marginTop: 9 },
  checkoutCard: { backgroundColor: WHITE, borderRadius: 18, padding: 16, marginTop: 20, borderWidth: 1, borderColor: BORDER },
  checkoutRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginVertical: 5, gap: 10 },
  checkoutLabel: { color: MUTED, fontSize: 12 },
  checkoutValue: { color: INK, fontSize: 12, fontWeight: "800", textAlign: "right", flexShrink: 1 },
  checkoutDivider: { height: 1, backgroundColor: BORDER, marginVertical: 12 },
  totalLabel: { color: INK, fontSize: 14, fontWeight: "800" },
  totalValue: { color: NAVY, fontSize: 23, fontWeight: "900" },
  payButton: { backgroundColor: ORANGE, minHeight: 51, borderRadius: 13, marginTop: 16, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 9, paddingHorizontal: 10 },
  payDisabled: { opacity: 0.5 },
  payText: { color: WHITE, fontSize: 13, fontWeight: "900" },
  secureNote: { color: MUTED, fontSize: 10, textAlign: "center", lineHeight: 15, marginTop: 10 },
  activeBox: { flexDirection: "row", gap: 11, backgroundColor: "#ECFDF5", borderColor: "#A7F3D0", borderWidth: 1, borderRadius: 14, padding: 13, marginBottom: 12 },
  activeIcon: { width: 34, height: 34, borderRadius: 11, backgroundColor: WHITE, alignItems: "center", justifyContent: "center" },
  activeTitle: { color: "#065F46", fontSize: 13, fontWeight: "900" },
  activeText: { color: "#047857", fontSize: 11, marginTop: 3 },
  historyCard: { backgroundColor: WHITE, borderRadius: 13, padding: 13, marginTop: 9, flexDirection: "row", alignItems: "center", gap: 10 },
  historyTitle: { color: INK, fontSize: 13, fontWeight: "800" },
  historySub: { color: MUTED, fontSize: 11, marginTop: 4 },
  status: { fontSize: 10, fontWeight: "900", textAlign: "right" },
  statusActive: { color: GREEN },
  statusPending: { color: AMBER },
  statusOther: { color: MUTED },
  errorBox: { backgroundColor: "#FEF2F2", borderRadius: 12, padding: 13, marginBottom: 12 },
  errorText: { color: "#B91C1C", fontSize: 12 },
  retry: { color: NAVY, fontSize: 12, fontWeight: "900", marginTop: 8 },
});
