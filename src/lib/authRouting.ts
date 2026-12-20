import { supabase } from './supabase';

export async function getPostAuthRoute(userId?: string): Promise<string> {
  try {
    let uid = userId;

    if (!uid) {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      uid = user?.id;
    }

    if (!uid) {
      return '/(auth)/login';
    }

    const { data: profile, error: profileError } = await supabase
      .from('profiles')
      .select('role, full_name')
      .eq('id', uid)
      .maybeSingle();

    if (profileError || !profile) {
      return '/(onboarding)/select-role';
    }

    if (profile.role === 'priest') {
      const { data: priest } = await supabase
        .from('priest_profiles')
        .select('verification_status')
        .eq('user_id', uid)
        .maybeSingle();

      if (!priest) {
        return '/(onboarding)/priest-application';
      }

      if (priest.verification_status !== 'approved') {
        return '/(onboarding)/priest-roadmap';
      }

      return '/(priest)/dashboard';
    }

    return '/(tabs)/home';
  } catch {
    return '/(onboarding)/select-role';
  }
}