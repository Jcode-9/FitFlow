import { useCallback, useState } from 'react';
import { router, useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { ActivityIndicator, Alert, Text, View } from 'react-native';
import { Action, Card, EmptyState, Heading, Page, SectionTitle } from '@/components/ui/primitives';
import { useAppPalette } from '@/theme/app-theme-provider';
import { getCachedSuggestions, getTrainingSignals, saveCachedSuggestions, setCachedTemplateId, type CoachPlan, type TrainingSignal } from '@/data/coach';
import { getExercises, getWorkoutTemplate, saveWorkoutTemplate, type Exercise } from '@/data/database';
import { ExerciseVisual } from '@/components/exercise-visual';

const endpoint = (process.env.EXPO_PUBLIC_AI_API_URL ?? 'https://fitflow-ai-demo.fitflow-ai-api.workers.dev').replace(/\/$/, '');
const validPlan = (value: unknown, names: Set<string>): value is CoachPlan => {
  if (!value || typeof value !== 'object') return false;
  const plan = value as Partial<CoachPlan>;
  return Array.isArray(plan.suggestions) && plan.suggestions.length === 3 && plan.suggestions.every((item) =>
    item && names.has(item.title) && typeof item.reason === 'string' && item.reason.trim().length > 0 && typeof item.action === 'string' && item.action.trim().length > 0 && item.reason.length <= 350 && item.action.length <= 220) &&
    new Set(plan.suggestions.map((item) => item.title)).size === 3 &&
    Boolean(plan.template && typeof plan.template.name === 'string' && plan.template.name.trim() && plan.template.name.length <= 80 &&
      Array.isArray(plan.template.exercises) && plan.template.exercises.length >= 4 && plan.template.exercises.length <= 6 &&
      plan.template.exercises.every((item) => names.has(item.name) && Number.isInteger(item.sets) && item.sets >= 2 && item.sets <= 4) &&
      new Set(plan.template.exercises.map((item) => item.name)).size === plan.template.exercises.length &&
      plan.suggestions.every((item) => plan.template!.exercises.some((exercise) => exercise.name === item.title)));
};

export default function CoachScreen() {
  const c = useAppPalette();
  const db = useSQLiteContext();
  const [signals, setSignals] = useState<TrainingSignal[]>([]);
  const [catalog, setCatalog] = useState<Exercise[]>([]);
  const [snapshot, setSnapshot] = useState('');
  const [savedSnapshot, setSavedSnapshot] = useState('');
  const [plan, setPlan] = useState<CoachPlan | null>(null);
  const [templateId, setTemplateId] = useState<number | null>(null);
  const [savingTemplate, setSavingTemplate] = useState(false);
  const [generatedAt, setGeneratedAt] = useState('');
  const [consented, setConsented] = useState(false);
  const [loading, setLoading] = useState(false);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState('');

  useFocusEffect(useCallback(() => {
    let active = true;
    Promise.all([getTrainingSignals(db), getExercises(db), getCachedSuggestions(db)]).then(async ([history, exercises, cached]) => {
      if (!active) return;
      const available = exercises.filter((item) => item.guide_slug);
      const names = new Set(available.map((item) => item.name));
      const cachedPlan = cached && validPlan(cached.plan, names) ? cached.plan : null;
      const existingTemplate = cached?.templateId ? await getWorkoutTemplate(db, cached.templateId) : null;
      if (!active) return;
      setSignals(history); setCatalog(available); setSnapshot(JSON.stringify(history));
      setPlan(cachedPlan); setTemplateId(existingTemplate ? cached!.templateId : null); setSavedSnapshot(cachedPlan ? cached!.snapshot : '');
      setGeneratedAt(cached?.generatedAt ?? ''); setReady(true); setError('');
    }).catch(() => { if (active) { setReady(true); setError('Nie udało się odczytać historii treningów.'); } });
    return () => { active = false; };
  }, [db]));

  const generate = async () => {
    if (!endpoint || loading || !signals.length || catalog.length < 4) return;
    setLoading(true); setError('');
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 25000);
    try {
      const response = await fetch(`${endpoint}/suggest`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ history: signals, catalog: catalog.map((item) => item.name) }), signal: controller.signal,
      });
      if (response.status === 429) throw new Error('Limit sugestii został osiągnięty. Spróbuj później.');
      if (response.status === 400 || response.status === 413) throw new Error('Nie udało się przesłać listy ćwiczeń. Odśwież aplikację i spróbuj ponownie.');
      if (!response.ok) throw new Error('Usługa AI jest teraz niedostępna. Spróbuj później.');
      const result: unknown = await response.json();
      const names = new Set(catalog.map((item) => item.name));
      if (!validPlan(result, names)) throw new Error('Sugestia miała niepoprawny format. Spróbuj ponownie.');
      await saveCachedSuggestions(db, snapshot, result);
      setPlan(result); setTemplateId(null); setSavedSnapshot(snapshot); setGeneratedAt(new Date().toISOString());
    } catch (cause) {
      setError(cause instanceof Error && cause.name === 'AbortError' ? 'Odpowiedź trwała za długo. Spróbuj ponownie.' : cause instanceof Error ? cause.message : 'Nie udało się przygotować sugestii.');
    } finally { clearTimeout(timeout); setLoading(false); }
  };

  const createTemplate = async () => {
    if (!plan || savingTemplate || templateId) return;
    setSavingTemplate(true); setError('');
    try {
      const byName = new Map(catalog.map((item) => [item.name, item]));
      const exercises = plan.template.exercises.map((item, position) => {
        const exercise = byName.get(item.name);
        if (!exercise) throw new Error('Ćwiczenie nie jest już dostępne. Wygeneruj nowy plan.');
        return { id: exercise.id, name: exercise.name, guide_slug: exercise.guide_slug, position, entry_mode: 'weight' as const, set_count: item.sets };
      });
      const id = await saveWorkoutTemplate(db, { name: plan.template.name, exercises });
      await setCachedTemplateId(db, id);
      setTemplateId(id);
      router.push(`/template-edit?id=${id}`);
    } catch (cause) { Alert.alert('Nie udało się zapisać szablonu', cause instanceof Error ? cause.message : 'Spróbuj ponownie.'); }
    finally { setSavingTemplate(false); }
  };

  const isStale = Boolean(plan && savedSnapshot !== snapshot);
  return <Page>
    <Heading eyebrow="Twój trening" title="Sugestie AI" subtitle="Konkretne ćwiczenia i wskazówki na następny trening. Z propozycji możesz zapisać gotowy szablon." />
    {!ready ? <ActivityIndicator color={c.accent} accessibilityLabel="Wczytywanie historii" /> : !signals.length ?
      <EmptyState title="Najpierw zapisz trening" body="Po zapisaniu serii pojawią się tu sugestie oparte na Twojej historii." /> : <>
      <Card><SectionTitle title="Co analizujemy" /><Text style={{ color: c.muted, lineHeight: 21 }}>Ostatnie 8 treningów i nazwy ćwiczeń z katalogu. Nie wysyłamy notatek ani pomiarów ciała.</Text><Text style={{ color: c.muted, lineHeight: 21 }}>Dane opuszczą telefon dopiero po naciśnięciu przycisku. Wygenerowanie propozycji niczego nie zapisuje w planie.</Text></Card>
      {!endpoint ? <EmptyState title="AI czeka na połączenie" body="Aby uruchomić sugestie na telefonie, aplikacja musi mieć adres bezpiecznego pośrednika API skonfigurowany przy wydaniu." /> : !consented ?
        <Action label="Rozumiem — włącz sugestie" onPress={() => setConsented(true)} /> :
        <Action label={loading ? 'Przygotowuję plan…' : plan ? 'Wygeneruj ponownie' : 'Zaproponuj kolejny trening'} onPress={() => { void generate(); }} disabled={loading} />}
      {loading ? <ActivityIndicator color={c.accent} accessibilityLabel="Trwa przygotowanie sugestii" /> : null}
      {error ? <Card><Text style={{ color: c.danger }}>{error}</Text></Card> : null}
      {plan ? <View style={{ gap: 12 }}>
        <View><SectionTitle title="Na kolejny trening" /><Text style={{ color: c.muted, fontSize: 12 }}>{isStale ? 'Od ostatniej analizy zmieniła się historia. Możesz wygenerować nowe sugestie.' : `Zapisano ${new Intl.DateTimeFormat('pl-PL', { dateStyle: 'medium' }).format(new Date(generatedAt))}`}</Text></View>
        {plan.suggestions.map((item, index) => <Card key={`${index}-${item.title}`}><Text style={{ color: c.accent, fontSize: 12, fontWeight: '800' }}>ĆWICZENIE {index + 1}</Text><View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}><ExerciseVisual slug={catalog.find((exercise) => exercise.name === item.title)?.guide_slug} name={item.title} size={48} /><Text style={{ color: c.text, fontSize: 18, fontWeight: '700', flex: 1 }}>{item.title}</Text></View><Text style={{ color: c.muted, lineHeight: 21 }}>{item.reason}</Text><Text style={{ color: c.text, lineHeight: 21, fontWeight: '600' }}>{item.action}</Text></Card>)}
        <Card><SectionTitle title={plan.template.name} />{plan.template.exercises.map((item, index) => <Text key={item.name} style={{ color: c.text, lineHeight: 23 }}>{index + 1}. {item.name} · {item.sets} serie</Text>)}<Text style={{ color: c.muted, fontSize: 12 }}>Po zapisaniu możesz zmienić kolejność, ćwiczenia i liczbę serii.</Text></Card>
        <Action label={templateId ? 'Otwórz zapisany szablon' : savingTemplate ? 'Zapisywanie szablonu…' : 'Utwórz szablon z tego planu'} secondary disabled={savingTemplate} onPress={() => templateId ? router.push(`/template-edit?id=${templateId}`) : void createTemplate()} />
        <Text style={{ color: c.muted, fontSize: 12, lineHeight: 18 }}>To wskazówki treningowe, nie ocena zdrowia. Jeśli coś boli, przerwij ćwiczenie i porozmawiaj z trenerem lub specjalistą.</Text>
      </View> : null}
    </>}
  </Page>;
}
