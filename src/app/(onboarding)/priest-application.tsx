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
import * as ImagePicker from 'expo-image-picker';
import {
  ArrowLeft,
  User,
  MapPin,
  Briefcase,
  GraduationCap,
  BookOpen,
  Upload,
  FileCheck2,
  ShieldCheck,
  AlertCircle,
  ArrowRight,
} from 'lucide-react-native';
import { supabase } from '../../lib/supabase';

const LANGUAGE_OPTIONS = [
  'Hindi',
  'Sanskrit',
  'English',
  'Bengali',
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
  'Mahamrityunjaya Jaap',
  'Sundarkand Path',
  'Shradh & Tarpan',
];

interface PickedFile {
  uri: string;
  fileName: string;
  mimeType: string;
}

export default function PriestApplicationScreen() {
  const router = useRouter();

  const [fullName, setFullName] = useState('');
  const [city, setCity] = useState('');
  const [serviceAreasText, setServiceAreasText] = useState('');
  const [experienceYears, setExperienceYears] = useState('');
  const [qualification, setQualification] = useState('');
  const [institution, setInstitution] = useState('');
  const [bio, setBio] = useState('');
  const [selectedLanguages, setSelectedLanguages] = useState<string[]>(['Hindi', 'Sanskrit']);
  const [selectedSpecs, setSelectedSpecs] = useState<string[]>([]);

  const [idProofFile, setIdProofFile] = useState<PickedFile | null>(null);
  const [certFile, setCertFile] = useState<PickedFile | null>(null);

  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const toggleItem = (
    item: string,
    list: string[],
    setList: React.Dispatch<React.SetStateAction<string[]>>
  ) => {
    if (list.includes(item)) {
      setList(list.filter((i) => i !== item));
    } else {
      setList([...list, item]);
    }
  };

  const pickDocumentImage = async (target: 'id' | 'cert') => {
    setErrorMsg(null);
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: false,
        quality: 0.6,
      });

      if (result.canceled || !result.assets?.[0]) return;

      const asset = result.assets[0];
      const file: PickedFile = {
        uri: asset.uri,
        fileName: asset.fileName || `${target}-${Date.now()}.jpg`,
        mimeType: asset.mimeType || 'image/jpeg',
      };

      if (target === 'id') {
        setIdProofFile(file);
      } else {
        setCertFile(file);
      }
    } catch {
      setErrorMsg('Could not open image picker. Please check gallery permissions.');
    }
  };

  const uploadPrivateDocument = async (
    userId: string,
    file: PickedFile,
    label: 'id-proof' | 'vedic-cert'
  ): Promise<string> => {
    const ext = file.mimeType.includes('png') ? 'png' : 'jpg';
    const storagePath = `${userId}/${label}-${Date.now()}.${ext}`;

    const response = await fetch(file.uri);
    const arrayBuffer = await response.arrayBuffer();

    const { error } = await supabase.storage
      .from('priest-documents')
      .upload(storagePath, arrayBuffer, {
        contentType: file.mimeType,
        upsert: true,
      });

    if (error) {
      throw new Error(`Upload failed (${label}): ${error.message}`);
    }

    return storagePath;
  };

  const handleSubmit = async () => {
    setErrorMsg(null);

    if (!fullName.trim()) {
      setErrorMsg('Please enter your full name (e.g., Pt. / Acharya Name).');
      return;
    }
    if (!city.trim()) {
      setErrorMsg('Please enter the primary city where you perform rituals.');
      return;
    }
    const expNum = parseInt(experienceYears, 10);
    if (isNaN(expNum) || expNum < 0) {
      setErrorMsg('Please enter valid years of Vedic experience (e.g., 5).');
      return;
    }
    if (!qualification.trim()) {
      setErrorMsg('Please enter your Vedic qualification (e.g., Shastri, Acharya).');
      return;
    }
    if (selectedLanguages.length === 0) {
      setErrorMsg('Please select at least one language.');
      return;
    }
    if (selectedSpecs.length === 0) {
      setErrorMsg('Please select at least one ritual specialization.');
      return;
    }
    if (!idProofFile) {
      setErrorMsg('Government ID proof photo is required for devotee safety.');
      return;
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

      // 1. Upload private verification files into user's isolated folder
      const idProofPath = await uploadPrivateDocument(user.id, idProofFile, 'id-proof');
      const certPath = certFile
        ? await uploadPrivateDocument(user.id, certFile, 'vedic-cert')
        : null;

      // 2. Sync basic info on profiles
      const { error: profileErr } = await supabase.from('profiles').upsert({
        id: user.id,
        phone: user.phone ?? null,
        full_name: fullName.trim(),
        city: city.trim(),
        role: 'priest',
      });
      if (profileErr) throw new Error(profileErr.message);

      // 3. Save priest profile (DB trigger enforces status = 'submitted', is_available = false)
      const serviceAreas = serviceAreasText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);

      const { data: priestRow, error: priestErr } = await supabase
        .from('priest_profiles')
        .upsert(
          {
            user_id: user.id,
            full_name: fullName.trim(),
            city: city.trim(),
            service_areas: serviceAreas,
            experience_years: expNum,
            languages: selectedLanguages,
            specializations: selectedSpecs,
            vedic_qualification: qualification.trim(),
            gurukul_or_institution: institution.trim() || null,
            bio: bio.trim() || null,
          },
          { onConflict: 'user_id' }
        )
        .select('id')
        .single();

      if (priestErr || !priestRow) {
        throw new Error(priestErr?.message || 'Could not save priest profile.');
      }

      // 4. Save private verification record
      const { error: verifErr } = await supabase
        .from('priest_verifications')
        .upsert(
          {
            priest_id: priestRow.id,
            id_proof_url: idProofPath,
            vedic_certificate_url: certPath,
          },
          { onConflict: 'priest_id' }
        );

      if (verifErr) throw new Error(verifErr.message);

      router.replace('/(onboarding)/priest-roadmap' as any);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Submission failed. Please try again.');
    } finally {
      setLoading(false);
    }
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
              <TouchableOpacity
                onPress={() => router.replace('/(onboarding)/select-role' as any)}
                style={styles.backBtn}
              >
                <ArrowLeft size={18} color="#FBBF24" />
                <Text style={styles.backText}>Role Selection</Text>
              </TouchableOpacity>
              <Text style={styles.stepPill}>STAGE 1 OF 5</Text>
            </View>

            {/* Heading */}
            <Text style={styles.title}>Acharya Application</Text>
            <Text style={styles.subtitle}>
              Submit your Vedic credentials and private identity documents. Your profile
              goes live only after passing our official verification, exam, and interview.
            </Text>

            {/* Section 1: Basic Details */}
            <View style={styles.card}>
              <Text style={styles.sectionTitle}>1. Personal & Service Details</Text>

              <Text style={styles.label}>Full Name (with Title) *</Text>
              <View style={styles.inputBox}>
                <User size={18} color="#B49B7A" />
                <TextInput
                  value={fullName}
                  onChangeText={setFullName}
                  placeholder="e.g., Pt. Rameshwar Shastri"
                  placeholderTextColor="#7C654C"
                  style={styles.input}
                />
              </View>

              <Text style={styles.label}>Primary City *</Text>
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

              <Text style={styles.label}>Service Areas (comma separated)</Text>
              <View style={styles.inputBox}>
                <MapPin size={18} color="#B49B7A" />
                <TextInput
                  value={serviceAreasText}
                  onChangeText={setServiceAreasText}
                  placeholder="e.g., Civil Lines, Sector 14, Old City"
                  placeholderTextColor="#7C654C"
                  style={styles.input}
                />
              </View>

              <Text style={styles.label}>Years of Ritual Experience *</Text>
              <View style={styles.inputBox}>
                <Briefcase size={18} color="#B49B7A" />
                <TextInput
                  value={experienceYears}
                  onChangeText={(t) => setExperienceYears(t.replace(/[^0-9]/g, ''))}
                  placeholder="e.g., 8"
                  placeholderTextColor="#7C654C"
                  keyboardType="numeric"
                  maxLength={2}
                  style={styles.input}
                />
              </View>
            </View>

            {/* Section 2: Vedic Credentials */}
            <View style={styles.card}>
              <Text style={styles.sectionTitle}>2. Vedic Qualification & Expertise</Text>

              <Text style={styles.label}>Vedic Qualification *</Text>
              <View style={styles.inputBox}>
                <GraduationCap size={18} color="#B49B7A" />
                <TextInput
                  value={qualification}
                  onChangeText={setQualification}
                  placeholder="e.g., Shastri, Acharya, Karamkand Diploma"
                  placeholderTextColor="#7C654C"
                  style={styles.input}
                />
              </View>

              <Text style={styles.label}>Gurukul / Sanskrit University</Text>
              <View style={styles.inputBox}>
                <BookOpen size={18} color="#B49B7A" />
                <TextInput
                  value={institution}
                  onChangeText={setInstitution}
                  placeholder="Optional: Gurukul or University name"
                  placeholderTextColor="#7C654C"
                  style={styles.input}
                />
              </View>

              <Text style={styles.label}>Languages Spoken *</Text>
              <View style={styles.chipWrap}>
                {LANGUAGE_OPTIONS.map((lang) => {
                  const active = selectedLanguages.includes(lang);
                  return (
                    <TouchableOpacity
                      key={lang}
                      onPress={() =>
                        toggleItem(lang, selectedLanguages, setSelectedLanguages)
                      }
                      style={[styles.chip, active && styles.chipActive]}
                    >
                      <Text style={[styles.chipText, active && styles.chipTextActive]}>
                        {lang}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <Text style={styles.label}>Ritual Specializations *</Text>
              <View style={styles.chipWrap}>
                {SPECIALIZATION_OPTIONS.map((spec) => {
                  const active = selectedSpecs.includes(spec);
                  return (
                    <TouchableOpacity
                      key={spec}
                      onPress={() => toggleItem(spec, selectedSpecs, setSelectedSpecs)}
                      style={[styles.chip, active && styles.chipActive]}
                    >
                      <Text style={[styles.chipText, active && styles.chipTextActive]}>
                        {spec}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <Text style={styles.label}>Short Introduction</Text>
              <TextInput
                value={bio}
                onChangeText={setBio}
                placeholder="Briefly describe your Vedic lineage and approach to pujas..."
                placeholderTextColor="#7C654C"
                multiline
                numberOfLines={3}
                style={styles.textArea}
              />
            </View>

            {/* Section 3: Private Document Uploads */}
            <View style={styles.card}>
              <View style={styles.securityHeader}>
                <ShieldCheck size={18} color="#FBBF24" />
                <Text style={styles.sectionTitleNoMargin}>
                  3. Private Verification Documents
                </Text>
              </View>
              <Text style={styles.securityNote}>
                Stored in an encrypted private vault—visible only to our verification
                team, never shown publicly to devotees.
              </Text>

              {/* ID Proof */}
              <TouchableOpacity
                onPress={() => pickDocumentImage('id')}
                style={[styles.uploadBox, idProofFile && styles.uploadBoxDone]}
              >
                {idProofFile ? (
                  <FileCheck2 size={22} color="#34D399" />
                ) : (
                  <Upload size={22} color="#FBBF24" />
                )}
                <View style={styles.uploadTextWrap}>
                  <Text style={styles.uploadTitle}>
                    Government ID Proof (Aadhaar / PAN) *
                  </Text>
                  <Text style={styles.uploadSub}>
                    {idProofFile
                      ? `Selected: ${idProofFile.fileName}`
                      : 'Tap to upload a clear photo'}
                  </Text>
                </View>
              </TouchableOpacity>

              {/* Vedic Certificate */}
              <TouchableOpacity
                onPress={() => pickDocumentImage('cert')}
                style={[styles.uploadBox, certFile && styles.uploadBoxDone]}
              >
                {certFile ? (
                  <FileCheck2 size={22} color="#34D399" />
                ) : (
                  <Upload size={22} color="#FBBF24" />
                )}
                <View style={styles.uploadTextWrap}>
                  <Text style={styles.uploadTitle}>
                    Vedic Degree / Gurukul Certificate (Recommended)
                  </Text>
                  <Text style={styles.uploadSub}>
                    {certFile
                      ? `Selected: ${certFile.fileName}`
                      : 'Tap to upload certificate photo'}
                  </Text>
                </View>
              </TouchableOpacity>
            </View>

            {errorMsg && (
              <View style={styles.errorBox}>
                <AlertCircle size={16} color="#FCA5A5" />
                <Text style={styles.errorText}>{errorMsg}</Text>
              </View>
            )}

            <TouchableOpacity
              onPress={handleSubmit}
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
                    <Text style={styles.ctaText}>Submit Application for Review</Text>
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
    maxWidth: 560,
    alignSelf: 'center',
    paddingHorizontal: 20,
    paddingTop: 14,
    paddingBottom: 42,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 18,
  },
  backBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  backText: {
    color: '#F3E5D0',
    fontSize: 14,
    fontWeight: '600',
  },
  stepPill: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1.2,
    color: '#FBBF24',
    backgroundColor: 'rgba(251, 191, 36, 0.12)',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'rgba(251, 191, 36, 0.25)',
  },
  title: {
    fontSize: 27,
    fontWeight: '800',
    color: '#FFF8E7',
    marginBottom: 8,
  },
  subtitle: {
    fontSize: 13.5,
    lineHeight: 20,
    color: '#C7B299',
    marginBottom: 20,
  },
  card: {
    backgroundColor: 'rgba(255, 248, 231, 0.035)',
    borderRadius: 18,
    padding: 18,
    borderWidth: 1,
    borderColor: 'rgba(251, 191, 36, 0.16)',
    marginBottom: 16,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#FFE8A1',
    marginBottom: 10,
  },
  securityHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 6,
  },
  sectionTitleNoMargin: {
    fontSize: 15,
    fontWeight: '700',
    color: '#FFE8A1',
  },
  securityNote: {
    fontSize: 12.5,
    lineHeight: 18,
    color: '#B49B7A',
    marginBottom: 14,
  },
  label: {
    fontSize: 12,
    fontWeight: '600',
    color: '#D6C3A5',
    marginTop: 10,
    marginBottom: 6,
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
    fontSize: 14.5,
  },
  textArea: {
    backgroundColor: 'rgba(13, 5, 2, 0.75)',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(251, 191, 36, 0.2)',
    padding: 12,
    color: '#FFF8E7',
    fontSize: 14,
    minHeight: 82,
    textAlignVertical: 'top',
  },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 2,
  },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'rgba(251, 191, 36, 0.24)',
    backgroundColor: 'rgba(13, 5, 2, 0.65)',
  },
  chipActive: {
    backgroundColor: '#FBBF24',
    borderColor: '#FBBF24',
  },
  chipText: {
    fontSize: 12.5,
    fontWeight: '600',
    color: '#D6C3A5',
  },
  chipTextActive: {
    color: '#0D0502',
    fontWeight: '700',
  },
  uploadBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: 'rgba(13, 5, 2, 0.7)',
    borderRadius: 14,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: 'rgba(251, 191, 36, 0.35)',
    padding: 14,
    marginBottom: 12,
  },
  uploadBoxDone: {
    borderStyle: 'solid',
    borderColor: 'rgba(52, 211, 153, 0.6)',
    backgroundColor: 'rgba(16, 185, 129, 0.08)',
  },
  uploadTextWrap: {
    flex: 1,
  },
  uploadTitle: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#FFF8E7',
  },
  uploadSub: {
    fontSize: 12,
    color: '#B49B7A',
    marginTop: 2,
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
    fontSize: 15.5,
    fontWeight: '800',
  },
});