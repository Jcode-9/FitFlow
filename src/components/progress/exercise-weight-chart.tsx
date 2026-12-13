import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Pressable, Text, View, type GestureResponderEvent } from 'react-native';
import Svg, { Circle, Line, Polyline, Text as SvgText } from 'react-native-svg';
import { useAppPalette } from '@/theme/app-theme-provider';
import { weightScale } from '@/components/progress/chart-scale';

type WeightPoint = { id: number; performed_at: string; best: number };
type ChartPoint = { date: string; weight: number; x: number; y: number };
type TouchMode = 'none' | 'point' | 'swipe';
const RANGES = [3, 6, 12] as const;
const HEIGHT = 222;
const TOP = 30;
const BOTTOM = 183;
const LEFT = 43;
const RIGHT = 13;
const dateNumber = (date: string) => Date.UTC(Number(date.slice(0, 4)), Number(date.slice(5, 7)) - 1, Number(date.slice(8, 10)));
const dateKey = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
const formatDate = (date: string) => `${date.slice(8, 10)}.${date.slice(5, 7)}.${date.slice(0, 4)}`;
const formatWeight = (weight: number) => new Intl.NumberFormat('pl-PL', { maximumFractionDigits: 2 }).format(weight);

export function ExerciseWeightChart({ exerciseName, points, onInteractionChange }: { exerciseName: string; points: WeightPoint[]; onInteractionChange?: (interacting: boolean) => void }) {
  const c = useAppPalette();
  const [range, setRange] = useState<(typeof RANGES)[number]>(3);
  const [offset, setOffset] = useState(0);
  const [width, setWidth] = useState(300);
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const [reduceMotion, setReduceMotion] = useState(false);
  const holdTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const held = useRef(false);
  const interactionActive = useRef(false);
  const touchMode = useRef<TouchMode>('none');
  const touchStart = useRef({ x: 0, y: 0 });
  const touchStartLocalX = useRef(0);
  const [slide] = useState(() => new Animated.Value(0));
  const offsetRef = useRef(0);
  const transitionId = useRef(0);

  useEffect(() => () => {
    if (holdTimer.current) clearTimeout(holdTimer.current);
    if (interactionActive.current) onInteractionChange?.(false);
    slide.stopAnimation();
  }, [onInteractionChange, slide]);

  useEffect(() => {
    let active = true;
    void AccessibilityInfo.isReduceMotionEnabled().then((enabled) => { if (active) setReduceMotion(enabled); });
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduceMotion);
    return () => { active = false; subscription.remove(); };
  }, []);

  const chart = useMemo(() => {
    const now = new Date();
    const start = new Date(now.getFullYear(), now.getMonth() - (offset + 1) * range + 1, 1);
    const end = new Date(now.getFullYear(), now.getMonth() - offset * range + 1, 1);
    const startTime = dateNumber(dateKey(start));
    const endTime = dateNumber(dateKey(end));
    const daily = new Map<string, number>();
    let workoutCount = 0;
    for (const point of points) {
      const date = point.performed_at.slice(0, 10);
      const time = dateNumber(date);
      if (time >= startTime && time < endTime && Number.isFinite(point.best)) {
        workoutCount += 1;
        daily.set(date, Math.max(daily.get(date) ?? 0, point.best));
      }
    }
    const entries = [...daily].sort(([a], [b]) => a.localeCompare(b));
    const scale = entries.length ? weightScale(entries.map(([, weight]) => weight)) : null;
    const plotWidth = Math.max(1, width - LEFT - RIGHT);
    const plotted: ChartPoint[] = entries.map(([date, weight]) => ({
      date, weight,
      x: LEFT + ((dateNumber(date) - startTime) / (endTime - startTime)) * plotWidth,
      y: BOTTOM - ((weight - scale!.minimum) / (scale!.maximum - scale!.minimum)) * (BOTTOM - TOP),
    }));
    const monthStep = range === 3 ? 1 : range === 6 ? 2 : 3;
    const dateTicks = Array.from({ length: Math.ceil(range / monthStep) }, (_, index) => {
      const date = new Date(start.getFullYear(), start.getMonth() + index * monthStep, 1);
      return { label: `01.${String(date.getMonth() + 1).padStart(2, '0')}`, x: LEFT + ((dateNumber(dateKey(date)) - startTime) / (endTime - startTime)) * plotWidth };
    });
    const lastDay = new Date(end.getFullYear(), end.getMonth(), 0);
    const label = `${String(start.getMonth() + 1).padStart(2, '0')}.${start.getFullYear()} – ${String(lastDay.getMonth() + 1).padStart(2, '0')}.${lastDay.getFullYear()}`;
    return { plotted, scale, dateTicks, label, workoutCount };
  }, [offset, points, range, width]);

  const setInteraction = (active: boolean) => {
    if (interactionActive.current !== active) {
      interactionActive.current = active;
      onInteractionChange?.(active);
    }
  };
  const finishHold = () => {
    if (holdTimer.current) clearTimeout(holdTimer.current);
    holdTimer.current = null;
    setInteraction(false);
    held.current = false;
    touchMode.current = 'none';
    setActiveIndex(null);
  };
  const nearest = (x: number) => chart.plotted.reduce((best, point, index) => Math.abs(point.x - x) < Math.abs(chart.plotted[best].x - x) ? index : best, 0);
  const resetSlide = () => { if (reduceMotion) slide.setValue(0); else Animated.spring(slide, { toValue: 0, speed: 20, bounciness: 3, useNativeDriver: true }).start(); };
  const shift = (direction: number) => {
    finishHold();
    const target = Math.max(0, offsetRef.current + direction);
    if (target === offsetRef.current) { resetSlide(); return; }
    const id = ++transitionId.current;
    slide.stopAnimation();
    if (reduceMotion) { offsetRef.current = target; setOffset(target); slide.setValue(0); return; }
    const distance = Math.min(width * 0.42, 140);
    Animated.timing(slide, { toValue: direction * distance, duration: 135, easing: Easing.in(Easing.cubic), useNativeDriver: true }).start(({ finished }) => {
      if (!finished || id !== transitionId.current) return;
      offsetRef.current = target;
      setOffset(target);
      slide.setValue(-direction * distance);
      requestAnimationFrame(() => {
        if (id !== transitionId.current) return;
        Animated.timing(slide, { toValue: 0, duration: 230, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
      });
    });
  };
  const selectPeriod = (months: (typeof RANGES)[number]) => { finishHold(); transitionId.current += 1; slide.stopAnimation(); slide.setValue(0); offsetRef.current = 0; setRange(months); setOffset(0); };
  const rememberTouch = (event: GestureResponderEvent) => { touchStart.current = { x: event.nativeEvent.pageX, y: event.nativeEvent.pageY }; touchStartLocalX.current = event.nativeEvent.locationX; };
  const horizontalDistance = (event: GestureResponderEvent) => ({
    dx: event.nativeEvent.pageX - touchStart.current.x,
    dy: event.nativeEvent.pageY - touchStart.current.y,
  });
  const active = activeIndex === null ? null : chart.plotted[activeIndex];
  const plotOpacity = slide.interpolate({ inputRange: [-Math.max(width * 0.42, 1), 0, Math.max(width * 0.42, 1)], outputRange: [0.35, 1, 0.35], extrapolate: 'clamp' });

  return <View style={{ gap: 12 }}>
    <View style={{ flexDirection: 'row', gap: 7 }} accessibilityRole="radiogroup" accessibilityLabel="Zakres wykresu ciężaru">
      {RANGES.map((months) => <Pressable key={months} accessibilityRole="radio" accessibilityLabel={`${months} ${months === 3 ? 'miesiące' : 'miesięcy'}`} accessibilityState={{ checked: range === months }} onPress={() => selectPeriod(months)} style={{ flex: 1, alignItems: 'center', justifyContent: 'center', minHeight: 42, borderRadius: 12, backgroundColor: range === months ? c.accent : c.surfaceRaised }}><Text style={{ color: range === months ? c.background : c.text, fontWeight: '700' }}>{months === 12 ? '1 rok' : `${months} mies.`}</Text></Pressable>)}
    </View>
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
      <Pressable accessibilityRole="button" accessibilityLabel={`Poprzednie ${range} miesięcy`} onPress={() => shift(1)} style={{ minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 12, backgroundColor: c.surfaceRaised }}><Text style={{ color: c.text, fontSize: 24 }}>‹</Text></Pressable>
      <Text style={{ color: c.text, fontSize: 12, fontWeight: '600', textAlign: 'center', flex: 1 }} numberOfLines={1}>{chart.label}</Text>
      <Pressable accessibilityRole="button" accessibilityLabel={`Następne ${range} miesięcy`} accessibilityState={{ disabled: offset === 0 }} disabled={offset === 0} onPress={() => shift(-1)} style={{ minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 12, backgroundColor: c.surfaceRaised, opacity: offset === 0 ? 0.4 : 1 }}><Text style={{ color: c.text, fontSize: 24 }}>›</Text></Pressable>
    </View>
    <View style={{ overflow: 'hidden', minHeight: 48 + 12 + HEIGHT }}>
      <Animated.View style={{ gap: 12, opacity: plotOpacity, transform: [{ translateX: slide }] }}>
        <View style={{ minHeight: 48, justifyContent: 'center' }}>
          {active ? <View style={{ position: 'absolute', left: Math.max(0, Math.min(width - 116, active.x - 58)), width: 116, minHeight: 44, borderRadius: 10, backgroundColor: c.accent, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 5 }}><Text style={{ color: c.background, fontWeight: '800', fontSize: 13 }}>{formatWeight(active.weight)} kg</Text><Text style={{ color: c.background, fontSize: 10 }}>{formatDate(active.date)}</Text></View> : <Text style={{ color: c.muted, fontSize: 12, textAlign: 'center' }}>Przytrzymaj punkt: ciężar. Przesuń w prawo: starsze · w lewo: nowsze.</Text>}
        </View>
        <View onLayout={(event) => setWidth(event.nativeEvent.layout.width)} style={{ width: '100%', minHeight: HEIGHT }} accessible={chart.plotted.length > 0} accessibilityRole={chart.plotted.length ? 'adjustable' : undefined} accessibilityLabel={chart.plotted.length ? `Wykres ciężaru: ${exerciseName}. ${chart.label}. ${chart.workoutCount} treningów. ${active ? `${formatDate(active.date)}: ${formatWeight(active.weight)} kg` : 'Przytrzymaj punkt i przesuwaj palec, aby sprawdzić ciężar. Przesuń w prawo, aby zobaczyć starszy okres; w lewo, aby wrócić do nowszego.'}` : undefined} accessibilityActions={chart.plotted.length ? [{ name: 'increment', label: 'Następny punkt' }, { name: 'decrement', label: 'Poprzedni punkt' }] : undefined} onAccessibilityAction={(event) => { const delta = event.nativeEvent.actionName === 'increment' ? 1 : -1; setActiveIndex((value) => Math.min(chart.plotted.length - 1, Math.max(0, (value ?? (delta > 0 ? -1 : chart.plotted.length)) + delta))); }}>
      {chart.plotted.length && chart.scale ? <Svg width={width} height={HEIGHT}>
        {chart.scale.ticks.map((weight) => { const y = BOTTOM - ((weight - chart.scale!.minimum) / (chart.scale!.maximum - chart.scale!.minimum)) * (BOTTOM - TOP); return <Fragment key={weight}><Line x1={LEFT} y1={y} x2={width - RIGHT} y2={y} stroke={c.border} strokeWidth="1" /><SvgText x={LEFT - 7} y={y + 4} textAnchor="end" fill={c.muted} fontSize="10">{formatWeight(weight)}</SvgText></Fragment>; })}
        {chart.dateTicks.map((tick) => <SvgText key={tick.label} x={tick.x} y={HEIGHT - 8} textAnchor="middle" fill={c.muted} fontSize="10">{tick.label}</SvgText>)}
        <Polyline points={chart.plotted.map((point) => `${point.x},${point.y}`).join(' ')} fill="none" stroke={c.accent} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
        {chart.plotted.map((point) => <Circle key={point.date} cx={point.x} cy={point.y} r={active?.date === point.date ? 6 : 4} fill={c.accent} stroke={c.surface} strokeWidth="1.5" />)}
        {active ? <Line x1={active.x} y1={active.y} x2={active.x} y2={BOTTOM} stroke={c.accent} strokeWidth="1" strokeDasharray="4 4" /> : null}
      </Svg> : <View style={{ minHeight: HEIGHT, borderRadius: 14, backgroundColor: c.surfaceRaised, alignItems: 'center', justifyContent: 'center', padding: 18 }}><Text style={{ color: c.text, fontWeight: '700', textAlign: 'center' }}>Brak dostępnych danych</Text><Text style={{ color: c.muted, fontSize: 12, textAlign: 'center', marginTop: 5 }}>Przesuń wykres lub wybierz inny okres.</Text></View>}
      <View style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0 }} accessible={false}
        onTouchStart={rememberTouch}
        onStartShouldSetResponder={(event) => {
          rememberTouch(event);
          const onPoint = chart.plotted.some((point) => Math.abs(point.x - event.nativeEvent.locationX) <= 23 && Math.abs(point.y - event.nativeEvent.locationY) <= 25);
          touchMode.current = onPoint ? 'point' : 'none';
          return onPoint;
        }}
        onMoveShouldSetResponder={(event) => {
          const { dx, dy } = horizontalDistance(event);
          const horizontal = Math.abs(dx) > 18 && Math.abs(dx) > Math.abs(dy) * 1.5;
          if (horizontal) touchMode.current = 'swipe';
          return horizontal;
        }}
        onResponderGrant={() => {
          if (touchMode.current === 'swipe') { setInteraction(true); return; }
          if (touchMode.current !== 'point') return;
          const index = nearest(touchStartLocalX.current);
          holdTimer.current = setTimeout(() => { held.current = true; setInteraction(true); setActiveIndex(index); }, 250);
        }}
        onResponderMove={(event) => {
          const { dx, dy } = horizontalDistance(event);
          if (touchMode.current === 'swipe') { if (!reduceMotion) slide.setValue(Math.max(-width * 0.3, Math.min(width * 0.3, dx * 0.55))); return; }
          if (touchMode.current !== 'point') return;
          if (!held.current && Math.abs(dx) > 25 && Math.abs(dx) > Math.abs(dy) * 1.5) {
            if (holdTimer.current) clearTimeout(holdTimer.current);
            holdTimer.current = null;
            touchMode.current = 'swipe';
            setInteraction(true);
            if (!reduceMotion) slide.setValue(Math.max(-width * 0.3, Math.min(width * 0.3, dx * 0.55)));
          } else if (held.current) setActiveIndex(nearest(Math.max(0, Math.min(width, touchStartLocalX.current + dx))));
        }}
        onResponderRelease={(event) => {
          const wasSwipe = touchMode.current === 'swipe';
          const { dx, dy } = horizontalDistance(event);
          finishHold();
          if (wasSwipe && Math.abs(dx) >= Math.max(45, width * 0.16) && Math.abs(dx) > Math.abs(dy) * 1.5) shift(dx > 0 ? 1 : -1);
          else if (wasSwipe) resetSlide();
        }}
        onResponderTerminate={() => { finishHold(); resetSlide(); }}
        onResponderTerminationRequest={() => !held.current && touchMode.current !== 'swipe'}
      />
        </View>
      </Animated.View>
    </View>
    {chart.plotted.length ? <Text style={{ color: c.muted, fontSize: 12 }}>Treningów: {chart.workoutCount} · najwyższy ciężar: {formatWeight(Math.max(0, ...chart.plotted.map((point) => point.weight)))} kg. Każdy punkt pokazuje najwyższy ciężar z danego dnia.</Text> : null}
  </View>;
}
