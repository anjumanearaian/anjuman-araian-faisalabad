// AEA-BK-02 GOV-05/11. Synthetic data only, throwaway local PostgreSQL cluster.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { existsSync, readdirSync } from 'node:fs';
import { digest, reconciliationQuery, compareReconciliation, migrationsDumpArgs } from './backup.mjs';
import { restoreTest, assertIsolatedTarget } from './restore-test.mjs';

test('production and undeclared remote targets are refused', () => {
  const ok = { PGDATABASE: 'aea_restore_t1' };
  assertIsolatedTarget(ok);
  for (const bad of [
    { ...ok, PGHOST: 'db.xtbxxqivmzadomabtjzv.supabase.co' },
    { ...ok, PGHOST: 'aws-0-us-east-1.pooler.supabase.com' },
    { ...ok, PGHOST: 'recovery.example.net' },
    { ...ok, PGSERVICE: 'aea_backup' },
    { ...ok, DATABASE_URL: 'postgres://x' },
    { PGDATABASE: 'postgres' }
  ]) assert.throws(() => assertIsolatedTarget(bad));
  assertIsolatedTarget({ ...ok, PGHOST: 'recovery.example.net', AEA_ISOLATED_RECOVERY_HOST: 'recovery.example.net' });
});

test('reconciliation comparison flags count, object and total drift', () => {
  const a = { rows: { Member: 2 }, functions: 1, triggers: 1, policies: 1, indexes: 2, constraints: 2, rlsTables: 1, totals: { 'FinanceTransaction.amount': '10.50' } };
  assert.deepEqual(compareReconciliation(a, structuredClone(a)), []);
  assert.deepEqual(compareReconciliation(a, { ...a, rows: { Member: 1 } }), ['rows:Member']);
  assert.deepEqual(compareReconciliation(a, { ...a, totals: { 'FinanceTransaction.amount': '10.49' } }), ['totals:FinanceTransaction.amount']);
});

const bin = ['/usr/lib/postgresql'].filter(existsSync).flatMap(r => readdirSync(r).map(v => join(r, v, 'bin'))).find(d => existsSync(join(d, 'initdb')));
test('encrypted-archive contents restore into an isolated database and reconcile exactly', { skip: !bin && 'no local PostgreSQL server' }, async t => {
  const root = await mkdtemp(join(tmpdir(), 'aea-restore-'));
  const data = join(root, 'pg'), sock = join(root, 'sock'), dir = join(root, 'archive');
  await mkdir(sock); await mkdir(dir);
  const uid = process.getuid?.() === 0 ? { uid: 65534, gid: 65534 } : {};
  if (uid.uid) execFileSync('chown', ['-R', 'nobody:nogroup', root]);
  const run = (cmd, args, env = {}) => execFileSync(cmd, args, { ...uid, encoding: 'utf8', cwd: dir, env: { ...process.env, PGHOST: sock, PGUSER: 'postgres', ...env } });
  run(join(bin, 'initdb'), ['-D', data, '-U', 'postgres', '--auth=trust', '-E', 'UTF8']);
  run(join(bin, 'pg_ctl'), ['-D', data, '-l', join(root, 'pg.log'), '-o', `-k ${sock} -c listen_addresses=''`, '-w', 'start']);
  t.after(async () => { spawnSync(join(bin, 'pg_ctl'), ['-D', data, '-m', 'immediate', 'stop'], uid); await rm(root, { recursive: true, force: true }); });

  run('createdb', ['aea_source']);
  const src = { PGDATABASE: 'aea_source' };
  run('psql', ['-v', 'ON_ERROR_STOP=1', '-c', `
    CREATE ROLE authenticated NOLOGIN;
    CREATE TABLE "Member"(id text PRIMARY KEY, name text, "membershipBasis" text);
    CREATE TABLE "HistoricalMembership"(id text PRIMARY KEY, "memberId" text REFERENCES "Member"(id));
    CREATE TABLE "StoredFile"(id text PRIMARY KEY, data bytea);
    CREATE TABLE "FinanceTransaction"(id text PRIMARY KEY, amount double precision);
    CREATE TABLE "PaymentSubmission"(id text PRIMARY KEY, amount double precision);
    ALTER TABLE "Member" ENABLE ROW LEVEL SECURITY;
    CREATE POLICY member_read ON "Member" FOR SELECT TO authenticated USING (true);
    CREATE FUNCTION touch() RETURNS trigger LANGUAGE plpgsql AS $$BEGIN RETURN NEW; END$$;
    CREATE TRIGGER member_touch BEFORE UPDATE ON "Member" FOR EACH ROW EXECUTE FUNCTION touch();
    INSERT INTO "Member" VALUES ('M1','آزمائشی رکن','HISTORICAL'),('M2','Synthetic','ONLINE');
    INSERT INTO "HistoricalMembership" VALUES ('H1','M1');
    INSERT INTO "StoredFile" VALUES ('F1',decode('00ff10','hex'));
    INSERT INTO "FinanceTransaction" VALUES ('T1',2500.25),('T2',100);
    INSERT INTO "PaymentSubmission" VALUES ('P1',1000);
    CREATE SCHEMA supabase_migrations; CREATE TABLE supabase_migrations.schema_migrations(version text PRIMARY KEY);
    INSERT INTO supabase_migrations.schema_migrations VALUES ('20261220'),('20261221');`], src);

  const reconciliation = JSON.parse(run('psql', ['-XAt', '-c', reconciliationQuery], src));
  reconciliation.migrations = 2;
  assert.equal(reconciliation.totals['FinanceTransaction.amount'], '2600.25');
  run('pg_dump', ['-d', 'aea_source', '-Fc', '--schema=public', '--enable-row-security', '--inserts', '-f', 'database.dump']);
  run('pg_dump', ['-d', 'aea_source', ...migrationsDumpArgs('x').slice(3)]);
  const hashes = { 'database.dump': await digest(join(dir, 'database.dump')), 'migrations.dump': await digest(join(dir, 'migrations.dump')) };
  const manifest = { id: 'synthetic', head: 'a'.repeat(40), deployed: 'a'.repeat(40), hashes, reconciliation, format: 2 };
  await writeFile(join(dir, 'manifest.json'), JSON.stringify(manifest));

  run('createdb', ['aea_restore_ok']);
  const env = { ...process.env, PGHOST: sock, PGUSER: 'postgres', PGDATABASE: 'aea_restore_ok' };
  const asNobody = async () => {
    // restoreTest shells out; run it in a child so the uid drop applies to psql/pg_restore.
    const r = spawnSync(process.execPath, ['--input-type=module', '-e',
      `import {restoreTest} from ${JSON.stringify(join(import.meta.dirname, 'restore-test.mjs'))}; console.log(JSON.stringify(await restoreTest(${JSON.stringify(dir)})))`],
      { ...uid, env, encoding: 'utf8' });
    return JSON.parse(r.stdout.trim().split('\n').at(-1));
  };
  const pass = await asNobody();
  assert.equal(pass.result, 'VERIFIED PASS', JSON.stringify(pass.checks.filter(c => !c.ok)));

  // Re-running against the now non-empty target must refuse rather than overwrite.
  const again = await asNobody();
  assert.equal(again.result, 'VERIFIED FAIL');
  assert.ok(again.checks.some(c => c.name === 'isolated target is empty' && !c.ok));

  // Tampered financial evidence must fail reconciliation.
  manifest.reconciliation.totals['FinanceTransaction.amount'] = '2600.26';
  await writeFile(join(dir, 'manifest.json'), JSON.stringify(manifest));
  run('createdb', ['aea_restore_bad']);
  env.PGDATABASE = 'aea_restore_bad';
  const fail = await asNobody();
  assert.equal(fail.result, 'VERIFIED FAIL');

  // Corrupted dump must be rejected before any restore is attempted.
  await writeFile(join(dir, 'database.dump'), 'corrupt');
  run('createdb', ['aea_restore_corrupt']);
  env.PGDATABASE = 'aea_restore_corrupt';
  const corrupt = await asNobody();
  assert.ok(corrupt.checks.some(c => c.name === 'sha256:database.dump' && !c.ok));
});
