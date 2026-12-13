import assert from 'node:assert/strict';
import test from 'node:test';
import { weightScale } from '../src/components/progress/chart-scale.ts';

test('flat values get room above and below the point', () => {
  const scale = weightScale([100, 100]);
  assert.ok(scale.minimum < 100);
  assert.ok(scale.maximum > 100);
  assert.ok(scale.ticks.includes(100));
});

test('small changes remain visible without forcing a zero baseline', () => {
  const scale = weightScale([100, 102]);
  assert.ok(scale.minimum > 0);
  assert.ok((102 - 100) / (scale.maximum - scale.minimum) >= 0.15);
});

test('wide ranges and zero weights keep readable, nonnegative ticks', () => {
  const wide = weightScale([20, 200]);
  const zero = weightScale([0]);
  assert.equal(wide.minimum, 0);
  assert.ok(wide.maximum >= 200);
  assert.ok(wide.ticks.length >= 4 && wide.ticks.length <= 8);
  assert.equal(zero.minimum, 0);
  assert.ok(zero.maximum > 0);
});
