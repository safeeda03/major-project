const test = require('node:test');
const assert = require('node:assert/strict');
const locate = require('../services/centreLocation');

async function run(address, role = 'supervisor') {
  const response = {
    code: 200,
    status(code) { this.code = code; return this; },
    sendStatus(code) { this.code = code; },
    json(data) { this.data = data; },
  };
  await locate({ user: { role }, body: { name: 'Centre', address, worker_phone: 'private' } }, response);
  return response;
}

test('centre lookup restricts access and falls back to the area without sending worker details', async t => {
  const queries = [];
  t.mock.method(global, 'fetch', async url => {
    assert.ok(!url.href.includes('private'));
    queries.push(url.searchParams.get('q'));
    const feature = countrycode => ({
      properties: { name: 'Town', countrycode },
      geometry: { type: 'Point', coordinates: [76, 11] },
    });
    return { ok: true, json: async () => ({ features: [feature(queries.length === 1 ? 'US' : 'IN')] }) };
  });
  assert.equal((await run('Town', 'worker')).code, 403);
  assert.equal((await run('')).code, 400);
  const response = await run('Town');
  assert.deepEqual(response.data, { areaOnly: true, matches: [{ label: 'Town', latitude: 11, longitude: 76 }] });
  await run('Town');
  assert.deepEqual(queries, ['Centre, Town', 'Town']);
});

test('unavailable search returns a manual selection prompt', async t => {
  t.mock.method(global, 'fetch', async () => ({ ok: false }));
  const response = await run('Other village');
  assert.equal(response.code, 503);
  assert.match(response.data.message, /map/);
});
