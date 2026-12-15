import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  SafeAreaView,
  Platform,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { StatusBar } from 'expo-status-bar';

const RITUAL_CATEGORIES = [
  { id: '1', name: 'Griha Pravesh', hindi: 'गृह प्रवेश', icon: '🏠' },
  { id: '2', name: 'Satyanarayan Puja', hindi: 'सत्यनारायण पूजा', icon: '🪔' },
  { id: '3', name: 'Rudrabhishek', hindi: 'रुद्राभिषेक', icon: '🔱' },
  { id: '4', name: 'Vastu Shanti', hindi: 'वास्तु शांति', icon: '🕉️' },
];

export default function HomeScreen() {
  return (
    <LinearGradient colors={['#1A0B05', '#0D0502']} style={styles.container}>
      <StatusBar style="light" />
      <SafeAreaView style={styles.safeArea}>
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.inner}>
            <View style={styles.header}>
              <View>
                <Text style={styles.greeting}>✦ NAMASTE, DEVOTEE</Text>
                <Text style={styles.title}>Sanatan Setu</Text>
              </View>
              <View style={styles.omBadge}>
                <Text style={styles.omText}>ॐ</Text>
              </View>
            </View>

            <LinearGradient
              colors={['rgba(217, 119, 6, 0.28)', 'rgba(146, 64, 14, 0.14)']}
              style={styles.banner}
            >
              <Text style={styles.bannerTitle}>Book a Verified Vedic Priest</Text>
              <Text style={styles.bannerSub}>
                Authentic rituals performed with complete samagri and transparent dakshina.
              </Text>
            </LinearGradient>

            <Text style={styles.sectionTitle}>Popular Rituals</Text>
            <View style={styles.grid}>
              {RITUAL_CATEGORIES.map((item) => (
                <TouchableOpacity key={item.id} style={styles.card} activeOpacity={0.8}>
                  <Text style={styles.cardIcon}>{item.icon}</Text>
                  <Text style={styles.cardName}>{item.name}</Text>
                  <Text style={styles.cardHindi}>{item.hindi}</Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>
        </ScrollView>
      </SafeAreaView>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, width: '100%' },
  safeArea: { flex: 1, width: '100%' },
  scrollContent: { flexGrow: 1, paddingHorizontal: 20, paddingVertical: 24 },
  inner: { width: '100%', maxWidth: 960, alignSelf: 'center' },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 24,
  },
  greeting: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1.5,
    color: '#FBBF24',
    marginBottom: 4,
  },
  title: {
    fontSize: 28,
    fontWeight: '800',
    color: '#FFF8E7',
    fontFamily: Platform.OS === 'ios' ? 'Georgia' : 'serif',
  },
  omBadge: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: 'rgba(251, 191, 36, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(251, 191, 36, 0.5)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  omText: { fontSize: 22, color: '#FBBF24', fontWeight: '600' },
  banner: {
    borderRadius: 20,
    padding: 22,
    borderWidth: 1,
    borderColor: 'rgba(251, 191, 36, 0.3)',
    marginBottom: 28,
  },
  bannerTitle: { fontSize: 20, fontWeight: '800', color: '#FFFFFF', marginBottom: 8 },
  bannerSub: { fontSize: 14, lineHeight: 21, color: 'rgba(255, 248, 231, 0.78)' },
  sectionTitle: { fontSize: 18, fontWeight: '700', color: '#FFF8E7', marginBottom: 16 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 14 },
  card: {
    flexBasis: '47%',
    flexGrow: 1,
    minWidth: 150,
    backgroundColor: 'rgba(255, 255, 255, 0.04)',
    borderRadius: 18,
    padding: 18,
    borderWidth: 1,
    borderColor: 'rgba(251, 191, 36, 0.18)',
  },
  cardIcon: { fontSize: 28, marginBottom: 10 },
  cardName: { fontSize: 15, fontWeight: '700', color: '#FFFFFF', marginBottom: 4 },
  cardHindi: { fontSize: 13, color: '#FBBF24' },
});