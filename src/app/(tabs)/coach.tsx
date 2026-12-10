import { useCallback, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { ActivityIndicator, Text, View } from 'react-native';
import { Action, Card, EmptyState, Heading, Page, SectionTitle } from '@/components/ui/primitives';
import { useAppPalette } from '@/theme/app-theme-provider';
import { getCachedSuggestions, getTrainingSignals, saveCachedSuggestions, type Suggestion, type TrainingSignal } from '@/data/coach';

const endpoint = (process.env.EXPO_PUBLIC_AI_API_URL ?? 'https://fitflow-ai-demo.fitflow-ai-api.workers.dev').replace(/\/$/, '');
const validSuggestions = (value: unknown): value is Suggestion[] => Array.isArray(value) && value.length > 0 && value.length <= 3 && value.every((item) =>
  item && typeof item.title === 'string' && typeof item.reason === 'string' && typeof item.action === 'string' &&
  item.title.length <= 80 && item.reason.length <= 350 && item.action.length <= 220);

export default function CoachScreen() {
  const c = useAppPalette();
  const db = useSQLiteContext();
  const [signals, setSignals] = useState<TrainingSignal[]>([]);
  const [snapshot, setSnapshot] = useState('');
  const [savedSnapshot, setSavedSnapshot] = useState('');
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
  const [generatedAt, setGeneratedAt] = useState('');
  const [consented, setConsented] = useState(false);
  const [loading, setLoading] = useState(false);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState('');

  useFocusEffect(useCallback(() => {
    let active = true;
    Promise.all([getTrainingSignals(db), getCachedSuggestions(db)]).then(([history, cached]) => {
      if (!active) return;
      setSignals(history); setSnapshot(JSON.stringify(history));
      setSuggestions(cached?.suggestions ?? []); setSavedSnapshot(cached?.snapshot ?? '');
      setGeneratedAt(cached?.generatedAt ?? ''); setReady(true); setError('');
    }).catch(() => { if (active) { setReady(true); setError('Nie udało się odczytać historii treningów.'); } });
    return () => { active = false; };
  }, [db]));

  const generate = async () => {
    if (!endpoint || loading || !signals.length) return;
    setLoading(true); setError('');
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 25000);
    try {
      const response = await fetch(`${endpoint}/suggest`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ history: signals }), signal: controller.signal,
      });
      if (response.status === 429) throw new Error('Limit sugestii został osiągnięty. Spróbuj później.');
      if (!response.ok) throw new Error('Usługa AI jest teraz niedostępna. Spróbuj później.');
      const result: unknown = await response.json();
      const cards = (result as { suggestions?: unknown })?.suggestions;
      if (!validSuggestions(cards)) throw new Error('Sugestia miała niepoprawny format. Spróbuj ponownie.');
      await saveCachedSuggestions(db, snapshot, cards);
      setSuggestions(cards); setSavedSnapshot(snapshot); setGeneratedAt(new Date().toISOString());
    } catch (cause) {
      setError(cause instanceof Error && cause.name === 'AbortError' ? 'Odpowiedź trwała za długo. Spróbuj ponownie.' : cause instanceof Error ? cause.message : 'Nie udało się przygotować sugestii.');
    } finally { clearTimeout(timeout); setLoading(false); }
  };

  const isStale = Boolean(suggestions.length && savedSnapshot !== snapshot);
  return <Page>
    <Heading eyebrow="Twój trening" title="Sugestie AI" subtitle="Krótkie pomysły na następny trening na podstawie zapisanych serii. Ty decydujesz, co wykorzystać." />
    {!ready ? <ActivityIndicator color={c.accent} accessibilityLabel="Wczytywanie historii" /> : !signals.length ?
      <EmptyState title="Najpierw zapisz trening" body="Po zapisaniu serii pojawią się tu sugestie oparte na Twojej historii." /> : <>
      <Card><SectionTitle title="Co analizujemy" /><Text style={{ color: c.muted, lineHeight: 21 }}>Ostatnie 8 treningów: ćwiczenia, daty, liczba serii, najwyższy ciężar i liczba powtórzeń. Nie wysyłamy notatek ani pomiarów ciała.</Text><Text style={{ color: c.muted, lineHeight: 21 }}>Dane opuszczą telefon dopiero po naciśnięciu przycisku. Sugestie nie zmieniają planu ani zapisanych treningów.</Text></Card>
      {!endpoint ? <EmptyState title="AI czeka na połączenie" body="Aby uruchomić sugestie na telefonie, aplikacja musi mieć adres bezpiecznego pośrednika API skonfigurowany przy wydaniu." /> : !consented ?
        <Action label="Rozumiem — włącz sugestie" onPress={() => setConsented(true)} /> :
        <Action label={loading ? 'Przygotowuję sugestie…' : suggestions.length ? 'Wygeneruj ponownie' : 'Wygeneruj sugestie'} onPress={() => { void generate(); }} disabled={loading} />}
      {loading ? <ActivityIndicator color={c.accent} accessibilityLabel="Trwa przygotowanie sugestii" /> : null}
      {error ? <Card><Text style={{ color: c.danger }}>{error}</Text></Card> : null}
      {suggestions.length ? <View style={{ gap: 12 }}>
        <View><SectionTitle title="Na kolejny trening" /><Text style={{ color: c.muted, fontSize: 12 }}>{isStale ? 'Od ostatniej analizy zmieniła się historia. Możesz wygenerować nowe sugestie.' : `Zapisano ${new Intl.DateTimeFormat('pl-PL', { dateStyle: 'medium' }).format(new Date(generatedAt))}`}</Text></View>
        {suggestions.map((item, index) => <Card key={`${index}-${item.title}`}><Text style={{ color: c.accent, fontSize: 12, fontWeight: '800' }}>POMYSŁ {index + 1}</Text><Text style={{ color: c.text, fontSize: 18, fontWeight: '700' }}>{item.title}</Text><Text style={{ color: c.muted, lineHeight: 21 }}>{item.reason}</Text><Text style={{ color: c.text, lineHeight: 21, fontWeight: '600' }}>{item.action}</Text></Card>)}
        <Text style={{ color: c.muted, fontSize: 12, lineHeight: 18 }}>To wskazówki treningowe, nie ocena zdrowia. Jeśli coś boli, przerwij ćwiczenie i porozmawiaj z trenerem lub specjalistą.</Text>
      </View> : null}
    </>}
  </Page>;
}
