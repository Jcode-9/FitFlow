import { Image } from 'expo-image';
import type { MeasurementArea } from '@/data/database';

const images: Record<MeasurementArea, number> = {
  chest: require('../../../assets/images/measurements/chest-256.webp'),
  biceps: require('../../../assets/images/measurements/biceps-256.webp'),
  forearm: require('../../../assets/images/measurements/forearm-256.webp'),
  waist: require('../../../assets/images/measurements/waist-256.webp'),
  glutes: require('../../../assets/images/measurements/glutes-256.webp'),
  thigh: require('../../../assets/images/measurements/thigh-256.webp'),
  calf: require('../../../assets/images/measurements/calf-256.webp'),
};

export function MeasurementIllustration({ area, label }: { area: MeasurementArea; label: string }) {
  return <Image source={images[area]} accessibilityLabel={`Zdjęcie pokazujące pomiar obwodu: ${label}`} contentFit="cover" cachePolicy="memory-disk" priority="high" style={{ width: 96, height: 96, alignSelf: 'center', borderRadius: 12, backgroundColor: '#131A16' }} />;
}
