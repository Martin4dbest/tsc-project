import React, { useCallback, useEffect, useState } from "react";
import { StatusBar } from "expo-status-bar";
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import { supabase } from "../../lib/supabase";

const API_URL = process.env.EXPO_PUBLIC_TSC_API_URL?.replace(/\/+$/, "");
const NAVY = "#071D49";
const ORANGE = "#F28C28";
const GREEN = "#059669";
const RED = "#DC2626";
const MUTED = "#64748B";

export default function IntraCityPaymentScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ reference?: string | string[] }>();
  const reference = Array.isArray(params.reference)
    ? params.reference[0]
    : params.reference;

  const [loading, setLoading] = useState(true);
  const [success, setSuccess] = useState(false);
  const [message, setMessage] = useState(
    "We are confirming your payment with Paystack."
  );

  const verifyPayment = useCallback(async () => {
    if (!reference) {
      setLoading(false);
      setSuccess(false);
      setMessage("The payment reference is missing. Please check your payment history.");
      return;
    }

    if (!API_URL) {
      setLoading(false);
      setMessage("The TSC payment service is not configured on this device.");
      return;
    }

    setLoading(true);
    setMessage("We are confirming your payment with Paystack.");

    try {
      const { data, error } = await supabase.auth.getSession();

      if (error || !data.session?.access_token) {
        setSuccess(false);
        setMessage("Please sign in again to confirm your subscription.");
        return;
      }

      const response = await fetch(
        `${API_URL}/api/payments/paystack/verify`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${data.session.access_token}`,
          },
          body: JSON.stringify({ reference }),
        }
      );

      const result = await response.json();

      if (!response.ok || !result.success) {
        setSuccess(false);
        setMessage(
          result.error ||
            "Your payment has not been confirmed yet. You can retry verification."
        );
        return;
      }

      setSuccess(true);
      setMessage(
        result.alreadyProcessed
          ? "Your Intra-City subscription has already been confirmed."
          : "Your payment is verified and your Intra-City protection is now active."
      );
    } catch (error) {
      console.error("Intra-City payment verification failed:", error);
      setSuccess(false);
      setMessage(
        "We could not reach the payment service. Your payment may still be confirmed by Paystack. Please retry."
      );
    } finally {
      setLoading(false);
    }
  }, [reference]);

  useEffect(() => {
    void verifyPayment();
  }, [verifyPayment]);

  return (
    <SafeAreaView style={styles.safe}>
      <StatusBar style="light" />
      <View style={styles.header}>
        <Text style={styles.headerEyebrow}>TSC PROTECTION</Text>
        <Text style={styles.headerTitle}>Payment confirmation</Text>
      </View>

      <View style={styles.content}>
        <View
          style={[
            styles.iconCircle,
            success ? styles.successCircle : loading ? styles.pendingCircle : styles.errorCircle,
          ]}
        >
          {loading ? (
            <ActivityIndicator size="large" color={ORANGE} />
          ) : (
            <Ionicons
              name={success ? "checkmark-circle" : "time-outline"}
              size={43}
              color={success ? GREEN : RED}
            />
          )}
        </View>

        <Text style={styles.title}>
          {loading
            ? "Verifying your payment"
            : success
              ? "Protection activated"
              : "Confirmation pending"}
        </Text>
        <Text style={styles.description}>{message}</Text>

        {reference ? (
          <View style={styles.referenceBox}>
            <Text style={styles.referenceLabel}>PAYMENT REFERENCE</Text>
            <Text selectable style={styles.referenceValue}>{reference}</Text>
          </View>
        ) : null}

        {!loading && !success ? (
          <Pressable style={styles.retryButton} onPress={() => void verifyPayment()}>
            <Ionicons name="refresh" size={17} color="#FFFFFF" />
            <Text style={styles.buttonText}>Retry verification</Text>
          </Pressable>
        ) : null}

        <Pressable
          style={[styles.homeButton, !success && styles.secondaryButton]}
          onPress={() => router.replace("/intra-city")}
        >
          <Text style={[styles.homeButtonText, !success && styles.secondaryButtonText]}>
            {success ? "View my protection" : "Return to Intra-City"}
          </Text>
          <Ionicons
            name="arrow-forward"
            size={17}
            color={success ? "#FFFFFF" : NAVY}
          />
        </Pressable>

        <Text style={styles.footnote}>
          TSC activates protection only after the payment provider confirms the transaction.
        </Text>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: "#F4F6F9" },
  header: { backgroundColor: NAVY, paddingHorizontal: 22, paddingTop: 20, paddingBottom: 25 },
  headerEyebrow: { color: "#F9B66C", fontSize: 10, fontWeight: "900", letterSpacing: 1.5 },
  headerTitle: { color: "#FFFFFF", fontSize: 22, fontWeight: "900", marginTop: 6 },
  content: { flex: 1, alignItems: "center", justifyContent: "center", padding: 25 },
  iconCircle: { width: 86, height: 86, borderRadius: 43, alignItems: "center", justifyContent: "center", marginBottom: 22 },
  successCircle: { backgroundColor: "#D1FAE5" },
  pendingCircle: { backgroundColor: "#FFF7ED" },
  errorCircle: { backgroundColor: "#FEE2E2" },
  title: { color: NAVY, fontSize: 22, fontWeight: "900", textAlign: "center" },
  description: { color: MUTED, fontSize: 14, lineHeight: 22, textAlign: "center", marginTop: 10 },
  referenceBox: { width: "100%", backgroundColor: "#FFFFFF", borderWidth: 1, borderColor: "#E2E8F0", borderRadius: 13, padding: 14, marginTop: 25 },
  referenceLabel: { color: MUTED, fontSize: 9, fontWeight: "900", letterSpacing: 1 },
  referenceValue: { color: NAVY, fontSize: 12, fontWeight: "800", marginTop: 7 },
  retryButton: { minHeight: 48, borderRadius: 12, backgroundColor: ORANGE, paddingHorizontal: 18, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 9, marginTop: 23, width: "100%" },
  buttonText: { color: "#FFFFFF", fontSize: 13, fontWeight: "900" },
  homeButton: { minHeight: 50, borderRadius: 12, backgroundColor: NAVY, paddingHorizontal: 18, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 10, marginTop: 13, width: "100%" },
  homeButtonText: { color: "#FFFFFF", fontSize: 13, fontWeight: "900" },
  secondaryButton: { backgroundColor: "#FFFFFF", borderWidth: 1, borderColor: "#CBD5E1" },
  secondaryButtonText: { color: NAVY },
  footnote: { color: MUTED, fontSize: 10, lineHeight: 16, textAlign: "center", marginTop: 22 },
});
