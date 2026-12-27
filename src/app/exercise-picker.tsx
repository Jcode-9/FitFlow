import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, Text, TextInput, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { getExercises, type Exercise } from '@/data/database';
import { clearExercisePickerRequest, getExercisePickerRequest, normalizeExerciseSearch } from '@/components/exercise-picker';
import { ExercisePoster } from '@/components/exercise-visual';
import { useAppPalette } from '@/theme/app-theme-provider';

export default function ExercisePickerScreen() {
  const c = useAppPalette();
  const { fontScale } = useWindowDimensions();
  const db = useSQLiteContext();
  const [request] = useState(getExercisePickerRequest);
  const [query, setQuery] = useState('');
  const [exercises, setExercises] = useState<Exercise[]>([]);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');

  useEffect(() => {
    let active = true;
    getExercises(db).then((rows) => {
      if (active) { setExercises(rows); setStatus('ready'); }
    }).catch(() => { if (active) setStatus('error'); });
    return () => { active = false; clearExercisePickerRequest(request); };
  }, [db, request]);

  const results = useMemo(() => {
    const term = normalizeExerciseSearch(query);
    return exercises.filter((item) => !request?.excludedIds?.includes(item.id)
      && (!term || normalizeExerciseSearch(item.name).includes(term)));
  }, [exercises, query, request]);

  const select = (exercise: Exercise) => {
    clearExercisePickerRequest(request);
    request?.onSelect(exercise);
    router.back();
  };

  return <SafeAreaView edges={['bottom', 'left', 'right']} style={{ flex: 1, backgroundColor: c.background }}>
    <View style={{ padding: 16, gap: 10 }}>
      <TextInput autoFocus value={query} onChangeText={setQuery}
        accessibilityLabel="Szukaj ćwiczeń" placeholder="Szukaj ćwiczenia…" placeholderTextColor={c.muted}
        returnKeyType="search" autoCorrect={false} style={{ color: c.text, backgroundColor: c.surfaceRaised, borderColor: c.border, borderWidth: 1, borderRadius: 14, minHeight: 50, paddingHorizontal: 14, fontSize: 16 }} />
      {status === 'ready' ? <Text style={{ color: c.muted, fontSize: 13 }}>Wyniki · {results.length}</Text> : null}
    </View>
    {status === 'loading' ? <ActivityIndicator color={c.accent} /> : status === 'error'
      ? <Text style={{ color: c.muted, padding: 16 }}>Nie udało się wczytać ćwiczeń. Zamknij ekran i spróbuj ponownie.</Text>
      : <FlatList data={results} keyExtractor={(item) => String(item.id)} keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 16, gap: 8 }}
        ListEmptyComponent={<Text style={{ color: c.muted, paddingVertical: 16 }}>Brak pasujących ćwiczeń.</Text>}
        renderItem={({ item }) => <Pressable accessibilityRole="button" accessibilityLabel={item.name} onPress={() => select(item)}
          style={({ pressed }) => ({ paddingHorizontal: 10, height: Math.max(80, 68 * fontScale + 20), flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 14, backgroundColor: c.surface, borderColor: c.border, borderWidth: 1, opacity: pressed ? 0.75 : 1 })}>
          <ExercisePoster slug={item.guide_slug} />
          <View style={{ flex: 1, gap: 3 }}>
            <Text numberOfLines={2} style={{ color: c.text, fontSize: 16, fontWeight: '700' }}>{item.name}</Text>
            {item.primary_muscle ? <Text numberOfLines={1} style={{ color: c.muted, fontSize: 13 }}>{item.primary_muscle.name}</Text> : null}
          </View>
        </Pressable>} />}
  </SafeAreaView>;
}

