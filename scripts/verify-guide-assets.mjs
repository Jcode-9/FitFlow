import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const catalogSource = fs.readFileSync(path.join(root, 'src/data/exercise-guide-catalog.ts'), 'utf8');
const assetsSource = fs.readFileSync(path.join(root, 'src/data/exercise-guide-assets.ts'), 'utf8');
const catalog = JSON.parse(catalogSource.split('export const GUIDE_EXERCISES: GuideExercise[] = ')[1].replace(/;\s*$/, ''));
const knownMuscles = new Set(['chest', 'lats', 'upper_back_traps', 'lower_back', 'front_delts', 'side_delts', 'rear_delts', 'biceps', 'triceps', 'forearms', 'core', 'quads', 'hamstrings', 'glutes', 'adductors', 'abductors', 'calves']);

assert.equal(catalog.length, 302);
assert.equal(new Set(catalog.map((item) => item.slug)).size, catalog.length);
assert.equal(new Set(catalog.map((item) => item.name)).size, catalog.length);
assert.equal((assetsSource.match(/poster: require\(/g) ?? []).length, catalog.length);
for (const item of catalog) {
  assert.ok(item.name.trim(), `Missing name: ${item.slug}`);
  assert.ok(item.primary === null || knownMuscles.has(item.primary), `Unknown muscle: ${item.slug}`);
  assert.ok(item.secondary.every((muscle) => knownMuscles.has(muscle)), `Unknown secondary muscle: ${item.slug}`);
  for (const [extension, signature] of [['gif', 'GIF89a'], ['webp', 'RIFF']]) {
    const name = extension === 'webp' ? `${item.slug}-poster.webp` : `${item.slug}.gif`;
    const file = path.join(root, 'assets/images/exercises', name);
    assert.ok(fs.existsSync(file), `Missing asset: ${file}`);
    assert.equal(fs.readFileSync(file).toString('ascii', 0, signature.length), signature, `Invalid ${extension}: ${file}`);
    assert.ok(assetsSource.includes(`'../../assets/images/exercises/${name}'`), `Missing require: ${file}`);
  }
}
console.log(`Verified ${catalog.length} unique exercises with local GIFs and WebP previews.`);
