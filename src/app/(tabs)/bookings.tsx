import React, { useCallback, useEffect, useMemo, useState } from 'react';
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
  Platform,
} from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { StatusBar } from 'expo-status-bar';
import {
  Calendar,
  Clock,
  MapPin,
  ShieldCheck,
  Sparkles,
  RefreshCw,
  KeyRound,
  CheckCircle2,
  XCircle,
  Navigation,
  Sun,
  Moon,
  Plus,
  AlertCircle,
  AlertTriangle,
  Star,
  X,
  MessageSquare,
  Radio,
  Phone,
  MessageCircle,
} from 'lucide-react-native';
import { useAppSettings } from '../../context/AppSettingsContext';
import { supabase } from '../../lib/supabase';
import { formatUniqueAddress } from '../../lib/location';

type BookingStatus =
  | 'pending'
  | 'accepted'
  | 'on_the_way'
  | 'arrived'
  | 'in_progress'
  | 'completed'
  | 'cancelled'
  | 'declined';

type FilterTab = 'active' | 'past';

interface RitualRef {
  slug: string;
  title_en: string;
  title_hi: string;
  image_url: string | null;
  duration_mins: number;
}

interface PriestRef {
  full_name: string;
  city: string | null;
  experience_years: number | null;
  vedic_qualification: string | null;
  rating: number | null;
  avatar_url: string | null;
}

interface SubmittedReview {
  rating: number;
  tags: string[];
  comment: string | null;
}

interface BookingRow {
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
  priest_live_lat: number | null;
  priest_live_lng: number | null;
  priest_location_updated_at: string | null;
  with_samagri: boolean;
  start_pin: string;
  total_amount: number;
  advance_amount: number;
  balance_amount: number;
  advance_payment_status: 'pending' | 'paid' | 'refunded';
  balance_payment_status: 'pending' | 'paid_online' | 'paid_cash';
  booking_status: BookingStatus;
  is_tracking_active: boolean;
  is_priority_rescue: boolean;
  reschedule_count: number;
  refund_amount: number;
  refund_pct: number;
  refund_status: string;
  cancellation_reason: string | null;
  special_notes: string | null;
  created_at: string;
  ritual: RitualRef | null;
  priest: PriestRef | null;
}

interface DateOption {
  iso: string;
  weekday: string;
  dayNum: string;
  month: string;
  tag?: string;
}

const ACTIVE_STATUSES: BookingStatus[] = [
  'pending',
  'accepted',
  'on_the_way',
  'arrived',
  'in_progress',
];

const ACTIVE_CONTACT_STATUSES: BookingStatus[] = [
  'accepted',
  'on_the_way',
  'arrived',
  'in_progress',
];

const CANCELLABLE_STATUSES: BookingStatus[] = [
  'pending',
  'accepted',
  'on_the_way',
  'arrived',
];

const MUHURAT_SLOTS = [
  {
    time: '06:14 AM - 08:30 AM',
    labelEn: 'Abhijit Muhurat (Auspicious)',
    labelHi: 'अभिजीत मुहूर्त (अति शुभ)',
  },
  {
    time: '09:15 AM - 11:45 AM',
    labelEn: 'Shubh Choghadiya',
    labelHi: 'शुभ चौघड़िया',
  },
  {
    time: '02:30 PM - 05:00 PM',
    labelEn: 'Amrit Muhurat',
    labelHi: 'अमृत मुहूर्त',
  },
];

const DEVOTEE_CANCEL_REASONS = [
  { key: 'Family schedule changed', en: 'Family schedule changed', hi: 'पारिवारिक समय बदल गया' },
  { key: 'Muhurat date changed', en: 'Muhurat date changed', hi: 'मुहूर्त तिथि बदल गई' },
  { key: 'Travel / personal emergency', en: 'Travel / emergency', hi: 'यात्रा / आपात स्थिति' },
  { key: 'Booked by mistake', en: 'Booked by mistake', hi: 'गलती से बुक हुआ' },
];

const DEVOTEE_REVIEW_TAGS = [
  { key: 'Punctual', en: 'Punctual', hi: 'समयनिष्ठ' },
  { key: 'Authentic Vidhi', en: 'Authentic Vidhi', hi: 'शुद्ध वैदिक विधि' },
  { key: 'Complete Samagri', en: 'Complete Samagri', hi: 'संपूर्ण सामग्री' },
  { key: 'Polite & Calm', en: 'Polite & Calm', hi: 'विनम्र स्वभाव' },
  { key: 'Clear Mantras', en: 'Clear Mantras', hi: 'स्पष्ट मंत्रोच्चार' },
];

const STATUS_META: Record<
  BookingStatus,
  { en: string; hi: string; bg: string; text: string }
> = {
  pending: {
    en: 'Finding Verified Acharya',
    hi: 'आचार्य की खोज जारी',
    bg: 'rgba(217, 119, 6, 0.18)',
    text: '#D97706',
  },
  accepted: {
    en: 'Acharya Confirmed',
    hi: 'आचार्य सुनिश्चित',
    bg: 'rgba(22, 163, 74, 0.16)',
    text: '#16A34A',
  },
  on_the_way: {
    en: 'Acharya On The Way',
    hi: 'आचार्य मार्ग में हैं',
    bg: 'rgba(37, 99, 235, 0.16)',
    text: '#2563EB',
  },
  arrived: {
    en: 'Acharya Arrived',
    hi: 'आचार्य पहुँच चुके हैं',
    bg: 'rgba(147, 51, 234, 0.16)',
    text: '#9333EA',
  },
  in_progress: {
    en: 'Puja In Progress',
    hi: 'पूजा प्रगति पर है',
    bg: 'rgba(234, 88, 12, 0.18)',
    text: '#EA580C',
  },
  completed: {
    en: 'Puja Completed',
    hi: 'पूजा संपन्न',
    bg: 'rgba(21, 128, 61, 0.16)',
    text: '#15803D',
  },
  cancelled: {
    en: 'Cancelled',
    hi: 'रद्द की गई',
    bg: 'rgba(220, 38, 38, 0.14)',
    text: '#DC2626',
  },
  declined: {
    en: 'Declined',
    hi: 'अस्वीकृत',
    bg: 'rgba(220, 38, 38, 0.14)',
    text: '#DC2626',
  },
};

function buildNext14Days(isHi: boolean): DateOption[] {
  const list: DateOption[] = [];
  const locale = isHi ? 'hi-IN' : 'en-IN';
  for (let offset = 1; offset <= 14; offset++) {
    const d = new Date();
    d.setDate(d.getDate() + offset);
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    list.push({
      iso: `${yyyy}-${mm}-${dd}`,
      weekday: d.toLocaleDateString(locale, { weekday: 'short' }),
      dayNum: String(d.getDate()),
      month: d.toLocaleDateString(locale, { month: 'short' }),
      tag: offset === 1 ? (isHi ? 'कल' : 'Tomorrow') : undefined,
    });
  }
  return list;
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

function previewRefundTier(booking: BookingRow): {
  pct: number;
  amount: number;
  hoursLeft: number;
  tierEn: string;
  tierHi: string;
} {
  const hoursLeft = getHoursUntilMuhurat(booking.booking_date, booking.time_slot);
  if (booking.booking_status === 'pending' || hoursLeft >= 24) {
    return {
      pct: 100,
      amount: booking.advance_amount,
      hoursLeft,
      tierEn: '100% Advance Refund (Pending or >24h before Muhurat)',
      tierHi: '100% एडवांस रिफंड (पुष्टि से पहले या मुहूर्त से >24 घंटे पहले)',
    };
  }
  if (booking.booking_status === 'accepted' && hoursLeft >= 6) {
    return {
      pct: 50,
      amount: Math.round(booking.advance_amount * 0.5),
      hoursLeft,
      tierEn: '50% Advance Refund (6–24h before Muhurat; 50% covers reserved slot)',
      tierHi: '50% एडवांस रिफंड (मुहूर्त से 6–24 घंटे पहले; शेष आचार्य स्लॉट हेतु)',
    };
  }
  return {
    pct: 0,
    amount: 0,
    hoursLeft,
    tierEn: '0% Refund (<6h before Muhurat or Acharya already en route/arrived)',
    tierHi: '0% रिफंड (6 घंटे से कम समय या आचार्य मार्ग/स्थल पर पहुँच चुके हैं)',
  };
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

function normalizeRelation<T>(val: T | T[] | null | undefined): T | null {
  if (!val) return null;
  return Array.isArray(val) ? val[0] ?? null : val;
}

function normalizePhoneDigits(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (digits.length === 10) return `91${digits}`;
  return digits;
}

function computeEtaInfo(
  pLat: number | null,
  pLng: number | null,
  dLat: number | null,
  dLng: number | null
): { distanceKm: number; etaMins: number } | null {
  if (pLat === null || pLng === null || dLat === null || dLng === null) {
    return null;
  }
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLatRad = toRad(dLat - pLat);
  const dLngRad = toRad(dLng - pLng);
  const a =
    Math.sin(dLatRad / 2) * Math.sin(dLatRad / 2) +
    Math.cos(toRad(pLat)) *
      Math.cos(toRad(dLat)) *
      Math.sin(dLngRad / 2) *
      Math.sin(dLngRad / 2);
  const straightKm = 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  const roadKm = Number((straightKm * 1.3).toFixed(1));
  const etaMins = roadKm < 0.25 ? 2 : Math.max(2, Math.round((roadKm / 22) * 60));
  return { distanceKm: roadKm, etaMins };
}

function getLocationAgeSeconds(iso: string | null): number | null {
  if (!iso) return null;
  return Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
}

function formatAgo(iso: string | null, isHi: boolean): string {
  const diffSec = getLocationAgeSeconds(iso);
  if (diffSec === null) return isHi ? 'अभी अपडेट हुआ' : 'Just updated';
  if (diffSec < 15) return isHi ? 'अभी-अभी' : 'Just now';
  if (diffSec < 60) return isHi ? `${diffSec} सेकंड पहले` : `${diffSec}s ago`;
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return isHi ? `${mins} मिनट पहले` : `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  return isHi ? `${hrs} घंटे पहले` : `${hrs}h ago`;
}

function buildOsmEmbedUrl(lat: number, lng: number): string {
  const delta = 0.008;
  const bbox = `${lng - delta},${lat - delta},${lng + delta},${lat + delta}`;
  return `https://www.openstreetmap.org/export/embed.html?bbox=${encodeURIComponent(
    bbox
  )}&layer=mapnik&marker=${lat},${lng}`;
}

export default function DevoteeBookingsScreen() {
  const router = useRouter();
  const { theme, themeMode, toggleTheme, language } = useAppSettings();
  const isHi = language === 'hi';

  const dateOptions = useMemo(() => buildNext14Days(isHi), [isHi]);

  const [bookings, setBookings] = useState<BookingRow[]>([]);
  const [reviewsByBooking, setReviewsByBooking] = useState<
    Record<string, SubmittedReview>
  >({});
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [activeTab, setActiveTab] = useState<FilterTab>('active');
  const [contactBusyId, setContactBusyId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Refresh "Updated Xs ago" and stale-GPS warnings every 15s
  const [, setClockTick] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setClockTick((n) => n + 1), 15000);
    return () => clearInterval(t);
  }, []);

  // Cancel modal state
  const [cancelTarget, setCancelTarget] = useState<BookingRow | null>(null);
  const [cancelReason, setCancelReason] = useState(DEVOTEE_CANCEL_REASONS[0].key);
  const [cancelling, setCancelling] = useState(false);

  // Free 1-Time Reschedule modal state
  const [rescheduleTarget, setRescheduleTarget] = useState<BookingRow | null>(null);
  const [newDateIso, setNewDateIso] = useState(() => buildNext14Days(false)[1].iso);
  const [newSlotIdx, setNewSlotIdx] = useState(0);
  const [rescheduling, setRescheduling] = useState(false);
  const [rescheduleError, setRescheduleError] = useState<string | null>(null);

  // Devotee Rating & Feedback Modal
  const [reviewTarget, setReviewTarget] = useState<BookingRow | null>(null);
  const [reviewStars, setReviewStars] = useState(5);
  const [reviewTags, setReviewTags] = useState<string[]>([]);
  const [reviewComment, setReviewComment] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);
  const [reviewError, setReviewError] = useState<string | null>(null);

  const fetchBookings = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    setErrorMsg(null);

    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!user) {
        setBookings([]);
        setReviewsByBooking({});
        return;
      }

      const [bookingsRes, feedbackRes] = await Promise.all([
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
            priest_live_lat,
            priest_live_lng,
            priest_location_updated_at,
            with_samagri,
            start_pin,
            total_amount,
            advance_amount,
            balance_amount,
            advance_payment_status,
            balance_payment_status,
            booking_status,
            is_tracking_active,
            is_priority_rescue,
            reschedule_count,
            refund_amount,
            refund_pct,
            refund_status,
            cancellation_reason,
            special_notes,
            created_at,
            ritual:rituals (
              slug,
              title_en,
              title_hi,
              image_url,
              duration_mins
            ),
           priest:priest_profiles!priest_id (
              full_name,
              city,
              experience_years,
              vedic_qualification,
              rating,
              avatar_url
            )
          `
          )
          .eq('devotee_id', user.id)
          .order('created_at', { ascending: false }),
        supabase
          .from('booking_feedback')
          .select('booking_id, rating, tags, comment')
          .eq('devotee_id', user.id)
          .eq('reviewer_role', 'devotee'),
      ]);

      if (bookingsRes.error) throw bookingsRes.error;

      const normalized: BookingRow[] = (bookingsRes.data || []).map((row: any) => ({
        ...row,
        devotee_lat: row.devotee_lat !== null ? Number(row.devotee_lat) : null,
        devotee_lng: row.devotee_lng !== null ? Number(row.devotee_lng) : null,
        priest_live_lat:
          row.priest_live_lat !== null ? Number(row.priest_live_lat) : null,
        priest_live_lng:
          row.priest_live_lng !== null ? Number(row.priest_live_lng) : null,
        is_priority_rescue: Boolean(row.is_priority_rescue),
        reschedule_count: Number(row.reschedule_count || 0),
        refund_amount: Number(row.refund_amount || 0),
        refund_pct: Number(row.refund_pct || 0),
        refund_status: row.refund_status || 'none',
        ritual: normalizeRelation<RitualRef>(row.ritual),
        priest: normalizeRelation<PriestRef>(row.priest),
      }));

      setBookings(normalized);

      const map: Record<string, SubmittedReview> = {};
      if (!feedbackRes.error && feedbackRes.data) {
        for (const f of feedbackRes.data as any[]) {
          map[f.booking_id] = {
            rating: Number(f.rating),
            tags: Array.isArray(f.tags) ? f.tags : [],
            comment: f.comment || null,
          };
        }
      }
      setReviewsByBooking(map);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not load your bookings.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      fetchBookings();
    }, [fetchBookings])
  );

  // Collision-safe Realtime listener
  useEffect(() => {
    let isMounted = true;
    let channel: ReturnType<typeof supabase.channel> | null = null;

    const subscribeRealtime = async () => {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user || !isMounted) return;

      const uniqueTopic = `devotee-bookings-${user.id}-${Date.now()}-${Math.random()
        .toString(36)
        .slice(2, 7)}`;

      channel = supabase
        .channel(uniqueTopic)
        .on(
          'postgres_changes',
          {
            event: '*',
            schema: 'public',
            table: 'bookings',
            filter: `devotee_id=eq.${user.id}`,
          },
          () => {
            fetchBookings();
          }
        )
        .subscribe();
    };

    subscribeRealtime();

    return () => {
      isMounted = false;
      if (channel) {
        supabase.removeChannel(channel);
      }
    };
  }, [fetchBookings]);

  // Privacy-protected active-only Call / WhatsApp to Assigned Acharya
  const handleContactPriest = async (
    booking: BookingRow,
    mode: 'call' | 'whatsapp'
  ) => {
    setErrorMsg(null);
    setContactBusyId(`${booking.id}-${mode}`);
    try {
      const { data, error } = await supabase.rpc('get_active_booking_contact', {
        p_booking_id: booking.id,
      });
      if (error) throw error;

      const rawPhone = String(data?.phone || '').trim();
      const digits = normalizePhoneDigits(rawPhone);
      if (!digits) {
        setErrorMsg(
          isHi
            ? 'आचार्य जी का फ़ोन नंबर उपलब्ध नहीं है।'
            : 'Acharya phone number is not available on this booking.'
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
          ? `प्रणाम आचार्य जी! मेरी ${ritualName} (${formatBookingDate(booking.booking_date)}, ${booking.time_slot}) की बुकिंग के संदर्भ में संदेश है।`
          : `Pranam Acharya ji! Reaching out regarding my ${ritualName} booking on ${formatBookingDate(booking.booking_date)} (${booking.time_slot}).`;
        await Linking.openURL(
          `https://wa.me/${digits}?text=${encodeURIComponent(msg)}`
        );
      }
    } catch (err: any) {
      setErrorMsg(
        err?.message ||
          'Could not open Acharya contact. Available on active bookings only.'
      );
    } finally {
      setContactBusyId(null);
    }
  };

  const openCancelModal = (booking: BookingRow) => {
    setErrorMsg(null);
    setSuccessMsg(null);
    setCancelReason(DEVOTEE_CANCEL_REASONS[0].key);
    setCancelTarget(booking);
  };

  const handleConfirmCancel = async () => {
    if (!cancelTarget) return;
    setCancelling(true);
    setErrorMsg(null);

    try {
      const { data, error } = await supabase.rpc('devotee_cancel_booking', {
        p_booking_id: cancelTarget.id,
        p_reason: cancelReason,
      });

      if (error) throw error;

      const pct = Number(data?.refund_pct ?? 0);
      const amt = Number(data?.refund_amount ?? 0);

      setCancelTarget(null);
      setSuccessMsg(
        pct > 0
          ? isHi
            ? `बुकिंग रद्द हुई। एडवांस रिफंड पात्रता: ${pct}% (₹${amt.toLocaleString('en-IN')})।`
            : `Booking cancelled. Advance refund eligibility: ${pct}% (₹${amt.toLocaleString('en-IN')}).`
          : isHi
          ? 'बुकिंग रद्द हुई। अंतिम समय के कारण एडवांस रिफंड लागू नहीं है।'
          : 'Booking cancelled. No advance refund applies due to late cancellation window.'
      );
      await fetchBookings();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to cancel booking.');
      setCancelTarget(null);
    } finally {
      setCancelling(false);
    }
  };

  const openRescheduleModal = (booking: BookingRow) => {
    setRescheduleError(null);
    setSuccessMsg(null);
    const fallbackDate =
      dateOptions.find((d) => d.iso !== booking.booking_date)?.iso ||
      dateOptions[0].iso;
    setNewDateIso(fallbackDate);
    const slotIndex = MUHURAT_SLOTS.findIndex((s) => s.time === booking.time_slot);
    setNewSlotIdx(slotIndex >= 0 ? slotIndex : 0);
    setRescheduleTarget(booking);
  };

  const handleConfirmReschedule = async () => {
    if (!rescheduleTarget) return;
    setRescheduleError(null);
    setRescheduling(true);

    try {
      const { error } = await supabase.rpc('devotee_reschedule_booking', {
        p_booking_id: rescheduleTarget.id,
        p_new_date: newDateIso,
        p_new_slot: MUHURAT_SLOTS[newSlotIdx].time,
      });

      if (error) throw error;

      setRescheduleTarget(null);
      setSuccessMsg(
        isHi
          ? `आपकी पूजा निशुल्क नई तिथि (${formatBookingDate(newDateIso)}) पर पुनर्निर्धारित हो गई!`
          : `Puja rescheduled for free to ${formatBookingDate(newDateIso)}! Your 20% advance remains safe.`
      );
      await fetchBookings();
    } catch (err: any) {
      setRescheduleError(err?.message || 'Could not reschedule booking.');
    } finally {
      setRescheduling(false);
    }
  };

  const openLiveMapRoute = (booking: BookingRow) => {
    if (booking.priest_live_lat !== null && booking.priest_live_lng !== null) {
      const dest =
        booking.devotee_lat !== null && booking.devotee_lng !== null
          ? `${booking.devotee_lat},${booking.devotee_lng}`
          : encodeURIComponent(formatUniqueAddress(booking.address, booking.city));
      const url = `https://www.google.com/maps/dir/?api=1&origin=${booking.priest_live_lat},${booking.priest_live_lng}&destination=${dest}&travelmode=driving`;
      Linking.openURL(url).catch(() => {});
    } else if (booking.devotee_lat !== null && booking.devotee_lng !== null) {
      const url = `https://www.google.com/maps/search/?api=1&query=${booking.devotee_lat},${booking.devotee_lng}`;
      Linking.openURL(url).catch(() => {});
    }
  };

  const openReviewModal = (booking: BookingRow) => {
    setReviewError(null);
    setReviewStars(5);
    setReviewTags([]);
    setReviewComment('');
    setReviewTarget(booking);
  };

  const toggleReviewTag = (tag: string) => {
    setReviewTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]
    );
  };

  const handleSubmitReview = async () => {
    if (!reviewTarget || !reviewTarget.priest_id) return;
    setReviewError(null);
    setSubmittingReview(true);

    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) throw new Error('Please sign in first.');

      const { error } = await supabase.from('booking_feedback').insert({
        booking_id: reviewTarget.id,
        devotee_id: user.id,
        priest_id: reviewTarget.priest_id,
        reviewer_role: 'devotee',
        rating: reviewStars,
        tags: reviewTags,
        comment: reviewComment.trim() || null,
      });

      if (error) throw error;

      setReviewTarget(null);
      setSuccessMsg(
        isHi
          ? 'आपकी रेटिंग और प्रतिक्रिया सहेजी गई! धन्यवाद।'
          : 'Thank you! Your rating and feedback for Acharya ji have been saved.'
      );
      await fetchBookings();
    } catch (err: any) {
      setReviewError(err?.message || 'Could not submit feedback.');
    } finally {
      setSubmittingReview(false);
    }
  };

  const activeBookings = bookings.filter((b) =>
    ACTIVE_STATUSES.includes(b.booking_status)
  );
  const pastBookings = bookings.filter(
    (b) => !ACTIVE_STATUSES.includes(b.booking_status)
  );
  const visibleBookings = activeTab === 'active' ? activeBookings : pastBookings;

  const cancelPreview = cancelTarget ? previewRefundTier(cancelTarget) : null;
  const canSwitchToReschedule =
    cancelTarget &&
    (cancelTarget.booking_status === 'pending' ||
      cancelTarget.booking_status === 'accepted') &&
    cancelTarget.reschedule_count < 1 &&
    (cancelPreview?.hoursLeft ?? 0) >= 24;

  return (
    <LinearGradient colors={theme.bgGradient} style={styles.container}>
      <StatusBar style={theme.statusBarStyle} />
      <SafeAreaView style={styles.safeArea} edges={['top']}>
        {/* Header */}
        <View
          style={[
            styles.headerOuter,
            { backgroundColor: theme.bg, borderBottomColor: theme.border },
          ]}
        >
          <View style={styles.headerInner}>
            <View>
              <Text style={[styles.headerTitle, { color: theme.text }]}>
                {isHi ? 'मेरी पूजा बुकिंग' : 'My Bookings'}
              </Text>
              <Text style={[styles.headerSub, { color: theme.textMuted }]}>
                {isHi
                  ? 'लाइव ट्रैकिंग, रिशेड्यूल, पिन व रेटिंग'
                  : 'Live tracking, reschedule, PIN & ratings'}
              </Text>
            </View>

            <View style={styles.headerActions}>
              <TouchableOpacity
                onPress={() => fetchBookings(true)}
                style={[
                  styles.iconBtn,
                  { backgroundColor: theme.surface, borderColor: theme.border },
                ]}
              >
                <RefreshCw size={17} color={theme.primary} />
              </TouchableOpacity>
              <TouchableOpacity
                onPress={toggleTheme}
                style={[
                  styles.iconBtn,
                  { backgroundColor: theme.surface, borderColor: theme.border },
                ]}
              >
                {themeMode === 'light' ? (
                  <Moon size={17} color={theme.primary} />
                ) : (
                  <Sun size={17} color={theme.primary} />
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>

        <ScrollView
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => fetchBookings(true)}
              tintColor={theme.primary}
            />
          }
        >
          {/* Active vs Past Switch */}
          <View
            style={[
              styles.segmentWrap,
              { backgroundColor: theme.surface, borderColor: theme.border },
            ]}
          >
            <TouchableOpacity
              onPress={() => setActiveTab('active')}
              style={[
                styles.segmentBtn,
                activeTab === 'active' && { backgroundColor: theme.primary },
              ]}
            >
              <Text
                style={[
                  styles.segmentText,
                  {
                    color:
                      activeTab === 'active' ? theme.onPrimary : theme.textSecondary,
                  },
                ]}
              >
                {isHi ? 'सक्रिय' : 'Active'} ({activeBookings.length})
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() => setActiveTab('past')}
              style={[
                styles.segmentBtn,
                activeTab === 'past' && { backgroundColor: theme.primary },
              ]}
            >
              <Text
                style={[
                  styles.segmentText,
                  {
                    color:
                      activeTab === 'past' ? theme.onPrimary : theme.textSecondary,
                  },
                ]}
              >
                {isHi ? 'पूर्व बुकिंग' : 'Past'} ({pastBookings.length})
              </Text>
            </TouchableOpacity>
          </View>

          {errorMsg && (
            <View
              style={[
                styles.alertBox,
                { borderColor: theme.error, backgroundColor: theme.surface },
              ]}
            >
              <AlertCircle size={16} color={theme.error} />
              <Text style={[styles.alertText, { color: theme.error }]}>
                {errorMsg}
              </Text>
            </View>
          )}

          {successMsg && (
            <View
              style={[
                styles.alertBox,
                { borderColor: theme.success, backgroundColor: theme.surface },
              ]}
            >
              <CheckCircle2 size={16} color={theme.success} />
              <Text style={[styles.alertText, { color: theme.success }]}>
                {successMsg}
              </Text>
            </View>
          )}

          {loading ? (
            <View style={styles.centerBlock}>
              <ActivityIndicator size="large" color={theme.primary} />
            </View>
          ) : visibleBookings.length === 0 ? (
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
                <Sparkles size={26} color={theme.primary} />
              </View>
              <Text style={[styles.emptyTitle, { color: theme.text }]}>
                {activeTab === 'active'
                  ? isHi
                    ? 'अभी कोई सक्रिय बुकिंग नहीं है'
                    : 'No Active Bookings Yet'
                  : isHi
                  ? 'कोई पिछली बुकिंग नहीं मिली'
                  : 'No Past Bookings'}
              </Text>
              <Text style={[styles.emptyDesc, { color: theme.textSecondary }]}>
                {activeTab === 'active'
                  ? isHi
                    ? 'अपने घर पर सत्यापित वैदिक आचार्य द्वारा पवित्र पूजा बुक करें।'
                    : 'Book a verified Vedic Acharya for your next auspicious home puja or sanskar.'
                  : isHi
                  ? 'संपन्न या रद्द की गई पूजाएँ यहाँ दिखाई देंगी।'
                  : 'Completed or cancelled pujas will appear here.'}
              </Text>
              {activeTab === 'active' && (
                <TouchableOpacity
                  onPress={() => router.push('/(tabs)/home')}
                  style={[styles.exploreBtn, { backgroundColor: theme.primary }]}
                >
                  <Plus size={16} color={theme.onPrimary} />
                  <Text style={[styles.exploreBtnText, { color: theme.onPrimary }]}>
                    {isHi ? 'पूजा खोजें' : 'Explore Rituals'}
                  </Text>
                </TouchableOpacity>
              )}
            </View>
          ) : (
            visibleBookings.map((booking) => {
              const statusInfo =
                STATUS_META[booking.booking_status] || STATUS_META.pending;
              const canCancel = CANCELLABLE_STATUSES.includes(
                booking.booking_status
              );
              const canContactPriest =
                Boolean(booking.priest) &&
                ACTIVE_CONTACT_STATUSES.includes(booking.booking_status);
              const hoursLeft = getHoursUntilMuhurat(
                booking.booking_date,
                booking.time_slot
              );
              const canReschedule =
                (booking.booking_status === 'pending' ||
                  booking.booking_status === 'accepted') &&
                booking.reschedule_count < 1 &&
                hoursLeft >= 24;

              const showPin =
                booking.booking_status === 'pending' ||
                booking.booking_status === 'accepted' ||
                booking.booking_status === 'on_the_way' ||
                booking.booking_status === 'arrived';

              const isEnRoute = booking.booking_status === 'on_the_way';
              const gpsAgeSec = getLocationAgeSeconds(
                booking.priest_location_updated_at
              );
              const isGpsStale = isEnRoute && gpsAgeSec !== null && gpsAgeSec > 120;

              const eta = computeEtaInfo(
                booking.priest_live_lat,
                booking.priest_live_lng,
                booking.devotee_lat,
                booking.devotee_lng
              );
              const submittedReview = reviewsByBooking[booking.id];

              return (
                <View
                  key={booking.id}
                  style={[
                    styles.bookingCard,
                    { backgroundColor: theme.surface, borderColor: theme.border },
                  ]}
                >
                  {/* Top Row */}
                  <View style={styles.cardTopRow}>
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

                    <View style={styles.cardTitleCol}>
                      <View
                        style={[
                          styles.statusBadge,
                          { backgroundColor: statusInfo.bg },
                        ]}
                      >
                        <Text
                          style={[styles.statusBadgeText, { color: statusInfo.text }]}
                        >
                          {booking.booking_status === 'pending' &&
                          booking.is_priority_rescue
                            ? isHi
                              ? 'वरिष्ठ आचार्य पुनर्आवंटन (प्राथमिकता)'
                              : 'Assigning Senior Backup Acharya'
                            : isHi
                            ? statusInfo.hi
                            : statusInfo.en}
                        </Text>
                      </View>

                      <Text
                        numberOfLines={1}
                        style={[styles.ritualTitle, { color: theme.text }]}
                      >
                        {booking.ritual
                          ? isHi
                            ? booking.ritual.title_hi
                            : booking.ritual.title_en
                          : isHi
                          ? 'वैदिक पूजा'
                          : 'Vedic Puja'}
                      </Text>

                      <Text
                        style={[styles.samagriTag, { color: theme.textSecondary }]}
                      >
                        {booking.with_samagri
                          ? isHi
                            ? 'सामग्री सहित'
                            : 'With Samagri Kit'
                          : isHi
                          ? 'केवल पूजा (बिना सामग्री)'
                          : 'Puja Only (No Samagri)'}
                        {booking.reschedule_count > 0
                          ? isHi
                            ? ' • पुनर्निर्धारित'
                            : ' • Rescheduled'
                          : ''}
                      </Text>
                    </View>
                  </View>

                  {/* Calm Priority Rescue Notice if a Priest had an emergency */}
                  {booking.booking_status === 'pending' &&
                    booking.is_priority_rescue && (
                      <View
                        style={[
                          styles.rescueBanner,
                          {
                            backgroundColor: theme.primaryContainer,
                            borderColor: theme.primary,
                          },
                        ]}
                      >
                        <ShieldCheck size={16} color={theme.primary} />
                        <Text
                          style={[
                            styles.rescueBannerText,
                            { color: theme.onPrimaryContainer },
                          ]}
                        >
                          {isHi
                            ? 'आपका मुहूर्त और 20% एडवांस सुरक्षित है। हमारे निकटतम वरिष्ठ सत्यापित आचार्य को प्राथमिकता पर सूचित किया गया है।'
                            : 'Your Muhurat & 20% advance are fully protected. Nearby senior verified Acharyas have been alerted on priority.'}
                        </Text>
                      </View>
                    )}

                  {/* LIVE PRIEST TRACKING & ETA CARD (When On The Way) */}
                  {isEnRoute && (
                    <View
                      style={[
                        styles.liveTrackCard,
                        {
                          backgroundColor: theme.surfaceSubtle,
                          borderColor: isGpsStale ? '#D97706' : '#2563EB',
                        },
                      ]}
                    >
                      <View style={styles.liveTrackHeader}>
                        <View style={styles.liveDotWrap}>
                          <Radio
                            size={14}
                            color={isGpsStale ? '#D97706' : '#2563EB'}
                          />
                          <Text
                            style={[
                              styles.liveTrackTitle,
                              { color: isGpsStale ? '#D97706' : '#2563EB' },
                            ]}
                          >
                            {isGpsStale
                              ? isHi
                                ? 'GPS सिग्नल रुका हुआ है'
                                : 'GPS SIGNAL PAUSED'
                              : isHi
                              ? 'लाइव आचार्य ट्रैकिंग'
                              : 'LIVE ACHARYA TRACKING'}
                          </Text>
                        </View>
                        <Text style={[styles.updatedAgo, { color: theme.textMuted }]}>
                          {formatAgo(booking.priest_location_updated_at, isHi)}
                        </Text>
                      </View>

                      {isGpsStale && (
                        <View style={styles.staleWarnRow}>
                          <AlertTriangle size={13} color="#D97706" />
                          <Text style={styles.staleWarnText}>
                            {isHi
                              ? 'आचार्य का GPS पिछले 2+ मिनट से अपडेट नहीं हुआ है।'
                              : 'Acharya GPS has not refreshed in 2+ mins. ETA may shift.'}
                          </Text>
                        </View>
                      )}

                      <View style={styles.etaRow}>
                        <View style={{ flex: 1 }}>
                          <Text style={[styles.etaBig, { color: theme.text }]}>
                            {eta
                              ? eta.distanceKm < 0.25
                                ? isHi
                                  ? '2 मिनट में पहुँच रहे हैं'
                                  : 'Arriving in ~2 mins'
                                : isHi
                                ? `लगभग ${eta.etaMins} मिनट में आगमन`
                                : `Arriving in ~${eta.etaMins} mins`
                              : isHi
                              ? 'आचार्य जी आपके पते की ओर आ रहे हैं'
                              : 'Acharya is heading to your location'}
                          </Text>
                          <Text
                            style={[styles.etaSub, { color: theme.textSecondary }]}
                          >
                            {eta
                              ? isHi
                                ? `अनुमानित दूरी: ${eta.distanceKm} किमी • लाइव GPS सक्रिय`
                                : `Est. distance: ${eta.distanceKm} km away • Live GPS active`
                              : booking.priest_live_lat !== null
                              ? isHi
                                ? `आचार्य लाइव GPS: ${booking.priest_live_lat.toFixed(4)}, ${booking.priest_live_lng?.toFixed(4)}`
                                : `Live GPS: ${booking.priest_live_lat.toFixed(4)}, ${booking.priest_live_lng?.toFixed(4)}`
                              : isHi
                              ? 'GPS सिग्नल जुड़ते ही अनुमानित समय दिखेगा'
                              : 'Live ETA appears as soon as GPS coordinates sync'}
                          </Text>
                        </View>
                      </View>

                      {Platform.OS === 'web' &&
                        booking.priest_live_lat !== null &&
                        booking.priest_live_lng !== null && (
                          <View style={styles.mapEmbedWrap}>
                            {React.createElement('iframe' as any, {
                              src: buildOsmEmbedUrl(
                                booking.priest_live_lat,
                                booking.priest_live_lng
                              ),
                              title: 'Live Acharya Map',
                              style: {
                                width: '100%',
                                height: 155,
                                border: 0,
                                borderRadius: 10,
                              },
                              loading: 'lazy',
                            })}
                          </View>
                        )}

                      {(booking.priest_live_lat !== null ||
                        booking.devotee_lat !== null) && (
                        <TouchableOpacity
                          onPress={() => openLiveMapRoute(booking)}
                          style={styles.trackMapBtn}
                        >
                          <Navigation size={14} color="#FFF" />
                          <Text style={styles.trackMapBtnText}>
                            {isHi
                              ? 'Google Maps पर लाइव रास्ता देखें'
                              : 'Track Live Route in Google Maps'}
                          </Text>
                        </TouchableOpacity>
                      )}
                    </View>
                  )}

                  {/* Schedule & Address */}
                  <View
                    style={[
                      styles.infoSection,
                      {
                        backgroundColor: theme.surfaceSubtle,
                        borderColor: theme.border,
                      },
                    ]}
                  >
                    <View style={styles.infoLine}>
                      <Calendar size={14} color={theme.primary} />
                      <Text style={[styles.infoText, { color: theme.text }]}>
                        {formatBookingDate(booking.booking_date)}
                      </Text>
                      <Clock size={14} color={theme.primary} style={{ marginLeft: 8 }} />
                      <Text
                        numberOfLines={1}
                        style={[styles.infoText, { color: theme.text, flex: 1 }]}
                      >
                        {booking.time_slot}
                      </Text>
                    </View>

                    <View style={[styles.infoLine, { marginTop: 6 }]}>
                      <MapPin size={14} color={theme.primary} />
                      <Text
                        numberOfLines={2}
                        style={[
                          styles.infoText,
                          { color: theme.textSecondary, flex: 1 },
                        ]}
                      >
                        {formatUniqueAddress(booking.address, booking.city)}
                        {booking.landmark ? ` (${booking.landmark})` : ''}
                      </Text>
                    </View>

                    {booking.special_notes ? (
                      <Text
                        numberOfLines={2}
                        style={[styles.notesLine, { color: theme.textMuted }]}
                      >
                        {booking.special_notes}
                      </Text>
                    ) : null}
                  </View>

                  {/* Assigned Acharya Banner */}
                  {booking.priest && (
                    <View
                      style={[
                        styles.priestBanner,
                        {
                          backgroundColor: theme.primaryContainer,
                          borderColor: theme.primary,
                        },
                      ]}
                    >
                      <View
                        style={[
                          styles.priestBannerAvatar,
                          {
                            backgroundColor: theme.surface,
                            borderColor: theme.primary,
                          },
                        ]}
                      >
                        {booking.priest.avatar_url ? (
                          <Image
                            source={{ uri: booking.priest.avatar_url }}
                            style={styles.priestBannerAvatarImg}
                            resizeMode="cover"
                          />
                        ) : (
                          <ShieldCheck size={18} color={theme.primary} />
                        )}
                      </View>
                      <View style={{ flex: 1 }}>
                        <View style={styles.priestBannerNameRow}>
                          <Text
                            numberOfLines={1}
                            style={[
                              styles.priestBannerName,
                              { color: theme.onPrimaryContainer, flexShrink: 1 },
                            ]}
                          >
                            {booking.priest.full_name}
                          </Text>
                          <ShieldCheck size={14} color={theme.primary} />
                        </View>
                        <Text
                          style={[
                            styles.priestBannerMeta,
                            { color: theme.onPrimaryContainer },
                          ]}
                        >
                          {booking.priest.vedic_qualification || 'Verified Acharya'}
                          {booking.priest.experience_years
                            ? ` • ${booking.priest.experience_years} ${
                                isHi ? 'वर्ष अनुभव' : 'yrs exp'
                              }`
                            : ''}
                          {booking.priest.rating
                            ? ` • ★ ${Number(booking.priest.rating).toFixed(1)}`
                            : ''}
                        </Text>
                      </View>
                      {booking.is_tracking_active && (
                        <View style={styles.liveTrackPill}>
                          <Navigation size={11} color="#FFF" />
                          <Text style={styles.liveTrackText}>LIVE</Text>
                        </View>
                      )}
                    </View>
                  )}

                  {/* Privacy-Protected Active-Only Call & WhatsApp Acharya */}
                  {canContactPriest && (
                    <View style={styles.contactRow}>
                      <TouchableOpacity
                        onPress={() => handleContactPriest(booking, 'call')}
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
                              style={[styles.contactBtnText, { color: theme.text }]}
                            >
                              {isHi ? 'आचार्य जी को कॉल करें' : 'Call Acharya'}
                            </Text>
                          </>
                        )}
                      </TouchableOpacity>

                      <TouchableOpacity
                        onPress={() => handleContactPriest(booking, 'whatsapp')}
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
                              style={[styles.contactBtnText, { color: '#16A34A' }]}
                            >
                              WhatsApp
                            </Text>
                          </>
                        )}
                      </TouchableOpacity>
                    </View>
                  )}

                  {/* 4-Digit Arrival Start PIN Box */}
                  {showPin && (
                    <View
                      style={[
                        styles.pinStrip,
                        {
                          backgroundColor: theme.surfaceSubtle,
                          borderColor: theme.primary,
                        },
                      ]}
                    >
                      <View style={styles.pinStripLeft}>
                        <KeyRound size={16} color={theme.primary} />
                        <View>
                          <Text style={[styles.pinStripLabel, { color: theme.text }]}>
                            {isHi ? 'पूजा प्रारंभ पिन (Start PIN)' : 'Puja Start PIN'}
                          </Text>
                          <Text
                            style={[styles.pinStripHint, { color: theme.textMuted }]}
                          >
                            {isHi
                              ? 'आचार्य के आने पर यह पिन साझा करें'
                              : 'Share with Acharya upon arrival'}
                          </Text>
                        </View>
                      </View>
                      <Text style={[styles.pinStripCode, { color: theme.primary }]}>
                        {booking.start_pin}
                      </Text>
                    </View>
                  )}

                  {/* 20/80 Payment Summary */}
                  <View
                    style={[styles.paymentRow, { borderTopColor: theme.border }]}
                  >
                    <View style={styles.paymentCol}>
                      <Text style={[styles.payLabel, { color: theme.textMuted }]}>
                        {isHi ? 'कुल दक्षिणा' : 'Total'}
                      </Text>
                      <Text style={[styles.payVal, { color: theme.text }]}>
                        ₹{booking.total_amount.toLocaleString('en-IN')}
                      </Text>
                    </View>

                    <View style={styles.paymentCol}>
                      <Text style={[styles.payLabel, { color: theme.textMuted }]}>
                        {isHi ? '20% एडवांस (Escrow)' : '20% Escrow'}
                      </Text>
                      <Text
                        style={[
                          styles.payVal,
                          {
                            color:
                              booking.advance_payment_status === 'paid'
                                ? theme.success
                                : theme.primary,
                          },
                        ]}
                      >
                        ₹{booking.advance_amount.toLocaleString('en-IN')} •{' '}
                        {booking.advance_payment_status}
                      </Text>
                    </View>

                    <View style={[styles.paymentCol, { alignItems: 'flex-end' }]}>
                      <Text style={[styles.payLabel, { color: theme.textMuted }]}>
                        {isHi ? '80% शेष' : '80% Balance'}
                      </Text>
                      <Text style={[styles.payVal, { color: theme.text }]}>
                        ₹{booking.balance_amount.toLocaleString('en-IN')}
                      </Text>
                    </View>
                  </View>

                  {/* Flexible Reschedule & Cancel Actions */}
                  {(canReschedule || canCancel) && (
                    <View style={styles.actionRow}>
                      {canReschedule && (
                        <TouchableOpacity
                          onPress={() => openRescheduleModal(booking)}
                          style={[
                            styles.rescheduleBtn,
                            {
                              backgroundColor: theme.primaryContainer,
                              borderColor: theme.primary,
                            },
                          ]}
                        >
                          <Calendar size={14} color={theme.primary} />
                          <Text
                            style={[
                              styles.rescheduleBtnText,
                              { color: theme.onPrimaryContainer },
                            ]}
                          >
                            {isHi ? 'निशुल्क तिथि बदलें' : 'Free Reschedule'}
                          </Text>
                        </TouchableOpacity>
                      )}

                      {canCancel && (
                        <TouchableOpacity
                          onPress={() => openCancelModal(booking)}
                          style={[styles.cancelBtn, { borderColor: theme.border }]}
                        >
                          <XCircle size={14} color={theme.error} />
                          <Text
                            style={[styles.cancelBtnText, { color: theme.error }]}
                          >
                            {isHi ? 'रद्द करें' : 'Cancel'}
                          </Text>
                        </TouchableOpacity>
                      )}
                    </View>
                  )}

                  {/* Cancelled Refund Summary */}
                  {booking.booking_status === 'cancelled' && (
                    <View
                      style={[
                        styles.cancelledRefundBox,
                        {
                          backgroundColor: theme.surfaceSubtle,
                          borderColor: theme.border,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.cancelledRefundTitle,
                          { color: theme.textSecondary },
                        ]}
                      >
                        {booking.refund_pct > 0
                          ? isHi
                            ? `एडवांस रिफंड: ${booking.refund_pct}% (₹${booking.refund_amount.toLocaleString('en-IN')})`
                            : `Advance Refund Tier: ${booking.refund_pct}% (₹${booking.refund_amount.toLocaleString('en-IN')})`
                          : isHi
                          ? 'रद्द की गई • रिफंड लागू नहीं (0%)'
                          : 'Cancelled • No advance refund applicable (0%)'}
                      </Text>
                      {booking.cancellation_reason ? (
                        <Text
                          style={[styles.cancelledReason, { color: theme.textMuted }]}
                        >
                          {isHi ? 'कारण: ' : 'Reason: '}
                          {booking.cancellation_reason}
                        </Text>
                      ) : null}
                    </View>
                  )}

                  {/* Post-Puja Devotee Rating & Feedback Section */}
                  {booking.booking_status === 'completed' && (
                    <View
                      style={[
                        styles.feedbackFooter,
                        { borderTopColor: theme.border },
                      ]}
                    >
                      <View style={styles.completedNote}>
                        <CheckCircle2 size={15} color={theme.success} />
                        <Text
                          style={[
                            styles.completedNoteText,
                            { color: theme.success },
                          ]}
                        >
                          {isHi
                            ? 'अनुष्ठान सफलतापूर्वक पूर्ण हुआ'
                            : 'Ritual completed successfully'}
                        </Text>
                      </View>

                      {submittedReview ? (
                        <View
                          style={[
                            styles.reviewSubmittedBox,
                            {
                              backgroundColor: theme.surfaceSubtle,
                              borderColor: theme.border,
                            },
                          ]}
                        >
                          <View style={styles.reviewSubmittedTop}>
                            <Text
                              style={[
                                styles.reviewSubmittedLabel,
                                { color: theme.text },
                              ]}
                            >
                              {isHi ? 'आपकी रेटिंग:' : 'Your Rating:'}
                            </Text>
                            <View style={styles.starInline}>
                              {[1, 2, 3, 4, 5].map((s) => (
                                <Star
                                  key={s}
                                  size={14}
                                  color={theme.secondary}
                                  fill={
                                    s <= submittedReview.rating
                                      ? theme.secondary
                                      : 'transparent'
                                  }
                                />
                              ))}
                            </View>
                          </View>
                          {submittedReview.comment ? (
                            <Text
                              style={[
                                styles.reviewSubmittedComment,
                                { color: theme.textSecondary },
                              ]}
                            >
                              “{submittedReview.comment}”
                            </Text>
                          ) : null}
                        </View>
                      ) : booking.priest_id ? (
                        <TouchableOpacity
                          onPress={() => openReviewModal(booking)}
                          style={[
                            styles.rateBtn,
                            { backgroundColor: theme.primary },
                          ]}
                        >
                          <Star
                            size={15}
                            color={theme.onPrimary}
                            fill={theme.onPrimary}
                          />
                          <Text
                            style={[
                              styles.rateBtnText,
                              { color: theme.onPrimary },
                            ]}
                          >
                            {isHi
                              ? 'आचार्य जी को रेटिंग व फीडबैक दें'
                              : 'Rate Acharya & Share Feedback'}
                          </Text>
                        </TouchableOpacity>
                      ) : null}

                      {booking.priest_id && booking.ritual?.slug ? (
                        <TouchableOpacity
                          onPress={() =>
                            router.push({
                              pathname: '/ritual/[id]',
                              params: {
                                id: booking.ritual!.slug,
                                preferred_priest_id: booking.priest_id!,
                              },
                            } as any)
                          }
                          style={[
                            styles.rebookBtn,
                            {
                              borderColor: theme.borderActive,
                              backgroundColor: theme.primaryContainer,
                            },
                          ]}
                        >
                          <RefreshCw size={14} color={theme.onPrimaryContainer} />
                          <Text
                            style={[
                              styles.rebookBtnText,
                              { color: theme.onPrimaryContainer },
                            ]}
                          >
                            {isHi
                              ? 'पंडित जी को फिर से बुक करें'
                              : 'Book Pandit ji Again'}
                          </Text>
                        </TouchableOpacity>
                      ) : null}
                    </View>
                  )}
                </View>
              );
            })
          )}
        </ScrollView>
      </SafeAreaView>

      {/* Cancel Modal with Live Refund Tier Preview */}
      <Modal
        visible={!!cancelTarget}
        transparent
        animationType="fade"
        onRequestClose={() => { if (!cancelling) setCancelTarget(null); }}
      >
        <Pressable
          style={styles.modalBackdrop}
          onPress={() => !cancelling && setCancelTarget(null)}
        >
          <Pressable
            onPress={() => {}}
            style={[
              styles.modalCard,
              { backgroundColor: theme.surface, borderColor: theme.border },
            ]}
          >
            <View style={styles.modalHeaderRow}>
              <Text style={[styles.modalTitle, { color: theme.text, marginBottom: 0 }]}>
                {isHi ? 'बुकिंग रद्द करें?' : 'Cancel Puja Booking?'}
              </Text>
              <TouchableOpacity
                onPress={() => !cancelling && setCancelTarget(null)}
              >
                <X size={20} color={theme.textMuted} />
              </TouchableOpacity>
            </View>

            {cancelPreview && (
              <View
                style={[
                  styles.refundTierCard,
                  {
                    backgroundColor:
                      cancelPreview.pct === 100
                        ? 'rgba(22, 163, 74, 0.12)'
                        : cancelPreview.pct === 50
                        ? 'rgba(217, 119, 6, 0.14)'
                        : 'rgba(220, 38, 38, 0.12)',
                    borderColor:
                      cancelPreview.pct === 100
                        ? '#16A34A'
                        : cancelPreview.pct === 50
                        ? '#D97706'
                        : '#DC2626',
                  },
                ]}
              >
                <Text
                  style={[
                    styles.refundTierAmt,
                    {
                      color:
                        cancelPreview.pct === 100
                          ? '#16A34A'
                          : cancelPreview.pct === 50
                          ? '#D97706'
                          : '#DC2626',
                    },
                  ]}
                >
                  {isHi
                    ? `रिफंड: ${cancelPreview.pct}% (₹${cancelPreview.amount.toLocaleString('en-IN')})`
                    : `Refund: ${cancelPreview.pct}% of Advance (₹${cancelPreview.amount.toLocaleString('en-IN')})`}
                </Text>
                <Text style={[styles.refundTierDesc, { color: theme.textSecondary }]}>
                  {isHi ? cancelPreview.tierHi : cancelPreview.tierEn}
                </Text>
              </View>
            )}

            <Text style={[styles.fieldLabel, { color: theme.textSecondary }]}>
              {isHi ? 'रद्द करने का कारण चुनें:' : 'Select reason:'}
            </Text>
            <View style={styles.tagWrap}>
              {DEVOTEE_CANCEL_REASONS.map((r) => {
                const active = cancelReason === r.key;
                return (
                  <TouchableOpacity
                    key={r.key}
                    onPress={() => setCancelReason(r.key)}
                    style={[
                      styles.tagChip,
                      active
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
                    <Text
                      style={[
                        styles.tagChipText,
                        { color: active ? theme.onPrimary : theme.text },
                      ]}
                    >
                      {isHi ? r.hi : r.en}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            {canSwitchToReschedule && cancelTarget && (
              <TouchableOpacity
                onPress={() => {
                  const target = cancelTarget;
                  setCancelTarget(null);
                  openRescheduleModal(target);
                }}
                style={[
                  styles.switchRescheduleBtn,
                  {
                    backgroundColor: theme.primaryContainer,
                    borderColor: theme.primary,
                  },
                ]}
              >
                <Calendar size={15} color={theme.primary} />
                <Text
                  style={[
                    styles.switchRescheduleText,
                    { color: theme.onPrimaryContainer },
                  ]}
                >
                  {isHi
                    ? 'इसके बजाय निशुल्क तिथि बदलें (Free Reschedule)'
                    : 'Reschedule Date for Free Instead'}
                </Text>
              </TouchableOpacity>
            )}

            <View style={styles.modalBtnRow}>
              <TouchableOpacity
                onPress={() => setCancelTarget(null)}
                disabled={cancelling}
                style={[styles.modalSecondaryBtn, { borderColor: theme.border }]}
              >
                <Text style={{ color: theme.text, fontWeight: '700' }}>
                  {isHi ? 'वापस' : 'Keep Puja'}
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={handleConfirmCancel}
                disabled={cancelling}
                style={[styles.modalDangerBtn, { backgroundColor: theme.error }]}
              >
                {cancelling ? (
                  <ActivityIndicator size="small" color="#FFF" />
                ) : (
                  <Text style={{ color: '#FFF', fontWeight: '800' }}>
                    {isHi ? 'हाँ, रद्द करें' : 'Confirm Cancel'}
                  </Text>
                )}
              </TouchableOpacity>
            </View>
          </Pressable>
        </Pressable>
      </Modal>

      {/* Free 1-Time Reschedule Modal */}
      <Modal
        visible={!!rescheduleTarget}
        transparent
        animationType="fade"
        onRequestClose={() => { if (!rescheduling) setRescheduleTarget(null); }}
      >
        <Pressable
          style={styles.modalBackdrop}
          onPress={() => !rescheduling && setRescheduleTarget(null)}
        >
          <Pressable
            onPress={() => {}}
            style={[
              styles.modalCard,
              { backgroundColor: theme.surface, borderColor: theme.border },
            ]}
          >
            <View style={styles.modalHeaderRow}>
              <Text style={[styles.modalTitle, { color: theme.text, marginBottom: 0 }]}>
                {isHi ? 'निशुल्क पूजा तिथि बदलें' : 'Free 1-Time Reschedule'}
              </Text>
              <TouchableOpacity
                onPress={() => !rescheduling && setRescheduleTarget(null)}
              >
                <X size={20} color={theme.textMuted} />
              </TouchableOpacity>
            </View>

            <Text style={[styles.modalDesc, { color: theme.textSecondary }]}>
              {isHi
                ? 'आपका 20% एडवांस सुरक्षित रहेगा। नई शुभ तिथि और मुहूर्त चुनें:'
                : 'Your 20% advance transfers automatically at zero fee. Pick a new date & Muhurat:'}
            </Text>

            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.dateStrip}
            >
              {dateOptions.map((d) => {
                const active = newDateIso === d.iso;
                return (
                  <TouchableOpacity
                    key={d.iso}
                    onPress={() => setNewDateIso(d.iso)}
                    style={[
                      styles.dateChip,
                      active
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
                    <Text
                      style={[
                        styles.dateChipWeekday,
                        { color: active ? theme.onPrimary : theme.textMuted },
                      ]}
                    >
                      {d.tag || d.weekday}
                    </Text>
                    <Text
                      style={[
                        styles.dateChipNum,
                        { color: active ? theme.onPrimary : theme.text },
                      ]}
                    >
                      {d.dayNum}
                    </Text>
                    <Text
                      style={[
                        styles.dateChipMonth,
                        { color: active ? theme.onPrimary : theme.textSecondary },
                      ]}
                    >
                      {d.month}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>

            {MUHURAT_SLOTS.map((slot, idx) => {
              const active = newSlotIdx === idx;
              return (
                <TouchableOpacity
                  key={idx}
                  onPress={() => setNewSlotIdx(idx)}
                  style={[
                    styles.slotOption,
                    {
                      borderColor: active ? theme.primary : theme.border,
                      backgroundColor: active
                        ? theme.primaryContainer
                        : theme.surfaceSubtle,
                    },
                  ]}
                >
                  <Clock size={14} color={theme.primary} />
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.slotOptionTime, { color: theme.text }]}>
                      {slot.time}
                    </Text>
                    <Text
                      style={[
                        styles.slotOptionLabel,
                        { color: theme.textSecondary },
                      ]}
                    >
                      {isHi ? slot.labelHi : slot.labelEn}
                    </Text>
                  </View>
                </TouchableOpacity>
              );
            })}

            {rescheduleError && (
              <Text style={[styles.modalErr, { color: theme.error }]}>
                {rescheduleError}
              </Text>
            )}

            <TouchableOpacity
              onPress={handleConfirmReschedule}
              disabled={rescheduling}
              style={[styles.submitReviewBtn, { backgroundColor: theme.primary }]}
            >
              {rescheduling ? (
                <ActivityIndicator color={theme.onPrimary} />
              ) : (
                <Text
                  style={[styles.submitReviewText, { color: theme.onPrimary }]}
                >
                  {isHi ? 'नई तिथि सुनिश्चित करें' : 'Confirm New Date'}
                </Text>
              )}
            </TouchableOpacity>
          </Pressable>
        </Pressable>
      </Modal>

      {/* Devotee Rating & Feedback Modal */}
      <Modal
        visible={!!reviewTarget}
        transparent
        animationType="fade"
        onRequestClose={() => { if (!submittingReview) setReviewTarget(null); }}
      >
        <Pressable
          style={styles.modalBackdrop}
          onPress={() => !submittingReview && setReviewTarget(null)}
        >
          <Pressable
            onPress={() => {}}
            style={[
              styles.modalCard,
              { backgroundColor: theme.surface, borderColor: theme.border },
            ]}
          >
            <View style={styles.modalHeaderRow}>
              <Text style={[styles.modalTitle, { color: theme.text, marginBottom: 0 }]}>
                {isHi ? 'आचार्य जी को रेट करें' : 'Rate Your Acharya'}
              </Text>
              <TouchableOpacity
                onPress={() => !submittingReview && setReviewTarget(null)}
              >
                <X size={20} color={theme.textMuted} />
              </TouchableOpacity>
            </View>

            <Text style={[styles.modalDesc, { color: theme.textSecondary }]}>
              {reviewTarget?.priest?.full_name || 'Verified Acharya'} •{' '}
              {reviewTarget?.ritual
                ? isHi
                  ? reviewTarget.ritual.title_hi
                  : reviewTarget.ritual.title_en
                : 'Vedic Puja'}
            </Text>

            <View style={styles.starPickerRow}>
              {[1, 2, 3, 4, 5].map((star) => (
                <TouchableOpacity
                  key={star}
                  onPress={() => setReviewStars(star)}
                  style={styles.starBtn}
                >
                  <Star
                    size={32}
                    color={theme.secondary}
                    fill={star <= reviewStars ? theme.secondary : 'transparent'}
                  />
                </TouchableOpacity>
              ))}
            </View>

            <Text style={[styles.fieldLabel, { color: theme.textSecondary }]}>
              {isHi ? 'क्या सबसे अच्छा लगा?' : 'What stood out?'}
            </Text>
            <View style={styles.tagWrap}>
              {DEVOTEE_REVIEW_TAGS.map((t) => {
                const active = reviewTags.includes(t.key);
                return (
                  <TouchableOpacity
                    key={t.key}
                    onPress={() => toggleReviewTag(t.key)}
                    style={[
                      styles.tagChip,
                      active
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
                    <Text
                      style={[
                        styles.tagChipText,
                        { color: active ? theme.onPrimary : theme.text },
                      ]}
                    >
                      {isHi ? t.hi : t.en}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <View style={styles.commentHeader}>
              <MessageSquare size={14} color={theme.primary} />
              <Text
                style={[
                  styles.fieldLabel,
                  { color: theme.textSecondary, marginBottom: 0 },
                ]}
              >
                {isHi ? 'आपका अनुभव (वैकल्पिक)' : 'Write Feedback (Optional)'}
              </Text>
            </View>
            <TextInput
              value={reviewComment}
              onChangeText={setReviewComment}
              multiline
              placeholder={
                isHi
                  ? 'पूजा विधि, समयबद्धता और अनुभव के बारे में लिखें...'
                  : 'Share your experience with the puja, mantras, or samagri...'
              }
              placeholderTextColor={theme.textMuted}
              style={[
                styles.commentInput,
                {
                  backgroundColor: theme.surfaceSubtle,
                  borderColor: theme.border,
                  color: theme.text,
                },
              ]}
            />

            {reviewError && (
              <Text style={[styles.modalErr, { color: theme.error }]}>
                {reviewError}
              </Text>
            )}

            <TouchableOpacity
              onPress={handleSubmitReview}
              disabled={submittingReview}
              style={[styles.submitReviewBtn, { backgroundColor: theme.primary }]}
            >
              {submittingReview ? (
                <ActivityIndicator color={theme.onPrimary} />
              ) : (
                <Text
                  style={[styles.submitReviewText, { color: theme.onPrimary }]}
                >
                  {isHi ? 'प्रतिक्रिया सबमिट करें' : 'Submit Feedback'}
                </Text>
              )}
            </TouchableOpacity>
          </Pressable>
        </Pressable>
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
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  headerTitle: { fontSize: 20, fontWeight: '800' },
  headerSub: { fontSize: 12, fontWeight: '600', marginTop: 1 },
  headerActions: { flexDirection: 'row', gap: 8 },
  iconBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scrollContent: {
    width: '100%',
    maxWidth: 560,
    alignSelf: 'center',
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 36,
  },
  segmentWrap: {
    flexDirection: 'row',
    padding: 4,
    borderRadius: 14,
    borderWidth: 1,
    marginBottom: 16,
  },
  segmentBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 10,
    alignItems: 'center',
  },
  segmentText: { fontSize: 13.5, fontWeight: '800' },
  centerBlock: { paddingVertical: 60, alignItems: 'center' },
  alertBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    marginBottom: 14,
  },
  alertText: { fontSize: 13, fontWeight: '700', flex: 1, lineHeight: 18 },
  emptyCard: {
    borderRadius: 20,
    borderWidth: 1,
    padding: 28,
    alignItems: 'center',
  },
  emptyIconWrap: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  emptyTitle: { fontSize: 17, fontWeight: '800', marginBottom: 6 },
  emptyDesc: {
    fontSize: 13.5,
    textAlign: 'center',
    lineHeight: 19,
    marginBottom: 18,
  },
  exploreBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 18,
    paddingVertical: 11,
    borderRadius: 999,
  },
  exploreBtnText: { fontSize: 14, fontWeight: '800' },
  bookingCard: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 14,
    marginBottom: 14,
  },
  cardTopRow: { flexDirection: 'row', gap: 12, marginBottom: 12 },
  thumb: { width: 70, height: 70, borderRadius: 12 },
  thumbFallback: { alignItems: 'center', justifyContent: 'center' },
  cardTitleCol: { flex: 1, justifyContent: 'center' },
  statusBadge: {
    alignSelf: 'flex-start',
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 999,
    marginBottom: 5,
  },
  statusBadgeText: { fontSize: 11, fontWeight: '800' },
  ritualTitle: { fontSize: 16.5, fontWeight: '800', marginBottom: 2 },
  samagriTag: { fontSize: 12, fontWeight: '600' },
  rescueBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderRadius: 12,
    padding: 10,
    marginBottom: 12,
  },
  rescueBannerText: { fontSize: 12, fontWeight: '700', flex: 1, lineHeight: 17 },
  liveTrackCard: {
    borderWidth: 1.2,
    borderRadius: 14,
    padding: 12,
    marginBottom: 12,
  },
  liveTrackHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  liveDotWrap: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  liveTrackTitle: {
    fontSize: 11,
    fontWeight: '900',
    letterSpacing: 0.5,
  },
  updatedAgo: { fontSize: 11, fontWeight: '600' },
  staleWarnRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(217, 119, 6, 0.14)',
    paddingHorizontal: 9,
    paddingVertical: 6,
    borderRadius: 8,
    marginBottom: 8,
  },
  staleWarnText: { color: '#D97706', fontSize: 11.5, fontWeight: '700', flex: 1 },
  etaRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 10 },
  etaBig: { fontSize: 17, fontWeight: '900' },
  etaSub: { fontSize: 12, fontWeight: '600', marginTop: 2 },
  mapEmbedWrap: { borderRadius: 10, overflow: 'hidden', marginBottom: 10 },
  trackMapBtn: {
    height: 40,
    borderRadius: 10,
    backgroundColor: '#2563EB',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
  },
  trackMapBtnText: { color: '#FFF', fontSize: 13, fontWeight: '800' },
  infoSection: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 11,
    marginBottom: 10,
  },
  infoLine: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  infoText: { fontSize: 12.5, fontWeight: '600' },
  notesLine: { fontSize: 11.5, marginTop: 6, lineHeight: 16 },
  priestBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderRadius: 12,
    padding: 11,
    marginBottom: 10,
  },
  priestBannerAvatar: {
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: 1.5,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  priestBannerAvatarImg: {
    width: '100%',
    height: '100%',
    borderRadius: 19,
  },
  priestBannerNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  priestBannerName: { fontSize: 14, fontWeight: '800' },
  priestBannerMeta: { fontSize: 12, fontWeight: '600', marginTop: 1 },
  liveTrackPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#16A34A',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 999,
  },
  liveTrackText: { color: '#FFF', fontSize: 10, fontWeight: '900' },
  contactRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 10,
  },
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
  pinStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderStyle: 'dashed',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 12,
  },
  pinStripLeft: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  pinStripLabel: { fontSize: 12.5, fontWeight: '800' },
  pinStripHint: { fontSize: 11, marginTop: 1 },
  pinStripCode: { fontSize: 22, fontWeight: '900', letterSpacing: 4 },
  paymentRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    paddingTop: 11,
  },
  paymentCol: { flex: 1 },
  payLabel: { fontSize: 11, fontWeight: '600', marginBottom: 2 },
  payVal: { fontSize: 12.5, fontWeight: '800' },
  actionRow: {
    marginTop: 12,
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 8,
  },
  rescheduleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  rescheduleBtnText: { fontSize: 12.5, fontWeight: '800' },
  cancelBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  cancelBtnText: { fontSize: 12.5, fontWeight: '800' },
  cancelledRefundBox: {
    marginTop: 10,
    borderRadius: 10,
    borderWidth: 1,
    padding: 10,
  },
  cancelledRefundTitle: { fontSize: 12, fontWeight: '800' },
  cancelledReason: { fontSize: 11.5, marginTop: 3 },
  feedbackFooter: {
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    gap: 10,
  },
  completedNote: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  completedNoteText: { fontSize: 12.5, fontWeight: '700' },
  rateBtn: {
    height: 42,
    borderRadius: 11,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
  },
  rateBtnText: { fontSize: 13.5, fontWeight: '800' },
  rebookBtn: {
    height: 40,
    borderRadius: 11,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
  },
  rebookBtnText: { fontSize: 13, fontWeight: '800' },
  reviewSubmittedBox: { borderRadius: 11, borderWidth: 1, padding: 10 },
  reviewSubmittedTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  reviewSubmittedLabel: { fontSize: 12.5, fontWeight: '800' },
  starInline: { flexDirection: 'row', gap: 2 },
  reviewSubmittedComment: {
    fontSize: 12,
    fontStyle: 'italic',
    marginTop: 5,
    lineHeight: 17,
  },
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
  modalHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  modalTitle: { fontSize: 18, fontWeight: '800', marginBottom: 8 },
  modalDesc: { fontSize: 13, lineHeight: 19, marginBottom: 14 },
  refundTierCard: {
    borderRadius: 12,
    borderWidth: 1.2,
    padding: 12,
    marginBottom: 14,
  },
  refundTierAmt: { fontSize: 14.5, fontWeight: '900', marginBottom: 3 },
  refundTierDesc: { fontSize: 12, lineHeight: 17 },
  switchRescheduleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    height: 42,
    borderRadius: 11,
    borderWidth: 1,
    marginBottom: 12,
  },
  switchRescheduleText: { fontSize: 12.5, fontWeight: '800' },
  modalBtnRow: { flexDirection: 'row', gap: 10 },
  modalSecondaryBtn: {
    flex: 1,
    height: 44,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalDangerBtn: {
    flex: 1,
    height: 44,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dateStrip: { gap: 8, paddingBottom: 12 },
  dateChip: {
    width: 68,
    paddingVertical: 9,
    paddingHorizontal: 5,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
  },
  dateChipWeekday: { fontSize: 10, fontWeight: '700', marginBottom: 2 },
  dateChipNum: { fontSize: 17, fontWeight: '900' },
  dateChipMonth: { fontSize: 10.5, fontWeight: '700' },
  slotOption: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    borderWidth: 1,
    borderRadius: 11,
    padding: 10,
    marginBottom: 8,
  },
  slotOptionTime: { fontSize: 13, fontWeight: '800' },
  slotOptionLabel: { fontSize: 11.5 },
  starPickerRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 10,
    marginBottom: 16,
  },
  starBtn: { padding: 4 },
  fieldLabel: { fontSize: 12.5, fontWeight: '700', marginBottom: 8 },
  tagWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 14,
  },
  tagChip: {
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
  },
  tagChipText: { fontSize: 12, fontWeight: '700' },
  commentHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 8,
  },
  commentInput: {
    minHeight: 78,
    borderRadius: 12,
    borderWidth: 1,
    padding: 12,
    fontSize: 13.5,
    textAlignVertical: 'top',
    marginBottom: 12,
  },
  modalErr: {
    fontSize: 12.5,
    fontWeight: '700',
    marginBottom: 10,
    textAlign: 'center',
  },
  submitReviewBtn: {
    height: 46,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
  },
  submitReviewText: { fontSize: 14.5, fontWeight: '800' },
});