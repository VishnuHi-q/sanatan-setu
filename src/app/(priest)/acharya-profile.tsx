import React, { useCallback, useEffect, useState } from 'react';
import {
  View,
  Text,
  Image,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  ActivityIndicator,
  Modal,
  Pressable,
  RefreshControl,
} from 'react-native';
import { pickAndUploadAvatar } from '../../lib/avatar';
import { setLastUsedMode } from '../../lib/authRouting';
import { SupportModal } from '../../components/SupportModal';
import { useFocusEffect, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { StatusBar } from 'expo-status-bar';
import {
  MapPin,
  Phone,
  Edit3,
  ShieldCheck,
  ShieldAlert,
  Star,
  Award,
  Sun,
  Moon,
  Globe,
  LogOut,
  Check,
  X,
  ChevronRight,
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Sparkles,
  HelpCircle,
} from 'lucide-react-native';
import { useAppSettings } from '../../context/AppSettingsContext';
import { supabase } from '../../lib/supabase';

interface FullPriestProfile {
  id: string;
  user_id: string;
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
  is_available: boolean;
  rating: number | null;
  total_pujas_completed: number | null;
  reliability_score: number | null;
  same_day_cancellations: number | null;
  cooldown_until: string | null;
}

const LANGUAGE_OPTIONS = [
  'Hindi',
  'Sanskrit',
  'Bengali',
  'English',
  'Marathi',
  'Gujarati',
  'Tamil',
  'Telugu',
];

const SPECIALIZATION_OPTIONS = [
  'Griha Pravesh',
  'Satyanarayan Katha',
  'Vastu Shanti',
  'Rudrabhishek',
  'Vivah Puja',
  'Namkaran Sanskar',
  'Navagraha Shanti',
  'Mundan Sanskar',
];

export default function PriestProfileScreen() {
  const router = useRouter();
  const { theme, themeMode, toggleTheme, language, setLanguage } = useAppSettings();
  const isHi = language === 'hi';

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [phone, setPhone] = useState('');
  const [priest, setPriest] = useState<FullPriestProfile | null>(null);
  const [allowDualRole, setAllowDualRole] = useState(false);
  const [bannerError, setBannerError] = useState<string | null>(null);
  const [bannerSuccess, setBannerSuccess] = useState<string | null>(null);

  // Avatar state
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);

  // Edit Modal state
  const [editOpen, setEditOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [draftName, setDraftName] = useState('');
  const [draftCity, setDraftCity] = useState('');
  const [draftAreas, setDraftAreas] = useState('');
  const [draftQual, setDraftQual] = useState('');
  const [draftGurukul, setDraftGurukul] = useState('');
  const [draftExp, setDraftExp] = useState('');
  const [draftBio, setDraftBio] = useState('');
  const [draftLangs, setDraftLangs] = useState<string[]>([]);
  const [draftSpecs, setDraftSpecs] = useState<string[]>([]);

  // Sign out Modal
  const [signOutOpen, setSignOutOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [supportOpen, setSupportOpen] = useState(false);
  const [authUserId, setAuthUserId] = useState<string | null>(null);

  const loadProfile = useCallback(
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

        setPhone(user.phone || '');
        const { data: baseProfile } = await supabase
          .from('profiles')
          .select('allow_dual_role')
          .eq('id', user.id)
          .maybeSingle();

        setAllowDualRole(Boolean(baseProfile?.allow_dual_role));

        const { data: priestRow, error } = await supabase
          .from('priest_profiles')
          .select(
            `
            id,
            user_id,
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
            is_available,
            rating,
            total_pujas_completed,
            reliability_score,
            same_day_cancellations,
            cooldown_until
          `
          )
          .eq('user_id', user.id)
          .maybeSingle();

        if (error) throw error;
        setPriest((priestRow as FullPriestProfile) || null);
      } catch (err: any) {
        setBannerError(err?.message || 'Could not load Acharya profile.');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [router]
  );

  useFocusEffect(
    useCallback(() => {
      loadProfile(false);
    }, [loadProfile])
  );

  useEffect(() => {
    if (!priest?.id) return;
    let active = true;
    (async () => {
      const { data } = await supabase
        .from('priest_profiles')
        .select('avatar_url')
        .eq('id', priest.id)
        .maybeSingle();
      if (active && data?.avatar_url) {
        setAvatarUrl(data.avatar_url);
      }
    })();
    return () => {
      active = false;
    };
  }, [priest?.id]);

  const handleUpdateAvatar = async () => {
    if (uploadingAvatar || !priest?.id) return;
    setUploadingAvatar(true);
    setBannerError(null);
    setBannerSuccess(null);
    try {
      const { data: authData } = await supabase.auth.getUser();
      if (!authData.user) return;

      const res = await pickAndUploadAvatar(authData.user.id, 'priest');
      if (res.cancelled) return;
      if (res.error || !res.url) {
        setBannerError(res.error || 'Failed to upload profile photo.');
        return;
      }

      const { error: dbErr } = await supabase
        .from('priest_profiles')
        .update({ avatar_url: res.url })
        .eq('id', priest.id);

      if (dbErr) {
        setBannerError(dbErr.message);
        return;
      }

      setAvatarUrl(res.url);
      setBannerSuccess(
        isHi ? 'प्रोफ़ाइल फ़ोटो अपडेट हो गई।' : 'Profile photo updated.'
      );
    } finally {
      setUploadingAvatar(false);
    }
  };

  const openEditModal = () => {
    if (!priest) return;
    setBannerError(null);
    setBannerSuccess(null);
    setDraftName(priest.full_name || '');
    setDraftCity(priest.city || '');
    setDraftAreas((priest.service_areas || []).join(', '));
    setDraftQual(priest.vedic_qualification || '');
    setDraftGurukul(priest.gurukul_or_institution || '');
    setDraftExp(
      priest.experience_years !== null && priest.experience_years !== undefined
        ? String(priest.experience_years)
        : ''
    );
    setDraftBio(priest.bio || '');
    setDraftLangs(priest.languages || ['Hindi', 'Sanskrit']);
    setDraftSpecs(priest.specializations || []);
    setEditOpen(true);
  };

  const toggleChip = (
    item: string,
    list: string[],
    setter: (next: string[]) => void
  ) => {
    if (list.includes(item)) {
      setter(list.filter((i) => i !== item));
    } else {
      setter([...list, item]);
    }
  };

  const handleSaveProfile = async () => {
    if (!priest) return;
    if (!draftName.trim() || !draftCity.trim()) {
      setBannerError(
        isHi
          ? 'आचार्य का नाम और शहर आवश्यक है।'
          : 'Acharya name and base city are required.'
      );
      return;
    }

    setSaving(true);
    setBannerError(null);

    try {
      const parsedAreas = draftAreas
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const parsedExp = Math.max(0, Number(draftExp) || 0);

      const updatePayload = {
        full_name: draftName.trim(),
        city: draftCity.trim(),
        service_areas: parsedAreas.length > 0 ? parsedAreas : [draftCity.trim()],
        vedic_qualification: draftQual.trim() || null,
        gurukul_or_institution: draftGurukul.trim() || null,
        experience_years: parsedExp,
        bio: draftBio.trim() || null,
        languages: draftLangs.length > 0 ? draftLangs : ['Hindi'],
        specializations: draftSpecs,
      };

      const { error: priestErr } = await supabase
        .from('priest_profiles')
        .update(updatePayload)
        .eq('id', priest.id);

      if (priestErr) throw priestErr;

      // Keep base profile name & city in sync
      await supabase
        .from('profiles')
        .update({
          full_name: draftName.trim(),
          city: draftCity.trim(),
        })
        .eq('id', priest.user_id);

      setPriest({ ...priest, ...updatePayload });
      setEditOpen(false);
      setBannerSuccess(
        isHi
          ? 'आचार्य प्रोफ़ाइल सफलतापूर्वक अपडेट हो गई।'
          : 'Acharya profile updated successfully.'
      );
    } catch (err: any) {
      setBannerError(err?.message || 'Could not save Acharya profile.');
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmSignOut = async () => {
    setSigningOut(true);
    try {
      await supabase.auth.signOut();
      setSignOutOpen(false);
      router.replace('/(auth)/login');
    } finally {
      setSigningOut(false);
    }
  };

  const reliability = Number(priest?.reliability_score ?? 100);
  const drops = Number(priest?.same_day_cancellations ?? 0);
  const tierLabel =
    reliability >= 85
      ? isHi
        ? 'विश्वसनीय स्तर'
        : 'Trusted Tier'
      : reliability >= 70
      ? isHi
        ? 'मानक स्तर'
        : 'Standard Tier'
      : isHi
      ? 'समीक्षाधीन'
      : 'At Risk';

  const avatarInitial = priest?.full_name?.trim()
    ? priest.full_name.trim()[0].toUpperCase()
    : 'ॐ';

  return (
    <LinearGradient colors={theme.bgGradient} style={{ flex: 1 }}>
      <StatusBar style={theme.statusBarStyle} />
      <SafeAreaView style={{ flex: 1 }} edges={['top']}>
        {/* Header */}
        <View style={[styles.header, { borderBottomColor: theme.border }]}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.headerTitle, { color: theme.text }]}>
              {isHi ? 'आचार्य प्रोफ़ाइल' : 'Acharya Profile'}
            </Text>
            <Text style={[styles.headerSub, { color: theme.textMuted }]}>
              {isHi
                ? 'वैदिक परिचय, विश्वसनीयता व ऐप सेटिंग्स'
                : 'Vedic credentials, reliability & workspace settings'}
            </Text>
          </View>
          {priest ? (
            <TouchableOpacity
              onPress={openEditModal}
              style={[
                styles.editHeaderBtn,
                { backgroundColor: theme.primaryContainer },
              ]}
            >
              <Edit3 size={15} color={theme.onPrimaryContainer} />
              <Text
                style={[
                  styles.editHeaderText,
                  { color: theme.onPrimaryContainer },
                ]}
              >
                {isHi ? 'संपादित करें' : 'Edit'}
              </Text>
            </TouchableOpacity>
          ) : null}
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
                onRefresh={() => loadProfile(true)}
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

            {/* Identity Hero Card */}
            {priest ? (
              <>
                <View
                  style={[
                    styles.identityCard,
                    {
                      backgroundColor: theme.surface,
                      borderColor: theme.borderActive,
                    },
                  ]}
                >
                  <View style={styles.identityTop}>
                    <TouchableOpacity
                      onPress={handleUpdateAvatar}
                      disabled={uploadingAvatar}
                      activeOpacity={0.8}
                      style={[
                        styles.avatarCircle,
                        {
                          backgroundColor: theme.primaryContainer,
                          borderColor: theme.primary,
                          position: 'relative',
                        },
                      ]}
                    >
                      {uploadingAvatar ? (
                        <ActivityIndicator color={theme.primary} />
                      ) : avatarUrl ? (
                        <Image
                          source={{ uri: avatarUrl }}
                          style={{
                            width: '100%',
                            height: '100%',
                            borderRadius: 999,
                          }}
                        />
                      ) : (
                        <Text
                          style={[
                            styles.avatarInitial,
                            { color: theme.onPrimaryContainer },
                          ]}
                        >
                          {avatarInitial}
                        </Text>
                      )}
                      <View
                        style={{
                          position: 'absolute',
                          right: -2,
                          bottom: -2,
                          width: 24,
                          height: 24,
                          borderRadius: 12,
                          backgroundColor: theme.primary,
                          borderWidth: 2,
                          borderColor: theme.surface,
                          alignItems: 'center',
                          justifyContent: 'center',
                        }}
                      >
                        <Text style={{ fontSize: 11 }}>📷</Text>
                      </View>
                    </TouchableOpacity>
                    <View style={{ flex: 1 }}>
                      <View style={styles.nameRow}>
                        <Text
                          style={[styles.fullName, { color: theme.text }]}
                        >
                          {priest.full_name}
                        </Text>
                      </View>
                      <View style={styles.verifiedRow}>
                        <ShieldCheck size={14} color={theme.success} />
                        <Text
                          style={[
                            styles.verifiedLabel,
                            { color: theme.success },
                          ]}
                        >
                          {priest.verification_status === 'approved'
                            ? isHi
                              ? 'सत्यापित आचार्य'
                              : 'Verified Sanatan Setu Acharya'
                            : priest.verification_status}
                        </Text>
                      </View>
                      <View style={styles.metaInline}>
                        <MapPin size={13} color={theme.textMuted} />
                        <Text
                          style={[
                            styles.metaInlineText,
                            { color: theme.textSecondary },
                          ]}
                        >
                          {priest.city}
                          {priest.experience_years
                            ? ` • ${priest.experience_years} ${
                                isHi ? 'वर्ष अनुभव' : 'yrs exp'
                              }`
                            : ''}
                        </Text>
                      </View>
                      {phone ? (
                        <View style={styles.metaInline}>
                          <Phone size={13} color={theme.textMuted} />
                          <Text
                            style={[
                              styles.metaInlineText,
                              { color: theme.textMuted },
                            ]}
                          >
                            {phone}
                          </Text>
                        </View>
                      ) : null}
                    </View>
                  </View>

                  {/* Stats Bar */}
                  <View
                    style={[
                      styles.statsStrip,
                      { borderTopColor: theme.border },
                    ]}
                  >
                    <View style={styles.statCell}>
                      <View style={styles.statValRow}>
                        <Star size={14} color={theme.warning} />
                        <Text style={[styles.statNum, { color: theme.text }]}>
                          {Number(priest.rating ?? 5.0).toFixed(1)}
                        </Text>
                      </View>
                      <Text
                        style={[styles.statCap, { color: theme.textMuted }]}
                      >
                        {isHi ? 'रेटिंग' : 'Rating'}
                      </Text>
                    </View>
                    <View style={styles.statCell}>
                      <Text style={[styles.statNum, { color: theme.primary }]}>
                        {priest.total_pujas_completed ?? 0}
                      </Text>
                      <Text
                        style={[styles.statCap, { color: theme.textMuted }]}
                      >
                        {isHi ? 'पूर्ण पूजाएं' : 'Completed'}
                      </Text>
                    </View>
                    <View style={styles.statCell}>
                      <Text style={[styles.statNum, { color: theme.success }]}>
                        {reliability}%
                      </Text>
                      <Text
                        style={[styles.statCap, { color: theme.textMuted }]}
                      >
                        {isHi ? 'विश्वसनीयता' : 'Reliability'}
                      </Text>
                    </View>
                  </View>
                </View>

                {/* Vedic Lineage & Bio Card */}
                <View
                  style={[
                    styles.detailCard,
                    {
                      backgroundColor: theme.surface,
                      borderColor: theme.border,
                    },
                  ]}
                >
                  <View style={styles.cardHeadingRow}>
                    <Award size={16} color={theme.primary} />
                    <Text style={[styles.cardHeading, { color: theme.text }]}>
                      {isHi ? 'वैदिक योग्यता एवं विशेषज्ञता' : 'Vedic Credentials & Bio'}
                    </Text>
                  </View>

                  <Text style={[styles.fieldLabel, { color: theme.textMuted }]}>
                    {isHi ? 'वैदिक योग्यता / शाखा' : 'Vedic Qualification / Lineage'}
                  </Text>
                  <Text style={[styles.fieldValue, { color: theme.text }]}>
                    {priest.vedic_qualification ||
                      (isHi ? 'उल्लिखित नहीं' : 'Not specified yet')}
                  </Text>

                  {priest.gurukul_or_institution ? (
                    <>
                      <Text
                        style={[
                          styles.fieldLabel,
                          { color: theme.textMuted, marginTop: 10 },
                        ]}
                      >
                        {isHi ? 'गुरुकुल / संस्थान' : 'Gurukul / Institution'}
                      </Text>
                      <Text style={[styles.fieldValue, { color: theme.text }]}>
                        {priest.gurukul_or_institution}
                      </Text>
                    </>
                  ) : null}

                  <Text
                    style={[
                      styles.fieldLabel,
                      { color: theme.textMuted, marginTop: 10 },
                    ]}
                  >
                    {isHi ? 'परिचय (Bio)' : 'About Acharya'}
                  </Text>
                  <Text
                    style={[
                      styles.fieldValue,
                      { color: theme.textSecondary, lineHeight: 20 },
                    ]}
                  >
                    {priest.bio ||
                      (isHi
                        ? 'अपना वैदिक परिचय जोड़ने के लिए ऊपर संपादित करें बटन दबाएँ।'
                        : 'Tap Edit above to add a short introduction for devotees.')}
                  </Text>

                  {/* Languages */}
                  <Text
                    style={[
                      styles.fieldLabel,
                      { color: theme.textMuted, marginTop: 12 },
                    ]}
                  >
                    {isHi ? 'भाषाएँ' : 'Languages Spoken'}
                  </Text>
                  <View style={styles.chipRow}>
                    {(priest.languages || []).map((lang) => (
                      <View
                        key={lang}
                        style={[
                          styles.chipTag,
                          {
                            backgroundColor: theme.surfaceSubtle,
                            borderColor: theme.border,
                          },
                        ]}
                      >
                        <Text
                          style={[
                            styles.chipTagText,
                            { color: theme.textSecondary },
                          ]}
                        >
                          {lang}
                        </Text>
                      </View>
                    ))}
                  </View>

                  {/* Specializations */}
                  {(priest.specializations || []).length > 0 ? (
                    <>
                      <Text
                        style={[
                          styles.fieldLabel,
                          { color: theme.textMuted, marginTop: 12 },
                        ]}
                      >
                        {isHi ? 'प्रमुख अनुष्ठान' : 'Ritual Specializations'}
                      </Text>
                      <View style={styles.chipRow}>
                        {(priest.specializations || []).map((spec) => (
                          <View
                            key={spec}
                            style={[
                              styles.chipTag,
                              {
                                backgroundColor: theme.primaryContainer,
                                borderColor: theme.borderActive,
                              },
                            ]}
                          >
                            <Text
                              style={[
                                styles.chipTagText,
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

                  {/* Service Areas */}
                  {(priest.service_areas || []).length > 0 ? (
                    <>
                      <Text
                        style={[
                          styles.fieldLabel,
                          { color: theme.textMuted, marginTop: 12 },
                        ]}
                      >
                        {isHi ? 'सेवा क्षेत्र (20 किमी आधार)' : 'Base Service Areas'}
                      </Text>
                      <Text
                        style={[
                          styles.fieldValue,
                          { color: theme.textSecondary },
                        ]}
                      >
                        {(priest.service_areas || []).join(' • ')}
                      </Text>
                    </>
                  ) : null}
                </View>

                {/* Reliability & Policy Card */}
                <View
                  style={[
                    styles.detailCard,
                    {
                      backgroundColor: theme.surface,
                      borderColor: theme.border,
                    },
                  ]}
                >
                  <View style={styles.cardHeadingRow}>
                    {reliability >= 85 ? (
                      <ShieldCheck size={16} color={theme.success} />
                    ) : (
                      <ShieldAlert size={16} color={theme.warning} />
                    )}
                    <Text style={[styles.cardHeading, { color: theme.text }]}>
                      {isHi
                        ? 'विश्वसनीयता और रद्दीकरण नीति'
                        : 'Reliability & 30-Day Drop Policy'}
                    </Text>
                  </View>

                  <View style={styles.reliabilityRow}>
                    <Text
                      style={[
                        styles.reliabilityScoreText,
                        { color: theme.success },
                      ]}
                    >
                      {reliability}% — {tierLabel}
                    </Text>
                    <View style={styles.dropRow}>
                      <AlertTriangle size={13} color={theme.warning} />
                      <Text
                        style={[styles.dropText, { color: theme.warning }]}
                      >
                        {isHi ? `ड्रॉप्स (30 दिन): ${drops}/2` : `Drops (30d): ${drops}/2`}
                      </Text>
                    </View>
                  </View>

                  <Text
                    style={[
                      styles.policyNote,
                      { color: theme.textSecondary },
                    ]}
                  >
                    {isHi
                      ? 'प्रत्येक पूर्ण पूजा पर +2% और SOS सहायता पूजा पर +5% विश्वसनीयता बढ़ती है (अधिकतम 100%)। 30 दिनों में 2 से अधिक आपातकालीन ड्रॉप होने पर खाता समीक्षा में जा सकता है।'
                      : 'Earn +2% per completed puja and +5% per SOS Rescue (capped at 100%). Exceeding 2 emergency drops in 30 days triggers an automatic safety review.'}
                  </Text>
                </View>
              </>
            ) : null}

            {/* Switch to Devotee Mode (Admin-Granted Dual Role Only) */}
            {allowDualRole ? (
              <TouchableOpacity
                onPress={async () => {
                  try {
                    const { data: authData } = await supabase.auth.getUser();
                    if (authData.user?.id) {
                      await setLastUsedMode(authData.user.id, 'devotee');
                    }
                  } catch {}
                  router.replace('/(tabs)/profile' as any);
                }}
                activeOpacity={0.85}
                style={[
                  styles.switchCard,
                  {
                    backgroundColor: theme.primaryContainer,
                    borderColor: theme.borderActive,
                  },
                ]}
              >
                <View style={styles.switchIconWrap}>
                  <Sparkles size={18} color={theme.onPrimaryContainer} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text
                    style={[
                      styles.switchTitle,
                      { color: theme.onPrimaryContainer },
                    ]}
                  >
                    {isHi ? 'भक्त मोड में जाएँ' : 'Switch to Devotee Mode'}
                  </Text>
                  <Text
                    style={[
                      styles.switchSub,
                      { color: theme.onPrimaryContainer },
                    ]}
                  >
                    {isHi
                      ? 'अपने परिवार के लिए पूजा बुक करने हेतु भक्त इंटरफ़ेस खोलें'
                      : 'Open the Devotee marketplace to book pujas for your family'}
                  </Text>
                </View>
                <ChevronRight size={18} color={theme.onPrimaryContainer} />
              </TouchableOpacity>
            ) : null}

            {/* Preferences */}
            <View
              style={[
                styles.settingsCard,
                { backgroundColor: theme.surface, borderColor: theme.border },
              ]}
            >
              <TouchableOpacity
                onPress={toggleTheme}
                style={[
                  styles.settingRow,
                  { borderBottomWidth: 1, borderBottomColor: theme.border },
                ]}
              >
                {themeMode === 'dark' ? (
                  <Sun size={18} color={theme.primary} />
                ) : (
                  <Moon size={18} color={theme.primary} />
                )}
                <View style={{ flex: 1 }}>
                  <Text style={[styles.settingTitle, { color: theme.text }]}>
                    {isHi ? 'थीम मोड' : 'Appearance'}
                  </Text>
                  <Text
                    style={[styles.settingSub, { color: theme.textMuted }]}
                  >
                    {themeMode === 'dark'
                      ? isHi
                        ? 'डार्क मोड सक्रिय'
                        : 'Dark Mode Active'
                      : isHi
                      ? 'लाइट मोड सक्रिय'
                      : 'Light Mode Active'}
                  </Text>
                </View>
                <Text style={[styles.settingAction, { color: theme.primary }]}>
                  {isHi ? 'बदलें' : 'Toggle'}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={() => setLanguage(isHi ? 'en' : 'hi')}
                style={[
                  styles.settingRow,
                  { borderBottomWidth: 1, borderBottomColor: theme.border },
                ]}
              >
                <Globe size={18} color={theme.primary} />
                <View style={{ flex: 1 }}>
                  <Text style={[styles.settingTitle, { color: theme.text }]}>
                    {isHi ? 'ऐप की भाषा' : 'App Language'}
                  </Text>
                  <Text
                    style={[styles.settingSub, { color: theme.textMuted }]}
                  >
                    {isHi ? 'हिन्दी (Hindi)' : 'English'}
                  </Text>
                </View>
                <Text style={[styles.settingAction, { color: theme.primary }]}>
                  {isHi ? 'English' : 'हिन्दी'}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={async () => {
                  setSupportOpen(true);
                  try {
                    const { data: authData } = await supabase.auth.getUser();
                    if (authData.user?.id) setAuthUserId(authData.user.id);
                  } catch {}
                }}
                style={[
                  styles.settingRow,
                  { borderBottomWidth: 1, borderBottomColor: theme.border },
                ]}
              >
                <HelpCircle size={18} color={theme.primary} />
                <View style={{ flex: 1 }}>
                  <Text style={[styles.settingTitle, { color: theme.text }]}>
                    {isHi ? 'सहायता और हेल्पलाइन' : 'Help & Support'}
                  </Text>
                  <Text
                    style={[styles.settingSub, { color: theme.textMuted }]}
                  >
                    {isHi
                      ? 'कॉल, व्हाट्सएप, ईमेल और सामान्य प्रश्न'
                      : 'Call, WhatsApp, email, and FAQs'}
                  </Text>
                </View>
                <ChevronRight size={17} color={theme.textMuted} />
              </TouchableOpacity>

              <TouchableOpacity
                onPress={() => setSignOutOpen(true)}
                style={styles.settingRow}
              >
                <LogOut size={18} color={theme.error} />
                <View style={{ flex: 1 }}>
                  <Text style={[styles.settingTitle, { color: theme.error }]}>
                    {isHi ? 'लॉग आउट करें' : 'Sign Out'}
                  </Text>
                  <Text
                    style={[styles.settingSub, { color: theme.textMuted }]}
                  >
                    {isHi
                      ? 'इस डिवाइस से सुरक्षित लॉग आउट'
                      : 'Securely sign out of this device'}
                  </Text>
                </View>
              </TouchableOpacity>
            </View>
          </ScrollView>
        )}
          <SupportModal
            visible={supportOpen}
            onClose={() => setSupportOpen(false)}
            role="priest"
            userId={authUserId}
          />

        {/* Edit Profile Modal */}
        <Modal
          visible={editOpen}
          transparent
          animationType="slide"
          onRequestClose={() => setEditOpen(false)}
        >
          <View style={styles.modalBackdrop}>
            <View
              style={[
                styles.modalSheet,
                { backgroundColor: theme.surface, borderColor: theme.border },
              ]}
            >
              <View
                style={[
                  styles.modalHeader,
                  { borderBottomColor: theme.border },
                ]}
              >
                <Text style={[styles.modalTitle, { color: theme.text }]}>
                  {isHi ? 'आचार्य विवरण संपादित करें' : 'Edit Acharya Profile'}
                </Text>
                <TouchableOpacity onPress={() => setEditOpen(false)}>
                  <X size={20} color={theme.textSecondary} />
                </TouchableOpacity>
              </View>

              <ScrollView
                contentContainerStyle={{ padding: 16, paddingBottom: 24 }}
                showsVerticalScrollIndicator={false}
              >
                <Text style={[styles.inputLabel, { color: theme.text }]}>
                  {isHi ? 'पूर्ण नाम *' : 'Full Name *'}
                </Text>
                <TextInput
                  value={draftName}
                  onChangeText={setDraftName}
                  placeholder="Acharya ..."
                  placeholderTextColor={theme.textMuted}
                  style={[
                    styles.input,
                    {
                      backgroundColor: theme.surfaceSubtle,
                      borderColor: theme.border,
                      color: theme.text,
                    },
                  ]}
                />

                <Text style={[styles.inputLabel, { color: theme.text }]}>
                  {isHi ? 'मुख्य शहर *' : 'Base City *'}
                </Text>
                <TextInput
                  value={draftCity}
                  onChangeText={setDraftCity}
                  placeholder="Kolkata"
                  placeholderTextColor={theme.textMuted}
                  style={[
                    styles.input,
                    {
                      backgroundColor: theme.surfaceSubtle,
                      borderColor: theme.border,
                      color: theme.text,
                    },
                  ]}
                />

                <Text style={[styles.inputLabel, { color: theme.text }]}>
                  {isHi
                    ? 'सेवा क्षेत्र (अल्पविराम से अलग करें)'
                    : 'Service Areas (comma separated)'}
                </Text>
                <TextInput
                  value={draftAreas}
                  onChangeText={setDraftAreas}
                  placeholder="New Town, Salt Lake, Howrah"
                  placeholderTextColor={theme.textMuted}
                  style={[
                    styles.input,
                    {
                      backgroundColor: theme.surfaceSubtle,
                      borderColor: theme.border,
                      color: theme.text,
                    },
                  ]}
                />

                <Text style={[styles.inputLabel, { color: theme.text }]}>
                  {isHi ? 'वैदिक योग्यता / शाखा' : 'Vedic Qualification / Lineage'}
                </Text>
                <TextInput
                  value={draftQual}
                  onChangeText={setDraftQual}
                  placeholder="Acharya (Shukla Yajurveda)"
                  placeholderTextColor={theme.textMuted}
                  style={[
                    styles.input,
                    {
                      backgroundColor: theme.surfaceSubtle,
                      borderColor: theme.border,
                      color: theme.text,
                    },
                  ]}
                />

                <Text style={[styles.inputLabel, { color: theme.text }]}>
                  {isHi ? 'गुरुकुल / संस्थान' : 'Gurukul / Institution'}
                </Text>
                <TextInput
                  value={draftGurukul}
                  onChangeText={setDraftGurukul}
                  placeholder="Sampurnanand Sanskrit Vishwavidyalaya"
                  placeholderTextColor={theme.textMuted}
                  style={[
                    styles.input,
                    {
                      backgroundColor: theme.surfaceSubtle,
                      borderColor: theme.border,
                      color: theme.text,
                    },
                  ]}
                />

                <Text style={[styles.inputLabel, { color: theme.text }]}>
                  {isHi ? 'अनुभव (वर्षों में)' : 'Experience (Years)'}
                </Text>
                <TextInput
                  value={draftExp}
                  onChangeText={(t) => setDraftExp(t.replace(/\D/g, ''))}
                  keyboardType="numeric"
                  placeholder="8"
                  placeholderTextColor={theme.textMuted}
                  style={[
                    styles.input,
                    {
                      backgroundColor: theme.surfaceSubtle,
                      borderColor: theme.border,
                      color: theme.text,
                    },
                  ]}
                />

                <Text style={[styles.inputLabel, { color: theme.text }]}>
                  {isHi ? 'भाषाएँ' : 'Languages'}
                </Text>
                <View style={styles.chipRow}>
                  {LANGUAGE_OPTIONS.map((lang) => {
                    const active = draftLangs.includes(lang);
                    return (
                      <TouchableOpacity
                        key={lang}
                        onPress={() =>
                          toggleChip(lang, draftLangs, setDraftLangs)
                        }
                        style={[
                          styles.chipBtn,
                          {
                            backgroundColor: active
                              ? theme.primaryContainer
                              : theme.surfaceSubtle,
                            borderColor: active
                              ? theme.borderActive
                              : theme.border,
                          },
                        ]}
                      >
                        <Text
                          style={[
                            styles.chipBtnText,
                            {
                              color: active
                                ? theme.onPrimaryContainer
                                : theme.textSecondary,
                            },
                          ]}
                        >
                          {lang}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>

                <Text
                  style={[
                    styles.inputLabel,
                    { color: theme.text, marginTop: 12 },
                  ]}
                >
                  {isHi ? 'प्रमुख अनुष्ठान' : 'Ritual Specializations'}
                </Text>
                <View style={styles.chipRow}>
                  {SPECIALIZATION_OPTIONS.map((spec) => {
                    const active = draftSpecs.includes(spec);
                    return (
                      <TouchableOpacity
                        key={spec}
                        onPress={() =>
                          toggleChip(spec, draftSpecs, setDraftSpecs)
                        }
                        style={[
                          styles.chipBtn,
                          {
                            backgroundColor: active
                              ? theme.primaryContainer
                              : theme.surfaceSubtle,
                            borderColor: active
                              ? theme.borderActive
                              : theme.border,
                          },
                        ]}
                      >
                        <Text
                          style={[
                            styles.chipBtnText,
                            {
                              color: active
                                ? theme.onPrimaryContainer
                                : theme.textSecondary,
                            },
                          ]}
                        >
                          {spec}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>

                <Text
                  style={[
                    styles.inputLabel,
                    { color: theme.text, marginTop: 12 },
                  ]}
                >
                  {isHi ? 'परिचय (Bio)' : 'Short Bio'}
                </Text>
                <TextInput
                  value={draftBio}
                  onChangeText={setDraftBio}
                  multiline
                  numberOfLines={3}
                  placeholder="Describe your Vedic lineage and puja experience..."
                  placeholderTextColor={theme.textMuted}
                  style={[
                    styles.textArea,
                    {
                      backgroundColor: theme.surfaceSubtle,
                      borderColor: theme.border,
                      color: theme.text,
                    },
                  ]}
                />

                <TouchableOpacity
                  onPress={handleSaveProfile}
                  disabled={saving}
                  style={[
                    styles.saveModalBtn,
                    { backgroundColor: theme.primary },
                  ]}
                >
                  {saving ? (
                    <ActivityIndicator size="small" color={theme.onPrimary} />
                  ) : (
                    <>
                      <Check size={16} color={theme.onPrimary} />
                      <Text
                        style={[
                          styles.saveModalBtnText,
                          { color: theme.onPrimary },
                        ]}
                      >
                        {isHi ? 'परिवर्तन सहेजें' : 'Save Changes'}
                      </Text>
                    </>
                  )}
                </TouchableOpacity>
              </ScrollView>
            </View>
          </View>
        </Modal>

        {/* Sign Out Modal */}
        <Modal
          visible={signOutOpen}
          transparent
          animationType="fade"
          onRequestClose={() => setSignOutOpen(false)}
        >
          <Pressable
            style={styles.confirmBackdrop}
            onPress={() => setSignOutOpen(false)}
          >
            <Pressable
              style={[
                styles.confirmBox,
                { backgroundColor: theme.surface, borderColor: theme.border },
              ]}
            >
              <Text style={[styles.confirmTitle, { color: theme.text }]}>
                {isHi ? 'लॉग आउट की पुष्टि करें' : 'Sign Out of Sanatan Setu?'}
              </Text>
              <Text
                style={[styles.confirmSub, { color: theme.textSecondary }]}
              >
                {isHi
                  ? 'लॉग आउट के बाद आप अपने मोबाइल नंबर से कभी भी पुनः प्रवेश कर सकते हैं।'
                  : 'You can sign back in anytime with your registered mobile number.'}
              </Text>
              <View style={styles.confirmActions}>
                <TouchableOpacity
                  onPress={() => setSignOutOpen(false)}
                  style={[
                    styles.confirmCancel,
                    { borderColor: theme.border },
                  ]}
                >
                  <Text
                    style={[
                      styles.confirmCancelText,
                      { color: theme.textSecondary },
                    ]}
                  >
                    {isHi ? 'रद्द करें' : 'Cancel'}
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={handleConfirmSignOut}
                  disabled={signingOut}
                  style={[
                    styles.confirmLogout,
                    { backgroundColor: theme.error },
                  ]}
                >
                  {signingOut ? (
                    <ActivityIndicator size="small" color="#FFF" />
                  ) : (
                    <Text style={styles.confirmLogoutText}>
                      {isHi ? 'लॉग आउट' : 'Sign Out'}
                    </Text>
                  )}
                </TouchableOpacity>
              </View>
            </Pressable>
          </Pressable>
        </Modal>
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
    gap: 10,
  },
  headerTitle: {
    fontSize: 21,
    fontWeight: '800',
  },
  headerSub: {
    fontSize: 12,
    marginTop: 2,
  },
  editHeaderBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
  },
  editHeaderText: {
    fontSize: 12,
    fontWeight: '800',
  },
  centerWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 42,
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
  identityCard: {
    borderRadius: 18,
    borderWidth: 1.5,
    padding: 16,
    marginBottom: 14,
  },
  identityTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 14,
  },
  avatarCircle: {
    width: 60,
    height: 60,
    borderRadius: 30,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarInitial: {
    fontSize: 24,
    fontWeight: '900',
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
  },
  fullName: {
    fontSize: 19,
    fontWeight: '800',
  },
  verifiedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginTop: 4,
  },
  verifiedLabel: {
    fontSize: 12,
    fontWeight: '700',
  },
  metaInline: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginTop: 4,
  },
  metaInlineText: {
    fontSize: 12,
    fontWeight: '600',
  },
  statsStrip: {
    flexDirection: 'row',
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: 1,
  },
  statCell: {
    flex: 1,
    alignItems: 'center',
  },
  statValRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  statNum: {
    fontSize: 18,
    fontWeight: '800',
  },
  statCap: {
    fontSize: 11,
    fontWeight: '600',
    marginTop: 2,
  },
  detailCard: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 15,
    marginBottom: 14,
  },
  cardHeadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    marginBottom: 12,
  },
  cardHeading: {
    fontSize: 15,
    fontWeight: '800',
  },
  fieldLabel: {
    fontSize: 11,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  fieldValue: {
    fontSize: 14,
    fontWeight: '600',
    marginTop: 3,
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 7,
    marginTop: 6,
  },
  chipTag: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
  },
  chipTagText: {
    fontSize: 12,
    fontWeight: '600',
  },
  reliabilityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  reliabilityScoreText: {
    fontSize: 14,
    fontWeight: '800',
  },
  dropRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  dropText: {
    fontSize: 12,
    fontWeight: '700',
  },
  policyNote: {
    fontSize: 12,
    lineHeight: 18,
  },
  switchCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 15,
    borderRadius: 16,
    borderWidth: 1.5,
    marginBottom: 14,
  },
  switchIconWrap: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.12)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  switchTitle: {
    fontSize: 15,
    fontWeight: '800',
  },
  switchSub: {
    fontSize: 12,
    marginTop: 2,
    opacity: 0.9,
  },
  settingsCard: {
    borderRadius: 16,
    borderWidth: 1,
    overflow: 'hidden',
  },
  settingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 15,
  },
  settingTitle: {
    fontSize: 14,
    fontWeight: '700',
  },
  settingSub: {
    fontSize: 12,
    marginTop: 2,
  },
  settingAction: {
    fontSize: 13,
    fontWeight: '800',
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.65)',
    justifyContent: 'flex-end',
  },
  modalSheet: {
    maxHeight: '88%',
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    borderTopWidth: 1,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderBottomWidth: 1,
  },
  modalTitle: {
    fontSize: 17,
    fontWeight: '800',
  },
  inputLabel: {
    fontSize: 12,
    fontWeight: '700',
    marginTop: 10,
    marginBottom: 6,
  },
  input: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    fontWeight: '600',
  },
  textArea: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    minHeight: 80,
    textAlignVertical: 'top',
  },
  chipBtn: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
  },
  chipBtnText: {
    fontSize: 12,
    fontWeight: '700',
  },
  saveModalBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    marginTop: 18,
    paddingVertical: 14,
    borderRadius: 14,
  },
  saveModalBtnText: {
    fontSize: 15,
    fontWeight: '800',
  },
  confirmBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.65)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },
  confirmBox: {
    width: '100%',
    maxWidth: 360,
    borderRadius: 18,
    borderWidth: 1,
    padding: 20,
  },
  confirmTitle: {
    fontSize: 17,
    fontWeight: '800',
  },
  confirmSub: {
    fontSize: 13,
    lineHeight: 19,
    marginTop: 6,
  },
  confirmActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 10,
    marginTop: 18,
  },
  confirmCancel: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1,
  },
  confirmCancelText: {
    fontSize: 13,
    fontWeight: '700',
  },
  confirmLogout: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 10,
  },
  confirmLogoutText: {
    color: '#FFF',
    fontSize: 13,
    fontWeight: '800',
  },
});