// AEA-BK-03 / GOV-01/04/05/09/11/12. Direct encrypted backup engine (read-only).
// Every part is encrypted on the server to the owner's offline age PUBLIC key before it leaves
// the server, so a stolen admin session can only obtain ciphertext. No writes, no DDL.
import { createHash, createHmac, timingSafeEqual } from "node:crypto";

export type Query = (sql: string, params?: unknown[]) => Promise<any[]>;
export type PlanPart =
  | { kind: "schema"; name: string }
  | { kind: "migrations"; name: string }
  | { kind: "rows"; name: string; table: string; limit: number; offset: number }
  | { kind: "blob"; name: string; items: BlobItem[] };
export type BlobItem = { table: string; column: string; key: Record<string, unknown>; offset: number; length: number; total: number };

const ROW_PAGE_BYTES = 2_000_000;    // JSON bytes per row page (Vercel response limit is 4.5 MB)
export const MAX_PART_BYTES = 3_500_000;
const BLOB_SLICE_BYTES = 2_000_000;  // raw bytes per binary slice
export const MAX_PARTS = 5000;

const ident = (s: string) => {
  if (!/^[A-Za-z_][A-Za-z0-9_]{0,62}$/.test(s)) throw Error("unsafe identifier");
  return '"' + s + '"';
};

// Same aggregate evidence as scripts/recovery/backup.mjs reconciliationQuery (kept identical).
export const reconciliationQuery = `SELECT json_build_object(
  'rows',(SELECT json_object_agg(t.relname,(xpath('/row/c/text()',query_to_xml(format('SELECT count(*) AS c FROM public.%I',t.relname),false,true,'')))[1]::text::bigint ORDER BY t.relname)
    FROM pg_class t JOIN pg_namespace n ON n.oid=t.relnamespace WHERE n.nspname='public' AND t.relkind IN ('r','p')),
  'functions',(SELECT count(*) FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public'),
  'triggers',(SELECT count(*) FROM pg_trigger g JOIN pg_class c ON c.oid=g.tgrelid JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND NOT g.tgisinternal),
  'policies',(SELECT count(*) FROM pg_policies WHERE schemaname='public'),
  'indexes',(SELECT count(*) FROM pg_indexes WHERE schemaname='public'),
  'constraints',(SELECT count(*) FROM pg_constraint k JOIN pg_namespace n ON n.oid=k.connamespace WHERE n.nspname='public'),
  'rlsTables',(SELECT count(*) FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relkind IN ('r','p') AND c.relrowsecurity),
  'totals',(SELECT json_object_agg(k,v ORDER BY k) FROM (
    SELECT t.relname||'.amount' AS k,(xpath('/row/s/text()',query_to_xml(format('SELECT coalesce(round(sum(amount)::numeric,2),0) AS s FROM public.%I',t.relname),false,true,'')))[1]::text AS v
    FROM pg_class t JOIN pg_namespace n ON n.oid=t.relnamespace JOIN pg_attribute a ON a.attrelid=t.oid AND a.attname='amount' AND NOT a.attisdropped
    WHERE n.nspname='public' AND t.relkind IN ('r','p')) x)
) AS r`;

export async function reconciliation(q: Query) {
  const [{ r }] = await q(reconciliationQuery);
  const value = typeof r === "string" ? JSON.parse(r) : r;
  const [{ c }] = await q(`SELECT count(*)::int AS c FROM supabase_migrations.schema_migrations`);
  return { ...value, migrations: Number(c) };
}

// Full structural capture from the catalog: everything needed to rebuild the schema in isolation.
export async function captureSchema(q: Query) {
  const one = async (sql: string) => (await q(sql)).map((r) => ({ ...r }));
  return {
    format: 1,
    serverVersion: (await q(`SHOW server_version`))[0].server_version,
    extensions: await one(`SELECT extname, extversion FROM pg_extension ORDER BY 1`),
    unsupported: await one(`SELECT c.relname::text AS relname, c.relkind::text AS relkind FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
      WHERE n.nspname='public' AND c.relkind IN ('v','m','f') UNION ALL
      SELECT t.typname::text, t.typtype::text FROM pg_type t JOIN pg_namespace n ON n.oid=t.typnamespace
      WHERE n.nspname='public' AND t.typtype IN ('e','d','c') AND NOT EXISTS (SELECT 1 FROM pg_class c WHERE c.reltype=t.oid)`),
    tables: await one(`SELECT c.relname AS name, c.relrowsecurity AS rls, c.relforcerowsecurity AS "forceRls", c.relacl::text AS acl
      FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relkind IN ('r','p') ORDER BY 1`),
    columns: await one(`SELECT c.relname AS "table", a.attname AS name, format_type(a.atttypid,a.atttypmod) AS type, a.attnotnull AS "notNull",
      pg_get_expr(d.adbin,d.adrelid) AS "default", a.attidentity AS identity, a.attgenerated AS generated, a.attnum AS pos
      FROM pg_attribute a JOIN pg_class c ON c.oid=a.attrelid JOIN pg_namespace n ON n.oid=c.relnamespace
      LEFT JOIN pg_attrdef d ON d.adrelid=a.attrelid AND d.adnum=a.attnum
      WHERE n.nspname='public' AND c.relkind IN ('r','p') AND a.attnum>0 AND NOT a.attisdropped ORDER BY 1, a.attnum`),
    sequences: await one(`SELECT s.sequencename AS name, s.data_type::text AS type, s.start_value::text AS start, s.increment_by::text AS increment,
      s.min_value::text AS min, s.max_value::text AS max, s.cycle, s.last_value::text AS "lastValue",
      (SELECT dc.relname||'.'||a.attname FROM pg_depend dp JOIN pg_class dc ON dc.oid=dp.refobjid
        JOIN pg_attribute a ON a.attrelid=dp.refobjid AND a.attnum=dp.refobjsubid
        WHERE dp.objid=(quote_ident(s.schemaname)||'.'||quote_ident(s.sequencename))::regclass AND dp.deptype IN ('a','i') LIMIT 1) AS "ownedBy",
      EXISTS (SELECT 1 FROM pg_depend dp WHERE dp.objid=(quote_ident(s.schemaname)||'.'||quote_ident(s.sequencename))::regclass AND dp.deptype='i') AS identity
      FROM pg_sequences s WHERE s.schemaname='public' ORDER BY 1`),
    constraints: await one(`SELECT c.relname AS "table", k.conname AS name, k.contype AS type, pg_get_constraintdef(k.oid) AS def
      FROM pg_constraint k JOIN pg_class c ON c.oid=k.conrelid JOIN pg_namespace n ON n.oid=c.relnamespace
      WHERE n.nspname='public' ORDER BY CASE k.contype WHEN 'p' THEN 0 WHEN 'u' THEN 1 WHEN 'c' THEN 2 WHEN 'x' THEN 3 ELSE 4 END, 1, 2`),
    indexes: await one(`SELECT i.tablename AS "table", i.indexname AS name, i.indexdef AS def FROM pg_indexes i
      WHERE i.schemaname='public' AND NOT EXISTS (SELECT 1 FROM pg_constraint k WHERE k.conindid=(quote_ident(i.schemaname)||'.'||quote_ident(i.indexname))::regclass)
      ORDER BY 1, 2`),
    functions: await one(`SELECT p.proname AS name, pg_get_function_identity_arguments(p.oid) AS args, pg_get_functiondef(p.oid) AS def
      FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
      WHERE n.nspname='public' AND p.prokind IN ('f','p')
      AND NOT EXISTS (SELECT 1 FROM pg_depend d WHERE d.objid=p.oid AND d.deptype='e') ORDER BY 1, 2`),
    triggers: await one(`SELECT c.relname AS "table", t.tgname AS name, pg_get_triggerdef(t.oid) AS def, t.tgenabled AS enabled
      FROM pg_trigger t JOIN pg_class c ON c.oid=t.tgrelid JOIN pg_namespace n ON n.oid=c.relnamespace
      WHERE n.nspname='public' AND NOT t.tgisinternal ORDER BY 1, 2`),
    policies: await one(`SELECT tablename AS "table", policyname AS name, permissive, roles::text[] AS roles, cmd, qual, with_check AS "withCheck"
      FROM pg_policies WHERE schemaname='public' ORDER BY 1, 2`),
    migrationsTable: await one(`SELECT a.attname AS name, format_type(a.atttypid,a.atttypmod) AS type, a.attnotnull AS "notNull"
      FROM pg_attribute a WHERE a.attrelid='supabase_migrations.schema_migrations'::regclass AND a.attnum>0 AND NOT a.attisdropped ORDER BY a.attnum`),
  };
}

export type Schema = Awaited<ReturnType<typeof captureSchema>>;

export function primaryKey(schema: Schema, table: string): string[] {
  const pk = schema.constraints.find((c: any) => c.table === table && c.type === "p");
  if (!pk) return [];
  const m = /^PRIMARY KEY \((.+)\)$/.exec(pk.def);
  if (!m) throw Error("primary key format");
  return m[1].split(",").map((s: string) => s.trim().replace(/^"|"$/g, ""));
}
const blobColumns = (schema: Schema, table: string) =>
  schema.columns.filter((c: any) => c.table === table && c.type === "bytea").map((c: any) => c.name as string);
const orderBy = (schema: Schema, table: string) => {
  const pk = primaryKey(schema, table);
  return pk.length ? pk.map(ident).join(", ") : "row_to_json(t)::text";
};

// Deterministic part list. Row pages exclude bytea; bytea values are exported as raw slices.
export async function buildPlan(q: Query, schema: Schema): Promise<PlanPart[]> {
  if (schema.unsupported.length) throw Error("unsupported public objects: " + schema.unsupported.map((u: any) => u.relname).join(","));
  const plan: PlanPart[] = [{ kind: "schema", name: "schema.json" }, { kind: "migrations", name: "migrations.json" }];
  const pending: BlobItem[] = [];
  for (const t of schema.tables as any[]) {
    const table = t.name as string;
    const blobs = blobColumns(schema, table);
    // Exact JSON size of the largest row decides the page size (bytea columns are exported separately).
    const [{ n, mx }] = blobs.length
      ? await q(`SELECT count(*)::bigint AS n, 2000::float AS mx FROM public.${ident(table)} t`)
      : await q(`SELECT count(*)::bigint AS n, coalesce(max(octet_length(row_to_json(t)::text)),0)::float AS mx FROM public.${ident(table)} t`);
    if (Number(mx) > MAX_PART_BYTES) throw Error("row too large for one part: " + table);
    const per = blobs.length ? 500 : Math.max(1, Math.min(20000, Math.floor(ROW_PAGE_BYTES / Math.max(1, Number(mx)))));
    for (let off = 0, i = 0; off < Number(n); off += per, i++)
      plan.push({ kind: "rows", name: `rows/${table}.${String(i).padStart(4, "0")}.json`, table, limit: per, offset: off });
    for (const column of blobs) {
      const pk = primaryKey(schema, table);
      if (!pk.length) throw Error("binary column without primary key: " + table);
      const rows = await q(`SELECT json_build_object(${pk.map((k) => `'${k}',${ident(k)}`).join(",")})::text AS key, octet_length(${ident(column)})::int AS len
        FROM public.${ident(table)} t WHERE ${ident(column)} IS NOT NULL ORDER BY ${orderBy(schema, table)}`);
      for (const r of rows) {
        const key = JSON.parse(r.key);
        const total = Number(r.len);
        for (let off = 0; off < Math.max(total, 1); off += BLOB_SLICE_BYTES)
          pending.push({ table, column, key, offset: off, length: Math.max(0, Math.min(BLOB_SLICE_BYTES, total - off)), total });
      }
    }
  }
  // Pack slices into parts of at most BLOB_SLICE_BYTES so small files share one request.
  let items: BlobItem[] = [], size = 0;
  const flush = () => { if (items.length) plan.push({ kind: "blob", name: `blobs/${String(plan.length).padStart(5, "0")}.bin`, items }); items = []; size = 0; };
  for (const item of pending) {
    if (size + item.length > BLOB_SLICE_BYTES || items.length >= 400) flush();
    items.push(item); size += item.length;
  }
  flush();
  if (plan.length > MAX_PARTS) throw Error("plan too large");
  return plan;
}

// Re-derives a single part strictly from a server-built plan entry; never from client SQL.
export async function readPart(q: Query, schema: Schema, part: PlanPart): Promise<Buffer> {
  if (part.kind === "schema") return Buffer.from(JSON.stringify(schema));
  if (part.kind === "migrations") {
    const [{ j }] = await q(`SELECT coalesce(json_agg(m ORDER BY m.version),'[]'::json)::text AS j FROM supabase_migrations.schema_migrations m`);
    return Buffer.from(j);
  }
  if (part.kind === "blob") return readBlobPart(q, schema, part.items);
  if (!(schema.tables as any[]).some((t) => t.name === part.table)) throw Error("unknown table");
  if (part.kind === "rows") {
    const blobs = new Set(blobColumns(schema, part.table));
    const cols = schema.columns.filter((c: any) => c.table === part.table)
      .map((c: any) => blobs.has(c.name) ? `NULL::bytea AS ${ident(c.name)}` : ident(c.name)).join(", ");
    const [{ j }] = await q(`SELECT coalesce(json_agg(x),'[]'::json)::text AS j FROM (SELECT ${cols} FROM public.${ident(part.table)} t
      ORDER BY ${orderBy(schema, part.table)} LIMIT $1 OFFSET $2) x`, [part.limit, part.offset]);
    if (Buffer.byteLength(j) > MAX_PART_BYTES) throw Error("part too large");
    return Buffer.from(j);
  }
  throw Error("unknown part");
}

async function readBlobPart(q: Query, schema: Schema, items: BlobItem[]): Promise<Buffer> {
  const chunks: Buffer[] = [];
  for (const item of items) {
    if (!(schema.tables as any[]).some((t) => t.name === item.table) || !blobColumns(schema, item.table).includes(item.column)) throw Error("unknown binary column");
    const pk = primaryKey(schema, item.table);
    if (Object.keys(item.key).sort().join() !== [...pk].sort().join()) throw Error("key mismatch");
    const where = pk.map((k, i) => `${ident(k)}::text = $${i + 3}`).join(" AND ");
    const rows = await q(`SELECT substring(${ident(item.column)} FROM $1 FOR $2) AS b, octet_length(${ident(item.column)})::int AS total
      FROM public.${ident(item.table)} WHERE ${where}`, [item.offset + 1, item.length, ...pk.map((k) => String(item.key[k]))]);
    if (rows.length !== 1) throw Error("binary row missing");
    const b = rows[0].b ? Buffer.from(rows[0].b) : Buffer.alloc(0);
    // A changed file during backup must fail this part rather than store a mismatched slice.
    if (b.length !== item.length || Number(rows[0].total) !== item.total) throw Error("binary changed during backup");
    chunks.push(b);
  }
  return Buffer.concat(chunks);
}

export const sha256 = (b: Uint8Array) => createHash("sha256").update(b).digest("hex");

export function validRecipient(value: unknown): value is string {
  return typeof value === "string" && /^age1[a-z0-9]{58}$/.test(value);
}

// Lists variable NAMES only (never values) for the recovery configuration manifest.
export function environmentNames(env: NodeJS.ProcessEnv) {
  return Object.keys(env).filter((k) => /^[A-Z][A-Z0-9_]{1,80}$/.test(k) && !/^(PATH|HOME|PWD|LANG|TZ|NODE_|npm_|AWS_LAMBDA|LAMBDA_|_)/.test(k)).sort();
}

// Preview deployments share production data, so only Production (or a local server) may export.
export function directBackupEnabled(env: NodeJS.ProcessEnv) {
  const deployment = env.VERCEL ? env.VERCEL_ENV === "production" : true;
  return deployment && env.AEA_DIRECT_BACKUP_ENABLED === "true" && validRecipient(env.AEA_BACKUP_AGE_RECIPIENT?.trim()) && !!env.JWT_SECRET;
}
// Server-issued signatures bind every part to one backup so the browser cannot alter the plan.
export function signValue(secret: string, value: unknown) {
  return createHmac("sha256", "aea-bk-03:" + secret).update(JSON.stringify(value)).digest("hex");
}
export function verifyValue(secret: string, value: unknown, sig: unknown) {
  if (typeof sig !== "string" || !/^[a-f0-9]{64}$/.test(sig)) return false;
  return timingSafeEqual(Buffer.from(signValue(secret, value), "hex"), Buffer.from(sig, "hex"));
}
