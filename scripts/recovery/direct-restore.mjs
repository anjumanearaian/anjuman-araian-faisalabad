// AEA-BK-03 / GOV-01/04/05/09/11/12. Verify and restore a one-click Admin Panel backup
// (AEA-Complete-Backup-*.aea.tar) into an EMPTY isolated PostgreSQL database, then reconcile.
// Never connects to production (same guard as restore-test.mjs). Private key stays offline.
// Usage: PGDATABASE=aea_restore_x node direct-restore.mjs <backup.aea.tar> <identity.txt> [report.json] [--verify-only]
import { execFileSync } from 'node:child_process';
import { mkdtemp, readFile, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createHash, randomBytes } from 'node:crypto';
import { Decrypter } from 'age-encryption';
import { reconciliationQuery, compareReconciliation } from './backup.mjs';
import { assertIsolatedTarget } from './restore-test.mjs';

const sha = b => createHash('sha256').update(b).digest('hex');
const qi = s => '"' + String(s).replace(/"/g, '""') + '"';
const ql = s => "'" + String(s).replace(/'/g, "''") + "'";
const dollar = text => { let tag; do tag = '$aea' + randomBytes(6).toString('hex') + '$'; while (text.includes(tag)); return tag + text + tag; };
const safeName = n => /^(schema\.json|migrations\.json|rows\/[A-Za-z0-9_]+\.\d{4}\.json|blobs\/\d{5}\.bin)$/.test(n);
export const cipherFile = n => n.replace(/\//g, '__') + '.age';

export async function openBackup(tarPath, identityText) {
  const work = await mkdtemp(join(tmpdir(), 'aea-direct-'));
  execFileSync('tar', ['-xf', tarPath, '-C', work]);
  const checks = [];
  const check = (name, ok, detail) => checks.push({ name, ok: !!ok, ...(detail ? { detail } : {}) });
  const sums = Object.fromEntries((await readFile(join(work, 'checksums.sha256'), 'utf8')).trim().split('\n')
    .map(l => /^([a-f0-9]{64})  (\S+)$/.exec(l)).filter(Boolean).map(m => [m[2], m[1]]));
  const identity = identityText.split('\n').map(l => l.trim()).find(l => l.startsWith('AGE-SECRET-KEY-1'));
  if (!identity) throw Error('identity file has no AGE-SECRET-KEY');
  const dec = new Decrypter(); dec.addIdentity(identity);
  const decrypt = async file => Buffer.from(await dec.decrypt(new Uint8Array(await readFile(join(work, file)))));
  const manifestCipher = await readFile(join(work, 'manifest.json.age'));
  check('sha256:manifest.json.age', sums['manifest.json.age'] === sha(manifestCipher));
  const manifest = JSON.parse((await decrypt('manifest.json.age')).toString('utf8'));
  check('manifest format', manifest.format === 'aea-direct-1' && Array.isArray(manifest.parts));
  check('database unchanged during backup', manifest.consistent === true);
  const parts = new Map();
  for (const p of manifest.parts) {
    const name = p.part?.name;
    if (!safeName(name)) { check('part name ' + name, false); continue; }
    const file = cipherFile(name);
    let cipher;
    try { cipher = await readFile(join(work, file)); } catch { check('present:' + name, false); continue; }
    if (sha(cipher) !== p.cipherSha256 || sums[file] !== p.cipherSha256) { check('sha256:' + name, false); continue; }
    const plain = await decrypt(file);
    if (sha(plain) !== p.plainSha256) { check('decrypted sha256:' + name, false); continue; }
    parts.set(name, { part: p.part, plain });
  }
  check('all parts present, decrypted and hash-verified', parts.size === manifest.parts.length, `${parts.size}/${manifest.parts.length}`);
  return { work, manifest, parts, checks };
}

const policySql = p => `CREATE POLICY ${qi(p.name)} ON public.${qi(p.table)} AS ${p.permissive === 'RESTRICTIVE' ? 'RESTRICTIVE' : 'PERMISSIVE'} FOR ${p.cmd} TO ${(p.roles || ['public']).map(r => r === 'public' ? 'PUBLIC' : qi(r)).join(', ')}` +
  (p.qual ? ` USING (${p.qual})` : '') + (p.withCheck ? ` WITH CHECK (${p.withCheck})` : '') + ';';

export function buildRestoreSql(schema, parts, migrations) {
  const out = ['SET check_function_bodies = off;', 'SET client_min_messages = warning;', 'BEGIN;'];
  const roles = new Set(['anon', 'authenticated', 'service_role']);
  for (const p of schema.policies) for (const r of p.roles || []) if (r !== 'public') roles.add(r);
  for (const r of roles) out.push(`DO $r$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname=${ql(r)}) THEN CREATE ROLE ${qi(r)} NOLOGIN; END IF; END $r$;`);
  for (const s of schema.sequences.filter(s => !s.identity))
    out.push(`CREATE SEQUENCE public.${qi(s.name)} AS ${s.type} INCREMENT ${s.increment} MINVALUE ${s.min} MAXVALUE ${s.max} START ${s.start}${s.cycle ? ' CYCLE' : ''};`);
  for (const f of schema.functions) out.push(f.def.trim().replace(/;?\s*$/, ';'));
  const cols = t => schema.columns.filter(c => c.table === t);
  for (const t of schema.tables) {
    const defs = cols(t.name).map(c => {
      let d = `${qi(c.name)} ${c.type}`;
      if (c.generated === 's') return d + ` GENERATED ALWAYS AS (${c.default}) STORED`;
      if (c.identity === 'a' || c.identity === 'd') d += ` GENERATED ${c.identity === 'a' ? 'ALWAYS' : 'BY DEFAULT'} AS IDENTITY`;
      else if (c.default != null) d += ` DEFAULT ${c.default}`;
      return d + (c.notNull ? ' NOT NULL' : '');
    });
    out.push(`CREATE TABLE public.${qi(t.name)} (${defs.join(', ')});`);
  }
  for (const s of schema.sequences.filter(s => !s.identity && s.ownedBy)) {
    const [tbl, col] = s.ownedBy.split('.');
    out.push(`ALTER SEQUENCE public.${qi(s.name)} OWNED BY public.${qi(tbl)}.${qi(col)};`);
  }
  // Data before triggers and constraints, so guards cannot reject historical rows.
  for (const { part, plain } of parts) {
    if (part.kind !== 'rows') continue;
    const insertable = cols(part.table).filter(c => c.generated !== 's').map(c => qi(c.name)).join(', ');
    out.push(`INSERT INTO public.${qi(part.table)} (${insertable}) OVERRIDING SYSTEM VALUE SELECT ${insertable} FROM json_populate_recordset(NULL::public.${qi(part.table)}, ${dollar(plain.toString('utf8'))}::json);`);
  }
  for (const { part, plain } of parts) {
    if (part.kind !== 'blob') continue;
    let pos = 0;
    for (const item of part.items) {
      const slice = plain.subarray(pos, pos + item.length); pos += item.length;
      if (slice.length !== item.length) throw Error('blob slice length');
      const where = Object.entries(item.key).map(([k, v]) => `${qi(k)}::text = ${ql(v)}`).join(' AND ');
      const value = `decode('${slice.toString('hex')}','hex')`;
      out.push(`UPDATE public.${qi(item.table)} SET ${qi(item.column)} = ${item.offset === 0 ? value : `${qi(item.column)} || ${value}`} WHERE ${where};`);
    }
    if (pos !== plain.length) throw Error('blob part length');
  }
  for (const s of schema.sequences) {
    if (s.lastValue == null) continue; // never used: keep its start value
    if (s.identity && s.ownedBy) {
      // Identity sequences are recreated by CREATE TABLE; locate them by column, not by name.
      const [tbl, col] = s.ownedBy.split('.');
      out.push(`SELECT setval(pg_get_serial_sequence(${ql('public.' + qi(tbl))}, ${ql(col)}), ${s.lastValue}, true);`);
    } else out.push(`SELECT setval(${ql('public.' + qi(s.name))}, ${s.lastValue}, true);`);
  }
  for (const k of schema.constraints.filter(k => k.type !== 'f')) out.push(`ALTER TABLE public.${qi(k.table)} ADD CONSTRAINT ${qi(k.name)} ${k.def};`);
  for (const k of schema.constraints.filter(k => k.type === 'f')) out.push(`ALTER TABLE public.${qi(k.table)} ADD CONSTRAINT ${qi(k.name)} ${k.def};`);
  for (const i of schema.indexes) out.push(i.def + ';');
  for (const g of schema.triggers) {
    out.push(g.def + ';');
    if (g.enabled === 'D') out.push(`ALTER TABLE public.${qi(g.table)} DISABLE TRIGGER ${qi(g.name)};`);
  }
  for (const t of schema.tables) {
    if (t.rls) out.push(`ALTER TABLE public.${qi(t.name)} ENABLE ROW LEVEL SECURITY;`);
    if (t.forceRls) out.push(`ALTER TABLE public.${qi(t.name)} FORCE ROW LEVEL SECURITY;`);
  }
  for (const p of schema.policies) out.push(policySql(p));
  out.push('CREATE SCHEMA supabase_migrations;');
  out.push(`CREATE TABLE supabase_migrations.schema_migrations (${schema.migrationsTable.map(c => `${qi(c.name)} ${c.type}${c.notNull ? ' NOT NULL' : ''}`).join(', ')});`);
  out.push(`INSERT INTO supabase_migrations.schema_migrations SELECT * FROM json_populate_recordset(NULL::supabase_migrations.schema_migrations, ${dollar(migrations)}::json);`);
  out.push('COMMIT;');
  return out.join('\n');
}

export async function directRestore(tarPath, identityText, env = process.env, { verifyOnly = false } = {}) {
  if (!verifyOnly) assertIsolatedTarget(env);
  const { work, manifest, parts, checks } = await openBackup(tarPath, identityText);
  const check = (name, ok, detail) => checks.push({ name, ok: !!ok, ...(detail ? { detail } : {}) });
  try {
    const schema = JSON.parse(parts.get('schema.json')?.plain?.toString('utf8') || 'null');
    check('schema captured', !!schema?.tables?.length);
    for (const t of ['Member', 'HistoricalMembership', 'StoredFile', 'FinanceTransaction', 'PaymentSubmission'])
      check('backup contains ' + t, schema?.tables?.some(x => x.name === t));
    check('membershipBasis field captured', schema?.columns?.some(c => c.name === 'membershipBasis'));
    check('RLS policies captured', schema?.policies?.length === manifest.reconciliation?.policies);
    check('migration history captured', JSON.parse(parts.get('migrations.json')?.plain || '[]').length === manifest.reconciliation?.migrations);
    if (verifyOnly || checks.some(c => !c.ok)) return report(manifest, checks);
    const psql = sql => execFileSync('psql', ['-XAtq', '-v', 'ON_ERROR_STOP=1', '-c', sql], { env, encoding: 'utf8', timeout: 600000 }).trim();
    const existing = Number(psql("SELECT count(*) FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname IN ('public','supabase_migrations') AND c.relkind IN ('r','p','S')"));
    check('isolated target is empty', existing === 0);
    if (existing) return report(manifest, checks);
    const sqlFile = join(work, 'restore.sql');
    await writeFile(sqlFile, buildRestoreSql(schema, [...parts.values()], parts.get('migrations.json').plain.toString('utf8')), { mode: 0o600 });
    try {
      execFileSync('psql', ['-Xq', '-v', 'ON_ERROR_STOP=1', '-f', sqlFile], { env, stdio: ['ignore', 'ignore', 'pipe'], timeout: 3600000, maxBuffer: 64 * 1024 * 1024 });
      check('restore completed in one transaction', true);
    } catch (e) {
      const line = String(e?.stderr || '').split('\n').find(l => /ERROR/.test(l)) || 'error';
      check('restore completed in one transaction', false, line.replace(/\(.*\)=\(.*\)/g, '(redacted)').slice(0, 300));
      return report(manifest, checks);
    }
    const actual = JSON.parse(psql(reconciliationQuery));
    actual.migrations = Number(psql('SELECT count(*) FROM supabase_migrations.schema_migrations'));
    const diff = compareReconciliation(manifest.reconciliation, actual);
    check('row counts, schema objects and financial totals match', diff.length === 0, diff.join(', ') || undefined);
    check('migration history count matches', actual.migrations === manifest.reconciliation.migrations);
    const bytes = JSON.parse(psql(`SELECT json_build_object('n',count(*),'b',coalesce(sum(octet_length(data)),0)) FROM public."StoredFile"`));
    const planned = [...parts.values()].filter(p => p.part.kind === 'blob').flatMap(p => p.part.items).filter(i => i.table === 'StoredFile');
    const expectedBytes = planned.filter(i => i.offset === 0).reduce((a, i) => a + i.total, 0);
    check('stored file bytes restored', Number(bytes.b) === expectedBytes, `${bytes.b}/${expectedBytes}`);
    return report(manifest, checks, actual);
  } finally {
    await rm(work, { recursive: true, force: true });
  }
}

function report(manifest, checks, actual) {
  return {
    task: 'AEA-BK-03', type: 'direct-backup-restore-test', backupId: manifest?.backupId, createdAt: manifest?.finishedAt,
    commit: manifest?.commit, deployment: manifest?.deployment, testedAt: new Date().toISOString(),
    result: checks.length && checks.every(c => c.ok) ? 'VERIFIED PASS' : 'VERIFIED FAIL', checks,
    expected: manifest?.reconciliation ? { rows: manifest.reconciliation.rows, migrations: manifest.reconciliation.migrations } : null,
    actual: actual ? { rows: actual.rows, migrations: actual.migrations } : null,
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const args = process.argv.slice(2).filter(a => a !== '--verify-only');
  const [tar, identityPath, out] = args;
  try {
    const r = await directRestore(resolve(tar), await readFile(identityPath, 'utf8'), process.env, { verifyOnly: process.argv.includes('--verify-only') });
    if (out) await writeFile(out, JSON.stringify(r, null, 2), { flag: 'wx', mode: 0o600 });
    console.log(r.result + (r.checks.some(c => !c.ok) ? ' — ' + r.checks.filter(c => !c.ok).map(c => c.name).join('; ') : ''));
    process.exitCode = r.result === 'VERIFIED PASS' ? 0 : 1;
  } catch (e) {
    console.error('Restore refused: ' + (e instanceof Error ? e.message : 'error'));
    process.exitCode = 1;
  }
}
