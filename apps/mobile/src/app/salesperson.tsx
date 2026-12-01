import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  RefreshControl,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  View,
  Pressable,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { supabase } from '../../lib/supabase';

const BLUE = '#153D8A';
const DEEP = '#0B2457';
const ORANGE = '#F28C28';

type Traveller = {
  full_name: string | null;
  phone: string | null;
  account_status: string;
  created_at: string;
};

type DashboardData = {
  salesperson_code: string;
  full_name: string;
  total_travellers: number;
  month_travellers: number;
  travellers: Traveller[];
  commissions: { pending: number; approved: number; paid: number };
};

function formatMoney(amount: number) {
  return Number(amount || 0).toLocaleString('en-NG', {
    style: 'currency',
    currency: 'NGN',
    maximumFractionDigits: 0,
  });
}

function StatCard({
  title,
  value,
  icon,
  accent,
}: {
  title: string;
  value: string;
  icon: keyof typeof Ionicons.glyphMap;
  accent: string;
}) {
  return (
    <View style={styles.statCard}>
      <View style={[styles.statIcon, { backgroundColor: `${accent}15` }]}>
        <Ionicons name={icon} size={21} color={accent} />
      </View>
      <Text style={styles.statLabel}>{title}</Text>
      <Text style={styles.statValue}>{value}</Text>
      <View style={[styles.statLine, { backgroundColor: accent }]} />
    </View>
  );
}

export default function SalespersonDashboardScreen() {
  const router = useRouter();
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  const loadData = useCallback(async (refresh = false) => {
    if (refresh) setRefreshing(true);
    else setLoading(true);

    setError('');

    try {
      const { data: result, error: rpcError } = await supabase.rpc(
        'tsc_salesperson_dashboard'
      );

      if (rpcError) throw rpcError;
      if (!result) throw new Error('Dashboard data unavailable.');

      setData(result as DashboardData);
    } catch {
      setError('Unable to load your dashboard. Pull down to retry.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const signOut = async () => {
    const { error: signOutError } = await supabase.auth.signOut();
    if (!signOutError) router.replace('/login');
  };

  if (loading) {
    return (
      <SafeAreaView style={styles.loadingScreen}>
        <StatusBar barStyle="light-content" />
        <ActivityIndicator size="large" color={ORANGE} />
        <Text style={styles.loadingText}>Loading Sales Dashboard...</Text>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar barStyle="light-content" />
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => loadData(true)}
            tintColor={ORANGE}
          />
        }
      >
        <View style={styles.header}>
          <View style={styles.brandRow}>
            <View style={styles.brandMark}>
              <Text style={styles.brandMarkText}>TSC</Text>
            </View>
            <View>
              <Text style={styles.brandName}>TRAVELLERS SAFETY</Text>
              <Text style={styles.brandSubtitle}>COVERED · SALES NETWORK</Text>
            </View>
          </View>
          <Pressable style={styles.logoutButton} onPress={signOut}>
            <Ionicons name="log-out-outline" size={19} color="#FFFFFF" />
          </Pressable>
        </View>

        {error ? (
          <View style={styles.errorBox}>
            <Text style={styles.errorText}>{error}</Text>
            <Pressable onPress={() => loadData()} style={styles.retryButton}>
              <Text style={styles.retryText}>Retry</Text>
            </Pressable>
          </View>
        ) : data ? (
          <>
            <View style={styles.hero}>
              <Text style={styles.heroEyebrow}>SALESPERSON PORTAL</Text>
              <Text style={styles.heroTitle}>
                Welcome, {data.full_name?.split(' ')[0] || 'Salesperson'}!
              </Text>
              <Text style={styles.heroDescription}>
                Your registration performance at a glance.
              </Text>
              <View style={styles.codeBox}>
                <Text style={styles.codeLabel}>YOUR SALES CODE</Text>
                <Text style={styles.codeValue}>{data.salesperson_code}</Text>
              </View>
              <View style={styles.heroDecoration} />
            </View>

            <View style={styles.statsGrid}>
              <StatCard
                title="Total Travellers"
                value={String(data.total_travellers)}
                icon="people-outline"
                accent={BLUE}
              />
              <StatCard
                title="This Month"
                value={String(data.month_travellers)}
                icon="calendar-outline"
                accent={ORANGE}
              />
              <StatCard
                title="Pending Commission"
                value={formatMoney(data.commissions?.pending ?? 0)}
                icon="time-outline"
                accent="#C57A16"
              />
              <StatCard
                title="Commission Paid"
                value={formatMoney(data.commissions?.paid ?? 0)}
                icon="checkmark-circle-outline"
                accent="#12805C"
              />
            </View>

            <View style={styles.commissionCard}>
              <View style={styles.sectionHeader}>
                <View>
                  <Text style={styles.sectionTitle}>Commission Summary</Text>
                  <Text style={styles.sectionSubtitle}>
                    Commission generation is not yet activated.
                  </Text>
                </View>
                <View style={styles.trackingPill}>
                  <Text style={styles.trackingText}>Tracking</Text>
                </View>
              </View>
              {[
                { label: 'Pending', value: data.commissions?.pending ?? 0 },
                { label: 'Approved', value: data.commissions?.approved ?? 0 },
                { label: 'Paid', value: data.commissions?.paid ?? 0 },
              ].map((item) => (
                <View style={styles.commissionRow} key={item.label}>
                  <Text style={styles.commissionLabel}>{item.label}</Text>
                  <Text style={styles.commissionAmount}>
                    {formatMoney(item.value)}
                  </Text>
                </View>
              ))}
            </View>

            <View style={styles.travellersSection}>
              <View style={styles.sectionHeader}>
                <View>
                  <Text style={styles.sectionTitle}>My Travellers</Text>
                  <Text style={styles.sectionSubtitle}>
                    Registrations attributed to you
                  </Text>
                </View>
                <View style={styles.countPill}>
                  <Text style={styles.countText}>{data.travellers?.length ?? 0}</Text>
                </View>
              </View>

              {!data.travellers?.length ? (
                <View style={styles.emptyState}>
                  <Ionicons name="people-outline" size={36} color="#A7B6CD" />
                  <Text style={styles.emptyTitle}>No registrations yet</Text>
                  <Text style={styles.emptyText}>
                    Your registered travellers will appear here.
                  </Text>
                </View>
              ) : (
                data.travellers.map((traveller, index) => (
                  <View style={styles.travellerCard} key={`${traveller.created_at}-${index}`}>
                    <View style={styles.avatar}>
                      <Ionicons name="person-outline" size={21} color={BLUE} />
                    </View>
                    <View style={styles.travellerInfo}>
                      <Text style={styles.travellerName}>
                        {traveller.full_name || 'Traveller'}
                      </Text>
                      <Text style={styles.travellerPhone}>
                        {traveller.phone || 'Phone not provided'}
                      </Text>
                      <Text style={styles.registeredDate}>
                        Registered {new Date(traveller.created_at).toLocaleDateString()}
                      </Text>
                    </View>
                    <View style={styles.statusPill}>
                      <Text style={styles.statusText}>{traveller.account_status}</Text>
                    </View>
                  </View>
                ))
              )}
            </View>
          </>
        ) : null}

        <View style={styles.footer}>
          <Text style={styles.footerText}>TRAVEL SMART. ARRIVE SAFE.</Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: '#F3F6FB' },
  loadingScreen: {
    flex: 1,
    backgroundColor: '#F3F6FB',
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingText: { color: BLUE, marginTop: 14, fontWeight: '700' },
  scrollContent: { paddingHorizontal: 16, paddingBottom: 36 },
  header: {
    paddingVertical: 15,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 11 },
  brandMark: {
    width: 44,
    height: 44,
    borderRadius: 13,
    backgroundColor: ORANGE,
    justifyContent: 'center',
    alignItems: 'center',
  },
  brandMarkText: { color: DEEP, fontSize: 14, fontWeight: '900' },
  brandName: { color: BLUE, fontSize: 12, fontWeight: '900', letterSpacing: 0.5 },
  brandSubtitle: { color: ORANGE, fontSize: 9, fontWeight: '900', letterSpacing: 1.3, marginTop: 3 },
  logoutButton: { backgroundColor: BLUE, padding: 11, borderRadius: 12 },
  hero: {
    backgroundColor: BLUE,
    borderRadius: 24,
    padding: 22,
    marginBottom: 16,
    overflow: 'hidden',
  },
  heroEyebrow: { color: '#FFD5A6', fontSize: 10, fontWeight: '900', letterSpacing: 2 },
  heroTitle: { color: '#FFFFFF', fontSize: 25, fontWeight: '900', marginTop: 9 },
  heroDescription: { color: '#DCE8FF', fontSize: 13, marginTop: 7, lineHeight: 20 },
  codeBox: {
    alignSelf: 'flex-start',
    marginTop: 20,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 13,
    backgroundColor: 'rgba(242,140,40,0.16)',
    borderWidth: 1,
    borderColor: 'rgba(242,140,40,0.38)',
  },
  codeLabel: { color: '#FFD5A6', fontSize: 9, fontWeight: '800', letterSpacing: 1.3 },
  codeValue: { color: '#FFFFFF', fontSize: 17, fontWeight: '900', marginTop: 4, letterSpacing: 1 },
  heroDecoration: {
    position: 'absolute',
    right: -45,
    top: -55,
    width: 180,
    height: 180,
    borderRadius: 100,
    borderWidth: 30,
    borderColor: 'rgba(255,255,255,0.04)',
  },
  statsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 11 },
  statCard: {
    width: '48%',
    flexGrow: 1,
    backgroundColor: '#FFFFFF',
    borderRadius: 17,
    padding: 15,
    borderWidth: 1,
    borderColor: '#E5EAF2',
  },
  statIcon: { width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  statLabel: { fontSize: 11, color: '#66768E', fontWeight: '700', marginTop: 13 },
  statValue: { fontSize: 18, color: BLUE, fontWeight: '900', marginTop: 5 },
  statLine: { width: 30, height: 3, borderRadius: 3, marginTop: 12 },
  commissionCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 17,
    marginTop: 16,
    borderWidth: 1,
    borderColor: '#E5EAF2',
  },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 13, gap: 10 },
  sectionTitle: { fontSize: 16, fontWeight: '900', color: BLUE },
  sectionSubtitle: { fontSize: 11, color: '#7B8AA0', marginTop: 4 },
  trackingPill: { backgroundColor: '#FFF4E9', paddingHorizontal: 10, paddingVertical: 6, borderRadius: 30 },
  trackingText: { color: '#C66B12', fontSize: 10, fontWeight: '900' },
  commissionRow: { paddingVertical: 13, borderTopWidth: 1, borderTopColor: '#EEF1F6', flexDirection: 'row', justifyContent: 'space-between' },
  commissionLabel: { color: '#718096', fontSize: 12, fontWeight: '700' },
  commissionAmount: { color: BLUE, fontWeight: '900', fontSize: 13 },
  travellersSection: { marginTop: 18, backgroundColor: '#FFFFFF', borderRadius: 20, borderWidth: 1, borderColor: '#E5EAF2', padding: 17 },
  countPill: { backgroundColor: '#EAF1FF', borderRadius: 30, paddingHorizontal: 12, paddingVertical: 6 },
  countText: { color: BLUE, fontWeight: '900', fontSize: 12 },
  emptyState: { paddingVertical: 30, alignItems: 'center' },
  emptyTitle: { fontWeight: '800', color: '#34445C', marginTop: 10 },
  emptyText: { fontSize: 12, color: '#8997AA', marginTop: 5, textAlign: 'center' },
  travellerCard: { flexDirection: 'row', alignItems: 'center', gap: 11, paddingVertical: 13, borderTopWidth: 1, borderTopColor: '#EEF1F6' },
  avatar: { width: 42, height: 42, borderRadius: 14, backgroundColor: '#EAF1FF', alignItems: 'center', justifyContent: 'center' },
  travellerInfo: { flex: 1 },
  travellerName: { fontSize: 13, fontWeight: '800', color: '#233650' },
  travellerPhone: { fontSize: 11, color: '#63748C', marginTop: 3 },
  registeredDate: { fontSize: 10, color: '#98A4B5', marginTop: 4 },
  statusPill: { borderRadius: 20, paddingHorizontal: 8, paddingVertical: 5, backgroundColor: '#E8F8F0' },
  statusText: { fontSize: 9, fontWeight: '800', color: '#16805D' },
  errorBox: { padding: 20, backgroundColor: '#FFFFFF', borderRadius: 16, marginTop: 10 },
  errorText: { color: '#B42318', fontWeight: '700' },
  retryButton: { marginTop: 12, alignSelf: 'flex-start', padding: 10, backgroundColor: BLUE, borderRadius: 10 },
  retryText: { color: '#FFFFFF', fontWeight: '800' },
  footer: { paddingTop: 25, alignItems: 'center' },
  footerText: { fontSize: 9, color: '#91A0B4', fontWeight: '800', letterSpacing: 1.5 },
});
