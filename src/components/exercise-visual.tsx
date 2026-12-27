import { useState } from 'react';
import { Image } from 'expo-image';
import * as Linking from 'expo-linking';
import { Modal, Pressable, Text, View, useWindowDimensions } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { GUIDE_ASSETS } from '@/data/exercise-guide-assets';
import { darkPalette } from '@/constants/app-theme';
import { useAppTheme } from '@/theme/app-theme-provider';

// A static thumbnail for lists where tapping the row selects the exercise.
export function ExercisePoster({ slug, size = 48 }: { slug: string | null | undefined; size?: number }) {
  const { mode, palette: c } = useAppTheme();
  const assets = slug ? GUIDE_ASSETS[slug] : undefined;
  const backgroundColor = mode === 'light' ? darkPalette.surface : c.surfaceRaised;
  return <View accessible={false} importantForAccessibility="no-hide-descendants"
    style={{ width: size, height: size, flexShrink: 0, borderRadius: 10, overflow: 'hidden', backgroundColor, alignItems: 'center', justifyContent: 'center' }}>
    {assets ? <Image source={assets.poster} contentFit="contain" recyclingKey={slug ?? undefined}
      style={{ width: size, height: size }} /> :
      <Svg width={size * 0.55} height={size * 0.55} viewBox="0 0 24 24" fill="none">
        <Path d="M7 5v14M4 8v8M17 5v14M20 8v8M7 12h10M2 12h2M20 12h2" stroke="#A8B5AC" strokeWidth={2} strokeLinecap="round" />
      </Svg>}
  </View>;
}

export function ExerciseVisual({ slug, name, size = 58 }: { slug: string | null | undefined; name: string; size?: number }) {
  const { mode, palette: c } = useAppTheme();
  const [open, setOpen] = useState(false);
  const [showCredits, setShowCredits] = useState(false);
  const { width, height } = useWindowDimensions();
  const assets = slug ? GUIDE_ASSETS[slug] : undefined;
  if (!assets) return null;
  const imageSize = Math.max(120, Math.min(width - 72, height - 220, 480));
  return <>
    <Pressable accessibilityRole="button" accessibilityLabel={`Pokaż animację ćwiczenia ${name}`} onPress={() => { setShowCredits(false); setOpen(true); }} style={{ width: size, height: size, borderRadius: 12, backgroundColor: mode === 'light' ? darkPalette.surface : c.surfaceRaised, overflow: 'hidden' }}>
      <Image source={assets.poster} contentFit="contain" style={{ width: size, height: size, backgroundColor: mode === 'light' ? darkPalette.surface : c.surfaceRaised }} accessibilityLabel={`Ilustracja ćwiczenia ${name}`} />
    </Pressable>
    {open && <Modal visible transparent animationType="fade" onRequestClose={() => setOpen(false)}>
      <View style={{ flex: 1, justifyContent: 'center', padding: 18, backgroundColor: '#000000D9' }}>
        <View style={{ padding: 16, borderRadius: 22, backgroundColor: c.surface, borderWidth: 1, borderColor: c.border, alignItems: 'center', gap: 12 }}>
          <View style={{ alignSelf: 'stretch', flexDirection: 'row', alignItems: 'center', gap: 12 }}><Text style={{ color: c.text, fontSize: 18, fontWeight: '700', flex: 1 }}>{name}</Text><Pressable accessibilityRole="button" accessibilityLabel={showCredits ? 'Wróć do animacji' : 'Informacje o ilustracji'} onPress={() => setShowCredits((value) => !value)} hitSlop={10} style={{ minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' }}><Text style={{ color: c.text, fontSize: 22 }}>ⓘ</Text></Pressable><Pressable accessibilityRole="button" accessibilityLabel="Zamknij animację" onPress={() => setOpen(false)} hitSlop={10} style={{ minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' }}><Text style={{ color: c.text, fontSize: 26 }}>×</Text></Pressable></View>
          {showCredits ? <View style={{ width: imageSize, minHeight: imageSize, justifyContent: 'center', gap: 14 }}>
            <Text style={{ color: c.text, fontSize: 17, fontWeight: '700' }}>O ilustracjach</Text>
            <Text style={{ color: c.muted, lineHeight: 22 }}>Ilustracje: Everkinetic i Bryl Lim. FitFlow połączył trzy klatki każdego ćwiczenia w animację i przygotował podglądy. Licencja: CC BY-SA 4.0.</Text>
            <Pressable accessibilityRole="link" onPress={() => { void Linking.openURL('https://github.com/bryllim/workout-guide/blob/main/ATTRIBUTION.md'); }}><Text style={{ color: c.accent }}>Autorzy i źródło ilustracji ↗</Text></Pressable>
            <Pressable accessibilityRole="link" onPress={() => { void Linking.openURL('https://creativecommons.org/licenses/by-sa/4.0/'); }}><Text style={{ color: c.accent }}>Warunki licencji ↗</Text></Pressable>
          </View> : <Image source={assets.animation} contentFit="contain" style={{ width: imageSize, height: imageSize, borderRadius: 12, backgroundColor: '#131A16' }} accessibilityLabel={`Animacja ćwiczenia ${name}`} />}
        </View>
      </View>
    </Modal>}
  </>;
}
