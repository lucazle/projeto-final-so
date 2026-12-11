const test = require('node:test');
const assert = require('node:assert');

const BASE = process.env.API_URL || 'http://localhost:3000';

test('GET /api/health responde ok', async () => {
  const res = await fetch(`${BASE}/api/health`);
  assert.strictEqual(res.status, 200);
});

test('cria e lista uma tarefa', async () => {
  const titulo = `teste-${Date.now()}`;
  const post = await fetch(`${BASE}/api/tasks`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ title: titulo }),
  });
  assert.strictEqual(post.status, 201);

  const lista = await (await fetch(`${BASE}/api/tasks`)).json();
  assert.ok(lista.some((t) => t.title === titulo));
});