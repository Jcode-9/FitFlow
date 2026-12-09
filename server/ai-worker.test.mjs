import assert from 'node:assert/strict';
import test from 'node:test';
import worker from './ai-worker.js';

const history = [{ date: '2026-12-01', exercise: 'Przysiad ze sztangą na plecach', sets: 3, bestKg: 50, bestReps: 8 }];
const request = (body) => new Request('https://fitflow.example/suggest', { method: 'POST', headers: { 'CF-Connecting-IP': '127.0.0.1' }, body: JSON.stringify(body) });
const storage = () => {
  const values = new Map();
  return { get: async (key) => values.get(key), put: async (key, value) => { values.set(key, value); } };
};

test('rejects invalid histories without calling OpenAI', async () => {
  const result = await worker.fetch(request({ history: [{ ...history[0], bestKg: -1 }] }), { OPENAI_API_KEY: 'test', USAGE: storage() });
  assert.equal(result.status, 400);
});

test('returns three structured suggestions and limits repeated calls', async () => {
  const oldFetch = globalThis.fetch;
  const suggestions = Array.from({ length: 3 }, (_, index) => ({ title: `Pomysł ${index + 1}`, reason: 'W historii jest jeden trening.', action: 'Zapisz kolejną sesję.' }));
  globalThis.fetch = async (_url, options) => {
    assert.equal(JSON.parse(options.body).model, 'gpt-6-luna');
    assert.equal(JSON.parse(options.body).store, false);
    return new Response(JSON.stringify({ output: [{ content: [{ type: 'output_text', text: JSON.stringify({ suggestions }) }] }] }), { status: 200 });
  };
  try {
    const env = { OPENAI_API_KEY: 'test', USAGE: storage() };
    for (let index = 0; index < 3; index++) {
      const result = await worker.fetch(request({ history }), env);
      assert.equal(result.status, 200);
      assert.deepEqual((await result.json()).suggestions, suggestions);
    }
    assert.equal((await worker.fetch(request({ history }), env)).status, 429);
  } finally { globalThis.fetch = oldFetch; }
});
