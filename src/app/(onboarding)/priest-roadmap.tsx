import React, { useEffect, useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { StatusBar } from 'expo-status-bar';
import { useRouter } from 'expo-router';
import {
  ShieldCheck,
  CheckCircle2,
  Clock,
  RefreshCw,
  LogOut,
  XCircle,
  Calendar,
  Award,
  ArrowRight,
} from 'lucide-react-native';
import { supabase } from '../../lib/supabase';

interface PriestData {
  id: string;
  full_name: string;
  city: string;
  vedic_qualification: string | null;
  verification_status:
    | 'submitted'
    | 'background_check'
    | 'exam_scheduled'
    | 'interview_scheduled'
    | 'approved'
    | 'rejected'
    | 'suspended';
}

interface VerificationData {
  background_verified: boolean;
  exam_date: string | null;
  exam_score: number | null;
  interview_date: string | null;
  interview_status: 'pending' | 'passed' | 'failed';
  rejection_reason: string | null;
}

const STAGE_ORDER = [
  'submitted',
  'background_check',
  'exam_scheduled',
  'interview_scheduled',
  'approved',
] as const;

export default function PriestRoadmapScreen() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [priest, setPriest] = useState<PriestData | null>(null);
  const [verif, setVerif] = useState<VerificationData | null>(null);

  const loadStatus = useCallback(async (isManualRefresh = false) => {
    if (isManualRefresh) setRefreshing(true);
    else setLoading(true);

    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!user) {
        router.replace('/(auth)/login');
        return;
      }

      const { data: priestRow } = await supabase
        .from('priest_profiles')
        .select('id, full_name, city, vedic_qualification, verification_status')
        .eq('user_id', user.id)
        .maybeSingle();

      if (!priestRow) {
        router.replace('/(onboarding)/priest-application' as any);
        return;
      }

      setPriest(priestRow as PriestData);

      const { data: verifRow } = await supabase
        .from('priest_verifications')
        .select(
          'background_verified, exam_date, exam_score, interview_date, interview_status, rejection_reason'
        )
        .eq('priest_id', priestRow.id)
        .maybeSingle();

      setVerif((verifRow as VerificationData) || null);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [router]);

  useEffect(() => {
    loadStatus(false);
  }, [loadStatus]);

  const handleSignOut = async () => {
    await supabase.auth.signOut();
    router.replace('/(auth)/login');
  };

  const formatDate = (iso: string | null | undefined) => {
    if (!iso) return null;
    try {
      return new Date(iso).toLocaleString('en-IN', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return iso;
    }
  };

  const currentStageIndex = priest
    ? STAGE_ORDER.indexOf(priest.verification_status as any)
    : 0;

  const isRejectedOrSuspended =
    priest?.verification_status === 'rejected' ||
    priest?.verification_status === 'suspended';

  const isApproved = priest?.verification_status === 'approved';

  const stages = [
    {
      key: 'submitted',
      title: '1. Application & Documents Submitted',
      desc: 'Your Vedic qualifications and private ID documents have been safely received.',
    },
    {
      key: 'background_check',
      title: '2. Identity & Background Verification',
      desc: verif?.background_verified
        ? 'Identity and safety background check completed.'
        : 'Our trust team verifies your ID proof and credentials for devotee safety.',
    },
    {
      key: 'exam_scheduled',
      title: '3. Vedic Capability Exam',
      desc: verif?.exam_score !== null && verif?.exam_score !== undefined
        ? `Exam evaluated — Score: ${verif.exam_score}/100.`
        : verif?.exam_date
        ? `Scheduled for ${formatDate(verif.exam_date)}.`
        : 'Assessment of mantra pronunciation, vidhi sequence, and samagri knowledge.',
    },
    {
      key: 'interview_scheduled',
      title: '4. Personal Interview & Conduct Review',
      desc:
        verif?.interview_status === 'passed'
          ? 'Interview passed — cleared for final onboarding.'
          : verif?.interview_date
          ? `Scheduled for ${formatDate(verif.interview_date)}.`
          : 'One-on-one evaluation of punctuality, communication, and devotee etiquette.',
    },
    {
      key: 'approved',
      title: '5. Official Verified Acharya Badge',
      desc: 'Unlocks your Priest Dashboard, live devotee bookings, and transparent dakshina.',
    },
  ];

  if (loading) {
    return (
      <LinearGradient colors={['#1A0A04', '#0D0502']} style={styles.center}>
        <ActivityIndicator size="large" color="#FBBF24" />
        <Text style={styles.loadingText}>Checking verification status...</Text>
      </LinearGradient>
    );
  }

  return (
    <LinearGradient colors={['#1A0A04', '#0D0502', '#080301']} style={styles.container}>
      <StatusBar style="light" />
      <SafeAreaView style={styles.safeArea}>
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
        >
          {/* Top Bar */}
          <View style={styles.topBar}>
            <View style={styles.brandRow}>
              <Text style={styles.brandOm}>ॐ</Text>
              <Text style={styles.brandName}>Sanatan Setu</Text>
            </View>
            <TouchableOpacity onPress={handleSignOut} style={styles.signOutBtn}>
              <LogOut size={15} color="#D6C3A5" />
              <Text style={styles.signOutText}>Sign Out</Text>
            </TouchableOpacity>
          </View>

          {/* Status Hero Card */}
          <View
            style={[
              styles.heroCard,
              isApproved && styles.heroCardApproved,
              isRejectedOrSuspended && styles.heroCardRejected,
            ]}
          >
            <View style={styles.heroIconWrap}>
              {isApproved ? (
                <Award size={28} color="#34D399" />
              ) : isRejectedOrSuspended ? (
                <XCircle size={28} color="#F87171" />
              ) : (
                <ShieldCheck size={28} color="#FBBF24" />
              )}
            </View>

            <Text style={styles.heroName}>{priest?.full_name}</Text>
            <Text style={styles.heroMeta}>
              {priest?.vedic_qualification || 'Vedic Applicant'} • {priest?.city}
            </Text>

            <View
              style={[
                styles.statusBadge,
                isApproved && styles.statusBadgeApproved,
                isRejectedOrSuspended && styles.statusBadgeRejected,
              ]}
            >
              <Text
                style={[
                  styles.statusBadgeText,
                  isApproved && styles.statusTextApproved,
                  isRejectedOrSuspended && styles.statusTextRejected,
                ]}
              >
                {isApproved
                  ? 'VERIFIED ACHARYA • APPROVED'
                  : isRejectedOrSuspended
                  ? `APPLICATION ${priest?.verification_status.toUpperCase()}`
                  : 'VERIFICATION IN PROGRESS'}
              </Text>
            </View>

            {isRejectedOrSuspended && verif?.rejection_reason && (
              <View style={styles.rejectionBox}>
                <Text style={styles.rejectionTitle}>Reviewer Note:</Text>
                <Text style={styles.rejectionText}>{verif.rejection_reason}</Text>
              </View>
            )}
          </View>

          {/* 5-Stage Roadmap */}
          <View style={styles.roadmapCard}>
            <Text style={styles.roadmapHeading}>5-Stage Verification Roadmap</Text>

            {stages.map((stage, idx) => {
              const isDone =
                isApproved ||
                (!isRejectedOrSuspended &&
                  (idx === 0 || idx < currentStageIndex));
              const isCurrent =
                !isApproved &&
                !isRejectedOrSuspended &&
                idx === currentStageIndex &&
                idx > 0;
              const isFirstAndCurrent =
                !isApproved &&
                !isRejectedOrSuspended &&
                currentStageIndex === 0 &&
                idx === 1;

              return (
                <View key={stage.key} style={styles.stageRow}>
                  <View style={styles.timelineCol}>
                    <View
                      style={[
                        styles.dot,
                        isDone && styles.dotDone,
                        (isCurrent || isFirstAndCurrent) && styles.dotCurrent,
                      ]}
                    >
                      {isDone ? (
                        <CheckCircle2 size={16} color="#0D0502" />
                      ) : isCurrent || isFirstAndCurrent ? (
                        <Clock size={14} color="#FBBF24" />
                      ) : (
                        <View style={styles.innerEmptyDot} />
                      )}
                    </View>
                    {idx < stages.length - 1 && (
                      <View
                        style={[styles.line, isDone && styles.lineDone]}
                      />
                    )}
                  </View>

                  <View style={styles.stageContent}>
                    <View style={styles.stageTitleRow}>
                      <Text
                        style={[
                          styles.stageTitle,
                          isDone && styles.stageTitleDone,
                        ]}
                      >
                        {stage.title}
                      </Text>
                    </View>
                    <Text style={styles.stageDesc}>{stage.desc}</Text>
                  </View>
                </View>
              );
            })}
          </View>

          {/* Upcoming Schedule Banner if Exam/Interview Set */}
          {!isApproved && (verif?.exam_date || verif?.interview_date) && (
            <View style={styles.scheduleCard}>
              <Calendar size={18} color="#FBBF24" />
              <View style={styles.flex}>
                <Text style={styles.scheduleTitle}>Upcoming Evaluation Schedule</Text>
                {verif?.exam_date && (
                  <Text style={styles.scheduleLine}>
                    Vedic Exam: {formatDate(verif.exam_date)}
                  </Text>
                )}
                {verif?.interview_date && (
                  <Text style={styles.scheduleLine}>
                    Interview: {formatDate(verif.interview_date)}
                  </Text>
                )}
              </View>
            </View>
          )}

          {/* Primary Action */}
          {isApproved ? (
            <TouchableOpacity
              onPress={() => router.replace('/(priest)/dashboard' as any)}
              activeOpacity={0.88}
              style={styles.ctaWrapper}
            >
              <LinearGradient
                colors={['#FBBF24', '#D97706']}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
                style={styles.ctaButton}
              >
                <Text style={styles.ctaText}>Open Priest Dashboard</Text>
                <ArrowRight size={19} color="#0D0502" />
              </LinearGradient>
            </TouchableOpacity>
          ) : (
            <TouchableOpacity
              onPress={() => loadStatus(true)}
              disabled={refreshing}
              style={styles.refreshBtn}
            >
              {refreshing ? (
                <ActivityIndicator color="#FBBF24" size="small" />
              ) : (
                <RefreshCw size={17} color="#FBBF24" />
              )}
              <Text style={styles.refreshText}>
                {refreshing ? 'Refreshing Status...' : 'Refresh Verification Status'}
              </Text>
            </TouchableOpacity>
          )}
        </ScrollView>
      </SafeAreaView>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  safeArea: { flex: 1 },
  flex: { flex: 1 },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
  },
  loadingText: {
    color: '#D6C3A5',
    fontSize: 14,
  },
  scrollContent: {
    width: '100%',
    maxWidth: 540,
    alignSelf: 'center',
    paddingHorizontal: 20,
    paddingTop: 14,
    paddingBottom: 40,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 22,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  brandOm: { fontSize: 22, color: '#FBBF24' },
  brandName: { fontSize: 17, fontWeight: '700', color: '#FFF8E7' },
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
  signOutText: { color: '#D6C3A5', fontSize: 12, fontWeight: '600' },
  heroCard: {
    alignItems: 'center',
    backgroundColor: 'rgba(255, 248, 231, 0.04)',
    borderRadius: 20,
    padding: 22,
    borderWidth: 1,
    borderColor: 'rgba(251, 191, 36, 0.24)',
    marginBottom: 18,
  },
  heroCardApproved: {
    borderColor: 'rgba(52, 211, 153, 0.5)',
    backgroundColor: 'rgba(16, 185, 129, 0.08)',
  },
  heroCardRejected: {
    borderColor: 'rgba(248, 113, 113, 0.5)',
    backgroundColor: 'rgba(220, 38, 38, 0.08)',
  },
  heroIconWrap: {
    width: 58,
    height: 58,
    borderRadius: 29,
    backgroundColor: 'rgba(251, 191, 36, 0.12)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  heroName: {
    fontSize: 21,
    fontWeight: '800',
    color: '#FFF8E7',
    textAlign: 'center',
  },
  heroMeta: {
    fontSize: 13,
    color: '#C7B299',
    marginTop: 4,
    marginBottom: 14,
  },
  statusBadge: {
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: 'rgba(251, 191, 36, 0.14)',
    borderWidth: 1,
    borderColor: 'rgba(251, 191, 36, 0.35)',
  },
  statusBadgeApproved: {
    backgroundColor: 'rgba(16, 185, 129, 0.18)',
    borderColor: 'rgba(52, 211, 153, 0.5)',
  },
  statusBadgeRejected: {
    backgroundColor: 'rgba(220, 38, 38, 0.18)',
    borderColor: 'rgba(248, 113, 113, 0.5)',
  },
  statusBadgeText: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1,
    color: '#FBBF24',
  },
  statusTextApproved: { color: '#6EE7B7' },
  statusTextRejected: { color: '#FCA5A5' },
  rejectionBox: {
    marginTop: 14,
    width: '100%',
    backgroundColor: 'rgba(0, 0, 0, 0.35)',
    borderRadius: 12,
    padding: 12,
  },
  rejectionTitle: {
    color: '#FCA5A5',
    fontSize: 12,
    fontWeight: '700',
    marginBottom: 4,
  },
  rejectionText: {
    color: '#F3E5D0',
    fontSize: 13,
    lineHeight: 19,
  },
  roadmapCard: {
    backgroundColor: 'rgba(255, 248, 231, 0.035)',
    borderRadius: 20,
    padding: 20,
    borderWidth: 1,
    borderColor: 'rgba(251, 191, 36, 0.16)',
    marginBottom: 18,
  },
  roadmapHeading: {
    fontSize: 16,
    fontWeight: '700',
    color: '#FFE8A1',
    marginBottom: 18,
  },
  stageRow: {
    flexDirection: 'row',
    gap: 14,
  },
  timelineCol: {
    alignItems: 'center',
    width: 26,
  },
  dot: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: 'rgba(255, 248, 231, 0.06)',
    borderWidth: 1.5,
    borderColor: 'rgba(251, 191, 36, 0.25)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  dotDone: {
    backgroundColor: '#FBBF24',
    borderColor: '#FBBF24',
  },
  dotCurrent: {
    borderColor: '#FBBF24',
    backgroundColor: 'rgba(251, 191, 36, 0.16)',
  },
  innerEmptyDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: 'rgba(251, 191, 36, 0.3)',
  },
  line: {
    width: 2,
    flex: 1,
    minHeight: 34,
    backgroundColor: 'rgba(251, 191, 36, 0.16)',
    marginVertical: 4,
  },
  lineDone: {
    backgroundColor: '#FBBF24',
  },
  stageContent: {
    flex: 1,
    paddingBottom: 20,
  },
  stageTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  stageTitle: {
    fontSize: 14.5,
    fontWeight: '700',
    color: '#D6C3A5',
    marginBottom: 4,
  },
  stageTitleDone: {
    color: '#FFF8E7',
  },
  stageDesc: {
    fontSize: 12.5,
    lineHeight: 18,
    color: '#A99278',
  },
  scheduleCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    backgroundColor: 'rgba(251, 191, 36, 0.09)',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(251, 191, 36, 0.3)',
    padding: 16,
    marginBottom: 18,
  },
  scheduleTitle: {
    color: '#FFE8A1',
    fontSize: 14,
    fontWeight: '700',
    marginBottom: 4,
  },
  scheduleLine: {
    color: '#F3E5D0',
    fontSize: 13,
    lineHeight: 19,
  },
  refreshBtn: {
    height: 52,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: 'rgba(251, 191, 36, 0.45)',
    backgroundColor: 'rgba(251, 191, 36, 0.08)',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  refreshText: {
    color: '#FBBF24',
    fontSize: 15,
    fontWeight: '700',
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