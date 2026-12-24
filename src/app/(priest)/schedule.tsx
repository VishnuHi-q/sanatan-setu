import React, { useCallback, useMemo, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
  Linking,
} from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { StatusBar } from 'expo-status-bar';
import {
  Calendar,
  Clock,
  MapPin,
  Sun,
  Moon,
  RefreshCw,
  Check,
  Ban,
  ChevronRight,
  AlertCircle,
  CheckCircle2,
  PackageCheck,
  Navigation,
} from 'lucide-react-native';
import { useAppSettings } from '../../context/AppSettingsContext';
import { supabase } from '../../lib/supabase';
import { buildGoogleMapsUrl } from '../../lib/location';

function formatUniqueAddress(
  address?: string | null,
  city?: string | null
): string {
  const addr = (address || '').trim();
  const cty = (city || '').trim();
  if (!addr) return cty;
  if (!cty) return addr;
  const norm = (s: string) =>
    s
      .toLowerCase()
      .replace(/[\s,()\-./\\]+/g, ' ')
      .trim();
  const addrNorm = norm(addr);
  const ctyNorm = norm(cty);
  if (!ctyNorm || addrNorm.includes(ctyNorm)) return addr;
  const addrWords = new Set(addrNorm.split(/\s+/).filter(Boolean));
  const ctyWords = ctyNorm.split(/\s+/).filter(Boolean);
  if (ctyWords.length > 0 && ctyWords.every((w) => addrWords.has(w))) {
    return addr;
  }
  return `${addr}, ${cty}`;
}

interface PriestScheduleRow {
  id: string;
  full_name: string;
  city: string;
  is_available: boolean;
  blocked_dates: string[] | null;
  preferred_slots: string[] | null;
}

interface UpcomingBookingRow {
  id: string;
  booking_date: string;
  time_slot: string;
  city: string;
  address: string;
  devotee_lat: number | null;
  devotee_lng: number | null;
  with_samagri: boolean;
  total_amount: number;
  booking_status: string;
  ritual:
    | {
        title_en: string;
        title_hi: string;
        duration_mins: number;
      }
    | {
        title_en: string;
        title_hi: string;
        duration_mins: number;
      }[]
    | null;
}

const SLOT_OPTIONS = [
  {
    key: 'Morning',
    en: 'Morning',
    hi: 'प्रातःकाल',
    windowEn: '6:00 AM – 12:00 PM',
    windowHi: 'सुबह 6:00 – दोपहर 12:00',
  },
  {
    key: 'Afternoon',
    en: 'Afternoon',
    hi: 'मध्याह्न',
    windowEn: '12:00 PM – 5:00 PM',
    windowHi: 'दोपहर 12:00 – शाम 5:00',
  },
  {
    key: 'Evening',
    en: 'Evening',
    hi: 'सायंकाल',
    windowEn: '5:00 PM – 9:00 PM',
    windowHi: 'शाम 5:00 – रात 9:00',
  },
];

function toLocalIsoDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function buildNext14Days() {
  const days: {
    iso: string;
    weekday: string;
    dayNum: string;
    month: string;
    isToday: boolean;
  }[] = [];

  const today = new Date();
  for (let i = 0; i < 14; i++) {
    const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() + i);
    days.push({
      iso: toLocalIsoDate(d),
      weekday: d.toLocaleDateString('en-IN', { weekday: 'short' }),
      dayNum: String(d.getDate()),
      month: d.toLocaleDateString('en-IN', { month: 'short' }),
      isToday: i === 0,
    });
  }
  return days;
}

function formatReadableDate(iso: string): string {
  const parts = iso.split('-').map(Number);
  if (parts.length !== 3) return iso;
  const d = new Date(parts[0], parts[1] - 1, parts[2]);
  return d.toLocaleDateString('en-IN', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  });
}

function getRitualMeta(ritual: UpcomingBookingRow['ritual']) {
  if (!ritual) return null;
  return Array.isArray(ritual) ? ritual[0] ?? null : ritual;
}

export default function PriestScheduleScreen() {
  const router = useRouter();
  const { theme, language } = useAppSettings();
  const isHi = language === 'hi';

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [savingKey, setSavingKey] = useState<string | null>(null);
  const [bannerError, setBannerError] = useState<string | null>(null);
  const [bannerSuccess, setBannerSuccess] = useState<string | null>(null);

  const [priest, setPriest] = useState<PriestScheduleRow | null>(null);
  const [blockedDates, setBlockedDates] = useState<string[]>([]);
  const [preferredSlots, setPreferredSlots] = useState<string[]>([
    'Morning',
    'Afternoon',
    'Evening',
  ]);
  const [upcoming, setUpcoming] = useState<UpcomingBookingRow[]>([]);

  const next14Days = useMemo(() => buildNext14Days(), []);

  const bookedDateSet = useMemo(() => {
    const set = new Set<string>();
    upcoming.forEach((b) => set.add(b.booking_date));
    return set;
  }, [upcoming]);

  const loadSchedule = useCallback(async (isPull = false) => {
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
        .select('id, full_name, city, is_available, blocked_dates, preferred_slots')
        .eq('user_id', user.id)
        .maybeSingle();

      if (priestErr) throw priestErr;

      if (!priestRow) {
        setPriest(null);
        setUpcoming([]);
        return;
      }

      const typedPriest = priestRow as PriestScheduleRow;
      setPriest(typedPriest);
      setBlockedDates(
        Array.isArray(typedPriest.blocked_dates) ? typedPriest.blocked_dates : []
      );
      setPreferredSlots(
        Array.isArray(typedPriest.preferred_slots) && typedPriest.preferred_slots.length > 0
          ? typedPriest.preferred_slots
          : ['Morning', 'Afternoon', 'Evening']
      );

      const { data: bookingRows, error: bookingErr } = await supabase
        .from('bookings')
        .select(
          `
          id,
          booking_date,
          time_slot,
          city,
          address,
          devotee_lat,
          devotee_lng,
          with_samagri,
          total_amount,
          booking_status,
          ritual:rituals (
            title_en,
            title_hi,
            duration_mins
          )
        `
        )
        .eq('priest_id', typedPriest.id)
        .in('booking_status', ['accepted', 'on_the_way', 'arrived', 'in_progress'])
        .order('booking_date', { ascending: true })
        .order('time_slot', { ascending: true });

      if (bookingErr) throw bookingErr;
      setUpcoming((bookingRows as UpcomingBookingRow[]) || []);
    } catch (err: any) {
      setBannerError(err?.message || 'Could not load your schedule.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [router]);

  useFocusEffect(
    useCallback(() => {
      loadSchedule(false);
    }, [loadSchedule])
  );

  const handleToggleSlot = async (slotKey: string) => {
    if (!priest || savingKey) return;
    setBannerError(null);
    setBannerSuccess(null);

    const exists = preferredSlots.includes(slotKey);
    if (exists && preferredSlots.length === 1) {
      setBannerError(
        isHi
          ? 'कम से कम एक मुहूर्त स्लॉट सक्रिय रहना आवश्यक है।'
          : 'Keep at least one Muhurat slot active so devotees can book you.'
      );
      return;
    }

    const updated = exists
      ? preferredSlots.filter((s) => s !== slotKey)
      : [...preferredSlots, slotKey];

    const previous = preferredSlots;
    setPreferredSlots(updated);
    setSavingKey(`slot-${slotKey}`);

    try {
      const { error } = await supabase
        .from('priest_profiles')
        .update({ preferred_slots: updated })
        .eq('id', priest.id);

      if (error) throw error;
      setBannerSuccess(
        isHi ? 'पसंदीदा मुहूर्त स्लॉट सहेजा गया।' : 'Preferred Muhurat slots updated.'
      );
    } catch (err: any) {
      setPreferredSlots(previous);
      setBannerError(err?.message || 'Could not update slot preference.');
    } finally {
      setSavingKey(null);
    }
  };

  const handleToggleBlockedDate = async (isoDate: string) => {
    if (!priest || savingKey) return;
    setBannerError(null);
    setBannerSuccess(null);

    const isBlocked = blockedDates.includes(isoDate);
    if (!isBlocked && bookedDateSet.has(isoDate)) {
      setBannerError(
        isHi
          ? 'इस तिथि पर आपकी पुष्टि की गई पूजा है, इसलिए इसे ब्लॉक नहीं किया जा सकता।'
          : 'You already have a confirmed puja on this date. Manage it from Dispatch first.'
      );
      return;
    }

    const updated = isBlocked
      ? blockedDates.filter((d) => d !== isoDate)
      : [...blockedDates, isoDate].sort();

    const previous = blockedDates;
    setBlockedDates(updated);
    setSavingKey(`date-${isoDate}`);

    try {
      const { error } = await supabase
        .from('priest_profiles')
        .update({ blocked_dates: updated })
        .eq('id', priest.id);

      if (error) throw error;
      setBannerSuccess(
        isBlocked
          ? isHi
            ? `${formatReadableDate(isoDate)} पुनः उपलब्ध किया गया।`
            : `${formatReadableDate(isoDate)} marked Available.`
          : isHi
          ? `${formatReadableDate(isoDate)} अवकाश के रूप में ब्लॉक किया गया।`
          : `${formatReadableDate(isoDate)} blocked as Unavailable.`
      );
    } catch (err: any) {
      setBlockedDates(previous);
      setBannerError(err?.message || 'Could not update blocked dates.');
    } finally {
      setSavingKey(null);
    }
  };

  const statusLabel = (status: string) => {
    switch (status) {
      case 'accepted':
        return isHi ? 'स्वीकृत' : 'Accepted';
      case 'on_the_way':
        return isHi ? 'मार्ग में' : 'En Route';
      case 'arrived':
        return isHi ? 'पहुँचे' : 'Arrived';
      case 'in_progress':
        return isHi ? 'पूजा जारी' : 'In Puja';
      default:
        return status;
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
              {isHi ? 'मेरा शेड्यूल' : 'My Schedule'}
            </Text>
            <Text style={[styles.headerSub, { color: theme.textMuted }]}>
              {isHi
                ? 'आगामी पूजाएं, मुहूर्त समय व अवकाश तिथियां'
                : 'Upcoming pujas, Muhurat slots & leave dates'}
            </Text>
          </View>
          <TouchableOpacity
            onPress={() => loadSchedule(true)}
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
                onRefresh={() => loadSchedule(true)}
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

            {/* Summary Strip */}
            <View style={styles.statsRow}>
              <View
                style={[
                  styles.statCard,
                  { backgroundColor: theme.surface, borderColor: theme.border },
                ]}
              >
                <Text style={[styles.statValue, { color: theme.primary }]}>
                  {upcoming.length}
                </Text>
                <Text style={[styles.statLabel, { color: theme.textMuted }]}>
                  {isHi ? 'पुष्ट पूजाएं' : 'Confirmed Pujas'}
                </Text>
              </View>
              <View
                style={[
                  styles.statCard,
                  { backgroundColor: theme.surface, borderColor: theme.border },
                ]}
              >
                <Text style={[styles.statValue, { color: theme.success }]}>
                  {preferredSlots.length}/3
                </Text>
                <Text style={[styles.statLabel, { color: theme.textMuted }]}>
                  {isHi ? 'सक्रिय स्लॉट' : 'Active Slots'}
                </Text>
              </View>
              <View
                style={[
                  styles.statCard,
                  { backgroundColor: theme.surface, borderColor: theme.border },
                ]}
              >
                <Text style={[styles.statValue, { color: theme.warning }]}>
                  {blockedDates.length}
                </Text>
                <Text style={[styles.statLabel, { color: theme.textMuted }]}>
                  {isHi ? 'ब्लॉक तिथियां' : 'Blocked Days'}
                </Text>
              </View>
            </View>

            {/* Section 1: Upcoming Confirmed Pujas */}
            <View style={styles.sectionHeader}>
              <Calendar size={17} color={theme.primary} />
              <Text style={[styles.sectionTitle, { color: theme.text }]}>
                {isHi ? 'आगामी पुष्ट पूजाएं' : 'Upcoming Confirmed Agenda'}
              </Text>
            </View>

            {upcoming.length === 0 ? (
              <View
                style={[
                  styles.emptyCard,
                  { backgroundColor: theme.surface, borderColor: theme.border },
                ]}
              >
                <Calendar size={28} color={theme.textMuted} />
                <Text style={[styles.emptyTitle, { color: theme.text }]}>
                  {isHi ? 'कोई आगामी पूजा नहीं है' : 'No Upcoming Pujas Scheduled'}
                </Text>
                <Text style={[styles.emptySub, { color: theme.textMuted }]}>
                  {isHi
                    ? 'डिस्पैच टैब से नई पूजा स्वीकार करने पर वह यहाँ क्रम से दिखेगी।'
                    : 'Accepted pujas from the Dispatch tab will appear here chronologically.'}
                </Text>
              </View>
            ) : (
              upcoming.map((item) => {
                const ritual = getRitualMeta(item.ritual);
                const fullAddress = formatUniqueAddress(item.address, item.city);
                return (
                  <View
                    key={item.id}
                    style={[
                      styles.agendaCard,
                      { backgroundColor: theme.surface, borderColor: theme.border },
                    ]}
                  >
                    <View style={styles.agendaTop}>
                      <View style={{ flex: 1 }}>
                        <Text style={[styles.agendaTitle, { color: theme.text }]}>
                          {ritual
                            ? isHi
                              ? ritual.title_hi
                              : ritual.title_en
                            : 'Vedic Puja'}
                        </Text>
                        <Text style={[styles.agendaDate, { color: theme.primary }]}>
                          {formatReadableDate(item.booking_date)} • {item.time_slot}
                        </Text>
                      </View>
                      <View
                        style={[
                          styles.statusPill,
                          { backgroundColor: theme.primaryContainer },
                        ]}
                      >
                        <Text
                          style={[
                            styles.statusPillText,
                            { color: theme.onPrimaryContainer },
                          ]}
                        >
                          {statusLabel(item.booking_status)}
                        </Text>
                      </View>
                    </View>

                    <View style={styles.agendaMetaRow}>
                      <MapPin size={14} color={theme.textMuted} />
                      <Text
                        numberOfLines={2}
                        style={[styles.agendaMetaText, { color: theme.textSecondary }]}
                      >
                        {fullAddress}
                      </Text>
                    </View>

                    <View style={[styles.agendaFooter, { borderTopColor: theme.border }]}>
                      <View style={styles.agendaTags}>
                        <Text style={[styles.dakshinaText, { color: theme.success }]}>
                          ₹{Number(item.total_amount || 0).toLocaleString('en-IN')}
                        </Text>
                        {item.with_samagri ? (
                          <View
                            style={[
                              styles.samagriTag,
                              { backgroundColor: theme.surfaceSubtle },
                            ]}
                          >
                            <PackageCheck size={12} color={theme.primary} />
                            <Text style={[styles.samagriText, { color: theme.textSecondary }]}>
                              {isHi ? 'सामग्री सहित' : 'With Samagri'}
                            </Text>
                          </View>
                        ) : null}
                      </View>
                    </View>

                    <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
                      <TouchableOpacity
                        activeOpacity={0.82}
                        onPress={() => {
                          const url = buildGoogleMapsUrl({
                            latitude: item.devotee_lat ?? null,
                            longitude: item.devotee_lng ?? null,
                            address: fullAddress,
                          });
                          Linking.openURL(url).catch(() => {});
                        }}
                        style={{
                          flex: 1,
                          flexDirection: 'row',
                          alignItems: 'center',
                          justifyContent: 'center',
                          gap: 6,
                          paddingVertical: 9,
                          paddingHorizontal: 10,
                          borderRadius: 10,
                          borderWidth: 1,
                          borderColor: theme.border,
                          backgroundColor: theme.surfaceSubtle,
                        }}
                      >
                        <Navigation size={13} color={theme.primary} />
                        <Text
                          numberOfLines={1}
                          style={{ fontSize: 12.5, fontWeight: '700', color: theme.text }}
                        >
                          {isHi ? 'दिशा-निर्देश' : 'Directions'}
                        </Text>
                      </TouchableOpacity>

                      <TouchableOpacity
                        activeOpacity={0.82}
                        onPress={() =>
                          router.navigate({
                            pathname: '/(priest)/dashboard',
                            params: {
                              tab: 'active',
                              bookingId: item.id,
                              focusTs: String(Date.now()),
                            },
                          } as any)
                        }
                        style={{
                          flex: 1.2,
                          flexDirection: 'row',
                          alignItems: 'center',
                          justifyContent: 'center',
                          gap: 4,
                          paddingVertical: 9,
                          paddingHorizontal: 10,
                          borderRadius: 10,
                          borderWidth: 1,
                          borderColor: theme.borderActive,
                          backgroundColor: theme.primaryContainer,
                        }}
                      >
                        <Text
                          numberOfLines={1}
                          style={{
                            fontSize: 12.5,
                            fontWeight: '800',
                            color: theme.onPrimaryContainer,
                          }}
                        >
                          {item.booking_status === 'accepted'
                            ? isHi
                              ? 'पूजा प्रबंधन'
                              : 'Manage Puja'
                            : isHi
                            ? 'जॉब / PIN खोलें'
                            : 'Open Job / PIN'}
                        </Text>
                        <ChevronRight size={14} color={theme.onPrimaryContainer} />
                      </TouchableOpacity>
                    </View>
                  </View>
                );
              })
            )}

            {/* Section 2: Daily Muhurat Preferences */}
            <View style={[styles.sectionHeader, { marginTop: 22 }]}>
              <Clock size={17} color={theme.primary} />
              <Text style={[styles.sectionTitle, { color: theme.text }]}>
                {isHi ? 'दैनिक मुहूर्त समय' : 'Preferred Daily Muhurat Slots'}
              </Text>
            </View>

            <View
              style={[
                styles.panelCard,
                { backgroundColor: theme.surface, borderColor: theme.border },
              ]}
            >
              {SLOT_OPTIONS.map((slot, idx) => {
                const active = preferredSlots.includes(slot.key);
                const busy = savingKey === `slot-${slot.key}`;
                return (
                  <TouchableOpacity
                    key={slot.key}
                    onPress={() => handleToggleSlot(slot.key)}
                    disabled={!!savingKey}
                    style={[
                      styles.slotRow,
                      idx < SLOT_OPTIONS.length - 1 && {
                        borderBottomWidth: 1,
                        borderBottomColor: theme.border,
                      },
                    ]}
                  >
                    <View
                      style={[
                        styles.slotIconWrap,
                        {
                          backgroundColor: active
                            ? theme.primaryContainer
                            : theme.surfaceSubtle,
                        },
                      ]}
                    >
                      {slot.key === 'Evening' ? (
                        <Moon
                          size={17}
                          color={active ? theme.onPrimaryContainer : theme.textMuted}
                        />
                      ) : (
                        <Sun
                          size={17}
                          color={active ? theme.onPrimaryContainer : theme.textMuted}
                        />
                      )}
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.slotTitle, { color: theme.text }]}>
                        {isHi ? slot.hi : slot.en}
                      </Text>
                      <Text style={[styles.slotSub, { color: theme.textMuted }]}>
                        {isHi ? slot.windowHi : slot.windowEn}
                      </Text>
                    </View>
                    {busy ? (
                      <ActivityIndicator size="small" color={theme.primary} />
                    ) : (
                      <View
                        style={[
                          styles.toggleBadge,
                          {
                            backgroundColor: active
                              ? theme.successBg
                              : theme.surfaceSubtle,
                            borderColor: active ? theme.success : theme.border,
                          },
                        ]}
                      >
                        {active ? (
                          <Check size={13} color={theme.success} />
                        ) : (
                          <Ban size={13} color={theme.textMuted} />
                        )}
                        <Text
                          style={[
                            styles.toggleBadgeText,
                            { color: active ? theme.success : theme.textMuted },
                          ]}
                        >
                          {active
                            ? isHi
                              ? 'सक्रिय'
                              : 'Active'
                            : isHi
                            ? 'बंद'
                            : 'Off'}
                        </Text>
                      </View>
                    )}
                  </TouchableOpacity>
                );
              })}
            </View>

            {/* Section 3: Block Unavailable Dates */}
            <View style={[styles.sectionHeader, { marginTop: 22 }]}>
              <Ban size={17} color={theme.warning} />
              <Text style={[styles.sectionTitle, { color: theme.text }]}>
                {isHi
                  ? 'अवकाश / अनुपलब्ध तिथियां (अगले 14 दिन)'
                  : 'Block Unavailable Dates (Next 14 Days)'}
              </Text>
            </View>
            <Text style={[styles.helperText, { color: theme.textMuted }]}>
              {isHi
                ? 'किसी भी खाली दिन को टैप करके ब्लॉक या अनब्लॉक करें। सुनहरे बिंदु वाले दिन पहले से बुक हैं।'
                : 'Tap any open date to mark yourself unavailable for travel or personal days. Dates with a dot already have confirmed pujas.'}
            </Text>

            <View style={styles.dateGrid}>
              {next14Days.map((d) => {
                const isBlocked = blockedDates.includes(d.iso);
                const hasBooking = bookedDateSet.has(d.iso);
                const busy = savingKey === `date-${d.iso}`;

                return (
                  <TouchableOpacity
                    key={d.iso}
                    onPress={() => handleToggleBlockedDate(d.iso)}
                    disabled={!!savingKey}
                    style={[
                      styles.dateTile,
                      {
                        backgroundColor: isBlocked
                          ? theme.errorBg
                          : hasBooking
                          ? theme.primaryContainer
                          : theme.surface,
                        borderColor: isBlocked
                          ? theme.error
                          : hasBooking
                          ? theme.borderActive
                          : theme.border,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.dateWeekday,
                        {
                          color: isBlocked
                            ? theme.error
                            : hasBooking
                            ? theme.onPrimaryContainer
                            : theme.textMuted,
                        },
                      ]}
                    >
                      {d.isToday ? (isHi ? 'आज' : 'Today') : d.weekday}
                    </Text>
                    {busy ? (
                      <ActivityIndicator
                        size="small"
                        color={theme.primary}
                        style={{ marginVertical: 4 }}
                      />
                    ) : (
                      <Text
                        style={[
                          styles.dateNum,
                          {
                            color: isBlocked
                              ? theme.error
                              : hasBooking
                              ? theme.onPrimaryContainer
                              : theme.text,
                          },
                        ]}
                      >
                        {d.dayNum}
                      </Text>
                    )}
                    <Text
                      style={[
                        styles.dateMonth,
                        {
                          color: isBlocked
                            ? theme.error
                            : hasBooking
                            ? theme.onPrimaryContainer
                            : theme.textMuted,
                        },
                      ]}
                    >
                      {isBlocked
                        ? isHi
                          ? 'ब्लॉक'
                          : 'Off'
                        : hasBooking
                        ? isHi
                          ? 'बुक'
                          : 'Booked'
                        : d.month}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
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
  statsRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 20,
  },
  statCard: {
    flex: 1,
    borderRadius: 14,
    borderWidth: 1,
    paddingVertical: 12,
    paddingHorizontal: 10,
    alignItems: 'center',
  },
  statValue: {
    fontSize: 20,
    fontWeight: '800',
  },
  statLabel: {
    fontSize: 11,
    fontWeight: '600',
    marginTop: 3,
    textAlign: 'center',
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 10,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '800',
  },
  helperText: {
    fontSize: 12,
    lineHeight: 18,
    marginBottom: 12,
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
  agendaCard: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 14,
    marginBottom: 12,
  },
  agendaTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  agendaTitle: {
    fontSize: 16,
    fontWeight: '800',
  },
  agendaDate: {
    fontSize: 13,
    fontWeight: '700',
    marginTop: 3,
  },
  statusPill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  statusPillText: {
    fontSize: 11,
    fontWeight: '700',
  },
  agendaMetaRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 6,
    marginTop: 10,
  },
  agendaMetaText: {
    flex: 1,
    fontSize: 12,
    lineHeight: 18,
  },
  agendaFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: 1,
  },
  agendaTags: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  dakshinaText: {
    fontSize: 15,
    fontWeight: '800',
  },
  samagriTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  samagriText: {
    fontSize: 11,
    fontWeight: '600',
  },
  openDispatchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  openDispatchText: {
    fontSize: 12,
    fontWeight: '700',
  },
  panelCard: {
    borderRadius: 16,
    borderWidth: 1,
    overflow: 'hidden',
  },
  slotRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
  },
  slotIconWrap: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  slotTitle: {
    fontSize: 14,
    fontWeight: '700',
  },
  slotSub: {
    fontSize: 12,
    marginTop: 2,
  },
  toggleBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
  },
  toggleBadgeText: {
    fontSize: 11,
    fontWeight: '700',
  },
  dateGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  dateTile: {
    width: '23%',
    minWidth: 74,
    borderRadius: 14,
    borderWidth: 1,
    paddingVertical: 10,
    paddingHorizontal: 6,
    alignItems: 'center',
  },
  dateWeekday: {
    fontSize: 11,
    fontWeight: '600',
  },
  dateNum: {
    fontSize: 18,
    fontWeight: '800',
    marginVertical: 2,
  },
  dateMonth: {
    fontSize: 10,
    fontWeight: '700',
  },
});