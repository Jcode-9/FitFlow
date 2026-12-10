import { useCallback, useState } from 'react';
import { Alert, Text, TextInput, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { Action, Card, SectionTitle } from '@/components/ui/primitives';
import { MeasurementIllustration } from './measurement-illustration';
import { getLatestBodyMeasurements, saveBodyMeasurements, type BodyMeasurement, type MeasurementArea } from '@/data/database';
import { useAppPalette } from '@/theme/app-theme-provider';

const areas: { key: MeasurementArea; label: string }[] = [
  { key: 'chest', label: 'Klatka piersiowa' }, { key: 'biceps', label: 'Biceps' },
  { key: 'forearm', label: 'Przedramię' }, { key: 'waist', label: 'Brzuch' },
  { key: 'glutes', label: 'Pośladki' }, { key: 'thigh', label: 'Udo' }, { key: 'calf', label: 'Łydka' },
];
const dateLabel = (value: string) => new Intl.DateTimeFormat('pl-PL', { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(value));

export function MeasurementSection() {
  const c = useAppPalette();
  const db = useSQLiteContext();
  const [latest, setLatest] = useState<Partial<Record<MeasurementArea, BodyMeasurement>>>({});
  const [values, setValues] = useState<Partial<Record<MeasurementArea, string>>>({});
  const [saving, setSaving] = useState<MeasurementArea | null>(null);

  useFocusEffect(useCallback(() => { let active = true; getLatestBodyMeasurements(db).then((measurements) => {
    if (!active) return;
    const byArea = Object.fromEntries(measurements.map((measurement) => [measurement.area, measurement])) as Partial<Record<MeasurementArea, BodyMeasurement>>;
    setLatest(byArea);
    setValues(Object.fromEntries(areas.map(({ key }) => [key, byArea[key] ? String(byArea[key]?.value_cm) : ''])));
  }).catch(() => Alert.alert('Błąd', 'Nie udało się wczytać pomiarów.')); return () => { active = false; }; }, [db]));

  const save = async (area: MeasurementArea) => {
    const raw = values[area]?.replace(',', '.').trim() ?? '';
    const value = Number(raw);
    if (!raw || !Number.isFinite(value) || value <= 0 || value > 300) return Alert.alert('Sprawdź pomiar', 'Wpisz obwód większy od 0 i mniejszy niż 300 cm.');
    setSaving(area);
    try {
      await saveBodyMeasurements(db, [{ area, value_cm: value }]);
      const measuredAt = new Date().toISOString();
      setLatest((current) => ({ ...current, [area]: { area, value_cm: value, measured_at: measuredAt } }));
      setValues((current) => ({ ...current, [area]: String(value) }));
    }
    catch { Alert.alert('Nie zapisano pomiaru', 'Spróbuj ponownie.'); }
    finally { setSaving(null); }
  };

  return <View style={{ gap: 12 }}>
    <View><SectionTitle title="Pomiary" /><Text style={{ color: c.muted, fontSize: 13, marginTop: 3 }}>Mierz obwody ciała i zapisuj zmiany w czasie. Wartości podawaj w centymetrach.</Text></View>
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
      {areas.map(({ key, label }) => <Card key={key} style={{ width: '48%', flexGrow: 0, flexShrink: 0, padding: 12, gap: 8 }}>
        <Text accessibilityRole="header" style={{ color: c.text, fontWeight: '700', fontSize: 14, minHeight: 36, textAlignVertical: 'center' }}>{label}</Text>
        <View style={{ alignItems: 'center' }}><MeasurementIllustration area={key} label={label} /></View>
        {latest[key] ? <Text style={{ color: c.muted, fontSize: 11 }}>Ostatnio: {latest[key].value_cm} cm · {dateLabel(latest[key].measured_at)}</Text> : <Text style={{ color: c.muted, fontSize: 11 }}>Brak pomiaru</Text>}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <TextInput accessibilityLabel={`${label}, obwód w centymetrach`} value={values[key] ?? ''} onChangeText={(value) => setValues((current) => ({ ...current, [key]: value }))} placeholder="0" placeholderTextColor={c.muted} keyboardType="decimal-pad" returnKeyType="done" selectTextOnFocus style={{ minWidth: 0, flex: 1, minHeight: 44, borderRadius: 10, borderWidth: 1, borderColor: c.border, paddingHorizontal: 10, color: c.text, backgroundColor: c.surfaceRaised, fontSize: 16 }} />
          <Text style={{ color: c.muted, fontSize: 12 }}>cm</Text>
        </View>
        <Action label={saving === key ? 'Zapisuję…' : 'Zapisz'} secondary disabled={saving !== null} onPress={() => { void save(key); }} />
      </Card>)}
    </View>
  </View>;
}
