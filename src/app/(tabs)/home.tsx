import React, { useEffect, useMemo, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Image,
  Modal,
  Pressable,
  ActivityIndicator,
} from 'react-native';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { StatusBar } from 'expo-status-bar';
import {
  MapPin,
  ChevronDown,
  Sun,
  Moon,
  Search,
  Sparkles,
  ArrowRight,
  Clock,
  ShieldCheck,
  Star,
  Flame,
  Home,
  BookOpen,
  Heart,
  Compass,
  Award,
  X,
  Navigation,
  Check,
} from 'lucide-react-native';
import { useAppSettings } from '../../context/AppSettingsContext';
import { supabase } from '../../lib/supabase';
import {
  getCurrentCoordinates,
  reverseGeocodeLocation,
} from '../../lib/location';

type RitualCategory = 'all' | 'home-pujas' | 'sanskar' | 'shanti-jaap' | 'paths-havan';

interface RitualItem {
  id: string;
  nameEn: string;
  nameHi: string;
  category: Exclude<RitualCategory, 'all'>;
  price: number;
  duration: string;
  icon: 'home' | 'book' | 'flame' | 'sparkles' | 'heart' | 'compass';
  accent: [string, string];
  imageUrl?: string | null;
}

interface PriestCardItem {
  avatarUrl?: string | null;
  id: string;
  fullName: string;
  city: string;
  experienceYears: number;
  rating: string;
  qualification: string;
}

const DEFAULT_RITUALS: RitualItem[] = [
  {
    id: 'griha-pravesh',
    nameEn: 'Griha Pravesh',
    nameHi: 'गृह प्रवेश',
    category: 'home-pujas',
    price: 3800,
    duration: '2.5 hrs',
    icon: 'home',
    accent: ['#C2410C', '#F59E0B'],
  },
  {
    id: 'satyanarayan-katha',
    nameEn: 'Satyanarayan Katha',
    nameHi: 'सत्यनारायण कथा',
    category: 'home-pujas',
    price: 1500,
    duration: '2 hrs',
    icon: 'book',
    accent: ['#B45309', '#FBBF24'],
  },
  {
    id: 'ganesh-puja',
    nameEn: 'Ganesh Puja',
    nameHi: 'गणेश पूजा',
    category: 'home-pujas',
    price: 1100,
    duration: '1.5 hrs',
    icon: 'sparkles',
    accent: ['#DC2626', '#F59E0B'],
  },
  {
    id: 'lakshmi-puja',
    nameEn: 'Lakshmi Puja',
    nameHi: 'लक्ष्मी पूजा',
    category: 'home-pujas',
    price: 1800,
    duration: '2 hrs',
    icon: 'sparkles',
    accent: ['#9A3412', '#FBBF24'],
  },
  {
    id: 'namkaran-sanskar',
    nameEn: 'Namkaran Sanskar',
    nameHi: 'नामकरण संस्कार',
    category: 'sanskar',
    price: 2300,
    duration: '1.5 hrs',
    icon: 'heart',
    accent: ['#BE123C', '#FB923C'],
  },
  {
    id: 'mundan-sanskar',
    nameEn: 'Mundan Sanskar',
    nameHi: 'मुंडन संस्कार',
    category: 'sanskar',
    price: 1600,
    duration: '1.5 hrs',
    icon: 'heart',
    accent: ['#C2410C', '#FDBA74'],
  },
  {
    id: 'vivah-puja',
    nameEn: 'Vivah Sanskar',
    nameHi: 'विवाह संस्कार',
    category: 'sanskar',
    price: 8500,
    duration: '4 hrs',
    icon: 'sparkles',
    accent: ['#9F1239', '#F59E0B'],
  },
  {
    id: 'rudrabhishek',
    nameEn: 'Rudrabhishek Puja',
    nameHi: 'रुद्राभिषेक पूजा',
    category: 'shanti-jaap',
    price: 2600,
    duration: '2 hrs',
    icon: 'flame',
    accent: ['#7C2D12', '#EA580C'],
  },
  {
    id: 'mrityunjaya-jaap',
    nameEn: 'Mrityunjaya Jaap',
    nameHi: 'महामृत्युंजय जाप',
    category: 'shanti-jaap',
    price: 5800,
    duration: '4 hrs',
    icon: 'flame',
    accent: ['#78350F', '#D97706'],
  },
  {
    id: 'navagraha-shanti',
    nameEn: 'Navagraha Shanti',
    nameHi: 'नवग्रह शांति',
    category: 'shanti-jaap',
    price: 3300,
    duration: '2.5 hrs',
    icon: 'compass',
    accent: ['#92400E', '#F59E0B'],
  },
  {
    id: 'vastu-shanti-havan',
    nameEn: 'Vastu Shanti Havan',
    nameHi: 'वास्तु शांति हवन',
    category: 'paths-havan',
    price: 4900,
    duration: '3 hrs',
    icon: 'flame',
    accent: ['#9A3412', '#EA580C'],
  },
  {
    id: 'sundarkand-path',
    nameEn: 'Sundarkand Path',
    nameHi: 'सुंदरकांड पाठ',
    category: 'paths-havan',
    price: 1900,
    duration: '2.5 hrs',
    icon: 'book',
    accent: ['#B45309', '#EA580C'],
  },
];

const POPULAR_CITIES = [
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

const CATEGORIES: { key: RitualCategory; en: string; hi: string }[] = [
  { key: 'all', en: 'All', hi: 'सभी' },
  { key: 'home-pujas', en: 'Home Pujas', hi: 'गृह पूजा' },
  { key: 'sanskar', en: 'Sanskar', hi: 'संस्कार' },
  { key: 'shanti-jaap', en: 'Shanti & Jaap', hi: 'शांति एवं जाप' },
  { key: 'paths-havan', en: 'Paths & Havan', hi: 'पाठ एवं हवन' },
];

function getTodayMuhurat(isHi: boolean) {
  const now = new Date();
  const dayIndex = now.getDay();
  const dateLabel = now.toLocaleDateString(isHi ? 'hi-IN' : 'en-IN', {
    weekday: 'long',
    day: 'numeric',
    month: 'short',
  });
  const dailyPlan = [
    { en: 'Surya Dev Sankalp', hi: 'सूर्य देव संकल्प', time: '06:18 AM' },
    { en: 'Somvar Rudra Sankalp', hi: 'सोमवार रुद्र संकल्प', time: '06:15 AM' },
    { en: 'Mangalvar Hanuman Sankalp', hi: 'मंगलवार हनुमान संकल्प', time: '06:20 AM' },
    { en: 'Budhvar Ganesh Sankalp', hi: 'बुधवार गणेश संकल्प', time: '06:14 AM' },
    { en: 'Guruvar Vishnu Sankalp', hi: 'गुरुवार विष्णु संकल्प', time: '06:12 AM' },
    { en: 'Shukravar Lakshmi Sankalp', hi: 'शुक्रवार लक्ष्मी संकल्प', time: '06:16 AM' },
    { en: 'Shanivar Shanti Sankalp', hi: 'शनिवार शांति संकल्प', time: '06:22 AM' },
  ][dayIndex];

  return {
    dateLabel,
    title: isHi ? dailyPlan.hi : dailyPlan.en,
    time: dailyPlan.time,
  };
}

export default function DevoteeHomeScreen() {
  const router = useRouter();
  const { theme, themeMode, toggleTheme, language, setLanguage } = useAppSettings();

  const [selectedCity, setSelectedCity] = useState('');
  const [locationModalOpen, setLocationModalOpen] = useState(false);
  const [locationInput, setLocationInput] = useState('');
  const [detectingLoc, setDetectingLoc] = useState(false);
  const [locationHint, setLocationHint] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [activeCategory, setActiveCategory] = useState<RitualCategory>('all');
  const [rituals, setRituals] = useState<RitualItem[]>(DEFAULT_RITUALS);
  const [priests, setPriests] = useState<PriestCardItem[]>([]);
  const [loadingPriests, setLoadingPriests] = useState(true);

  const isHi = language === 'hi';
  const todayMuhurat = useMemo(() => getTodayMuhurat(isHi), [isHi]);

  const openRitualDetail = (ritualSlug: string) => {
    router.push({ pathname: '/ritual/[id]', params: { id: ritualSlug } });
  };

  const saveCityToProfile = async (cityLabel: string) => {
    setSelectedCity(cityLabel);
    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (user) {
        await supabase.from('profiles').update({ city: cityLabel }).eq('id', user.id);
      }
    } catch {
      // Keep local selection even if offline
    }
  };

  useEffect(() => {
    const loadInitialData = async () => {
      try {
        const {
          data: { user },
        } = await supabase.auth.getUser();

        if (user) {
          const { data: profile } = await supabase
            .from('profiles')
            .select('city')
            .eq('id', user.id)
            .maybeSingle();

          if (profile?.city) setSelectedCity(profile.city);
        }

        const { data: ritualRows } = await supabase
          .from('rituals')
          .select('*')
          .eq('is_active', true)
          .order('display_order', { ascending: true });

        if (ritualRows && ritualRows.length > 0) {
          const mapped: RitualItem[] = ritualRows.map((row: any, idx: number) => {
            const fallback =
              DEFAULT_RITUALS.find((d) => d.id === row.slug) ||
              DEFAULT_RITUALS[idx % DEFAULT_RITUALS.length];
            const rawCat = String(row.category || '').toLowerCase();
            let category: Exclude<RitualCategory, 'all'> = fallback.category;
            if (rawCat.includes('home') || rawCat.includes('griha')) category = 'home-pujas';
            else if (rawCat.includes('sanskar')) category = 'sanskar';
            else if (rawCat.includes('shanti') || rawCat.includes('jaap')) category = 'shanti-jaap';
            else if (rawCat.includes('path') || rawCat.includes('havan')) category = 'paths-havan';

            const mins = Number(row.duration_mins || 120);
            const hrs = (mins / 60).toFixed(1).replace('.0', '');

            return {
              id: String(row.slug || row.id),
              nameEn: row.title_en || fallback.nameEn,
              nameHi: row.title_hi || fallback.nameHi,
              category,
              price: Number(row.price_without_samagri ?? row.price_with_samagri ?? fallback.price),
              duration: `${hrs} hrs`,
              icon: fallback.icon,
              accent: fallback.accent,
              imageUrl: row.image_url || null,
            };
          });
          setRituals(mapped);
        }

        // Load ONLY real, admin-approved priests from Supabase (zero demo records)
        const { data: priestRows } = await supabase
          .from('priest_profiles')
          .select('id, full_name, city, experience_years, vedic_qualification, avatar_url')
          .eq('verification_status', 'approved')
          .limit(10);

        if (priestRows && priestRows.length > 0) {
          setPriests(
            priestRows.map((p: any) => ({
              id: p.id,
              fullName: p.full_name,
              city: p.city || 'India',
              experienceYears: p.experience_years || 0,
              rating: '5.0',
              qualification: p.vedic_qualification || 'Verified Acharya',
              avatarUrl: p.avatar_url ?? null,
            }))
          );
        } else {
          setPriests([]);
        }
      } catch {
        setPriests([]);
      } finally {
        setLoadingPriests(false);
      }
    };

    loadInitialData();
  }, []);

  const handleDetectGPSLocation = async () => {
    setLocationHint(null);
    setDetectingLoc(true);

    try {
      const result = await getCurrentCoordinates();
      if (!result.coords) {
        if (result.permissionDenied) {
          setLocationHint(
            isHi
              ? 'लोकेशन अनुमति अस्वीकृत। कृपया फोन सेटिंग में GPS अनुमति दें या शहर/पिन कोड लिखें।'
              : result.error || 'Location permission denied. You can type any town, village, or 6-digit PIN code below.'
          );
        } else if (result.lowAccuracy) {
          setLocationHint(
            isHi
              ? 'अनुमानित नेटवर्क लोकेशन मिली। कृपया अपना शहर या 6 अंकों का पिन कोड मैन्युअल रूप से चुनें।'
              : result.error || 'Approximate network location detected. Please enter your city or 6-digit PIN code manually.'
          );
        } else {
          setLocationHint(
            isHi
              ? 'GPS सिग्नल नहीं मिला। कृपया लोकेशन चालू करें या अपना शहर/पिन कोड लिखें।'
              : result.error || 'GPS is unavailable here. Please enter your town, city, or 6-digit PIN code.'
          );
        }
        return;
      }

      const resolved = await reverseGeocodeLocation(
        result.coords.latitude,
        result.coords.longitude
      );
      const place = resolved?.city || resolved?.street || '';
      const state = resolved?.state || '';
      const label = place
        ? state && !place.toLowerCase().includes(state.toLowerCase())
          ? place + ', ' + state
          : place
        : resolved?.formatted || '';

      if (label) {
        await saveCityToProfile(label);
        setLocationModalOpen(false);
      } else {
        setLocationHint(
          isHi
            ? 'स्थान पहचाना नहीं जा सका। कृपया शहर या पिन कोड दर्ज करें।'
            : 'Could not resolve place name. Please enter your city or PIN code.'
        );
      }
    } catch {
      setLocationHint(
        isHi
          ? 'नेटवर्क त्रुटि। कृपया अपना शहर या 6 अंकों का पिन कोड लिखें।'
          : 'Network issue while detecting location. Please type your city or PIN code.'
      );
    } finally {
      setDetectingLoc(false);
    }
  };

  const handleApplyManualLocation = async () => {
    const raw = locationInput.trim();
    if (!raw) return;
    setLocationHint(null);

    if (/^\d{6}$/.test(raw)) {
      setDetectingLoc(true);
      try {
        const res = await fetch(`https://api.postalpincode.in/pincode/${raw}`);
        const json = await res.json();
        const office = json?.[0]?.PostOffice?.[0];
        if (office) {
          const area = office.Block && office.Block !== 'NA' ? office.Block : office.Name;
          const label = `${area}, ${office.District} (${raw})`;
          await saveCityToProfile(label);
          setLocationInput('');
          setLocationModalOpen(false);
        } else {
          setLocationHint(
            isHi
              ? 'अमान्य पिन कोड। कृपया सही 6 अंकों का पिन कोड या शहर का नाम लिखें।'
              : 'PIN code not found. Please check the 6 digits or type your town/city name.'
          );
        }
      } catch {
        await saveCityToProfile(`PIN ${raw}`);
        setLocationInput('');
        setLocationModalOpen(false);
      } finally {
        setDetectingLoc(false);
      }
      return;
    }

    await saveCityToProfile(raw);
    setLocationInput('');
    setLocationModalOpen(false);
  };

  const filteredRituals = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return rituals.filter((item) => {
      const catMatch = activeCategory === 'all' || item.category === activeCategory;
      const textMatch =
        !q ||
        item.nameEn.toLowerCase().includes(q) ||
        item.nameHi.toLowerCase().includes(q);
      return catMatch && textMatch;
    });
  }, [rituals, activeCategory, searchQuery]);

  const renderRitualIcon = (icon: RitualItem['icon']) => {
    const props = { size: 28, color: '#FFF8E7' };
    switch (icon) {
      case 'home':
        return <Home {...props} />;
      case 'book':
        return <BookOpen {...props} />;
      case 'flame':
        return <Flame {...props} />;
      case 'heart':
        return <Heart {...props} />;
      case 'compass':
        return <Compass {...props} />;
      default:
        return <Sparkles {...props} />;
    }
  };

  return (
    <LinearGradient colors={theme.bgGradient} style={styles.container}>
      <StatusBar style={theme.statusBarStyle} />
      <SafeAreaView style={styles.safeArea} edges={['top']}>
        {/* Top Utility Header */}
        <View
          style={[
            styles.topHeaderOuter,
            { backgroundColor: theme.bg, borderBottomColor: theme.border },
          ]}
        >
          <View style={styles.topHeaderInner}>
            <TouchableOpacity
              onPress={() => {
                setLocationHint(null);
                setLocationModalOpen(true);
              }}
              style={[
                styles.cityPill,
                { backgroundColor: theme.surface, borderColor: theme.border },
              ]}
            >
              <MapPin size={16} color={theme.primary} />
              <Text numberOfLines={1} style={[styles.cityText, { color: theme.text }]}>
                {selectedCity || (isHi ? 'लोकेशन चुनें' : 'Set Location')}
              </Text>
              <ChevronDown size={15} color={theme.textMuted} />
            </TouchableOpacity>

            <View style={styles.headerActions}>
              <View
                style={[
                  styles.langSwitch,
                  { backgroundColor: theme.surface, borderColor: theme.border },
                ]}
              >
                <TouchableOpacity
                  onPress={() => setLanguage('en')}
                  style={[
                    styles.langBtn,
                    language === 'en' && { backgroundColor: theme.primary },
                  ]}
                >
                  <Text
                    style={[
                      styles.langBtnText,
                      {
                        color:
                          language === 'en' ? theme.onPrimary : theme.textSecondary,
                      },
                    ]}
                  >
                    EN
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => setLanguage('hi')}
                  style={[
                    styles.langBtn,
                    language === 'hi' && { backgroundColor: theme.primary },
                  ]}
                >
                  <Text
                    style={[
                      styles.langBtnText,
                      {
                        color:
                          language === 'hi' ? theme.onPrimary : theme.textSecondary,
                      },
                    ]}
                  >
                    हिं
                  </Text>
                </TouchableOpacity>
              </View>

              <TouchableOpacity
                onPress={toggleTheme}
                accessibilityLabel="Switch Light or Dark Theme"
                style={[
                  styles.iconBtn,
                  { backgroundColor: theme.surface, borderColor: theme.border },
                ]}
              >
                {themeMode === 'light' ? (
                  <Moon size={18} color={theme.primary} />
                ) : (
                  <Sun size={18} color={theme.primary} />
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>

        <ScrollView
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
        >
          {/* Brand Row */}
          <View style={styles.brandRow}>
            <Text style={[styles.brandTitle, { color: theme.text }]}>
              {isHi ? 'सनातन सेतु' : 'Sanatan Setu'}
            </Text>
            <Text style={[styles.brandSub, { color: theme.primary }]}>
              {isHi ? 'Sanatan Setu' : 'सनातन सेतु'}
            </Text>
          </View>

          {/* Search Bar */}
          <View
            style={[
              styles.searchBar,
              { backgroundColor: theme.surface, borderColor: theme.border },
            ]}
          >
            <Search size={18} color={theme.primary} />
            <TextInput
              value={searchQuery}
              onChangeText={setSearchQuery}
              placeholder={
                isHi
                  ? 'पूजा, हवन या पाठ खोजें...'
                  : 'Search pujas, havans, or sanskars...'
              }
              placeholderTextColor={theme.textMuted}
              style={[styles.searchInput, { color: theme.text }]}
            />
            {searchQuery.length > 0 && (
              <TouchableOpacity onPress={() => setSearchQuery('')}>
                <X size={16} color={theme.textMuted} />
              </TouchableOpacity>
            )}
          </View>

          {/* Featured Auspicious Muhurat Banner */}
          <LinearGradient
            colors={
              theme.isDark
                ? ['#402D00', '#241912', '#3B1E06']
                : ['#9A3412', '#C2410C', '#D97706']
            }
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={[
              styles.muhuratBanner,
              { borderColor: theme.isDark ? 'rgba(251, 191, 36, 0.4)' : '#EA580C' },
            ]}
          >
            <View style={styles.muhuratTopRow}>
              <View style={styles.muhuratLabelWrap}>
                <Sparkles size={14} color="#FDE68A" />
                <Text style={styles.muhuratKicker}>
                  {isHi ? 'शुभ मुहूर्त • पंचांग सत्यापित' : 'AUSPICIOUS MUHURAT • शुभ मुहूर्त'}
                </Text>
              </View>
              <View style={styles.muhuratTimePill}>
                <Text style={styles.muhuratTimeText}>{todayMuhurat.time}</Text>
              </View>
            </View>

            <Text style={styles.muhuratTitle}>
              {todayMuhurat.title} • {todayMuhurat.dateLabel}
            </Text>
            <Text style={styles.muhuratDesc}>
              {isHi
                ? 'सत्यापित वैदिक आचार्य द्वारा संपूर्ण सामग्री सहित घर पर प्रातःकालीन शुभ पूजा बुक करें।'
                : 'Book a verified Vedic Acharya for morning Abhijit Muhurat puja with complete sacred samagri delivered home.'}
            </Text>

            <View style={styles.muhuratFooter}>
              <TouchableOpacity
                onPress={() => openRitualDetail(rituals[0]?.id ?? 'griha-pravesh')}
                style={[
                  styles.muhuratBtn,
                  { backgroundColor: theme.isDark ? '#FBBF24' : '#FFFBF5' },
                ]}
              >
                <Text
                  style={[
                    styles.muhuratBtnText,
                    { color: theme.isDark ? '#261A00' : '#9A3412' },
                  ]}
                >
                  {isHi ? 'मुहूर्त बुक करें' : 'Book Muhurat'}
                </Text>
                <ArrowRight
                  size={15}
                  color={theme.isDark ? '#261A00' : '#9A3412'}
                />
              </TouchableOpacity>
              <Text style={styles.slotsText}>
                {isHi ? '20% एडवांस • सुरक्षित बुकिंग' : '20% Advance • Verified'}
              </Text>
            </View>
          </LinearGradient>

          {/* 4 Category Filter Pills */}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.categoryRow}
          >
            {CATEGORIES.map((cat) => {
              const active = activeCategory === cat.key;
              return (
                <TouchableOpacity
                  key={cat.key}
                  onPress={() => setActiveCategory(cat.key)}
                  style={[
                    styles.categoryPill,
                    {
                      backgroundColor: active ? theme.primary : theme.surface,
                      borderColor: active ? theme.primary : theme.border,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.categoryText,
                      { color: active ? theme.onPrimary : theme.text },
                    ]}
                  >
                    {isHi ? cat.hi : cat.en}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>

          {/* 12 Sacred Rituals 2-Column Grid */}
          <View style={styles.sectionHeader}>
            <Text style={[styles.sectionTitle, { color: theme.text }]}>
              {isHi ? 'पवित्र वैदिक पूजाएँ' : 'Sacred Rituals'}
            </Text>
            <Text style={[styles.sectionMeta, { color: theme.textMuted }]}>
              {filteredRituals.length} {isHi ? 'पूजाएँ' : 'pujas'}
            </Text>
          </View>

          <View style={styles.ritualGrid}>
            {filteredRituals.map((ritual) => (
              <TouchableOpacity
                key={ritual.id}
                activeOpacity={0.86}
                onPress={() => openRitualDetail(ritual.id)}
                style={[
                  styles.ritualCard,
                  { backgroundColor: theme.surface, borderColor: theme.border },
                ]}
              >
                {ritual.imageUrl ? (
                  <Image
                    source={{ uri: ritual.imageUrl }}
                    style={styles.ritualCover}
                    resizeMode="cover"
                  />
                ) : (
                  <LinearGradient
                    colors={ritual.accent}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 1 }}
                    style={styles.ritualCover}
                  >
                    <View style={styles.ritualIconCircle}>
                      {renderRitualIcon(ritual.icon)}
                    </View>
                    <Text style={styles.ritualCoverOm}>ॐ</Text>
                  </LinearGradient>
                )}

                <View style={styles.ritualCardBody}>
                  <Text
                    numberOfLines={1}
                    style={[styles.ritualName, { color: theme.text }]}
                  >
                    {isHi ? ritual.nameHi : ritual.nameEn}
                  </Text>
                  <Text
                    numberOfLines={1}
                    style={[styles.ritualSubName, { color: theme.textSecondary }]}
                  >
                    {isHi ? ritual.nameEn : ritual.nameHi}
                  </Text>

                  <View
                    style={[
                      styles.ritualPriceRow,
                      { borderTopColor: theme.border },
                    ]}
                  >
                    <Text style={[styles.ritualPrice, { color: theme.primary }]}>
                      ₹{ritual.price.toLocaleString('en-IN')}
                    </Text>
                    <View style={styles.durationWrap}>
                      <Clock size={12} color={theme.textMuted} />
                      <Text style={[styles.durationText, { color: theme.textMuted }]}>
                        {ritual.duration}
                      </Text>
                    </View>
                  </View>
                </View>
              </TouchableOpacity>
            ))}
          </View>

          {filteredRituals.length === 0 && (
            <View
              style={[
                styles.emptyBox,
                { backgroundColor: theme.surface, borderColor: theme.border },
              ]}
            >
              <Text style={[styles.emptyText, { color: theme.textSecondary }]}>
                {isHi
                  ? 'इस खोज से कोई पूजा नहीं मिली। कृपया दूसरा शब्द आज़माएँ।'
                  : 'No rituals matched your search. Try another keyword.'}
              </Text>
            </View>
          )}

          {/* Verified Top Priests Section (100% Live Database Only) */}
          <View style={[styles.sectionHeader, { marginTop: 10 }]}>
            <Text style={[styles.sectionTitle, { color: theme.text }]}>
              {isHi ? 'सत्यापित वैदिक आचार्य' : 'Verified Acharyas'}
            </Text>
            <View style={styles.verifiedTag}>
              <ShieldCheck size={14} color={theme.success} />
              <Text style={[styles.verifiedTagText, { color: theme.success }]}>
                {isHi ? '5-चरणीय जांच' : '5-Stage Vetted'}
              </Text>
            </View>
          </View>

          {loadingPriests ? (
            <View
              style={[
                styles.priestEmptyCard,
                { backgroundColor: theme.surface, borderColor: theme.border },
              ]}
            >
              <ActivityIndicator color={theme.primary} />
            </View>
          ) : priests.length > 0 ? (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.priestRow}
            >
              {priests.map((priest) => (
                <TouchableOpacity
                  key={priest.id}
                  activeOpacity={0.85}
                  onPress={() => router.push(`/priest/${priest.id}` as any)}
                  style={[
                    styles.priestCard,
                    { backgroundColor: theme.surface, borderColor: theme.border },
                  ]}
                >
                  <View style={styles.priestTop}>
                    <View
                      style={[
                        styles.priestAvatar,
                        {
                          backgroundColor: theme.primaryContainer,
                          overflow: 'hidden',
                        },
                      ]}
                    >
                      {priest.avatarUrl ? (
                        <Image
                          source={{ uri: priest.avatarUrl }}
                          style={styles.priestAvatarImg}
                          resizeMode="cover"
                        />
                      ) : (
                        <Award size={20} color={theme.primary} />
                      )}
                    </View>
                    <View style={styles.priestInfo}>
                      <View style={styles.priestNameRow}>
                        <Text
                          numberOfLines={1}
                          style={[styles.priestName, { color: theme.text }]}
                        >
                          {priest.fullName}
                        </Text>
                        <ShieldCheck size={14} color={theme.primary} />
                      </View>
                      <Text
                        numberOfLines={1}
                        style={[styles.priestSub, { color: theme.textSecondary }]}
                      >
                        {priest.qualification} • {priest.city}
                      </Text>
                    </View>
                  </View>

                  <View
                    style={[styles.priestFooter, { borderTopColor: theme.border }]}
                  >
                    <View style={styles.ratingWrap}>
                      <Star size={13} color={theme.secondary} fill={theme.secondary} />
                      <Text style={[styles.ratingText, { color: theme.text }]}>
                        {priest.rating}
                      </Text>
                    </View>
                    <Text style={[styles.expText, { color: theme.textMuted }]}>
                      {priest.experienceYears} {isHi ? 'वर्ष अनुभव' : 'yrs exp'}
                    </Text>
                  </View>
                </TouchableOpacity>
              ))}
            </ScrollView>
          ) : (
            <View
              style={[
                styles.priestEmptyCard,
                { backgroundColor: theme.surface, borderColor: theme.border },
              ]}
            >
              <View
                style={[
                  styles.priestEmptyIcon,
                  { backgroundColor: theme.primaryContainer },
                ]}
              >
                <ShieldCheck size={22} color={theme.primary} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.priestEmptyTitle, { color: theme.text }]}>
                  {isHi
                    ? 'सत्यापित आचार्यों की जांच जारी है'
                    : 'Verified Acharyas Onboarding Live'}
                </Text>
                <Text style={[styles.priestEmptyDesc, { color: theme.textSecondary }]}>
                  {isHi
                    ? 'केवल 5-चरणीय वैदिक परीक्षा, साक्षात्कार और पहचान सत्यापन पास करने वाले वास्तविक आचार्य ही यहाँ दिखाई देते हैं।'
                    : 'Only real Acharyas who clear our 5-stage ID check, Vedic exam, and interview appear here—no demo profiles.'}
                </Text>
              </View>
            </View>
          )}
        </ScrollView>
      </SafeAreaView>

      {/* Location Modal: GPS + Any 6-Digit PIN Code / Village / City */}
      <Modal
        visible={locationModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setLocationModalOpen(false)}
      >
        <Pressable
          style={styles.modalBackdrop}
          onPress={() => setLocationModalOpen(false)}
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
                {isHi ? 'अपना स्थान चुनें' : 'Set Your Location'}
              </Text>
              <TouchableOpacity onPress={() => setLocationModalOpen(false)}>
                <X size={20} color={theme.textMuted} />
              </TouchableOpacity>
            </View>

            <TouchableOpacity
              onPress={handleDetectGPSLocation}
              disabled={detectingLoc}
              style={[
                styles.gpsBtn,
                {
                  backgroundColor: theme.primaryContainer,
                  borderColor: theme.primary,
                },
              ]}
            >
              {detectingLoc ? (
                <ActivityIndicator size="small" color={theme.primary} />
              ) : (
                <Navigation size={17} color={theme.primary} />
              )}
              <Text style={[styles.gpsBtnText, { color: theme.onPrimaryContainer }]}>
                {detectingLoc
                  ? isHi
                    ? 'लोकेशन खोजी जा रही है...'
                    : 'Detecting location...'
                  : isHi
                  ? 'वर्तमान GPS लोकेशन का उपयोग करें'
                  : 'Use Current GPS Location'}
              </Text>
            </TouchableOpacity>

            <Text style={[styles.modalSubLabel, { color: theme.textSecondary }]}>
              {isHi
                ? 'या अपना 6 अंकों का पिन कोड / गाँव / शहर लिखें'
                : 'Or enter any 6-digit PIN code, town, village, or city'}
            </Text>
            <View style={styles.manualLocRow}>
              <TextInput
                value={locationInput}
                onChangeText={setLocationInput}
                placeholder={isHi ? 'जैसे: 221001 या शाहपुर' : 'e.g., 700091 or Shahpur'}
                placeholderTextColor={theme.textMuted}
                onSubmitEditing={handleApplyManualLocation}
                style={[
                  styles.manualLocInput,
                  {
                    backgroundColor: theme.surfaceSubtle,
                    borderColor: theme.border,
                    color: theme.text,
                  },
                ]}
              />
              <TouchableOpacity
                onPress={handleApplyManualLocation}
                style={[styles.manualSaveBtn, { backgroundColor: theme.primary }]}
              >
                <Check size={18} color={theme.onPrimary} />
              </TouchableOpacity>
            </View>

            {locationHint && (
              <Text style={[styles.hintText, { color: theme.error }]}>
                {locationHint}
              </Text>
            )}

            <Text style={[styles.modalSubLabel, { color: theme.textMuted, marginTop: 14 }]}>
              {isHi ? 'प्रमुख शहर' : 'Quick Select Major Cities'}
            </Text>
            <View style={styles.cityChipWrap}>
              {POPULAR_CITIES.map((c) => {
                const active = selectedCity === c;
                return (
                  <TouchableOpacity
                    key={c}
                    onPress={async () => {
                      await saveCityToProfile(c);
                      setLocationModalOpen(false);
                    }}
                    style={[
                      styles.cityOption,
                      {
                        backgroundColor: active
                          ? theme.primary
                          : theme.surfaceSubtle,
                        borderColor: active ? theme.primary : theme.border,
                      },
                    ]}
                  >
                    <Text
                      style={{
                        color: active ? theme.onPrimary : theme.text,
                        fontWeight: '700',
                        fontSize: 13,
                      }}
                    >
                      {c}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  safeArea: { flex: 1 },
  topHeaderOuter: {
    width: '100%',
    borderBottomWidth: 1,
  },
  topHeaderInner: {
    width: '100%',
    maxWidth: 560,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 10,
    gap: 8,
  },
  cityPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1,
    maxWidth: 195,
  },
  cityText: { fontSize: 13.5, fontWeight: '700', flexShrink: 1 },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  langSwitch: {
    flexDirection: 'row',
    padding: 3,
    borderRadius: 999,
    borderWidth: 1,
  },
  langBtn: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  langBtnText: { fontSize: 12, fontWeight: '800' },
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
    paddingBottom: 32,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  brandTitle: { fontSize: 27, fontWeight: '800', letterSpacing: -0.3 },
  brandSub: { fontSize: 13.5, fontWeight: '700' },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 16,
    height: 46,
    marginBottom: 18,
  },
  searchInput: { flex: 1, fontSize: 14.5 },
  muhuratBanner: {
    borderRadius: 20,
    padding: 18,
    borderWidth: 1,
    marginBottom: 18,
  },
  muhuratTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    marginBottom: 8,
  },
  muhuratLabelWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexShrink: 1,
  },
  muhuratKicker: {
    color: '#FDE68A',
    fontSize: 11.5,
    fontWeight: '800',
    letterSpacing: 0.4,
  },
  muhuratTimePill: {
    backgroundColor: 'rgba(0, 0, 0, 0.35)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'rgba(253, 230, 138, 0.4)',
  },
  muhuratTimeText: { color: '#FDE68A', fontSize: 12, fontWeight: '700' },
  muhuratTitle: {
    color: '#FFFFFF',
    fontSize: 21,
    fontWeight: '800',
    marginBottom: 6,
  },
  muhuratDesc: {
    color: 'rgba(255, 248, 231, 0.9)',
    fontSize: 13.5,
    lineHeight: 19,
    marginBottom: 14,
  },
  muhuratFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  muhuratBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: 999,
  },
  muhuratBtnText: { fontSize: 13.5, fontWeight: '800' },
  slotsText: { color: '#FDE68A', fontSize: 12, fontWeight: '700' },
  categoryRow: { gap: 8, paddingBottom: 18 },
  categoryPill: {
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: 999,
    borderWidth: 1,
  },
  categoryText: { fontSize: 13.5, fontWeight: '700' },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  sectionTitle: { fontSize: 20, fontWeight: '800' },
  sectionMeta: { fontSize: 13, fontWeight: '600' },
  ritualGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: 12,
    marginBottom: 14,
  },
  ritualCard: {
    width: '48.2%',
    borderRadius: 16,
    borderWidth: 1,
    overflow: 'hidden',
  },
  ritualCover: {
    height: 92,
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  ritualIconCircle: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: 'rgba(0, 0, 0, 0.22)',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255, 248, 231, 0.35)',
  },
  ritualCoverOm: {
    position: 'absolute',
    right: 10,
    top: 6,
    fontSize: 16,
    color: 'rgba(255, 248, 231, 0.55)',
    fontWeight: '700',
  },
  ritualCardBody: { padding: 12 },
  ritualName: { fontSize: 14.5, fontWeight: '800', marginBottom: 2 },
  ritualSubName: { fontSize: 12.5, marginBottom: 10 },
  ritualPriceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 8,
    borderTopWidth: 1,
  },
  ritualPrice: { fontSize: 14.5, fontWeight: '800' },
  durationWrap: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  durationText: { fontSize: 12, fontWeight: '600' },
  emptyBox: {
    padding: 20,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
    marginBottom: 16,
  },
  emptyText: { fontSize: 13.5, textAlign: 'center' },
  verifiedTag: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  verifiedTagText: { fontSize: 12.5, fontWeight: '700' },
  priestRow: { gap: 12, paddingBottom: 8 },
  priestCard: {
    width: 230,
    borderRadius: 16,
    borderWidth: 1,
    padding: 14,
  },
  priestTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 12,
  },
  priestAvatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  priestAvatarImg: {
    width: '100%',
    height: '100%',
    borderRadius: 22,
  },
  priestInfo: { flex: 1 },
  priestNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginBottom: 2,
  },
  priestName: { fontSize: 14, fontWeight: '800', flexShrink: 1 },
  priestSub: { fontSize: 12 },
  priestFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 10,
    borderTopWidth: 1,
  },
  ratingWrap: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  ratingText: { fontSize: 13, fontWeight: '700' },
  expText: { fontSize: 12.5, fontWeight: '600' },
  priestEmptyCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    padding: 16,
    borderRadius: 16,
    borderWidth: 1,
  },
  priestEmptyIcon: {
    width: 46,
    height: 46,
    borderRadius: 23,
    alignItems: 'center',
    justifyContent: 'center',
  },
  priestEmptyTitle: { fontSize: 14.5, fontWeight: '800', marginBottom: 4 },
  priestEmptyDesc: { fontSize: 12.5, lineHeight: 18 },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.55)',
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
    marginBottom: 14,
  },
  modalTitle: { fontSize: 18, fontWeight: '800', marginBottom: 12 },
  gpsBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    height: 46,
    borderRadius: 12,
    borderWidth: 1,
    marginBottom: 14,
  },
  gpsBtnText: { fontSize: 14, fontWeight: '800' },
  modalSubLabel: { fontSize: 12.5, fontWeight: '600', marginBottom: 8 },
  manualLocRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  manualLocInput: {
    flex: 1,
    height: 44,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 14,
    fontSize: 14,
  },
  manualSaveBtn: {
    width: 44,
    height: 44,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  hintText: { fontSize: 12, marginTop: 8, lineHeight: 17 },
  cityChipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  cityOption: {
    paddingHorizontal: 13,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1,
  },
});