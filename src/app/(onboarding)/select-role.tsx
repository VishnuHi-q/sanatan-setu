import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  ScrollView,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { StatusBar } from 'expo-status-bar';
import { useRouter } from 'expo-router';
import {
  Sparkles,
  ShieldCheck,
  ArrowRight,
  User,
  MapPin,
  Globe,
  CheckCircle2,
  LogOut,
  AlertCircle,
} from 'lucide-react-native';
import { supabase } from '../../lib/supabase';

type SelectedRole = 'devotee' | 'priest';

export default function SelectRoleScreen() {
  const router = useRouter();
  const [selectedRole, setSelectedRole] = useState<SelectedRole>('devotee');
  const [fullName, setFullName] = useState('');
  const [city, setCity] = useState('');
  const [language, setLanguage] = useState<'en' | 'hi'>('en');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleContinue = async () => {
    setErrorMsg(null);

    if (selectedRole === 'devotee') {
      if (!fullName.trim()) {
        setErrorMsg('Please enter your full name to continue.');
        return;
      }
      if (!city.trim()) {
        setErrorMsg('Please enter your city so we can show rituals near you.');
        return;
      }
    }

    setLoading(true);
    try {
      const {
        data: { user },
        error: userError,
      } = await supabase.auth.getUser();

      if (userError || !user) {
        router.replace('/(auth)/login');
        return;
      }

      const { error: upsertError } = await supabase.from('profiles').upsert({
        id: user.id,
        phone: user.phone ?? null,
        full_name: selectedRole === 'devotee' ? fullName.trim() : null,
        city: selectedRole === 'devotee' ? city.trim() : null,
        role: selectedRole,
        language,
      });

      if (upsertError) {
        setErrorMsg(upsertError.message);
        setLoading(false);
        return;
      }

      if (selectedRole === 'devotee') {
        router.replace('/(tabs)/home');
      } else {
        router.replace('/(onboarding)/priest-application' as any);
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Something went wrong. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleSignOut = async () => {
    await supabase.auth.signOut();
    router.replace('/(auth)/login');
  };

  return (
    <LinearGradient colors={['#1A0A04', '#0D0502', '#080301']} style={styles.container}>
      <StatusBar style="light" />
      <SafeAreaView style={styles.safeArea}>
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.flex}
        >
          <ScrollView
            contentContainerStyle={styles.scrollContent}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
          >
            {/* Top Bar */}
            <View style={styles.topBar}>
              <View style={styles.brandBadge}>
                <Text style={styles.brandOm}>ॐ</Text>
                <Text style={styles.brandName}>Sanatan Setu</Text>
              </View>

              <TouchableOpacity
                onPress={handleSignOut}
                style={styles.signOutBtn}
                activeOpacity={0.7}
              >
                <LogOut size={16} color="#D6C3A5" />
                <Text style={styles.signOutText}>Switch Account</Text>
              </TouchableOpacity>
            </View>

            {/* Heading */}
            <View style={styles.headerBlock}>
              <Text style={styles.kicker}>✦ WELCOME TO SANATAN SETU</Text>
              <Text style={styles.title}>How will you use the app?</Text>
              <Text style={styles.subtitle}>
                Choose your role to personalize your experience. Priests go through our
                5-stage verification before accepting bookings.
              </Text>
            </View>

            {/* Role Cards */}
            <View style={styles.cardsContainer}>
              {/* Devotee Card */}
              <TouchableOpacity
                activeOpacity={0.85}
                onPress={() => {
                  setSelectedRole('devotee');
                  setErrorMsg(null);
                }}
                style={[
                  styles.roleCard,
                  selectedRole === 'devotee' && styles.roleCardActive,
                ]}
              >
                <View style={styles.roleHeader}>
                  <View
                    style={[
                      styles.iconWrap,
                      selectedRole === 'devotee' && styles.iconWrapActive,
                    ]}
                  >
                    <Sparkles
                      size={22}
                      color={selectedRole === 'devotee' ? '#0D0502' : '#FBBF24'}
                    />
                  </View>
                  <View style={styles.roleTitleWrap}>
                    <Text style={styles.roleTitle}>Devotee / Yajman</Text>
                    <Text style={styles.roleHindi}>भक्त / यजमान</Text>
                  </View>
                  <View
                    style={[
                      styles.radioOuter,
                      selectedRole === 'devotee' && styles.radioOuterActive,
                    ]}
                  >
                    {selectedRole === 'devotee' && <View style={styles.radioInner} />}
                  </View>
                </View>

                <Text style={styles.roleDesc}>
                  Book verified Vedic priests for pujas & sanskars, choose with or without
                  samagri, pay 20% advance, and track Pandit ji live on arrival.
                </Text>
              </TouchableOpacity>

              {/* Priest Card */}
              <TouchableOpacity
                activeOpacity={0.85}
                onPress={() => {
                  setSelectedRole('priest');
                  setErrorMsg(null);
                }}
                style={[
                  styles.roleCard,
                  selectedRole === 'priest' && styles.roleCardActive,
                ]}
              >
                <View style={styles.roleHeader}>
                  <View
                    style={[
                      styles.iconWrap,
                      selectedRole === 'priest' && styles.iconWrapActive,
                    ]}
                  >
                    <ShieldCheck
                      size={22}
                      color={selectedRole === 'priest' ? '#0D0502' : '#FBBF24'}
                    />
                  </View>
                  <View style={styles.roleTitleWrap}>
                    <Text style={styles.roleTitle}>Vedic Priest / Purohit</Text>
                    <Text style={styles.roleHindi}>आचार्य / पुरोहित</Text>
                  </View>
                  <View
                    style={[
                      styles.radioOuter,
                      selectedRole === 'priest' && styles.radioOuterActive,
                    ]}
                  >
                    {selectedRole === 'priest' && <View style={styles.radioInner} />}
                  </View>
                </View>

                <Text style={styles.roleDesc}>
                  Apply to join our trusted Acharya network. Receive verified ritual
                  bookings, navigate to devotee homes, and earn transparent dakshina.
                </Text>
              </TouchableOpacity>
            </View>

            {/* Conditional Details Panel */}
            {selectedRole === 'devotee' ? (
              <View style={styles.detailsPanel}>
                <Text style={styles.panelTitle}>Quick Profile Setup</Text>

                <Text style={styles.inputLabel}>Full Name</Text>
                <View style={styles.inputBox}>
                  <User size={18} color="#B49B7A" />
                  <TextInput
                    value={fullName}
                    onChangeText={setFullName}
                    placeholder="Enter your full name"
                    placeholderTextColor="#7C654C"
                    style={styles.input}
                  />
                </View>

                <Text style={styles.inputLabel}>Your City</Text>
                <View style={styles.inputBox}>
                  <MapPin size={18} color="#B49B7A" />
                  <TextInput
                    value={city}
                    onChangeText={setCity}
                    placeholder="Enter your city"
                    placeholderTextColor="#7C654C"
                    style={styles.input}
                  />
                </View>

                <Text style={styles.inputLabel}>Preferred Language</Text>
                <View style={styles.langRow}>
                  <TouchableOpacity
                    onPress={() => setLanguage('en')}
                    style={[
                      styles.langPill,
                      language === 'en' && styles.langPillActive,
                    ]}
                  >
                    <Globe
                      size={15}
                      color={language === 'en' ? '#0D0502' : '#D6C3A5'}
                    />
                    <Text
                      style={[
                        styles.langText,
                        language === 'en' && styles.langTextActive,
                      ]}
                    >
                      English
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    onPress={() => setLanguage('hi')}
                    style={[
                      styles.langPill,
                      language === 'hi' && styles.langPillActive,
                    ]}
                  >
                    <Globe
                      size={15}
                      color={language === 'hi' ? '#0D0502' : '#D6C3A5'}
                    />
                    <Text
                      style={[
                        styles.langText,
                        language === 'hi' && styles.langTextActive,
                      ]}
                    >
                      हिंदी (Hindi)
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>
            ) : (
              <View style={styles.detailsPanel}>
                <Text style={styles.panelTitle}>5-Stage Priest Selection Roadmap</Text>
                <Text style={styles.panelSubtitle}>
                  For devotee trust and authentic Vedic standards, every priest passes
                  our official evaluation before receiving bookings:
                </Text>

                {[
                  '1. Profile, Vedic qualification & document submission',
                  '2. Identity & background safety verification',
                  '3. Vedic mantra & ritual capability exam',
                  '4. Personal interview on conduct & devotee care',
                  '5. Official Verified Badge & Priest Dashboard access',
                ].map((step) => (
                  <View key={step} style={styles.roadmapRow}>
                    <CheckCircle2 size={16} color="#FBBF24" />
                    <Text style={styles.roadmapText}>{step}</Text>
                  </View>
                ))}
              </View>
            )}

            {/* Inline Error Message */}
            {errorMsg && (
              <View style={styles.errorBox}>
                <AlertCircle size={16} color="#FCA5A5" />
                <Text style={styles.errorText}>{errorMsg}</Text>
              </View>
            )}

            {/* Primary CTA Button */}
            <TouchableOpacity
              onPress={handleContinue}
              disabled={loading}
              activeOpacity={0.88}
              style={styles.ctaWrapper}
            >
              <LinearGradient
                colors={['#FBBF24', '#D97706']}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
                style={styles.ctaButton}
              >
                {loading ? (
                  <ActivityIndicator color="#0D0502" />
                ) : (
                  <>
                    <Text style={styles.ctaText}>
                      {selectedRole === 'devotee'
                        ? 'Continue as Devotee'
                        : 'Start Priest Application'}
                    </Text>
                    <ArrowRight size={19} color="#0D0502" />
                  </>
                )}
              </LinearGradient>
            </TouchableOpacity>
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  safeArea: { flex: 1 },
  flex: { flex: 1 },
  scrollContent: {
    width: '100%',
    maxWidth: 520,
    alignSelf: 'center',
    paddingHorizontal: 20,
    paddingTop: 14,
    paddingBottom: 36,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 24,
  },
  brandBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  brandOm: {
    fontSize: 22,
    color: '#FBBF24',
  },
  brandName: {
    fontSize: 17,
    fontWeight: '700',
    color: '#FFF8E7',
    letterSpacing: 0.4,
  },
  signOutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'rgba(251, 191, 36, 0.22)',
    backgroundColor: 'rgba(255, 248, 231, 0.04)',
  },
  signOutText: {
    color: '#D6C3A5',
    fontSize: 12,
    fontWeight: '600',
  },
  headerBlock: {
    marginBottom: 22,
  },
  kicker: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1.6,
    color: '#FBBF24',
    marginBottom: 8,
  },
  title: {
    fontSize: 28,
    fontWeight: '800',
    color: '#FFF8E7',
    marginBottom: 8,
  },
  subtitle: {
    fontSize: 14,
    lineHeight: 21,
    color: '#C7B299',
  },
  cardsContainer: {
    gap: 14,
    marginBottom: 20,
  },
  roleCard: {
    backgroundColor: 'rgba(255, 248, 231, 0.04)',
    borderRadius: 18,
    padding: 18,
    borderWidth: 1.5,
    borderColor: 'rgba(251, 191, 36, 0.16)',
  },
  roleCardActive: {
    backgroundColor: 'rgba(251, 191, 36, 0.09)',
    borderColor: '#FBBF24',
  },
  roleHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 10,
  },
  iconWrap: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: 'rgba(251, 191, 36, 0.12)',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  iconWrapActive: {
    backgroundColor: '#FBBF24',
  },
  roleTitleWrap: {
    flex: 1,
  },
  roleTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: '#FFF8E7',
  },
  roleHindi: {
    fontSize: 12,
    color: '#FCD34D',
    marginTop: 2,
  },
  radioOuter: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    borderColor: 'rgba(251, 191, 36, 0.4)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioOuterActive: {
    borderColor: '#FBBF24',
  },
  radioInner: {
    width: 11,
    height: 11,
    borderRadius: 6,
    backgroundColor: '#FBBF24',
  },
  roleDesc: {
    fontSize: 13,
    lineHeight: 19,
    color: '#D6C3A5',
  },
  detailsPanel: {
    backgroundColor: 'rgba(255, 248, 231, 0.035)',
    borderRadius: 18,
    padding: 18,
    borderWidth: 1,
    borderColor: 'rgba(251, 191, 36, 0.15)',
    marginBottom: 20,
  },
  panelTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#FFE8A1',
    marginBottom: 12,
  },
  panelSubtitle: {
    fontSize: 13,
    lineHeight: 19,
    color: '#C7B299',
    marginBottom: 14,
  },
  inputLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: '#D6C3A5',
    marginBottom: 6,
    marginTop: 8,
  },
  inputBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: 'rgba(13, 5, 2, 0.75)',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(251, 191, 36, 0.2)',
    paddingHorizontal: 14,
    height: 48,
  },
  input: {
    flex: 1,
    color: '#FFF8E7',
    fontSize: 15,
  },
  langRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 4,
  },
  langPill: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 11,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(251, 191, 36, 0.22)',
    backgroundColor: 'rgba(13, 5, 2, 0.6)',
  },
  langPillActive: {
    backgroundColor: '#FBBF24',
    borderColor: '#FBBF24',
  },
  langText: {
    color: '#D6C3A5',
    fontSize: 13,
    fontWeight: '600',
  },
  langTextActive: {
    color: '#0D0502',
    fontWeight: '700',
  },
  roadmapRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    marginBottom: 10,
  },
  roadmapText: {
    flex: 1,
    fontSize: 13,
    lineHeight: 19,
    color: '#F3E5D0',
  },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: 'rgba(220, 38, 38, 0.14)',
    borderWidth: 1,
    borderColor: 'rgba(248, 113, 113, 0.4)',
    borderRadius: 12,
    padding: 12,
    marginBottom: 16,
  },
  errorText: {
    flex: 1,
    color: '#FCA5A5',
    fontSize: 13,
  },
  ctaWrapper: {
    borderRadius: 14,
    overflow: 'hidden',
  },
  ctaButton: {
    height: 54,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  ctaText: {
    color: '#0D0502',
    fontSize: 16,
    fontWeight: '800',
    letterSpacing: 0.3,
  },
});