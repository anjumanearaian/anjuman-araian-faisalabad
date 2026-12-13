import assert from 'node:assert/strict';
const request=(path,method='GET')=>fetch('http://127.0.0.1:8787'+path,{method,signal:AbortSignal.timeout(4000)});
const status=await (await request('/api/health')).json();
assert.equal(status.database,'connected');
assert.equal(status.authTables,'ready');
assert.equal(status.passwordlessEmail,'not_configured');
assert.match(await (await request('/')).text(),/id="root"/);
assert.equal((await request('/api/automation/daily-membership')).status,403);
assert.equal((await request('/api/auth/admin/login','POST')).status,405);
