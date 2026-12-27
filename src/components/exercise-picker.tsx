import { router } from 'expo-router';
import { Pressable, Text } from 'react-native';
import type { Exercise } from '@/data/database';
import { useAppPalette } from '@/theme/app-theme-provider';

type PickerRequest = {
  onSelect: (exercise: Exercise) => void;
  excludedIds?: number[];
};

// Keep form state in the originating screen while the picker is on the stack.
let pendingRequest: PickerRequest | null = null;

export function openExercisePicker(request: PickerRequest) {
  pendingRequest = request;
  router.push('/exercise-picker');
}

export function getExercisePickerRequest() {
  return pendingRequest;
}

export function clearExercisePickerRequest(request: PickerRequest | null) {
  if (pendingRequest === request) pendingRequest = null;
}

export function normalizeExerciseSearch(value: string) {
  return value.toLocaleLowerCase('pl-PL').normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '').replace(/ł/g, 'l').trim();
}

export function ExercisePickerButton({ onPress, label = 'Wyszukaj ćwiczenie' }: { onPress: () => void; label?: string }) {
  const c = useAppPalette();
  return <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress}
    style={({ pressed }) => ({ minHeight: 50, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 14, gap: 8, borderRadius: 12, borderWidth: 1, borderColor: c.border, backgroundColor: c.surfaceRaised, opacity: pressed ? 0.75 : 1 })}>
    <Text style={{ color: c.muted, fontSize: 16, flex: 1 }}>{label}</Text>
    <Text accessible={false} style={{ color: c.accent, fontSize: 20 }}>›</Text>
  </Pressable>;
}

