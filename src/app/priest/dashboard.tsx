import { Redirect } from 'expo-router';

export default function LegacyPriestDashboardRedirect() {
  return <Redirect href={'/(priest)/dashboard' as any} />;
}