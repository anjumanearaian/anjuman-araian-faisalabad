// AEA-BK-03 GOV-05/09/11. End to end with synthetic data on a throwaway local PostgreSQL:
// server export engine -> age encryption -> browser tar packaging -> verify -> isolated restore.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtemp, mkdir, rm, writeFile, readFile } from 'node:fs/promises';
import { existsSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { createRequire } from 'node:module';
import { createHash } from 'node:crypto';

const repo = resolve(import.meta.dirname, '../..');
const bin = ['/usr/lib/postgresql'].filter(existsSync).flatMap(r => readdirSync(r).map(v => join(r, v, 'bin'))).find(d => existsSync(join(d, 'initdb')));
const tsc = join(repo, 'node_modules/.bin/tsc');
const skip = !bin ? 'no local PostgreSQL server' : !existsSync(tsc) ? 'root dependencies not installed' : false;
const sha = b => createHash('sha256').update(b).digest('hex');

test('one-click backup: export, encrypt, package, verify and restore exactly', { skip, timeout: 240000 }, async t => {
  const root = await mkdtemp(join(tmpdir(), 'aea-direct-'));
  t.after(async () => { if (process.env.AEA_DEBUG) console.error(await readFile(join(root, 'pg.log'), 'utf8').catch(() => '')); if (bin) spawnSync(join(bin, 'pg_ctl'), ['-D', join(root, 'pg'), '-m', 'immediate', 'stop'], { uid: 65534, gid: 65534 }); await rm(root, { recursive: true, force: true }); });
  // Compile the exact production modules under test.
  const out = join(root, 'compiled');
  execFileSync(tsc, ['--strict', '--outDir', out, '--module', 'commonjs', '--target', 'ES2022', '--skipLibCheck', '--esModuleInterop', '--types', 'node', '--typeRoots', join(repo, 'node_modules/@types'),
    join(repo, 'backend/lib/directBackup.ts'), join(repo, 'src/app/lib/backupArchive.ts')], { cwd: root });
  const req = createRequire(join(repo, 'package.json'));
  const engine = req(join(out, 'backend/lib/directBackup.js'));
  const archive = req(join(out, 'src/app/lib/backupArchive.js'));
  const { Client } = req('pg');
  const age = await import('age-encryption');
  // Switch and signature rules (pure functions used by the route).
  const key = 'age1' + 'q'.repeat(58), prod = { VERCEL: '1', VERCEL_ENV: 'production', AEA_DIRECT_BACKUP_ENABLED: 'true', AEA_BACKUP_AGE_RECIPIENT: key, JWT_SECRET: 's' };
  assert.equal(engine.directBackupEnabled(prod), true);
  assert.equal(engine.directBackupEnabled({ ...prod, VERCEL_ENV: 'preview' }), false, 'preview deployments never export');
  assert.equal(engine.directBackupEnabled({ ...prod, AEA_DIRECT_BACKUP_ENABLED: undefined }), false);
  assert.equal(engine.directBackupEnabled({ ...prod, AEA_BACKUP_AGE_RECIPIENT: 'AGE-SECRET-KEY-1ABC' }), false, 'a private key is never accepted');
  const sig = engine.signValue('s', { backupId: 'b', part: { name: 'x' } });
  assert.ok(engine.verifyValue('s', { backupId: 'b', part: { name: 'x' } }, sig));
  assert.ok(!engine.verifyValue('s', { backupId: 'b', part: { name: 'y' } }, sig), 'altered part rejected');
  assert.ok(!engine.verifyValue('other', { backupId: 'b', part: { name: 'x' } }, sig));
  assert.ok(!engine.verifyValue('s', {}, 'zz'));

  // Throwaway cluster (initdb refuses root, so the server runs as nobody).
  const sock = join(root, 'sock');
  await mkdir(sock); execFileSync('chown', ['-R', 'nobody:nogroup', root]);
  const asNobody = { uid: 65534, gid: 65534 };
  execFileSync(join(bin, 'initdb'), ['-D', join(root, 'pg'), '-U', 'postgres', '--auth=trust', '-E', 'UTF8'], { ...asNobody, stdio: 'ignore' });
  execFileSync(join(bin, 'pg_ctl'), ['-D', join(root, 'pg'), '-l', join(root, 'pg.log'), '-o', `-k ${sock} -c listen_addresses=''`, '-w', 'start'], { ...asNobody, stdio: 'ignore' });
  const env = { ...process.env, PGHOST: sock, PGUSER: 'postgres' };
  const psql = (db, sql) => execFileSync('psql', ['-XAtq', '-v', 'ON_ERROR_STOP=1', '-d', db, '-c', sql], { env, encoding: 'utf8' });
  execFileSync('createdb', ['aea_source'], { env });
  const big = Buffer.alloc(4_500_000); for (let i = 0; i < big.length; i++) big[i] = (i * 31) & 255;
  psql('aea_source', `
    CREATE ROLE authenticated NOLOGIN; CREATE ROLE anon NOLOGIN;
    CREATE SEQUENCE receipt_seq START 1000;
    CREATE TABLE "Member"(id text PRIMARY KEY, name text NOT NULL, "membershipBasis" text DEFAULT 'ONLINE', "permanentNo" int UNIQUE, CHECK (char_length(name) > 0));
    CREATE TABLE "HistoricalMembership"(id text PRIMARY KEY, "memberId" text NOT NULL REFERENCES "Member"(id), year int);
    CREATE TABLE "StoredFile"(id text PRIMARY KEY, "mimeType" text, data bytea, "createdAt" timestamp DEFAULT now());
    CREATE TABLE "MatrimonialOfficeEvidence"(id text PRIMARY KEY, content bytea);
    CREATE TABLE "FinanceTransaction"(id text PRIMARY KEY, amount double precision, "serialNo" int DEFAULT nextval('receipt_seq'));
    ALTER SEQUENCE receipt_seq OWNED BY "FinanceTransaction"."serialNo";
    CREATE TABLE "PaymentSubmission"(id text PRIMARY KEY, amount double precision, status text);
    CREATE TABLE "AuditCounter"(n int GENERATED ALWAYS AS IDENTITY PRIMARY KEY, note text);
    ALTER SEQUENCE "AuditCounter_n_seq" RENAME TO renamed_identity_seq;
    CREATE SEQUENCE never_used_seq;
    CREATE INDEX member_name_idx ON "Member"(lower(name));
    CREATE FUNCTION guard_finance() RETURNS trigger LANGUAGE plpgsql AS $$BEGIN IF NEW.amount < 0 THEN RAISE EXCEPTION 'negative'; END IF; RETURN NEW; END$$;
    CREATE FUNCTION block_history() RETURNS trigger LANGUAGE plpgsql AS $$BEGIN RAISE EXCEPTION 'historical rows are immutable'; END$$;
    CREATE TRIGGER finance_guard BEFORE INSERT ON "FinanceTransaction" FOR EACH ROW EXECUTE FUNCTION guard_finance();
    ALTER TABLE "Member" ENABLE ROW LEVEL SECURITY;
    CREATE POLICY member_read ON "Member" FOR SELECT TO authenticated USING (true);
    CREATE POLICY member_block ON "Member" AS RESTRICTIVE FOR ALL TO anon USING (false);
    INSERT INTO "Member" VALUES ('M1','آزمائشی رکن','HISTORICAL',1),('M2','Synthetic O''Brien $x$','ONLINE',2);
    INSERT INTO "HistoricalMembership" VALUES ('H1','M1',1998),('H2','M1',2005);
    INSERT INTO "StoredFile"(id,"mimeType",data) VALUES ('F1','image/jpeg',decode('ffd8ffe000','hex')),('F2','application/pdf',''::bytea),('F3','text/plain',NULL);
    INSERT INTO "MatrimonialOfficeEvidence" VALUES ('E1',decode('0001','hex'));
    INSERT INTO "FinanceTransaction"(id,amount) VALUES ('T1',2500.25),('T2',100),('T3',0.1);
    INSERT INTO "PaymentSubmission" VALUES ('P1',1000,'approved'),('P2',500.5,'rejected');
    INSERT INTO "AuditCounter"(note) VALUES ('a'),('b');
    CREATE TRIGGER history_lock BEFORE INSERT ON "HistoricalMembership" FOR EACH ROW EXECUTE FUNCTION block_history();
    CREATE SCHEMA supabase_migrations; CREATE TABLE supabase_migrations.schema_migrations(version text PRIMARY KEY, name text, statements text[]);
    INSERT INTO supabase_migrations.schema_migrations VALUES ('20261220','historical',ARRAY['select 1']),('20261221','basis',NULL);`);
  const db = new Client({ host: sock, user: 'postgres', database: 'aea_source' });
  db.on('error', () => {});
  await db.connect();
  t.after(() => db.end());
  await db.query(`INSERT INTO "StoredFile"(id,"mimeType",data) VALUES ('F4','image/png',$1)`, [big]);

  // Server side, exactly as the route: each call in its own read-only transaction.
  const readOnly = async fn => {
    await db.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
    try { return await fn(async (s, p = []) => (await db.query(s, p)).rows); } finally { await db.query('COMMIT'); }
  };
  const identity = await age.generateIdentity();
  const recipient = await age.identityToRecipient(identity);
  assert.ok(engine.validRecipient(recipient));
  const encrypt = async data => { const e = new age.Encrypter(); e.addRecipient(recipient); return Buffer.from(await e.encrypt(data)); };
  const { plan, recon } = await readOnly(async q => { const s = await engine.captureSchema(q); return { plan: await engine.buildPlan(q, s), recon: await engine.reconciliation(q) }; });
  assert.ok(plan.some(p => p.kind === 'blob' && p.items.some(i => i.offset === 2_000_000)), 'large file is sliced');
  const files = [], parts = [];
  for (const part of JSON.parse(JSON.stringify(plan))) {
    const plain = await readOnly(async q => engine.readPart(q, await engine.captureSchema(q), part));
    assert.ok(plain.length <= engine.MAX_PART_BYTES);
    const cipher = await encrypt(plain);
    files.push({ name: archive.cipherFileName(part.name), data: cipher });
    parts.push({ part, plainSha256: sha(plain), cipherSha256: sha(cipher) });
  }
  const end = await readOnly(engine.reconciliation);
  const manifest = { format: 'aea-direct-1', backupId: 'synthetic', finishedAt: new Date().toISOString(), commit: 'a'.repeat(40),
    reconciliation: recon, reconciliationAtEnd: end, consistent: JSON.stringify(end) === JSON.stringify(recon), parts };
  assert.equal(manifest.consistent, true);
  const manifestCipher = await encrypt(Buffer.from(JSON.stringify(manifest)));
  // Browser side packaging.
  const entries = [
    { name: 'RESTORE-INSTRUCTIONS.txt', data: Buffer.from(archive.RESTORE_INSTRUCTIONS) },
    { name: 'manifest.json.age', data: manifestCipher }, ...files];
  entries.push({ name: 'checksums.sha256', data: Buffer.from(archive.checksumsText(entries.filter(e => e.name.endsWith('.age')).map(e => ({ name: e.name, sha256: sha(e.data) })))) });
  const tarPath = join(root, 'AEA-Complete-Backup-test.aea.tar');
  await writeFile(tarPath, Buffer.concat(archive.tarChunks(entries)));
  const parsed = archive.parseTar(new Uint8Array(await readFile(tarPath)));
  assert.equal(parsed.length, entries.length);
  assert.equal(execFileSync('tar', ['-tf', tarPath], { encoding: 'utf8' }).trim().split('\n').length, entries.length, 'system tar reads it');
  await writeFile(join(root, 'identity.txt'), '# synthetic\n' + identity + '\n');

  const { directRestore } = await import('./direct-restore.mjs');
  const idText = await readFile(join(root, 'identity.txt'), 'utf8');
  const verified = await directRestore(tarPath, idText, env, { verifyOnly: true });
  assert.equal(verified.result, 'VERIFIED PASS', JSON.stringify(verified.checks.filter(c => !c.ok)));

  execFileSync('createdb', ['aea_restore_ok'], { env });
  const restored = await directRestore(tarPath, idText, { ...env, PGDATABASE: 'aea_restore_ok' });
  assert.equal(restored.result, 'VERIFIED PASS', JSON.stringify(restored.checks.filter(c => !c.ok)));
  assert.equal(psql('aea_restore_ok', `SELECT md5(data) FROM "StoredFile" WHERE id='F4'`).trim(), createHash('md5').update(big).digest('hex'));
  assert.equal(psql('aea_restore_ok', `SELECT coalesce(octet_length(data)::text,'null') FROM "StoredFile" ORDER BY id`).trim(), '5\n0\nnull\n4500000');
  assert.equal(psql('aea_restore_ok', `SELECT name FROM "Member" WHERE id='M2'`).trim(), "Synthetic O'Brien $x$");
  assert.equal(psql('aea_restore_ok', `SELECT nextval('receipt_seq')`).trim(), String(Number(psql('aea_source', `SELECT last_value FROM receipt_seq`)) + 1));
  assert.match(psql('aea_restore_ok', `INSERT INTO "AuditCounter"(note) VALUES ('c') RETURNING n`), /^3/);
  assert.throws(() => psql('aea_restore_ok', `INSERT INTO "HistoricalMembership" VALUES ('H9','M1',2020)`), 'guard trigger restored and active');
  assert.equal(psql('aea_restore_ok', `SELECT count(*) FROM pg_policies WHERE permissive='RESTRICTIVE'`).trim(), '1');

  // Same target again must refuse instead of overwriting.
  const again = await directRestore(tarPath, idText, { ...env, PGDATABASE: 'aea_restore_ok' });
  assert.ok(again.checks.some(c => c.name === 'isolated target is empty' && !c.ok));
  // Production targets are refused outright.
  await assert.rejects(directRestore(tarPath, idText, { ...env, PGHOST: 'db.xtbxxqivmzadomabtjzv.supabase.co', PGDATABASE: 'aea_restore_x' }));
  // Wrong key cannot open it.
  const other = await age.generateIdentity();
  await assert.rejects(directRestore(tarPath, other, env, { verifyOnly: true }));
  // A single flipped byte in any part is detected.
  const tampered = Buffer.from(await readFile(tarPath));
  const at = tampered.indexOf(files[3].data.subarray(200, 216)); tampered[at + 5] ^= 1;
  await writeFile(join(root, 'tampered.aea.tar'), tampered);
  const bad = await directRestore(join(root, 'tampered.aea.tar'), idText, env, { verifyOnly: true });
  assert.equal(bad.result, 'VERIFIED FAIL');
});
