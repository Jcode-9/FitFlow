import { Fragment, memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, PanResponder, Pressable, Text, View, type GestureResponderEvent } from 'react-native';
import Svg, { Circle, Line, Polyline, Text as SvgText } from 'react-native-svg';
import { weightScale } from '@/components/progress/chart-scale';
import { useAppPalette } from '@/theme/app-theme-provider';

type WeightPoint = { id: number; performed_at: string; best: number };
type ChartPoint = { date: string; weight: number; x: number; y: number };
type Range = 3 | 6 | 12;
type Chart = ReturnType<typeof buildChart>;
const RANGES: Range[] = [3, 6, 12];
const HEIGHT = 222;
const TOP = 30;
const BOTTOM = 183;
const LEFT = 43;
const RIGHT = 13;
const dateNumber = (date: string) => Date.UTC(Number(date.slice(0, 4)), Number(date.slice(5, 7)) - 1, Number(date.slice(8, 10)));
const dateKey = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
const formatDate = (date: string) => `${date.slice(8, 10)}.${date.slice(5, 7)}.${date.slice(0, 4)}`;
const formatWeight = (weight: number) => new Intl.NumberFormat('pl-PL', { maximumFractionDigits: 2 }).format(weight);

function buildChart(points: WeightPoint[], range: Range, offset: number, width: number) {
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
}

const WeightChartPage = memo(function WeightChartPage({ chart, width, exerciseName, interactive, onHoldChange }: { chart: Chart; width: number; exerciseName: string; interactive: boolean; onHoldChange: (held: boolean) => void }) {
  const c = useAppPalette();
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const holdTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const held = useRef(false);
  const touchStart = useRef({ pageX: 0, localX: 0 });
  const finishHold = () => {
    if (holdTimer.current) clearTimeout(holdTimer.current);
    holdTimer.current = null;
    if (held.current) onHoldChange(false);
    held.current = false;
    setActiveIndex(null);
  };
  useEffect(() => () => {
    if (holdTimer.current) clearTimeout(holdTimer.current);
    if (held.current) onHoldChange(false);
  }, [onHoldChange]);

  const nearest = (x: number) => chart.plotted.reduce((best, point, index) => Math.abs(point.x - x) < Math.abs(chart.plotted[best].x - x) ? index : best, 0);
  const active = activeIndex === null ? null : chart.plotted[activeIndex];

  return <View style={{ width, gap: 12 }} importantForAccessibility={interactive ? 'auto' : 'no-hide-descendants'}>
    <View style={{ minHeight: 48, justifyContent: 'center' }}>
      {active ? <View style={{ position: 'absolute', left: Math.max(0, Math.min(width - 116, active.x - 58)), width: 116, minHeight: 44, borderRadius: 10, backgroundColor: c.accent, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 5 }}><Text style={{ color: c.background, fontWeight: '800', fontSize: 13 }}>{formatWeight(active.weight)} kg</Text><Text style={{ color: c.background, fontSize: 10 }}>{formatDate(active.date)}</Text></View> : <Text style={{ color: c.muted, fontSize: 12, textAlign: 'center' }}>Przytrzymaj punkt: ciężar. Przesuń w prawo: starsze · w lewo: nowsze.</Text>}
    </View>
    <View style={{ width, height: HEIGHT }} accessible={interactive && chart.plotted.length > 0} accessibilityRole={interactive && chart.plotted.length ? 'adjustable' : undefined} accessibilityLabel={interactive && chart.plotted.length ? `Wykres ciężaru: ${exerciseName}. ${chart.label}. ${chart.workoutCount} treningów. ${active ? `${formatDate(active.date)}: ${formatWeight(active.weight)} kg` : 'Przytrzymaj punkt i przesuwaj palcem, aby sprawdzić ciężar. Przesuń w prawo, aby zobaczyć starszy okres; w lewo, aby wrócić do nowszego.'}` : undefined} accessibilityActions={interactive && chart.plotted.length ? [{ name: 'increment', label: 'Następny punkt' }, { name: 'decrement', label: 'Poprzedni punkt' }] : undefined} onAccessibilityAction={(event) => { const delta = event.nativeEvent.actionName === 'increment' ? 1 : -1; setActiveIndex((value) => Math.min(chart.plotted.length - 1, Math.max(0, (value ?? (delta > 0 ? -1 : chart.plotted.length)) + delta))); }}>
      {chart.plotted.length && chart.scale ? <Svg width={width} height={HEIGHT}>
        {chart.scale.ticks.map((weight) => { const y = BOTTOM - ((weight - chart.scale!.minimum) / (chart.scale!.maximum - chart.scale!.minimum)) * (BOTTOM - TOP); return <Fragment key={weight}><Line x1={LEFT} y1={y} x2={width - RIGHT} y2={y} stroke={c.border} strokeWidth="1" /><SvgText x={LEFT - 7} y={y + 4} textAnchor="end" fill={c.muted} fontSize="10">{formatWeight(weight)}</SvgText></Fragment>; })}
        {chart.dateTicks.map((tick) => <SvgText key={tick.label} x={tick.x} y={HEIGHT - 8} textAnchor="middle" fill={c.muted} fontSize="10">{tick.label}</SvgText>)}
        <Polyline points={chart.plotted.map((point) => `${point.x},${point.y}`).join(' ')} fill="none" stroke={c.accent} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
        {chart.plotted.map((point) => <Circle key={point.date} cx={point.x} cy={point.y} r={active?.date === point.date ? 6 : 4} fill={c.accent} stroke={c.surface} strokeWidth="1.5" />)}
        {active ? <Line x1={active.x} y1={active.y} x2={active.x} y2={BOTTOM} stroke={c.accent} strokeWidth="1" strokeDasharray="4 4" /> : null}
      </Svg> : <View style={{ height: HEIGHT, borderRadius: 14, backgroundColor: c.surfaceRaised, alignItems: 'center', justifyContent: 'center', padding: 18 }}><Text style={{ color: c.text, fontWeight: '700', textAlign: 'center' }}>Brak dostępnych danych</Text><Text style={{ color: c.muted, fontSize: 12, textAlign: 'center', marginTop: 5 }}>Przesuń wykres lub wybierz inny okres.</Text></View>}
      {interactive && chart.plotted.length > 0 ? <View style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0 }} accessible={false}
        onStartShouldSetResponder={(event: GestureResponderEvent) => {
          const x = event.nativeEvent.locationX;
          const y = event.nativeEvent.locationY;
          const onPoint = chart.plotted.some((point) => Math.abs(point.x - x) <= 23 && Math.abs(point.y - y) <= 25);
          if (onPoint) touchStart.current = { pageX: event.nativeEvent.pageX, localX: x };
          return onPoint;
        }}
        onResponderGrant={() => {
          const index = nearest(touchStart.current.localX);
          holdTimer.current = setTimeout(() => { held.current = true; onHoldChange(true); setActiveIndex(index); }, 250);
        }}
        onResponderMove={(event) => {
          const dx = event.nativeEvent.pageX - touchStart.current.pageX;
          if (held.current) setActiveIndex(nearest(Math.max(0, Math.min(width, touchStart.current.localX + dx))));
          else if (Math.abs(dx) > 10 && holdTimer.current) { clearTimeout(holdTimer.current); holdTimer.current = null; }
        }}
        onResponderRelease={finishHold}
        onResponderTerminate={finishHold}
        onResponderTerminationRequest={() => !held.current}
      /> : null}
    </View>
  </View>;
});

export function ExerciseWeightChart({ exerciseName, points, onInteractionChange }: { exerciseName: string; points: WeightPoint[]; onInteractionChange?: (interacting: boolean) => void }) {
  const c = useAppPalette();
  const [range, setRange] = useState<Range>(3);
  const [offset, setOffset] = useState(0);
  const [width, setWidth] = useState(0);
  const [reduceMotion, setReduceMotion] = useState(false);
  const [slide] = useState(() => new Animated.Value(0));
  const offsetRef = useRef(0);
  const gesture = useRef({ offset: 0, width: 0 });
  const slidePosition = useRef(0);
  const animating = useRef(false);
  const holding = useRef(false);
  const interactionActive = useRef(false);

  useEffect(() => {
    let active = true;
    void AccessibilityInfo.isReduceMotionEnabled().then((enabled) => { if (active) setReduceMotion(enabled); });
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduceMotion);
    return () => { active = false; subscription.remove(); };
  }, []);
  useEffect(() => () => { if (interactionActive.current) onInteractionChange?.(false); }, [onInteractionChange]);
  const setInteraction = useCallback((active: boolean) => {
    if (interactionActive.current !== active) {
      interactionActive.current = active;
      onInteractionChange?.(active);
    }
  }, [onInteractionChange]);
  const onHoldChange = useCallback((isHeld: boolean) => { holding.current = isHeld; setInteraction(isHeld); }, [setInteraction]);

  const maxOffset = useMemo(() => {
    const now = new Date();
    const first = points.reduce<string | null>((earliest, point) => !earliest || point.performed_at < earliest ? point.performed_at : earliest, null);
    const months = first ? (now.getFullYear() - Number(first.slice(0, 4))) * 12 + now.getMonth() - (Number(first.slice(5, 7)) - 1) : 0;
    return Math.max(100, Math.ceil(months / range) + 2);
  }, [points, range]);
  const chart = useMemo(() => buildChart(points, range, offset, Math.max(width, 1)), [points, range, offset, width]);

  useLayoutEffect(() => {
    offsetRef.current = offset;
    slide.setValue(0);
    slidePosition.current = 0;
    animating.current = false;
  }, [offset, range, width, slide]);

  const settle = useCallback((direction: number, start = offsetRef.current) => {
    if (animating.current) return;
    const target = Math.max(0, Math.min(maxOffset, start + direction));
    const distance = target === start ? 0 : (target > start ? width : -width);
    animating.current = true;
    const complete = () => {
      if (target !== start) { offsetRef.current = target; setOffset(target); }
      else { slide.setValue(0); slidePosition.current = 0; animating.current = false; }
      setInteraction(false);
    };
    if (reduceMotion || !width) { complete(); return; }
    const remaining = Math.min(1, Math.abs(distance - slidePosition.current) / width);
    Animated.timing(slide, { toValue: distance, duration: Math.round(100 + 150 * remaining), easing: Easing.out(Easing.cubic), useNativeDriver: true }).start(({ finished }) => { if (finished) complete(); else { animating.current = false; setInteraction(false); } });
  }, [maxOffset, reduceMotion, setInteraction, slide, width]);
  // The responder callbacks read refs only when a touch event occurs.
  // eslint-disable-next-line react-hooks/refs
  const pan = useMemo(() => PanResponder.create({
    onMoveShouldSetPanResponder: (_, state) => !animating.current && !holding.current && Math.abs(state.dx) > 4 && Math.abs(state.dx) > Math.abs(state.dy) * 1.25,
    onPanResponderGrant: () => { gesture.current = { offset: offsetRef.current, width }; setInteraction(true); },
    onPanResponderMove: (_, state) => {
      const { offset: start, width: size } = gesture.current;
      const min = start > 0 ? -size : 0;
      const max = start < maxOffset ? size : 0;
      slidePosition.current = Math.max(min, Math.min(max, state.dx));
      slide.setValue(slidePosition.current);
    },
    onPanResponderRelease: (_, state) => {
      const threshold = Math.min(20, gesture.current.width * 0.07);
      settle(Math.abs(state.dx) >= threshold ? (state.dx > 0 ? 1 : -1) : 0, gesture.current.offset);
    },
    onPanResponderTerminate: () => settle(0, gesture.current.offset),
    onPanResponderTerminationRequest: () => false,
  }), [maxOffset, setInteraction, settle, slide, width]);

  return <View style={{ gap: 12 }}>
    <View style={{ flexDirection: 'row', gap: 7 }} accessibilityRole="radiogroup" accessibilityLabel="Zakres wykresu ciężaru">
      {RANGES.map((months) => <Pressable key={months} accessibilityRole="radio" accessibilityLabel={`${months} ${months === 3 ? 'miesiące' : 'miesięcy'}`} accessibilityState={{ checked: range === months }} onPress={() => { if (animating.current) return; setInteraction(false); offsetRef.current = 0; setOffset(0); setRange(months); }} style={{ flex: 1, alignItems: 'center', justifyContent: 'center', minHeight: 42, borderRadius: 12, backgroundColor: range === months ? c.accent : c.surfaceRaised }}><Text style={{ color: range === months ? c.background : c.text, fontWeight: '700' }}>{months === 12 ? '1 rok' : `${months} mies.`}</Text></Pressable>)}
    </View>
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
      <Pressable accessibilityRole="button" accessibilityLabel={`Poprzednie ${range} miesięcy`} disabled={offset >= maxOffset} onPress={() => settle(1)} style={{ minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 12, backgroundColor: c.surfaceRaised }}><Text style={{ color: c.text, fontSize: 24 }}>‹</Text></Pressable>
      <Text style={{ color: c.text, fontSize: 12, fontWeight: '600', textAlign: 'center', flex: 1 }} numberOfLines={1}>{chart.label}</Text>
      <Pressable accessibilityRole="button" accessibilityLabel={`Następne ${range} miesięcy`} accessibilityState={{ disabled: offset === 0 }} disabled={offset === 0} onPress={() => settle(-1)} style={{ minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 12, backgroundColor: c.surfaceRaised, opacity: offset === 0 ? 0.4 : 1 }}><Text style={{ color: c.text, fontSize: 24 }}>›</Text></Pressable>
    </View>
    <View onLayout={(event) => setWidth(event.nativeEvent.layout.width)} style={{ width: '100%', height: 48 + 12 + HEIGHT, overflow: 'hidden' }} {...pan.panHandlers}>
      {width > 0 ? <Animated.View style={{ width, height: 48 + 12 + HEIGHT, transform: [{ translateX: slide }] }}>
        {[-1, 0, 1].map((delta) => {
          const item = offset + delta;
          if (item < 0 || item > maxOffset) return null;
          return <View key={item} style={{ position: 'absolute', left: -delta * width, top: 0, width, height: 48 + 12 + HEIGHT }}>
            <WeightChartPage chart={buildChart(points, range, item, width)} width={width} exerciseName={exerciseName} interactive={delta === 0} onHoldChange={onHoldChange} />
          </View>;
        })}
      </Animated.View> : null}
    </View>
  </View>;
}
