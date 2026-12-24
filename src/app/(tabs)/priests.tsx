import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  View,
  Text,
  Image,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  ActivityIndicator,
  RefreshControl,
} from 'react-native';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { StatusBar } from 'expo-status-bar';
import {
  Search,
  X,
  ShieldCheck,
  Award,
  MapPin,
  Star,
  CheckCircle2,
  Sun,
  Moon,
  Sparkles,
} from 'lucide-react-native';
import { useAppSettings } from '../../context/AppSettingsContext';
import { supabase } from '../../lib/supabase';

interface VerifiedPriest {
  id: string;
  full_name: string;
  city: string;
  experience_years: number;
  vedic_qualification: string;
  is_available: boolean;
  avatar_url?: string | null;
}

const VETTING_STAGES = [
  { en: 'Aadhaar & Identity KYC', hi: 'आधार एवं पहचान सत्यापन' },
  { en: 'Gurukul / Vedic Degree Check', hi: 'गुरुकुल / वैदिक योग्यता जांच' },
  { en: 'Mantra & Vidhi Oral Assessment', hi: 'मंत्र एवं विधि मौखिक परीक्षा' },
  { en: 'Senior Acharya Panel Interview', hi: 'वरिष्ठ आचार्य पैनल साक्षात्कार' },
  { en: 'Local Background & Conduct Clearance', hi: 'पृष्ठभूमि एवं आचरण सत्यापन' },
];

export default function VerifiedPriestsScreen() {
  const router = useRouter();
  const { theme, themeMode, toggleTheme, language } = useAppSettings();
  const isHi = language === 'hi';

  const [priests, setPriests] = useState<VerifiedPriest[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [onlyAvailable, setOnlyAvailable] = useState(false);

  const loadPriests = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    try {
      const { data, error } = await supabase
        .from('priest_profiles')
        .select(
          'id, full_name, city, experience_years, vedic_qualification, is_available, avatar_url'
        )
        .eq('verification_status', 'approved')
        .order('experience_years', { ascending: false });

      if (!error && data) {
        setPriests(
          data.map((p: any) => ({
            id: String(p.id),
            full_name: p.full_name || 'Verified Acharya',
            city: p.city || 'India',
            experience_years: Number(p.experience_years || 0),
            vedic_qualification: p.vedic_qualification || 'Vedic Acharya',
            is_available: Boolean(p.is_available),
            avatar_url: p.avatar_url ?? null,
          }))
        );
      } else {
        setPriests([]);
      }
    } catch {
      setPriests([]);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadPriests();
  }, [loadPriests]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return priests.filter((p) => {
      if (onlyAvailable && !p.is_available) return false;
      if (!q) return true;
      return (
        p.full_name.toLowerCase().includes(q) ||
        p.city.toLowerCase().includes(q) ||
        p.vedic_qualification.toLowerCase().includes(q)
      );
    });
  }, [priests, searchQuery, onlyAvailable]);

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
                {isHi ? 'सत्यापित वैदिक आचार्य' : 'Verified Acharyas'}
              </Text>
              <Text style={[styles.headerSub, { color: theme.textMuted }]}>
                {isHi
                  ? '5-चरणीय जांच से प्रमाणित पुरोहित'
                  : '100% real, 5-stage vetted Vedic priests'}
              </Text>
            </View>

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

        <ScrollView
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => loadPriests(true)}
              tintColor={theme.primary}
            />
          }
        >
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
                  ? 'आचार्य का नाम, शहर या योग्यता खोजें...'
                  : 'Search by Acharya name, city, or qualification...'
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

          {/* Filter Pills */}
          <View style={styles.filterRow}>
            <TouchableOpacity
              onPress={() => setOnlyAvailable(false)}
              style={[
                styles.filterPill,
                {
                  backgroundColor: !onlyAvailable ? theme.primary : theme.surface,
                  borderColor: !onlyAvailable ? theme.primary : theme.border,
                },
              ]}
            >
              <Text
                style={[
                  styles.filterText,
                  { color: !onlyAvailable ? theme.onPrimary : theme.text },
                ]}
              >
                {isHi ? 'सभी सत्यापित' : 'All Verified'} ({priests.length})
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() => setOnlyAvailable(true)}
              style={[
                styles.filterPill,
                {
                  backgroundColor: onlyAvailable ? theme.primary : theme.surface,
                  borderColor: onlyAvailable ? theme.primary : theme.border,
                },
              ]}
            >
              <Text
                style={[
                  styles.filterText,
                  { color: onlyAvailable ? theme.onPrimary : theme.text },
                ]}
              >
                {isHi ? 'अभी उपलब्ध' : 'Available Now'} (
                {priests.filter((p) => p.is_available).length})
              </Text>
            </TouchableOpacity>
          </View>

          {loading ? (
            <View style={styles.centerBlock}>
              <ActivityIndicator size="large" color={theme.primary} />
            </View>
          ) : filtered.length > 0 ? (
            filtered.map((priest) => (
              <TouchableOpacity
                key={priest.id}
                activeOpacity={0.88}
                onPress={() => router.push(`/priest/${priest.id}` as any)}
                style={[
                  styles.priestCard,
                  { backgroundColor: theme.surface, borderColor: theme.border },
                ]}
              >
                <View style={styles.priestHeader}>
                  <View
                    style={[
                      styles.avatar,
                      {
                        backgroundColor: theme.primaryContainer,
                        overflow: 'hidden',
                      },
                    ]}
                  >
                    {priest.avatar_url ? (
                      <Image
                        source={{ uri: priest.avatar_url }}
                        style={styles.avatarImg}
                        resizeMode="cover"
                      />
                    ) : (
                      <Award size={22} color={theme.primary} />
                    )}
                  </View>

                  <View style={{ flex: 1 }}>
                    <View style={styles.nameRow}>
                      <Text
                        numberOfLines={1}
                        style={[styles.priestName, { color: theme.text }]}
                      >
                        {priest.full_name}
                      </Text>
                      <ShieldCheck size={15} color={theme.primary} />
                    </View>
                    <Text
                      numberOfLines={1}
                      style={[styles.qualText, { color: theme.textSecondary }]}
                    >
                      {priest.vedic_qualification}
                    </Text>
                    <View style={styles.cityRow}>
                      <MapPin size={12} color={theme.textMuted} />
                      <Text style={[styles.cityText, { color: theme.textMuted }]}>
                        {priest.city} • {priest.experience_years}{' '}
                        {isHi ? 'वर्ष अनुभव' : 'yrs experience'}
                      </Text>
                    </View>
                  </View>

                  <View
                    style={[
                      styles.availBadge,
                      {
                        backgroundColor: priest.is_available
                          ? 'rgba(22, 163, 74, 0.16)'
                          : theme.surfaceSubtle,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.availText,
                        {
                          color: priest.is_available
                            ? theme.success
                            : theme.textMuted,
                        },
                      ]}
                    >
                      {priest.is_available
                        ? isHi
                          ? 'उपलब्ध'
                          : 'Online'
                        : isHi
                        ? 'व्यस्त'
                        : 'Offline'}
                    </Text>
                  </View>
                </View>

                <View
                  style={[styles.priestFooter, { borderTopColor: theme.border }]}
                >
                  <View style={styles.ratingWrap}>
                    <Star
                      size={14}
                      color={theme.secondary}
                      fill={theme.secondary}
                    />
                    <Text style={[styles.ratingVal, { color: theme.text }]}>
                      5.0
                    </Text>
                    <Text style={[styles.ratingSub, { color: theme.textMuted }]}>
                      - {isHi ? 'सत्यापित' : 'Verified'}
                    </Text>
                  </View>

                  <TouchableOpacity
                    onPress={() =>
                      router.push({
                        pathname: '/(tabs)/pujas',
                        params: { preferred_priest_id: priest.id },
                      } as any)
                    }
                    style={[styles.bookBtn, { backgroundColor: theme.primary }]}
                  >
                    <Text
                      style={[styles.bookBtnText, { color: theme.onPrimary }]}
                    >
                      {isHi ? 'पूजा बुक करें' : 'Book a Puja'}
                    </Text>
                  </TouchableOpacity>
                </View>
              </TouchableOpacity>
            ))
          ) : (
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
                <ShieldCheck size={26} color={theme.primary} />
              </View>
              <Text style={[styles.emptyTitle, { color: theme.text }]}>
                {priests.length === 0
                  ? isHi
                    ? 'सत्यापित आचार्यों की जांच प्रक्रिया में है'
                    : 'Verified Acharyas Onboarding Live'
                  : isHi
                  ? 'इस खोज से कोई आचार्य नहीं मिला'
                  : 'No Acharyas Matched'}
              </Text>
              <Text style={[styles.emptyDesc, { color: theme.textSecondary }]}>
                {priests.length === 0
                  ? isHi
                    ? 'हम कोई नकली प्रोफ़ाइल नहीं दिखाते। जैसे ही आचार्य 5-चरणीय सत्यापन पास करते हैं, वे यहाँ लाइव दिखाई देंगे।'
                    : 'Sanatan Setu never shows fake profiles. Approved Acharyas appear here automatically as soon as they pass our 5-stage verification.'
                  : isHi
                  ? 'कृपया दूसरा शहर या नाम आज़माएँ।'
                  : 'Try clearing your search or switching back to All Verified.'}
              </Text>
            </View>
          )}

          {/* 5-Stage Trust Transparency Card */}
          <View
            style={[
              styles.trustCard,
              { backgroundColor: theme.surface, borderColor: theme.border },
            ]}
          >
            <View style={styles.trustHeader}>
              <Sparkles size={17} color={theme.primary} />
              <Text style={[styles.trustTitle, { color: theme.text }]}>
                {isHi
                  ? 'हमारी 5-चरणीय आचार्य जांच प्रणाली'
                  : 'Our 5-Stage Acharya Vetting Standard'}
              </Text>
            </View>

            {VETTING_STAGES.map((stage, idx) => (
              <View key={idx} style={styles.stageRow}>
                <CheckCircle2 size={15} color={theme.success} />
                <Text style={[styles.stageText, { color: theme.textSecondary }]}>
                  {idx + 1}. {isHi ? stage.hi : stage.en}
                </Text>
              </View>
            ))}
          </View>
        </ScrollView>
      </SafeAreaView>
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
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 16,
    height: 46,
    marginBottom: 12,
  },
  searchInput: { flex: 1, fontSize: 14.5 },
  filterRow: { flexDirection: 'row', gap: 8, marginBottom: 16 },
  filterPill: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1,
  },
  filterText: { fontSize: 12.5, fontWeight: '700' },
  centerBlock: { paddingVertical: 50, alignItems: 'center' },
  priestCard: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 14,
    marginBottom: 12,
  },
  priestHeader: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  avatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarImg: {
    width: '100%',
    height: '100%',
    borderRadius: 24,
  },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  priestName: { fontSize: 15.5, fontWeight: '800', flexShrink: 1 },
  qualText: { fontSize: 12.5, fontWeight: '600', marginTop: 2 },
  cityRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 4 },
  cityText: { fontSize: 12, fontWeight: '600' },
  availBadge: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
    alignSelf: 'flex-start',
  },
  availText: { fontSize: 11, fontWeight: '800' },
  priestFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: 1,
  },
  ratingWrap: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  ratingVal: { fontSize: 13.5, fontWeight: '800' },
  ratingSub: { fontSize: 12, fontWeight: '600' },
  bookBtn: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 999,
  },
  bookBtnText: { fontSize: 12.5, fontWeight: '800' },
  emptyCard: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 24,
    alignItems: 'center',
    marginBottom: 16,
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
  emptyDesc: { fontSize: 13, lineHeight: 19, textAlign: 'center' },
  trustCard: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 16,
    marginTop: 4,
  },
  trustHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 12,
  },
  trustTitle: { fontSize: 14.5, fontWeight: '800' },
  stageRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 8,
  },
  stageText: { fontSize: 13, fontWeight: '600', flex: 1 },
});