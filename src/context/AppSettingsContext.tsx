import React, { createContext, useContext, useEffect, useState } from 'react';
import { Platform } from 'react-native';
import { AppTheme, DARK_THEME, LIGHT_THEME, ThemeMode } from '../constants/appTheme';

export type AppLanguage = 'en' | 'hi';

interface AppSettingsContextValue {
  theme: AppTheme;
  themeMode: ThemeMode;
  setThemeMode: (mode: ThemeMode) => void;
  toggleTheme: () => void;
  language: AppLanguage;
  setLanguage: (lang: AppLanguage) => void;
  toggleLanguage: () => void;
}

const AppSettingsContext = createContext<AppSettingsContextValue>({
  theme: LIGHT_THEME,
  themeMode: 'light',
  setThemeMode: () => {},
  toggleTheme: () => {},
  language: 'en',
  setLanguage: () => {},
  toggleLanguage: () => {},
});

const THEME_KEY = 'sanatan_setu_theme';
const LANG_KEY = 'sanatan_setu_lang';

export function AppSettingsProvider({ children }: { children: React.ReactNode }) {
  const [themeMode, setThemeModeState] = useState<ThemeMode>('light');
  const [language, setLanguageState] = useState<AppLanguage>('en');

  useEffect(() => {
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      const savedTheme = window.localStorage.getItem(THEME_KEY);
      if (savedTheme === 'light' || savedTheme === 'dark') {
        setThemeModeState(savedTheme);
      }
      const savedLang = window.localStorage.getItem(LANG_KEY);
      if (savedLang === 'en' || savedLang === 'hi') {
        setLanguageState(savedLang);
      }
    }
  }, []);

  const setThemeMode = (mode: ThemeMode) => {
    setThemeModeState(mode);
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      window.localStorage.setItem(THEME_KEY, mode);
    }
  };

  const toggleTheme = () => {
    setThemeMode(themeMode === 'light' ? 'dark' : 'light');
  };

  const setLanguage = (lang: AppLanguage) => {
    setLanguageState(lang);
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      window.localStorage.setItem(LANG_KEY, lang);
    }
  };

  const toggleLanguage = () => {
    setLanguage(language === 'en' ? 'hi' : 'en');
  };

  const theme = themeMode === 'dark' ? DARK_THEME : LIGHT_THEME;

  return (
    <AppSettingsContext.Provider
      value={{
        theme,
        themeMode,
        setThemeMode,
        toggleTheme,
        language,
        setLanguage,
        toggleLanguage,
      }}
    >
      {children}
    </AppSettingsContext.Provider>
  );
}

export function useAppSettings() {
  return useContext(AppSettingsContext);
}