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
    '/.netlify/functions/studio/ai-studio/generate-image',
  ]) {
    const denied = await invoke(route, 'POST');
    assert.equal(denied.statusCode, 403);
  }
  assert.equal(await authorize(undefined, 'owner'), null);
});
