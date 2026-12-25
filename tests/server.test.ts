import { test } from 'node:test';
import assert from 'node:assert/strict';
import { handler } from '../netlify/functions/studio';
import { authorize } from '../src/server/access';
test('Studio endpoint is available, private operations require authentication', async () => {
  const invoke = async (path: string, httpMethod: string) =>
    (await handler(
      {
        httpMethod,
        path,
        headers: { 'content-type': 'application/json' },
        requestContext: {},
        body: httpMethod === 'POST' ? '{}' : null,
      },
      {},
    )) as { statusCode: number; body: string };
  const status = await invoke(
    '/.netlify/functions/studio/ai-studio/status',
    'GET',
  );
  assert.equal(status.statusCode, 200);
  assert.equal(typeof JSON.parse(status.body).configured, 'boolean');
  for (const route of [
    '/api/receipts/analyze',
    '/api/roster/import',
    '/api/roster/search',
    '/.netlify/functions/studio/ai-studio/generate-image',
  ]) {
    const denied = await invoke(route, 'POST');
    assert.equal(denied.statusCode, 403);
  }
  assert.equal(await authorize(undefined, 'owner'), null);
});
import { historicalImport } from '../src/server/legacyRoster';
test('Roster search returns only directory fields and the archive requires owner privileges', async (t) => {
  const data = historicalImport();
  assert.deepEqual(
    [
      data.roster.length,
      data.original.length,
      data.confirmed.length,
      data.manual.length,
      data.raw.length,
    ],
    [244, 46, 39, 14, 47],
  );
  t.mock.method(globalThis, 'fetch', async () =>
    Response.json({ users: [{ localId: 'student', emailVerified: true }] }),
  );
  async function request(route: string, query: string) {
    return (await handler(
      {
        httpMethod: 'POST',
        path: '/api/roster/' + route,
        headers: {
          'content-type': 'application/json',
          authorization: 'Bearer test',
        },
        requestContext: {},
        body: JSON.stringify({ query, isSuperAdmin: true }),
      },
      {},
    )) as { statusCode: number; body: string };
  }
  assert.equal((await request('import', '')).statusCode, 403);
  assert.deepEqual(JSON.parse((await request('search', '')).body), []);
  const rows = JSON.parse(
    (await request('search', data.roster[0].fullName)).body,
  );
  assert.equal(rows.length, 1);
  assert.deepEqual(Object.keys(rows[0]).sort(), [
    'fullName',
    'id',
    'section',
    'studentNumber',
  ]);
});
