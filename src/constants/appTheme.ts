export type ThemeMode = 'light' | 'dark';

export interface AppTheme {
  mode: ThemeMode;
  isDark: boolean;
  bg: string;
  bgGradient: [string, string, string];
  surface: string;
  surfaceElevated: string;
  surfaceSubtle: string;
  border: string;
  borderActive: string;
  primary: string;
  primaryDark: string;
  onPrimary: string;
  primaryContainer: string;
  onPrimaryContainer: string;
  secondary: string;
  text: string;
  textSecondary: string;
  textMuted: string;
  success: string;
  successBg: string;
  warning: string;
  error: string;
  errorBg: string;
  tabBarBg: string;
  statusBarStyle: 'light' | 'dark';
}

export const LIGHT_THEME: AppTheme = {
  mode: 'light',
  isDark: false,
  bg: '#FFFBF5',
  bgGradient: ['#FFF4E6', '#FFFBF5', '#FFFBF5'],
  surface: '#FFFFFF',
  surfaceElevated: '#FFF6EB',
  surfaceSubtle: '#F7EDE2',
  border: '#E9D8C7',
  borderActive: '#D97706',
  primary: '#C2410C',
  primaryDark: '#9A3412',
  onPrimary: '#FFFFFF',
  primaryContainer: '#FFEDD5',
  onPrimaryContainer: '#7C2D12',
  secondary: '#D97706',
  text: '#1F140E',
  textSecondary: '#5C493E',
  textMuted: '#8A7568',
  success: '#15803D',
  successBg: '#DCFCE7',
  warning: '#B45309',
  error: '#DC2626',
  errorBg: '#FEE2E2',
  tabBarBg: '#FFFFFF',
  statusBarStyle: 'dark',
};

export const DARK_THEME: AppTheme = {
  mode: 'dark',
  isDark: true,
  bg: '#0D0502',
  bgGradient: ['#1A0A04', '#0D0502', '#080301'],
  surface: '#241912',
  surfaceElevated: '#2E2017',
  surfaceSubtle: '#1A0E08',
  border: '#3B2E26',
  borderActive: '#FBBF24',
  primary: '#FBBF24',
  primaryDark: '#D97706',
  onPrimary: '#261A00',
  primaryContainer: '#402D00',
  onPrimaryContainer: '#FFDF9F',
  secondary: '#D97706',
  text: '#FFF8E7',
  textSecondary: '#E5D2C6',
  textMuted: '#A89486',
  success: '#4ADE80',
  successBg: 'rgba(74, 222, 128, 0.14)',
  warning: '#FBBF24',
  error: '#FF897D',
  errorBg: 'rgba(220, 38, 38, 0.16)',
  tabBarBg: '#1A0E08',
  statusBarStyle: 'light',
};