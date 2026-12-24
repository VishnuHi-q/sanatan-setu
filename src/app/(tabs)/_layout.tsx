import React from 'react';
import { Platform } from 'react-native';
import { Tabs } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Home, Flame, ShieldCheck, CalendarCheck, User } from 'lucide-react-native';
import { useAppSettings } from '../../context/AppSettingsContext';

export default function DevoteeTabsLayout() {
  const { theme, language } = useAppSettings();
  const insets = useSafeAreaInsets();
  const isHi = language === 'hi';

  const bottomPad = Platform.OS === 'web' ? 8 : Math.max(insets.bottom, 8);

  return (
    <Tabs
      backBehavior="history"
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: theme.primary,
        tabBarInactiveTintColor: theme.textMuted,
        tabBarStyle: {
          backgroundColor: theme.surface,
          borderTopColor: theme.border,
          borderTopWidth: 1,
          height: 58 + bottomPad,
          paddingTop: 6,
          paddingBottom: bottomPad,
        },
        tabBarLabelStyle: {
          fontSize: 11,
          fontWeight: '700',
        },
      }}
    >
      <Tabs.Screen
        name="home"
        options={{
          title: isHi ? 'होम' : 'Home',
          tabBarIcon: ({ color, size }) => <Home size={size - 2} color={color} />,
        }}
      />
      <Tabs.Screen
        name="pujas"
        options={{
          title: isHi ? 'पूजाएँ' : 'Pujas',
          tabBarIcon: ({ color, size }) => <Flame size={size - 2} color={color} />,
        }}
      />
      <Tabs.Screen
        name="priests"
        options={{
          title: isHi ? 'आचार्य' : 'Priests',
          tabBarIcon: ({ color, size }) => (
            <ShieldCheck size={size - 2} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="bookings"
        options={{
          title: isHi ? 'बुकिंग' : 'Bookings',
          tabBarIcon: ({ color, size }) => (
            <CalendarCheck size={size - 2} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: isHi ? 'प्रोफ़ाइल' : 'Profile',
          tabBarIcon: ({ color, size }) => <User size={size - 2} color={color} />,
        }}
      />
    </Tabs>
  );
}