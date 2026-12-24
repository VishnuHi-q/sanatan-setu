import React, { useCallback, useMemo, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  ActivityIndicator,
  RefreshControl,
} from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { StatusBar } from 'expo-status-bar';
import {
  Wallet,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  Sparkles,
  Calendar,
  Clock,
  Edit3,
  Check,
  X,
  ShieldCheck,
  PackageCheck,
} from 'lucide-react-native';
import { useAppSettings } from '../../context/AppSettingsContext';
import { supabase } from '../../lib/supabase';

interface PriestEarningsProfile {
  id: string;
  full_name: string;
  payout_upi: string | null;
}

interface EarningBookingRow {
  id: string;
  booking_date: string;
  time_slot: string;
  city: string;
  with_samagri: boolean;
  total_amount: number;
  advance_amount: number;
  balance_amount: number;
  advance_payment_status: 'pending' | 'paid' | 'refunded';
  balance_payment_status: 'pending' | 'paid_online' | 'paid_cash';
  booking_status: string;
  is_priority_rescue: boolean;
  sos_bonus_amount: number;
  ritual:
    | {
        title_en: string;
        title_hi: string;
      }
    | {
        title_en: string;
        title_hi: string;
      }[]
    | null;
}

type FilterPeriod = 'all' | 'month';

function formatMoney(amount: number): string {
  return `₹${Math.round(amount || 0).toLocaleString('en-IN')}`;
}

function formatDate(iso: string): string {
  const parts = iso.split('-').map(Number);
  if (parts.length !== 3) return iso;
  const d = new Date(parts[0], parts[1] - 1, parts[2]);
  return d.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

function getRitualTitle(
  ritual: EarningBookingRow['ritual'],
  isHi: boolean
): string {
  if (!ritual) return isHi ? 'वैदिक पूजा' : 'Vedic Puja';
  const ref = Array.isArray(ritual) ? ritual[0] : ritual;
  if (!ref) return isHi ? 'वैदिक पूजा' : 'Vedic Puja';
  return isHi ? ref.title_hi : ref.title_en;
}

export default function PriestEarningsScreen() {
  const router = useRouter();
  const { theme, language } = useAppSettings();
  const isHi = language === 'hi';

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [period, setPeriod] = useState<FilterPeriod>('all');
  const [bannerError, setBannerError] = useState<string | null>(null);
  const [bannerSuccess, setBannerSuccess] = useState<string | null>(null);

  const [priest, setPriest] = useState<PriestEarningsProfile | null>(null);
  const [completedRows, setCompletedRows] = useState<EarningBookingRow[]>([]);
  const [activePipelineTotal, setActivePipelineTotal] = useState(0);

  const [editingUpi, setEditingUpi] = useState(false);
  const [upiDraft, setUpiDraft] = useState('');
  const [savingUpi, setSavingUpi] = useState(false);

  const loadEarnings = useCallback(
    async (isPull = false) => {
      if (isPull) setRefreshing(true);
      else setLoading(true);
      setBannerError(null);

      try {
        const {
          data: { user },
        } = await supabase.auth.getUser();

        if (!user) {
          router.replace('/(auth)/login');
          return;
        }

        const { data: priestRow, error: priestErr } = await supabase
          .from('priest_profiles')
          .select('id, full_name, payout_upi')
          .eq('user_id', user.id)
          .maybeSingle();

        if (priestErr) throw priestErr;

        if (!priestRow) {
          setPriest(null);
          setCompletedRows([]);
          setActivePipelineTotal(0);
          return;
        }

        const typedPriest = priestRow as PriestEarningsProfile;
        setPriest(typedPriest);
        setUpiDraft(typedPriest.payout_upi || '');

        const { data: bookings, error: bookErr } = await supabase
          .from('bookings')
          .select(
            `
            id,
            booking_date,
            time_slot,
            city,
            with_samagri,
            total_amount,
            advance_amount,
            balance_amount,
            advance_payment_status,
            balance_payment_status,
            booking_status,
            is_priority_rescue,
            sos_bonus_amount,
            ritual:rituals (
              title_en,
              title_hi
            )
          `
          )
          .eq('priest_id', typedPriest.id)
          .in('booking_status', [
            'completed',
            'accepted',
            'on_the_way',
            'arrived',
            'in_progress',
          ])
          .order('booking_date', { ascending: false });

        if (bookErr) throw bookErr;

        const rows = (bookings as EarningBookingRow[]) || [];
        const completed = rows.filter((r) => r.booking_status === 'completed');
        const pipeline = rows
          .filter((r) => r.booking_status !== 'completed')
          .reduce(
            (sum, r) =>
              sum + Number(r.total_amount || 0) + Number(r.sos_bonus_amount || 0),
            0
          );

        setCompletedRows(completed);
        setActivePipelineTotal(pipeline);
      } catch (err: any) {
        setBannerError(err?.message || 'Could not load Dakshina ledger.');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [router]
  );

  useFocusEffect(
    useCallback(() => {
      loadEarnings(false);
    }, [loadEarnings])
  );

  const filteredRows = useMemo(() => {
    if (period === 'all') return completedRows;
    const now = new Date();
    const prefix = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(
      2,
      '0'
    )}`;
    return completedRows.filter((r) => r.booking_date.startsWith(prefix));
  }, [completedRows, period]);

  const totals = useMemo(() => {
    return filteredRows.reduce(
      (acc, r) => {
        const total = Number(r.total_amount || 0);
        const advance = Number(r.advance_amount || Math.round(total * 0.2));
        const balance = Number(r.balance_amount || total - advance);
        const bonus = Number(r.sos_bonus_amount || 0);

        acc.gross += total + bonus;
        acc.advance += advance;
        acc.balance += balance;
        acc.sosBonus += bonus;
        return acc;
      },
      { gross: 0, advance: 0, balance: 0, sosBonus: 0 }
    );
  }, [filteredRows]);

  const handleSaveUpi = async () => {
    if (!priest) return;
    setBannerError(null);
    setBannerSuccess(null);

    const trimmed = upiDraft.trim();
    if (trimmed && !/^[\w.\-]{2,}@[a-zA-Z]{2,}$/.test(trimmed)) {
      setBannerError(
        isHi
          ? 'कृपया सही UPI ID दर्ज करें (उदाहरण: name@oksbi या 9876543210@ybl)'
          : 'Enter a valid UPI ID (e.g., name@oksbi or 9876543210@ybl).'
      );
      return;
    }

    setSavingUpi(true);
    try {
      const { error } = await supabase
        .from('priest_profiles')
        .update({ payout_upi: trimmed || null })
        .eq('id', priest.id);

      if (error) throw error;

      setPriest({ ...priest, payout_upi: trimmed || null });
      setEditingUpi(false);
      setBannerSuccess(
        isHi
          ? 'आपकी भुगतान UPI ID सफलतापूर्वक सहेजी गई।'
          : 'Payout UPI ID saved for 20% advance settlements.'
      );
    } catch (err: any) {
      setBannerError(err?.message || 'Could not save UPI ID.');
    } finally {
      setSavingUpi(false);
    }
  };

  return (
    <LinearGradient colors={theme.bgGradient} style={{ flex: 1 }}>
      <StatusBar style={theme.statusBarStyle} />
      <SafeAreaView style={{ flex: 1 }} edges={['top']}>
        {/* Header */}
        <View style={[styles.header, { borderBottomColor: theme.border }]}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.headerTitle, { color: theme.text }]}>
              {isHi ? 'दक्षिणा एवं भुगतान' : 'Dakshina & Payouts'}
            </Text>
            <Text style={[styles.headerSub, { color: theme.textMuted }]}>
              {isHi
                ? '20% ऑनलाइन अग्रिम व 80% प्रत्यक्ष दक्षिणा विवरण'
                : '20% advance settlements & 80% direct Cash/UPI ledger'}
            </Text>
          </View>
          <TouchableOpacity
            onPress={() => loadEarnings(true)}
            style={[
              styles.iconBtn,
              { backgroundColor: theme.surface, borderColor: theme.border },
            ]}
          >
            <RefreshCw size={17} color={theme.text} />
          </TouchableOpacity>
        </View>

        {loading ? (
          <View style={styles.centerWrap}>
            <ActivityIndicator size="large" color={theme.primary} />
          </View>
        ) : (
          <ScrollView
            contentContainerStyle={styles.scrollContent}
            showsVerticalScrollIndicator={false}
            refreshControl={
              <RefreshControl
                refreshing={refreshing}
                onRefresh={() => loadEarnings(true)}
                tintColor={theme.primary}
              />
            }
          >
            {bannerError ? (
              <View
                style={[
                  styles.banner,
                  { backgroundColor: theme.errorBg, borderColor: theme.error },
                ]}
              >
                <AlertCircle size={16} color={theme.error} />
                <Text style={[styles.bannerText, { color: theme.error }]}>
                  {bannerError}
                </Text>
              </View>
            ) : null}

            {bannerSuccess ? (
              <View
                style={[
                  styles.banner,
                  { backgroundColor: theme.successBg, borderColor: theme.success },
                ]}
              >
                <CheckCircle2 size={16} color={theme.success} />
                <Text style={[styles.bannerText, { color: theme.success }]}>
                  {bannerSuccess}
                </Text>
              </View>
            ) : null}

            {/* Period Toggle */}
            <View
              style={[
                styles.periodRow,
                { backgroundColor: theme.surface, borderColor: theme.border },
              ]}
            >
              <TouchableOpacity
                onPress={() => setPeriod('all')}
                style={[
                  styles.periodBtn,
                  period === 'all' && { backgroundColor: theme.primary },
                ]}
              >
                <Text
                  style={[
                    styles.periodText,
                    {
                      color:
                        period === 'all' ? theme.onPrimary : theme.textSecondary,
                    },
                  ]}
                >
                  {isHi ? 'कुल अवधि' : 'All Time'}
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => setPeriod('month')}
                style={[
                  styles.periodBtn,
                  period === 'month' && { backgroundColor: theme.primary },
                ]}
              >
                <Text
                  style={[
                    styles.periodText,
                    {
                      color:
                        period === 'month' ? theme.onPrimary : theme.textSecondary,
                    },
                  ]}
                >
                  {isHi ? 'इस माह' : 'This Month'}
                </Text>
              </TouchableOpacity>
            </View>

            {/* Hero Earnings Card */}
            <View
              style={[
                styles.heroCard,
                { backgroundColor: theme.surface, borderColor: theme.borderActive },
              ]}
            >
              <View style={styles.heroTopRow}>
                <View style={styles.heroBadgeRow}>
                  <Wallet size={16} color={theme.primary} />
                  <Text style={[styles.heroLabel, { color: theme.textSecondary }]}>
                    {period === 'all'
                      ? isHi
                        ? 'कुल अर्जित दक्षिणा'
                        : 'Total Completed Dakshina'
                      : isHi
                      ? 'इस माह की दक्षिणा'
                      : "This Month's Dakshina"}
                  </Text>
                </View>
                <View
                  style={[
                    styles.countPill,
                    { backgroundColor: theme.primaryContainer },
                  ]}
                >
                  <Text
                    style={[
                      styles.countPillText,
                      { color: theme.onPrimaryContainer },
                    ]}
                  >
                    {filteredRows.length} {isHi ? 'पूजाएं' : 'Pujas'}
                  </Text>
                </View>
              </View>

              <Text style={[styles.heroAmount, { color: theme.success }]}>
                {formatMoney(totals.gross)}
              </Text>

              {activePipelineTotal > 0 ? (
                <Text style={[styles.pipelineNote, { color: theme.textMuted }]}>
                  {isHi
                    ? `आगामी सक्रिय पूजाओं में अपेक्षित: ${formatMoney(
                        activePipelineTotal
                      )}`
                    : `Expected from active upcoming pujas: ${formatMoney(
                        activePipelineTotal
                      )}`}
                </Text>
              ) : null}

              <View
                style={[styles.splitRow, { borderTopColor: theme.border }]}
              >
                <View style={styles.splitCol}>
                  <Text style={[styles.splitLabel, { color: theme.textMuted }]}>
                    {isHi ? '20% ऑनलाइन अग्रिम' : '20% Platform Advance'}
                  </Text>
                  <Text style={[styles.splitVal, { color: theme.primary }]}>
                    {formatMoney(totals.advance)}
                  </Text>
                </View>
                <View
                  style={[styles.splitDivider, { backgroundColor: theme.border }]}
                />
                <View style={styles.splitCol}>
                  <Text style={[styles.splitLabel, { color: theme.textMuted }]}>
                    {isHi ? '80% प्रत्यक्ष नकद/UPI' : '80% Direct Cash/UPI'}
                  </Text>
                  <Text style={[styles.splitVal, { color: theme.text }]}>
                    {formatMoney(totals.balance)}
                  </Text>
                </View>
              </View>

              {totals.sosBonus > 0 ? (
                <View
                  style={[
                    styles.bonusStrip,
                    { backgroundColor: theme.primaryContainer },
                  ]}
                >
                  <Sparkles size={14} color={theme.onPrimaryContainer} />
                  <Text
                    style={[
                      styles.bonusText,
                      { color: theme.onPrimaryContainer },
                    ]}
                  >
                    {isHi
                      ? `SOS सहायता बोनस शामिल: ${formatMoney(totals.sosBonus)}`
                      : `Includes SOS Rescue Bonus: ${formatMoney(totals.sosBonus)}`}
                  </Text>
                </View>
              ) : null}
            </View>

            {/* UPI Payout Settings Card */}
            <View
              style={[
                styles.upiCard,
                { backgroundColor: theme.surface, borderColor: theme.border },
              ]}
            >
              <View style={styles.upiHeader}>
                <View style={{ flex: 1 }}>
                  <View style={styles.upiTitleRow}>
                    <ShieldCheck size={16} color={theme.primary} />
                    <Text style={[styles.upiTitle, { color: theme.text }]}>
                      {isHi ? 'भुगतान UPI ID' : 'Payout UPI ID'}
                    </Text>
                  </View>
                  <Text style={[styles.upiSub, { color: theme.textMuted }]}>
                    {isHi
                      ? '20% ऑनलाइन अग्रिम व SOS बोनस निपटान के लिए'
                      : 'Used for 20% online advance & SOS bonus settlements'}
                  </Text>
                </View>
                {!editingUpi ? (
                  <TouchableOpacity
                    onPress={() => {
                      setUpiDraft(priest?.payout_upi || '');
                      setEditingUpi(true);
                    }}
                    style={[
                      styles.editSmallBtn,
                      {
                        backgroundColor: theme.surfaceSubtle,
                        borderColor: theme.border,
                      },
                    ]}
                  >
                    <Edit3 size={14} color={theme.primary} />
                    <Text style={[styles.editSmallText, { color: theme.primary }]}>
                      {priest?.payout_upi
                        ? isHi
                          ? 'बदलें'
                          : 'Edit'
                        : isHi
                        ? 'जोड़ें'
                        : 'Add'}
                    </Text>
                  </TouchableOpacity>
                ) : null}
              </View>

              {editingUpi ? (
                <View style={{ marginTop: 12 }}>
                  <TextInput
                    value={upiDraft}
                    onChangeText={setUpiDraft}
                    placeholder="e.g. acharya@okaxis"
                    placeholderTextColor={theme.textMuted}
                    autoCapitalize="none"
                    autoCorrect={false}
                    style={[
                      styles.upiInput,
                      {
                        backgroundColor: theme.surfaceSubtle,
                        borderColor: theme.borderActive,
                        color: theme.text,
                      },
                    ]}
                  />
                  <View style={styles.upiActionRow}>
                    <TouchableOpacity
                      onPress={() => {
                        setEditingUpi(false);
                        setUpiDraft(priest?.payout_upi || '');
                      }}
                      style={[
                        styles.upiCancelBtn,
                        { borderColor: theme.border },
                      ]}
                    >
                      <X size={15} color={theme.textSecondary} />
                      <Text
                        style={[
                          styles.upiCancelText,
                          { color: theme.textSecondary },
                        ]}
                      >
                        {isHi ? 'रद्द करें' : 'Cancel'}
                      </Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      onPress={handleSaveUpi}
                      disabled={savingUpi}
                      style={[
                        styles.upiSaveBtn,
                        { backgroundColor: theme.primary },
                      ]}
                    >
                      {savingUpi ? (
                        <ActivityIndicator size="small" color={theme.onPrimary} />
                      ) : (
                        <>
                          <Check size={15} color={theme.onPrimary} />
                          <Text
                            style={[
                              styles.upiSaveText,
                              { color: theme.onPrimary },
                            ]}
                          >
                            {isHi ? 'सहेजें' : 'Save UPI'}
                          </Text>
                        </>
                      )}
                    </TouchableOpacity>
                  </View>
                </View>
              ) : (
                <View
                  style={[
                    styles.upiValueBox,
                    {
                      backgroundColor: theme.surfaceSubtle,
                      borderColor: theme.border,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.upiValueText,
                      {
                        color: priest?.payout_upi
                          ? theme.text
                          : theme.textMuted,
                      },
                    ]}
                  >
                    {priest?.payout_upi ||
                      (isHi
                        ? 'कोई UPI ID सेट नहीं है — कृपया जोड़ें'
                        : 'No UPI ID added yet — tap Add to configure')}
                  </Text>
                </View>
              )}
            </View>

            {/* Per-Puja Receipt Ledger */}
            <Text style={[styles.sectionHeading, { color: theme.text }]}>
              {isHi ? 'पूजा-वार दक्षिणा रसीदें' : 'Per-Puja Receipt Breakdown'}
            </Text>

            {filteredRows.length === 0 ? (
              <View
                style={[
                  styles.emptyCard,
                  { backgroundColor: theme.surface, borderColor: theme.border },
                ]}
              >
                <Wallet size={28} color={theme.textMuted} />
                <Text style={[styles.emptyTitle, { color: theme.text }]}>
                  {isHi ? 'कोई पूर्ण पूजा रिकॉर्ड नहीं' : 'No Completed Pujas Yet'}
                </Text>
                <Text style={[styles.emptySub, { color: theme.textMuted }]}>
                  {isHi
                    ? 'पूर्ण हुई पूजाओं का 20% अग्रिम और 80% दक्षिणा विवरण यहाँ दिखाई देगा।'
                    : 'Completed pujas and their 20% advance / 80% direct splits will appear here.'}
                </Text>
              </View>
            ) : (
              filteredRows.map((row) => {
                const total = Number(row.total_amount || 0);
                const advance = Number(
                  row.advance_amount || Math.round(total * 0.2)
                );
                const balance = Number(row.balance_amount || total - advance);
                const bonus = Number(row.sos_bonus_amount || 0);

                return (
                  <View
                    key={row.id}
                    style={[
                      styles.receiptCard,
                      {
                        backgroundColor: theme.surface,
                        borderColor: theme.border,
                      },
                    ]}
                  >
                    <View style={styles.receiptTop}>
                      <View style={{ flex: 1 }}>
                        <Text
                          style={[styles.receiptTitle, { color: theme.text }]}
                        >
                          {getRitualTitle(row.ritual, isHi)}
                        </Text>
                        <View style={styles.receiptMetaRow}>
                          <Calendar size={12} color={theme.textMuted} />
                          <Text
                            style={[
                              styles.receiptMetaText,
                              { color: theme.textMuted },
                            ]}
                          >
                            {formatDate(row.booking_date)}
                          </Text>
                          <Clock size={12} color={theme.textMuted} />
                          <Text
                            style={[
                              styles.receiptMetaText,
                              { color: theme.textMuted },
                            ]}
                          >
                            {row.time_slot}
                          </Text>
                        </View>
                      </View>
                      <Text
                        style={[styles.receiptTotal, { color: theme.success }]}
                      >
                        {formatMoney(total + bonus)}
                      </Text>
                    </View>

                    <View
                      style={[
                        styles.receiptBreakdown,
                        { backgroundColor: theme.surfaceSubtle },
                      ]}
                    >
                      <View style={styles.breakdownRow}>
                        <Text
                          style={[
                            styles.breakdownLabel,
                            { color: theme.textSecondary },
                          ]}
                        >
                          {isHi ? '20% ऑनलाइन अग्रिम' : '20% Online Advance'}
                        </Text>
                        <Text
                          style={[
                            styles.breakdownVal,
                            { color: theme.primary },
                          ]}
                        >
                          {formatMoney(advance)} •{' '}
                          {row.advance_payment_status === 'paid'
                            ? isHi
                              ? 'प्राप्त'
                              : 'Settled'
                            : isHi
                            ? 'प्रतीक्षित'
                            : 'Pending'}
                        </Text>
                      </View>

                      <View style={styles.breakdownRow}>
                        <Text
                          style={[
                            styles.breakdownLabel,
                            { color: theme.textSecondary },
                          ]}
                        >
                          {isHi ? '80% प्रत्यक्ष दक्षिणा' : '80% Direct Balance'}
                        </Text>
                        <Text
                          style={[styles.breakdownVal, { color: theme.text }]}
                        >
                          {formatMoney(balance)} •{' '}
                          {row.balance_payment_status === 'paid_online'
                            ? 'UPI / Online'
                            : isHi
                            ? 'नकद / UPI'
                            : 'Cash / UPI'}
                        </Text>
                      </View>

                      {bonus > 0 ? (
                        <View style={styles.breakdownRow}>
                          <Text
                            style={[
                              styles.breakdownLabel,
                              { color: theme.warning },
                            ]}
                          >
                            {isHi ? 'SOS सहायता बोनस' : 'SOS Rescue Bonus'}
                          </Text>
                          <Text
                            style={[
                              styles.breakdownVal,
                              { color: theme.warning },
                            ]}
                          >
                            +{formatMoney(bonus)}
                          </Text>
                        </View>
                      ) : null}
                    </View>

                    {row.with_samagri ? (
                      <View style={styles.samagriFootnote}>
                        <PackageCheck size={12} color={theme.primary} />
                        <Text
                          style={[
                            styles.samagriFootnoteText,
                            { color: theme.textMuted },
                          ]}
                        >
                          {isHi
                            ? 'पूजा सामग्री पैकेज शामिल'
                            : 'Includes Puja Samagri package'}
                        </Text>
                      </View>
                    ) : null}
                  </View>
                );
              })
            )}
          </ScrollView>
        )}
      </SafeAreaView>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderBottomWidth: 1,
  },
  headerTitle: {
    fontSize: 21,
    fontWeight: '800',
  },
  headerSub: {
    fontSize: 12,
    marginTop: 2,
  },
  iconBtn: {
    width: 38,
    height: 38,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  centerWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 40,
  },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    marginBottom: 14,
  },
  bannerText: {
    flex: 1,
    fontSize: 13,
    fontWeight: '600',
  },
  periodRow: {
    flexDirection: 'row',
    borderRadius: 12,
    borderWidth: 1,
    padding: 4,
    marginBottom: 14,
  },
  periodBtn: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: 9,
    alignItems: 'center',
  },
  periodText: {
    fontSize: 13,
    fontWeight: '700',
  },
  heroCard: {
    borderRadius: 18,
    borderWidth: 1.5,
    padding: 16,
    marginBottom: 14,
  },
  heroTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  heroBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  heroLabel: {
    fontSize: 13,
    fontWeight: '700',
  },
  countPill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  countPillText: {
    fontSize: 11,
    fontWeight: '700',
  },
  heroAmount: {
    fontSize: 32,
    fontWeight: '900',
    marginTop: 8,
  },
  pipelineNote: {
    fontSize: 12,
    marginTop: 4,
  },
  splitRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: 1,
  },
  splitCol: {
    flex: 1,
  },
  splitDivider: {
    width: 1,
    height: 32,
    marginHorizontal: 12,
  },
  splitLabel: {
    fontSize: 11,
    fontWeight: '600',
  },
  splitVal: {
    fontSize: 16,
    fontWeight: '800',
    marginTop: 3,
  },
  bonusStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 12,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 10,
  },
  bonusText: {
    fontSize: 12,
    fontWeight: '700',
  },
  upiCard: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 14,
    marginBottom: 20,
  },
  upiHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  upiTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  upiTitle: {
    fontSize: 15,
    fontWeight: '800',
  },
  upiSub: {
    fontSize: 12,
    marginTop: 2,
  },
  editSmallBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 10,
    borderWidth: 1,
  },
  editSmallText: {
    fontSize: 12,
    fontWeight: '700',
  },
  upiValueBox: {
    marginTop: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1,
  },
  upiValueText: {
    fontSize: 13,
    fontWeight: '600',
  },
  upiInput: {
    borderWidth: 1.5,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    fontWeight: '600',
  },
  upiActionRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 8,
    marginTop: 10,
  },
  upiCancelBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
  },
  upiCancelText: {
    fontSize: 12,
    fontWeight: '700',
  },
  upiSaveBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 10,
  },
  upiSaveText: {
    fontSize: 12,
    fontWeight: '800',
  },
  sectionHeading: {
    fontSize: 15,
    fontWeight: '800',
    marginBottom: 10,
  },
  emptyCard: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 24,
    alignItems: 'center',
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: '700',
    marginTop: 10,
  },
  emptySub: {
    fontSize: 12,
    textAlign: 'center',
    marginTop: 4,
    lineHeight: 18,
  },
  receiptCard: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 14,
    marginBottom: 12,
  },
  receiptTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  receiptTitle: {
    fontSize: 15,
    fontWeight: '800',
  },
  receiptMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginTop: 4,
  },
  receiptMetaText: {
    fontSize: 11,
    marginRight: 6,
  },
  receiptTotal: {
    fontSize: 16,
    fontWeight: '900',
  },
  receiptBreakdown: {
    marginTop: 12,
    borderRadius: 12,
    padding: 10,
    gap: 6,
  },
  breakdownRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  breakdownLabel: {
    fontSize: 12,
    fontWeight: '600',
  },
  breakdownVal: {
    fontSize: 12,
    fontWeight: '700',
  },
  samagriFootnote: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginTop: 8,
  },
  samagriFootnoteText: {
    fontSize: 11,
    fontWeight: '600',
  },
});