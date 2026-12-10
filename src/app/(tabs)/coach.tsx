import { useCallback, useState } from 'react';
import { router, useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { ActivityIndicator, Alert, Text, View } from 'react-native';
import { Action, Card, EmptyState, Heading, Page, SectionTitle } from '@/components/ui/primitives';
import { useAppPalette } from '@/theme/app-theme-provider';
import { getCachedSuggestions, getCachedSummary, getTrainingSignals, saveCachedSuggestions, saveCachedSummary, setCachedTemplateId, type CoachPlan, type TrainingSignal, type TrainingSummary } from '@/data/coach';
import { getExercises, getWorkoutTemplate, saveWorkoutTemplate, type Exercise } from '@/data/database';

const endpoint = (process.env.EXPO_PUBLIC_AI_API_URL ?? 'https://fitflow-ai-demo.fitflow-ai-api.workers.dev').replace(/\/$/, '');

const validPlan = (value: unknown, names: Set<string>): value is CoachPlan => {
  if (!value || typeof value !== 'object') return false;
  const plan = value as Partial<CoachPlan>;
  return typeof plan.reason === 'string' && !!plan.reason.trim() && plan.reason.length <= 400 &&
    Boolean(plan.template && typeof plan.template.name === 'string' && !!plan.template.name.trim() && plan.template.name.length <= 80 &&
      Array.isArray(plan.template.exercises) && plan.template.exercises.length >= 4 && plan.template.exercises.length <= 6 &&
      plan.template.exercises.every((item) => item && names.has(item.name) && Number.isInteger(item.sets) && item.sets >= 2 && item.sets <= 4) &&
      new Set(plan.template.exercises.map((item) => item.name)).size === plan.template.exercises.length);
};
const validSummary = (value: unknown): value is TrainingSummary => {
  if (!value || typeof value !== 'object') return false;
  const result = value as Partial<TrainingSummary>;
  return typeof result.overview === 'string' && !!result.overview.trim() && result.overview.length <= 500 &&
    Array.isArray(result.strengths) && result.strengths.length >= 1 && result.strengths.length <= 3 &&
    result.strengths.every((item) => typeof item === 'string' && !!item.trim() && item.length <= 220) &&
    Array.isArray(result.nextSteps) && result.nextSteps.length >= 1 && result.nextSteps.length <= 3 &&
    result.nextSteps.every((item) => typeof item === 'string' && !!item.trim() && item.length <= 220);
};

function responseError(status: number) {
  if (status === 429) return 'Limit zapytań AI został osiągnięty. Spróbuj później.';
  if (status === 400 || status === 413) return 'Nie udało się przesłać danych. Odśwież aplikację i spróbuj ponownie.';
  return 'Usługa AI jest teraz niedostępna. Spróbuj później.';
}

export default function CoachScreen() {
  const c = useAppPalette();
  const db = useSQLiteContext();
  const [signals, setSignals] = useState<TrainingSignal[]>([]);
  const [catalog, setCatalog] = useState<Exercise[]>([]);
  const [snapshot, setSnapshot] = useState('');
  const [planSnapshot, setPlanSnapshot] = useState('');
  const [summarySnapshot, setSummarySnapshot] = useState('');
  const [plan, setPlan] = useState<CoachPlan | null>(null);
  const [summary, setSummary] = useState<TrainingSummary | null>(null);
  const [templateId, setTemplateId] = useState<number | null>(null);
  const [savingTemplate, setSavingTemplate] = useState(false);
  const [loading, setLoading] = useState<'summary' | 'plan' | null>(null);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState('');

  useFocusEffect(useCallback(() => {
    let active = true;
    Promise.all([getTrainingSignals(db), getExercises(db), getCachedSuggestions(db), getCachedSummary(db)]).then(async ([history, exercises, cachedPlan, cachedSummary]) => {
      if (!active) return;
      const available = exercises.filter((item) => item.guide_slug);
      const priorPlan = cachedPlan && validPlan(cachedPlan.plan, new Set(available.map((item) => item.name))) ? cachedPlan.plan : null;
      const priorSummary = cachedSummary && validSummary(cachedSummary.summary) ? cachedSummary.summary : null;
      const existingTemplate = priorPlan && cachedPlan?.templateId ? await getWorkoutTemplate(db, cachedPlan.templateId) : null;
      if (!active) return;
      setSignals(history); setCatalog(available); setSnapshot(JSON.stringify(history));
      setPlan(priorPlan); setPlanSnapshot(priorPlan ? cachedPlan!.snapshot : '');
      setSummary(priorSummary); setSummarySnapshot(priorSummary ? cachedSummary!.snapshot : '');
      setTemplateId(existingTemplate ? cachedPlan!.templateId : null);
      setReady(true); setError('');
    }).catch(() => { if (active) { setReady(true); setError('Nie udało się odczytać historii treningów.'); } });
    return () => { active = false; };
  }, [db]));

  const generate = async (kind: 'summary' | 'plan') => {
    if (!endpoint || loading || !signals.length || (kind === 'plan' && catalog.length < 4)) return;
    setLoading(kind); setError('');
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 25000);
    try {
      const response = await fetch(`${endpoint}/${kind}`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(kind === 'summary' ? { history: signals } : { history: signals, catalog: catalog.map((item) => item.name) }),
        signal: controller.signal,
      });
      if (!response.ok) throw new Error(responseError(response.status));
      const result: unknown = await response.json();
      if (kind === 'summary') {
        if (!validSummary(result)) throw new Error('Podsumowanie miało niepoprawny format. Spróbuj ponownie.');
        await saveCachedSummary(db, snapshot, result);
        setSummary(result); setSummarySnapshot(snapshot);
      } else {
        if (!validPlan(result, new Set(catalog.map((item) => item.name)))) throw new Error('Plan miał niepoprawny format. Spróbuj ponownie.');
        await saveCachedSuggestions(db, snapshot, result);
        setPlan(result); setTemplateId(null); setPlanSnapshot(snapshot);
      }
    } catch (cause) {
      setError(cause instanceof Error && cause.name === 'AbortError' ? 'Odpowiedź trwała za długo. Spróbuj ponownie.' : cause instanceof Error ? cause.message : 'Nie udało się przygotować odpowiedzi.');
    } finally { clearTimeout(timeout); setLoading(null); }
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

  return <Page>
    <Heading eyebrow="Twój trening" title="Sugestie AI" subtitle="Sprawdź ostatnie treningi lub przygotuj propozycję następnej sesji." />
    {!ready ? <ActivityIndicator color={c.accent} accessibilityLabel="Wczytywanie historii" /> : !signals.length ?
      <EmptyState title="Najpierw zapisz trening" body="Po zapisaniu treningu możesz poprosić AI o podsumowanie i plan kolejnej sesji." /> : <>
      {!endpoint ? <EmptyState title="AI czeka na połączenie" body="Aplikacja potrzebuje adresu usługi AI skonfigurowanego przy wydaniu." /> : <View style={{ gap: 12 }}>
        <Action label={loading === 'summary' ? 'Analizuję treningi…' : summary ? 'Odśwież podsumowanie' : 'Podsumuj 8 treningów'} onPress={() => { void generate('summary'); }} disabled={!!loading} />
        <Action label={loading === 'plan' ? 'Przygotowuję szablon…' : plan ? 'Zaproponuj nowy szablon' : 'Zaproponuj szablon'} secondary onPress={() => { void generate('plan'); }} disabled={!!loading || catalog.length < 4} />
      </View>}
      <Text style={{ color: c.muted, fontSize: 12, lineHeight: 18 }}>Po naciśnięciu przycisku AI otrzyma dane z maksymalnie 8 ostatnich treningów. Notatki i pomiary ciała nie są wysyłane.</Text>
      {loading ? <ActivityIndicator color={c.accent} accessibilityLabel={loading === 'summary' ? 'Trwa analiza treningów' : 'Trwa przygotowanie szablonu'} /> : null}
      {error ? <Card><Text style={{ color: c.danger }}>{error}</Text></Card> : null}
      {summary ? <Card>
        <SectionTitle title="Ostatnie 8 treningów" />
        {summarySnapshot !== snapshot ? <Text style={{ color: c.muted, fontSize: 12 }}>Historia zmieniła się od ostatniej analizy.</Text> : null}
        <Text style={{ color: c.text, lineHeight: 22 }}>{summary.overview}</Text>
        <Text style={{ color: c.accent, fontWeight: '700', marginTop: 8 }}>Co idzie dobrze</Text>
        {summary.strengths.map((item, index) => <Text key={`strength-${index}`} style={{ color: c.text, lineHeight: 22 }}>• {item}</Text>)}
        <Text style={{ color: c.accent, fontWeight: '700', marginTop: 8 }}>Na co zwrócić uwagę</Text>
        {summary.nextSteps.map((item, index) => <Text key={`step-${index}`} style={{ color: c.text, lineHeight: 22 }}>• {item}</Text>)}
      </Card> : null}
      {plan ? <View style={{ gap: 12 }}>
        <Card>
          <SectionTitle title={plan.template.name} />
          {planSnapshot !== snapshot ? <Text style={{ color: c.muted, fontSize: 12 }}>Historia zmieniła się od przygotowania tej propozycji.</Text> : null}
          {plan.template.exercises.map((item, index) => <Text key={item.name} style={{ color: c.text, lineHeight: 24 }}>{index + 1}. {item.name} · {item.sets} serie</Text>)}
          <Text style={{ color: c.muted, lineHeight: 21, marginTop: 12 }}>{plan.reason}</Text>
        </Card>
        <Action label={templateId ? 'Otwórz zapisany szablon' : savingTemplate ? 'Zapisywanie szablonu…' : 'Zapisz jako szablon'} secondary disabled={savingTemplate} onPress={() => templateId ? router.push(`/template-edit?id=${templateId}`) : void createTemplate()} />
      </View> : null}
    </>}
  </Page>;
}
