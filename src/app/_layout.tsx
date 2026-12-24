import React, { useEffect, useRef, useState } from 'react';
import {
  Stack,
  useRootNavigationState,
  useRouter,
  useSegments,
} from 'expo-router';
import { AppSettingsProvider } from '../context/AppSettingsContext';
import { supabase } from '../lib/supabase';
import {
  fetchUserAccess,
  getLastUsedMode,
  resolveHomeRoute,
  UserAccessState,
} from '../lib/authRouting';
import '../global.css';

function RoleGuard() {
  const router = useRouter();
  const segments = useSegments() as string[];
  const navState = useRootNavigationState();

  const [sessionReady, setSessionReady] = useState(false);
  const [userId, setUserId] = useState<string | null>(null);
  const accessCacheRef = useRef<UserAccessState | null>(null);
  const checkingRef = useRef(false);

  useEffect(() => {
    let active = true;

    supabase.auth
      .getSession()
      .then(({ data }) => {
        if (!active) return;
        setUserId(data.session?.user?.id || null);
        setSessionReady(true);
      })
      .catch(() => {
        if (!active) return;
        setUserId(null);
        setSessionReady(true);
      });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      const nextUid = session?.user?.id || null;
      if (accessCacheRef.current?.uid !== nextUid) {
        accessCacheRef.current = null;
      }
      setUserId(nextUid);
      setSessionReady(true);
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  const seg0 = segments[0] || '';
  const seg1 = segments[1] || '';

  useEffect(() => {
    if (!sessionReady || !navState?.key) return;
    // Let index.tsx splash animation handle the initial launch redirect
    if (!seg0) return;

    if (!userId) {
      if (seg0 !== '(auth)') {
        router.replace('/(auth)/login' as any);
      }
      return;
    }

    // Let verify-otp.tsx run its own post-auth redirect
    if (seg0 === '(auth)') return;

    if (checkingRef.current) return;

    const verifyAccess = async () => {
      checkingRef.current = true;
      try {
        let access =
          accessCacheRef.current && accessCacheRef.current.uid === userId
            ? accessCacheRef.current
            : await fetchUserAccess(userId);

        if (!access || access.fetchError) return;
        accessCacheRef.current = access;

        const isAllowed = (a: UserAccessState): boolean => {
          if (a.role === 'admin') return true;
          if (!a.hasProfile) {
            return seg0 === '(onboarding)';
          }
          if (seg0 === 'admin') {
            return false;
          }
          if (seg0 === '(priest)' || (seg0 === 'priest' && seg1 === 'dashboard')) {
            return (
              a.priestVerificationStatus === 'approved' &&
              (a.role === 'priest' || a.allowDualRole)
            );
          }
          if (seg0 === '(tabs)' || seg0 === 'ritual' || seg0 === 'priest') {
            return a.role !== 'priest' || a.allowDualRole;
          }
          if (seg0 === '(onboarding)') {
            // Allow devotees applying as priest, unapproved priests, and dual-role accounts
            if (a.allowDualRole) return true;
            if (a.role === 'priest' && a.priestVerificationStatus === 'approved') {
              return false;
            }
            return true;
          }
          return true;
        };

        if (isAllowed(access)) return;

        // Re-fetch once from Supabase before redirecting (handles fresh approvals/grants)
        const fresh = await fetchUserAccess(userId);
        if (!fresh || fresh.fetchError) return;
        accessCacheRef.current = fresh;
        if (isAllowed(fresh)) return;

        const lastMode = fresh.allowDualRole
          ? await getLastUsedMode(userId)
          : null;
        const target = resolveHomeRoute(fresh, lastMode);
        router.replace(target as any);
      } finally {
        checkingRef.current = false;
      }
    };

    verifyAccess();
  }, [sessionReady, navState?.key, userId, seg0, seg1, router]);

  return null;
}

export default function RootLayout() {
  return (
    <AppSettingsProvider>
      <RoleGuard />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: '#0D0502' },
        }}
      />
    </AppSettingsProvider>
  );
}
