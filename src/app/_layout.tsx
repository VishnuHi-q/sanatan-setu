import { Stack } from 'expo-router';
import { AppSettingsProvider } from '../context/AppSettingsContext';
import '../global.css';

export default function RootLayout() {
  return (
    <AppSettingsProvider>
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: '#0D0502' },
        }}
      />
    </AppSettingsProvider>
  );
}