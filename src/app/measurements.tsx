import { Heading, Page } from '@/components/ui/primitives';
import { MeasurementSection } from '@/components/measurements/measurement-section';

export default function MeasurementsScreen() {
  return <Page>
    <Heading eyebrow="Sylwetka" title="Pomiary ciała" subtitle="Zapisuj obwody i wracaj do nich przy kolejnych pomiarach." />
    <MeasurementSection />
  </Page>;
}
