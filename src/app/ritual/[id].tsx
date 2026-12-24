import React, { useEffect, useMemo, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Image,
  TextInput,
  ActivityIndicator,
  Modal,
  Pressable,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { LinearGradient } from 'expo-linear-gradient';
import {
  ArrowLeft,
  Clock,
  ShieldCheck,
  CheckCircle2,
  Sparkles,
  Calendar as CalendarIcon,
  MapPin,
  Heart,
  Info,
  ChevronRight,
  Sun,
  Moon,
  AlertCircle,
  Navigation,
  Search,
  X,
} from 'lucide-react-native';
import { useAppSettings } from '../../context/AppSettingsContext';
import { supabase } from '../../lib/supabase';
import {
  getCurrentCoordinates,
  reverseGeocodeLocation,
} from '../../lib/location';

interface RitualData {
  id: string;
  slug: string;
  title_en: string;
  title_hi: string;
  category: string;
  short_desc_en: string;
  short_desc_hi: string;
  duration_mins: number;
  price_without_samagri: number;
  price_with_samagri: number;
  samagri_list: string[];
  image_url: string | null;
}

interface DateOption {
  offset: number;
  iso: string;
  weekday: string;
  dayNum: string;
  month: string;
  tag?: string;
}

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
      offset,
      iso: `${yyyy}-${mm}-${dd}`,
      weekday: d.toLocaleDateString(locale, { weekday: 'short' }),
      dayNum: String(d.getDate()),
      month: d.toLocaleDateString(locale, { month: 'short' }),
      tag: offset === 1 ? (isHi ? 'कल' : 'Tomorrow') : undefined,
    });
  }
  return list;
}

export default function RitualDetailScreen() {
  const { id, preferred_priest_id } = useLocalSearchParams<{
    id: string;
    preferred_priest_id?: string | string[];
  }>();
  const initialPreferredPriestId = Array.isArray(preferred_priest_id)
    ? preferred_priest_id[0]
    : preferred_priest_id;
  const router = useRouter();
  const { theme, language, themeMode, toggleTheme } = useAppSettings();
  const isHi = language === 'hi';

  const dateOptions = useMemo(() => buildNext14Days(isHi), [isHi]);

  const [ritual, setRitual] = useState<RitualData | null>(null);
  const [loading, setLoading] = useState(true);

  // Booking Flow State
  const [withSamagri, setWithSamagri] = useState(true);
  const [selectedSlot, setSelectedSlot] = useState(0);
  const [selectedDateIso, setSelectedDateIso] = useState<string>(
    () => buildNext14Days(false)[0].iso
  );

  // Location, Address & GPS Coordinates State
  const [city, setCity] = useState('');
  const [address, setAddress] = useState('');
  const [landmark, setLandmark] = useState('');
  const [devoteeLat, setDevoteeLat] = useState<number | null>(null);
  const [devoteeLng, setDevoteeLng] = useState<number | null>(null);
  const [pinningGps, setPinningGps] = useState(false);
  const [gpsNotice, setGpsNotice] = useState<string | null>(null);

  // Sankalp Details State
  const [yajmanName, setYajmanName] = useState('');
  const [gotra, setGotra] = useState('');
  const [specialIntent, setSpecialIntent] = useState('');

  // Submission State
  const [bookingInProcess, setBookingInProcess] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [confirmedPin, setConfirmedPin] = useState<string | null>(null);

  // Preferred Acharya Rebooking State
  const [preferredPriestId, setPreferredPriestId] = useState<string | null>(
    initialPreferredPriestId || null
  );
  const [preferredPriest, setPreferredPriest] = useState<{
    id: string;
    full_name: string;
    city: string | null;
    rating: number | null;
    vedic_qualification: string | null;
  } | null>(null);
  const [slotCheckState, setSlotCheckState] = useState<
    'idle' | 'checking' | 'available' | 'busy' | 'blocked' | 'unavailable'
  >('idle');
  const [switchPujaOpen, setSwitchPujaOpen] = useState(false);
  const [switchQuery, setSwitchQuery] = useState('');
  const [switchLoading, setSwitchLoading] = useState(false);
  const [switchCatalog, setSwitchCatalog] = useState<
    Array<{
      id: string;
      slug: string;
      title_en: string;
      title_hi: string;
      duration_mins: number;
      price_without_samagri: number;
      price_with_samagri: number;
      image_url: string | null;
    }>
  >([]);

  const handleOpenSwitchPuja = async () => {
    setSwitchQuery('');
    setSwitchPujaOpen(true);
    if (switchCatalog.length > 0) return;
    setSwitchLoading(true);
    try {
      const { data } = await supabase
        .from('rituals')
        .select(
          'id, slug, title_en, title_hi, duration_mins, price_without_samagri, price_with_samagri, image_url'
        )
        .order('title_en', { ascending: true });
      if (data) setSwitchCatalog(data);
    } catch {
      // Keep list empty; user can retry or close
    } finally {
      setSwitchLoading(false);
    }
  };

  const filteredSwitchCatalog = useMemo(() => {
    const q = switchQuery.trim().toLowerCase();
    if (!q) return switchCatalog;
    return switchCatalog.filter(
      (item) =>
        item.title_en.toLowerCase().includes(q) ||
        item.title_hi.toLowerCase().includes(q) ||
        item.slug.toLowerCase().includes(q)
    );
  }, [switchCatalog, switchQuery]);

  useEffect(() => {
    setPreferredPriestId(initialPreferredPriestId || null);
  }, [initialPreferredPriestId]);

  useEffect(() => {
    let active = true;
    const loadPreferredPriest = async () => {
      if (!preferredPriestId) {
        if (active) setPreferredPriest(null);
        return;
      }
      try {
        const { data } = await supabase
          .from('priest_profiles')
          .select('id, full_name, city, rating, vedic_qualification')
          .eq('id', preferredPriestId)
          .maybeSingle();
        if (active) setPreferredPriest(data || null);
      } catch {
        if (active) setPreferredPriest(null);
      }
    };
    loadPreferredPriest();
    return () => {
      active = false;
    };
  }, [preferredPriestId]);

  const selectedTimeSlot = MUHURAT_SLOTS[selectedSlot]?.time || '';

  useEffect(() => {
    let active = true;
    const checkSlot = async () => {
      if (!preferredPriestId || !selectedDateIso || !selectedTimeSlot) {
        if (active) setSlotCheckState('idle');
        return;
      }
      setSlotCheckState('checking');
      try {
        const { data, error } = await supabase.rpc(
          'check_preferred_priest_slot',
          {
            p_priest_id: preferredPriestId,
            p_booking_date: selectedDateIso,
            p_time_slot: selectedTimeSlot,
          }
        );
        if (!active) return;
        if (error || !data) {
          // RPC not deployed yet or network error; don't block booking
          setSlotCheckState('idle');
          return;
        }
        const res = Array.isArray(data) ? data[0] : data;
        if (res === true || res?.available === true) {
          setSlotCheckState('available');
        } else if (res?.reason === 'date_blocked') {
          setSlotCheckState('blocked');
        } else if (res?.reason === 'unavailable') {
          setSlotCheckState('unavailable');
        } else {
          setSlotCheckState('busy');
        }
      } catch {
        if (active) setSlotCheckState('idle');
      }
    };
    checkSlot();
    return () => {
      active = false;
    };
  }, [preferredPriestId, selectedDateIso, selectedTimeSlot]);

  useEffect(() => {
    const loadData = async () => {
      try {
        const ritualKey = Array.isArray(id) ? id[0] : id;

        const { data: bySlug } = await supabase
          .from('rituals')
          .select('*')
          .eq('slug', ritualKey)
          .maybeSingle();

        if (bySlug) {
          setRitual(bySlug);
        } else if (ritualKey) {
          const { data: byId } = await supabase
            .from('rituals')
            .select('*')
            .eq('id', ritualKey)
            .maybeSingle();
          if (byId) setRitual(byId);
        }

        const {
          data: { user },
        } = await supabase.auth.getUser();

        if (user) {
          const { data: profile } = await supabase
            .from('profiles')
            .select('full_name, city')
            .eq('id', user.id)
            .maybeSingle();

          if (profile?.city) setCity(profile.city);
          if (profile?.full_name) setYajmanName(profile.full_name);
        }
      } catch (err) {
        console.error('Error loading ritual details:', err);
      } finally {
        setLoading(false);
      }
    };

    loadData();
  }, [id]);

  const handlePinGpsLocation = async () => {
    setGpsNotice(null);
    setPinningGps(true);

    try {
      const result = await getCurrentCoordinates();
      if (!result.coords) {
        setGpsNotice(
          result.permissionDenied
            ? isHi
              ? 'लोकेशन अनुमति अस्वीकृत। कृपया फ़ोन/ब्राउज़र में GPS अनुमति दें या पता स्वयं लिखें।'
              : 'Location permission denied. Allow GPS access in settings or type your address below.'
            : isHi
            ? 'GPS लोकेशन नहीं मिल सकी। कृपया Location चालू करें या पता स्वयं लिखें।'
            : result.error || 'Could not capture GPS location. You can still type your address below.'
        );
        return;
      }

      const lat = Number(result.coords.latitude.toFixed(6));
      const lng = Number(result.coords.longitude.toFixed(6));
      setDevoteeLat(lat);
      setDevoteeLng(lng);

      const resolved = await reverseGeocodeLocation(lat, lng);
      if (resolved) {
        const cityBase = [resolved.city, resolved.state].filter(Boolean).join(', ');
        const cityWithPin = resolved.pincode
          ? cityBase
            ? `${cityBase} (${resolved.pincode})`
            : resolved.pincode
          : cityBase;

        if (cityWithPin) setCity(cityWithPin);
        if (!address.trim() && (resolved.street || resolved.formatted)) {
          setAddress(resolved.street || resolved.formatted);
        }
      }
    } finally {
      setPinningGps(false);
    }
  };

  const price = withSamagri
    ? ritual?.price_with_samagri || 5100
    : ritual?.price_without_samagri || 3800;

  const advancePayment = Math.round(price * 0.2);
  const balancePayment = price - advancePayment;

  const handleConfirmBooking = async () => {
    setFormError(null);

    if (!ritual) return;

    if (!city.trim() || !address.trim()) {
      setFormError(
        isHi
          ? 'कृपया अपना शहर और पूजा का पूरा पता दर्ज करें।'
          : 'Please enter your city and complete puja address.'
      );
      return;
    }

    if (!yajmanName.trim()) {
      setFormError(
        isHi
          ? 'कृपया संकल्प के लिए यजमान (मुख्य व्यक्ति) का नाम दर्ज करें।'
          : 'Please enter the Yajman (devotee) full name for Sankalp.'
      );
      return;
    }

    if (
      preferredPriestId &&
      (slotCheckState === 'busy' ||
        slotCheckState === 'blocked' ||
        slotCheckState === 'unavailable')
    ) {
      setFormError(
        isHi
          ? 'चयनित आचार्य जी इस स्लॉट में उपलब्ध नहीं हैं। कृपया दूसरा समय चुनें या ऊपर "नज़दीकी 20 km पूल से मिलान करें" चुनें।'
          : 'This Acharya is unavailable for the selected slot. Pick another date/time or switch to open 20 km matching above.'
      );
      return;
    }

    setBookingInProcess(true);
    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!user) {
        setFormError(
          isHi
            ? 'बुकिंग के लिए कृपया पहले लॉगिन करें।'
            : 'Please log in first to confirm your booking.'
        );
        return;
      }

      const startPin = String(Math.floor(1000 + Math.random() * 9000));
      const notesParts = [
        `Yajman: ${yajmanName.trim()}`,
        `Gotra: ${gotra.trim() || 'Not specified'}`,
      ];
      if (specialIntent.trim()) {
        notesParts.push(`Note: ${specialIntent.trim()}`);
      }

      const { error } = await supabase.from('bookings').insert({
        devotee_id: user.id,
        ritual_id: ritual.id,
        with_samagri: withSamagri,
        booking_date: selectedDateIso,
        time_slot: MUHURAT_SLOTS[selectedSlot].time,
        city: city.trim(),
        address: address.trim(),
        landmark: landmark.trim() || null,
        devotee_lat: devoteeLat,
        devotee_lng: devoteeLng,
        is_tracking_active: false,
        start_pin: startPin,
        total_amount: price,
        advance_amount: advancePayment,
        balance_amount: balancePayment,
        special_notes: notesParts.join(' | '),
        ...(preferredPriestId
          ? {
              preferred_priest_id: preferredPriestId,
              preferred_expires_at: new Date(
                Date.now() + 15 * 60 * 1000
              ).toISOString(),
            }
          : {}),
      });

      if (error) throw error;

      setConfirmedPin(startPin);
    } catch (err: any) {
      setFormError(err?.message || 'Could not save booking. Please try again.');
    } finally {
      setBookingInProcess(false);
    }
  };

  if (loading) {
    return (
      <View style={[styles.center, { backgroundColor: theme.bg }]}>
        <ActivityIndicator size="large" color={theme.primary} />
      </View>
    );
  }

  if (!ritual) {
    return (
      <View style={[styles.center, { backgroundColor: theme.bg }]}>
        <Text style={{ color: theme.text, fontSize: 16, fontWeight: '700' }}>
          {isHi ? 'पूजा विवरण नहीं मिला' : 'Ritual not found'}
        </Text>
        <TouchableOpacity onPress={() => router.back()} style={styles.backButtonText}>
          <Text style={{ color: theme.primary, fontWeight: '700' }}>
            {isHi ? 'वापस जाएँ' : 'Go Back'}
          </Text>
        </TouchableOpacity>
      </View>
    );
  }

  const durationHrs = (ritual.duration_mins / 60).toFixed(1).replace('.0', '');
  const samagriAddon = ritual.price_with_samagri - ritual.price_without_samagri;

  return (
    <LinearGradient colors={theme.bgGradient} style={styles.container}>
      <StatusBar style={theme.statusBarStyle} />
      <SafeAreaView style={styles.safeArea} edges={['top']}>
        {/* Top Navigation Header */}
        <View
          style={[
            styles.headerOuter,
            { borderBottomColor: theme.border, backgroundColor: theme.bg },
          ]}
        >
          <View style={styles.headerInner}>
            <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
              <ArrowLeft size={20} color={theme.text} />
            </TouchableOpacity>
            <Text numberOfLines={1} style={[styles.headerTitle, { color: theme.text }]}>
              {isHi ? ritual.title_hi : ritual.title_en}
            </Text>
            <TouchableOpacity onPress={toggleTheme} style={styles.themeToggle}>
              {themeMode === 'light' ? (
                <Moon size={18} color={theme.primary} />
              ) : (
                <Sun size={18} color={theme.primary} />
              )}
            </TouchableOpacity>
          </View>
        </View>

        <ScrollView
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
        >
          {preferredPriestId ? (
            <View
              style={[
                styles.prefCard,
                {
                  backgroundColor: theme.surface,
                  borderColor:
                    slotCheckState === 'busy' ||
                    slotCheckState === 'blocked' ||
                    slotCheckState === 'unavailable'
                      ? theme.error
                      : theme.borderActive,
                },
              ]}
            >
              <View style={styles.prefCardTop}>
                <ShieldCheck size={16} color={theme.primary} />
                <Text style={[styles.prefCardTitle, { color: theme.text }]}>
                  {isHi
                    ? `सीधा अनुरोध: ${preferredPriest?.full_name || 'चयनित आचार्य'}`
                    : `Direct Request: ${preferredPriest?.full_name || 'Selected Acharya'}`}
                </Text>
                <TouchableOpacity
                  onPress={() => {
                    setPreferredPriestId(null);
                    setSlotCheckState('idle');
                  }}
                  style={styles.prefDismissBtn}
                >
                  <X size={16} color={theme.textMuted} />
                </TouchableOpacity>
              </View>
              <Text style={[styles.prefCardSub, { color: theme.textMuted }]}>
                {isHi
                  ? 'यह अनुरोध 15 मिनट तक पहले इन्हें भेजा जाएगा। यदि वे मना करते हैं या समय समाप्त होता है, तो यह स्वतः नज़दीकी 20 km सत्यापित आचार्यों के लिए खुल जाएगा।'
                  : 'Reserved exclusively for 15 minutes first. If declined or timed out, it automatically opens to verified Acharyas within 20 km.'}
              </Text>
              {slotCheckState === 'available' ? (
                <View style={styles.prefStatusRow}>
                  <CheckCircle2 size={14} color={theme.success} />
                  <Text style={[styles.prefStatusText, { color: theme.success }]}>
                    {isHi ? 'इस स्लॉट में उपलब्ध' : 'Available for this slot'}
                  </Text>
                </View>
              ) : slotCheckState === 'busy' ||
                slotCheckState === 'blocked' ||
                slotCheckState === 'unavailable' ? (
                <View style={styles.prefStatusRow}>
                  <AlertCircle size={14} color={theme.error} />
                  <Text style={[styles.prefStatusText, { color: theme.error }]}>
                    {slotCheckState === 'blocked'
                      ? isHi
                        ? 'आचार्य जी इस तिथि पर अवकाश पर हैं।'
                        : 'Acharya has blocked this date.'
                      : slotCheckState === 'unavailable'
                      ? isHi
                        ? 'आचार्य जी अभी ऑफ़लाइन/अनुपलब्ध हैं।'
                        : 'Acharya is currently unavailable.'
                      : isHi
                      ? 'इस मुहूर्त में पहले से बुकिंग है।'
                      : 'Already booked for this Muhurat slot.'}
                  </Text>
                </View>
              ) : null}
              <View style={styles.prefActionRow}>
                <TouchableOpacity
                  onPress={handleOpenSwitchPuja}
                  style={[
                    styles.prefPoolBtn,
                    {
                      borderColor: theme.borderActive,
                      backgroundColor: theme.primaryContainer,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.prefPoolBtnText,
                      { color: theme.onPrimaryContainer },
                    ]}
                  >
                    {isHi ? 'दूसरी पूजा चुनें' : 'Choose a different puja'}
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  onPress={() => {
                    setPreferredPriestId(null);
                    setSlotCheckState('idle');
                  }}
                  style={[
                    styles.prefPoolBtn,
                    {
                      borderColor: theme.border,
                      backgroundColor: theme.surfaceSubtle,
                    },
                  ]}
                >
                  <Text style={[styles.prefPoolBtnText, { color: theme.text }]}>
                    {isHi
                      ? 'इसके बजाय किसी भी नज़दीकी (20 km) आचार्य से मिलान करें'
                      : 'Match any nearby (20 km) Acharya instead'}
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
          ) : null}

          <Modal
            visible={switchPujaOpen}
            transparent
            animationType="slide"
            onRequestClose={() => setSwitchPujaOpen(false)}
          >
            <Pressable
              style={styles.switchBackdrop}
              onPress={() => setSwitchPujaOpen(false)}
            >
              <Pressable
                style={[
                  styles.switchSheet,
                  { backgroundColor: theme.surface, borderColor: theme.border },
                ]}
                onPress={(e) => e.stopPropagation()}
              >
                <View
                  style={[
                    styles.switchHeader,
                    { borderBottomColor: theme.border },
                  ]}
                >
                  <View style={{ flex: 1, paddingRight: 10 }}>
                    <Text style={[styles.switchTitle, { color: theme.text }]}>
                      {isHi ? 'दूसरी पूजा चुनें' : 'Choose a Different Puja'}
                    </Text>
                    <Text
                      numberOfLines={1}
                      style={[styles.switchSub, { color: theme.textMuted }]}
                    >
                      {isHi
                        ? 'आचार्य चयन बना रहेगा: ' + (preferredPriest?.full_name || 'चयनित आचार्य')
                        : 'Keeping ' + (preferredPriest?.full_name || 'selected Acharya')}
                    </Text>
                  </View>
                  <TouchableOpacity
                    onPress={() => setSwitchPujaOpen(false)}
                    style={[
                      styles.switchCloseBtn,
                      {
                        backgroundColor: theme.surfaceSubtle,
                        borderColor: theme.border,
                      },
                    ]}
                  >
                    <X size={18} color={theme.text} />
                  </TouchableOpacity>
                </View>

                <View
                  style={[
                    styles.switchSearchBox,
                    {
                      backgroundColor: theme.surfaceSubtle,
                      borderColor: theme.border,
                    },
                  ]}
                >
                  <Search size={16} color={theme.textMuted} />
                  <TextInput
                    value={switchQuery}
                    onChangeText={setSwitchQuery}
                    placeholder={
                      isHi ? 'पूजा खोजें (जैसे गृह प्रवेश)...' : 'Search puja (e.g., Griha Pravesh)...'
                    }
                    placeholderTextColor={theme.textMuted}
                    style={[styles.switchSearchInput, { color: theme.text }]}
                  />
                  {switchQuery.length > 0 ? (
                    <TouchableOpacity onPress={() => setSwitchQuery('')}>
                      <X size={15} color={theme.textMuted} />
                    </TouchableOpacity>
                  ) : null}
                </View>

                <ScrollView
                  showsVerticalScrollIndicator={false}
                  contentContainerStyle={styles.switchList}
                >
                  {switchLoading ? (
                    <ActivityIndicator
                      size="small"
                      color={theme.primary}
                      style={{ marginVertical: 28 }}
                    />
                  ) : filteredSwitchCatalog.length === 0 ? (
                    <Text style={[styles.switchEmpty, { color: theme.textMuted }]}>
                      {isHi ? 'कोई पूजा नहीं मिली।' : 'No matching pujas found.'}
                    </Text>
                  ) : (
                    filteredSwitchCatalog.map((item) => {
                      const isCurrent = item.slug === ritual.slug;
                      const hrs = (item.duration_mins / 60)
                        .toFixed(1)
                        .replace('.0', '');
                      return (
                        <TouchableOpacity
                          key={item.id}
                          activeOpacity={0.82}
                          onPress={() => {
                            setSwitchPujaOpen(false);
                            if (isCurrent || !preferredPriestId) return;
                            router.replace({
                              pathname: '/ritual/[id]',
                              params: {
                                id: item.slug,
                                preferred_priest_id: preferredPriestId,
                              },
                            } as any);
                          }}
                          style={[
                            styles.switchRow,
                            {
                              backgroundColor: isCurrent
                                ? theme.primaryContainer
                                : theme.surfaceSubtle,
                              borderColor: isCurrent
                                ? theme.borderActive
                                : theme.border,
                            },
                          ]}
                        >
                          {item.image_url ? (
                            <Image
                              source={{ uri: item.image_url }}
                              style={styles.switchThumb}
                              resizeMode="cover"
                            />
                          ) : (
                            <View
                              style={[
                                styles.switchThumbFallback,
                                { backgroundColor: theme.primary },
                              ]}
                            >
                              <Sparkles size={16} color="#FFF8E7" />
                            </View>
                          )}
                          <View style={{ flex: 1 }}>
                            <Text
                              numberOfLines={1}
                              style={[styles.switchRowTitle, { color: theme.text }]}
                            >
                              {isHi ? item.title_hi : item.title_en}
                            </Text>
                            <Text
                              style={[
                                styles.switchRowMeta,
                                { color: theme.textMuted },
                              ]}
                            >
                              {hrs} {isHi ? 'घंटे' : 'hrs'} • ₹
                              {Number(item.price_without_samagri).toLocaleString('en-IN')} / ₹
                              {Number(item.price_with_samagri).toLocaleString('en-IN')}
                            </Text>
                          </View>
                          {isCurrent ? (
                            <CheckCircle2 size={16} color={theme.primary} />
                          ) : (
                            <ChevronRight size={16} color={theme.textMuted} />
                          )}
                        </TouchableOpacity>
                      );
                    })
                  )}
                </ScrollView>
              </Pressable>
            </Pressable>
          </Modal>

          {/* Ritual Hero Image Card */}
          <View style={[styles.heroCard, { borderColor: theme.border }]}>
            {ritual.image_url ? (
              <Image
                source={{ uri: ritual.image_url }}
                style={styles.heroImage}
                resizeMode="cover"
              />
            ) : (
              <View style={[styles.imagePlaceholder, { backgroundColor: theme.primary }]}>
                <Sparkles size={40} color="#FFF8E7" />
              </View>
            )}
            <View style={styles.heroOverlay}>
              <View style={styles.badgeRow}>
                <View style={styles.panchangBadge}>
                  <Sparkles size={11} color="#FFF" />
                  <Text style={styles.badgeText}>
                    {isHi ? 'पंचांग सत्यापित' : 'Panchang Verified'}
                  </Text>
                </View>
                <View style={[styles.panchangBadge, { backgroundColor: '#15803D' }]}>
                  <ShieldCheck size={11} color="#FFF" />
                  <Text style={styles.badgeText}>
                    {isHi ? '5-चरणीय जांच' : 'Vetted Acharya'}
                  </Text>
                </View>
              </View>
            </View>
          </View>

          {/* Titles & Description */}
          <View style={styles.titleSection}>
            <Text style={[styles.title, { color: theme.text }]}>
              {isHi ? ritual.title_hi : ritual.title_en}
            </Text>
            <Text style={[styles.subtitle, { color: theme.textSecondary }]}>
              {isHi ? ritual.title_en : ritual.title_hi} •{' '}
              {isHi ? 'वैदिक अनुष्ठान' : 'Vedic Ritual'}
            </Text>

            <View style={styles.metaRow}>
              <View
                style={[
                  styles.metaPill,
                  { backgroundColor: theme.surface, borderColor: theme.border },
                ]}
              >
                <Clock size={14} color={theme.primary} />
                <Text style={[styles.metaText, { color: theme.text }]}>
                  {durationHrs} {isHi ? 'घंटे अवधि' : 'hrs Duration'}
                </Text>
              </View>
              <View
                style={[
                  styles.metaPill,
                  { backgroundColor: theme.surface, borderColor: theme.border },
                ]}
              >
                <Heart size={14} color={theme.primary} />
                <Text style={[styles.metaText, { color: theme.text }]}>
                  {isHi ? 'सनातनी विधि' : 'Vedic Parampara'}
                </Text>
              </View>
            </View>

            <Text style={[styles.desc, { color: theme.textSecondary }]}>
              {isHi ? ritual.short_desc_hi : ritual.short_desc_en}
            </Text>
          </View>

          {/* Samagri Toggle Card */}
          <View
            style={[
              styles.card,
              { backgroundColor: theme.surface, borderColor: theme.border },
            ]}
          >
            <Text style={[styles.cardTitle, { color: theme.text }]}>
              {isHi ? 'सामग्री व्यवस्था' : 'Samagri Preference'}
            </Text>
            <Text style={[styles.cardSub, { color: theme.textMuted }]}>
              {isHi
                ? 'चुनें कि पूजा सामग्री कौन लाएगा:'
                : 'Select who brings the sacred materials:'}
            </Text>

            <View style={styles.toggleContainer}>
              <TouchableOpacity
                onPress={() => setWithSamagri(true)}
                style={[
                  styles.toggleOption,
                  withSamagri
                    ? { backgroundColor: theme.primary, borderColor: theme.primary }
                    : { borderColor: theme.border, backgroundColor: theme.surfaceSubtle },
                ]}
              >
                <CheckCircle2
                  size={16}
                  color={withSamagri ? theme.onPrimary : theme.textMuted}
                />
                <View style={styles.toggleTexts}>
                  <Text
                    style={[
                      styles.toggleLabel,
                      { color: withSamagri ? theme.onPrimary : theme.text },
                    ]}
                  >
                    {isHi ? 'सामग्री सहित' : 'With Samagri'}
                  </Text>
                  <Text
                    style={[
                      styles.togglePrice,
                      { color: withSamagri ? theme.onPrimary : theme.primary },
                    ]}
                  >
                    ₹{ritual.price_with_samagri.toLocaleString('en-IN')}
                  </Text>
                </View>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={() => setWithSamagri(false)}
                style={[
                  styles.toggleOption,
                  !withSamagri
                    ? { backgroundColor: theme.primary, borderColor: theme.primary }
                    : { borderColor: theme.border, backgroundColor: theme.surfaceSubtle },
                ]}
              >
                <CheckCircle2
                  size={16}
                  color={!withSamagri ? theme.onPrimary : theme.textMuted}
                />
                <View style={styles.toggleTexts}>
                  <Text
                    style={[
                      styles.toggleLabel,
                      { color: !withSamagri ? theme.onPrimary : theme.text },
                    ]}
                  >
                    {isHi ? 'केवल पूजा (बिना सामग्री)' : 'Puja Only (No Samagri)'}
                  </Text>
                  <Text
                    style={[
                      styles.togglePrice,
                      { color: !withSamagri ? theme.onPrimary : theme.primary },
                    ]}
                  >
                    ₹{ritual.price_without_samagri.toLocaleString('en-IN')}
                  </Text>
                </View>
              </TouchableOpacity>
            </View>

            {withSamagri && ritual.samagri_list && ritual.samagri_list.length > 0 && (
              <View
                style={[
                  styles.samagriListWrap,
                  { backgroundColor: theme.surfaceSubtle },
                ]}
              >
                <Text style={[styles.samagriListTitle, { color: theme.text }]}>
                  {isHi ? 'शामिल मुख्य सामग्री:' : 'Included Materials:'} (
                  {ritual.samagri_list.length} {isHi ? 'वस्तुएं' : 'items'})
                </Text>
                <View style={styles.samagriGrid}>
                  {ritual.samagri_list.map((item, idx) => (
                    <Text
                      key={idx}
                      style={[styles.samagriItem, { color: theme.textSecondary }]}
                    >
                      • {item}
                    </Text>
                  ))}
                </View>
              </View>
            )}
          </View>

          {/* 14-Day Scrollable Date & Muhurat Slot Picker */}
          <View
            style={[
              styles.card,
              { backgroundColor: theme.surface, borderColor: theme.border },
            ]}
          >
            <Text style={[styles.cardTitle, { color: theme.text }]}>
              {isHi ? 'शुभ तिथि एवं मुहूर्त (आगामी 14 दिन)' : 'Date & Auspicious Muhurat'}
            </Text>
            <Text style={[styles.cardSub, { color: theme.textMuted }]}>
              {isHi
                ? 'अगले 14 दिनों में से अपनी शुभ तिथि चुनें:'
                : 'Scroll to pick any date over the next 14 days:'}
            </Text>

            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.dateStrip}
            >
              {dateOptions.map((d) => {
                const active = selectedDateIso === d.iso;
                return (
                  <TouchableOpacity
                    key={d.iso}
                    onPress={() => setSelectedDateIso(d.iso)}
                    style={[
                      styles.dateChip,
                      active
                        ? { backgroundColor: theme.primary, borderColor: theme.primary }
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
              const active = selectedSlot === idx;
              return (
                <TouchableOpacity
                  key={idx}
                  onPress={() => setSelectedSlot(idx)}
                  style={[
                    styles.slotCard,
                    { borderColor: active ? theme.primary : theme.border },
                    active && { backgroundColor: theme.primaryContainer },
                  ]}
                >
                  <CalendarIcon size={16} color={theme.primary} />
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.slotTime, { color: theme.text }]}>
                      {slot.time}
                    </Text>
                    <Text
                      style={[
                        styles.slotLabel,
                        {
                          color: active
                            ? theme.onPrimaryContainer
                            : theme.textMuted,
                        },
                      ]}
                    >
                      {isHi ? slot.labelHi : slot.labelEn}
                    </Text>
                  </View>
                  <CheckCircle2
                    size={16}
                    color={active ? theme.primary : 'transparent'}
                  />
                </TouchableOpacity>
              );
            })}
          </View>

          {/* Puja Location, Address & 1-Tap GPS Pin Card */}
          <View
            style={[
              styles.card,
              { backgroundColor: theme.surface, borderColor: theme.border },
            ]}
          >
            <View style={styles.cardHeaderRow}>
              <MapPin size={17} color={theme.primary} />
              <Text style={[styles.cardTitle, { color: theme.text, marginBottom: 0 }]}>
                {isHi ? 'पूजा का स्थान एवं पता' : 'Puja Address & GPS Pin'}
              </Text>
            </View>
            <Text style={[styles.cardSub, { color: theme.textMuted, marginTop: 4 }]}>
              {isHi
                ? 'GPS पिन करने से आचार्य जी Google Maps से सीधे आपके घर पहुँच सकेंगे:'
                : 'Pinning GPS lets your verified Acharya navigate directly via Maps:'}
            </Text>

            {/* 1-Tap GPS Pin Button / Confirmed Banner */}
            {devoteeLat !== null && devoteeLng !== null ? (
              <View
                style={[
                  styles.gpsPinnedBox,
                  {
                    backgroundColor: 'rgba(22, 163, 74, 0.12)',
                    borderColor: theme.success,
                  },
                ]}
              >
                <CheckCircle2 size={17} color={theme.success} />
                <View style={{ flex: 1 }}>
                  <Text style={[styles.gpsPinnedTitle, { color: theme.success }]}>
                    {isHi ? 'सटीक GPS लोकेशन पिन हो गई' : 'Exact GPS Location Pinned'}
                  </Text>
                  <Text style={[styles.gpsPinnedCoords, { color: theme.textSecondary }]}>
                    {devoteeLat.toFixed(5)}, {devoteeLng.toFixed(5)}
                  </Text>
                </View>
                <TouchableOpacity
                  onPress={() => {
                    setDevoteeLat(null);
                    setDevoteeLng(null);
                  }}
                  style={styles.clearGpsBtn}
                >
                  <X size={15} color={theme.textMuted} />
                </TouchableOpacity>
              </View>
            ) : (
              <TouchableOpacity
                onPress={handlePinGpsLocation}
                disabled={pinningGps}
                style={[
                  styles.gpsBtn,
                  {
                    backgroundColor: theme.primaryContainer,
                    borderColor: theme.primary,
                  },
                ]}
              >
                {pinningGps ? (
                  <ActivityIndicator size="small" color={theme.primary} />
                ) : (
                  <Navigation size={16} color={theme.primary} />
                )}
                <Text style={[styles.gpsBtnText, { color: theme.onPrimaryContainer }]}>
                  {pinningGps
                    ? isHi
                      ? 'GPS लोकेशन ली जा रही है...'
                      : 'Capturing GPS Coordinates...'
                    : isHi
                    ? '1-टैप वर्तमान GPS लोकेशन पिन करें'
                    : '1-Tap Pin Current GPS Location'}
                </Text>
              </TouchableOpacity>
            )}

            {gpsNotice && (
              <Text style={[styles.gpsNoticeText, { color: theme.textMuted }]}>
                {gpsNotice}
              </Text>
            )}

            <View style={styles.inputGroup}>
              <Text style={[styles.inputLabel, { color: theme.textSecondary }]}>
                {isHi ? 'शहर / कस्बा / पिन कोड *' : 'City / Town / PIN *'}
              </Text>
              <TextInput
                value={city}
                onChangeText={setCity}
                placeholder={isHi ? 'जैसे: कोलकाता या वाराणसी' : 'e.g. Kolkata or Varanasi'}
                placeholderTextColor={theme.textMuted}
                style={[
                  styles.input,
                  {
                    borderColor: theme.border,
                    color: theme.text,
                    backgroundColor: theme.surfaceSubtle,
                  },
                ]}
              />
            </View>

            <View style={styles.inputGroup}>
              <Text style={[styles.inputLabel, { color: theme.textSecondary }]}>
                {isHi
                  ? 'पूरा पता (मकान नं., गली, मोहल्ला) *'
                  : 'Complete Address (House/Flat, Street, Area) *'}
              </Text>
              <TextInput
                value={address}
                onChangeText={setAddress}
                placeholder={
                  isHi
                    ? 'जैसे: फ्लैट 4B, सेक्टर 5, सॉल्ट लेक'
                    : 'e.g. Flat 4B, Sector V, Salt Lake'
                }
                placeholderTextColor={theme.textMuted}
                multiline
                style={[
                  styles.input,
                  styles.multilineInput,
                  {
                    borderColor: theme.border,
                    color: theme.text,
                    backgroundColor: theme.surfaceSubtle,
                  },
                ]}
              />
            </View>

            <View style={styles.inputGroup}>
              <Text style={[styles.inputLabel, { color: theme.textSecondary }]}>
                {isHi ? 'आसपास का लैंडमार्क (वैकल्पिक)' : 'Nearby Landmark (Optional)'}
              </Text>
              <TextInput
                value={landmark}
                onChangeText={setLandmark}
                placeholder={isHi ? 'जैसे: शिव मंदिर के पास' : 'e.g. Near Shiv Mandir'}
                placeholderTextColor={theme.textMuted}
                style={[
                  styles.input,
                  {
                    borderColor: theme.border,
                    color: theme.text,
                    backgroundColor: theme.surfaceSubtle,
                  },
                ]}
              />
            </View>
          </View>

          {/* Yajman & Gotra Sankalp Form */}
          <View
            style={[
              styles.card,
              { backgroundColor: theme.surface, borderColor: theme.border },
            ]}
          >
            <Text style={[styles.cardTitle, { color: theme.text }]}>
              {isHi ? 'संकल्प विवरण (यजमान)' : 'Sankalp Details (Yajman)'}
            </Text>
            <Text style={[styles.cardSub, { color: theme.textMuted }]}>
              {isHi
                ? 'पूजा के समय संकल्प में बोले जाने वाले विवरण:'
                : 'Details used by Pandit ji during Vedic Sankalp:'}
            </Text>

            <View style={styles.inputGroup}>
              <Text style={[styles.inputLabel, { color: theme.textSecondary }]}>
                {isHi ? 'यजमान का नाम (मुख्य व्यक्ति) *' : 'Yajman Full Name *'}
              </Text>
              <TextInput
                value={yajmanName}
                onChangeText={setYajmanName}
                placeholder={isHi ? 'जैसे: राजेश कुमार' : 'e.g. Rajesh Kumar'}
                placeholderTextColor={theme.textMuted}
                style={[
                  styles.input,
                  {
                    borderColor: theme.border,
                    color: theme.text,
                    backgroundColor: theme.surfaceSubtle,
                  },
                ]}
              />
            </View>

            <View style={styles.inputGroup}>
              <Text style={[styles.inputLabel, { color: theme.textSecondary }]}>
                {isHi ? 'गोत्र (यदि ज्ञात हो)' : 'Gotra (Optional)'}
              </Text>
              <TextInput
                value={gotra}
                onChangeText={setGotra}
                placeholder={
                  isHi
                    ? 'जैसे: भारद्वाज, कश्यप, वत्स'
                    : 'e.g. Bharadwaj, Kashyap, Vatsa'
                }
                placeholderTextColor={theme.textMuted}
                style={[
                  styles.input,
                  {
                    borderColor: theme.border,
                    color: theme.text,
                    backgroundColor: theme.surfaceSubtle,
                  },
                ]}
              />
            </View>

            <View style={styles.inputGroup}>
              <Text style={[styles.inputLabel, { color: theme.textSecondary }]}>
                {isHi
                  ? 'विशेष मनोकामना / निर्देश (वैकल्पिक)'
                  : 'Special Intent / Note (Optional)'}
              </Text>
              <TextInput
                value={specialIntent}
                onChangeText={setSpecialIntent}
                placeholder={
                  isHi ? 'जैसे: नए घर में सुख-शांति' : 'e.g. Family peace & prosperity'
                }
                placeholderTextColor={theme.textMuted}
                style={[
                  styles.input,
                  {
                    borderColor: theme.border,
                    color: theme.text,
                    backgroundColor: theme.surfaceSubtle,
                  },
                ]}
              />
            </View>
          </View>

          {/* 20/80 Price Breakdown Card */}
          <View
            style={[
              styles.card,
              { backgroundColor: theme.surface, borderColor: theme.border },
            ]}
          >
            <Text style={[styles.cardTitle, { color: theme.text }]}>
              {isHi ? 'दक्षिणा विवरण (20/80 भुगतान)' : 'Dakshina Breakdown (20/80 Plan)'}
            </Text>

            <View style={styles.priceRow}>
              <Text style={[styles.priceLabel, { color: theme.textSecondary }]}>
                {isHi ? 'पूजा दक्षिणा' : 'Puja Dakshina'}
              </Text>
              <Text style={[styles.priceVal, { color: theme.text }]}>
                ₹{ritual.price_without_samagri.toLocaleString('en-IN')}
              </Text>
            </View>

            <View style={styles.priceRow}>
              <Text style={[styles.priceLabel, { color: theme.textSecondary }]}>
                {isHi ? 'सामग्री व्यवस्था' : 'Samagri Kit'}
              </Text>
              <Text
                style={[
                  styles.priceVal,
                  { color: withSamagri ? theme.primary : theme.textMuted },
                ]}
              >
                {withSamagri
                  ? `+₹${samagriAddon.toLocaleString('en-IN')}`
                  : isHi
                  ? 'शामिल नहीं'
                  : 'Excluded'}
              </Text>
            </View>

            <View style={[styles.totalRow, { borderTopColor: theme.border }]}>
              <Text style={[styles.totalLabel, { color: theme.text }]}>
                {isHi ? 'कुल दक्षिणा' : 'Total Dakshina'}
              </Text>
              <Text style={[styles.totalVal, { color: theme.primary }]}>
                ₹{price.toLocaleString('en-IN')}
              </Text>
            </View>

            <View
              style={[
                styles.splitBox,
                {
                  backgroundColor: theme.primaryContainer,
                  borderColor: theme.primary,
                },
              ]}
            >
              <View style={styles.splitHeader}>
                <CheckCircle2 size={15} color={theme.primary} />
                <Text
                  style={[styles.splitBoxTitle, { color: theme.onPrimaryContainer }]}
                >
                  {isHi
                    ? '20% एडवांस (अभी भुगतान करें)'
                    : '20% Advance Online (Pay Now)'}
                </Text>
                <Text style={[styles.splitBoxPrice, { color: theme.primary }]}>
                  ₹{advancePayment.toLocaleString('en-IN')}
                </Text>
              </View>
              <Text style={[styles.splitBoxDesc, { color: theme.onPrimaryContainer }]}>
                {isHi
                  ? 'आचार्य की पुष्टि एवं सामग्री पैकेट भेजने के लिए सुरक्षित एडवांस।'
                  : 'Secures your Acharya booking & dispatches samagri.'}
              </Text>
            </View>

            <View
              style={[
                styles.splitBox,
                { backgroundColor: theme.surfaceSubtle, borderColor: theme.border },
              ]}
            >
              <View style={styles.splitHeader}>
                <Info size={15} color={theme.textSecondary} />
                <Text style={[styles.splitBoxTitle, { color: theme.text }]}>
                  {isHi
                    ? '80% पूजा के बाद (पंडित जी को दें)'
                    : '80% Balance After Puja (Pay Acharya)'}
                </Text>
                <Text style={[styles.splitBoxPrice, { color: theme.text }]}>
                  ₹{balancePayment.toLocaleString('en-IN')}
                </Text>
              </View>
              <Text style={[styles.splitBoxDesc, { color: theme.textMuted }]}>
                {isHi
                  ? 'पूजा संपन्न होने के बाद नकद या UPI द्वारा सीधे आचार्य जी को दें।'
                  : 'Pay directly to Pandit ji via Cash or UPI once puja is complete.'}
              </Text>
            </View>
          </View>

          {formError && (
            <View
              style={[
                styles.errorBox,
                { borderColor: theme.error, backgroundColor: theme.surface },
              ]}
            >
              <AlertCircle size={16} color={theme.error} />
              <Text style={[styles.errorText, { color: theme.error }]}>
                {formError}
              </Text>
            </View>
          )}

          {/* Confirm Button */}
          <TouchableOpacity
            onPress={handleConfirmBooking}
            disabled={bookingInProcess}
            style={[styles.bookBtn, { backgroundColor: theme.primary }]}
          >
            {bookingInProcess ? (
              <ActivityIndicator color={theme.onPrimary} />
            ) : (
              <>
                <Text style={[styles.bookBtnText, { color: theme.onPrimary }]}>
                  {isHi
                    ? `बुकिंग करें • ₹${advancePayment.toLocaleString('en-IN')} एडवांस`
                    : `Book Now • ₹${advancePayment.toLocaleString('en-IN')} Advance`}
                </Text>
                <ChevronRight size={18} color={theme.onPrimary} />
              </>
            )}
          </TouchableOpacity>
        </ScrollView>
      </SafeAreaView>

      {/* Booking Confirmed Modal */}
      <Modal
        visible={!!confirmedPin}
        transparent
        animationType="fade"
        onRequestClose={() => setConfirmedPin(null)}
      >
        <Pressable style={styles.modalBackdrop} onPress={() => {}}>
          <View
            style={[
              styles.modalCard,
              { backgroundColor: theme.surface, borderColor: theme.border },
            ]}
          >
            <View
              style={[
                styles.successIconWrap,
                { backgroundColor: theme.primaryContainer },
              ]}
            >
              <CheckCircle2 size={32} color={theme.success} />
            </View>
            <Text style={[styles.modalTitle, { color: theme.text }]}>
              {isHi ? 'बुकिंग सफलतापूर्वक दर्ज!' : 'Booking Requested!'}
            </Text>
            <Text style={[styles.modalDesc, { color: theme.textSecondary }]}>
              {isHi
                ? 'आपके क्षेत्र के सत्यापित आचार्यों को सूचना भेज दी गई है। पूजा शुरू करने के लिए यह 4 अंकों का पिन सुरक्षित रखें:'
                : 'Verified Acharyas in your area have been notified. Keep this 4-digit Start PIN ready when Pandit ji arrives:'}
            </Text>
            <View
              style={[
                styles.pinBox,
                {
                  backgroundColor: theme.primaryContainer,
                  borderColor: theme.primary,
                },
              ]}
            >
              <Text style={[styles.pinLabel, { color: theme.onPrimaryContainer }]}>
                {isHi ? 'आगमन पिन (Start PIN)' : 'ARRIVAL START PIN'}
              </Text>
              <Text style={[styles.pinDigits, { color: theme.primary }]}>
                {confirmedPin}
              </Text>
            </View>
            <TouchableOpacity
              onPress={() => {
                setConfirmedPin(null);
                router.replace('/(tabs)/bookings');
              }}
              style={[styles.modalBtn, { backgroundColor: theme.primary }]}
            >
              <Text style={[styles.modalBtnText, { color: theme.onPrimary }]}>
                {isHi ? 'मेरी बुकिंग देखें' : 'View My Bookings'}
              </Text>
            </TouchableOpacity>
          </View>
        </Pressable>
      </Modal>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  safeArea: { flex: 1 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 20 },
  backButtonText: { marginTop: 12 },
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
  backBtn: { padding: 4 },
  headerTitle: { fontSize: 16.5, fontWeight: '800', flex: 1, marginLeft: 12 },
  themeToggle: { padding: 6 },
  scrollContent: {
    width: '100%',
    maxWidth: 560,
    alignSelf: 'center',
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 40,
  },
  heroCard: {
    height: 195,
    borderRadius: 18,
    borderWidth: 1,
    overflow: 'hidden',
    position: 'relative',
    marginBottom: 16,
  },
  heroImage: { width: '100%', height: '100%' },
  imagePlaceholder: {
    width: '100%',
    height: '100%',
    justifyContent: 'center',
    alignItems: 'center',
  },
  heroOverlay: { position: 'absolute', top: 12, left: 12, right: 12 },
  badgeRow: { flexDirection: 'row', gap: 6 },
  panchangBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#D97706',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  badgeText: { color: '#FFF', fontSize: 10.5, fontWeight: '800' },
  titleSection: { marginBottom: 18 },
  title: { fontSize: 24, fontWeight: '800', marginBottom: 4 },
  subtitle: { fontSize: 13.5, fontWeight: '600', marginBottom: 12 },
  metaRow: { flexDirection: 'row', gap: 8, marginBottom: 14 },
  metaPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
  },
  metaText: { fontSize: 12.5, fontWeight: '700' },
  desc: { fontSize: 14, lineHeight: 20 },
  card: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 16,
    marginBottom: 16,
  },
  cardHeaderRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  cardTitle: { fontSize: 16, fontWeight: '800', marginBottom: 4 },
  cardSub: { fontSize: 12.5, marginBottom: 12 },
  toggleContainer: { gap: 10, marginBottom: 12 },
  toggleOption: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    padding: 12,
    borderRadius: 12,
  },
  toggleTexts: {
    flex: 1,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  toggleLabel: { fontSize: 13.5, fontWeight: '700' },
  togglePrice: { fontSize: 14.5, fontWeight: '800' },
  samagriListWrap: { padding: 12, borderRadius: 12, marginTop: 4 },
  samagriListTitle: { fontSize: 13, fontWeight: '800', marginBottom: 8 },
  samagriGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  samagriItem: { fontSize: 12, width: '48%', marginBottom: 2 },
  dateStrip: { gap: 8, paddingBottom: 14 },
  dateChip: {
    width: 72,
    paddingVertical: 10,
    paddingHorizontal: 6,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
  },
  dateChipWeekday: { fontSize: 10.5, fontWeight: '700', marginBottom: 3 },
  dateChipNum: { fontSize: 18, fontWeight: '900' },
  dateChipMonth: { fontSize: 11, fontWeight: '700', marginTop: 1 },
  slotCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    marginBottom: 8,
  },
  slotTime: { fontSize: 13.5, fontWeight: '800', marginBottom: 1 },
  slotLabel: { fontSize: 11.5, fontWeight: '600' },
  gpsBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    height: 44,
    borderRadius: 12,
    borderWidth: 1,
    marginBottom: 12,
  },
  gpsBtnText: { fontSize: 13.5, fontWeight: '800' },
  gpsPinnedBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 12,
  },
  gpsPinnedTitle: { fontSize: 13, fontWeight: '800' },
  gpsPinnedCoords: { fontSize: 11.5, fontWeight: '600', marginTop: 1 },
  clearGpsBtn: { padding: 4 },
  gpsNoticeText: { fontSize: 12, lineHeight: 17, marginBottom: 10 },
  inputGroup: { marginBottom: 12 },
  inputLabel: { fontSize: 12.5, fontWeight: '700', marginBottom: 6 },
  input: {
    height: 44,
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 12,
    fontSize: 14,
  },
  multilineInput: {
    height: 76,
    paddingTop: 10,
    textAlignVertical: 'top',
  },
  priceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  priceLabel: { fontSize: 13.5, fontWeight: '600' },
  priceVal: { fontSize: 14, fontWeight: '700' },
  totalRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    paddingTop: 12,
    marginBottom: 14,
  },
  totalLabel: { fontSize: 15, fontWeight: '800' },
  totalVal: { fontSize: 18, fontWeight: '800' },
  splitBox: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
    marginBottom: 10,
  },
  splitHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 4 },
  splitBoxTitle: { fontSize: 12.5, fontWeight: '800', flex: 1 },
  splitBoxPrice: { fontSize: 13.5, fontWeight: '800' },
  splitBoxDesc: { fontSize: 11.5, lineHeight: 16 },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    marginBottom: 12,
  },
  errorText: { fontSize: 13, fontWeight: '700', flex: 1 },
  bookBtn: {
    height: 52,
    borderRadius: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 4,
  },
  bookBtnText: { fontSize: 15, fontWeight: '800' },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.58)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  modalCard: {
    width: '100%',
    maxWidth: 390,
    borderRadius: 22,
    borderWidth: 1,
    padding: 22,
    alignItems: 'center',
  },
  successIconWrap: {
    width: 60,
    height: 60,
    borderRadius: 30,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  modalTitle: { fontSize: 20, fontWeight: '800', marginBottom: 8, textAlign: 'center' },
  modalDesc: { fontSize: 13.5, lineHeight: 19, textAlign: 'center', marginBottom: 16 },
  pinBox: {
    width: '100%',
    borderRadius: 14,
    borderWidth: 1,
    paddingVertical: 14,
    alignItems: 'center',
    marginBottom: 18,
  },
  pinLabel: { fontSize: 11, fontWeight: '800', letterSpacing: 0.8, marginBottom: 4 },
  pinDigits: { fontSize: 30, fontWeight: '900', letterSpacing: 6 },
  modalBtn: {
    width: '100%',
    height: 48,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalBtnText: { fontSize: 15, fontWeight: '800' },
  prefCard: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 14,
    marginBottom: 14,
    gap: 8,
  },
  prefCardTop: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  prefCardTitle: { flex: 1, fontSize: 14, fontWeight: '800' },
  prefDismissBtn: { padding: 4 },
  prefCardSub: { fontSize: 12.5, lineHeight: 17 },
  prefStatusRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  prefStatusText: { fontSize: 12.5, fontWeight: '700' },
  prefActionRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 2,
  },
  prefPoolBtn: {
    alignSelf: 'flex-start',
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  prefPoolBtnText: { fontSize: 12, fontWeight: '700' },
  switchBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.58)',
    justifyContent: 'flex-end',
  },
  switchSheet: {
    maxHeight: '80%',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderWidth: 1,
    borderBottomWidth: 0,
    overflow: 'hidden',
  },
  switchHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderBottomWidth: 1,
  },
  switchTitle: { fontSize: 17, fontWeight: '800' },
  switchSub: { fontSize: 12.5, marginTop: 2 },
  switchCloseBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  switchSearchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginHorizontal: 16,
    marginTop: 12,
    marginBottom: 8,
    paddingHorizontal: 12,
    height: 42,
    borderRadius: 12,
    borderWidth: 1,
  },
  switchSearchInput: { flex: 1, fontSize: 13.5 },
  switchList: { padding: 16, paddingTop: 6, paddingBottom: 30, gap: 9 },
  switchEmpty: { textAlign: 'center', fontSize: 13, marginVertical: 24 },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    padding: 10,
    borderRadius: 13,
    borderWidth: 1,
  },
  switchThumb: { width: 46, height: 46, borderRadius: 10 },
  switchThumbFallback: {
    width: 46,
    height: 46,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  switchRowTitle: { fontSize: 14, fontWeight: '800' },
  switchRowMeta: { fontSize: 12, marginTop: 2 },
});