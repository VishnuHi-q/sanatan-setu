import React, { useEffect, useMemo, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Image,
  ActivityIndicator,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { StatusBar } from 'expo-status-bar';
import {
  Search,
  X,
  Clock,
  Sparkles,
  ChevronRight,
  Sun,
  Moon,
  PackageCheck,
} from 'lucide-react-native';
import { useAppSettings } from '../../context/AppSettingsContext';
import { supabase } from '../../lib/supabase';

type RitualCategory = 'all' | 'home-pujas' | 'sanskar' | 'shanti-jaap' | 'paths-havan';

interface RitualCatalogItem {
  id: string;
  slug: string;
  title_en: string;
  title_hi: string;
  category: Exclude<RitualCategory, 'all'>;
  short_desc_en: string;
  short_desc_hi: string;
  duration_mins: number;
  price_without_samagri: number;
  price_with_samagri: number;
  image_url: string | null;
}

const CATEGORIES: { key: RitualCategory; en: string; hi: string }[] = [
  { key: 'all', en: 'All Pujas', hi: 'सभी पूजाएँ' },
  { key: 'home-pujas', en: 'Home Pujas', hi: 'गृह पूजा' },
  { key: 'sanskar', en: 'Sanskar', hi: 'संस्कार' },
  { key: 'shanti-jaap', en: 'Shanti & Jaap', hi: 'शांति एवं जाप' },
  { key: 'paths-havan', en: 'Paths & Havan', hi: 'पाठ एवं हवन' },
];

function mapCategory(raw: string | null | undefined): Exclude<RitualCategory, 'all'> {
  const c = String(raw || '').toLowerCase();
  if (c.includes('sanskar')) return 'sanskar';
  if (c.includes('shanti') || c.includes('jaap')) return 'shanti-jaap';
  if (c.includes('path') || c.includes('havan')) return 'paths-havan';
  return 'home-pujas';
}

export default function PujasCatalogScreen() {
  const router = useRouter();
  const { preferred_priest_id } = useLocalSearchParams<{
    preferred_priest_id?: string | string[];
  }>();
  const rawPreferredId = Array.isArray(preferred_priest_id)
    ? preferred_priest_id[0]
    : preferred_priest_id;
  const { theme, themeMode, toggleTheme, language } = useAppSettings();
  const isHi = language === 'hi';

  const [preferredPriestId, setPreferredPriestId] = useState<string | null>(
    rawPreferredId || null
  );
  const [preferredPriestName, setPreferredPriestName] = useState<string | null>(
    null
  );

  useEffect(() => {
    setPreferredPriestId(rawPreferredId || null);
  }, [rawPreferredId]);

  useEffect(() => {
    let active = true;
    const loadPreferred = async () => {
      if (!preferredPriestId) {
        if (active) setPreferredPriestName(null);
        return;
      }
      try {
        const { data } = await supabase
          .from('priest_profiles')
          .select('full_name')
          .eq('id', preferredPriestId)
          .maybeSingle();
        if (active) setPreferredPriestName(data?.full_name || null);
      } catch {
        if (active) setPreferredPriestName(null);
      }
    };
    loadPreferred();
    return () => {
      active = false;
    };
  }, [preferredPriestId]);

  const [rituals, setRituals] = useState<RitualCatalogItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeCategory, setActiveCategory] = useState<RitualCategory>('all');

  useEffect(() => {
    const loadRituals = async () => {
      try {
        const { data, error } = await supabase
          .from('rituals')
          .select(
            'id, slug, title_en, title_hi, category, short_desc_en, short_desc_hi, duration_mins, price_without_samagri, price_with_samagri, image_url'
          )
          .eq('is_active', true)
          .order('display_order', { ascending: true });

        if (!error && data) {
          setRituals(
            data.map((row: any) => ({
              id: String(row.id),
              slug: String(row.slug),
              title_en: row.title_en || '',
              title_hi: row.title_hi || '',
              category: mapCategory(row.category),
              short_desc_en: row.short_desc_en || '',
              short_desc_hi: row.short_desc_hi || '',
              duration_mins: Number(row.duration_mins || 120),
              price_without_samagri: Number(row.price_without_samagri || 0),
              price_with_samagri: Number(row.price_with_samagri || 0),
              image_url: row.image_url || null,
            }))
          );
        }
      } finally {
        setLoading(false);
      }
    };

    loadRituals();
  }, []);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return rituals.filter((item) => {
      const catOk = activeCategory === 'all' || item.category === activeCategory;
      const textOk =
        !q ||
        item.title_en.toLowerCase().includes(q) ||
        item.title_hi.toLowerCase().includes(q) ||
        item.short_desc_en.toLowerCase().includes(q);
      return catOk && textOk;
    });
  }, [rituals, activeCategory, searchQuery]);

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
                {isHi ? 'पवित्र पूजा सूची' : 'Sacred Pujas'}
              </Text>
              <Text style={[styles.headerSub, { color: theme.textMuted }]}>
                {isHi
                  ? 'सामग्री सहित या केवल पूजा चुनें • 20% एडवांस'
                  : 'Compare With & Without Samagri • 20% Advance'}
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
        >
          {preferredPriestId ? (
            <View
              style={[
                styles.prefBanner,
                {
                  backgroundColor: theme.primaryContainer,
                  borderColor: theme.borderActive,
                },
              ]}
            >
              <Sparkles size={15} color={theme.onPrimaryContainer} />
              <Text
                style={[
                  styles.prefBannerText,
                  { color: theme.onPrimaryContainer },
                ]}
              >
                {isHi
                  ? `पसंदीदा आचार्य: ${preferredPriestName || 'चयनित'} — कोई भी पूजा चुनें`
                  : `Requesting ${preferredPriestName || 'selected Acharya'} — choose a puja below`}
              </Text>
              <TouchableOpacity
                onPress={() => {
                  setPreferredPriestId(null);
                  router.setParams({ preferred_priest_id: '' } as any);
                }}
                style={styles.prefClearBtn}
              >
                <X size={15} color={theme.onPrimaryContainer} />
              </TouchableOpacity>
            </View>
          ) : null}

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
                  ? 'गृह प्रवेश, रुद्राभिषेक, हवन खोजें...'
                  : 'Search Griha Pravesh, Rudrabhishek, Havan...'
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

          {/* Category Filter Chips */}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.catRow}
          >
            {CATEGORIES.map((cat) => {
              const active = activeCategory === cat.key;
              return (
                <TouchableOpacity
                  key={cat.key}
                  onPress={() => setActiveCategory(cat.key)}
                  style={[
                    styles.catPill,
                    {
                      backgroundColor: active ? theme.primary : theme.surface,
                      borderColor: active ? theme.primary : theme.border,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.catText,
                      { color: active ? theme.onPrimary : theme.text },
                    ]}
                  >
                    {isHi ? cat.hi : cat.en}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>

          {loading ? (
            <View style={styles.centerBlock}>
              <ActivityIndicator size="large" color={theme.primary} />
            </View>
          ) : filtered.length === 0 ? (
            <View
              style={[
                styles.emptyCard,
                { backgroundColor: theme.surface, borderColor: theme.border },
              ]}
            >
              <Text style={[styles.emptyText, { color: theme.textSecondary }]}>
                {isHi
                  ? 'इस खोज से कोई पूजा नहीं मिली।'
                  : 'No rituals matched your filter. Try another keyword.'}
              </Text>
            </View>
          ) : (
            filtered.map((item) => {
              const durationHrs = (item.duration_mins / 60).toFixed(1).replace('.0', '');
              return (
                <TouchableOpacity
                  key={item.id}
                  activeOpacity={0.86}
                  onPress={() =>
                    router.push({
                      pathname: '/ritual/[id]',
                      params: preferredPriestId
                        ? { id: item.slug, preferred_priest_id: preferredPriestId }
                        : { id: item.slug },
                    } as any)
                  }
                  style={[
                    styles.card,
                    { backgroundColor: theme.surface, borderColor: theme.border },
                  ]}
                >
                  <View style={styles.cardTop}>
                    {item.image_url ? (
                      <Image
                        source={{ uri: item.image_url }}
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
                        <Sparkles size={22} color={theme.primary} />
                      </View>
                    )}

                    <View style={styles.cardInfo}>
                      <Text
                        numberOfLines={1}
                        style={[styles.cardTitle, { color: theme.text }]}
                      >
                        {isHi ? item.title_hi : item.title_en}
                      </Text>
                      <Text
                        numberOfLines={1}
                        style={[styles.cardSubTitle, { color: theme.textMuted }]}
                      >
                        {isHi ? item.title_en : item.title_hi}
                      </Text>
                      <Text
                        numberOfLines={2}
                        style={[styles.cardDesc, { color: theme.textSecondary }]}
                      >
                        {isHi ? item.short_desc_hi : item.short_desc_en}
                      </Text>
                      <View style={styles.metaLine}>
                        <Clock size={12} color={theme.primary} />
                        <Text style={[styles.metaText, { color: theme.textMuted }]}>
                          {durationHrs} {isHi ? 'घंटे' : 'hrs'}
                        </Text>
                      </View>
                    </View>
                  </View>

                  {/* Pricing Comparison Strip */}
                  <View
                    style={[
                      styles.priceStrip,
                      {
                        backgroundColor: theme.surfaceSubtle,
                        borderTopColor: theme.border,
                      },
                    ]}
                  >
                    <View style={styles.priceBox}>
                      <Text style={[styles.priceLabel, { color: theme.textMuted }]}>
                        {isHi ? 'केवल पूजा' : 'Puja Only'}
                      </Text>
                      <Text style={[styles.priceVal, { color: theme.text }]}>
                        ₹{item.price_without_samagri.toLocaleString('en-IN')}
                      </Text>
                    </View>

                    <View
                      style={[styles.divider, { backgroundColor: theme.border }]}
                    />

                    <View style={styles.priceBox}>
                      <View style={styles.samagriLabelRow}>
                        <PackageCheck size={12} color={theme.primary} />
                        <Text style={[styles.priceLabel, { color: theme.primary }]}>
                          {isHi ? 'सामग्री सहित' : 'With Samagri'}
                        </Text>
                      </View>
                      <Text style={[styles.priceVal, { color: theme.primary }]}>
                        ₹{item.price_with_samagri.toLocaleString('en-IN')}
                      </Text>
                    </View>

                    <View
                      style={[styles.bookChip, { backgroundColor: theme.primary }]}
                    >
                      <Text
                        style={[styles.bookChipText, { color: theme.onPrimary }]}
                      >
                        {isHi ? 'बुक करें' : 'Book'}
                      </Text>
                      <ChevronRight size={14} color={theme.onPrimary} />
                    </View>
                  </View>
                </TouchableOpacity>
              );
            })
          )}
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
    marginBottom: 14,
  },
  searchInput: { flex: 1, fontSize: 14.5 },
  catRow: { gap: 8, paddingBottom: 16 },
  catPill: {
    paddingHorizontal: 15,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1,
  },
  catText: { fontSize: 13, fontWeight: '700' },
  centerBlock: { paddingVertical: 60, alignItems: 'center' },
  emptyCard: {
    padding: 24,
    borderRadius: 16,
    borderWidth: 1,
    alignItems: 'center',
  },
  emptyText: { fontSize: 13.5, textAlign: 'center' },
  card: {
    borderRadius: 18,
    borderWidth: 1,
    overflow: 'hidden',
    marginBottom: 14,
  },
  cardTop: { flexDirection: 'row', gap: 12, padding: 14 },
  thumb: { width: 84, height: 84, borderRadius: 12 },
  thumbFallback: { alignItems: 'center', justifyContent: 'center' },
  cardInfo: { flex: 1 },
  cardTitle: { fontSize: 16, fontWeight: '800' },
  cardSubTitle: { fontSize: 12, fontWeight: '600', marginBottom: 4 },
  cardDesc: { fontSize: 12.5, lineHeight: 17, marginBottom: 6 },
  metaLine: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  metaText: { fontSize: 11.5, fontWeight: '700' },
  priceStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderTopWidth: 1,
    gap: 10,
  },
  priceBox: { flex: 1 },
  samagriLabelRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  priceLabel: { fontSize: 11, fontWeight: '700' },
  priceVal: { fontSize: 14.5, fontWeight: '800', marginTop: 1 },
  divider: { width: 1, height: 28 },
  bookChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
  },
  bookChipText: { fontSize: 12.5, fontWeight: '800' },
  prefBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1,
    marginBottom: 12,
  },
  prefBannerText: { flex: 1, fontSize: 12.5, fontWeight: '700', lineHeight: 17 },
  prefClearBtn: { padding: 4 },
});