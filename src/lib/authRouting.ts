import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from './supabase';

export type WorkspaceMode = 'devotee' | 'priest';

export interface UserAccessState {
  uid: string;
  hasProfile: boolean;
  role: string | null;
  allowDualRole: boolean;
  hasPriestProfile: boolean;
  priestVerificationStatus: string | null;
  fetchError?: boolean;
}

const LAST_MODE_KEY_PREFIX = 'sanatan_last_mode:';

export async function getLastUsedMode(
  userId: string
): Promise<WorkspaceMode | null> {
  try {
    const val = await AsyncStorage.getItem(`${LAST_MODE_KEY_PREFIX}${userId}`);
    return val === 'devotee' || val === 'priest' ? val : null;
  } catch {
    return null;
  }
}

export async function setLastUsedMode(
  userId: string,
  mode: WorkspaceMode
): Promise<void> {
  try {
    await AsyncStorage.setItem(`${LAST_MODE_KEY_PREFIX}${userId}`, mode);
  } catch {
    // Non-fatal; default routing still works
  }
}

export async function fetchUserAccess(
  userId?: string
): Promise<UserAccessState | null> {
  let uid = userId;
  if (!uid) {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    uid = user?.id;
  }
  if (!uid) return null;

  try {
    const { data: profile, error: profileError } = await supabase
      .from('profiles')
      .select('role, full_name, allow_dual_role')
      .eq('id', uid)
      .maybeSingle();

    if (profileError) {
      return {
        uid,
        hasProfile: false,
        role: null,
        allowDualRole: false,
        hasPriestProfile: false,
        priestVerificationStatus: null,
        fetchError: true,
      };
    }

    if (!profile) {
      return {
        uid,
        hasProfile: false,
        role: null,
        allowDualRole: false,
        hasPriestProfile: false,
        priestVerificationStatus: null,
      };
    }

    const allowDualRole = Boolean(profile.allow_dual_role);
    let hasPriestProfile = false;
    let priestVerificationStatus: string | null = null;

    if (profile.role === 'priest' || allowDualRole) {
      const { data: priest, error: priestError } = await supabase
        .from('priest_profiles')
        .select('verification_status')
        .eq('user_id', uid)
        .maybeSingle();

      if (priestError) {
        return {
          uid,
          hasProfile: true,
          role: profile.role || null,
          allowDualRole,
          hasPriestProfile: false,
          priestVerificationStatus: null,
          fetchError: true,
        };
      }

      if (priest) {
        hasPriestProfile = true;
        priestVerificationStatus = priest.verification_status || null;
      }
    }

    return {
      uid,
      hasProfile: true,
      role: profile.role || null,
      allowDualRole,
      hasPriestProfile,
      priestVerificationStatus,
    };
  } catch {
    return {
      uid,
      hasProfile: false,
      role: null,
      allowDualRole: false,
      hasPriestProfile: false,
      priestVerificationStatus: null,
      fetchError: true,
    };
  }
}

export function resolveHomeRoute(
  access: UserAccessState,
  lastMode: WorkspaceMode | null
): string {
  if (!access.hasProfile) {
    return '/(onboarding)/select-role';
  }

  if (access.role === 'admin') {
    return '/(tabs)/home';
  }

  // Only admin-granted dual-role accounts use last_used_mode
  if (access.allowDualRole) {
    if (access.priestVerificationStatus === 'approved') {
      if (lastMode === 'priest') return '/(priest)/dashboard';
      if (lastMode === 'devotee') return '/(tabs)/home';
      return access.role === 'priest' ? '/(priest)/dashboard' : '/(tabs)/home';
    }
    return '/(tabs)/home';
  }

  if (access.role === 'priest') {
    if (!access.hasPriestProfile) {
      return '/(onboarding)/priest-application';
    }
    if (access.priestVerificationStatus !== 'approved') {
      return '/(onboarding)/priest-roadmap';
    }
    return '/(priest)/dashboard';
  }

  return '/(tabs)/home';
}

export async function getPostAuthRoute(userId?: string): Promise<string> {
  try {
    const access = await fetchUserAccess(userId);
    if (!access) {
      return '/(auth)/login';
    }
    if (access.fetchError) {
      return '/(onboarding)/select-role';
    }
    const lastMode = access.allowDualRole
      ? await getLastUsedMode(access.uid)
      : null;
    return resolveHomeRoute(access, lastMode);
  } catch {
    return '/(onboarding)/select-role';
  }
}
