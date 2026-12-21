// AEA-BK-02 / GOV-01/04/05/09/11/12. Isolated restore rehearsal ("Test Restore").
// Restores an already-decrypted, verified archive directory into an EMPTY isolated PostgreSQL
// database and reconciles exact row counts, schema objects and financial totals against the
// encrypted manifest. It never connects to production and never overwrites existing data.
// Usage: PGHOST=... PGDATABASE=... node restore-test.mjs <extracted-archive-dir> [report.json]
import { execFileSync } from 'node:child_process';
import { readFile, writeFile, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { digest, reconciliationQuery, compareReconciliation } from './backup.mjs';

const PRODUCTION_MARKERS = [/supabase\.co$/i, /supabase\.com$/i, /pooler\.supabase/i, /xtbxxqivmzadomabtjzv/i, /anjumanearaian\.org$/i];

// Fail closed: only local sockets/loopback or an explicitly isolated recovery host are allowed.
export function assertIsolatedTarget(env) {
  const host = String(env.PGHOST || '');
  const service = String(env.PGSERVICE || '');
  if (env.DATABASE_URL || env.PGSERVICE === 'aea_backup' || service.includes('prod')) throw Error('production-like target refused');
  if (PRODUCTION_MARKERS.some(re => re.test(host))) throw Error('production host refused');
  const local = !host || host.startsWith('/') || ['localhost', '127.0.0.1', '::1'].includes(host);
  if (!local && env.AEA_ISOLATED_RECOVERY_HOST !== host) throw Error('remote target must be declared isolated');
  if (!env.PGDATABASE || !/^aea_restore_[a-z0-9_]{1,40}$/.test(env.PGDATABASE)) throw Error('target database must be named aea_restore_*');
}

const psql = (env, sql) => execFileSync('psql', ['-XAtq', '-v', 'ON_ERROR_STOP=1', '-c', sql], { env, encoding: 'utf8', timeout: 600000 }).trim();

export async function restoreTest(dir, env = process.env) {
  assertIsolatedTarget(env);
  const manifest = JSON.parse(await readFile(join(dir, 'manifest.json'), 'utf8'));
  const checks = [];
  const check = (name, ok, detail) => checks.push({ name, ok: !!ok, ...(detail ? { detail } : {}) });

  // 1. Integrity: every hashed file must match before anything touches a database.
  for (const [file, hash] of Object.entries(manifest.hashes || {})) check('sha256:' + file, (await digest(join(dir, file))) === hash);
  check('manifest has reconciliation evidence', manifest.format >= 2 && manifest.reconciliation?.rows);
  if (checks.some(c => !c.ok)) return report(manifest, checks);

  // 2. Compatibility: the dump must contain the required release scope (PR #118 included).
  const toc = execFileSync('pg_restore', ['--list', join(dir, 'database.dump')], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  for (const t of ['Member', 'StoredFile', 'HistoricalMembership', 'FinanceTransaction', 'PaymentSubmission'])
    check('dump contains ' + t, toc.includes('TABLE DATA public ' + t + ' ') || toc.includes('TABLE DATA public "' + t + '"'));
  check('dump contains RLS policies', /POLICY public /.test(toc));
  check('dump contains triggers', /TRIGGER public /.test(toc));
  check('migration history archived', !!manifest.hashes['migrations.dump'] && manifest.reconciliation.migrations > 0);
  if (checks.some(c => !c.ok)) return report(manifest, checks);

  // 3. Target must be empty: a restore test never merges into or overwrites existing data.
  const existing = Number(psql(env, "SELECT count(*) FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname IN ('public','supabase_migrations') AND c.relkind IN ('r','p')"));
  check('isolated target is empty', existing === 0, existing ? existing + ' existing tables' : undefined);
  if (existing) return report(manifest, checks);

  // Provider roles referenced by policies/grants exist only as NOLOGIN placeholders in the sandbox.
  psql(env, `DO $$ DECLARE r text; BEGIN FOREACH r IN ARRAY ARRAY['anon','authenticated','service_role','aea_backup','supabase_admin'] LOOP
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname=r) THEN EXECUTE format('CREATE ROLE %I NOLOGIN', r); END IF; END LOOP; END $$;`);

  // 4. Restore (exit on first error, single transaction so a partial restore leaves nothing).
  // The target already has an empty "public" schema; skip only that one catalogue entry.
  const work = await mkdtemp(join(tmpdir(), 'aea-toc-'));
  const list = join(work, 'restore.list');
  await writeFile(list, toc.split('\n').filter(l => !/^\d+; \d+ \d+ SCHEMA - public /.test(l)).join('\n'), { mode: 0o600 });
  try {
    execFileSync('pg_restore', ['--no-owner', '--exit-on-error', '--single-transaction', '-L', list, '-d', env.PGDATABASE, join(dir, 'database.dump')], { env, stdio: ['ignore', 'ignore', 'pipe'], timeout: 1800000 });
    execFileSync('pg_restore', ['--no-owner', '--exit-on-error', '--single-transaction', '-d', env.PGDATABASE, join(dir, 'migrations.dump')], { env, stdio: ['ignore', 'ignore', 'pipe'], timeout: 600000 });
    check('pg_restore completed', true);
  } catch (e) {
    check('pg_restore completed', false, 'restore failed: ' + String(e?.stderr || '').split('\n').filter(l => /error/i.test(l)).slice(0, 3).join(' | ').slice(0, 400));
    return report(manifest, checks);
  } finally { await rm(work, { recursive: true, force: true }); }

  // 5. Reconcile exact counts, schema objects and financial totals.
  const actual = JSON.parse(psql(env, reconciliationQuery));
  actual.migrations = Number(psql(env, 'SELECT count(*) FROM supabase_migrations.schema_migrations'));
  const diff = compareReconciliation(manifest.reconciliation, actual);
  check('row counts, schema objects and financial totals match', diff.length === 0, diff.length ? diff.join(', ') : undefined);
  check('migration history count matches', actual.migrations === manifest.reconciliation.migrations);
  if (actual.rows.HistoricalMembership !== undefined)
    check('historical membership records restored', String(actual.rows.HistoricalMembership) === String(manifest.reconciliation.rows.HistoricalMembership));
  return report(manifest, checks, actual);
}

function report(manifest, checks, actual) {
  return {
    task: 'AEA-BK-02', type: 'isolated-restore-test', archiveId: manifest.id, sourceCommit: manifest.head, deployedCommit: manifest.deployed,
    testedAt: new Date().toISOString(), result: checks.length && checks.every(c => c.ok) ? 'VERIFIED PASS' : 'VERIFIED FAIL',
    checks, expected: manifest.reconciliation ? { rows: manifest.reconciliation.rows, migrations: manifest.reconciliation.migrations } : null,
    actual: actual ? { rows: actual.rows, migrations: actual.migrations } : null,
    note: 'Aggregate counts only. Card/QR eligibility and storage objects require the separate acceptance checklist.'
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const [dir, out] = process.argv.slice(2);
  try {
    const r = await restoreTest(resolve(dir));
    if (out) await writeFile(out, JSON.stringify(r, null, 2), { flag: 'wx', mode: 0o600 });
    console.log(r.result + ' — ' + r.checks.filter(c => !c.ok).map(c => c.name).join('; '));
    process.exitCode = r.result === 'VERIFIED PASS' ? 0 : 1;
  } catch (e) {
    console.error('Restore test refused: ' + (e instanceof Error ? e.message : 'error'));
    process.exitCode = 1;
  }
}
