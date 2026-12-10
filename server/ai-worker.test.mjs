import assert from 'node:assert/strict';
import test from 'node:test';
import worker from './ai-worker.js';

const history = [{ date: '2026-12-01', exercise: 'Przysiad ze sztangą na plecach', sets: 3, bestKg: 50, bestReps: 8 }];
const catalog = ['Przysiad ze sztangą na plecach', 'Wyciskanie sztangi leżąc', 'Martwy ciąg', 'Wiosłowanie sztangą', 'Podciąganie'];
const request = (body, path = 'suggest') => new Request(`https://fitflow.example/${path}`, { method: 'POST', headers: { 'CF-Connecting-IP': '127.0.0.1' }, body: JSON.stringify(body) });
const storage = () => {
  const values = new Map();
  return { get: async (key) => values.get(key), put: async (key, value) => { values.set(key, value); } };
};

test('rejects invalid histories without calling OpenAI', async () => {
  const result = await worker.fetch(request({ history: [{ ...history[0], bestKg: -1 }], catalog }), { OPENAI_API_KEY: 'test', USAGE: storage() });
  assert.equal(result.status, 400);
});

test('returns three structured suggestions and limits repeated calls', async () => {
  const oldFetch = globalThis.fetch;
  const suggestions = catalog.slice(0, 3).map((title) => ({ title, reason: 'W historii jest jeden trening.', action: 'Zwróć uwagę na technikę.' }));
  const template = { name: 'Kolejny trening', exercises: catalog.slice(0, 4).map((name) => ({ name, sets: 3 })) };
  globalThis.fetch = async (_url, options) => {
    assert.equal(JSON.parse(options.body).model, 'gpt-6-luna');
    assert.equal(JSON.parse(options.body).store, false);
    return new Response(JSON.stringify({ output: [{ content: [{ type: 'output_text', text: JSON.stringify({ suggestions, template }) }] }] }), { status: 200 });
  };
  try {
    const env = { OPENAI_API_KEY: 'test', USAGE: storage() };
    for (let index = 0; index < 3; index++) {
      const result = await worker.fetch(request({ history, catalog }), env);
      assert.equal(result.status, 200);
      assert.deepEqual(await result.json(), { suggestions, template });
    }
    assert.equal((await worker.fetch(request({ history, catalog }), env)).status, 429);
  } finally { globalThis.fetch = oldFetch; }
});

test('rejects exercise names outside the supplied catalog', async () => {
  const oldFetch = globalThis.fetch;
  globalThis.fetch = async () => new Response(JSON.stringify({ output: [{ content: [{ type: 'output_text', text: JSON.stringify({ suggestions: catalog.slice(0, 3).map((title) => ({ title, reason: 'Powód', action: 'Wskazówka' })), template: { name: 'Plan', exercises: [{ name: 'Nieistniejące ćwiczenie', sets: 3 }, ...catalog.slice(0, 3).map((name) => ({ name, sets: 3 }))] } }) }] }] }), { status: 200 });
  try { assert.equal((await worker.fetch(request({ history, catalog }), { OPENAI_API_KEY: 'test', USAGE: storage() })).status, 502); }
  finally { globalThis.fetch = oldFetch; }
});

test('accepts the complete 302-exercise catalog', async () => {
  const oldFetch = globalThis.fetch;
  const fullCatalog = Array.from({ length: 302 }, (_, index) => `Ćwiczenie ${index + 1}`);
  globalThis.fetch = async () => new Response(JSON.stringify({ output: [{ content: [{ type: 'output_text', text: JSON.stringify({
    suggestions: fullCatalog.slice(0, 3).map((title) => ({ title, reason: 'Powód', action: 'Wskazówka' })),
    template: { name: 'Plan', exercises: fullCatalog.slice(0, 4).map((name) => ({ name, sets: 3 })) },
  }) }] }] }), { status: 200 });
  try { assert.equal((await worker.fetch(request({ history, catalog: fullCatalog }), { OPENAI_API_KEY: 'test', USAGE: storage() })).status, 200); }
  finally { globalThis.fetch = oldFetch; }
});

test('keeps older app requests without a catalog working', async () => {
  const oldFetch = globalThis.fetch;
  globalThis.fetch = async (_url, options) => {
    assert.deepEqual(JSON.parse(options.body).text.format.schema.required, ['suggestions']);
    return new Response(JSON.stringify({ output: [{ content: [{ type: 'output_text', text: JSON.stringify({ suggestions: catalog.slice(0, 3).map((title) => ({ title, reason: 'Powód', action: 'Wskazówka' })) }) }] }] }), { status: 200 });
  };
  try { assert.equal((await worker.fetch(request({ history }), { OPENAI_API_KEY: 'test', USAGE: storage() })).status, 200); }
  finally { globalThis.fetch = oldFetch; }
});

test('summarizes history without requiring or sending the exercise catalog', async () => {
  const oldFetch = globalThis.fetch;
  const summary = { overview: 'Jeden trening w historii.', strengths: ['Zapisano trzy serie.'], nextSteps: ['Kontynuuj zapisywanie sesji.'] };
  globalThis.fetch = async (_url, options) => {
    const body = JSON.parse(options.body);
    assert.deepEqual(JSON.parse(body.input), history);
    assert.deepEqual(body.text.format.schema.required, ['overview', 'strengths', 'nextSteps']);
    return new Response(JSON.stringify({ output: [{ content: [{ type: 'output_text', text: JSON.stringify(summary) }] }] }), { status: 200 });
  };
  try {
    const result = await worker.fetch(request({ history }, 'summary'), { OPENAI_API_KEY: 'test', USAGE: storage() });
    assert.equal(result.status, 200);
    assert.deepEqual(await result.json(), summary);
  } finally { globalThis.fetch = oldFetch; }
});

test('suggests a compact next-workout template and rejects unknown exercises', async () => {
  const oldFetch = globalThis.fetch;
  const proposal = { template: { name: 'Kolejny trening', exercises: catalog.slice(0, 4).map((name) => ({ name, sets: 3 })) }, reason: 'Dobór uzupełnia poprzednią sesję.' };
  globalThis.fetch = async (_url, options) => {
    assert.deepEqual(JSON.parse(options.body).text.format.schema.required, ['template', 'reason']);
    return new Response(JSON.stringify({ output: [{ content: [{ type: 'output_text', text: JSON.stringify(proposal) }] }] }), { status: 200 });
  };
  try {
    const env = { OPENAI_API_KEY: 'test', USAGE: storage() };
    const result = await worker.fetch(request({ history, catalog }, 'plan'), env);
    assert.equal(result.status, 200);
    assert.deepEqual(await result.json(), proposal);
    proposal.template.exercises[0].name = 'Nieznane ćwiczenie';
    assert.equal((await worker.fetch(request({ history, catalog }, 'plan'), env)).status, 502);
  } finally { globalThis.fetch = oldFetch; }
});
