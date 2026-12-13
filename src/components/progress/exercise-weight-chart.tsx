import { Fragment, useMemo, useRef, useState } from 'react';
import { Pressable, Text, View, type GestureResponderEvent } from 'react-native';
import Svg, { Circle, Line, Polyline, Rect, Text as SvgText } from 'react-native-svg';
import { useAppPalette } from '@/theme/app-theme-provider';

type WeightPoint = { id: number; performed_at: string; best: number };
type ChartPoint = { date: string; weight: number; x: number; y: number };
const RANGES = [3, 6, 12] as const;
const HEIGHT = 252;
const TOP = 57;
const BOTTOM = 205;
const LEFT = 43;
const RIGHT = 13;
const dateNumber = (date: string) => Date.UTC(Number(date.slice(0, 4)), Number(date.slice(5, 7)) - 1, Number(date.slice(8, 10)));
const dateKey = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
const formatDate = (date: string) => `${date.slice(8, 10)}.${date.slice(5, 7)}.${date.slice(0, 4)}`;
const formatWeight = (weight: number) => new Intl.NumberFormat('pl-PL', { maximumFractionDigits: 2 }).format(weight);

export function ExerciseWeightChart({ exerciseName, points }: { exerciseName: string; points: WeightPoint[] }) {
  const c = useAppPalette();
  const [range, setRange] = useState<(typeof RANGES)[number]>(3);
  const [offset, setOffset] = useState(0);
  const [width, setWidth] = useState(300);
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const held = useRef(false);
  const holdTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const chart = useMemo(() => {
    const now = new Date();
    const start = new Date(now.getFullYear(), now.getMonth() - (offset + 1) * range + 1, 1);
    const end = new Date(now.getFullYear(), now.getMonth() - offset * range + 1, 1);
    const startTime = dateNumber(dateKey(start));
    const endTime = dateNumber(dateKey(end));
    const daily = new Map<string, number>();
    for (const point of points) {
      const date = point.performed_at.slice(0, 10);
      const time = dateNumber(date);
      if (time >= startTime && time < endTime && Number.isFinite(point.best)) {
        daily.set(date, Math.max(daily.get(date) ?? 0, point.best));
      }
    }
    const entries = [...daily].sort(([a], [b]) => a.localeCompare(b));
    const highest = Math.max(1, ...entries.map(([, weight]) => weight));
    const ceiling = Math.ceil(highest / 10) * 10;
    const plotWidth = Math.max(1, width - LEFT - RIGHT);
    const plotted: ChartPoint[] = entries.map(([date, weight]) => ({
      date, weight,
      x: LEFT + ((dateNumber(date) - startTime) / (endTime - startTime)) * plotWidth,
      y: BOTTOM - (weight / ceiling) * (BOTTOM - TOP),
    }));
    const monthStep = range === 3 ? 1 : range === 6 ? 2 : 3;
    const ticks = Array.from({ length: Math.ceil(range / monthStep) }, (_, index) => {
      const date = new Date(start.getFullYear(), start.getMonth() + index * monthStep, 1);
      return { label: `${String(date.getDate()).padStart(2, '0')}.${String(date.getMonth() + 1).padStart(2, '0')}`, x: LEFT + ((dateNumber(dateKey(date)) - startTime) / (endTime - startTime)) * plotWidth };
    });
    const lastDay = new Date(end.getFullYear(), end.getMonth(), 0);
    const label = `${String(start.getMonth() + 1).padStart(2, '0')}.${start.getFullYear()} – ${String(lastDay.getMonth() + 1).padStart(2, '0')}.${lastDay.getFullYear()}`;
    return { plotted, ceiling, ticks, label, workoutCount: points.filter((point) => { const time = dateNumber(point.performed_at.slice(0, 10)); return time >= startTime && time < endTime; }).length };
  }, [offset, points, range, width]);

  const finishHold = () => { if (holdTimer.current) clearTimeout(holdTimer.current); holdTimer.current = null; held.current = false; setActiveIndex(null); };
  const nearest = (x: number) => chart.plotted.reduce((best, point, index) => Math.abs(point.x - x) < Math.abs(chart.plotted[best].x - x) ? index : best, 0);
  const startHold = (event: GestureResponderEvent) => {
    const x = event.nativeEvent.locationX;
    const index = nearest(x);
    holdTimer.current = setTimeout(() => { held.current = true; setActiveIndex(index); }, 250);
  };
  const moveHold = (event: GestureResponderEvent) => { if (held.current) setActiveIndex(nearest(event.nativeEvent.locationX)); };
  const selectPeriod = (months: (typeof RANGES)[number]) => { finishHold(); setRange(months); setOffset(0); };
  const shift = (direction: number) => { finishHold(); setOffset((value) => Math.max(0, value + direction)); };
  const active = activeIndex === null ? null : chart.plotted[activeIndex];

  return <View style={{ gap: 12 }}>
    <View style={{ flexDirection: 'row', gap: 7 }} accessibilityRole="radiogroup" accessibilityLabel="Zakres wykresu ciężaru">
      {RANGES.map((months) => <Pressable key={months} accessibilityRole="radio" accessibilityLabel={`${months} ${months === 12 ? 'miesięcy' : 'miesiące'}`} accessibilityState={{ checked: range === months }} onPress={() => selectPeriod(months)} style={{ flex: 1, alignItems: 'center', justifyContent: 'center', minHeight: 42, borderRadius: 12, backgroundColor: range === months ? c.accent : c.surfaceRaised }}><Text style={{ color: range === months ? c.background : c.text, fontWeight: '700' }}>{months === 12 ? '1 rok' : `${months} mies.`}</Text></Pressable>)}
    </View>
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
      <Pressable accessibilityRole="button" accessibilityLabel={`Poprzednie ${range} miesięcy`} onPress={() => shift(1)} style={{ minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 12, backgroundColor: c.surfaceRaised }}><Text style={{ color: c.text, fontSize: 24 }}>‹</Text></Pressable>
      <Text style={{ color: c.text, fontSize: 12, fontWeight: '600', textAlign: 'center', flex: 1 }} numberOfLines={1}>{chart.label}</Text>
      <Pressable accessibilityRole="button" accessibilityLabel={`Następne ${range} miesięcy`} accessibilityState={{ disabled: offset === 0 }} disabled={offset === 0} onPress={() => shift(-1)} style={{ minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 12, backgroundColor: c.surfaceRaised, opacity: offset === 0 ? 0.4 : 1 }}><Text style={{ color: c.text, fontSize: 24 }}>›</Text></Pressable>
    </View>
    {chart.plotted.length ? <View onLayout={(event) => setWidth(event.nativeEvent.layout.width)} style={{ width: '100%', minHeight: HEIGHT }} accessible accessibilityRole="adjustable" accessibilityLabel={`Wykres ciężaru: ${exerciseName}. ${chart.label}. ${chart.workoutCount} treningów. ${active ? `${formatDate(active.date)}: ${formatWeight(active.weight)} kg` : 'Przytrzymaj punkt i przesuwaj palec, aby sprawdzić ciężar.'}`} accessibilityActions={[{ name: 'increment', label: 'Następny punkt' }, { name: 'decrement', label: 'Poprzedni punkt' }]} onAccessibilityAction={(event) => { const delta = event.nativeEvent.actionName === 'increment' ? 1 : -1; setActiveIndex((value) => Math.min(chart.plotted.length - 1, Math.max(0, (value ?? (delta > 0 ? -1 : chart.plotted.length)) + delta))); }}>
      <Svg width={width} height={HEIGHT}>
        {Array.from({ length: 5 }, (_, index) => { const weight = chart.ceiling * index / 4; const y = BOTTOM - (weight / chart.ceiling) * (BOTTOM - TOP); return <Fragment key={index}><Line x1={LEFT} y1={y} x2={width - RIGHT} y2={y} stroke={c.border} strokeWidth="1" /><SvgText x={LEFT - 7} y={y + 4} textAnchor="end" fill={c.muted} fontSize="10">{formatWeight(weight)}</SvgText></Fragment>; })}
        {chart.ticks.map((tick) => <SvgText key={tick.label} x={tick.x} y={236} textAnchor="middle" fill={c.muted} fontSize="10">{tick.label}</SvgText>)}
        <Polyline points={chart.plotted.map((point) => `${point.x},${point.y}`).join(' ')} fill="none" stroke={c.accent} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
        {chart.plotted.map((point) => <Circle key={point.date} cx={point.x} cy={point.y} r={active?.date === point.date ? 6 : 4} fill={c.accent} stroke={c.surface} strokeWidth="1.5" />)}
        {active ? <>
          <Line x1={active.x} y1={active.y} x2={active.x} y2={BOTTOM} stroke={c.accent} strokeWidth="1" strokeDasharray="4 4" />
          <Rect x={Math.max(LEFT, Math.min(width - 112, active.x - 56))} y={Math.max(3, active.y - 46)} width="112" height="36" rx="9" fill={c.accent} />
          <SvgText x={Math.max(LEFT, Math.min(width - 112, active.x - 56)) + 56} y={Math.max(3, active.y - 46) + 15} textAnchor="middle" fill={c.background} fontSize="13" fontWeight="700">{formatWeight(active.weight)} kg</SvgText>
          <SvgText x={Math.max(LEFT, Math.min(width - 112, active.x - 56)) + 56} y={Math.max(3, active.y - 46) + 29} textAnchor="middle" fill={c.background} fontSize="10">{formatDate(active.date)}</SvgText>
        </> : null}
      </Svg>
      <View style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0 }} accessible={false} onStartShouldSetResponder={(event) => chart.plotted.some((point) => Math.abs(point.x - event.nativeEvent.locationX) <= 23 && Math.abs(point.y - event.nativeEvent.locationY) <= 25)} onResponderGrant={startHold} onResponderMove={moveHold} onResponderRelease={finishHold} onResponderTerminate={finishHold} onResponderTerminationRequest={() => !held.current} />
    </View> : <View style={{ minHeight: 180, borderRadius: 14, backgroundColor: c.surfaceRaised, alignItems: 'center', justifyContent: 'center', padding: 18 }}><Text style={{ color: c.text, fontWeight: '700', textAlign: 'center' }}>Brak dostępnych danych</Text><Text style={{ color: c.muted, fontSize: 12, textAlign: 'center', marginTop: 5 }}>Wybierz inny okres, aby zobaczyć zapisane ciężary.</Text></View>}
    <Text style={{ color: c.muted, fontSize: 12 }}>Treningów: {chart.workoutCount} · najwyższy ciężar: {formatWeight(Math.max(0, ...chart.plotted.map((point) => point.weight)))} kg. Każdy punkt pokazuje najwyższy ciężar z danego dnia.</Text>
  </View>;
}
