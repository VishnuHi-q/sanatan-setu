import React from 'react';
import { View, Text, StyleSheet, SafeAreaView, TouchableOpacity } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';

export default function BookingsScreen() {
  const router = useRouter();

  return (
    <LinearGradient colors={['#1A0B05', '#0D0502']} style={styles.container}>
      <SafeAreaView style={styles.safeArea}>
        <Text style={styles.icon}>📅</Text>
        <Text style={styles.title}>No Bookings Yet</Text>
        <Text style={styles.sub}>
          Your upcoming and past Vedic ritual bookings will appear here.
        </Text>
        <TouchableOpacity
          style={styles.button}
          onPress={() => router.replace('/(tabs)/home')}
        >
          <Text style={styles.buttonText}>Explore Rituals</Text>
        </TouchableOpacity>
      </SafeAreaView>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, width: '100%' },
  safeArea: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24 },
  icon: { fontSize: 44, marginBottom: 14 },
  title: { fontSize: 22, fontWeight: '800', color: '#FFF8E7', marginBottom: 8 },
  sub: {
    fontSize: 14,
    color: 'rgba(255, 248, 231, 0.65)',
    textAlign: 'center',
    maxWidth: 300,
    lineHeight: 21,
    marginBottom: 24,
  },
  button: {
    backgroundColor: '#D97706',
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 12,
  },
  buttonText: { color: '#1A0B05', fontWeight: '800', fontSize: 15 },
});