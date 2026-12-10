import { useCallback, useState } from 'react';
import { router, useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { SymbolView } from 'expo-symbols';
import { Pressable, Text, View } from 'react-native';
import { Action, Card, EmptyState, Page, SectionTitle } from '@/components/ui/primitives';
import { useAppPalette, useAppTheme } from '@/theme/app-theme-provider';
import { listWorkouts, type WorkoutSummary } from '@/data/database';

const dateLabel = (value: string) => new Intl.DateTimeFormat('pl-PL', { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(`${value}T12:00:00`));
function WorkoutCard({ workout, featured = false }: { workout: WorkoutSummary; featured?: boolean }) {
  const c = useAppPalette();
  return <Pressable accessibilityRole="button" accessibilityLabel={`${workout.name}, ${dateLabel(workout.performed_at)}, ${workout.exercise_count} ćwiczeń`} onPress={() => router.push(`/workout/${workout.id}`)}>
    <Card style={featured ? { borderColor: c.accent, borderWidth: 1.5, padding: 20 } : undefined}>
      {featured ? <Text style={{ color: c.accent, fontWeight: '800', fontSize: 11, letterSpacing: 1 }}>OSTATNI ZAPISANY TRENING</Text> : null}
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
        <Text numberOfLines={2} style={{ flex: 1, color: c.text, fontWeight: '700', fontSize: featured ? 19 : 16 }}>{workout.name}</Text>
        <Text style={{ color: c.accent, fontWeight: '700' }}>{Math.round(workout.total_volume).toLocaleString('pl-PL')} kg</Text>
      </View>
      <Text style={{ color: c.muted }}>{dateLabel(workout.performed_at)} · {workout.exercise_count} ćw. · {workout.set_count} serii</Text>
    </Card>
  </Pressable>;
}
export default function JournalScreen() {
  const c = useAppPalette();
  const { mode, toggleTheme } = useAppTheme();
  const db = useSQLiteContext(); const [workouts, setWorkouts] = useState<WorkoutSummary[]>([]); const [error, setError] = useState('');
  useFocusEffect(useCallback(() => { let active = true; listWorkouts(db).then((rows) => { if (active) { setWorkouts(rows); setError(''); } }).catch(() => active && setError('Nie udało się wczytać dziennika. Spróbuj ponownie.')); return () => { active = false; }; }, [db]));
  const [latest, ...older] = workouts;
  return <Page>
    <View style={{ gap: 5, paddingTop: 4 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
        <Text accessibilityRole="header" accessibilityLabel="FitFlow" numberOfLines={1} adjustsFontSizeToFit style={{ flex: 1, fontSize: 38, fontWeight: '900', letterSpacing: -1.8 }}><Text style={{ color: c.text }}>Fit</Text><Text style={{ color: c.accent }}>Flow</Text></Text>
        <Pressable accessibilityRole="switch" accessibilityLabel="Jasny motyw" accessibilityHint="Przełącza wygląd całej aplikacji" accessibilityState={{ checked: mode === 'light' }} onPress={toggleTheme} hitSlop={6} style={({ pressed }) => ({ width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: pressed ? c.surfaceRaised : 'transparent' })}>
          <SymbolView name={mode === 'light' ? { ios: 'moon', android: 'dark_mode', web: 'dark_mode' } : { ios: 'sun.max', android: 'light_mode', web: 'light_mode' }} tintColor={c.accent} size={24} />
        </Pressable>
      </View>
      <Text style={{ color: c.muted, fontSize: 14, lineHeight: 21 }}>Zapisuj swoje serie. Postępy zostają z Tobą, także offline.</Text>
    </View>
    <Action label="＋  Zapisz trening" onPress={() => router.push('/workout/new')} />
    <Action label="Szablony treningów" secondary onPress={() => router.push('/templates')} />
    <Pressable accessibilityRole="button" accessibilityLabel="Otwórz pomiary obwodów ciała" onPress={() => router.push('/measurements')}>
      <Card style={{ paddingVertical: 14 }}><View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}><View style={{ flex: 1, gap: 2 }}><Text style={{ color: c.text, fontSize: 16, fontWeight: '700' }}>Pomiary</Text><Text style={{ color: c.muted, fontSize: 12 }}>Zapisuj obwody ciała</Text></View><Text style={{ color: c.accent, fontSize: 24, fontWeight: '700' }}>›</Text></View></Card>
    </Pressable>
    {error ? <EmptyState title="Wystąpił problem" body={error} /> : latest ? <WorkoutCard workout={latest} featured /> : <EmptyState title="Pierwszy trening czeka" body="Dodaj ćwiczenia, serie, ciężar i powtórzenia. Wszystko zapisze się na tym urządzeniu." />}
    {older.length > 0 ? <View style={{ gap: 12 }}><SectionTitle title="Wcześniejsze treningi" />{older.map((workout) => <WorkoutCard key={workout.id} workout={workout} />)}</View> : null}
  </Page>;
}
