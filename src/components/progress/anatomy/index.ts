import type { MuscleKey } from '@/data/exercise-catalog';
import type { AppThemeMode } from '@/constants/app-theme';
import { bodyFront } from './front';
import { bodyBack } from './back';

export type BodyRegion = { id: string; path: string; muscle?: MuscleKey };
const muscleBySlug: Partial<Record<string, MuscleKey>> = {
  chest: 'chest', abs: 'core', obliques: 'core', biceps: 'biceps', triceps: 'triceps',
  trapezius: 'upper_back_traps', 'lower-back': 'lower_back', forearm: 'forearms',
  adductors: 'adductors', quadriceps: 'quads', hamstring: 'hamstrings', calves: 'calves',
};

function regions(side: 'front' | 'back'): BodyRegion[] {
  return (side === 'front' ? bodyFront : bodyBack).flatMap((part) =>
    Object.entries(part.path).flatMap(([half, paths]) => paths.map((path, index) => {
      let muscle = muscleBySlug[part.slug];
      if (part.slug === 'deltoids') muscle = side === 'front' ? 'side_delts' : 'rear_delts';
      // The artwork separates the gluteus medius cap and latissimus from adjacent muscles.
      if (part.slug === 'gluteal') muscle = index === 0 ? 'abductors' : 'glutes';
      if (part.slug === 'upper-back') muscle = index === (half === 'left' ? 1 : 2) ? 'lats' : 'upper_back_traps';
      return { id: `${part.slug}-${half}-${index}`, path, muscle };
    })),
  );
}

export const FRONT_REGIONS: BodyRegion[] = [...regions('front'),
  // Anterior deltoid sections within the shoulder caps, separated from the lateral heads.
  { id: 'anterior-delt-left', muscle: 'front_delts', path: 'M252 305 Q266 306 274 312 Q278 315 278 320 C268 326 248 329 246 342 L244 364 Q238 356 236 344 Q233 325 252 305Z' },
  { id: 'anterior-delt-right', muscle: 'front_delts', path: 'M476 305 Q462 306 454 312 Q450 315 450 320 C460 326 480 329 482 342 L484 364 Q490 356 492 344 Q495 325 476 305Z' },
];
export const BACK_REGIONS = regions('back');

// Zero is neutral grey. Positive work uses green, normalized to the busiest muscle this month.
export function workloadColor(value: number, maximum: number, mode: AppThemeMode = 'dark') {
  if (value <= 0) return mode === 'light' ? '#B5C1B8' : '#A9AFB4';
  const t = Math.min(1, value / Math.max(maximum, 1));
  const start = mode === 'light' ? [159, 189, 145] : [74, 109, 69];
  const end = mode === 'light' ? [42, 110, 53] : [168, 240, 106];
  return `rgb(${start.map((channel, index) => Math.round(channel + (end[index] - channel) * t)).join(',')})`;
}
