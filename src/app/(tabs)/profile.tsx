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
} from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { StatusBar } from 'expo-status-bar';
import {
  User,
  MapPin,
  Phone,
  Edit3,
  ShieldCheck,
  Sun,
  Moon,
  Globe,
  LogOut,
  Check,
  X,
  CalendarCheck,
  Sparkles,
  ChevronRight,
  Clock,
  AlertCircle,
  Camera,
  HelpCircle,
} from 'lucide-react-native';
import { pickAndUploadAvatar } from '../../lib/avatar';
import { setLastUsedMode } from '../../lib/authRouting';
import { SupportModal } from '../../components/SupportModal';
import { useAppSettings } from '../../context/AppSettingsContext';
import { supabase } from '../../lib/supabase';

interface PriestStatusInfo {
  id: string;
  verification_status: string;
  is_available: boolean;
  vedic_qualification: string | null;
}

const ACTIVE_BOOKING_STATUSES = [
  'pending',
  'accepted',
  'on_the_way',
  'arrived',
  'in_progress',
];

export default function ProfileScreen() {
  const router = useRouter();
  const { theme, themeMode, toggleTheme, language, setLanguage } = useAppSettings();
  const isHi = language === 'hi';

  const [loading, setLoading] = useState(true);
  const [userId, setUserId] = useState<string | null>(null);
  const [phone, setPhone] = useState<string>('');
  const [allowDualRole, setAllowDualRole] = useState(false);
  const [fullName, setFullName] = useState<string>('');
  const [city, setCity] = useState<string>('');
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [avatarMsg, setAvatarMsg] = useState<{ text: string; isError: boolean } | null>(null);

  const [totalBookings, setTotalBookings] = useState(0);
  const [activeBookings, setActiveBookings] = useState(0);
  const [priestInfo, setPriestInfo] = useState<PriestStatusInfo | null>(null);

  // Edit Profile Modal State
  const [editOpen, setEditOpen] = useState(false);
  const [draftName, setDraftName] = useState('');
  const [draftCity, setDraftCity] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileMsg, setProfileMsg] = useState<string | null>(null);

  // Portal Info & Sign Out Modal State
  const [portalNote, setPortalNote] = useState<string | null>(null);
  const [signOutOpen, setSignOutOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [supportOpen, setSupportOpen] = useState(false);

  const loadProfileData = useCallback(async () => {
    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!user) {
        setUserId(null);
        setPhone(isHi ? 'लॉगिन नहीं है' : 'Not signed in');
        return;
      }

      setUserId(user.id);
      setPhone(
        user.phone
          ? `+${user.phone.replace(/^\+/, '')}`
          : user.email || (isHi ? 'सत्यापित खाता' : 'Verified Account')
      );

      const [profileRes, bookingsRes, priestRes] = await Promise.all([
        supabase
          .from('profiles')
          .select('full_name, city, allow_dual_role, avatar_url')
          .eq('id', user.id)
          .maybeSingle(),
        supabase
          .from('bookings')
          .select('booking_status')
          .eq('devotee_id', user.id),
        supabase
          .from('priest_profiles')
          .select('id, verification_status, is_available, vedic_qualification')
          .eq('user_id', user.id)
          .maybeSingle(),
      ]);

      if (profileRes.data) {
        setFullName(profileRes.data.full_name || '');
        setCity(profileRes.data.city || '');
        setAllowDualRole(Boolean(profileRes.data?.allow_dual_role));
        setAvatarUrl(profileRes.data.avatar_url || null);
      }

      if (bookingsRes.data) {
        setTotalBookings(bookingsRes.data.length);
        setActiveBookings(
          bookingsRes.data.filter((b: any) =>
            ACTIVE_BOOKING_STATUSES.includes(b.booking_status)
          ).length
        );
      }

      setPriestInfo((priestRes.data as PriestStatusInfo) || null);
    } catch (err) {
      console.error('Error loading profile:', err);
    } finally {
      setLoading(false);
    }
  }, [isHi]);

  useFocusEffect(
    useCallback(() => {
      loadProfileData();
    }, [loadProfileData])
  );

  const handleChangeAvatar = async () => {
    if (uploadingAvatar) return;
    setAvatarMsg(null);
    setUploadingAvatar(true);
    try {
      const { data: authData } = await supabase.auth.getUser();
      const uid = authData.user?.id || userId;
      if (!uid) {
        setAvatarMsg({ text: 'Please sign in first.', isError: true });
        return;
      }

      const res = await pickAndUploadAvatar(uid, 'devotee');
      if (res.cancelled) return;
      if (res.error || !res.url) {
        setAvatarMsg({
          text: res.error || 'Failed to upload profile photo.',
          isError: true,
        });
        return;
      }

      const { error: dbErr } = await supabase
        .from('profiles')
        .update({ avatar_url: res.url })
        .eq('id', uid);

      if (dbErr) {
        setAvatarMsg({ text: dbErr.message, isError: true });
        return;
      }

      setAvatarUrl(res.url);
      setAvatarMsg({
        text: isHi ? 'प्रोफ़ाइल फ़ोटो अपडेट हो गई।' : 'Profile photo updated.',
        isError: false,
      });
    } finally {
      setUploadingAvatar(false);
    }
  };

  const openEditModal = () => {
    setProfileMsg(null);
    setDraftName(fullName);
    setDraftCity(city);
    setEditOpen(true);
  };

  const handleSaveProfile = async () => {
    if (!userId) return;
    setProfileMsg(null);

    if (!draftName.trim()) {
      setProfileMsg(
        isHi ? 'कृपया अपना पूरा नाम दर्ज करें।' : 'Please enter your full name.'
      );
      return;
    }

    setSavingProfile(true);
    try {
      const { error } = await supabase
        .from('profiles')
        .update({
          full_name: draftName.trim(),
          city: draftCity.trim() || null,
        })
        .eq('id', userId);

      if (error) throw error;

      setFullName(draftName.trim());
      setCity(draftCity.trim());
      setEditOpen(false);
    } catch (err: any) {
      setProfileMsg(err?.message || 'Could not update profile.');
    } finally {
      setSavingProfile(false);
    }
  };

  const handlePriestPortalPress = async () => {
    setPortalNote(null);
    if (!priestInfo) {
      router.push('/(onboarding)/select-role');
      return;
    }

    if (priestInfo.verification_status === 'approved') {
      if (!allowDualRole) {
        setPortalNote(
          isHi
            ? 'डुअल-रोल सुविधा केवल एडमिन द्वारा अनुमत खातों के लिए उपलब्ध है।'
            : 'Dual-role switching is enabled only for admin-granted accounts.'
        );
        return;
      }
      if (userId) {
        await setLastUsedMode(userId, 'priest');
      }
      router.replace('/(priest)/dashboard' as any);
      return;
    }

    router.push('/(onboarding)/priest-roadmap' as any);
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
  

  const avatarInitial = fullName.trim() ? fullName.trim()[0].toUpperCase() : 'ॐ';

  const priestBadge = (() => {
    if (!priestInfo) {
      return {
        label: isHi ? 'आचार्य के रूप में जुड़ें' : 'Join as Verified Acharya',
        sub: isHi
          ? '5-चरणीय सत्यापन पूरा करें और अपने शहर में वैदिक पूजा बुकिंग प्राप्त करें'
          : 'Complete 5-stage vetting to receive verified puja bookings in your city',
        pillText: isHi ? 'आवेदन करें' : 'Apply',
        pillColor: theme.primary,
        pillBg: theme.primaryContainer,
      };
    }

    if (priestInfo.verification_status === 'approved') {
      return {
        label: isHi ? 'आचार्य पोर्टल (सत्यापित)' : 'Acharya Portal (Verified)',
        sub:
          priestInfo.vedic_qualification ||
          (isHi
            ? 'लाइव बुकिंग अनुरोध और पूजा ट्रैकिंग प्रबंधित करें'
            : 'Manage live booking requests, PIN verification & active pujas'),
        pillText: isHi ? 'सत्यापित' : 'Approved',
        pillColor: theme.success,
        pillBg: 'rgba(22, 163, 74, 0.16)',
      };
    }

    return {
      label: isHi ? 'आचार्य आवेदन प्रगति पर' : 'Acharya Application In Review',
      sub: isHi
        ? 'हमारी टीम आपके दस्तावेज़ और वैदिक विवरण की जांच कर रही है'
        : 'Our team is completing your 5-stage verification check',
      pillText: isHi ? 'समीक्षाधीन' : 'In Review',
      pillColor: '#D97706',
      pillBg: 'rgba(217, 119, 6, 0.16)',
    };
  })();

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
                {isHi ? 'मेरी प्रोफ़ाइल' : 'My Profile'}
              </Text>
              <Text style={[styles.headerSub, { color: theme.textMuted }]}>
                {isHi ? 'खाता, भाषा एवं आचार्य पोर्टल' : 'Account, preferences & Acharya portal'}
              </Text>
            </View>

            <TouchableOpacity
              onPress={openEditModal}
              style={[
                styles.editHeaderBtn,
                { backgroundColor: theme.surface, borderColor: theme.border },
              ]}
            >
              <Edit3 size={15} color={theme.primary} />
              <Text style={[styles.editHeaderText, { color: theme.primary }]}>
                {isHi ? 'संपादित करें' : 'Edit'}
              </Text>
            </TouchableOpacity>
          </View>
        </View>

        {loading ? (
          <View style={styles.centerBlock}>
            <ActivityIndicator size="large" color={theme.primary} />
          </View>
        ) : (
          <ScrollView
            contentContainerStyle={styles.scrollContent}
            showsVerticalScrollIndicator={false}
          >
            {/* Identity Card */}
            <View
              style={[
                styles.identityCard,
                { backgroundColor: theme.surface, borderColor: theme.border },
              ]}
            >
              <TouchableOpacity
                onPress={handleChangeAvatar}
                disabled={uploadingAvatar}
                activeOpacity={0.85}
                accessibilityLabel="Change profile photo"
                style={styles.avatarWrap}
              >
                <View
                  style={[
                    styles.avatar,
                    {
                      backgroundColor: theme.primaryContainer,
                      borderColor: theme.primary,
                    },
                  ]}
                >
                  {avatarUrl ? (
                    <Image
                      source={{ uri: avatarUrl }}
                      style={styles.avatarImg}
                      resizeMode="cover"
                    />
                  ) : (
                    <Text style={[styles.avatarText, { color: theme.primary }]}>
                      {avatarInitial}
                    </Text>
                  )}
                </View>

                <View
                  style={[
                    styles.avatarCameraBadge,
                    {
                      backgroundColor: theme.primary,
                      borderColor: theme.surface,
                    },
                  ]}
                >
                  {uploadingAvatar ? (
                    <ActivityIndicator
                      size="small"
                      color={theme.onPrimary}
                      style={{ transform: [{ scale: 0.65 }] }}
                    />
                  ) : (
                    <Camera size={13} color={theme.onPrimary} />
                  )}
                </View>
              </TouchableOpacity>

              {avatarMsg && (
                <Text
                  style={[
                    styles.avatarMsgText,
                    { color: avatarMsg.isError ? theme.error : theme.success },
                  ]}
                >
                  {avatarMsg.text}
                </Text>
              )}

              <Text style={[styles.userName, { color: theme.text }]}>
                {fullName || (isHi ? 'सनातन सेतु भक्त' : 'Sanatan Setu Devotee')}
              </Text>

              <View style={styles.metaChipRow}>
                <View
                  style={[
                    styles.metaChip,
                    { backgroundColor: theme.surfaceSubtle, borderColor: theme.border },
                  ]}
                >
                  <Phone size={13} color={theme.primary} />
                  <Text style={[styles.metaChipText, { color: theme.textSecondary }]}>
                    {phone}
                  </Text>
                </View>

                <View
                  style={[
                    styles.metaChip,
                    { backgroundColor: theme.surfaceSubtle, borderColor: theme.border },
                  ]}
                >
                  <MapPin size={13} color={theme.primary} />
                  <Text style={[styles.metaChipText, { color: theme.textSecondary }]}>
                    {city || (isHi ? 'शहर जोड़ें' : 'Add City')}
                  </Text>
                </View>
              </View>

              {/* Quick Booking Stats */}
              <View style={[styles.statsRow, { borderTopColor: theme.border }]}>
                <TouchableOpacity
                  onPress={() => router.push('/(tabs)/bookings')}
                  style={styles.statBox}
                >
                  <Text style={[styles.statNumber, { color: theme.primary }]}>
                    {activeBookings}
                  </Text>
                  <Text style={[styles.statLabel, { color: theme.textMuted }]}>
                    {isHi ? 'सक्रिय पूजा' : 'Active Pujas'}
                  </Text>
                </TouchableOpacity>

                <View style={[styles.statDivider, { backgroundColor: theme.border }]} />

                <TouchableOpacity
                  onPress={() => router.push('/(tabs)/bookings')}
                  style={styles.statBox}
                >
                  <Text style={[styles.statNumber, { color: theme.text }]}>
                    {totalBookings}
                  </Text>
                  <Text style={[styles.statLabel, { color: theme.textMuted }]}>
                    {isHi ? 'कुल बुकिंग' : 'Total Bookings'}
                  </Text>
                </TouchableOpacity>
              </View>
            </View>

            {/* Acharya / Priest Portal Entry Card */}
            <TouchableOpacity
              activeOpacity={0.86}
              onPress={handlePriestPortalPress}
              style={[
                styles.card,
                { backgroundColor: theme.surface, borderColor: theme.primary },
              ]}
            >
              <View style={styles.portalTop}>
                <View
                  style={[
                    styles.portalIcon,
                    { backgroundColor: theme.primaryContainer },
                  ]}
                >
                  {priestInfo?.verification_status === 'approved' ? (
                    <ShieldCheck size={22} color={theme.primary} />
                  ) : priestInfo ? (
                    <Clock size={22} color="#D97706" />
                  ) : (
                    <Sparkles size={22} color={theme.primary} />
                  )}
                </View>

                <View style={{ flex: 1 }}>
                  <View style={styles.portalTitleRow}>
                    <Text style={[styles.portalTitle, { color: theme.text }]}>
                      {priestBadge.label}
                    </Text>
                    <View
                      style={[
                        styles.portalPill,
                        { backgroundColor: priestBadge.pillBg },
                      ]}
                    >
                      <Text
                        style={[
                          styles.portalPillText,
                          { color: priestBadge.pillColor },
                        ]}
                      >
                        {priestBadge.pillText}
                      </Text>
                    </View>
                  </View>
                  <Text style={[styles.portalSub, { color: theme.textSecondary }]}>
                    {priestBadge.sub}
                  </Text>
                </View>

                <ChevronRight size={18} color={theme.textMuted} />
              </View>

              {portalNote && (
                <View
                  style={[
                    styles.portalNoteBox,
                    {
                      backgroundColor: theme.surfaceSubtle,
                      borderColor: theme.border,
                    },
                  ]}
                >
                  <Text style={[styles.portalNoteText, { color: theme.text }]}>
                    {portalNote}
                  </Text>
                </View>
              )}
            </TouchableOpacity>

            {/* App Preferences Card */}
            <View
              style={[
                styles.card,
                { backgroundColor: theme.surface, borderColor: theme.border },
              ]}
            >
              <Text style={[styles.sectionTitle, { color: theme.text }]}>
                {isHi ? 'ऐप प्राथमिकताएँ' : 'App Preferences'}
              </Text>

              {/* Language Row */}
              <View style={[styles.prefRow, { borderBottomColor: theme.border }]}>
                <View style={styles.prefLeft}>
                  <Globe size={18} color={theme.primary} />
                  <View>
                    <Text style={[styles.prefTitle, { color: theme.text }]}>
                      {isHi ? 'भाषा' : 'Language'}
                    </Text>
                    <Text style={[styles.prefSub, { color: theme.textMuted }]}>
                      {isHi ? 'English या हिन्दी चुनें' : 'Switch between English & Hindi'}
                    </Text>
                  </View>
                </View>

                <View
                  style={[
                    styles.langSwitch,
                    { backgroundColor: theme.surfaceSubtle, borderColor: theme.border },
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
              </View>

              {/* Theme Row */}
              <TouchableOpacity onPress={toggleTheme} style={styles.prefRowLast}>
                <View style={styles.prefLeft}>
                  {themeMode === 'light' ? (
                    <Sun size={18} color={theme.primary} />
                  ) : (
                    <Moon size={18} color={theme.primary} />
                  )}
                  <View>
                    <Text style={[styles.prefTitle, { color: theme.text }]}>
                      {isHi ? 'थीम मोड' : 'Appearance'}
                    </Text>
                    <Text style={[styles.prefSub, { color: theme.textMuted }]}>
                      {themeMode === 'light'
                        ? isHi
                          ? 'केसरिया लाइट मोड सक्रिय'
                          : 'Warm Saffron Light active'
                        : isHi
                        ? 'डार्क मोड सक्रिय'
                        : 'Sacred Dark Mode active'}
                    </Text>
                  </View>
                </View>

                <View
                  style={[
                    styles.themeChip,
                    { backgroundColor: theme.primaryContainer },
                  ]}
                >
                  <Text style={[styles.themeChipText, { color: theme.primary }]}>
                    {themeMode === 'light'
                      ? isHi
                        ? 'लाइट'
                        : 'Light'
                      : isHi
                      ? 'डार्क'
                      : 'Dark'}
                  </Text>
                </View>
              </TouchableOpacity>
            </View>

            {/* Quick Links & Trust Card */}
            <View
              style={[
                styles.card,
                { backgroundColor: theme.surface, borderColor: theme.border },
              ]}
            >
              <TouchableOpacity
                onPress={() => router.push('/(tabs)/bookings')}
                style={[styles.linkRow, { borderBottomColor: theme.border }]}
              >
                <CalendarCheck size={18} color={theme.primary} />
                <Text style={[styles.linkText, { color: theme.text }]}>
                  {isHi ? 'मेरी पूजा बुकिंग एवं पिन देखें' : 'View My Bookings & Start PINs'}
                </Text>
                <ChevronRight size={17} color={theme.textMuted} />
              </TouchableOpacity>

              <TouchableOpacity
                onPress={() => router.push('/(tabs)/priests')}
                style={styles.linkRowLast}
              >
                <ShieldCheck size={18} color={theme.success} />
                <Text style={[styles.linkText, { color: theme.text }]}>
                  {isHi ? '5-चरणीय आचार्य सत्यापन मानक' : '5-Stage Acharya Vetting Standard'}
                </Text>
                <ChevronRight size={17} color={theme.textMuted} />
              </TouchableOpacity>

              <TouchableOpacity
                onPress={() => setSupportOpen(true)}
                style={[styles.supportLinkRow, { borderTopColor: theme.border }]}
              >
                <HelpCircle size={18} color={theme.primary} />
                <Text style={[styles.linkText, { color: theme.text }]}>
                  {isHi ? 'सहायता और हेल्पलाइन' : 'Help & Support'}
                </Text>
                <ChevronRight size={17} color={theme.textMuted} />
              </TouchableOpacity>
            </View>

            {/* Sign Out Button */}
            <TouchableOpacity
              onPress={() => setSignOutOpen(true)}
              style={[
                styles.logoutBtn,
                {
                  borderColor: 'rgba(220, 38, 38, 0.45)',
                  backgroundColor: 'rgba(220, 38, 38, 0.08)',
                },
              ]}
            >
              <LogOut size={17} color={theme.error} />
              <Text style={[styles.logoutText, { color: theme.error }]}>
                {isHi ? 'लॉग आउट करें' : 'Sign Out'}
              </Text>
            </TouchableOpacity>

            <Text style={[styles.versionNote, { color: theme.textMuted }]}>
              Sanatan Setu • 20/80 Transparent Dakshina Platform
            </Text>
          </ScrollView>
        )}
        <SupportModal
          visible={supportOpen}
          onClose={() => setSupportOpen(false)}
          role="devotee"
          userId={userId}
        />
      </SafeAreaView>

      {/* Edit Profile Modal */}
      <Modal
        visible={editOpen}
        transparent
        animationType="fade"
        onRequestClose={() => {
          if (!savingProfile) setEditOpen(false);
        }}
      >
        <Pressable
          style={styles.modalBackdrop}
          onPress={() => !savingProfile && setEditOpen(false)}
        >
          <Pressable
            onPress={() => {}}
            style={[
              styles.modalCard,
              { backgroundColor: theme.surface, borderColor: theme.border },
            ]}
          >
            <View style={styles.modalHeaderRow}>
              <Text style={[styles.modalTitle, { color: theme.text }]}>
                {isHi ? 'प्रोफ़ाइल संपादित करें' : 'Edit Profile'}
              </Text>
              <TouchableOpacity onPress={() => !savingProfile && setEditOpen(false)}>
                <X size={20} color={theme.textMuted} />
              </TouchableOpacity>
            </View>

            <Text style={[styles.inputLabel, { color: theme.textSecondary }]}>
              {isHi ? 'पूरा नाम *' : 'Full Name *'}
            </Text>
            <View
              style={[
                styles.inputWrap,
                { backgroundColor: theme.surfaceSubtle, borderColor: theme.border },
              ]}
            >
              <User size={16} color={theme.primary} />
              <TextInput
                value={draftName}
                onChangeText={setDraftName}
                placeholder={isHi ? 'अपना पूरा नाम लिखें' : 'Enter your full name'}
                placeholderTextColor={theme.textMuted}
                style={[styles.input, { color: theme.text }]}
              />
            </View>

            <Text style={[styles.inputLabel, { color: theme.textSecondary }]}>
              {isHi ? 'शहर / कस्बा' : 'City / Town'}
            </Text>
            <View
              style={[
                styles.inputWrap,
                { backgroundColor: theme.surfaceSubtle, borderColor: theme.border },
              ]}
            >
              <MapPin size={16} color={theme.primary} />
              <TextInput
                value={draftCity}
                onChangeText={setDraftCity}
                placeholder={isHi ? 'जैसे: कोलकाता या वाराणसी' : 'e.g. Kolkata or Varanasi'}
                placeholderTextColor={theme.textMuted}
                style={[styles.input, { color: theme.text }]}
              />
            </View>

            {profileMsg && (
              <View style={styles.errRow}>
                <AlertCircle size={14} color={theme.error} />
                <Text style={[styles.errText, { color: theme.error }]}>
                  {profileMsg}
                </Text>
              </View>
            )}

            <TouchableOpacity
              onPress={handleSaveProfile}
              disabled={savingProfile}
              style={[styles.saveBtn, { backgroundColor: theme.primary }]}
            >
              {savingProfile ? (
                <ActivityIndicator color={theme.onPrimary} />
              ) : (
                <>
                  <Check size={17} color={theme.onPrimary} />
                  <Text style={[styles.saveBtnText, { color: theme.onPrimary }]}>
                    {isHi ? 'परिवर्तन सहेजें' : 'Save Changes'}
                  </Text>
                </>
              )}
            </TouchableOpacity>
          </Pressable>
        </Pressable>
      </Modal>

      {/* Sign Out Confirmation Modal */}
      <Modal
        visible={signOutOpen}
        transparent
        animationType="fade"
        onRequestClose={() => {
          if (!signingOut) setSignOutOpen(false);
        }}
      >
        <Pressable
          style={styles.modalBackdrop}
          onPress={() => !signingOut && setSignOutOpen(false)}
        >
          <Pressable
            onPress={() => {}}
            style={[
              styles.modalCard,
              { backgroundColor: theme.surface, borderColor: theme.border },
            ]}
          >
            <Text style={[styles.modalTitle, { color: theme.text, marginBottom: 8 }]}>
              {isHi ? 'क्या आप लॉग आउट करना चाहते हैं?' : 'Sign out of Sanatan Setu?'}
            </Text>
            <Text style={[styles.modalDesc, { color: theme.textSecondary }]}>
              {isHi
                ? 'आप कभी भी अपने मोबाइल नंबर और OTP से वापस लॉगिन कर सकते हैं।'
                : 'You can sign back in anytime using your mobile number and OTP.'}
            </Text>
            <View style={styles.modalBtnRow}>
              <TouchableOpacity
                onPress={() => setSignOutOpen(false)}
                disabled={signingOut}
                style={[styles.cancelModalBtn, { borderColor: theme.border }]}
              >
                <Text style={{ color: theme.text, fontWeight: '700' }}>
                  {isHi ? 'रद्द करें' : 'Cancel'}
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={handleConfirmSignOut}
                disabled={signingOut}
                style={[styles.dangerModalBtn, { backgroundColor: theme.error }]}
              >
                {signingOut ? (
                  <ActivityIndicator size="small" color="#FFF" />
                ) : (
                  <Text style={{ color: '#FFF', fontWeight: '800' }}>
                    {isHi ? 'लॉग आउट' : 'Sign Out'}
                  </Text>
                )}
              </TouchableOpacity>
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
  editHeaderBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1,
  },
  editHeaderText: { fontSize: 12.5, fontWeight: '800' },
  centerBlock: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  scrollContent: {
    width: '100%',
    maxWidth: 560,
    alignSelf: 'center',
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 36,
  },
  identityCard: {
    borderRadius: 20,
    borderWidth: 1,
    padding: 20,
    alignItems: 'center',
    marginBottom: 14,
  },
  avatarWrap: {
    width: 74,
    height: 74,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  avatar: {
    width: 70,
    height: 70,
    borderRadius: 35,
    borderWidth: 1.5,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarImg: {
    width: '100%',
    height: '100%',
    borderRadius: 35,
  },
  avatarCameraBadge: {
    position: 'absolute',
    right: 0,
    bottom: 0,
    width: 26,
    height: 26,
    borderRadius: 13,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarMsgText: {
    fontSize: 12,
    fontWeight: '700',
    textAlign: 'center',
    marginBottom: 8,
    marginTop: -4,
  },
  avatarText: { fontSize: 30, fontWeight: '800' },
  userName: { fontSize: 20, fontWeight: '800', marginBottom: 10 },
  metaChipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 8,
    marginBottom: 16,
  },
  metaChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
  },
  metaChipText: { fontSize: 12.5, fontWeight: '600' },
  statsRow: {
    flexDirection: 'row',
    width: '100%',
    borderTopWidth: 1,
    paddingTop: 14,
  },
  statBox: { flex: 1, alignItems: 'center' },
  statDivider: { width: 1, height: 34 },
  statNumber: { fontSize: 20, fontWeight: '900' },
  statLabel: { fontSize: 12, fontWeight: '600', marginTop: 2 },
  card: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 16,
    marginBottom: 14,
  },
  portalTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  portalIcon: {
    width: 46,
    height: 46,
    borderRadius: 23,
    alignItems: 'center',
    justifyContent: 'center',
  },
  portalTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 3,
  },
  portalTitle: { fontSize: 15, fontWeight: '800' },
  portalPill: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999 },
  portalPillText: { fontSize: 11, fontWeight: '800' },
  portalSub: { fontSize: 12.5, lineHeight: 17 },
  portalNoteBox: {
    marginTop: 12,
    borderRadius: 12,
    borderWidth: 1,
    padding: 10,
  },
  portalNoteText: { fontSize: 12.5, lineHeight: 18, fontWeight: '600' },
  sectionTitle: { fontSize: 15, fontWeight: '800', marginBottom: 10 },
  prefRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
    borderBottomWidth: 1,
    gap: 10,
  },
  prefRowLast: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 12,
    gap: 10,
  },
  prefLeft: { flexDirection: 'row', alignItems: 'center', gap: 12, flex: 1 },
  prefTitle: { fontSize: 14, fontWeight: '700' },
  prefSub: { fontSize: 12, marginTop: 1 },
  langSwitch: {
    flexDirection: 'row',
    padding: 3,
    borderRadius: 999,
    borderWidth: 1,
  },
  langBtn: { paddingHorizontal: 11, paddingVertical: 5, borderRadius: 999 },
  langBtnText: { fontSize: 12, fontWeight: '800' },
  themeChip: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999 },
  themeChipText: { fontSize: 12.5, fontWeight: '800' },
  linkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingBottom: 12,
    borderBottomWidth: 1,
  },
  linkRowLast: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingTop: 12,
  },
  linkText: { flex: 1, fontSize: 14, fontWeight: '700' },
  logoutBtn: {
    height: 48,
    borderRadius: 14,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 4,
  },
  logoutText: { fontSize: 14.5, fontWeight: '800' },
  versionNote: {
    textAlign: 'center',
    fontSize: 11.5,
    fontWeight: '600',
    marginTop: 16,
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
    maxWidth: 400,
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
  modalTitle: { fontSize: 18, fontWeight: '800' },
  modalDesc: { fontSize: 13.5, lineHeight: 19, marginBottom: 18 },
  inputLabel: { fontSize: 12.5, fontWeight: '700', marginBottom: 6 },
  inputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    height: 46,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
    marginBottom: 14,
  },
  input: { flex: 1, fontSize: 14 },
  errRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 12,
  },
  errText: { fontSize: 12.5, fontWeight: '700', flex: 1 },
  saveBtn: {
    height: 46,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  saveBtnText: { fontSize: 14.5, fontWeight: '800' },
  modalBtnRow: { flexDirection: 'row', gap: 10 },
  cancelModalBtn: {
    flex: 1,
    height: 44,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dangerModalBtn: {
    flex: 1,
    height: 44,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  supportLinkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 13,
    borderTopWidth: 1,
  },
});