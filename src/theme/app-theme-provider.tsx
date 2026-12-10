import { createContext, useContext, useEffect, useMemo, useState, type PropsWithChildren } from 'react';
import { useSQLiteContext } from 'expo-sqlite';
import { darkPalette, lightPalette, type AppThemeMode } from '@/constants/app-theme';

type ThemeContextValue = {
  mode: AppThemeMode;
  palette: typeof darkPalette;
  toggleTheme: () => void;
};

const AppThemeContext = createContext<ThemeContextValue | null>(null);

export function AppThemeProvider({ children }: PropsWithChildren) {
  const db = useSQLiteContext();
  const [mode, setMode] = useState<AppThemeMode>('dark');
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let active = true;
    db.getFirstAsync<{ value: string }>("SELECT value FROM app_settings WHERE key = 'theme'")
      .then((row) => { if (active && row?.value === 'light') setMode('light'); })
      .catch(() => { /* Keep the dark default if the preference cannot be read. */ })
      .finally(() => { if (active) setReady(true); });
    return () => { active = false; };
  }, [db]);

  const value = useMemo<ThemeContextValue>(() => ({
    mode,
    palette: mode === 'dark' ? darkPalette : lightPalette,
    toggleTheme: () => {
      const next = mode === 'dark' ? 'light' : 'dark';
      setMode(next);
      void db.runAsync("INSERT INTO app_settings(key, value) VALUES ('theme', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value", next)
        .catch(() => setMode(mode));
    },
  }), [db, mode]);

  return <AppThemeContext.Provider value={value}>{ready ? children : null}</AppThemeContext.Provider>;
}

export function useAppTheme() {
  const context = useContext(AppThemeContext);
  if (!context) throw new Error('AppThemeProvider is required');
  return context;
}

export function useAppPalette() { return useAppTheme().palette; }
