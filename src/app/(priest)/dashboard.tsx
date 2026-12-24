import React, { useCallback, useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Image,
  ActivityIndicator,
  RefreshControl,
  Modal,
  Pressable,
  TextInput,
  Linking,
} from 'react-native';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { StatusBar } from 'expo-status-bar';
import {
  ArrowLeft,
  RefreshCw,
  Sun,
  Moon,
  ShieldCheck,
  ShieldAlert,
  Star,
  Calendar,
  Clock,
  MapPin,
  Navigation,
  KeyRound,
  CheckCircle2,
  XCircle,
  AlertCircle,
  AlertTriangle,
  Sparkles,
  Award,
  PackageCheck,
  Check,
  X,
  Compass,
  Radio,
  Lock,
  Phone,
  MessageCircle,
} from 'lucide-react-native';
import { useAppSettings } from '../../context/AppSettingsContext';
import { supabase } from '../../lib/supabase';
import {
  buildGoogleMapsUrl,
  calculateDistanceKm,
  getCurrentCoordinates,
  reverseGeocodeLocation,
  formatUniqueAddress,
} from '../../lib/location';

type BookingStatus =
  | 'pending'
  | 'accepted'
  | 'on_the_way'
  | 'arrived'
  | 'in_progress'
  | 'completed'
  | 'cancelled'
  | 'declined';

type DashboardTab = 'incoming' | 'active' | 'history';
type SafetyStatus = 'safe' | 'minor_concern' | 'urgent_safety_issue';

interface PriestProfile {
  id: string;
  user_id: string | null;
  full_name: string;
  city: string;
  service_areas: string[];
  experience_years: number;
  vedic_qualification: string | null;
  verification_status: string;
  is_available: boolean;
  rating: number;
  total_pujas_completed: number;
  reliability_score: number;
  same_day_cancellations: number;
  cooldown_until: string | null;
  needs_admin_review: boolean;
  avatar_url?: string | null;
}

interface DevoteeAvatarInfo {
  full_name: string | null;
  avatar_url: string | null;
}

interface RitualRef {
  slug: string;
  title_en: string;
  title_hi: string;
  image_url: string | null;
  duration_mins: number;
}

interface PriestSubmittedFeedback {
  rating: number;
  safety_status: SafetyStatus | null;
  comment: string | null;
}

interface PriestBookingRow {
  id: string;
  devotee_id: string;
  priest_id: string | null;
  booking_date: string;
  time_slot: string;
  city: string;
  address: string;
  landmark: string | null;
  devotee_lat: number | null;
  devotee_lng: number | null;
  priest_location_updated_at: string | null;
  is_tracking_active: boolean;
  is_priority_rescue: boolean;
  sos_bonus_amount: number;
  excluded_priest_ids: string[];
  preferred_priest_id: string | null;
  preferred_expires_at: string | null;
  with_samagri: boolean;
  start_pin: string;
  total_amount: number;
  advance_amount: number;
  balance_amount: number;
  advance_payment_status: 'pending' | 'paid' | 'refunded';
  balance_payment_status: 'pending' | 'paid_online' | 'paid_cash';
  booking_status: BookingStatus;
  special_notes: string | null;
  created_at: string;
  ritual: RitualRef | null;
}

const ACTIVE_STAGES: BookingStatus[] = [
  'accepted',
  'on_the_way',
  'arrived',
  'in_progress',
];

const STAGE_STEPS: { key: BookingStatus; en: string; hi: string }[] = [
  { key: 'accepted', en: 'Accepted', hi: 'स्वीकृत' },
  { key: 'on_the_way', en: 'En Route', hi: 'मार्ग में' },
  { key: 'arrived', en: 'Arrived', hi: 'पहुँचे' },
  { key: 'in_progress', en: 'In Puja', hi: 'पूजा जारी' },
];

const EMERGENCY_DROP_REASONS = [
  { key: 'Sudden medical emergency', en: 'Medical emergency', hi: 'अचानक स्वास्थ्य समस्या' },
  { key: 'Urgent family emergency', en: 'Family emergency', hi: 'पारिवारिक आपात स्थिति' },
  { key: 'Vehicle breakdown / transport failure', en: 'Transport failure', hi: 'वाहन/यात्रा बाधा' },
];

const SAFETY_OPTIONS: {
  key: SafetyStatus;
  en: string;
  hi: string;
  color: string;
}[] = [
  {
    key: 'safe',
    en: 'Completely Safe & Respectful',
    hi: 'पूर्णतः सुरक्षित एवं सम्मानजनक',
    color: '#16A34A',
  },
  {
    key: 'minor_concern',
    en: 'Minor Issue / Address Difficulty',
    hi: 'सामान्य असुविधा / पता समस्या',
    color: '#D97706',
  },
  {
    key: 'urgent_safety_issue',
    en: 'Report Safety Issue (Private to Admin)',
    hi: 'सुरक्षा शिकायत दर्ज करें (केवल एडमिन)',
    color: '#DC2626',
  },
];

function normalizeRelation<T>(val: T | T[] | null | undefined): T | null {
  if (!val) return null;
  return Array.isArray(val) ? val[0] ?? null : val;
}

function formatBookingDate(isoDate: string): string {
  const parts = isoDate.split('-').map(Number);
  if (parts.length !== 3) return isoDate;
  const d = new Date(parts[0], parts[1] - 1, parts[2]);
  return d.toLocaleDateString('en-IN', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  });
}

function getHoursUntilMuhurat(isoDate: string, timeSlot: string): number {
  const startPart = (timeSlot || '08:00 AM').split('-')[0].trim();
  const match = startPart.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
  let h = 8;
  let m = 0;
  if (match) {
    h = parseInt(match[1], 10);
    m = parseInt(match[2], 10);
    const mer = match[3].toUpperCase();
    if (mer === 'PM' && h !== 12) h += 12;
    if (mer === 'AM' && h === 12) h = 0;
  }
  const hh = String(h).padStart(2, '0');
  const mm = String(m).padStart(2, '0');
  const targetMs = new Date(`${isoDate}T${hh}:${mm}:00+05:30`).getTime();
  if (Number.isNaN(targetMs)) return 48;
  return (targetMs - Date.now()) / 3600000;
}

function previewDropImpact(booking: PriestBookingRow): {
  penalty: number;
  cooldownHours: number;
  sosBonus: number;
  hoursLeft: number;
} {
  const hoursLeft = getHoursUntilMuhurat(booking.booking_date, booking.time_slot);
  if (hoursLeft > 48) {
    return { penalty: 5, cooldownHours: 0, sosBonus: 0, hoursLeft };
  }
  if (hoursLeft > 24) {
    return { penalty: 15, cooldownHours: 0, sosBonus: 150, hoursLeft };
  }
  return { penalty: 30, cooldownHours: 48, sosBonus: 300, hoursLeft };
}

function getReliabilityTier(score: number, isHi: boolean): {
  tier: 'trusted' | 'probation' | 'suspended';
  label: string;
  color: string;
  bg: string;
} {
  if (score >= 80) {
    return {
      tier: 'trusted',
      label: isHi ? 'विश्वसनीय आचार्य' : 'Trusted Tier',
      color: '#16A34A',
      bg: 'rgba(22, 163, 74, 0.14)',
    };
  }
  if (score >= 50) {
    return {
      tier: 'probation',
      label: isHi ? 'प्रोबेशन टियर' : 'Probation Tier',
      color: '#D97706',
      bg: 'rgba(217, 119, 6, 0.16)',
    };
  }
  return {
    tier: 'suspended',
    label: isHi ? 'निलंबित (<50%)' : 'Auto-Suspended',
    color: '#DC2626',
    bg: 'rgba(220, 38, 38, 0.14)',
  };
}

function matchesPriestArea(
  booking: PriestBookingRow,
  priest: PriestProfile
): boolean {
  const haystack = `${booking.city} ${booking.address} ${booking.landmark || ''}`.toLowerCase();
  const areas = [priest.city, ...(priest.service_areas || [])]
    .map((a) => String(a || '').trim().toLowerCase())
    .filter((a) => a.length >= 3);

  if (areas.length === 0) return true;
  return areas.some((area) => haystack.includes(area));
}

async function getCurrentCoords(): Promise<{ lat: number; lng: number } | null> {
  const res = await getCurrentCoordinates();
  if (!res.coords) return null;
  return {
    lat: Number(res.coords.latitude.toFixed(6)),
    lng: Number(res.coords.longitude.toFixed(6)),
  };
}

function normalizePhoneDigits(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (digits.length === 10) return `91${digits}`;
  return digits;
}

export default function PriestDashboardScreen() {
  const router = useRouter();
  const { theme, themeMode, toggleTheme, language } = useAppSettings();
  const isHi = language === 'hi';

  const handleSafeBack = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/(tabs)/profile');
    }
  };

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [priest, setPriest] = useState<PriestProfile | null>(null);
  const [bookings, setBookings] = useState<PriestBookingRow[]>([]);
  const [priestFeedbackMap, setPriestFeedbackMap] = useState<
    Record<string, PriestSubmittedFeedback>
  >({});
  const [devoteeAvatarMap, setDevoteeAvatarMap] = useState<
    Record<string, DevoteeAvatarInfo>
  >({});
  const [dropsUsed30d, setDropsUsed30d] = useState(0);
  const {
    tab: paramTab,
    bookingId: paramBookingId,
    focusTs: paramFocusTs,
  } = useLocalSearchParams<{
    tab?: string | string[];
    bookingId?: string | string[];
    focusTs?: string | string[];
  }>();
  const routeTab = Array.isArray(paramTab) ? paramTab[0] : paramTab;
  const routeBookingId = Array.isArray(paramBookingId)
    ? paramBookingId[0]
    : paramBookingId;
  const routeFocusTs = Array.isArray(paramFocusTs)
    ? paramFocusTs[0]
    : paramFocusTs;

  const [activeTab, setActiveTab] = useState<DashboardTab>('incoming');
  const [focusedBookingId, setFocusedBookingId] = useState<string | null>(null);

  useEffect(() => {
    if (
      routeTab === 'incoming' ||
      routeTab === 'active' ||
      routeTab === 'history'
    ) {
      setActiveTab(routeTab);
    }
    if (routeBookingId) {
      setFocusedBookingId(routeBookingId);
    }
  }, [routeTab, routeBookingId, routeFocusTs]);
  const [areaFilterOnly, setAreaFilterOnly] = useState(true);
  const [priestGps, setPriestGps] = useState<{ lat: number; lng: number } | null>(null);
  const [locationModalOpen, setLocationModalOpen] = useState(false);
  const [locatingGps, setLocatingGps] = useState(false);
  const [savingCity, setSavingCity] = useState(false);
  const [customCityInput, setCustomCityInput] = useState('');
  const [locationError, setLocationError] = useState<string | null>(null);

  const PRIEST_QUICK_CITIES = [
    'Varanasi',
    'Kolkata',
    'Delhi NCR',
    'Patna',
    'Lucknow',
    'Prayagraj',
    'Jaipur',
    'Pune',
    'Bengaluru',
    'Mumbai',
  ];

  const handleSavePriestCity = async (cityName: string, clearGps = true) => {
    const cleaned = cityName.trim();
    if (!cleaned || !priest) return;
    setSavingCity(true);
    setLocationError(null);
    try {
      const { error } = await supabase
        .from('priest_profiles')
        .update({ city: cleaned })
        .eq('id', priest.id);
      if (error) throw error;

      setPriest((prev) => (prev ? { ...prev, city: cleaned } : prev));
      if (clearGps) setPriestGps(null);
      setCustomCityInput('');
      setLocationModalOpen(false);
      setBannerSuccess(
        isHi
          ? `सेवा क्षेत्र अपडेट हुआ: ${cleaned}`
          : `Active service location updated to ${cleaned}.`
      );
    } catch (err: any) {
      setLocationError(err?.message || 'Could not update city.');
    } finally {
      setSavingCity(false);
    }
  };

  const handleDetectPriestGps = async () => {
    setLocatingGps(true);
    setLocationError(null);
    try {
      const res = await getCurrentCoordinates();
      if (!res.coords) {
        setLocationError(
          res.error || 'GPS is unavailable here. Please select your city below.'
        );
        return;
      }

      setPriestGps({
        lat: res.coords.latitude,
        lng: res.coords.longitude,
      });

      const resolved = await reverseGeocodeLocation(
        res.coords.latitude,
        res.coords.longitude
      );
      if (resolved?.city && priest) {
        await handleSavePriestCity(resolved.city, false);
      } else {
        setLocationModalOpen(false);
        setBannerSuccess(
          isHi
            ? 'लाइव GPS लोकेशन अपडेट हो गई (20 किमी दायरा सक्रिय)।'
            : 'Live GPS updated (20 km nearby radius active).'
        );
      }
    } finally {
      setLocatingGps(false);
    }
  };
  const [dismissedIds, setDismissedIds] = useState<string[]>([]);

  const [togglingAvail, setTogglingAvail] = useState(false);
  const [busyBookingId, setBusyBookingId] = useState<string | null>(null);
  const [contactBusyId, setContactBusyId] = useState<string | null>(null);
  const [bannerError, setBannerError] = useState<string | null>(null);
  const [bannerSuccess, setBannerSuccess] = useState<string | null>(null);

  // Start PIN Verification Modal
  const [pinTarget, setPinTarget] = useState<PriestBookingRow | null>(null);
  const [pinInput, setPinInput] = useState('');
  const [pinError, setPinError] = useState<string | null>(null);

  // Emergency Drop Modal
  const [dropTarget, setDropTarget] = useState<PriestBookingRow | null>(null);
  const [dropReason, setDropReason] = useState(EMERGENCY_DROP_REASONS[0].key);
  const [dropCustomNote, setDropCustomNote] = useState('');
  const [dropping, setDropping] = useState(false);
  const [dropError, setDropError] = useState<string | null>(null);

  // Complete Puja & 80% Balance Modal
  const [completeTarget, setCompleteTarget] = useState<PriestBookingRow | null>(
    null
  );
  const [balanceMethod, setBalanceMethod] = useState<'paid_cash' | 'paid_online'>(
    'paid_cash'
  );

  // Priest Safety Check & Devotee Feedback Modal
  const [safetyTarget, setSafetyTarget] = useState<PriestBookingRow | null>(null);
  const [safetyStatus, setSafetyStatus] = useState<SafetyStatus>('safe');
  const [yajmanStars, setYajmanStars] = useState(5);
  const [safetyNote, setSafetyNote] = useState('');
  const [submittingSafety, setSubmittingSafety] = useState(false);
  const [safetyError, setSafetyError] = useState<string | null>(null);

  const loadDashboard = useCallback(
    async (isRefresh = false, preserveError = false) => {
      if (isRefresh) setRefreshing(true);
      if (!preserveError) setBannerError(null);

      try {
        const {
          data: { user },
        } = await supabase.auth.getUser();

        if (!user) {
          setPriest(null);
          setBookings([]);
          return;
        }

        const { data: priestRow, error: priestErr } = await supabase
          .from('priest_profiles')
          .select(
            'id, user_id, full_name, city, service_areas, experience_years, vedic_qualification, verification_status, is_available, rating, total_pujas_completed, reliability_score, same_day_cancellations, cooldown_until, needs_admin_review, avatar_url'
          )
          .eq('user_id', user.id)
          .maybeSingle();

        if (priestErr) throw priestErr;

        if (!priestRow) {
          setPriest(null);
          setBookings([]);
          return;
        }

        const loadedPriest: PriestProfile = {
          ...priestRow,
          service_areas: Array.isArray(priestRow.service_areas)
            ? priestRow.service_areas
            : [],
          rating: Number(priestRow.rating ?? 5.0),
          total_pujas_completed: Number(priestRow.total_pujas_completed ?? 0),
          experience_years: Number(priestRow.experience_years ?? 0),
          reliability_score: Number(priestRow.reliability_score ?? 100),
          same_day_cancellations: Number(priestRow.same_day_cancellations ?? 0),
          cooldown_until: priestRow.cooldown_until || null,
          needs_admin_review: Boolean(priestRow.needs_admin_review),
          is_available: Boolean(priestRow.is_available),
          avatar_url: priestRow.avatar_url || null,
        };
        setPriest(loadedPriest);

        if (loadedPriest.verification_status !== 'approved') {
          setBookings([]);
          return;
        }

        const thirtyDaysAgoIso = new Date(
          Date.now() - 30 * 24 * 3600 * 1000
        ).toISOString();

        const [bookingsRes, feedbackRes, dropsRes] = await Promise.all([
          supabase
            .from('bookings')
            .select(
              `
              id,
              devotee_id,
              priest_id,
              booking_date,
              time_slot,
              city,
              address,
              landmark,
              devotee_lat,
              devotee_lng,
              priest_location_updated_at,
              is_tracking_active,
              is_priority_rescue,
              sos_bonus_amount,
              excluded_priest_ids,
              preferred_priest_id,
              preferred_expires_at,
              with_samagri,
              start_pin,
              total_amount,
              advance_amount,
              balance_amount,
              advance_payment_status,
              balance_payment_status,
              booking_status,
              special_notes,
              created_at,
              ritual:rituals (
                slug,
                title_en,
                title_hi,
                image_url,
                duration_mins
              )
            `
            )
            .or(
              `priest_id.eq.${loadedPriest.id},and(priest_id.is.null,booking_status.eq.pending)`
            )
            .order('created_at', { ascending: false }),
          supabase
            .from('booking_feedback')
            .select('booking_id, rating, safety_status, comment')
            .eq('priest_id', loadedPriest.id)
            .eq('reviewer_role', 'priest'),
          supabase
            .from('priest_cancellation_logs')
            .select('id')
            .eq('priest_id', loadedPriest.id)
            .gte('created_at', thirtyDaysAgoIso),
        ]);

        if (bookingsRes.error) throw bookingsRes.error;

        const normalized: PriestBookingRow[] = (bookingsRes.data || []).map(
          (row: any) => ({
            ...row,
            is_priority_rescue: Boolean(row.is_priority_rescue),
            sos_bonus_amount: Number(row.sos_bonus_amount || 0),
            excluded_priest_ids: Array.isArray(row.excluded_priest_ids)
              ? row.excluded_priest_ids
              : [],
            ritual: normalizeRelation<RitualRef>(row.ritual),
          })
        );

        setBookings(normalized);

        if (normalized.length > 0) {
          const { data: avatarRows, error: avatarErr } = await supabase.rpc(
            'get_booking_devotee_avatars',
            { p_booking_ids: normalized.map((b) => b.id) }
          );
          if (!avatarErr && Array.isArray(avatarRows)) {
            const avMap: Record<string, DevoteeAvatarInfo> = {};
            for (const row of avatarRows as any[]) {
              avMap[row.booking_id] = {
                full_name: row.full_name || null,
                avatar_url: row.avatar_url || null,
              };
            }
            setDevoteeAvatarMap(avMap);
          }
        } else {
          setDevoteeAvatarMap({});
        }

        const fbMap: Record<string, PriestSubmittedFeedback> = {};
        if (!feedbackRes.error && feedbackRes.data) {
          for (const f of feedbackRes.data as any[]) {
            fbMap[f.booking_id] = {
              rating: Number(f.rating),
              safety_status: (f.safety_status as SafetyStatus) || 'safe',
              comment: f.comment || null,
            };
          }
        }
        setPriestFeedbackMap(fbMap);

        if (!dropsRes.error && dropsRes.data) {
          setDropsUsed30d(dropsRes.data.length);
        }
      } catch (err: any) {
        setBannerError(err?.message || 'Could not load Acharya dashboard.');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    []
  );

  useFocusEffect(
    useCallback(() => {
      loadDashboard();
    }, [loadDashboard])
  );
  useEffect(() => {
    let active = true;
    getCurrentCoords().then((coords) => {
      if (active && coords) setPriestGps(coords);
    });
    return () => {
      active = false;
    };
  }, []);

  // Collision-safe Realtime sync
  useEffect(() => {
    if (!priest || priest.verification_status !== 'approved') return;

    const uniqueTopic = `priest-ops-${priest.id}-${Date.now()}-${Math.random()
      .toString(36)
      .slice(2, 7)}`;

    const channel = supabase
      .channel(uniqueTopic)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'bookings' },
        () => {
          loadDashboard();
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'booking_feedback' },
        () => {
          loadDashboard();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [priest?.id, priest?.verification_status, loadDashboard]);

  // Automatic 15-second live GPS broadcaster while any booking is 'on_the_way'
  const enRouteBookingIds = bookings
    .filter(
      (b) => b.priest_id === priest?.id && b.booking_status === 'on_the_way'
    )
    .map((b) => b.id)
    .join(',');

  useEffect(() => {
    if (!enRouteBookingIds) return;
    const ids = enRouteBookingIds.split(',');

    const pushGps = async () => {
      const coords = await getCurrentCoords();
      if (!coords) return;
      await supabase
        .from('bookings')
        .update({
          priest_live_lat: coords.lat,
          priest_live_lng: coords.lng,
          priest_location_updated_at: new Date().toISOString(),
          is_tracking_active: true,
        })
        .in('id', ids);
    };

    const timer = setInterval(pushGps, 15000);
    return () => clearInterval(timer);
  }, [enRouteBookingIds]);

  const cooldownRemainingHrs = priest?.cooldown_until
    ? Math.max(
        0,
        Math.ceil(
          (new Date(priest.cooldown_until).getTime() - Date.now()) / 3600000
        )
      )
    : 0;
  const isInCooldown = cooldownRemainingHrs > 0;
  const isSuspended = (priest?.reliability_score ?? 100) < 50;
  const isProbation =
    (priest?.reliability_score ?? 100) >= 50 &&
    (priest?.reliability_score ?? 100) < 80;

  const tierInfo = getReliabilityTier(priest?.reliability_score ?? 100, isHi);

  const handleToggleAvailability = async () => {
    if (!priest || togglingAvail) return;
    setBannerError(null);
    setBannerSuccess(null);

    if (!priest.is_available && isSuspended) {
      setBannerError(
        isHi
          ? 'विश्वसनीयता 50% से कम होने के कारण आपका खाता स्वतः निलंबित है। कृपया एडमिन सहायता से संपर्क करें।'
          : 'Account auto-suspended (Reliability below 50%). Contact Sanatan Setu Admin for review before going online.'
      );
      return;
    }

    if (!priest.is_available && isInCooldown) {
      setBannerError(
        isHi
          ? `अंतिम समय रद्दीकरण के कारण आपका खाता ${cooldownRemainingHrs} घंटे के कूलडाउन में है।`
          : `Account is in a ${cooldownRemainingHrs}h emergency cooldown after a same-day drop. You cannot go online yet.`
      );
      return;
    }

    setTogglingAvail(true);
    const nextState = !priest.is_available;
    try {
      const { error } = await supabase
        .from('priest_profiles')
        .update({ is_available: nextState })
        .eq('id', priest.id);

      if (error) throw error;

      setPriest((prev) => (prev ? { ...prev, is_available: nextState } : prev));
      setBannerSuccess(
        nextState
          ? isHi
            ? 'आप अब ऑनलाइन हैं — नई पूजा बुकिंग दिखाई देंगी।'
            : 'You are now Online — live pending puja requests are active.'
          : isHi
          ? 'आप ऑफ़लाइन हो गए हैं — नए अनुरोध रोक दिए गए हैं।'
          : 'You are now Offline — new incoming requests are paused.'
      );
      await loadDashboard();
    } catch (err: any) {
      setBannerError(err?.message || 'Could not update availability status.');
    } finally {
      setTogglingAvail(false);
    }
  };

  // Server-enforced atomic accept (slot collision + tier + cooldown lock)
  const handleAcceptBooking = async (booking: PriestBookingRow) => {
    if (!priest) return;
    setBannerError(null);
    setBannerSuccess(null);
    setBusyBookingId(booking.id);

    try {
      const { data, error } = await supabase.rpc('priest_accept_booking', {
        p_booking_id: booking.id,
      });

      if (error) throw error;

      const isSos = Boolean(data?.is_priority_rescue);
      setBannerSuccess(
        isSos
          ? isHi
            ? 'SOS प्राथमिकता पूजा स्वीकार की गई! पूर्ण करने पर +5% विश्वसनीयता बोनस मिलेगा।'
            : 'SOS Priority Rescue accepted! Completing this puja earns +5% Reliability recovery.'
          : isHi
          ? 'बुकिंग स्वीकार की गई! अब इसे "सक्रिय" टैब से संचालित करें।'
          : 'Booking accepted! Moved to your Active Pujas tab.'
      );
      setActiveTab('active');
      await loadDashboard();
    } catch (err: any) {
      setBannerError(err?.message || 'Failed to accept booking.');
      await loadDashboard(false, true);
    } finally {
      setBusyBookingId(null);
    }
  };

  // Privacy-protected active-only Call / WhatsApp to Devotee
  const handleContactDevotee = async (
    booking: PriestBookingRow,
    mode: 'call' | 'whatsapp'
  ) => {
    setBannerError(null);
    setContactBusyId(`${booking.id}-${mode}`);
    try {
      const { data, error } = await supabase.rpc('get_active_booking_contact', {
        p_booking_id: booking.id,
      });
      if (error) throw error;

      const rawPhone = String(data?.phone || '').trim();
      const digits = normalizePhoneDigits(rawPhone);
      if (!digits) {
        setBannerError(
          isHi
            ? 'यजमान का फ़ोन नंबर उपलब्ध नहीं है।'
            : 'Devotee phone number is not available on this booking.'
        );
        return;
      }

      if (mode === 'call') {
        await Linking.openURL(`tel:+${digits}`);
      } else {
        const ritualName = booking.ritual
          ? isHi
            ? booking.ritual.title_hi
            : booking.ritual.title_en
          : 'Vedic Puja';
        const msg = isHi
          ? `नमस्ते! मैं ${priest?.full_name || 'आपका आचार्य'} (${ritualName}, ${formatBookingDate(booking.booking_date)}) बोल रहा हूँ।`
          : `Namaste! This is ${priest?.full_name || 'your Acharya'} from Sanatan Setu regarding your ${ritualName} on ${formatBookingDate(booking.booking_date)}.`;
        await Linking.openURL(
          `https://wa.me/${digits}?text=${encodeURIComponent(msg)}`
        );
      }
    } catch (err: any) {
      setBannerError(
        err?.message || 'Could not open devotee contact. Active bookings only.'
      );
    } finally {
      setContactBusyId(null);
    }
  };

  // Mandatory GPS guardrail on Start Journey
  const handleStartJourney = async (booking: PriestBookingRow) => {
    setBannerError(null);
    setBannerSuccess(null);
    setBusyBookingId(booking.id);

    try {
      const coords = await getCurrentCoords();
      if (!coords) {
        setBannerError(
          isHi
            ? 'यात्रा प्रारंभ करने के लिए लाइव GPS अनुमति अनिवार्य है। कृपया ब्राउज़र/फ़ोन में Location चालू करें।'
            : 'Live GPS permission is mandatory to start your journey. Enable Location Services so the devotee receives a verified ETA.'
        );
        return;
      }

      const { error } = await supabase
        .from('bookings')
        .update({
          booking_status: 'on_the_way',
          is_tracking_active: true,
          priest_live_lat: coords.lat,
          priest_live_lng: coords.lng,
          priest_location_updated_at: new Date().toISOString(),
        })
        .eq('id', booking.id);

      if (error) throw error;

      setBannerSuccess(
        isHi
          ? 'यात्रा प्रारंभ! हर 15 सेकंड में लाइव GPS व अनुमानित समय यजमान को दिखेगा।'
          : 'Journey started! Live GPS & ETA now auto-update every 15s for the devotee.'
      );
      await loadDashboard();
    } catch (err: any) {
      setBannerError(err?.message || 'Could not update journey status.');
    } finally {
      setBusyBookingId(null);
    }
  };

  const handleBroadcastLivePing = async (booking: PriestBookingRow) => {
    setBannerError(null);
    setBannerSuccess(null);
    setBusyBookingId(booking.id);

    try {
      const coords = await getCurrentCoords();
      if (!coords) {
        setBannerError(
          isHi
            ? 'GPS लोकेशन नहीं मिल सकी। कृपया लोकेशन अनुमति जांचें।'
            : 'Could not fetch GPS coordinates. Check browser/device location permission.'
        );
        return;
      }

      const { error } = await supabase
        .from('bookings')
        .update({
          priest_live_lat: coords.lat,
          priest_live_lng: coords.lng,
          priest_location_updated_at: new Date().toISOString(),
          is_tracking_active: true,
        })
        .eq('id', booking.id);

      if (error) throw error;

      setBannerSuccess(
        isHi
          ? `लाइव GPS अपडेट किया गया (${coords.lat.toFixed(4)}, ${coords.lng.toFixed(4)})`
          : `Live GPS refreshed (${coords.lat.toFixed(4)}, ${coords.lng.toFixed(4)})`
      );
    } catch (err: any) {
      setBannerError(err?.message || 'Could not send GPS ping.');
    } finally {
      setBusyBookingId(null);
    }
  };

  const handleMarkArrived = async (booking: PriestBookingRow) => {
    setBannerError(null);
    setBannerSuccess(null);
    setBusyBookingId(booking.id);

    try {
      const { error } = await supabase
        .from('bookings')
        .update({
          booking_status: 'arrived',
          is_tracking_active: false,
        })
        .eq('id', booking.id);

      if (error) throw error;

      setBannerSuccess(
        isHi
          ? 'आगमन दर्ज! पूजा शुरू करने के लिए यजमान से 4 अंकों का पिन पूछें।'
          : 'Arrival confirmed! Ask the devotee for their 4-digit Start PIN.'
      );
      await loadDashboard();
    } catch (err: any) {
      setBannerError(err?.message || 'Could not mark arrived.');
    } finally {
      setBusyBookingId(null);
    }
  };

  const openDropModal = (booking: PriestBookingRow) => {
    setDropError(null);
    setDropReason(EMERGENCY_DROP_REASONS[0].key);
    setDropCustomNote('');
    setDropTarget(booking);
  };

  const handleConfirmEmergencyDrop = async () => {
    if (!dropTarget) return;
    setDropError(null);
    setDropping(true);

    const fullReason = dropCustomNote.trim()
      ? `${dropReason}: ${dropCustomNote.trim()}`
      : dropReason;

    try {
      const { data, error } = await supabase.rpc('priest_emergency_drop_booking', {
        p_booking_id: dropTarget.id,
        p_reason: fullReason,
      });

      if (error) throw error;

      const penalty = Number(data?.reliability_penalty ?? 0);
      const rem = Number(data?.drops_remaining_30d ?? 0);
      const hasCooldown = Boolean(data?.cooldown_until);
      const suspendedNow = Boolean(data?.is_suspended);

      setDropTarget(null);
      setBannerSuccess(
        suspendedNow
          ? isHi
            ? 'पूजा SOS पूल में भेजी गई। विश्वसनीयता 50% से कम होने के कारण खाता समीक्षा हेतु निलंबित हो गया है।'
            : 'Reassigned to SOS Rescue Pool. Reliability fell below 50%—account is paused pending Admin review.'
          : hasCooldown
          ? isHi
            ? `पूजा SOS प्राथमिकता पूल में भेजी गई। विश्वसनीयता -${penalty}, 48 घंटे कूलडाउन लागू (शेष आपात छूट: ${rem}/2)।`
            : `Reassigned to SOS Rescue Pool. Reliability -${penalty}, 48h cooldown active (${rem}/2 emergency drops left this 30d).`
          : isHi
          ? `पूजा अन्य सत्यापित आचार्यों को पुनर्आवंटित की गई। विश्वसनीयता -${penalty} (शेष आपात छूट: ${rem}/2)।`
          : `Reassigned to nearby Acharyas on priority. Reliability -${penalty} (${rem}/2 emergency drops left this 30d).`
      );
      await loadDashboard();
    } catch (err: any) {
      setDropError(err?.message || 'Could not process emergency drop.');
    } finally {
      setDropping(false);
    }
  };

  const handleVerifyPinAndStart = async () => {
    if (!pinTarget) return;
    setPinError(null);

    if (pinInput.trim() !== String(pinTarget.start_pin).trim()) {
      setPinError(
        isHi
          ? 'पिन मेल नहीं खाया। कृपया यजमान की बुकिंग स्क्रीन पर दिखने वाला 4 अंकों का पिन जांचें।'
          : 'PIN does not match. Ask the devotee to check their 4-digit Start PIN in My Bookings.'
      );
      return;
    }

    setBusyBookingId(pinTarget.id);
    try {
      const { error } = await supabase
        .from('bookings')
        .update({
          booking_status: 'in_progress',
          is_tracking_active: false,
        })
        .eq('id', pinTarget.id);

      if (error) throw error;

      setPinTarget(null);
      setPinInput('');
      setBannerSuccess(
        isHi
          ? 'पिन सत्यापित! वैदिक पूजा सफलतापूर्वक प्रारंभ हुई।'
          : 'Start PIN verified! Puja is now marked In Progress.'
      );
      await loadDashboard();
    } catch (err: any) {
      setPinError(err?.message || 'Could not start puja.');
    } finally {
      setBusyBookingId(null);
    }
  };

  const openSafetyModal = (booking: PriestBookingRow) => {
    setSafetyError(null);
    setSafetyStatus('safe');
    setYajmanStars(5);
    setSafetyNote('');
    setSafetyTarget(booking);
  };

  const handleCompletePuja = async () => {
    if (!completeTarget || !priest) return;
    setBannerError(null);
    setBusyBookingId(completeTarget.id);

    const completedBooking = completeTarget;
    const bonusPts = completedBooking.is_priority_rescue ? 5 : 2;
    const willRecover = priest.reliability_score < 100;

    try {
      const { error } = await supabase
        .from('bookings')
        .update({
          booking_status: 'completed',
          balance_payment_status: balanceMethod,
          is_tracking_active: false,
        })
        .eq('id', completedBooking.id);

      if (error) throw error;

      setCompleteTarget(null);
      setBannerSuccess(
        willRecover
          ? isHi
            ? `पूजा संपन्न! विश्वसनीयता में +${bonusPts}% सुधार हुआ। कृपया सुरक्षा चेक-इन पूरा करें।`
            : `Puja completed (+${bonusPts}% Reliability earned)! Please finish your quick Safety Check-In.`
          : isHi
          ? 'पूजा संपन्न हुई! कृपया त्वरित सुरक्षा चेक-इन पूरा करें।'
          : 'Puja completed! Please complete your quick Safety & Yajman check-in.'
      );
      setActiveTab('history');
      await loadDashboard();
      openSafetyModal(completedBooking);
    } catch (err: any) {
      setBannerError(err?.message || 'Could not complete puja.');
      setCompleteTarget(null);
    } finally {
      setBusyBookingId(null);
    }
  };

  const handleSubmitSafetyCheck = async () => {
    if (!safetyTarget || !priest) return;
    setSafetyError(null);

    if (safetyStatus === 'urgent_safety_issue' && !safetyNote.trim()) {
      setSafetyError(
        isHi
          ? 'सुरक्षा समस्या की रिपोर्ट करने के लिए कृपया संक्षिप्त विवरण लिखें।'
          : 'Please describe the safety concern briefly so our Admin team can act immediately.'
      );
      return;
    }

    setSubmittingSafety(true);
    try {
      const { error } = await supabase.from('booking_feedback').insert({
        booking_id: safetyTarget.id,
        devotee_id: safetyTarget.devotee_id,
        priest_id: priest.id,
        reviewer_role: 'priest',
        rating: yajmanStars,
        safety_status: safetyStatus,
        safety_note: safetyNote.trim() || null,
        comment: safetyNote.trim() || null,
      });

      if (error) throw error;

      setSafetyTarget(null);
      setBannerSuccess(
        safetyStatus === 'urgent_safety_issue'
          ? isHi
            ? 'आपकी गोपनीय सुरक्षा रिपोर्ट एडमिन टीम को भेज दी गई है।'
            : 'Private safety alert logged for our Admin Safety Team.'
          : isHi
          ? 'सुरक्षा चेक-इन और यजमान फीडबैक सहेजा गया। धन्यवाद!'
          : 'Safety check-in & Yajman feedback recorded. Thank you!'
      );
      await loadDashboard();
    } catch (err: any) {
      setSafetyError(err?.message || 'Could not save safety check-in.');
    } finally {
      setSubmittingSafety(false);
    }
  };

  const openGoogleMaps = (booking: PriestBookingRow) => {
    const url = buildGoogleMapsUrl({
      latitude: booking.devotee_lat,
      longitude: booking.devotee_lng,
      address: formatUniqueAddress(booking.address, booking.city),
    });
    Linking.openURL(url).catch(() => {
      setBannerError('Could not open Maps link on this device.');
    });
  };

  // Eligible incoming pool: excludes bookings this priest dropped, sorts SOS Priority first
  const allEligibleIncoming = bookings
    .filter(
      (b) =>
        b.priest_id === null &&
        b.booking_status === 'pending' &&
        !dismissedIds.includes(b.id) &&
        !(priest && b.excluded_priest_ids.includes(priest.id)) &&
        !(
          b.preferred_priest_id &&
          b.preferred_expires_at &&
          new Date(b.preferred_expires_at).getTime() > Date.now() &&
          (!priest || b.preferred_priest_id !== priest.id)
        )
    )
    .sort((a, b) => {
      const aPref = priest && a.preferred_priest_id === priest.id ? 1 : 0;
      const bPref = priest && b.preferred_priest_id === priest.id ? 1 : 0;
      if (bPref !== aPref) return bPref - aPref;
      return Number(b.is_priority_rescue) - Number(a.is_priority_rescue);
    });

  const NEARBY_RADIUS_KM = 20;

  const areaIncoming = priest
    ? allEligibleIncoming.filter((b) => {
        if (priestGps && b.devotee_lat !== null && b.devotee_lng !== null) {
          const dist = calculateDistanceKm(
            priestGps.lat,
            priestGps.lng,
            b.devotee_lat,
            b.devotee_lng
          );
          return dist <= NEARBY_RADIUS_KM;
        }
        return matchesPriestArea(b, priest);
      })
    : allEligibleIncoming;

  const incomingBookings = areaFilterOnly ? areaIncoming : allEligibleIncoming;

  const activeBookings = bookings.filter(
    (b) => b.priest_id === priest?.id && ACTIVE_STAGES.includes(b.booking_status)
  );
  const historyBookings = bookings.filter(
    (b) =>
      b.priest_id === priest?.id && !ACTIVE_STAGES.includes(b.booking_status)
  );

  const visibleList =
    activeTab === 'incoming'
      ? incomingBookings
      : activeTab === 'active'
      ? focusedBookingId
        ? [...activeBookings].sort((a, b) =>
            a.id === focusedBookingId
              ? -1
              : b.id === focusedBookingId
              ? 1
              : 0
          )
        : activeBookings
      : historyBookings;

  const completedCount = historyBookings.filter(
    (b) => b.booking_status === 'completed'
  ).length;

  const totalEarned = historyBookings
    .filter((b) => b.booking_status === 'completed')
    .reduce((sum, b) => sum + b.total_amount, 0);

  const dropsLeft30d = Math.max(0, 2 - dropsUsed30d);
  const dropPreview = dropTarget ? previewDropImpact(dropTarget) : null;

  return (
    <LinearGradient colors={theme.bgGradient} style={styles.container}>
      <StatusBar style={theme.statusBarStyle} />
      <SafeAreaView style={styles.safeArea} edges={['top']}>
        {/* Top Bar */}
        <View
          style={[
            styles.headerOuter,
            { backgroundColor: theme.bg, borderBottomColor: theme.border },
          ]}
        >
          <View style={styles.headerInner}>
            <TouchableOpacity
              onPress={() => router.navigate('/(priest)/acharya-profile' as any)}
              style={{
                width: 38,
                height: 38,
                borderRadius: 12,
                borderWidth: 1,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: theme.primaryContainer,
                borderColor: theme.borderActive,
              }}
            >
              <ShieldCheck size={18} color={theme.onPrimaryContainer} />
            </TouchableOpacity>

            <View style={{ flex: 1, marginLeft: 10 }}>
              <Text style={[styles.headerTitle, { color: theme.text }]}>
                {isHi ? 'आचार्य डैशबोर्ड' : 'Acharya Dashboard'}
              </Text>
              <Text style={[styles.headerSub, { color: theme.textMuted }]}>
                {isHi
                  ? 'लाइव अनुरोध, GPS ट्रैकिंग व सुरक्षा'
                  : 'Live dispatch, auto-GPS & safety'}
              </Text>
            </View>

            <View style={styles.headerActions}>
              <TouchableOpacity
                onPress={() => loadDashboard(true)}
                style={[
                  styles.iconBtn,
                  { backgroundColor: theme.surface, borderColor: theme.border },
                ]}
              >
                <RefreshCw size={16} color={theme.primary} />
              </TouchableOpacity>
              <TouchableOpacity
                onPress={toggleTheme}
                style={[
                  styles.iconBtn,
                  { backgroundColor: theme.surface, borderColor: theme.border },
                ]}
              >
                {themeMode === 'light' ? (
                  <Moon size={16} color={theme.primary} />
                ) : (
                  <Sun size={16} color={theme.primary} />
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>

        {loading ? (
          <View style={styles.centerBlock}>
            <ActivityIndicator size="large" color={theme.primary} />
          </View>
        ) : !priest || priest.verification_status !== 'approved' ? (
          <View style={styles.gateWrap}>
            <View
              style={[
                styles.gateCard,
                { backgroundColor: theme.surface, borderColor: theme.border },
              ]}
            >
              <View
                style={[
                  styles.gateIcon,
                  { backgroundColor: theme.primaryContainer },
                ]}
              >
                <ShieldCheck size={30} color={theme.primary} />
              </View>
              <Text style={[styles.gateTitle, { color: theme.text }]}>
                {!priest
                  ? isHi
                    ? 'आचार्य प्रोफ़ाइल उपलब्ध नहीं'
                    : 'No Acharya Profile Found'
                  : isHi
                  ? '5-चरणीय सत्यापन प्रगति पर'
                  : '5-Stage Verification In Review'}
              </Text>
              <Text style={[styles.gateDesc, { color: theme.textSecondary }]}>
                {!priest
                  ? isHi
                    ? 'लाइव पूजा बुकिंग प्राप्त करने के लिए कृपया आचार्य के रूप में आवेदन करें।'
                    : 'Apply as a Vedic Acharya to unlock live puja requests in your city.'
                  : isHi
                  ? `वर्तमान स्थिति: ${priest.verification_status}। स्वीकृति के बाद आपका लाइव डैशबोर्ड स्वतः खुल जाएगा।`
                  : `Current status: ${priest.verification_status}. Once approved, incoming bookings will appear here live.`}
              </Text>
              <TouchableOpacity
                onPress={() =>
                  !priest
                    ? router.push('/(onboarding)/select-role')
                    : handleSafeBack()
                }
                style={[styles.gateBtn, { backgroundColor: theme.primary }]}
              >
                <Text style={[styles.gateBtnText, { color: theme.onPrimary }]}>
                  {!priest
                    ? isHi
                      ? 'आचार्य आवेदन शुरू करें'
                      : 'Apply as Acharya'
                    : isHi
                    ? 'प्रोफ़ाइल पर वापस जाएँ'
                    : 'Back to Profile'}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        ) : (
          <ScrollView
            contentContainerStyle={styles.scrollContent}
            showsVerticalScrollIndicator={false}
            refreshControl={
              <RefreshControl
                refreshing={refreshing}
                onRefresh={() => loadDashboard(true)}
                tintColor={theme.primary}
              />
            }
          >
            {/* Acharya Status & Availability Card */}
            <View
              style={[
                styles.statusCard,
                {
                  backgroundColor: theme.surface,
                  borderColor:
                    isSuspended || isInCooldown
                      ? theme.error
                      : priest.is_available
                      ? theme.success
                      : theme.border,
                },
              ]}
            >
              <View style={styles.priestTopRow}>
                <View
                  style={[
                    styles.priestAvatar,
                    { backgroundColor: theme.primaryContainer },
                  ]}
                >
                  {priest.avatar_url ? (
                    <Image
                      source={{ uri: priest.avatar_url }}
                      style={styles.priestAvatarImg}
                      resizeMode="cover"
                    />
                  ) : (
                    <Award size={22} color={theme.primary} />
                  )}
                </View>

                <View style={{ flex: 1 }}>
                  <View style={styles.nameBadgeRow}>
                    <Text
                      numberOfLines={2}
                      style={[styles.priestName, { color: theme.text, flexShrink: 1 }]}
                    >
                      {priest.full_name}
                    </Text>
                    <ShieldCheck size={15} color={theme.primary} />
                  </View>
                  <Text
                    numberOfLines={2}
                    style={[styles.priestMeta, { color: theme.textSecondary }]}
                  >
                    {priest.vedic_qualification || 'Verified Acharya'} •{' '}
                    {priest.city}
                  </Text>
                </View>

                <TouchableOpacity
                  onPress={handleToggleAvailability}
                  disabled={togglingAvail}
                  style={[
                    styles.availToggleBtn,
                    {
                      backgroundColor:
                        isSuspended || isInCooldown
                          ? 'rgba(220, 38, 38, 0.14)'
                          : priest.is_available
                          ? theme.success
                          : theme.surfaceSubtle,
                      borderColor:
                        isSuspended || isInCooldown
                          ? theme.error
                          : priest.is_available
                          ? theme.success
                          : theme.border,
                    },
                  ]}
                >
                  {togglingAvail ? (
                    <ActivityIndicator
                      size="small"
                      color={priest.is_available ? '#FFF' : theme.primary}
                    />
                  ) : isSuspended ? (
                    <>
                      <Lock size={12} color={theme.error} />
                      <Text
                        style={[styles.availToggleText, { color: theme.error }]}
                      >
                        PAUSED
                      </Text>
                    </>
                  ) : isInCooldown ? (
                    <>
                      <Lock size={12} color={theme.error} />
                      <Text
                        style={[styles.availToggleText, { color: theme.error }]}
                      >
                        {cooldownRemainingHrs}h LOCK
                      </Text>
                    </>
                  ) : (
                    <>
                      <View
                        style={[
                          styles.statusDot,
                          {
                            backgroundColor: priest.is_available
                              ? '#FFF'
                              : theme.textMuted,
                          },
                        ]}
                      />
                      <Text
                        style={[
                          styles.availToggleText,
                          {
                            color: priest.is_available
                              ? '#FFF'
                              : theme.textSecondary,
                          },
                        ]}
                      >
                        {priest.is_available
                          ? isHi
                            ? 'ऑनलाइन'
                            : 'ONLINE'
                          : isHi
                          ? 'ऑफ़लाइन'
                          : 'OFFLINE'}
                      </Text>
                    </>
                  )}
                </TouchableOpacity>
              </View>

              {/* KPI Strip */}
              <View style={[styles.kpiRow, { borderTopColor: theme.border }]}>
                <View style={styles.kpiItem}>
                  <View style={styles.kpiRatingRow}>
                    <Star
                      size={14}
                      color={theme.secondary}
                      fill={theme.secondary}
                    />
                    <Text style={[styles.kpiVal, { color: theme.text }]}>
                      {priest.rating.toFixed(1)}
                    </Text>
                  </View>
                  <Text style={[styles.kpiLabel, { color: theme.textMuted }]}>
                    {isHi ? 'रेटिंग' : 'Rating'}
                  </Text>
                </View>

                <View
                  style={[styles.kpiDivider, { backgroundColor: theme.border }]}
                />

                <View style={styles.kpiItem}>
                  <Text style={[styles.kpiVal, { color: theme.primary }]}>
                    {Math.max(priest.total_pujas_completed, completedCount)}
                  </Text>
                  <Text style={[styles.kpiLabel, { color: theme.textMuted }]}>
                    {isHi ? 'पूर्ण पूजा' : 'Completed'}
                  </Text>
                </View>

                <View
                  style={[styles.kpiDivider, { backgroundColor: theme.border }]}
                />

                <View style={styles.kpiItem}>
                  <Text style={[styles.kpiVal, { color: theme.success }]}>
                    ₹{totalEarned.toLocaleString('en-IN')}
                  </Text>
                  <Text style={[styles.kpiLabel, { color: theme.textMuted }]}>
                    {isHi ? 'कुल दक्षिणा' : 'Dakshina'}
                  </Text>
                </View>
              </View>

              {/* Reliability Tier + Rolling 30-Day Emergency Drop Cap */}
              <View
                style={[
                  styles.reliabilityStrip,
                  {
                    backgroundColor: theme.surfaceSubtle,
                    borderColor: theme.border,
                  },
                ]}
              >
                <View style={styles.relTopRow}>
                  <View style={styles.relChip}>
                    <ShieldCheck size={13} color={tierInfo.color} />
                    <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                      <Text style={[styles.relText, { color: theme.textSecondary }]}>
                        {isHi ? 'विश्वसनीयता: ' : 'Reliability: '}
                      </Text>
                      <Text style={[styles.relText, { fontWeight: '700', color: theme.text }]}>
                        {priest.reliability_score}%
                      </Text>
                    </View>
                    
                    <View
                      style={[styles.tierPill, { backgroundColor: tierInfo.bg }]}
                    >
                      <Text
                        style={[styles.tierPillText, { color: tierInfo.color }]}
                      >
                        {tierInfo.label}
                      </Text>
                    </View>
                  </View>

                  <View style={styles.relChip}>
                    <AlertTriangle
                      size={13}
                      color={dropsLeft30d > 0 ? '#D97706' : theme.error}
                    />
                    <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                      <Text style={[styles.relText, { color: theme.textSecondary }]}>
                        {isHi ? 'आपात छूट: ' : 'Drops (30d): '}
                      </Text>
                      <Text style={[styles.relText, { fontWeight: '700', color: theme.text }]}>
                        {dropsLeft30d}/2
                      </Text>
                    </View>
                  </View>
                </View>

                {priest.reliability_score < 100 && (
                  <Text style={[styles.recoveryHint, { color: theme.textMuted }]}>
                    {isHi
                      ? 'स्कोर सुधारें: सामान्य पूजा पूर्ण करने पर +2% • SOS पूजा पर +5% (100% तक)'
                      : 'Recover score: +2% per completed puja • +5% per SOS Rescue (capped at 100%)'}
                  </Text>
                )}
              </View>
            </View>

            {/* Auto-Suspended (<50%) Warning */}
            {isSuspended && (
              <View style={styles.cooldownBanner}>
                <Lock size={15} color="#DC2626" />
                <Text style={styles.cooldownText}>
                  {isHi
                    ? 'विश्वसनीयता 50% से कम होने के कारण आपका खाता स्वतः निलंबित है। पुनः सक्रिय करने के लिए Sanatan Setu एडमिन से संपर्क करें।'
                    : 'Account auto-suspended (Reliability <50%). Contact Sanatan Setu Admin Support to review and reinstate your profile.'}
                </Text>
              </View>
            )}

            {/* Probation Tier (50-79%) Info */}
            {isProbation && (
              <View style={styles.probationBanner}>
                <AlertTriangle size={15} color="#D97706" />
                <Text style={styles.probationText}>
                  {isHi
                    ? 'प्रोबेशन टियर (50–79%): ₹5,000+ व SOS बुकिंग 80% तक पहुँचने तक लॉक हैं। प्रत्येक सामान्य पूजा से +2% बढ़ेगा।'
                    : 'Probation Tier (50–79%): Premium pujas (₹5,000+) & SOS rescues unlock at 80%. Complete standard pujas (+2% each) to rebuild.'}
                </Text>
              </View>
            )}

            {/* Cooldown Lock Warning */}
            {isInCooldown && !isSuspended && (
              <View style={styles.cooldownBanner}>
                <Lock size={15} color="#DC2626" />
                <Text style={styles.cooldownText}>
                  {isHi
                    ? `अंतिम समय रद्दीकरण कूलडाउन सक्रिय (${cooldownRemainingHrs} घंटे शेष)। इस अवधि में आप ऑनलाइन नहीं जा सकते।`
                    : `Same-day drop cooldown active (${cooldownRemainingHrs}h left). New bookings are paused to protect Muhurat reliability.`}
                </Text>
              </View>
            )}

            {/* Auto-GPS Active Notice */}
            {enRouteBookingIds.length > 0 && (
              <View style={styles.liveBroadcastBanner}>
                <Radio size={15} color="#2563EB" />
                <Text style={styles.liveBroadcastText}>
                  {isHi
                    ? 'लाइव GPS प्रसारण सक्रिय — हर 15 सेकंड में यजमान को आपकी स्थिति व ETA अपडेट हो रहा है।'
                    : 'Auto-GPS Active — broadcasting live location & ETA to devotee every 15s.'}
                </Text>
              </View>
            )}

            {/* Alerts */}
            {bannerError && (
              <View
                style={[
                  styles.alertBox,
                  { borderColor: theme.error, backgroundColor: theme.surface },
                ]}
              >
                <AlertCircle size={16} color={theme.error} />
                <Text style={[styles.alertText, { color: theme.error }]}>
                  {bannerError}
                </Text>
              </View>
            )}

            {bannerSuccess && (
              <View
                style={[
                  styles.alertBox,
                  { borderColor: theme.success, backgroundColor: theme.surface },
                ]}
              >
                <CheckCircle2 size={16} color={theme.success} />
                <Text style={[styles.alertText, { color: theme.success }]}>
                  {bannerSuccess}
                </Text>
              </View>
            )}

            {!priest.is_available && !isInCooldown && !isSuspended && (
              <View
                style={[
                  styles.offlineNotice,
                  {
                    backgroundColor: theme.primaryContainer,
                    borderColor: theme.primary,
                  },
                ]}
              >
                <Compass size={16} color={theme.primary} />
                <Text
                  style={[
                    styles.offlineNoticeText,
                    { color: theme.onPrimaryContainer },
                  ]}
                >
                  {isHi
                    ? 'नई पूजा बुकिंग देखने और स्वीकार करने के लिए ऊपर "ONLINE" बटन चालू करें।'
                    : 'Switch ONLINE above to view and accept incoming puja requests.'}
                </Text>
              </View>
            )}

            {/* 3-Tab Operational Switch */}
            <View
              style={[
                styles.segmentWrap,
                { backgroundColor: theme.surface, borderColor: theme.border },
              ]}
            >
              {(
                [
                  {
                    key: 'incoming',
                    label: isHi ? 'नए अनुरोध' : 'Incoming',
                    count: incomingBookings.length,
                  },
                  {
                    key: 'active',
                    label: isHi ? 'सक्रिय' : 'Active',
                    count: activeBookings.length,
                  },
                  {
                    key: 'history',
                    label: isHi ? 'इतिहास' : 'History',
                    count: historyBookings.length,
                  },
                ] as { key: DashboardTab; label: string; count: number }[]
              ).map((tab) => {
                const active = activeTab === tab.key;
                return (
                  <TouchableOpacity
                    key={tab.key}
                    onPress={() => {
                      setActiveTab(tab.key);
                      if (tab.key !== 'active') setFocusedBookingId(null);
                    }}
                    style={[
                      styles.segmentBtn,
                      active && { backgroundColor: theme.primary },
                    ]}
                  >
                    <Text
                      style={[
                        styles.segmentText,
                        {
                          color: active ? theme.onPrimary : theme.textSecondary,
                        },
                      ]}
                    >
                      {tab.label} ({tab.count})
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            {/* Service Area Dispatch Filter on Incoming Tab */}
            {activeTab === 'incoming' && (
              <View style={styles.areaFilterRow}>
                <TouchableOpacity
                  onPress={() => setAreaFilterOnly(true)}
                  style={[
                    styles.areaPill,
                    areaFilterOnly
                      ? {
                          backgroundColor: theme.primaryContainer,
                          borderColor: theme.primary,
                        }
                      : {
                          backgroundColor: theme.surface,
                          borderColor: theme.border,
                        },
                  ]}
                >
                  <MapPin
                    size={12}
                    color={areaFilterOnly ? theme.primary : theme.textMuted}
                  />
                  <Text
                    style={[
                      styles.areaPillText,
                      {
                        color: areaFilterOnly
                          ? theme.onPrimaryContainer
                          : theme.textSecondary,
                      },
                    ]}
                  >
                    {priestGps
                      ? isHi
                        ? 'आसपास (20 किमी)'
                        : 'Nearby (20 km)'
                      : isHi
                      ? `मेरा क्षेत्र (${priest.city})`
                      : `My Area (${priest.city})`}{' '}
                    ({areaIncoming.length})
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  onPress={() => setAreaFilterOnly(false)}
                  style={[
                    styles.areaPill,
                    !areaFilterOnly
                      ? {
                          backgroundColor: theme.primaryContainer,
                          borderColor: theme.primary,
                        }
                      : {
                          backgroundColor: theme.surface,
                          borderColor: theme.border,
                        },
                  ]}
                >
                  <Text
                    style={[
                      styles.areaPillText,
                      {
                        color: !areaFilterOnly
                          ? theme.onPrimaryContainer
                          : theme.textSecondary,
                      },
                    ]}
                  >
                    {isHi ? 'सभी शहर' : 'All Areas'} ({allEligibleIncoming.length})
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  onPress={() => {
                    setLocationError(null);
                    setLocationModalOpen(true);
                  }}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 4,
                    paddingHorizontal: 12,
                    paddingVertical: 8,
                    borderRadius: 999,
                    borderWidth: 1,
                    backgroundColor: theme.surface,
                    borderColor: theme.borderActive,
                  }}
                >
                  <Text
                    style={{
                      fontSize: 12.5,
                      fontWeight: '700',
                      color: theme.primary,
                    }}
                  >
                    📍 {priest.city} ▾
                  </Text>
                </TouchableOpacity>
              </View>
            )}

            {/* Booking Cards */}
            {visibleList.length === 0 ? (
              <View
                style={[
                  styles.emptyCard,
                  { backgroundColor: theme.surface, borderColor: theme.border },
                ]}
              >
                <View
                  style={[
                    styles.emptyIconWrap,
                    { backgroundColor: theme.primaryContainer },
                  ]}
                >
                  <Sparkles size={24} color={theme.primary} />
                </View>
                <Text style={[styles.emptyTitle, { color: theme.text }]}>
                  {activeTab === 'incoming'
                    ? isHi
                      ? 'अभी कोई नया पूजा अनुरोध नहीं है'
                      : 'No Pending Requests in This Area'
                    : activeTab === 'active'
                    ? isHi
                      ? 'कोई सक्रिय पूजा नहीं है'
                      : 'No Active Pujas Scheduled'
                    : isHi
                    ? 'अभी कोई पूर्व पूजा रिकॉर्ड नहीं है'
                    : 'No Completed Pujas Yet'}
                </Text>
                <Text style={[styles.emptyDesc, { color: theme.textSecondary }]}>
                  {activeTab === 'incoming'
                    ? isHi
                      ? 'ऑनलाइन रहते ही आपके क्षेत्र की नई भक्त बुकिंग यहाँ लाइव दिखाई देंगी।'
                      : 'Stay Online—new devotee requests in your service areas appear here automatically.'
                    : activeTab === 'active'
                    ? isHi
                      ? 'नए अनुरोध स्वीकार करते ही वे संचालन के लिए यहाँ दिखाई देंगे।'
                      : 'Accepted pujas move here for navigation, Start PIN entry, and completion.'
                    : isHi
                    ? 'संपन्न पूजाएँ और प्राप्त दक्षिणा का विवरण यहाँ दिखेगा।'
                    : 'Completed rituals and recorded Dakshina payouts appear here.'}
                </Text>
              </View>
            ) : (
              visibleList.map((booking) => {
                const isBusy = busyBookingId === booking.id;
                const stageIdx = STAGE_STEPS.findIndex(
                  (s) => s.key === booking.booking_status
                );
                const submittedSafety = priestFeedbackMap[booking.id];
                const isSosIncoming =
            activeTab === 'incoming' && booking.is_priority_rescue;
          const preferredMinsLeft =
            activeTab === 'incoming' &&
            priest &&
            booking.preferred_priest_id === priest.id &&
            booking.preferred_expires_at
              ? Math.max(
                  0,
                  Math.ceil(
                    (new Date(booking.preferred_expires_at).getTime() -
                      Date.now()) /
                      60000
                  )
                )
              : 0;
          const isPreferredIncoming = preferredMinsLeft > 0;
                const isLockedForProbation =
                  activeTab === 'incoming' &&
                  isProbation &&
                  (booking.total_amount >= 5000 || booking.is_priority_rescue);
                const hasSlotConflict =
                  activeTab === 'incoming' &&
                  activeBookings.some(
                    (ab) =>
                      ab.booking_date === booking.booking_date &&
                      ab.time_slot === booking.time_slot
                  );

                const devoteeInfo = devoteeAvatarMap[booking.id];
                const devoteeName =
                  devoteeInfo?.full_name?.trim() ||
                  (isHi ? 'यजमान (भक्त)' : 'Yajman (Devotee)');
                const devoteeInitial = devoteeInfo?.full_name?.trim()
                  ? devoteeInfo.full_name.trim()[0].toUpperCase()
                  : isHi
                  ? 'य'
                  : 'Y';

                return (
                  <View
                    key={booking.id}
                    style={[
                      styles.bookingCard,
                      {
                        backgroundColor: theme.surface,
                        borderColor:
                          focusedBookingId === booking.id
                            ? theme.primary
                            : isSosIncoming
                            ? '#DC2626'
                            : isPreferredIncoming
                            ? theme.borderActive
                          : theme.border,
                        borderWidth:
                          isSosIncoming || isPreferredIncoming ? 1.5 : 1,
                      },
                    ]}
                  >
                    {/* PREFERRED ACHARYA 15-MIN PRIORITY BANNER */}
                    {isPreferredIncoming ? (
                      <View
                        style={{
                          flexDirection: 'row',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          paddingHorizontal: 10,
                          paddingVertical: 6,
                          borderRadius: 10,
                          backgroundColor: theme.primaryContainer,
                          borderWidth: 1,
                          borderColor: theme.borderActive,
                          marginBottom: 10,
                        }}
                      >
                        <Text
                          style={{
                            fontSize: 12,
                            fontWeight: '800',
                            color: theme.onPrimaryContainer,
                          }}
                        >
                          {isHi
                            ? '⭐ भक्त का प्राथमिकता अनुरोध (विशेष)'
                            : '⭐ Priority Request from Past Devotee'}
                        </Text>
                        <Text
                          style={{
                            fontSize: 11.5,
                            fontWeight: '800',
                            color: theme.primary,
                          }}
                        >
                          {preferredMinsLeft}m left
                        </Text>
                      </View>
                    ) : null}

                    {/* SOS PRIORITY RESCUE BANNER */}
                    {isSosIncoming && (
                      <View style={styles.sosBanner}>
                        <ShieldAlert size={15} color="#FFF" />
                        <Text style={styles.sosBannerText}>
                          {booking.sos_bonus_amount > 0
                            ? isHi
                              ? `SOS प्राथमिकता • +₹${booking.sos_bonus_amount} बोनस • +5% विश्वसनीयता`
                              : `SOS PRIORITY • +₹${booking.sos_bonus_amount} Bonus • +5% Reliability`
                            : isHi
                            ? 'SOS प्राथमिकता पुनर्आवंटन • +5% विश्वसनीयता'
                            : 'SOS PRIORITY RESCUE • +5% Reliability'}
                        </Text>
                      </View>
                    )}

                    {/* Header Row */}
                    <View style={styles.cardTop}>
                      {booking.ritual?.image_url ? (
                        <Image
                          source={{ uri: booking.ritual.image_url }}
                          style={styles.thumb}
                          resizeMode="cover"
                        />
                      ) : (
                        <View
                          style={[
                            styles.thumb,
                            styles.thumbFallback,
                            { backgroundColor: theme.primaryContainer },
                          ]}
                        >
                          <Sparkles size={20} color={theme.primary} />
                        </View>
                      )}

                      <View style={{ flex: 1 }}>
                        <View style={styles.badgeLine}>
                          <View
                            style={[
                              styles.samagriBadge,
                              { backgroundColor: theme.primaryContainer },
                            ]}
                          >
                            <PackageCheck size={11} color={theme.primary} />
                            <Text
                              style={[
                                styles.samagriBadgeText,
                                { color: theme.primary },
                              ]}
                            >
                              {booking.with_samagri
                                ? isHi
                                  ? 'सामग्री सहित'
                                  : 'With Samagri'
                                : isHi
                                ? 'केवल पूजा'
                                : 'Puja Only'}
                            </Text>
                          </View>

                          {booking.devotee_lat !== null &&
                            booking.devotee_lng !== null && (
                              <View style={styles.gpsBadge}>
                                <MapPin size={10} color="#16A34A" />
                                <Text style={styles.gpsBadgeText}>
                                  {priestGps
                                    ? `${calculateDistanceKm(
                                        priestGps.lat,
                                        priestGps.lng,
                                        booking.devotee_lat,
                                        booking.devotee_lng
                                      )} km`
                                    : 'GPS'}
                                </Text>
                              </View>
                            )}
                        </View>

                        <Text
                          numberOfLines={1}
                          style={[styles.ritualTitle, { color: theme.text }]}
                        >
                          {booking.ritual
                            ? isHi
                              ? booking.ritual.title_hi
                              : booking.ritual.title_en
                            : 'Vedic Puja'}
                        </Text>

                        <Text
                          style={[
                            styles.dakshinaHeadline,
                            { color: theme.primary },
                          ]}
                        >
                          ₹{booking.total_amount.toLocaleString('en-IN')}{' '}
                          <Text
                            style={[
                              styles.dakshinaSplitSub,
                              { color: theme.textMuted },
                            ]}
                          >
                            (80% Cash/UPI: ₹
                            {booking.balance_amount.toLocaleString('en-IN')})
                          </Text>
                        </Text>
                      </View>
                    </View>

                    {/* Active 4-Stage Progress Bar */}
                    {activeTab === 'active' && stageIdx >= 0 && (
                      <View style={styles.progressWrap}>
                        {STAGE_STEPS.map((st, idx) => {
                          const done = idx <= stageIdx;
                          return (
                            <View key={st.key} style={styles.progressStep}>
                              <View
                                style={[
                                  styles.progressBar,
                                  {
                                    backgroundColor: done
                                      ? theme.primary
                                      : theme.border,
                                  },
                                ]}
                              />
                              <Text
                                style={[
                                  styles.progressLabel,
                                  {
                                    color: done
                                      ? theme.primary
                                      : theme.textMuted,
                                  },
                                ]}
                              >
                                {isHi ? st.hi : st.en}
                              </Text>
                            </View>
                          );
                        })}
                      </View>
                    )}

                    {/* Devotee (Yajman) Profile Strip */}
                    <View
                      style={[
                        styles.devoteeBanner,
                        {
                          backgroundColor: theme.surfaceSubtle,
                          borderColor: theme.border,
                        },
                      ]}
                    >
                      <View
                        style={[
                          styles.devoteeAvatar,
                          {
                            backgroundColor: theme.primaryContainer,
                            borderColor: theme.primary,
                          },
                        ]}
                      >
                        {devoteeInfo?.avatar_url ? (
                          <Image
                            source={{ uri: devoteeInfo.avatar_url }}
                            style={styles.devoteeAvatarImg}
                            resizeMode="cover"
                          />
                        ) : (
                          <Text
                            style={[
                              styles.devoteeAvatarText,
                              { color: theme.onPrimaryContainer },
                            ]}
                          >
                            {devoteeInitial}
                          </Text>
                        )}
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text
                          style={[
                            styles.devoteeLabel,
                            { color: theme.textMuted },
                          ]}
                        >
                          {isHi ? 'यजमान (भक्त)' : 'Yajman (Devotee)'}
                        </Text>
                        <Text
                          numberOfLines={1}
                          style={[styles.devoteeName, { color: theme.text }]}
                        >
                          {devoteeName}
                        </Text>
                      </View>
                    </View>

                    {/* Schedule, Address & Sankalp Box */}
                    <View
                      style={[
                        styles.detailsBox,
                        {
                          backgroundColor: theme.surfaceSubtle,
                          borderColor: theme.border,
                        },
                      ]}
                    >
                      <View style={styles.detailLine}>
                        <Calendar size={14} color={theme.primary} />
                        <Text style={[styles.detailText, { color: theme.text }]}>
                          {formatBookingDate(booking.booking_date)}
                        </Text>
                        <Clock
                          size={14}
                          color={theme.primary}
                          style={{ marginLeft: 8 }}
                        />
                        <Text
                          numberOfLines={1}
                          style={[
                            styles.detailText,
                            { color: theme.text, flex: 1 },
                          ]}
                        >
                          {booking.time_slot}
                        </Text>
                      </View>

                      <View style={[styles.detailLine, { marginTop: 6 }]}>
                        <MapPin size={14} color={theme.primary} />
                        <Text
                          style={[
                            styles.detailText,
                            { color: theme.textSecondary, flex: 1 },
                          ]}
                        >
                          {formatUniqueAddress(booking.address, booking.city)}
                          {booking.landmark ? ` (${booking.landmark})` : ''}
                        </Text>
                      </View>

                      {booking.special_notes ? (
                        <Text
                          style={[styles.notesText, { color: theme.textMuted }]}
                        >
                          {booking.special_notes}
                        </Text>
                      ) : null}
                    </View>

                    {/* Inline Slot Conflict Warning on Incoming Cards */}
                    {hasSlotConflict && (
                      <View
                        style={[
                          styles.alertBox,
                          {
                            borderColor: theme.error,
                            backgroundColor: 'rgba(220, 38, 38, 0.1)',
                            marginBottom: 10,
                          },
                        ]}
                      >
                        <AlertCircle size={15} color={theme.error} />
                        <Text style={[styles.alertText, { color: theme.error }]}>
                          {isHi
                            ? `समय टकराव: ${formatBookingDate(booking.booking_date)} (${booking.time_slot}) पर आपकी एक सक्रिय पूजा पहले से बुक है।`
                            : `Slot Conflict: You already have an active puja on ${formatBookingDate(booking.booking_date)} (${booking.time_slot}).`}
                        </Text>
                      </View>
                    )}

                    {/* Action Buttons by Tab */}
                    {activeTab === 'incoming' && (
                      <View style={styles.actionBtnRow}>
                        <TouchableOpacity
                          onPress={async () => {
                            const isDirectPreferred =
                              Boolean(priest) &&
                              booking.preferred_priest_id === priest?.id &&
                              Boolean(booking.preferred_expires_at) &&
                              new Date(booking.preferred_expires_at!).getTime() >
                                Date.now();
                            setDismissedIds((prev) => [...prev, booking.id]);
                            if (isDirectPreferred) {
                              try {
                                const { error: decErr } = await supabase.rpc(
                                  'priest_decline_preferred_booking',
                                  { p_booking_id: booking.id }
                                );
                                if (!decErr) {
                                  setBannerSuccess(
                                    isHi
                                      ? 'अनुरोध अस्वीकार किया गया — अब यह नज़दीकी 20 km आचार्यों के लिए खोल दिया गया है।'
                                      : 'Request declined — released immediately to the 20 km Acharya pool.'
                                  );
                                }
                              } catch {
                                // Expiry timer still releases the booking automatically
                              }
                            }
                          }}
                          disabled={isBusy}
                          style={[styles.passBtn, { borderColor: theme.border }]}
                        >
                          <XCircle size={15} color={theme.textSecondary} />
                          <Text
                            style={[
                              styles.passBtnText,
                              { color: theme.textSecondary },
                            ]}
                          >
                            {isHi ? 'छोड़ें' : 'Pass'}
                          </Text>
                        </TouchableOpacity>

                        <TouchableOpacity
                          onPress={() => handleAcceptBooking(booking)}
                          disabled={isBusy || isSuspended || isInCooldown}
                          style={[
                            styles.primaryActionBtn,
                            {
                              backgroundColor:
                                isSuspended ||
                                isInCooldown ||
                                isLockedForProbation ||
                                hasSlotConflict
                                  ? theme.border
                                  : isSosIncoming
                                  ? '#DC2626'
                                  : theme.primary,
                            },
                          ]}
                        >
                          {isBusy ? (
                            <ActivityIndicator color="#FFF" />
                          ) : isLockedForProbation ? (
                            <>
                              <Lock size={14} color={theme.textSecondary} />
                              <Text
                                style={[
                                  styles.primaryActionText,
                                  { color: theme.textSecondary },
                                ]}
                              >
                                {isHi ? '80% विश्वसनीयता आवश्यक' : 'Requires 80% Reliability'}
                              </Text>
                            </>
                          ) : hasSlotConflict ? (
                            <>
                              <Lock size={14} color={theme.textSecondary} />
                              <Text
                                style={[
                                  styles.primaryActionText,
                                  { color: theme.textSecondary },
                                ]}
                              >
                                {isHi ? 'स्लॉट पहले से बुक है' : 'Slot Already Booked'}
                              </Text>
                            </>
                          ) : (
                            <>
                              <CheckCircle2
                                size={16}
                                color={isSosIncoming ? '#FFF' : theme.onPrimary}
                              />
                              <Text
                                style={[
                                  styles.primaryActionText,
                                  {
                                    color: isSosIncoming
                                      ? '#FFF'
                                      : theme.onPrimary,
                                  },
                                ]}
                              >
                                {isSosIncoming
                                  ? isHi
                                    ? 'SOS पूजा स्वीकार करें'
                                    : 'Accept SOS Rescue'
                                  : isHi
                                  ? 'पूजा स्वीकार करें'
                                  : 'Accept Puja'}
                              </Text>
                            </>
                          )}
                        </TouchableOpacity>
                      </View>
                    )}

                    {activeTab === 'active' && (
                      <View style={styles.activeOpsCol}>
                        {focusedBookingId === booking.id ? (
                          <View
                            style={{
                              alignSelf: 'flex-start',
                              flexDirection: 'row',
                              alignItems: 'center',
                              gap: 5,
                              paddingHorizontal: 9,
                              paddingVertical: 4,
                              borderRadius: 999,
                              backgroundColor: theme.primaryContainer,
                              borderWidth: 1,
                              borderColor: theme.borderActive,
                            }}
                          >
                            <Calendar size={12} color={theme.onPrimaryContainer} />
                            <Text
                              style={{
                                fontSize: 11.5,
                                fontWeight: '800',
                                color: theme.onPrimaryContainer,
                              }}
                            >
                              {isHi ? 'शेड्यूल से चुना गया' : 'Selected from Schedule'}
                            </Text>
                          </View>
                        ) : null}
                        {/* Active-Only Call & WhatsApp Devotee Row */}
                        <View style={styles.contactRow}>
                          <TouchableOpacity
                            onPress={() => handleContactDevotee(booking, 'call')}
                            disabled={contactBusyId === `${booking.id}-call`}
                            style={[
                              styles.contactBtn,
                              {
                                backgroundColor: theme.surfaceSubtle,
                                borderColor: theme.border,
                              },
                            ]}
                          >
                            {contactBusyId === `${booking.id}-call` ? (
                              <ActivityIndicator size="small" color={theme.primary} />
                            ) : (
                              <>
                                <Phone size={14} color={theme.primary} />
                                <Text
                                  style={[
                                    styles.contactBtnText,
                                    { color: theme.text },
                                  ]}
                                >
                                  {isHi ? 'यजमान को कॉल करें' : 'Call Yajman'}
                                </Text>
                              </>
                            )}
                          </TouchableOpacity>

                          <TouchableOpacity
                            onPress={() =>
                              handleContactDevotee(booking, 'whatsapp')
                            }
                            disabled={contactBusyId === `${booking.id}-whatsapp`}
                            style={[
                              styles.contactBtn,
                              {
                                backgroundColor: 'rgba(22, 163, 74, 0.12)',
                                borderColor: '#16A34A',
                              },
                            ]}
                          >
                            {contactBusyId === `${booking.id}-whatsapp` ? (
                              <ActivityIndicator size="small" color="#16A34A" />
                            ) : (
                              <>
                                <MessageCircle size={14} color="#16A34A" />
                                <Text
                                  style={[
                                    styles.contactBtnText,
                                    { color: '#16A34A' },
                                  ]}
                                >
                                  WhatsApp
                                </Text>
                              </>
                            )}
                          </TouchableOpacity>
                        </View>

                        <View style={styles.navRow}>
                          <TouchableOpacity
                            onPress={() => openGoogleMaps(booking)}
                            style={[
                              styles.mapBtn,
                              {
                                backgroundColor: theme.primaryContainer,
                                borderColor: theme.primary,
                              },
                            ]}
                          >
                            <Navigation size={15} color={theme.primary} />
                            <Text
                              style={[
                                styles.mapBtnText,
                                { color: theme.onPrimaryContainer },
                              ]}
                            >
                              {isHi
                                ? 'Google Maps से रास्ता देखें'
                                : 'Navigate in Google Maps'}
                            </Text>
                          </TouchableOpacity>

                          {booking.booking_status === 'on_the_way' && (
                            <TouchableOpacity
                              onPress={() => handleBroadcastLivePing(booking)}
                              disabled={isBusy}
                              style={[
                                styles.pingBtn,
                                {
                                  backgroundColor: theme.surfaceSubtle,
                                  borderColor: theme.border,
                                },
                              ]}
                            >
                              <MapPin size={15} color={theme.success} />
                              <Text
                                style={[
                                  styles.pingBtnText,
                                  { color: theme.success },
                                ]}
                              >
                                {isHi ? 'GPS पिंग' : 'GPS Ping'}
                              </Text>
                            </TouchableOpacity>
                          )}
                        </View>

                        {booking.booking_status === 'accepted' && (
                          <>
                            <TouchableOpacity
                              onPress={() => handleStartJourney(booking)}
                              disabled={isBusy}
                              style={[
                                styles.primaryActionBtn,
                                { backgroundColor: theme.primary },
                              ]}
                            >
                              {isBusy ? (
                                <ActivityIndicator color={theme.onPrimary} />
                              ) : (
                                <>
                                  <Navigation size={16} color={theme.onPrimary} />
                                  <Text
                                    style={[
                                      styles.primaryActionText,
                                      { color: theme.onPrimary },
                                    ]}
                                  >
                                    {isHi
                                      ? 'यात्रा प्रारंभ करें (GPS अनिवार्य)'
                                      : 'Start Journey (Live GPS Required)'}
                                  </Text>
                                </>
                              )}
                            </TouchableOpacity>

                            <TouchableOpacity
                              onPress={() => openDropModal(booking)}
                              disabled={isBusy}
                              style={[
                                styles.emergencyDropBtn,
                                { borderColor: 'rgba(220, 38, 38, 0.4)' },
                              ]}
                            >
                              <AlertTriangle size={14} color={theme.error} />
                              <Text
                                style={[
                                  styles.emergencyDropText,
                                  { color: theme.error },
                                ]}
                              >
                                {isHi
                                  ? `आपात स्थिति में छोड़ें (${dropsLeft30d}/2 शेष)`
                                  : `Emergency Drop (${dropsLeft30d}/2 left this 30d)`}
                              </Text>
                            </TouchableOpacity>
                          </>
                        )}

                        {booking.booking_status === 'on_the_way' && (
                          <TouchableOpacity
                            onPress={() => handleMarkArrived(booking)}
                            disabled={isBusy}
                            style={[
                              styles.primaryActionBtn,
                              { backgroundColor: theme.primary },
                            ]}
                          >
                            {isBusy ? (
                              <ActivityIndicator color={theme.onPrimary} />
                            ) : (
                              <>
                                <MapPin size={16} color={theme.onPrimary} />
                                <Text
                                  style={[
                                    styles.primaryActionText,
                                    { color: theme.onPrimary },
                                  ]}
                                >
                                  {isHi
                                    ? 'मैं पहुँच गया हूँ (Mark Arrived)'
                                    : 'Mark Arrived at Home'}
                                </Text>
                              </>
                            )}
                          </TouchableOpacity>
                        )}

                        {booking.booking_status === 'arrived' && (
                          <TouchableOpacity
                            onPress={() => {
                              setPinError(null);
                              setPinInput('');
                              setPinTarget(booking);
                            }}
                            disabled={isBusy}
                            style={[
                              styles.primaryActionBtn,
                              { backgroundColor: theme.primary },
                            ]}
                          >
                            <KeyRound size={16} color={theme.onPrimary} />
                            <Text
                              style={[
                                styles.primaryActionText,
                                { color: theme.onPrimary },
                              ]}
                            >
                              {isHi
                                ? '4 अंकों का पिन दर्ज कर पूजा शुरू करें'
                                : 'Enter 4-Digit Start PIN'}
                            </Text>
                          </TouchableOpacity>
                        )}

                        {booking.booking_status === 'in_progress' && (
                          <TouchableOpacity
                            onPress={() => {
                              setBalanceMethod('paid_cash');
                              setCompleteTarget(booking);
                            }}
                            disabled={isBusy}
                            style={[
                              styles.primaryActionBtn,
                              { backgroundColor: theme.success },
                            ]}
                          >
                            <CheckCircle2 size={16} color="#FFF" />
                            <Text
                              style={[styles.primaryActionText, { color: '#FFF' }]}
                            >
                              {isHi
                                ? `पूजा पूर्ण करें • ₹${booking.balance_amount.toLocaleString('en-IN')} शेष`
                                : `Complete Puja • Collect ₹${booking.balance_amount.toLocaleString('en-IN')}`}
                            </Text>
                          </TouchableOpacity>
                        )}
                      </View>
                    )}

                    {activeTab === 'history' && (
                      <View style={styles.historyBlock}>
                        <View style={styles.historyFooter}>
                          <CheckCircle2
                            size={15}
                            color={
                              booking.booking_status === 'completed'
                                ? theme.success
                                : theme.error
                            }
                          />
                          <Text
                            style={[
                              styles.historyStatusText,
                              {
                                color:
                                  booking.booking_status === 'completed'
                                    ? theme.success
                                    : theme.error,
                              },
                            ]}
                          >
                            {booking.booking_status === 'completed'
                              ? isHi
                                ? `संपन्न • शेष भुगतान: ${
                                    booking.balance_payment_status === 'paid_online'
                                      ? 'ऑनलाइन/UPI'
                                      : 'नकद'
                                  }`
                                : `Completed • 80% Balance: ${
                                    booking.balance_payment_status === 'paid_online'
                                      ? 'UPI / Online'
                                      : 'Cash'
                                  }`
                              : booking.booking_status.toUpperCase()}
                          </Text>
                        </View>

                        {booking.booking_status === 'completed' &&
                          (submittedSafety ? (
                            <View
                              style={[
                                styles.safetyDonePill,
                                {
                                  backgroundColor: theme.surfaceSubtle,
                                  borderColor:
                                    submittedSafety.safety_status ===
                                    'urgent_safety_issue'
                                      ? theme.error
                                      : theme.border,
                                },
                              ]}
                            >
                              {submittedSafety.safety_status ===
                              'urgent_safety_issue' ? (
                                <ShieldAlert size={15} color={theme.error} />
                              ) : (
                                <ShieldCheck size={15} color={theme.success} />
                              )}
                              <Text
                                style={[
                                  styles.safetyDoneText,
                                  { color: theme.textSecondary },
                                ]}
                              >
                                {submittedSafety.safety_status ===
                                'urgent_safety_issue'
                                  ? isHi
                                    ? 'सुरक्षा रिपोर्ट एडमिन को भेजी गई'
                                    : 'Safety Report Logged (Admin Only)'
                                  : isHi
                                  ? `सुरक्षा चेक-इन पूर्ण • यजमान: ★ ${submittedSafety.rating}`
                                  : `Safety Check-In Logged • Yajman: ★ ${submittedSafety.rating}`}
                              </Text>
                            </View>
                          ) : (
                            <TouchableOpacity
                              onPress={() => openSafetyModal(booking)}
                              style={[
                                styles.safetyBtn,
                                {
                                  backgroundColor: theme.primaryContainer,
                                  borderColor: theme.primary,
                                },
                              ]}
                            >
                              <ShieldCheck size={15} color={theme.primary} />
                              <Text
                                style={[
                                  styles.safetyBtnText,
                                  { color: theme.onPrimaryContainer },
                                ]}
                              >
                                {isHi
                                  ? 'सुरक्षा चेक-इन एवं यजमान फीडबैक दें'
                                  : 'Complete Safety Check-In & Rate Yajman'}
                              </Text>
                            </TouchableOpacity>
                          ))}
                      </View>
                    )}
                  </View>
                );
              })
            )}
          </ScrollView>
        )}
      </SafeAreaView>

      {/* Emergency Drop Modal */}
      <Modal
        visible={!!dropTarget}
        transparent
        animationType="fade"
        onRequestClose={() => {
          if (!dropping) setDropTarget(null);
        }}
      >
        <Pressable
          style={styles.modalBackdrop}
          onPress={() => !dropping && setDropTarget(null)}
        >
          <Pressable
            onPress={() => {}}
            style={[
              styles.modalCard,
              { backgroundColor: theme.surface, borderColor: theme.border },
            ]}
          >
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, { color: theme.text }]}>
                {isHi ? 'आपात स्थिति में पूजा छोड़ें?' : 'Emergency Drop Puja?'}
              </Text>
              <TouchableOpacity onPress={() => !dropping && setDropTarget(null)}>
                <X size={20} color={theme.textMuted} />
              </TouchableOpacity>
            </View>

            {dropsLeft30d <= 0 ? (
              <View style={styles.limitBlockBox}>
                <Lock size={22} color="#DC2626" />
                <Text style={styles.limitBlockTitle}>
                  {isHi
                    ? '30 दिनों की सीमा पूरी हो चुकी है (2/2 उपयोग)'
                    : 'Monthly Limit Reached (2/2 Drops Used)'}
                </Text>
                <Text style={[styles.limitBlockDesc, { color: theme.textSecondary }]}>
                  {isHi
                    ? 'यदि वास्तविक आपात स्थिति है, तो कृपया तुरंत Sanatan Setu एडमिन सहायता से संपर्क करें ताकि हम यजमान के लिए वैकल्पिक आचार्य की व्यवस्था कर सकें।'
                    : 'For a genuine emergency beyond your 2-in-30-days allowance, contact Sanatan Setu Support immediately so we can manually assign a standby Acharya.'}
                </Text>
              </View>
            ) : (
              <>
                {dropPreview && (
                  <View style={styles.penaltyBox}>
                    <Text style={styles.penaltyTitle}>
                      {isHi
                        ? `प्रभाव: विश्वसनीयता -${dropPreview.penalty}%${
                            dropPreview.cooldownHours > 0
                              ? ` • ${dropPreview.cooldownHours} घंटे कूलडाउन`
                              : ''
                          }`
                        : `Impact: -${dropPreview.penalty}% Reliability${
                            dropPreview.cooldownHours > 0
                              ? ` • ${dropPreview.cooldownHours}h Offline Cooldown`
                              : ''
                          }`}
                    </Text>
                    <Text
                      style={[styles.penaltyDesc, { color: theme.textSecondary }]}
                    >
                      {isHi
                        ? `यजमान की पूजा रद्द नहीं होगी—इसे तुरंत अन्य सत्यापित आचार्यों को SOS प्राथमिकता पर भेजा जाएगा। (शेष छूट: ${dropsLeft30d - 1}/2)`
                        : `The devotee’s puja will NOT be cancelled—it moves immediately to the SOS Priority Rescue pool for nearby Acharyas. (${dropsLeft30d - 1}/2 drops will remain this 30d)`}
                    </Text>
                  </View>
                )}

                <Text style={[styles.fieldLabel, { color: theme.text }]}>
                  {isHi ? 'आपात कारण चुनें *' : 'Emergency Reason *'}
                </Text>
                <View style={styles.safetyOptsCol}>
                  {EMERGENCY_DROP_REASONS.map((r) => {
                    const active = dropReason === r.key;
                    return (
                      <TouchableOpacity
                        key={r.key}
                        onPress={() => setDropReason(r.key)}
                        style={[
                          styles.safetyOptBtn,
                          {
                            borderColor: active ? theme.error : theme.border,
                            backgroundColor: active
                              ? 'rgba(220, 38, 38, 0.14)'
                              : theme.surfaceSubtle,
                          },
                        ]}
                      >
                        <Text
                          style={[
                            styles.safetyOptText,
                            { color: active ? theme.error : theme.text },
                          ]}
                        >
                          {isHi ? r.hi : r.en}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>

                <TextInput
                  value={dropCustomNote}
                  onChangeText={setDropCustomNote}
                  placeholder={
                    isHi
                      ? 'संक्षिप्त विवरण लिखें (वैकल्पिक)...'
                      : 'Brief details for Admin audit (optional)...'
                  }
                  placeholderTextColor={theme.textMuted}
                  style={[
                    styles.dropInput,
                    {
                      backgroundColor: theme.surfaceSubtle,
                      borderColor: theme.border,
                      color: theme.text,
                    },
                  ]}
                />

                {dropError && (
                  <Text style={[styles.modalErr, { color: theme.error }]}>
                    {dropError}
                  </Text>
                )}

                <TouchableOpacity
                  onPress={handleConfirmEmergencyDrop}
                  disabled={dropping}
                  style={[
                    styles.modalPrimaryBtn,
                    { backgroundColor: theme.error },
                  ]}
                >
                  {dropping ? (
                    <ActivityIndicator color="#FFF" />
                  ) : (
                    <Text style={[styles.modalPrimaryText, { color: '#FFF' }]}>
                      {isHi
                        ? 'पुष्टि करें और SOS पूल में भेजें'
                        : 'Confirm Drop & Reassign to SOS Pool'}
                    </Text>
                  )}
                </TouchableOpacity>
              </>
            )}
          </Pressable>
        </Pressable>
      </Modal>

      {/* 4-Digit Start PIN Verification Modal */}
      <Modal
        visible={!!pinTarget}
        transparent
        animationType="fade"
        onRequestClose={() => setPinTarget(null)}
      >
        <Pressable
          style={styles.modalBackdrop}
          onPress={() => setPinTarget(null)}
        >
          <Pressable
            onPress={() => {}}
            style={[
              styles.modalCard,
              { backgroundColor: theme.surface, borderColor: theme.border },
            ]}
          >
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, { color: theme.text }]}>
                {isHi ? 'पूजा प्रारंभ पिन सत्यापित करें' : 'Verify Devotee Start PIN'}
              </Text>
              <TouchableOpacity onPress={() => setPinTarget(null)}>
                <X size={20} color={theme.textMuted} />
              </TouchableOpacity>
            </View>

            <Text style={[styles.modalDesc, { color: theme.textSecondary }]}>
              {isHi
                ? 'यजमान के ऐप की "मेरी बुकिंग" स्क्रीन से 4 अंकों का आगमन पिन दर्ज करें:'
                : 'Enter the 4-digit Arrival Start PIN shown on the devotee’s My Bookings screen:'}
            </Text>

            <TextInput
              value={pinInput}
              onChangeText={(t) => {
                setPinError(null);
                setPinInput(t.replace(/[^0-9]/g, '').slice(0, 4));
              }}
              keyboardType="number-pad"
              maxLength={4}
              placeholder="0000"
              placeholderTextColor={theme.textMuted}
              style={[
                styles.pinInput,
                {
                  backgroundColor: theme.surfaceSubtle,
                  borderColor: pinError ? theme.error : theme.primary,
                  color: theme.text,
                },
              ]}
            />

            {pinError && (
              <Text style={[styles.modalErr, { color: theme.error }]}>
                {pinError}
              </Text>
            )}

            <TouchableOpacity
              onPress={handleVerifyPinAndStart}
              disabled={pinInput.length !== 4 || !!busyBookingId}
              style={[
                styles.modalPrimaryBtn,
                {
                  backgroundColor:
                    pinInput.length === 4 ? theme.primary : theme.border,
                },
              ]}
            >
              {busyBookingId ? (
                <ActivityIndicator color={theme.onPrimary} />
              ) : (
                <Text
                  style={[styles.modalPrimaryText, { color: theme.onPrimary }]}
                >
                  {isHi ? 'सत्यापित करें और पूजा शुरू करें' : 'Verify & Begin Puja'}
                </Text>
              )}
            </TouchableOpacity>
          </Pressable>
        </Pressable>
      </Modal>

      {/* Complete Puja & Record 80% Balance Modal */}
      <Modal
        visible={!!completeTarget}
        transparent
        animationType="fade"
        onRequestClose={() => setCompleteTarget(null)}
      >
        <Pressable
          style={styles.modalBackdrop}
          onPress={() => setCompleteTarget(null)}
        >
          <Pressable
            onPress={() => {}}
            style={[
              styles.modalCard,
              { backgroundColor: theme.surface, borderColor: theme.border },
            ]}
          >
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, { color: theme.text }]}>
                {isHi
                  ? 'पूजा संपन्न एवं 80% शेष दक्षिणा'
                  : 'Complete Puja & 80% Balance'}
              </Text>
              <TouchableOpacity onPress={() => setCompleteTarget(null)}>
                <X size={20} color={theme.textMuted} />
              </TouchableOpacity>
            </View>

            <Text style={[styles.modalDesc, { color: theme.textSecondary }]}>
              {isHi
                ? `यजमान से प्राप्त ₹${completeTarget?.balance_amount.toLocaleString('en-IN')} शेष दक्षिणा का माध्यम चुनें:`
                : `Select how you received the ₹${completeTarget?.balance_amount.toLocaleString('en-IN')} (80%) balance Dakshina from the devotee:`}
            </Text>

            <View style={styles.methodRow}>
              <TouchableOpacity
                onPress={() => setBalanceMethod('paid_cash')}
                style={[
                  styles.methodOption,
                  balanceMethod === 'paid_cash'
                    ? {
                        backgroundColor: theme.primary,
                        borderColor: theme.primary,
                      }
                    : {
                        backgroundColor: theme.surfaceSubtle,
                        borderColor: theme.border,
                      },
                ]}
              >
                <Check
                  size={15}
                  color={
                    balanceMethod === 'paid_cash'
                      ? theme.onPrimary
                      : 'transparent'
                  }
                />
                <Text
                  style={[
                    styles.methodText,
                    {
                      color:
                        balanceMethod === 'paid_cash'
                          ? theme.onPrimary
                          : theme.text,
                    },
                  ]}
                >
                  {isHi ? 'नकद (Cash)' : 'Cash Received'}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={() => setBalanceMethod('paid_online')}
                style={[
                  styles.methodOption,
                  balanceMethod === 'paid_online'
                    ? {
                        backgroundColor: theme.primary,
                        borderColor: theme.primary,
                      }
                    : {
                        backgroundColor: theme.surfaceSubtle,
                        borderColor: theme.border,
                      },
                ]}
              >
                <Check
                  size={15}
                  color={
                    balanceMethod === 'paid_online'
                      ? theme.onPrimary
                      : 'transparent'
                  }
                />
                <Text
                  style={[
                    styles.methodText,
                    {
                      color:
                        balanceMethod === 'paid_online'
                          ? theme.onPrimary
                          : theme.text,
                    },
                  ]}
                >
                  {isHi ? 'UPI / ऑनलाइन' : 'UPI / Online'}
                </Text>
              </TouchableOpacity>
            </View>

            <TouchableOpacity
              onPress={handleCompletePuja}
              disabled={!!busyBookingId}
              style={[styles.modalPrimaryBtn, { backgroundColor: theme.success }]}
            >
              {busyBookingId ? (
                <ActivityIndicator color="#FFF" />
              ) : (
                <Text style={[styles.modalPrimaryText, { color: '#FFF' }]}>
                  {isHi ? 'पूजा संपन्न दर्ज करें' : 'Confirm Puja Completed'}
                </Text>
              )}
            </TouchableOpacity>
          </Pressable>
        </Pressable>
      </Modal>

      {/* Priest Safety Check & Yajman Feedback Modal */}
      <Modal
        visible={!!safetyTarget}
        transparent
        animationType="fade"
        onRequestClose={() => {
          if (!submittingSafety) setSafetyTarget(null);
        }}
      >
        <Pressable
          style={styles.modalBackdrop}
          onPress={() => !submittingSafety && setSafetyTarget(null)}
        >
          <Pressable
            onPress={() => {}}
            style={[
              styles.modalCard,
              { backgroundColor: theme.surface, borderColor: theme.border },
            ]}
          >
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, { color: theme.text }]}>
                {isHi
                  ? 'आचार्य सुरक्षा चेक-इन एवं फीडबैक'
                  : 'Acharya Safety & Yajman Check-In'}
              </Text>
              <TouchableOpacity
                onPress={() => !submittingSafety && setSafetyTarget(null)}
              >
                <X size={20} color={theme.textMuted} />
              </TouchableOpacity>
            </View>

            <Text style={[styles.modalDesc, { color: theme.textSecondary }]}>
              {isHi
                ? 'आपकी सुरक्षा हमारी सर्वोच्च प्राथमिकता है। यह जानकारी गोपनीय रहती है और यजमान को नहीं दिखाई जाती।'
                : 'Your safety matters. This check-in is completely private and is never shown to the devotee.'}
            </Text>

            <Text style={[styles.fieldLabel, { color: theme.text }]}>
              {isHi ? 'पूजा स्थल पर सुरक्षा अनुभव *' : 'Safety & Conduct at Home *'}
            </Text>
            <View style={styles.safetyOptsCol}>
              {SAFETY_OPTIONS.map((opt) => {
                const active = safetyStatus === opt.key;
                return (
                  <TouchableOpacity
                    key={opt.key}
                    onPress={() => setSafetyStatus(opt.key)}
                    style={[
                      styles.safetyOptBtn,
                      {
                        borderColor: active ? opt.color : theme.border,
                        backgroundColor: active
                          ? `${opt.color}22`
                          : theme.surfaceSubtle,
                      },
                    ]}
                  >
                    {opt.key === 'urgent_safety_issue' ? (
                      <ShieldAlert size={16} color={opt.color} />
                    ) : (
                      <ShieldCheck size={16} color={opt.color} />
                    )}
                    <Text
                      style={[
                        styles.safetyOptText,
                        { color: active ? opt.color : theme.text },
                      ]}
                    >
                      {isHi ? opt.hi : opt.en}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <Text style={[styles.fieldLabel, { color: theme.text }]}>
              {isHi ? 'यजमान का व्यवहार व सहयोग रेट करें' : 'Rate Yajman Hospitality'}
            </Text>
            <View style={styles.starPickerRow}>
              {[1, 2, 3, 4, 5].map((star) => (
                <TouchableOpacity
                  key={star}
                  onPress={() => setYajmanStars(star)}
                  style={styles.starBtn}
                >
                  <Star
                    size={28}
                    color={theme.secondary}
                    fill={star <= yajmanStars ? theme.secondary : 'transparent'}
                  />
                </TouchableOpacity>
              ))}
            </View>

            <TextInput
              value={safetyNote}
              onChangeText={setSafetyNote}
              multiline
              placeholder={
                safetyStatus === 'urgent_safety_issue'
                  ? isHi
                    ? 'सुरक्षा समस्या का विवरण लिखें (एडमिन तुरंत कार्रवाई करेंगे)...'
                    : 'Describe the safety issue so our Admin team can follow up immediately...'
                  : isHi
                  ? 'गोपनीय नोट या अनुभव लिखें (वैकल्पिक)...'
                  : 'Private note for Sanatan Setu team (optional)...'
              }
              placeholderTextColor={theme.textMuted}
              style={[
                styles.safetyInput,
                {
                  backgroundColor: theme.surfaceSubtle,
                  borderColor: theme.border,
                  color: theme.text,
                },
              ]}
            />

            {safetyError && (
              <Text style={[styles.modalErr, { color: theme.error }]}>
                {safetyError}
              </Text>
            )}

            <TouchableOpacity
              onPress={handleSubmitSafetyCheck}
              disabled={submittingSafety}
              style={[
                styles.modalPrimaryBtn,
                {
                  backgroundColor:
                    safetyStatus === 'urgent_safety_issue'
                      ? theme.error
                      : theme.primary,
                },
              ]}
            >
              {submittingSafety ? (
                <ActivityIndicator color="#FFF" />
              ) : (
                <Text
                  style={[
                    styles.modalPrimaryText,
                    {
                      color:
                        safetyStatus === 'urgent_safety_issue'
                          ? '#FFF'
                          : theme.onPrimary,
                    },
                  ]}
                >
                  {safetyStatus === 'urgent_safety_issue'
                    ? isHi
                      ? 'गोपनीय सुरक्षा अलर्ट भेजें'
                      : 'Submit Private Safety Alert'
                    : isHi
                    ? 'सुरक्षा चेक-इन सहेजें'
                    : 'Save Safety Check-In'}
                </Text>
              )}
            </TouchableOpacity>
          </Pressable>
        </Pressable>
      </Modal>
      {/* Priest Location Modal: Live GPS + City Switcher */}
      <Modal
        visible={locationModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => {
          if (!locatingGps && !savingCity) setLocationModalOpen(false);
        }}
      >
        <View
          style={{
            flex: 1,
            backgroundColor: 'rgba(0,0,0,0.55)',
            justifyContent: 'center',
            padding: 20,
          }}
        >
          <View
            style={{
              backgroundColor: theme.surface,
              borderRadius: 20,
              padding: 18,
              borderWidth: 1,
              borderColor: theme.border,
            }}
          >
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
                marginBottom: 14,
              }}
            >
              <Text
                style={{ fontSize: 18, fontWeight: '800', color: theme.text }}
              >
                {isHi ? 'अपना सेवा स्थान चुनें' : 'Update Service Location'}
              </Text>
              <TouchableOpacity
                onPress={() => setLocationModalOpen(false)}
                disabled={locatingGps || savingCity}
                style={{ padding: 4 }}
              >
                <Text
                  style={{
                    fontSize: 18,
                    fontWeight: '700',
                    color: theme.textMuted,
                  }}
                >
                  ✕
                </Text>
              </TouchableOpacity>
            </View>

            <TouchableOpacity
              onPress={handleDetectPriestGps}
              disabled={locatingGps || savingCity}
              style={{
                height: 46,
                borderRadius: 12,
                borderWidth: 1.5,
                borderColor: theme.primary,
                backgroundColor: theme.primaryContainer,
                alignItems: 'center',
                justifyContent: 'center',
                marginBottom: 14,
              }}
            >
              {locatingGps ? (
                <ActivityIndicator color={theme.primary} />
              ) : (
                <Text
                  style={{
                    fontSize: 14,
                    fontWeight: '800',
                    color: theme.onPrimaryContainer,
                  }}
                >
                  {isHi
                    ? '📡 वर्तमान GPS लोकेशन उपयोग करें'
                    : '📡 Use Current GPS Location'}
                </Text>
              )}
            </TouchableOpacity>

            <Text
              style={{
                fontSize: 12.5,
                fontWeight: '600',
                color: theme.textSecondary,
                marginBottom: 8,
              }}
            >
              {isHi
                ? 'या अपना शहर / कस्बा दर्ज करें'
                : 'Or enter your city / town'}
            </Text>

            <View style={{ flexDirection: 'row', gap: 8, marginBottom: 10 }}>
              <TextInput
                value={customCityInput}
                onChangeText={setCustomCityInput}
                placeholder={isHi ? 'जैसे: कोलकाता, वाराणसी' : 'e.g., Kolkata, Varanasi'}
                placeholderTextColor={theme.textMuted}
                style={{
                  flex: 1,
                  height: 44,
                  borderRadius: 12,
                  borderWidth: 1,
                  borderColor: theme.border,
                  backgroundColor: theme.surfaceSubtle,
                  paddingHorizontal: 12,
                  color: theme.text,
                  fontSize: 14,
                }}
              />
              <TouchableOpacity
                onPress={() => handleSavePriestCity(customCityInput, true)}
                disabled={savingCity || !customCityInput.trim()}
                style={{
                  width: 48,
                  height: 44,
                  borderRadius: 12,
                  backgroundColor: theme.primary,
                  alignItems: 'center',
                  justifyContent: 'center',
                  opacity: savingCity || !customCityInput.trim() ? 0.5 : 1,
                }}
              >
                <Text
                  style={{
                    color: theme.onPrimary,
                    fontSize: 16,
                    fontWeight: '800',
                  }}
                >
                  ✓
                </Text>
              </TouchableOpacity>
            </View>

            {locationError ? (
              <Text
                style={{
                  fontSize: 12,
                  color: '#DC2626',
                  fontWeight: '600',
                  marginBottom: 10,
                }}
              >
                {locationError}
              </Text>
            ) : null}

            <Text
              style={{
                fontSize: 12.5,
                fontWeight: '700',
                color: theme.textSecondary,
                marginTop: 4,
                marginBottom: 8,
              }}
            >
              {isHi ? 'प्रमुख शहर' : 'Quick Select Major Cities'}
            </Text>

            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {PRIEST_QUICK_CITIES.map((city) => {
                const isSelected =
                  priest?.city?.toLowerCase() === city.toLowerCase();
                return (
                  <TouchableOpacity
                    key={city}
                    disabled={savingCity}
                    onPress={() => handleSavePriestCity(city, true)}
                    style={{
                      paddingHorizontal: 12,
                      paddingVertical: 7,
                      borderRadius: 999,
                      borderWidth: 1,
                      backgroundColor: isSelected
                        ? theme.primary
                        : theme.surfaceSubtle,
                      borderColor: isSelected ? theme.primary : theme.border,
                    }}
                  >
                    <Text
                      style={{
                        fontSize: 12.5,
                        fontWeight: '700',
                        color: isSelected ? theme.onPrimary : theme.text,
                      }}
                    >
                      {city}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>
        </View>
      </Modal>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  safeArea: { flex: 1 },
  headerOuter: { width: '100%', borderBottomWidth: 1 },
  headerInner: {
    width: '100%',
    maxWidth: 560,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  headerTitle: { fontSize: 19, fontWeight: '800' },
  headerSub: { fontSize: 11.5, fontWeight: '600', marginTop: 1 },
  headerActions: { flexDirection: 'row', gap: 8 },
  iconBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  centerBlock: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  gateWrap: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  gateCard: {
    width: '100%',
    maxWidth: 400,
    borderRadius: 22,
    borderWidth: 1,
    padding: 24,
    alignItems: 'center',
  },
  gateIcon: {
    width: 62,
    height: 62,
    borderRadius: 31,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  gateTitle: {
    fontSize: 18,
    fontWeight: '800',
    marginBottom: 8,
    textAlign: 'center',
  },
  gateDesc: {
    fontSize: 13.5,
    lineHeight: 19,
    textAlign: 'center',
    marginBottom: 18,
  },
  gateBtn: {
    width: '100%',
    height: 46,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  gateBtnText: { fontSize: 14.5, fontWeight: '800' },
  scrollContent: {
    width: '100%',
    maxWidth: 560,
    alignSelf: 'center',
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 38,
  },
  statusCard: {
    borderRadius: 18,
    borderWidth: 1.2,
    padding: 15,
    marginBottom: 14,
  },
  priestTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 14,
  },
  priestAvatar: {
    width: 46,
    height: 46,
    borderRadius: 23,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  priestAvatarImg: {
    width: '100%',
    height: '100%',
    borderRadius: 23,
  },
  devoteeBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 8,
    marginBottom: 10,
  },
  devoteeAvatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1.5,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  devoteeAvatarImg: {
    width: '100%',
    height: '100%',
    borderRadius: 18,
  },
  devoteeAvatarText: {
    fontSize: 15,
    fontWeight: '800',
  },
  devoteeLabel: {
    fontSize: 10.5,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.3,
  },
  devoteeName: {
    fontSize: 13.5,
    fontWeight: '800',
    marginTop: 1,
  },
  nameBadgeRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  priestName: { fontSize: 15.5, fontWeight: '800', flexShrink: 1 },
  priestMeta: { fontSize: 12, fontWeight: '600', marginTop: 2 },
  availToggleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1,
    minWidth: 92,
    justifyContent: 'center',
  },
  statusDot: { width: 8, height: 8, borderRadius: 4 },
  availToggleText: { fontSize: 11.5, fontWeight: '900', letterSpacing: 0.4 },
  kpiRow: { flexDirection: 'row', borderTopWidth: 1, paddingTop: 12 },
  kpiItem: { flex: 1, alignItems: 'center' },
  kpiRatingRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  kpiVal: { fontSize: 16.5, fontWeight: '900' },
  kpiLabel: { fontSize: 11.5, fontWeight: '600', marginTop: 2 },
  kpiDivider: { width: 1, height: 32 },
  reliabilityStrip: {
    marginTop: 12,
    paddingHorizontal: 10,
    paddingVertical: 9,
    borderRadius: 10,
    borderWidth: 1,
    gap: 6,
  },
  relTopRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  relChip: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  relText: { fontSize: 11.5, fontWeight: '600' },
  tierPill: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 999,
  },
  tierPillText: { fontSize: 10, fontWeight: '900' },
  recoveryHint: { fontSize: 11, fontWeight: '600', lineHeight: 15 },
  probationBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 11,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#D97706',
    backgroundColor: 'rgba(217, 119, 6, 0.12)',
    marginBottom: 12,
  },
  probationText: {
    color: '#D97706',
    fontSize: 12,
    fontWeight: '800',
    flex: 1,
    lineHeight: 17,
  },
  cooldownBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 11,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#DC2626',
    backgroundColor: 'rgba(220, 38, 38, 0.12)',
    marginBottom: 12,
  },
  cooldownText: {
    color: '#DC2626',
    fontSize: 12,
    fontWeight: '800',
    flex: 1,
    lineHeight: 17,
  },
  liveBroadcastBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 11,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#2563EB',
    backgroundColor: 'rgba(37, 99, 235, 0.12)',
    marginBottom: 12,
  },
  liveBroadcastText: {
    color: '#2563EB',
    fontSize: 12,
    fontWeight: '800',
    flex: 1,
    lineHeight: 17,
  },
  alertBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    marginBottom: 12,
  },
  alertText: { fontSize: 12.5, fontWeight: '700', flex: 1, lineHeight: 17 },
  offlineNotice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    marginBottom: 14,
  },
  offlineNoticeText: { fontSize: 12.5, fontWeight: '700', flex: 1, lineHeight: 17 },
  segmentWrap: {
    flexDirection: 'row',
    padding: 4,
    borderRadius: 14,
    borderWidth: 1,
    marginBottom: 12,
  },
  segmentBtn: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: 10,
    alignItems: 'center',
  },
  segmentText: { fontSize: 12.5, fontWeight: '800' },
  areaFilterRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 12,
  },
  areaPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
  },
  areaPillText: { fontSize: 11.5, fontWeight: '800' },
  emptyCard: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 26,
    alignItems: 'center',
  },
  emptyIconWrap: {
    width: 54,
    height: 54,
    borderRadius: 27,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  emptyTitle: { fontSize: 16, fontWeight: '800', marginBottom: 6, textAlign: 'center' },
  emptyDesc: { fontSize: 13, textAlign: 'center', lineHeight: 18 },
  bookingCard: {
    borderRadius: 18,
    padding: 14,
    marginBottom: 14,
    overflow: 'hidden',
  },
  sosBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#DC2626',
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 10,
    marginBottom: 10,
  },
  sosBannerText: {
    color: '#FFF',
    fontSize: 11.5,
    fontWeight: '900',
    letterSpacing: 0.3,
  },
  cardTop: { flexDirection: 'row', gap: 12, marginBottom: 12 },
  thumb: { width: 68, height: 68, borderRadius: 12 },
  thumbFallback: { alignItems: 'center', justifyContent: 'center' },
  badgeLine: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 4 },
  samagriBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  samagriBadgeText: { fontSize: 10.5, fontWeight: '800' },
  gpsBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: 'rgba(22, 163, 74, 0.14)',
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 999,
  },
  gpsBadgeText: { color: '#16A34A', fontSize: 10, fontWeight: '800' },
  ritualTitle: { fontSize: 16, fontWeight: '800', marginBottom: 2 },
  dakshinaHeadline: { fontSize: 14.5, fontWeight: '900' },
  dakshinaSplitSub: { fontSize: 11.5, fontWeight: '600' },
  progressWrap: { flexDirection: 'row', gap: 6, marginBottom: 12 },
  progressStep: { flex: 1, alignItems: 'center' },
  progressBar: { width: '100%', height: 4, borderRadius: 2, marginBottom: 4 },
  progressLabel: { fontSize: 10.5, fontWeight: '800' },
  detailsBox: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 11,
    marginBottom: 12,
  },
  detailLine: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  detailText: { fontSize: 12.5, fontWeight: '600' },
  notesText: { fontSize: 11.5, marginTop: 6, lineHeight: 16 },
  actionBtnRow: { flexDirection: 'row', gap: 10 },
  passBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 44,
    paddingHorizontal: 16,
    borderRadius: 12,
    borderWidth: 1,
  },
  passBtnText: { fontSize: 13.5, fontWeight: '700' },
  primaryActionBtn: {
    flex: 1,
    height: 44,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    paddingHorizontal: 14,
  },
  primaryActionText: { fontSize: 13.5, fontWeight: '800' },
  activeOpsCol: { gap: 10 },
  contactRow: { flexDirection: 'row', gap: 8 },
  contactBtn: {
    flex: 1,
    height: 38,
    borderRadius: 10,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  contactBtnText: { fontSize: 12.5, fontWeight: '800' },
  navRow: { flexDirection: 'row', gap: 8 },
  mapBtn: {
    flex: 1,
    height: 40,
    borderRadius: 11,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  mapBtnText: { fontSize: 12.5, fontWeight: '800' },
  pingBtn: {
    height: 40,
    paddingHorizontal: 12,
    borderRadius: 11,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
  },
  pingBtnText: { fontSize: 12, fontWeight: '800' },
  emergencyDropBtn: {
    height: 38,
    borderRadius: 10,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: 'rgba(220, 38, 38, 0.06)',
  },
  emergencyDropText: { fontSize: 12, fontWeight: '800' },
  historyBlock: { gap: 10 },
  historyFooter: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  historyStatusText: { fontSize: 12.5, fontWeight: '800' },
  safetyBtn: {
    height: 40,
    borderRadius: 11,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
  },
  safetyBtnText: { fontSize: 12.5, fontWeight: '800' },
  safetyDonePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingHorizontal: 11,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
  },
  safetyDoneText: { fontSize: 12, fontWeight: '700', flex: 1 },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.58)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  modalCard: {
    width: '100%',
    maxWidth: 420,
    borderRadius: 20,
    borderWidth: 1,
    padding: 20,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  modalTitle: { fontSize: 17, fontWeight: '800', flex: 1 },
  modalDesc: { fontSize: 12.5, lineHeight: 18, marginBottom: 14 },
  limitBlockBox: {
    alignItems: 'center',
    paddingVertical: 14,
    gap: 8,
  },
  limitBlockTitle: {
    color: '#DC2626',
    fontSize: 15,
    fontWeight: '900',
    textAlign: 'center',
  },
  limitBlockDesc: { fontSize: 13, lineHeight: 19, textAlign: 'center' },
  penaltyBox: {
    borderRadius: 12,
    borderWidth: 1.2,
    borderColor: '#DC2626',
    backgroundColor: 'rgba(220, 38, 38, 0.1)',
    padding: 12,
    marginBottom: 14,
  },
  penaltyTitle: { color: '#DC2626', fontSize: 13.5, fontWeight: '900', marginBottom: 4 },
  penaltyDesc: { fontSize: 12, lineHeight: 17 },
  dropInput: {
    height: 44,
    borderRadius: 11,
    borderWidth: 1,
    paddingHorizontal: 12,
    fontSize: 13,
    marginBottom: 12,
  },
  pinInput: {
    height: 58,
    borderRadius: 14,
    borderWidth: 1.5,
    textAlign: 'center',
    fontSize: 28,
    fontWeight: '900',
    letterSpacing: 10,
    marginBottom: 12,
  },
  modalErr: {
    fontSize: 12.5,
    fontWeight: '700',
    marginBottom: 12,
    textAlign: 'center',
  },
  modalPrimaryBtn: {
    height: 46,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalPrimaryText: { fontSize: 14.5, fontWeight: '800' },
  methodRow: { flexDirection: 'row', gap: 10, marginBottom: 16 },
  methodOption: {
    flex: 1,
    height: 44,
    borderRadius: 12,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  methodText: { fontSize: 13, fontWeight: '800' },
  fieldLabel: { fontSize: 12.5, fontWeight: '800', marginBottom: 8 },
  safetyOptsCol: { gap: 8, marginBottom: 14 },
  safetyOptBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1.2,
  },
  safetyOptText: { fontSize: 12.5, fontWeight: '800', flex: 1 },
  starPickerRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 10,
    marginBottom: 14,
  },
  starBtn: { padding: 3 },
  safetyInput: {
    minHeight: 74,
    borderRadius: 12,
    borderWidth: 1,
    padding: 11,
    fontSize: 13,
    textAlignVertical: 'top',
    marginBottom: 12,
  },
});