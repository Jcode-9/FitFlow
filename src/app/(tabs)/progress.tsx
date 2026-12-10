import { Fragment, memo, useCallback, useState } from 'react';
import { router, useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { Pressable, ScrollView, Text, View } from 'react-native';
import Svg, { Circle, Line, Polyline, Text as SvgText } from 'react-native-svg';
import { Card, EmptyState, Field, Heading, Page, SectionTitle } from '@/components/ui/primitives';
import { MonthCalendar, MonthSnapshot, MuscleWorkloadCard } from '@/components/progress/monthly';
import { useAppPalette } from '@/theme/app-theme-provider';
import { getExercises, getMonthProgress, type Exercise, type MonthProgress } from '@/data/database';
import { ExerciseVisual } from '@/components/exercise-visual';

type ExerciseStat = { id: number; name: string; sessions?: number; best_load?: number; best_reps?: number; date?: string };
type Point = { id: number; performed_at: string; best: number };
type ExercisePointRow = Point & { exercise_id: number; name: string; best_reps: number };
const MemoMuscleWorkloadCard = memo(MuscleWorkloadCard);
const MemoMonthCalendar = memo(MonthCalendar);
const MemoMonthSnapshot = memo(MonthSnapshot);
const getCurrentMonth = () => { const date = new Date(); return { year: date.getFullYear(), month: date.getMonth() + 1 }; };
const monthLabel = (year: number, month: number) => new Intl.DateTimeFormat('pl-PL', { month: 'long', year: 'numeric' }).format(new Date(year, month - 1, 1));
const pinnedExerciseMatchers = [
  { label: 'Wyciskanie sztangi leżąc', matches: ['wyciskanie sztangi lezac', 'wyciskanie sztangi na lawce plaskiej'] },
  { label: 'Przysiad ze sztangą na plecach', matches: ['przysiad ze sztanga na plecach', 'przysiad ze sztanga'] },
  { label: 'Martwy ciąg', matches: ['martwy ciag'] },
];
const normalized = (value: string) => value.toLocaleLowerCase('pl-PL').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const isPinnedExercise = (name: string) => pinnedExerciseMatchers.findIndex((pinned) => pinned.matches.some((candidate) => normalized(name) === candidate)) >= 0;
function ExerciseOption({ item, label, selected, onPress }: { item: Pick<ExerciseStat, 'id' | 'name'>; label?: string; selected: boolean; onPress: () => void }) {
  const c = useAppPalette();
  return <Pressable accessibilityRole="button" accessibilityState={{ selected }} onPress={onPress} style={{ overflow: 'hidden', backgroundColor: selected ? c.accent : c.surfaceRaised, borderRadius: 20, paddingVertical: 10, paddingHorizontal: 14 }}><Text style={{ color: selected ? c.background : c.text, fontWeight: '600' }}>{label ?? item.name}</Text></Pressable>;
}

export default function ProgressScreen() {
  const c = useAppPalette();
  const db = useSQLiteContext(); const [monthly, setMonthly] = useState<MonthProgress | null>(null); const [stats, setStats] = useState<ExerciseStat[]>([]); const [pointsByExercise, setPointsByExercise] = useState<Record<number, Point[]>>({}); const [library, setLibrary] = useState<Exercise[]>([]); const [selected, setSelected] = useState<number | null>(null); const [monthError, setMonthError] = useState(false); const [exerciseSearch, setExerciseSearch] = useState('');
  useFocusEffect(useCallback(() => {
    let active = true; const { year, month } = getCurrentMonth();
    getMonthProgress(db, year, month).then((value) => { if (active) { setMonthly(value); setMonthError(false); } }).catch(() => active && setMonthError(true));
    Promise.all([
      db.getAllAsync<ExercisePointRow>(`SELECT we.exercise_id,e.name,w.id,w.performed_at,MAX(s.weight) AS best,MAX(s.reps) AS best_reps FROM workout_exercises we JOIN exercises e ON e.id=we.exercise_id JOIN workouts w ON w.id=we.workout_id JOIN sets s ON s.workout_exercise_id=we.id WHERE s.weight IS NOT NULL GROUP BY we.exercise_id,w.id ORDER BY w.performed_at,w.id`),
      getExercises(db),
    ]).then(([rows, exercises]) => { if (active) {
      const points: Record<number, Point[]> = {}; const summaries = new Map<number, ExerciseStat>();
      for (const row of rows) {
        (points[row.exercise_id] ??= []).push({ id: row.id, performed_at: row.performed_at, best: row.best });
        const summary = summaries.get(row.exercise_id) ?? { id: row.exercise_id, name: row.name, sessions: 0, best_load: 0, best_reps: 0 };
        summary.sessions = (summary.sessions ?? 0) + 1;
        summary.best_load = Math.max(summary.best_load ?? 0, row.best);
        summary.best_reps = Math.max(summary.best_reps ?? 0, row.best_reps);
        summaries.set(row.exercise_id, summary);
      }
      setStats([...summaries.values()]); setPointsByExercise(points); setLibrary(exercises);
      setSelected((old) => old ?? exercises.find((item) => pinnedExerciseMatchers[0].matches.includes(normalized(item.name)))?.id ?? exercises.find((item) => pinnedExerciseMatchers[1].matches.includes(normalized(item.name)))?.id ?? exercises.find((item) => pinnedExerciseMatchers[2].matches.includes(normalized(item.name)))?.id ?? rows[0]?.exercise_id ?? null);
    } });
    return () => { active = false; };
  }, [db]));
  const points = selected === null ? [] : pointsByExercise[selected] ?? [];
  const current = stats.find((item) => item.id === selected); const chartWidth = 300; const chartHeight = 170; const max = points.reduce((highest, point) => Math.max(highest, point.best), 1); const step = Math.max(1, Math.ceil(max / 20) * 5); const ceiling = step * 4; const y = (weight: number) => 144 - (weight / ceiling) * 120; const chartPoints = points.map((point, index) => ({ id: point.id, x: 42 + (index / Math.max(points.length - 1, 1)) * 242, y: y(point.best) })); const coords = chartPoints.map((point) => `${point.x},${point.y}`).join(' ');
  const { year, month } = getCurrentMonth(); const heading = monthLabel(year, month);

  return <Page><Heading eyebrow="Analiza" title="Małe kroki. Siła." subtitle="Zobacz regularność treningów i rozkład pracy mięśni." />
    <Pressable accessibilityRole="button" accessibilityLabel={`Otwórz pełny kalendarz treningów. ${heading}`} onPress={() => router.push('/progress-history')}>
      <Card><View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}><SectionTitle title={heading} /><Text style={{ color: c.accent, fontSize: 12, fontWeight: '700' }}>Pełny kalendarz ›</Text></View>{monthly ? <MemoMonthCalendar year={year} month={month} workoutDays={monthly.workout_days} compact /> : null}</Card>
    </Pressable>
    {monthError ? <EmptyState title="Nie udało się wczytać podsumowania" body="Spróbuj ponownie otworzyć zakładkę Postępy." /> : monthly ? <>
      <Card><SectionTitle title="Podsumowanie miesiąca" /><MemoMonthSnapshot progress={monthly} /><Text style={{ color: c.muted, fontSize: 12 }}>Tonaż to suma ciężaru × powtórzeń; serie z trybu notatki nie zwiększają tonażu.</Text></Card>
      {monthly.workout_count ? <Card><SectionTitle title="Praca partii mięśniowych" /><MemoMuscleWorkloadCard muscles={monthly.muscles} /></Card> : <EmptyState title="Ten miesiąc dopiero się zaczyna" body="Zapisz trening, a pojawią się tu jego podsumowanie i rozkład pracy mięśni." />}
    </> : null}
    <SectionTitle title="Postęp ćwiczeń" />
    {!library.length ? <EmptyState title="Wczytywanie ćwiczeń" body="Lista ćwiczeń zaraz się pojawi." /> : <>
      <Text style={{ color: c.muted, fontSize: 13 }}>Wybierz ćwiczenie</Text>
      <View style={{ gap: 8 }}>
        <Text style={{ color: c.text, fontWeight: '700', fontSize: 13 }}>Najczęściej sprawdzane</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
          {pinnedExerciseMatchers.map((pinned) => {
          const item = library.find((exercise) => pinned.matches.some((candidate) => normalized(exercise.name) === candidate));
          return item ? <ExerciseOption key={item.id} item={item} label={pinned.label} selected={item.id === selected} onPress={() => setSelected(item.id)} /> : null;
          })}
        </ScrollView>
        <Field label="Szukaj pozostałych ćwiczeń" value={exerciseSearch} onChangeText={setExerciseSearch} placeholder="np. wiosłowanie, wyciskanie…" returnKeyType="search" />
        {exerciseSearch.trim() ? <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
          {library.filter((item) => !isPinnedExercise(item.name) && normalized(item.name).includes(normalized(exerciseSearch.trim()))).slice(0, 20).map((item) => <ExerciseOption key={item.id} item={item} selected={item.id === selected} onPress={() => setSelected(item.id)} />)}
          {!library.some((item) => !isPinnedExercise(item.name) && normalized(item.name).includes(normalized(exerciseSearch.trim()))) ? <Text style={{ color: c.muted, fontSize: 12 }}>Nie znaleziono takiego ćwiczenia.</Text> : null}
        </ScrollView> : <Text style={{ color: c.muted, fontSize: 12 }}>Zacznij wpisywać nazwę ćwiczenia.</Text>}
      </View>
      {current ? <Card><View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}><ExerciseVisual slug={library.find((item) => item.id === current.id)?.guide_slug} name={current.name} size={56} /><View style={{ flex: 1 }}><SectionTitle title={current.name} /></View></View><View accessibilityRole="image" accessibilityLabel={`Wykres ciężaru w kilogramach od 0 do ${ceiling} dla ${current.name}; ${points.length} treningów`}><Svg width="100%" height={chartHeight} viewBox={`0 0 ${chartWidth} ${chartHeight}`}>{Array.from({ length: 5 }, (_, index) => { const weight = index * step; const position = y(weight); return <Fragment key={weight}><Line x1="42" y1={position} x2="284" y2={position} stroke={c.border} strokeWidth="1" /><SvgText x="36" y={position + 4} textAnchor="end" fill={c.muted} fontSize="10">{weight}</SvgText></Fragment>; })}<Polyline points={coords} fill="none" stroke={c.accent} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />{chartPoints.map((point) => <Circle key={point.id} cx={point.x} cy={point.y} r="4" fill={c.accent} />)}</Svg></View><Text style={{ color: c.muted }}>{points.length} treningów · najwyższy ciężar {current.best_load} kg · do {current.best_reps} powtórzeń</Text><Text style={{ color: c.muted, fontSize: 12 }}>Sam większy ciężar nie przesądza o postępie — uwzględnij też powtórzenia i jakość wykonania.</Text></Card> : <EmptyState title="Brak historii ciężaru" body="Wybierz ćwiczenie z zapisanym ciężarem albo zapisz jego pierwszą serię, aby zobaczyć wykres." />}
    </>}
  </Page>;
}
