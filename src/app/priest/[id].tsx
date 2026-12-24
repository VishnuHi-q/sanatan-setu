import React, { useCallback, useState } from 'react';
import {
  View,
  Text,
  Image,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
} from 'react-native';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { StatusBar } from 'expo-status-bar';
import {
  ArrowLeft,
  ShieldCheck,
  Star,
  Award,
  MapPin,
  Languages,
  Sparkles,
  CheckCircle2,
  MessageSquareQuote,
  Calendar,
} from 'lucide-react-native';
import { useAppSettings } from '../../context/AppSettingsContext';
import { supabase } from '../../lib/supabase';

interface PublicPriestProfile {
  id: string;
  full_name: string;
  city: string;
  service_areas: string[] | null;
  experience_years: number | null;
  languages: string[] | null;
  specializations: string[] | null;
  vedic_qualification: string | null;
  gurukul_or_institution: string | null;
  bio: string | null;
  verification_status: string;
  rating: number | null;
  total_pujas_completed: number | null;
  reliability_score: number | null;
  avatar_url?: string | null;
}

interface DevoteeReviewRow {
  id: string;
  rating: number;
  tags: string[] | null;
  comment: string | null;
  created_at: string;
}

function formatReviewDate(iso: string): string {
  try {
    return new Date(iso).toLocaleDateString('en-IN', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });
  } catch {
    return '';
  }
}

export default function PublicPriestDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { theme, language } = useAppSettings();
  const isHi = language === 'hi';

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [priest, setPriest] = useState<PublicPriestProfile | null>(null);
  const [reviews, setReviews] = useState<DevoteeReviewRow[]>([]);

  const loadData = useCallback(
    async (isPull = false) => {
      if (!id) return;
      if (isPull) setRefreshing(true);
      else setLoading(true);

      try {
        const [priestRes, reviewsRes] = await Promise.all([
          supabase
            .from('priest_profiles')
            .select(
              `
              id,
              full_name,
              city,
              service_areas,
              experience_years,
              languages,
              specializations,
              vedic_qualification,
              gurukul_or_institution,
              bio,
              verification_status,
              rating,
              total_pujas_completed,
              reliability_score,
              avatar_url
            `
            )
            .eq('id', id)
            .maybeSingle(),
          supabase
            .from('booking_feedback')
            .select('id, rating, tags, comment, created_at')
            .eq('priest_id', id)
            .eq('reviewer_role', 'devotee')
            .order('created_at', { ascending: false })
            .limit(20),
        ]);

        if (!priestRes.error && priestRes.data) {
          setPriest(priestRes.data as PublicPriestProfile);
        }
        if (!reviewsRes.error && reviewsRes.data) {
          setReviews(reviewsRes.data as DevoteeReviewRow[]);
        }
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [id]
  );

  useFocusEffect(
    useCallback(() => {
      loadData(false);
    }, [loadData])
  );

  const avatarInitial = priest?.full_name?.trim()
    ? priest.full_name.trim()[0].toUpperCase()
    : 'ॐ';

  return (
    <LinearGradient colors={theme.bgGradient} style={{ flex: 1 }}>
      <StatusBar style={theme.statusBarStyle} />
      <SafeAreaView style={{ flex: 1 }} edges={['top']}>
        {/* Header */}
        <View style={[styles.header, { borderBottomColor: theme.border }]}>
          <TouchableOpacity
            onPress={() => router.back()}
            style={[
              styles.backBtn,
              { backgroundColor: theme.surface, borderColor: theme.border },
            ]}
          >
            <ArrowLeft size={18} color={theme.text} />
          </TouchableOpacity>
          <View style={{ flex: 1 }}>
            <Text style={[styles.headerTitle, { color: theme.text }]}>
              {isHi ? 'आचार्य विवरण' : 'Acharya Profile'}
            </Text>
            <Text style={[styles.headerSub, { color: theme.textMuted }]}>
              {isHi
                ? '5-चरणीय सत्यापित परिचय व भक्त समीक्षाएँ'
                : '5-stage vetted credentials & verified reviews'}
            </Text>
          </View>
        </View>

        {loading ? (
          <View style={styles.centerWrap}>
            <ActivityIndicator size="large" color={theme.primary} />
          </View>
        ) : !priest ? (
          <View style={styles.centerWrap}>
            <Text style={[styles.emptyTitle, { color: theme.text }]}>
              {isHi ? 'आचार्य प्रोफ़ाइल नहीं मिली' : 'Acharya profile not found'}
            </Text>
          </View>
        ) : (
          <ScrollView
            contentContainerStyle={styles.scrollContent}
            showsVerticalScrollIndicator={false}
            refreshControl={
              <RefreshControl
                refreshing={refreshing}
                onRefresh={() => loadData(true)}
                tintColor={theme.primary}
              />
            }
          >
            {/* Hero Identity Card */}
            <View
              style={[
                styles.heroCard,
                {
                  backgroundColor: theme.surface,
                  borderColor: theme.borderActive,
                },
              ]}
            >
              <View style={styles.heroTop}>
                <View
                  style={[
                    styles.avatar,
                    {
                      backgroundColor: theme.primaryContainer,
                      borderColor: theme.primary,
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
                    <Text
                      style={[
                        styles.avatarText,
                        { color: theme.onPrimaryContainer },
                      ]}
                    >
                      {avatarInitial}
                    </Text>
                  )}
                </View>

                <View style={{ flex: 1 }}>
                  <Text style={[styles.name, { color: theme.text }]}>
                    {priest.full_name}
                  </Text>
                  <View style={styles.verifiedRow}>
                    <ShieldCheck size={14} color={theme.success} />
                    <Text
                      style={[styles.verifiedText, { color: theme.success }]}
                    >
                      {isHi ? '5-चरणीय सत्यापित आचार्य' : '5-Stage Verified Acharya'}
                    </Text>
                  </View>
                  <View style={styles.metaRow}>
                    <MapPin size={13} color={theme.textMuted} />
                    <Text
                      style={[styles.metaText, { color: theme.textSecondary }]}
                    >
                      {priest.city}
                      {priest.experience_years
                        ? ` • ${priest.experience_years} ${
                            isHi ? 'वर्ष अनुभव' : 'yrs experience'
                          }`
                        : ''}
                    </Text>
                  </View>
                </View>
              </View>

              {/* Stats Strip */}
              <View
                style={[styles.statsStrip, { borderTopColor: theme.border }]}
              >
                <View style={styles.statCell}>
                  <View style={styles.statValRow}>
                    <Star size={14} color={theme.warning} fill={theme.warning} />
                    <Text style={[styles.statVal, { color: theme.text }]}>
                      {Number(priest.rating ?? 5.0).toFixed(1)}
                    </Text>
                  </View>
                  <Text style={[styles.statCap, { color: theme.textMuted }]}>
                    {reviews.length > 0
                      ? `${reviews.length} ${isHi ? 'समीक्षाएँ' : 'Reviews'}`
                      : isHi
                      ? 'रेटिंग'
                      : 'Rating'}
                  </Text>
                </View>

                <View style={styles.statCell}>
                  <Text style={[styles.statVal, { color: theme.primary }]}>
                    {priest.total_pujas_completed ?? 0}
                  </Text>
                  <Text style={[styles.statCap, { color: theme.textMuted }]}>
                    {isHi ? 'पूर्ण पूजाएँ' : 'Pujas Done'}
                  </Text>
                </View>

                <View style={styles.statCell}>
                  <Text style={[styles.statVal, { color: theme.success }]}>
                    {Number(priest.reliability_score ?? 100)}%
                  </Text>
                  <Text style={[styles.statCap, { color: theme.textMuted }]}>
                    {isHi ? 'विश्वसनीयता' : 'Reliability'}
                  </Text>
                </View>
              </View>
            </View>

            {/* Vedic Lineage & Bio */}
            <View
              style={[
                styles.card,
                { backgroundColor: theme.surface, borderColor: theme.border },
              ]}
            >
              <View style={styles.cardHeader}>
                <Award size={16} color={theme.primary} />
                <Text style={[styles.cardTitle, { color: theme.text }]}>
                  {isHi ? 'वैदिक योग्यता एवं परिचय' : 'Vedic Lineage & Credentials'}
                </Text>
              </View>

              <Text style={[styles.label, { color: theme.textMuted }]}>
                {isHi ? 'योग्यता / शाखा' : 'Qualification / Shakha'}
              </Text>
              <Text style={[styles.value, { color: theme.text }]}>
                {priest.vedic_qualification || 'Verified Vedic Acharya'}
              </Text>

              {priest.gurukul_or_institution ? (
                <>
                  <Text
                    style={[
                      styles.label,
                      { color: theme.textMuted, marginTop: 10 },
                    ]}
                  >
                    {isHi ? 'गुरुकुल / संस्थान' : 'Gurukul / Institution'}
                  </Text>
                  <Text style={[styles.value, { color: theme.text }]}>
                    {priest.gurukul_or_institution}
                  </Text>
                </>
              ) : null}

              {priest.bio ? (
                <>
                  <Text
                    style={[
                      styles.label,
                      { color: theme.textMuted, marginTop: 10 },
                    ]}
                  >
                    {isHi ? 'आचार्य के बारे में' : 'About Acharya'}
                  </Text>
                  <Text
                    style={[
                      styles.value,
                      { color: theme.textSecondary, lineHeight: 20 },
                    ]}
                  >
                    {priest.bio}
                  </Text>
                </>
              ) : null}

              {(priest.languages || []).length > 0 ? (
                <>
                  <View style={[styles.subLabelRow, { marginTop: 12 }]}>
                    <Languages size={13} color={theme.textMuted} />
                    <Text style={[styles.label, { color: theme.textMuted }]}>
                      {isHi ? 'भाषाएँ' : 'Languages'}
                    </Text>
                  </View>
                  <View style={styles.chipWrap}>
                    {(priest.languages || []).map((lang) => (
                      <View
                        key={lang}
                        style={[
                          styles.chip,
                          {
                            backgroundColor: theme.surfaceSubtle,
                            borderColor: theme.border,
                          },
                        ]}
                      >
                        <Text
                          style={[
                            styles.chipText,
                            { color: theme.textSecondary },
                          ]}
                        >
                          {lang}
                        </Text>
                      </View>
                    ))}
                  </View>
                </>
              ) : null}

              {(priest.specializations || []).length > 0 ? (
                <>
                  <View style={[styles.subLabelRow, { marginTop: 12 }]}>
                    <Sparkles size={13} color={theme.primary} />
                    <Text style={[styles.label, { color: theme.textMuted }]}>
                      {isHi ? 'प्रमुख अनुष्ठान' : 'Ritual Specializations'}
                    </Text>
                  </View>
                  <View style={styles.chipWrap}>
                    {(priest.specializations || []).map((spec) => (
                      <View
                        key={spec}
                        style={[
                          styles.chip,
                          {
                            backgroundColor: theme.primaryContainer,
                            borderColor: theme.borderActive,
                          },
                        ]}
                      >
                        <Text
                          style={[
                            styles.chipText,
                            { color: theme.onPrimaryContainer },
                          ]}
                        >
                          {spec}
                        </Text>
                      </View>
                    ))}
                  </View>
                </>
              ) : null}

              {(priest.service_areas || []).length > 0 ? (
                <>
                  <Text
                    style={[
                      styles.label,
                      { color: theme.textMuted, marginTop: 12 },
                    ]}
                  >
                    {isHi ? 'मुख्य सेवा क्षेत्र' : 'Primary Service Areas'}
                  </Text>
                  <Text style={[styles.value, { color: theme.textSecondary }]}>
                    {(priest.service_areas || []).join(' • ')}
                  </Text>
                </>
              ) : null}
            </View>

            {/* Verified Devotee Reviews */}
            <View
              style={[
                styles.card,
                { backgroundColor: theme.surface, borderColor: theme.border },
              ]}
            >
              <View style={styles.cardHeader}>
                <MessageSquareQuote size={16} color={theme.primary} />
                <Text style={[styles.cardTitle, { color: theme.text }]}>
                  {isHi
                    ? `सत्यापित भक्त समीक्षाएँ (${reviews.length})`
                    : `Verified Devotee Reviews (${reviews.length})`}
                </Text>
              </View>

              {reviews.length === 0 ? (
                <View style={styles.emptyReviewBox}>
                  <CheckCircle2 size={20} color={theme.success} />
                  <Text
                    style={[
                      styles.emptyReviewText,
                      { color: theme.textSecondary },
                    ]}
                  >
                    {isHi
                      ? '5-चरणीय सत्यापित आचार्य। पूर्ण पूजाओं के बाद भक्तों की विस्तृत समीक्षाएँ यहाँ दिखेंगी।'
                      : '5-stage vetted Acharya. Written devotee reviews from completed pujas will appear here.'}
                  </Text>
                </View>
              ) : (
                reviews.map((rev, idx) => (
                  <View
                    key={rev.id}
                    style={[
                      styles.reviewItem,
                      idx < reviews.length - 1 && {
                        borderBottomWidth: 1,
                        borderBottomColor: theme.border,
                      },
                    ]}
                  >
                    <View style={styles.reviewTop}>
                      <View style={styles.starsRow}>
                        {[1, 2, 3, 4, 5].map((n) => (
                          <Star
                            key={n}
                            size={13}
                            color={
                              n <= rev.rating ? theme.warning : theme.border
                            }
                            fill={
                              n <= rev.rating ? theme.warning : 'transparent'
                            }
                          />
                        ))}
                        <Text
                          style={[styles.reviewScore, { color: theme.text }]}
                        >
                          {rev.rating}.0
                        </Text>
                      </View>
                      <View style={styles.reviewDateRow}>
                        <Calendar size={11} color={theme.textMuted} />
                        <Text
                          style={[
                            styles.reviewDate,
                            { color: theme.textMuted },
                          ]}
                        >
                          {formatReviewDate(rev.created_at)}
                        </Text>
                      </View>
                    </View>

                    {(rev.tags || []).length > 0 ? (
                      <View style={styles.chipWrap}>
                        {(rev.tags || []).map((tag) => (
                          <View
                            key={tag}
                            style={[
                              styles.tagBadge,
                              { backgroundColor: theme.successBg },
                            ]}
                          >
                            <Text
                              style={[
                                styles.tagBadgeText,
                                { color: theme.success },
                              ]}
                            >
                              {tag}
                            </Text>
                          </View>
                        ))}
                      </View>
                    ) : null}

                    {rev.comment ? (
                      <Text
                        style={[
                          styles.reviewComment,
                          { color: theme.textSecondary },
                        ]}
                      >
                        “{rev.comment}”
                      </Text>
                    ) : null}
                  </View>
                ))
              )}
            </View>

            {/* Book a Puja CTA */}
            <TouchableOpacity
              onPress={() => {
                const priestKey = Array.isArray(id) ? id[0] : id;
                router.push({
                  pathname: '/(tabs)/pujas',
                  params: priestKey ? { preferred_priest_id: priestKey } : {},
                } as any);
              }}
              activeOpacity={0.85}
              style={[styles.ctaBtn, { backgroundColor: theme.primary }]}
            >
              <Sparkles size={17} color={theme.onPrimary} />
              <Text style={[styles.ctaText, { color: theme.onPrimary }]}>
                {isHi ? 'पूजा चुनें और बुक करें' : 'Choose a Puja to Book'}
              </Text>
            </TouchableOpacity>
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
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: { fontSize: 19, fontWeight: '800' },
  headerSub: { fontSize: 12, marginTop: 1 },
  centerWrap: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  emptyTitle: { fontSize: 16, fontWeight: '700' },
  scrollContent: { padding: 16, paddingBottom: 36 },
  heroCard: {
    borderRadius: 18,
    borderWidth: 1.5,
    padding: 16,
    marginBottom: 14,
  },
  heroTop: { flexDirection: 'row', alignItems: 'flex-start', gap: 14 },
  avatar: {
    width: 58,
    height: 58,
    borderRadius: 29,
    borderWidth: 2,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarImg: {
    width: '100%',
    height: '100%',
    borderRadius: 29,
  },
  avatarText: { fontSize: 22, fontWeight: '900' },
  name: { fontSize: 19, fontWeight: '800' },
  verifiedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginTop: 4,
  },
  verifiedText: { fontSize: 12, fontWeight: '700' },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginTop: 4,
  },
  metaText: { fontSize: 12.5, fontWeight: '600' },
  statsStrip: {
    flexDirection: 'row',
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: 1,
  },
  statCell: { flex: 1, alignItems: 'center' },
  statValRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  statVal: { fontSize: 18, fontWeight: '800' },
  statCap: { fontSize: 11, fontWeight: '600', marginTop: 2 },
  card: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 15,
    marginBottom: 14,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    marginBottom: 12,
  },
  cardTitle: { fontSize: 15, fontWeight: '800' },
  label: {
    fontSize: 11,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  subLabelRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  value: { fontSize: 14, fontWeight: '600', marginTop: 3 },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 7,
    marginTop: 6,
  },
  chip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
  },
  chipText: { fontSize: 12, fontWeight: '600' },
  emptyReviewBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 6,
  },
  emptyReviewText: { flex: 1, fontSize: 13, lineHeight: 19 },
  reviewItem: { paddingVertical: 12 },
  reviewTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  starsRow: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  reviewScore: { fontSize: 12.5, fontWeight: '800', marginLeft: 4 },
  reviewDateRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  reviewDate: { fontSize: 11 },
  tagBadge: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 8,
  },
  tagBadgeText: { fontSize: 11, fontWeight: '700' },
  reviewComment: { fontSize: 13, lineHeight: 19, marginTop: 8, fontStyle: 'italic' },
  ctaBtn: {
    height: 48,
    borderRadius: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 4,
  },
  ctaText: { fontSize: 15, fontWeight: '800' },
});