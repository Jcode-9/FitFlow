import { Tabs } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useAppPalette } from '@/theme/app-theme-provider';
export default function TabLayout() { const palette = useAppPalette(); return <Tabs screenOptions={{ headerShown: false, tabBarActiveTintColor: palette.accent, tabBarInactiveTintColor: palette.muted, tabBarStyle: { backgroundColor: palette.surface, borderTopColor: palette.border }, tabBarLabelStyle: { fontSize: 11, fontWeight: '600' }, tabBarHideOnKeyboard: true }}>
  <Tabs.Screen name="index" options={{ title: 'Dziennik', tabBarIcon: ({ color, size }) => <SymbolView name={{ ios: 'book.closed.fill', android: 'menu_book', web: 'menu_book' }} tintColor={color ?? palette.muted} size={size} /> }} />
  <Tabs.Screen name="progress" options={{ title: 'Postępy', tabBarIcon: ({ color, size }) => <SymbolView name={{ ios: 'chart.xyaxis.line', android: 'monitoring', web: 'monitoring' }} tintColor={color ?? palette.muted} size={size} /> }} />
  <Tabs.Screen name="coach" options={{ title: 'Sugestie AI', tabBarIcon: ({ color, size }) => <SymbolView name={{ ios: 'sparkles', android: 'auto_awesome', web: 'auto_awesome' }} tintColor={color ?? palette.muted} size={size} /> }} />
</Tabs>; }
