import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, Text, TextInput, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { listTemplates } from '@/data/database';
import { normalizeExerciseSearch } from '@/components/exercise-picker';
import { clearTemplateSelection, getTemplateSelection } from '@/components/template-picker';
import { useAppPalette } from '@/theme/app-theme-provider';

type Template = { id: number; name: string; exercise_count: number };

export default function TemplatePickerScreen() {
  const c = useAppPalette();
  const db = useSQLiteContext();
  const { fontScale } = useWindowDimensions();
  const [selection] = useState(getTemplateSelection);
  const [query, setQuery] = useState('');
  const [templates, setTemplates] = useState<Template[]>([]);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');

  useEffect(() => {
    let active = true;
    listTemplates(db).then((rows) => {
      if (active) { setTemplates(rows); setStatus('ready'); }
    }).catch(() => { if (active) setStatus('error'); });
    return () => { active = false; clearTemplateSelection(selection); };
  }, [db, selection]);

  const results = useMemo(() => {
    const term = normalizeExerciseSearch(query);
    return templates.filter((item) => normalizeExerciseSearch(item.name).includes(term));
  }, [templates, query]);

  const select = (item: Template) => {
    clearTemplateSelection(selection);
    router.back();
    selection?.(item);
  };

  return <SafeAreaView edges={['bottom', 'left', 'right']} style={{ flex: 1, backgroundColor: c.background }}>
    <View style={{ padding: 16, gap: 10 }}>
      <TextInput value={query} onChangeText={setQuery} accessibilityLabel="Szukaj szablonu"
        placeholder="Szukaj szablonu…" placeholderTextColor={c.muted} returnKeyType="search"
        style={{ color: c.text, backgroundColor: c.surfaceRaised, borderColor: c.border, borderWidth: 1, borderRadius: 14, minHeight: 50, paddingHorizontal: 14, fontSize: 16 }} />
      {status === 'ready' ? <Text style={{ color: c.muted, fontSize: 13 }}>Wyniki · {results.length}</Text> : null}
    </View>
    {status === 'loading' ? <ActivityIndicator color={c.accent} /> : status === 'error'
      ? <Text style={{ color: c.muted, padding: 16 }}>Nie udało się wczytać szablonów.</Text>
      : <FlatList data={results} keyExtractor={(item) => String(item.id)} keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 16, gap: 8 }}
        ListEmptyComponent={<Text style={{ color: c.muted, paddingVertical: 16 }}>{templates.length ? 'Brak pasujących szablonów.' : 'Brak szablonów. Utwórz je na ekranie głównym.'}</Text>}
        renderItem={({ item }) => <Pressable accessibilityRole="button" accessibilityLabel={`${item.name}, liczba ćwiczeń: ${item.exercise_count}`} onPress={() => select(item)}
          style={({ pressed }) => ({ height: Math.max(80, 68 * fontScale + 20), paddingHorizontal: 14, justifyContent: 'center', gap: 3, borderRadius: 14, backgroundColor: c.surface, borderColor: c.border, borderWidth: 1, opacity: pressed ? 0.75 : 1 })}>
          <Text numberOfLines={2} style={{ color: c.text, fontSize: 16, fontWeight: '700' }}>{item.name}</Text>
          <Text numberOfLines={1} style={{ color: c.muted, fontSize: 13 }}>Liczba ćwiczeń · {item.exercise_count}</Text>
        </Pressable>} />}
  </SafeAreaView>;
}
