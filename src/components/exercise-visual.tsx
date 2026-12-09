import { useState } from 'react';
import { Image } from 'expo-image';
import { Modal, Pressable, Text, View, useWindowDimensions } from 'react-native';
import { GUIDE_ASSETS } from '@/data/exercise-guide-assets';
import { palette as c } from '@/constants/app-theme';

export function ExerciseVisual({ slug, name, size = 58 }: { slug: string | null | undefined; name: string; size?: number }) {
  const [open, setOpen] = useState(false);
  const { width, height } = useWindowDimensions();
  const assets = slug ? GUIDE_ASSETS[slug] : undefined;
  if (!assets) return null;
  const imageSize = Math.max(120, Math.min(width - 72, height - 220, 480));
  return <>
    <Pressable accessibilityRole="button" accessibilityLabel={`Pokaż animację ćwiczenia ${name}`} onPress={() => setOpen(true)} style={{ width: size, height: size, borderRadius: 12, backgroundColor: c.surfaceRaised, overflow: 'hidden' }}>
      <Image source={assets.poster} contentFit="contain" style={{ width: size, height: size }} accessibilityLabel={`Ilustracja ćwiczenia ${name}`} />
    </Pressable>
    {open && <Modal visible transparent animationType="fade" onRequestClose={() => setOpen(false)}>
      <View style={{ flex: 1, justifyContent: 'center', padding: 18, backgroundColor: '#000000D9' }}>
        <View style={{ padding: 16, borderRadius: 22, backgroundColor: c.surface, borderWidth: 1, borderColor: c.border, alignItems: 'center', gap: 12 }}>
          <View style={{ alignSelf: 'stretch', flexDirection: 'row', alignItems: 'center', gap: 12 }}><Text style={{ color: c.text, fontSize: 18, fontWeight: '700', flex: 1 }}>{name}</Text><Pressable accessibilityRole="button" accessibilityLabel="Zamknij animację" onPress={() => setOpen(false)} hitSlop={10} style={{ minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' }}><Text style={{ color: c.text, fontSize: 26 }}>×</Text></Pressable></View>
          <Image source={assets.animation} contentFit="contain" style={{ width: imageSize, height: imageSize }} accessibilityLabel={`Animacja ćwiczenia ${name}`} />
          <Text style={{ color: c.muted, fontSize: 11, textAlign: 'center' }}>Ilustracje: Everkinetic i Bryl Lim · CC BY-SA 4.0</Text>
        </View>
      </View>
    </Modal>}
  </>;
}
