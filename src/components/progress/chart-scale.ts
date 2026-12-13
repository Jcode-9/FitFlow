function niceStep(rough: number) {
  const power = 10 ** Math.floor(Math.log10(rough));
  const normalized = rough / power;
  const multiplier = normalized <= 1 ? 1 : normalized <= 2 ? 2 : normalized <= 2.5 ? 2.5 : normalized <= 5 ? 5 : 10;
  return multiplier * power;
}

export function weightScale(weights: number[]) {
  const low = Math.min(...weights);
  const high = Math.max(...weights);
  const padding = Math.max((high - low) * 0.15, high * 0.03, 1);
  const step = niceStep((high - low + padding * 2) / 5);
  const minimum = Math.max(0, Math.floor((low - padding) / step) * step);
  const maximum = Math.max(minimum + step, Math.ceil((high + padding) / step) * step);
  const ticks = Array.from({ length: Math.round((maximum - minimum) / step) + 1 }, (_, index) => Number((minimum + index * step).toFixed(6)));
  return { minimum, maximum, ticks };
}
