import { forwardRef, useCallback, useMemo, type ComponentProps, type PropsWithChildren } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View, type TextInputProps } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import Animated, { type AnimatedRef } from 'react-native-reanimated';
import { darkPalette, lightPalette, type AppPalette } from '@/constants/app-theme';
import { useAppPalette, useAppTheme } from '@/theme/app-theme-provider';

function createSortableScrollView(scrollableRef: AnimatedRef<Animated.ScrollView>) {
  return forwardRef<Animated.ScrollView, ComponentProps<typeof Animated.ScrollView>>(function SortableScrollView(props, keyboardControllerRef) {
    const attachRefs = useCallback((scrollView: Animated.ScrollView | null) => {
      if (typeof keyboardControllerRef === 'function') keyboardControllerRef(scrollView);
      else if (keyboardControllerRef) (keyboardControllerRef as { current: Animated.ScrollView | null }).current = scrollView;
      scrollableRef(scrollView);
    }, [keyboardControllerRef]);

    return <Animated.ScrollView {...props} ref={attachRefs} />;
  });
}

export function Page({ children, scrollableRef, scrollEnabled = true }: PropsWithChildren<{ scrollableRef?: AnimatedRef<Animated.ScrollView>; scrollEnabled?: boolean }>) {
  const s = useStyles();
  const ScrollViewComponent = useMemo(() => scrollableRef ? createSortableScrollView(scrollableRef) : undefined, [scrollableRef]);

  return <SafeAreaView style={s.safe}><KeyboardAwareScrollView ScrollViewComponent={ScrollViewComponent} scrollEnabled={scrollEnabled} style={s.scroll} contentContainerStyle={s.page} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" bottomOffset={28} extraKeyboardSpace={32}>{children}</KeyboardAwareScrollView></SafeAreaView>;
}
export function Heading({ eyebrow, title, subtitle }: { eyebrow?: string; title: string; subtitle?: string }) { const s = useStyles(); return <View style={s.heading}>{eyebrow ? <Text style={s.eyebrow}>{eyebrow.toUpperCase()}</Text> : null}<Text accessibilityRole="header" style={s.title}>{title}</Text>{subtitle ? <Text style={s.subtitle}>{subtitle}</Text> : null}</View>; }
export function Card({ children, style }: PropsWithChildren<{ style?: object }>) { const s = useStyles(); return <View style={[s.card, style]}>{children}</View>; }
export function Action({ label, onPress, secondary, disabled }: { label: string; onPress: () => void; secondary?: boolean; disabled?: boolean }) { const s = useStyles(); return <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} disabled={disabled} style={({ pressed }) => [s.action, secondary && s.actionSecondary, disabled && s.disabled, pressed && !disabled && s.pressed]}><Text style={[s.actionText, secondary && s.actionTextSecondary]}>{label}</Text></Pressable>; }
export function Field({ label, style, ...props }: TextInputProps & { label: string }) { const s = useStyles(); const c = useAppPalette(); return <View style={style}><Text style={s.fieldLabel}>{label}</Text><TextInput placeholderTextColor={c.muted} accessibilityLabel={label} style={s.input} {...props} /></View>; }
export function SectionTitle({ title }: { title: string }) { const s = useStyles(); return <Text style={s.sectionTitle}>{title}</Text>; }
export function EmptyState({ title, body }: { title: string; body: string }) { const s = useStyles(); return <Card><Text style={s.emptyTitle}>{title}</Text><Text style={s.subtitle}>{body}</Text></Card>; }
const createStyles = (c: AppPalette) => StyleSheet.create({ safe: { flex: 1, backgroundColor: c.background }, scroll: { flex: 1 }, page: { padding: 22, paddingBottom: 40, gap: 20 }, heading: { gap: 6, paddingTop: 10 }, eyebrow: { color: c.accent, fontSize: 11, letterSpacing: 1.6, fontWeight: '800' }, title: { color: c.text, fontSize: 30, fontWeight: '800', letterSpacing: -0.6 }, subtitle: { color: c.muted, fontSize: 14, lineHeight: 21 }, card: { backgroundColor: c.surface, borderColor: c.border, borderWidth: 1, borderRadius: 20, padding: 18, gap: 10 }, action: { minHeight: 52, borderRadius: 15, paddingHorizontal: 18, justifyContent: 'center', alignItems: 'center', backgroundColor: c.accent }, actionSecondary: { backgroundColor: c.surfaceRaised, borderColor: c.border, borderWidth: 1 }, actionText: { color: c.background, fontSize: 15, fontWeight: '800' }, actionTextSecondary: { color: c.text }, disabled: { opacity: 0.45 }, pressed: { opacity: 0.8 }, fieldLabel: { color: c.muted, fontSize: 13, fontWeight: '600', marginBottom: 7 }, input: { minHeight: 48, borderRadius: 12, borderColor: c.border, borderWidth: 1, paddingHorizontal: 13, color: c.text, backgroundColor: c.surfaceRaised, fontSize: 16 }, sectionTitle: { color: c.text, fontSize: 18, fontWeight: '700' }, emptyTitle: { color: c.text, fontSize: 17, fontWeight: '700' } });
const darkStyles = createStyles(darkPalette);
const lightStyles = createStyles(lightPalette);
function useStyles() { return useAppTheme().mode === 'dark' ? darkStyles : lightStyles; }
