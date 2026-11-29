import { Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import type { MuscleWorkload } from '@/data/database';
import { palette as c } from '@/constants/app-theme';
import { BACK_REGIONS, FRONT_REGIONS, workloadColor } from './anatomy';
import { BODY_OUTLINE } from './anatomy/outline';

export function MuscleBodyMap({ muscles }: { muscles: MuscleWorkload[] }) {
  const values = new Map(muscles.map((muscle) => [muscle.key, muscle.set_equivalents]));
  const maximum = Math.max(1, ...muscles.map((muscle) => muscle.set_equivalents));
  const summary = muscles.filter((muscle) => muscle.set_equivalents > 0)
    .map((muscle) => `${muscle.name}: ${muscle.set_equivalents.toLocaleString('pl-PL', { maximumFractionDigits: 1 })} serii`)
    .join('; ');

  return <View style={{ gap: 16 }}>
    <View accessible accessibilityRole="image" accessibilityLabel={`Mapa pracy mięśni, przód i tył. ${summary || 'Brak zarejestrowanych serii.'}`} style={{ flexDirection: 'row', gap: 8 }}>
      {(['front', 'back'] as const).map((side) => <View key={side} style={{ flex: 1, minWidth: 0, gap: 10 }}>
        <View style={{ width: '100%', aspectRatio: 0.49 }}>
          <Svg width="100%" height="100%" viewBox={side === 'front' ? '35 80 655 1290' : '755 80 655 1290'} preserveAspectRatio="xMidYMid meet" accessible={false}>
            <Path d={BODY_OUTLINE[side]} fill="#303936" stroke="#68746D" strokeWidth={2} />
            {(side === 'front' ? FRONT_REGIONS : BACK_REGIONS).map((region) => <Path
              key={region.id}
              d={region.path}
              fill={region.muscle ? workloadColor(values.get(region.muscle) ?? 0, maximum) : '#626C72'}
              stroke="#080C0A"
              strokeWidth={4}
              strokeLinejoin="round"
            />)}
          </Svg>
        </View>
        <Text style={{ color: c.muted, textAlign: 'center', fontSize: 11, fontWeight: '700', letterSpacing: 1.5 }}>{side === 'front' ? 'PRZÓD' : 'TYŁ'}</Text>
      </View>)}
    </View>
    <View style={{ flexDirection: 'row', justifyContent: 'center', flexWrap: 'wrap', gap: 16 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}><View style={{ width: 10, height: 10, borderRadius: 3, backgroundColor: workloadColor(0, 1) }} /><Text style={{ color: c.muted, fontSize: 11 }}>Brak serii</Text></View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        <Text style={{ color: c.muted, fontSize: 11 }}>Mniej</Text>
        {[0.1, 0.4, 0.7, 1].map((value) => <View key={value} style={{ width: 12, height: 10, borderRadius: 2, backgroundColor: workloadColor(value, 1) }} />)}
        <Text style={{ color: c.muted, fontSize: 11 }}>Więcej</Text>
      </View>
    </View>
  </View>;
}
